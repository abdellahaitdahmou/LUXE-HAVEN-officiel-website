import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store/database";
import { updateHostawayCalendar } from "@/lib/hostaway/client";
import { calculateFirmCancellation } from "@/lib/policies/firmPolicy";
import { sendManagerBookingNotification } from "@/lib/notifications/managerEmail";

function subtractOneDay(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().split("T")[0];
}

export async function POST(req: NextRequest) {
  try {
    await db.hydrateFromSupabase();
    const body = await req.json();
    const { code, action, transferReference, checkInDate, checkOutDate, numberOfGuests, guestPhone, guestNotes, cancelReason } =
      body || {};

    if (!code) {
      return NextResponse.json({ error: "Missing confirmation code" }, { status: 400 });
    }

    const reservation = db.getReservation(String(code));
    if (!reservation) {
      return NextResponse.json({ error: "Reservation not found" }, { status: 404 });
    }

    // 1. Submit Bank Transfer Reference / Proof
    if (action === "submit_transfer") {
      const refClean = String(transferReference || "").trim().slice(0, 100);
      if (!refClean) {
        return NextResponse.json({ error: "Please enter your bank transfer reference number" }, { status: 400 });
      }
      const { reservation: updated } = db.updateReservationDetails(reservation.id, {
        internalNotes: `${reservation.internalNotes ? reservation.internalNotes + " | " : ""}Transfer Ref Submitted: ${refClean} (${new Date().toISOString()})`,
      });
      return NextResponse.json({
        status: "success",
        message: "Bank transfer reference submitted. Our concierge will verify and unlock your stay pass shortly.",
        reservation: updated,
      });
    }

    // 2. Guest Self-Service Edit Reservation (Dates, Guests, Phone, Notes)
    if (action === "edit") {
      if (reservation.bookingStatus === "cancelled") {
        return NextResponse.json({ error: "Cancelled reservations cannot be modified" }, { status: 400 });
      }

      const nextCheckIn = String(checkInDate || reservation.checkInDate);
      const nextCheckOut = String(checkOutDate || reservation.checkOutDate);
      const nextGuests = Number(numberOfGuests || reservation.numberOfGuests);
      const prop = db.getPropertyById(reservation.propertyId);

      if (!prop) {
        return NextResponse.json({ error: "Property not found" }, { status: 404 });
      }

      if (nextGuests < 1 || nextGuests > prop.personCapacity) {
        return NextResponse.json(
          { error: `Guest count must be between 1 and ${prop.personCapacity}` },
          { status: 400 }
        );
      }

      const datesChanged =
        nextCheckIn !== reservation.checkInDate || nextCheckOut !== reservation.checkOutDate;

      let nextNights = reservation.numberOfNights;
      let nextNightsTotal = reservation.nightsTotalMad;
      let nextNightlyRate = reservation.nightlyRateMad;
      let nextCityTax = reservation.cityTaxMad;
      let nextTotal = reservation.totalPriceMad;

      if (datesChanged) {
        await db.syncFromHostawayLive({
          listingId: reservation.propertyId,
          startDate: nextCheckIn,
          endDate: nextCheckOut,
          force: true,
        });

        const avail = db.checkAvailability(
          reservation.propertyId,
          nextCheckIn,
          nextCheckOut,
          undefined,
          reservation.id
        );
        if (!avail.available) {
          return NextResponse.json(
            { error: avail.reason || "Selected new dates are unavailable" },
            { status: 409 }
          );
        }

        nextNights = avail.totalNights;
        nextNightsTotal = avail.rates.reduce((s, r) => s + r, 0);
        nextNightlyRate = Math.round(nextNightsTotal / nextNights);
        nextCityTax = nextNights * (prop.cityTaxMad || 35);
        nextTotal = nextNightsTotal + (reservation.cleaningFeeMad || prop.cleaningFeeMad || 250) + nextCityTax;
      }

      const prevCheckIn = reservation.checkInDate;
      const prevCheckOut = reservation.checkOutDate;

      const { reservation: updated } = db.updateReservationDetails(reservation.id, {
        checkInDate: nextCheckIn,
        checkOutDate: nextCheckOut,
        numberOfNights: nextNights,
        numberOfGuests: nextGuests,
        nightlyRateMad: nextNightlyRate,
        nightsTotalMad: nextNightsTotal,
        cityTaxMad: nextCityTax,
        totalPriceMad: nextTotal,
        guestPhone: guestPhone !== undefined ? String(guestPhone).trim().slice(0, 40) : reservation.guestPhone,
        guestNotes: guestNotes !== undefined ? String(guestNotes).trim().slice(0, 500) : reservation.guestNotes,
      });

      // Sync date changes two-way with Hostaway calendar
      if (datesChanged) {
        const oldLastNight = subtractOneDay(prevCheckOut);
        if (oldLastNight >= prevCheckIn) {
          updateHostawayCalendar(reservation.propertyId, {
            startDate: prevCheckIn,
            endDate: oldLastNight,
            isAvailable: 1,
          }).catch(() => {});
        }
        const newLastNight = subtractOneDay(nextCheckOut);
        if (newLastNight >= nextCheckIn) {
          updateHostawayCalendar(reservation.propertyId, {
            startDate: nextCheckIn,
            endDate: newLastNight,
            isAvailable: 0,
          }).catch(() => {});
        }
      }

      if (updated) {
        await sendManagerBookingNotification("booking_edited", updated).catch((err) =>
          console.error("Manager email error:", err)
        );
      }

      return NextResponse.json({
        status: "success",
        message: "Your reservation has been updated.",
        reservation: updated,
      });
    }

    // 3. Guest Self-Service Cancel Reservation (Firm Policy)
    if (action === "cancel") {
      if (reservation.bookingStatus === "cancelled") {
        return NextResponse.json({ error: "Reservation is already cancelled" }, { status: 400 });
      }

      const policyQuote = calculateFirmCancellation(
        reservation.checkInDate,
        reservation.totalPriceMad,
        reservation.paymentStatus
      );

      const note = `Cancelled by guest under Firm Policy (${policyQuote.refundPercent}% refund / ${policyQuote.refundAmountMad} MAD)${
        cancelReason ? ` — Reason: ${String(cancelReason).slice(0, 200)}` : ""
      }`;

      const { reservation: cancelled } = db.cancelReservation(reservation.id, note);

      // Release dates on Hostaway calendar immediately
      const lastNight = subtractOneDay(reservation.checkOutDate);
      if (lastNight >= reservation.checkInDate) {
        updateHostawayCalendar(reservation.propertyId, {
          startDate: reservation.checkInDate,
          endDate: lastNight,
          isAvailable: 1,
        }).catch((err) => console.error("Hostaway release on cancel error:", err));
      }

      if (cancelled) {
        await sendManagerBookingNotification("booking_cancelled", cancelled, {
          summaryNote: policyQuote.summaryEn,
        }).catch((err) => console.error("Manager email error:", err));
      }

      return NextResponse.json({
        status: "success",
        message: "Reservation cancelled and dates released.",
        policyQuote,
        reservation: cancelled,
      });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to update reservation" }, { status: 500 });
  }
}
