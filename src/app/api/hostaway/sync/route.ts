import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store/database";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    await db.hydrateFromSupabase(true);

    // 1. Force sync all listings from Hostaway (imports any newly created listings, updates all details, and syncs listed/unlisted status)
    const listingSync = await db.syncListingsOnlyFromHostaway(true);

    // 2. Live sync all Hostaway listings' calendars & reservations into memory + Supabase
    const syncResult = await db.syncFromHostawayLive({ force: true });

    const allProperties = db.getAllPropertiesAdmin();

    return NextResponse.json({
      status: "success",
      message: "Hostaway listings, details, listed/unlisted statuses, reservations & calendars synchronized live",
      lastSync: db.lastHostawaySync,
      propertiesCount: allProperties.length,
      importedCount: allProperties.length,
      listedCount: listingSync.listedCount,
      unlistedCount: listingSync.unlistedCount,
      newlyAddedCount: listingSync.newlyAddedCount,
      newlyAddedIds: listingSync.newlyAddedIds,
      updatedCount: listingSync.updatedCount,
      unlistedIds: listingSync.unlistedIds,
      listingChanges: listingSync.listingChanges,
      reservationsSynced: syncResult.reservationsSynced,
      calendarDaysSynced: syncResult.syncedFromHostaway,
      hostawayConnected: syncResult.hostawayConnected,
      properties: allProperties,
    });
  } catch (err: any) {
    db.syncStatus = "error";
    return NextResponse.json(
      { status: "error", message: err.message },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const force = searchParams.get("force") === "1";
  await db.hydrateFromSupabase(force);
  const listingSync = await db.syncListingsOnlyFromHostaway(force);
  const allProperties = db.getAllPropertiesAdmin();

  return NextResponse.json({
    status: db.syncStatus,
    lastSync: db.lastHostawaySync,
    propertiesCount: allProperties.length,
    listedCount: listingSync.listedCount,
    unlistedCount: listingSync.unlistedCount,
    newlyAddedCount: listingSync.newlyAddedCount,
    newlyAddedIds: listingSync.newlyAddedIds,
    updatedCount: listingSync.updatedCount,
    unlistedIds: listingSync.unlistedIds,
    listingChanges: listingSync.listingChanges,
    reservationsCount: db.getAllReservations().length,
    properties: allProperties,
  });
}
