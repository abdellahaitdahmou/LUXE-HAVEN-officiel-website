import { NextRequest, NextResponse } from "next/server";
import {
  GUARD_SESSION_COOKIE,
  GuardSessionClaims,
  verifyGuardClaims,
} from "@/lib/buildingCheckin/auth";
import { buildingCheckinStore } from "@/lib/buildingCheckin/store";
import { isBuildingCheckinLiveMode } from "@/lib/buildingCheckin/config";
import { sendBuildingCheckinAlertEmail } from "@/lib/notifications/managerEmail";
import { db } from "@/lib/store/database";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  await db.hydrateFromSupabase();

  const sessionToken = req.cookies.get(GUARD_SESSION_COOKIE)?.value;
  const session = await verifyGuardClaims<GuardSessionClaims>(sessionToken, "session");
  if (!session || !buildingCheckinStore.isLinkActive(session.linkId, session.buildingId)) {
    return NextResponse.json(
      { error: "Session expirée ou lien révoqué. Veuillez vous reconnecter." },
      { status: 401 }
    );
  }

  try {
    const body = await req.json();
    const {
      propertyId,
      documentType,
      fullName,
      documentNumber,
      confirmedByGuard,
      ocrUsed,
      idempotencyKey,
      isDemoSubmission,
    } = body || {};

    const liveEnabled = isBuildingCheckinLiveMode();
    const isDemo = !liveEnabled || Boolean(isDemoSubmission);

    if (!liveEnabled && isDemoSubmission === false) {
      return NextResponse.json(
        { error: "Le mode réel est désactivé (CNDP requis). Utilisez uniquement le mode démo." },
        { status: 403 }
      );
    }

    if (!propertyId || !["passport", "national_id"].includes(String(documentType))) {
      return NextResponse.json(
        { error: "Veuillez sélectionner un appartement et un type de document valide." },
        { status: 400 }
      );
    }

    const cleanName = String(fullName || "").trim();
    const cleanDoc = String(documentNumber || "").trim();
    if (cleanName.length < 2 || cleanDoc.length < 4) {
      return NextResponse.json(
        { error: "Nom complet et numéro de document requis." },
        { status: 400 }
      );
    }

    if (!confirmedByGuard) {
      return NextResponse.json(
        { error: "Veuillez confirmer l'exactitude des informations avant l'envoi." },
        { status: 400 }
      );
    }

    if (!idempotencyKey || String(idempotencyKey).length < 8) {
      return NextResponse.json({ error: "Clé d'idempotence manquante." }, { status: 400 });
    }

    const building = buildingCheckinStore.getBuilding(session.buildingId);
    if (!building) {
      return NextResponse.json({ error: "Bâtiment introuvable." }, { status: 404 });
    }

    if (!building.propertyIds.includes(String(propertyId))) {
      return NextResponse.json(
        { error: "Cet appartement n'appartient pas au bâtiment autorisé." },
        { status: 403 }
      );
    }

    const { checkin, duplicate } = buildingCheckinStore.submitCheckin({
      buildingId: session.buildingId,
      propertyId: String(propertyId),
      linkId: session.linkId,
      idempotencyKey: String(idempotencyKey),
      documentType,
      fullName: cleanName,
      documentNumber: cleanDoc,
      ocrUsed: Boolean(ocrUsed),
      confirmedByGuard: true,
      isDemo,
    });

    if (!duplicate) {
      await sendBuildingCheckinAlertEmail({
        buildingName: building.name,
        referenceCode: checkin.referenceCode,
        isDemo,
      }).catch(() => {});
    }

    const updatedLink = buildingCheckinStore.getGuardLink(session.linkId);
    const linkQuota = updatedLink
      ? {
          maxGuests: updatedLink.maxGuests,
          submittedCount: updatedLink.submittedCount,
          remainingGuests: Math.max(0, updatedLink.maxGuests - updatedLink.submittedCount),
        }
      : undefined;

    return NextResponse.json({
      status: "success",
      referenceCode: checkin.referenceCode,
      duplicate,
      isDemo,
      linkQuota,
    });
  } catch (err: any) {
    const msg = String(err?.message || "");
    return NextResponse.json(
      {
        error: msg.startsWith("Nombre maximum")
          ? msg
          : "Impossible d'enregistrer l'arrivée.",
      },
      { status: 400 }
    );
  }
}
