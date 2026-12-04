import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store/database";
import { extractTransferProofInfo, renderCheckInTemplate } from "@/lib/policies/firmPolicy";

export async function GET(req: NextRequest) {
  await db.hydrateFromSupabase();
  const { searchParams } = new URL(req.url);
  const syncParam = searchParams.get("sync");
  await db.syncFromHostawayLive({ force: syncParam === "1" });
  const code = searchParams.get("code");
  const oid = searchParams.get("oid");
  const id = searchParams.get("id");

  if (oid) {
    const tx = db.getCmiTransactionByOid(oid);
    if (tx) {
      const res = db.getReservation(tx.reservationId);
      return NextResponse.json({ transaction: tx, reservation: res });
    }
    // Search in reservation codes as well
    const res = db.getReservation(oid);
    if (res) return NextResponse.json({ reservation: res });
  }

  if (code || id) {
    const res = db.getReservation(code || id || "");
    if (res) {
      const proof = extractTransferProofInfo(res.internalNotes);
      let propertyAccess: {
        accessCode: string;
        wifiSsid: string;
        wifiPassword: string;
        renderedInstructions: string;
      } | null = null;

      if (res.paymentStatus === "paid" && proof.docsVerified) {
        const prop = db.getPropertyById(res.propertyId);
        propertyAccess = {
          accessCode: prop?.accessCode || "4829",
          wifiSsid: prop?.wifiSsid || "LuxeHaven_Residence",
          wifiPassword: prop?.wifiPassword || "WelcomeToLuxeHaven2026",
          renderedInstructions: renderCheckInTemplate(prop?.checkInInstructions, {
            guestName: `${res.guestFirstName} ${res.guestLastName}`.trim(),
            propertyName: res.propertyName,
            checkInDate: res.checkInDate,
            checkOutDate: res.checkOutDate,
            confirmationCode: res.confirmationCode,
            accessCode: prop?.accessCode || "4829",
            wifiSsid: prop?.wifiSsid || "LuxeHaven_Residence",
            wifiPassword: prop?.wifiPassword || "WelcomeToLuxeHaven2026",
          }),
        };
      }

      return NextResponse.json({ reservation: res, propertyAccess });
    }
    return NextResponse.json({ error: "Reservation not found" }, { status: 404 });
  }

  // Admin list
  const reservations = db.getAllReservations();
  return NextResponse.json({ reservations });
}
