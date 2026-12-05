import { NextRequest, NextResponse } from "next/server";
import { generatePropertyIcs } from "@/lib/ical/airbnbSync";

export const dynamic = "force-dynamic";

/**
 * Public iCalendar (.ics) export feed for a listing.
 * Paste https://www.luxehaven.ma/api/ical/<listingId>.ics into Airbnb -> Import Calendar.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: { propertyId: string } }
) {
  const rawId = decodeURIComponent(params.propertyId || "").replace(/\.ics$/i, "").trim();
  if (!rawId) {
    return new NextResponse("Missing property ID", { status: 400 });
  }

  const ics = await generatePropertyIcs(rawId);
  if (!ics) {
    return new NextResponse("Listing not found", { status: 404 });
  }

  return new NextResponse(ics, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="luxehaven-${rawId}.ics"`,
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
