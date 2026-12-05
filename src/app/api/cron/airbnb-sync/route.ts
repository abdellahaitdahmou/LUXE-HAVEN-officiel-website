import { NextRequest, NextResponse } from "next/server";
import { syncAllAirbnbIcals } from "@/lib/ical/airbnbSync";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const revalidate = 0;

export async function GET(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET_KEY;
  const authHeader = req.headers.get("authorization");
  const querySecret = req.nextUrl.searchParams.get("secret");

  if (cronSecret && authHeader !== `Bearer ${cronSecret}` && querySecret !== cronSecret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const results = await syncAllAirbnbIcals();
  return NextResponse.json({ status: "success", synced: results.length, results });
}
