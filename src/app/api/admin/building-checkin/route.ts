import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME, readSessionClaims } from "@/lib/auth/session";
import { buildingCheckinStore, CheckinStatus } from "@/lib/buildingCheckin/store";
import { isBuildingCheckinLiveMode } from "@/lib/buildingCheckin/config";
import { db } from "@/lib/store/database";

export const dynamic = "force-dynamic";

async function getActor(req: NextRequest) {
  const token = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  const claims = await readSessionClaims(token);
  if (!claims) return null;
  return {
    email: claims.email || process.env.ADMIN_EMAIL || "admin@luxehaven.ma",
    role: "admin",
  };
}

export async function GET(req: NextRequest) {
  const actor = await getActor(req);
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await db.hydrateFromSupabase();

  const buildingId = req.nextUrl.searchParams.get("buildingId") || undefined;
  const date = req.nextUrl.searchParams.get("date") || undefined;
  const status = (req.nextUrl.searchParams.get("status") || undefined) as CheckinStatus | undefined;

  return NextResponse.json({
    liveModeEnabled: isBuildingCheckinLiveMode(),
    buildings: buildingCheckinStore.listBuildings(),
    links: buildingCheckinStore.listGuardLinks(buildingId),
    checkins: buildingCheckinStore.listCheckins({ buildingId, date, status }),
    auditLogs: buildingCheckinStore.listAuditLogs().slice(0, 100),
  });
}

export async function POST(req: NextRequest) {
  const actor = await getActor(req);
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await db.hydrateFromSupabase();

  try {
    const body = await req.json();
    const { action } = body || {};

    if (action === "create_building") {
      if (!String(body.name || "").trim()) {
        return NextResponse.json({ error: "Building name is required" }, { status: 400 });
      }
      const building = buildingCheckinStore.createBuilding({
        name: body.name,
        city: body.city || "Agadir",
        address: body.address,
        notes: body.notes,
        propertyIds: Array.isArray(body.propertyIds) ? body.propertyIds : [],
        propertyLabels:
          body.propertyLabels && typeof body.propertyLabels === "object" ? body.propertyLabels : undefined,
      });
      return NextResponse.json({ status: "success", building });
    }

    if (action === "update_building") {
      const updated = buildingCheckinStore.updateBuilding(String(body.id || ""), {
        name: body.name,
        city: body.city,
        address: body.address,
        notes: body.notes,
        propertyIds: Array.isArray(body.propertyIds) ? body.propertyIds : undefined,
        propertyLabels:
          body.propertyLabels && typeof body.propertyLabels === "object" ? body.propertyLabels : undefined,
      });
      if (!updated) return NextResponse.json({ error: "Building not found" }, { status: 404 });
      return NextResponse.json({ status: "success", building: updated });
    }

    if (action === "create_link") {
      const created = await buildingCheckinStore.createGuardLink({
        buildingId: String(body.buildingId || ""),
        label: body.label,
        passcode: body.passcode,
        maxGuests: body.maxGuests,
        expiresInHours: body.expiresInHours,
        createdBy: actor.email,
      });
      return NextResponse.json({ status: "success", ...created });
    }

    if (action === "rotate_link") {
      const rotated = await buildingCheckinStore.rotateGuardLink(
        String(body.linkId || ""),
        actor.email,
        body.passcode
      );
      if (!rotated) return NextResponse.json({ error: "Link not found" }, { status: 404 });
      return NextResponse.json({ status: "success", ...rotated });
    }

    if (action === "expire_link" || action === "revoke_link") {
      const nextStatus = action === "expire_link" ? "expired" : "revoked";
      const updated = buildingCheckinStore.updateLinkStatus(String(body.linkId || ""), nextStatus);
      if (!updated) return NextResponse.json({ error: "Link not found" }, { status: 404 });
      return NextResponse.json({ status: "success", link: updated });
    }

    if (action === "reveal_doc") {
      const res = buildingCheckinStore.revealDocumentNumber(String(body.checkinId || ""), actor);
      if (!res) return NextResponse.json({ error: "Check-in not found" }, { status: 404 });
      return NextResponse.json({ status: "success", ...res });
    }

    if (action === "approve_link") {
      const approved = buildingCheckinStore.approveGuardLink(String(body.linkId || ""), actor);
      if (!approved) return NextResponse.json({ error: "Link not found" }, { status: 404 });
      return NextResponse.json({ status: "success", link: approved });
    }

    if (action === "approve_checkin") {
      const res = buildingCheckinStore.approveCheckin(String(body.checkinId || ""), actor);
      if (!res) return NextResponse.json({ error: "Check-in not found" }, { status: 404 });
      return NextResponse.json({ status: "success", ...res });
    }

    if (action === "mark_needs_review") {
      const updated = buildingCheckinStore.markNeedsReview(String(body.checkinId || ""), actor);
      if (!updated) return NextResponse.json({ error: "Check-in not found" }, { status: 404 });
      return NextResponse.json({ status: "success", checkin: updated });
    }

    if (action === "mark_declared") {
      const updated = buildingCheckinStore.markDeclared(
        String(body.checkinId || ""),
        String(body.officialFilingRef || ""),
        actor
      );
      if (!updated) return NextResponse.json({ error: "Check-in not found" }, { status: 404 });
      return NextResponse.json({ status: "success", checkin: updated });
    }

    if (action === "export_csv") {
      const csv = buildingCheckinStore.exportCheckinsCsv(
        {
          buildingId: body.buildingId || undefined,
          date: body.date || undefined,
          status: body.status || undefined,
        },
        actor,
        Boolean(body.includeUnmasked)
      );
      return NextResponse.json({ status: "success", csv });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err: any) {
    const status = String(err?.message || "").startsWith("Forbidden") ? 403 : 400;
    return NextResponse.json({ error: err.message || "Request failed" }, { status });
  }
}
