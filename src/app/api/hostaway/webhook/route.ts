import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store/database";

export const dynamic = "force-dynamic";

export async function GET() {
  await db.hydrateFromSupabase();
  return NextResponse.json({
    status: "ok",
    service: "Luxe Haven Hostaway Webhook Receiver",
    account: "151810",
    lastSync: db.lastHostawaySync,
  });
}

export async function POST(req: NextRequest) {
  try {
    await db.hydrateFromSupabase();
    const payload = await req.json().catch(() => ({}));
    const event = String(payload.event || payload.action || "reservation.updated").toLowerCase();
    const data = payload.data || payload.result || payload;

    const listingId = String(
      data.listingMapId ||
      data.listingId ||
      payload.listingMapId ||
      payload.listingId ||
      data.id ||
      ""
    );

    // 1. If a listing was created/updated in Hostaway, sync listings immediately
    if (event.includes("listing") || (listingId && !db.getPropertyById(listingId))) {
      await db.syncListingsOnlyFromHostaway(true);
    }

    // 2. Reservation events (created, updated, cancelled, declined)
    if (event.includes("reservation") && listingId && data.arrivalDate && data.departureDate) {
      const isCancelled =
        event.includes("cancel") ||
        event.includes("decline") ||
        data.status === "cancelled" ||
        data.status === "declined";
      const guestName =
        data.guestName || `${data.guestFirstName || ""} ${data.guestLastName || ""}`.trim() || "Guest";

      const dates: string[] = [];
      const s = new Date(`${data.arrivalDate}T00:00:00Z`);
      const e = new Date(`${data.departureDate}T00:00:00Z`);
      for (let d = new Date(s); d < e; d.setUTCDate(d.getUTCDate() + 1)) {
        dates.push(d.toISOString().split("T")[0]);
      }

      if (dates.length > 0) {
        db.updateCalendarDays(listingId, dates, {
          status: isCancelled ? "available" : "reserved",
          isAvailable: isCancelled,
          channelName: isCancelled ? undefined : data.channelName || "airbnbOfficial",
          guestName: isCancelled ? undefined : guestName,
        });
      }

      // Also pull fresh live state from Hostaway API for this listing
      await db.syncFromHostawayLive({
        listingId,
        startDate: data.arrivalDate,
        endDate: data.departureDate,
        force: true,
      });
    } else if (event.includes("calendar") || event.includes("price")) {
      // 3. Calendar or price update event from Hostaway
      if (listingId) {
        await db.syncFromHostawayLive({ listingId, force: true });
      } else {
        await db.syncFromHostawayLive({ force: true });
      }
    } else if (listingId) {
      // 4. Any other event referencing a specific listing
      await db.syncFromHostawayLive({ listingId, force: true });
    } else {
      // 5. General account sync
      await db.syncFromHostawayLive({ force: true });
    }

    return NextResponse.json({
      status: "acknowledged",
      event,
      listingId: listingId || "all",
      lastSync: db.lastHostawaySync,
    });
  } catch (err: any) {
    return NextResponse.json({ status: "error", error: err.message }, { status: 400 });
  }
}
