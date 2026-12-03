import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store/database";
import { verifyCmiCallbackHash } from "@/lib/cmi/client";
import { createHostawayReservation, updateHostawayCalendar } from "@/lib/hostaway/client";

export async function POST(req: NextRequest) {
  try {
    let payload: Record<string, string> = {};

    const contentType = req.headers.get("content-type") || "";
    if (contentType.includes("application/x-www-form-urlencoded")) {
      const formData = await req.formData();
      formData.forEach((val, key) => {
        payload[key] = String(val);
      });
    } else {
      payload = await req.json();
    }

    const verification = verifyCmiCallbackHash(payload);

    if (!verification.isValid) {
      console.error("CMI Callback SHA-512 Hash mismatch!", payload);
      return new NextResponse("FAILURE: INVALID HASH", { status: 400 });
    }

    const tx = db.getCmiTransactionByOid(verification.orderId);
    if (!tx) {
      console.error("CMI Callback: Transaction not found for oid", verification.orderId);
      return new NextResponse("FAILURE: TRANSACTION NOT FOUND", { status: 404 });
    }

    if (verification.isSuccess) {
      // 1. Update Transaction
      db.updateCmiTransaction(tx.id, {
        status: "captured",
        authCode: verification.authCode,
        cmiTransId: verification.transId,
        hashVerified: true,
      });

      // 2. Confirm Reservation
      const res = db.getReservation(tx.reservationId);
      if (res && res.paymentStatus !== "paid") {
        db.updateReservationStatus(res.id, {
          bookingStatus: "confirmed",
          paymentStatus: "paid",
        });

        // 3. Confirm with Hostaway API
        createHostawayReservation({
          listingMapId: res.propertyId,
          guestName: `${res.guestFirstName} ${res.guestLastName}`,
          guestFirstName: res.guestFirstName,
          guestLastName: res.guestLastName,
          guestEmail: res.guestEmail,
          guestPhone: res.guestPhone,
          numberOfGuests: res.numberOfGuests,
          arrivalDate: res.checkInDate,
          departureDate: res.checkOutDate,
          totalPrice: res.totalPriceMad,
          currency: "MAD",
        }).catch((err) => console.error("Hostaway confirmation error:", err));

        // 4. Lock calendar nights on Hostaway (arrival date up to day before departure)
        const lastNight = new Date(`${res.checkOutDate}T00:00:00Z`);
        lastNight.setUTCDate(lastNight.getUTCDate() - 1);
        const lastNightStr = lastNight.toISOString().split("T")[0];

        updateHostawayCalendar(res.propertyId, {
          startDate: res.checkInDate,
          endDate: lastNightStr,
          isAvailable: 0,
        }).catch((err) => console.error("Hostaway calendar lock error:", err));
      }

      // CMI Gateway standard acknowledgement protocol
      return new NextResponse("ACTION=POSTAUTH", {
        status: 200,
        headers: { "Content-Type": "text/plain" },
      });
    } else {
      // Payment Declined / Interrupted
      db.updateCmiTransaction(tx.id, {
        status: "declined",
        responseCode: verification.response,
      });

      db.updateReservationStatus(tx.reservationId, {
        bookingStatus: "cancelled",
        paymentStatus: "failed",
      });

      return new NextResponse("APPROVED=NO", { status: 200 });
    }
  } catch (err: any) {
    console.error("Error in CMI callback:", err);
    return new NextResponse("FAILURE: SERVER ERROR", { status: 500 });
  }
}
