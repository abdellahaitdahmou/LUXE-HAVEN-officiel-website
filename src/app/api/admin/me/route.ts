import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME, readSessionClaims } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const token = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  const claims = await readSessionClaims(token);
  if (!claims) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json({
    email: claims.email || process.env.ADMIN_EMAIL || "admin@luxehaven.ma",
    name: claims.name || process.env.ADMIN_NAME || "Administrator",
    role: "admin",
  });
}
