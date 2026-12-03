import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store/database";
import { updateHostawayCalendar } from "@/lib/hostaway/client";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { reservationId, amount } = await req.json();

    const res = db.getReservation(reservationId);
    if (!res) {
      return NextResponse.json({ error: "Reservation not found" }, { status: 404 });
    }

    const refundMad = amount ? Number(amount) : res.totalPriceMad;

    // Update reservation
    db.updateReservationStatus(reservationId, {
      bookingStatus: "cancelled",
      paymentStatus: refundMad >= res.totalPriceMad ? "refunded" : "partially_refunded",
    });

    // Release calendar days back to available
    const start = new Date(res.checkInDate);
    const end = new Date(res.checkOutDate);
    const dates: string[] = [];
    for (let cur = new Date(start); cur < end; cur.setDate(cur.getDate() + 1)) {
      dates.push(cur.toISOString().split("T")[0]);
    }

    db.updateCalendarDays(res.propertyId, dates, {
      status: "available",
      isAvailable: true,
      channelName: undefined,
      guestName: undefined,
    });

    // Push two-way unblock to live Hostaway API so OTA channels (Airbnb, Booking.com) are re-opened
    let hostawayUpdated = false;
    if (dates.length > 0) {
      try {
        const haRes = await updateHostawayCalendar(res.propertyId, {
          startDate: dates[0],
          endDate: dates[dates.length - 1],
          isAvailable: 1,
        });
        hostawayUpdated = Boolean(haRes?.success);
      } catch (err) {
        console.error("Error releasing Hostaway calendar on refund:", err);
      }
    }

    return NextResponse.json({
      status: "success",
      message: `Refund of ${refundMad} MAD registered successfully`,
      reservationId,
      refundedAmount: refundMad,
      datesReleased: dates.length,
      hostawayCalendarReleased: hostawayUpdated,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
