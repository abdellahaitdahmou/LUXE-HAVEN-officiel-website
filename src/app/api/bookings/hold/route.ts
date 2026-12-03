import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store/database";

export async function POST(req: NextRequest) {
  try {
    const { propertyId, checkIn, checkOut, sessionId } = await req.json();

    if (!propertyId || !checkIn || !checkOut) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    await db.hydrateFromSupabase();
    await db.syncFromHostawayLive({
      listingId: propertyId,
      startDate: checkIn,
      endDate: checkOut,
      force: true,
    });

    const sessId = sessionId || `sess_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const hold = db.createHold(propertyId, sessId, checkIn, checkOut);

    if (!hold) {
      return NextResponse.json(
        { error: "Dates could not be held because they are booked or currently locked by another checkout." },
        { status: 409 }
      );
    }

    return NextResponse.json({
      status: "held",
      holdId: hold.id,
      expiresAt: hold.expiresAt,
      sessionId: sessId,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
