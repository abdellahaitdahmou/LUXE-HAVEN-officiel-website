import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store/database";
import { updateHostawayCalendar } from "@/lib/hostaway/client";

export const dynamic = "force-dynamic";

function getContiguousRanges(sortedDates: string[]): { start: string; end: string }[] {
  if (sortedDates.length === 0) return [];
  const ranges: { start: string; end: string }[] = [];
  let curStart = sortedDates[0];
  let curEnd = sortedDates[0];

  for (let i = 1; i < sortedDates.length; i++) {
    const prev = new Date(`${curEnd}T00:00:00Z`);
    prev.setUTCDate(prev.getUTCDate() + 1);
    const nextExpected = prev.toISOString().split("T")[0];
    if (sortedDates[i] === nextExpected) {
      curEnd = sortedDates[i];
    } else {
      ranges.push({ start: curStart, end: curEnd });
      curStart = sortedDates[i];
      curEnd = sortedDates[i];
    }
  }
  ranges.push({ start: curStart, end: curEnd });
  return ranges;
}

export async function GET(req: NextRequest) {
  try {
    await db.hydrateFromSupabase();

    const { searchParams } = new URL(req.url);
    const listingId = searchParams.get("listingId");
    const syncParam = searchParams.get("sync");

    const today = new Date();
    const startDefault = new Date(today);
    startDefault.setDate(startDefault.getDate() - 7);
    const endDefault = new Date(today);
    endDefault.setDate(endDefault.getDate() + 90);

    const startDate = searchParams.get("startDate") || startDefault.toISOString().split("T")[0];
    const endDate = searchParams.get("endDate") || endDefault.toISOString().split("T")[0];

    // Live sync with Hostaway API (Account #151810) by default unless sync=0
    let syncResult = {
      syncedFromHostaway: 0,
      reservationsSynced: 0,
      listingsSynced: 0,
      hostawayConnected: true,
    };

    if (syncParam !== "0") {
      syncResult = await db.syncFromHostawayLive({
        listingId: listingId || undefined,
        startDate,
        endDate,
        force: syncParam === "1",
      });
    }

    const calendarDays = listingId
      ? db.getCalendarDays(listingId, startDate, endDate)
      : db.getAllCalendarDays(startDate, endDate);

    const allReservations = db.getAllReservations();
    const reservations = listingId
      ? allReservations.filter((r) => r.propertyId === listingId)
      : allReservations;

    return NextResponse.json({
      status: "success",
      startDate,
      endDate,
      syncedFromHostaway: syncResult.syncedFromHostaway,
      reservationsSynced: syncResult.reservationsSynced,
      listingsSynced: syncResult.listingsSynced,
      hostawayConnected: syncResult.hostawayConnected,
      lastSync: db.lastHostawaySync,
      property: listingId ? db.getPropertyById(listingId) : undefined,
      properties: !listingId ? db.getAllPropertiesAdmin() : undefined,
      calendarDays,
      reservations,
    });
  } catch (err: any) {
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    await db.hydrateFromSupabase();
    const body = await req.json();
    const {
      propertyId,
      dates = [],
      startDate,
      endDate,
      status = "available",
      priceMad,
      minimumStay,
    } = body;

    if (!propertyId) {
      return NextResponse.json({ error: "Missing propertyId (Hostaway listing ID)" }, { status: 400 });
    }

    // Compute date array if startDate & endDate given
    const targetDates: string[] = [...dates];
    if (targetDates.length === 0 && startDate && endDate) {
      const s = new Date(startDate);
      const e = new Date(endDate);
      for (let d = new Date(s); d <= e; d.setDate(d.getDate() + 1)) {
        targetDates.push(d.toISOString().split("T")[0]);
      }
    }

    if (targetDates.length === 0) {
      return NextResponse.json({ error: "No dates provided" }, { status: 400 });
    }

    const sortedDates = [...targetDates].sort();
    const effectiveIsAvailable =
      body.isAvailable !== undefined
        ? (body.isAvailable === true || body.isAvailable === 1 || body.isAvailable === "true" || body.isAvailable === "1")
        : status === "available";

    // 1. Update local database + Supabase store
    db.updateCalendarDays(propertyId, sortedDates, {
      status,
      isAvailable: effectiveIsAvailable,
      priceMad: priceMad !== undefined ? Number(priceMad) : undefined,
      minimumStay: minimumStay !== undefined ? Number(minimumStay) : undefined,
    });

    // 2. Push two-way update to live Hostaway API (PUT /v1/listings/{listingId}/calendar)
    // Batch contiguous date ranges to prevent unintentionally modifying intermediate unselected dates
    const ranges = getContiguousRanges(sortedDates);
    const hostawayResults = await Promise.all(
      ranges.map((r) =>
        updateHostawayCalendar(propertyId, {
          startDate: r.start,
          endDate: r.end,
          price: priceMad !== undefined ? Number(priceMad) : undefined,
          isAvailable: effectiveIsAvailable ? 1 : 0,
          minimumStay: minimumStay !== undefined ? Number(minimumStay) : undefined,
        })
      )
    );

    const allSuccessful = hostawayResults.every((res) => res.success !== false);
    db.lastHostawaySync = new Date().toISOString();

    return NextResponse.json({
      status: "success",
      propertyId,
      ranges,
      updatedDatesCount: sortedDates.length,
      isAvailable: effectiveIsAvailable,
      hostawaySynced: allSuccessful,
      lastSync: db.lastHostawaySync,
      hostawayResponses: hostawayResults,
    });
  } catch (err: any) {
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  return PUT(req);
}
