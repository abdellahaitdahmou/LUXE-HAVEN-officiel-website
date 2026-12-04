import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store/database";
import {
  sendGuestBookingConfirmedEmail,
  sendGuestCheckInUnlockedEmail,
} from "@/lib/notifications/managerEmail";

export const dynamic = "force-dynamic";

// Admin-only (protected by middleware: /api/admin/*)
export async function POST(req: NextRequest) {
  try {
    await db.hydrateFromSupabase();
    const body = await req.json();
    const { reservationId, decision, reason } = body || {};

    if (!reservationId || !["confirm", "reject", "verify_docs"].includes(String(decision))) {
      return NextResponse.json({ error: "Invalid request parameters" }, { status: 400 });
    }

    const reservation = db.getReservation(String(reservationId));
    if (!reservation) {
      return NextResponse.json({ error: "Reservation not found" }, { status: 404 });
    }

    if (reservation.bookingStatus === "cancelled") {
      return NextResponse.json({ error: "Cannot update a cancelled reservation" }, { status: 400 });
    }

    const nowIso = new Date().toISOString();

    if (decision === "confirm") {
      const nextNotes = [
        reservation.internalNotes || "",
        `Transfer Confirmed by Admin (${nowIso})`,
      ]
        .filter(Boolean)
        .join(" | ");

      const { reservation: updated } = db.updateReservationDetails(reservation.id, {
        bookingStatus: "confirmed",
        paymentStatus: "paid",
        internalNotes: nextNotes,
      });

      if (updated) {
        await sendGuestBookingConfirmedEmail(updated).catch((err) =>
          console.error("Guest confirmation email error:", err)
        );
      }

      return NextResponse.json({
        status: "success",
        message:
          "Bank transfer verified & booking confirmed. Automated confirmation email sent to guest with WhatsApp document instructions.",
        reservation: updated,
      });
    }

    if (decision === "verify_docs") {
      const nextNotes = [
        reservation.internalNotes || "",
        `Guest Docs Verified: ${nowIso}`,
      ]
        .filter(Boolean)
        .join(" | ");

      const { reservation: updated } = db.updateReservationDetails(reservation.id, {
        bookingStatus: "confirmed",
        paymentStatus: "paid",
        internalNotes: nextNotes,
      });

      if (updated) {
        const property = db.getPropertyById(updated.propertyId);
        await sendGuestCheckInUnlockedEmail(updated, property).catch((err) =>
          console.error("Guest check-in unlock email error:", err)
        );
      }

      return NextResponse.json({
        status: "success",
        message: "Guest documents verified! Check-in details are now unlocked and sent to the guest.",
        reservation: updated,
      });
    }

    const cleanReason = String(reason || "Document unreadable or transfer not yet received")
      .replace(/[<>|]/g, "")
      .trim()
      .slice(0, 150);

    const nextNotes = [
      reservation.internalNotes || "",
      `Transfer Proof Rejected: ${cleanReason} (${nowIso})`,
    ]
      .filter(Boolean)
      .join(" | ");

    const { reservation: updated } = db.updateReservationDetails(reservation.id, {
      bookingStatus: "pending",
      paymentStatus: "unpaid",
      internalNotes: nextNotes,
    });

    return NextResponse.json({
      status: "success",
      message: "Transfer proof marked as rejected. Guest can re-upload a valid document.",
      reservation: updated,
    });
  } catch (err: any) {
    console.error("[Admin Confirm Transfer Error]", err);
    return NextResponse.json(
      { error: err.message || "Unable to update transfer status" },
      { status: 500 }
    );
  }
}
