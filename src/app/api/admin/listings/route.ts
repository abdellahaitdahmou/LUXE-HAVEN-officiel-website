import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store/database";

export const dynamic = "force-dynamic";

// Admin-only (protected by middleware: /api/admin/*)
export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, updates } = body || {};
    if (!id || !updates || typeof updates !== "object") {
      return NextResponse.json({ error: "Missing listing id or updates" }, { status: 400 });
    }

    await db.hydrateFromSupabase();
    const updated = db.updateProperty(String(id), updates);
    if (!updated) {
      return NextResponse.json({ error: "Listing not found" }, { status: 404 });
    }

    return NextResponse.json({
      status: "success",
      property: updated,
      properties: db.getAllPropertiesAdmin(),
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Update failed" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  let ids: string[] = [];
  try {
    const body = await req.json();
    if (Array.isArray(body?.ids)) ids = body.ids.map(String);
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (ids.length === 0) {
    return NextResponse.json({ error: "No listing ids provided" }, { status: 400 });
  }

  await db.hydrateFromSupabase();

  const removed: string[] = [];
  const notFound: string[] = [];
  for (const id of ids) {
    const ok = await db.removeProperty(id);
    (ok ? removed : notFound).push(id);
  }

  return NextResponse.json({
    status: "success",
    removed,
    notFound,
    properties: db.getAllPropertiesAdmin(),
  });
}
