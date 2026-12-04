import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store/database";
import { updateHostawayCalendar } from "@/lib/hostaway/client";
import {
  sendManagerBookingNotification,
  sendGuestBookingReceivedEmail,
} from "@/lib/notifications/managerEmail";

const sanitizeText = (val: unknown, maxLen = 300): string =>
  String(val ?? "")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, maxLen);

function subtractOneDay(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().split("T")[0];
}

export async function POST(req: NextRequest) {
  try {
    await db.hydrateFromSupabase();
    const body = await req.json();
    const {
      propertyId,
      checkIn,
      checkOut,
      guests,
      firstName,
      lastName,
      email,
      phone,
      country,
      notes,
      transferReference,
      sessionId,
    } = body;

    const cleanFirst = sanitizeText(firstName, 80);
    const cleanLast = sanitizeText(lastName, 80);
    const cleanEmail = sanitizeText(email, 120);
    const cleanPhone = sanitizeText(phone, 40);
    const cleanCountry = sanitizeText(country || "Morocco", 60);
    const cleanNotes = sanitizeText(notes, 500);
    const cleanTransferRef = sanitizeText(transferReference, 100);

    if (!propertyId || !checkIn || !checkOut || !cleanFirst || !cleanLast || !cleanEmail || !cleanPhone) {
      return NextResponse.json(
        { error: "Missing required guest or booking fields" },
        { status: 400 }
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json({ error: "Invalid email address" }, { status: 400 });
    }

    const prop = db.getPropertyById(String(propertyId));
    if (!prop) {
      return NextResponse.json({ error: "Property not found" }, { status: 404 });
    }

    const numGuests = Math.max(1, Number(guests) || 2);
    if (numGuests > prop.personCapacity) {
      return NextResponse.json(
        { error: `Guest count (${numGuests}) exceeds maximum capacity (${prop.personCapacity})` },
        { status: 400 }
      );
    }

    // Verify live Hostaway availability right before locking dates
    await db.syncFromHostawayLive({
      listingId: String(propertyId),
      startDate: checkIn,
      endDate: checkOut,
      force: true,
    });

    const avail = db.checkAvailability(String(propertyId), checkIn, checkOut, sessionId);
    if (!avail.available) {
      return NextResponse.json({ error: avail.reason || "Dates are unavailable" }, { status: 409 });
    }

    const nights = avail.totalNights;
    const nightlyTotal = avail.rates.reduce((sum, r) => sum + r, 0);
    const cleaningFee = prop.cleaningFeeMad || 250;
    const cityTax = nights * (prop.cityTaxMad || 35);
    const totalPrice = nightlyTotal + cleaningFee + cityTax;

    const combinedInternalNotes = [
      "Payment Method: Direct Bank Transfer (24h Hold)",
      cleanTransferRef ? `Guest Transfer Ref: ${cleanTransferRef}` : "",
    ]
      .filter(Boolean)
      .join(" | ");

    // Create reservation with pending bank transfer status & immediately lock calendar nights
    const reservation = db.createReservation({
      propertyId: String(propertyId),
      propertyName: prop.name,
      guestFirstName: cleanFirst,
      guestLastName: cleanLast,
      guestEmail: cleanEmail,
      guestPhone: cleanPhone,
      guestCountry: cleanCountry,
      numberOfGuests: numGuests,
      checkInDate: checkIn,
      checkOutDate: checkOut,
      numberOfNights: nights,
      nightlyRateMad: Math.round(nightlyTotal / nights),
      nightsTotalMad: nightlyTotal,
      cleaningFeeMad: cleaningFee,
      cityTaxMad: cityTax,
      discountAmountMad: 0,
      totalPriceMad: totalPrice,
      currency: "MAD",
      bookingStatus: "pending",
      paymentStatus: "unpaid",
      channelName: "direct",
      acceptedPolicyVersion: "2026-firm-v1",
      guestNotes: cleanNotes,
      internalNotes: combinedInternalNotes,
    });

    // Lock the dates in Hostaway calendar so OTA channels cannot double-book during the 24h transfer window
    const lastNight = subtractOneDay(checkOut);
    if (lastNight >= checkIn) {
      updateHostawayCalendar(String(propertyId), {
        startDate: checkIn,
        endDate: lastNight,
        isAvailable: 0,
      }).catch((err) => console.error("Hostaway calendar hold lock error:", err));
    }

    await Promise.all([
      sendManagerBookingNotification("new_booking", reservation, {
        transferRef: cleanTransferRef || undefined,
      }).catch((err) => console.error("Manager email error:", err)),
      sendGuestBookingReceivedEmail(reservation).catch((err) =>
        console.error("Guest booking received email error:", err)
      ),
    ]);

    return NextResponse.json({
      status: "success",
      reservationId: reservation.id,
      confirmationCode: reservation.confirmationCode,
      reservation,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Transfer booking failed" }, { status: 500 });
  }
}
