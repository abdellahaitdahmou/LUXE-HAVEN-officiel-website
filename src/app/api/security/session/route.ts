import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME, readSessionClaims } from "@/lib/auth/session";
import {
  GUARD_CHALLENGE_COOKIE,
  GUARD_SESSION_COOKIE,
  GuardChallengeClaims,
  GuardSessionClaims,
  signGuardClaims,
  verifyGuardClaims,
} from "@/lib/buildingCheckin/auth";
import { buildingCheckinStore } from "@/lib/buildingCheckin/store";
import { DEMO_CHECKIN_SAMPLES, isBuildingCheckinLiveMode } from "@/lib/buildingCheckin/config";
import { db } from "@/lib/store/database";

export const dynamic = "force-dynamic";

function buildBuildingScopeResponse(buildingId: string, linkId?: string) {
  const building = buildingCheckinStore.getBuilding(buildingId);
  if (!building) return null;

  const allProps = db.getAllPropertiesAdmin();
  const apartments = building.propertyIds
    .map((pid) => allProps.find((p) => p.id === pid))
    .filter(Boolean)
    .map((p) => ({
      id: p!.id,
      // Never expose marketing listing titles to guards — only the building/unit address
      name:
        building.propertyLabels?.[p!.id]?.trim() ||
        p!.address?.trim() ||
        building.address?.trim() ||
        "Appartement",
    }));

  const link = linkId ? buildingCheckinStore.getGuardLink(linkId) : null;
  const linkQuota = link
    ? {
        maxGuests: link.maxGuests,
        submittedCount: link.submittedCount,
        remainingGuests: Math.max(0, link.maxGuests - link.submittedCount),
      }
    : { maxGuests: 1, submittedCount: 0, remainingGuests: 1 };

  const liveModeEnabled = isBuildingCheckinLiveMode();
  return {
    building: { id: building.id, name: building.name, city: building.city },
    apartments,
    linkQuota,
    liveModeEnabled,
    demoSamples: liveModeEnabled ? [] : DEMO_CHECKIN_SAMPLES,
  };
}

export async function GET(req: NextRequest) {
  await db.hydrateFromSupabase();

  const sessionToken = req.cookies.get(GUARD_SESSION_COOKIE)?.value;
  const session = await verifyGuardClaims<GuardSessionClaims>(sessionToken, "session");
  if (session && buildingCheckinStore.isLinkActive(session.linkId, session.buildingId)) {
    const scope = buildBuildingScopeResponse(session.buildingId, session.linkId);
    if (scope) {
      return NextResponse.json({ authenticated: true, ...scope });
    }
  }

  const challengeToken = req.cookies.get(GUARD_CHALLENGE_COOKIE)?.value;
  const challenge = await verifyGuardClaims<GuardChallengeClaims>(challengeToken, "challenge");
  if (challenge && buildingCheckinStore.isLinkActive(challenge.linkId, challenge.buildingId)) {
    const building = buildingCheckinStore.getBuilding(challenge.buildingId);
    const staffToken = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
    const staff = await readSessionClaims(staffToken);
    if (building) {
      return NextResponse.json({
        authenticated: false,
        challengeActive: true,
        building: { id: building.id, name: building.name, city: building.city },
        hasStaffSession: Boolean(staff),
        liveModeEnabled: isBuildingCheckinLiveMode(),
      });
    }
  }

  return NextResponse.json({ error: "Session invalide ou expirée" }, { status: 401 });
}

export async function POST(req: NextRequest) {
  await db.hydrateFromSupabase();
  const body = await req.json().catch(() => ({}));
  const { action, token, passcode } = body || {};

  // Step 1: Exchange URL token for short-lived challenge cookie (then client removes token from URL)
  if (action === "init_token") {
    const check = buildingCheckinStore.validateRawToken(String(token || ""));
    if (!check.valid || !check.link || !check.building) {
      const msg =
        check.reason === "approved"
          ? "Ce lien a déjà été validé et clôturé par l'administrateur."
          : check.reason === "revoked"
          ? "Ce lien de sécurité a été révoqué."
          : check.reason === "rotated"
          ? "Ce lien a été remplacé par un nouveau lien."
          : check.reason === "expired"
          ? "Ce lien de sécurité a expiré."
          : "Lien de sécurité invalide.";
      return NextResponse.json({ error: msg, reason: check.reason }, { status: 403 });
    }

    const challengeCookie = await signGuardClaims({
      kind: "challenge",
      buildingId: check.building.id,
      linkId: check.link.id,
    });

    const staffToken = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
    const staff = await readSessionClaims(staffToken);

    const res = NextResponse.json({
      status: "challenge_ready",
      building: { id: check.building.id, name: check.building.name, city: check.building.city },
      linkLabel: check.link.label,
      hasStaffSession: Boolean(staff),
      liveModeEnabled: isBuildingCheckinLiveMode(),
    });

    res.cookies.set(GUARD_CHALLENGE_COOKIE, challengeCookie, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 15 * 60,
    });
    return res;
  }

  // Step 2: Verify guard via building PIN or existing staff sign-in -> issue 30-min building-scoped session
  if (action === "verify") {
    const challengeToken = req.cookies.get(GUARD_CHALLENGE_COOKIE)?.value;
    const challenge = await verifyGuardClaims<GuardChallengeClaims>(challengeToken, "challenge");
    if (!challenge || !buildingCheckinStore.isLinkActive(challenge.linkId, challenge.buildingId)) {
      return NextResponse.json(
        { error: "Lien expiré ou révoqué. Veuillez scanner le nouveau QR code." },
        { status: 403 }
      );
    }

    const staffToken = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
    const staff = await readSessionClaims(staffToken);

    let verifiedBy = "";
    if (body.useStaffSession && staff) {
      verifiedBy = `staff:${staff.email}`;
    } else {
      const ok = await buildingCheckinStore.verifyLinkPasscode(challenge.linkId, String(passcode || ""));
      if (!ok) {
        return NextResponse.json({ error: "Code d'accès gardien incorrect." }, { status: 401 });
      }
      verifiedBy = `guard:${challenge.linkId}`;
    }

    const sessionCookie = await signGuardClaims({
      kind: "session",
      buildingId: challenge.buildingId,
      linkId: challenge.linkId,
      verifiedBy,
    });

    const scope = buildBuildingScopeResponse(challenge.buildingId, challenge.linkId);
    const res = NextResponse.json({ authenticated: true, ...scope });
    res.cookies.set(GUARD_SESSION_COOKIE, sessionCookie, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 30 * 60,
    });
    res.cookies.delete(GUARD_CHALLENGE_COOKIE);
    return res;
  }

  return NextResponse.json({ error: "Action non reconnue" }, { status: 400 });
}

export async function DELETE() {
  const res = NextResponse.json({ status: "signed_out" });
  res.cookies.delete(GUARD_SESSION_COOKIE);
  res.cookies.delete(GUARD_CHALLENGE_COOKIE);
  return res;
}
