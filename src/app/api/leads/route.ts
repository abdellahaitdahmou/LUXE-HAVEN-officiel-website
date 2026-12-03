import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store/database";

const sanitize = (val: unknown, maxLen = 300) =>
  String(val ?? "")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, maxLen);

export async function POST(req: NextRequest) {
  try {
    const { name, email, phone, city, propertyType, unitsCount, source, notes } = await req.json();

    const cleanName = sanitize(name, 100);
    const cleanEmail = sanitize(email, 120);
    const cleanPhone = sanitize(phone, 40);

    if (!cleanName || !cleanEmail || !cleanPhone) {
      return NextResponse.json({ error: "Name, email, and phone are required" }, { status: 400 });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json({ error: "Invalid email address" }, { status: 400 });
    }

    const lead = db.addOwnerInquiry({
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      city: sanitize(city || "Agadir", 80),
      propertyType: sanitize(propertyType || "Apartment", 60),
      unitsCount: Math.max(1, Math.min(100, Number(unitsCount) || 1)),
      status: "new",
      source: sanitize(source || "website_owner_page", 80),
      notes: sanitize(notes || "Direct owner submission", 1000),
    });

    return NextResponse.json({
      status: "success",
      message: "Lead recorded successfully",
      lead,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function GET() {
  await db.hydrateFromSupabase();
  return NextResponse.json(db.getOwnerInquiries());
}
