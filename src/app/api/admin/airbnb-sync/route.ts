import { NextRequest, NextResponse } from "next/server";
import { syncAllAirbnbIcals, syncPropertyFromAirbnbIcal } from "@/lib/ical/airbnbSync";
import { db } from "@/lib/store/database";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const revalidate = 0;

// Admin-only (protected by middleware: /api/admin/*)
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const { propertyId, icsUrl } = body || {};

    if (propertyId) {
      await db.hydrateFromSupabase();
      const prop = db.getPropertyById(String(propertyId));
      const targetUrl = String(icsUrl || prop?.airbnbIcalUrl || "").trim();
      if (!targetUrl) {
        return NextResponse.json(
          { error: "Please save an Airbnb iCal URL for this listing first" },
          { status: 400 }
        );
      }

      if (icsUrl && prop && icsUrl.trim() !== prop.airbnbIcalUrl) {
        db.updateProperty(prop.id, { airbnbIcalUrl: icsUrl.trim() });
      }

      const result = await syncPropertyFromAirbnbIcal(String(propertyId), targetUrl);
      if (!result.ok) {
        return NextResponse.json({ error: result.error || "Sync failed" }, { status: 400 });
      }
      return NextResponse.json({ status: "success", result });
    }

    const results = await syncAllAirbnbIcals();
    return NextResponse.json({ status: "success", results });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Airbnb iCal sync failed" }, { status: 500 });
  }
}
