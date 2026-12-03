import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store/database";

export const dynamic = "force-dynamic";

// Admin-only (protected by middleware: /api/admin/*)
export async function POST(req: NextRequest) {
  try {
    await db.hydrateFromSupabase();
    const body = await req.json();
    const { reservationId, decision, reason } = body || {};

    if (!reservationId || !["confirm", "reject"].includes(String(decision))) {
      return NextResponse.json({ error: "Invalid request parameters" }, { status: 400 });
    }

    const reservation = db.getReservation(String(reservationId));
    if (!reservation) {
      return NextResponse.json({ error: "Reservation not found" }, { status: 404 });
    }

    if (reservation.bookingStatus === "cancelled") {
      return NextResponse.json({ error: "Cannot confirm a cancelled reservation" }, { status: 400 });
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

      return NextResponse.json({
        status: "success",
        message: "Bank transfer verified and booking confirmed.",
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
