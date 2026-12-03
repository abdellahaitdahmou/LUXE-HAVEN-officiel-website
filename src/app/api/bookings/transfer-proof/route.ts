import { NextRequest, NextResponse } from "next/server";
import path from "path";
import fs from "fs/promises";
import { db } from "@/lib/store/database";
import { getSupabaseAdmin } from "@/lib/supabase/client";
import { sendManagerBookingNotification } from "@/lib/notifications/managerEmail";

export const dynamic = "force-dynamic";

const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

const MAX_FILE_BYTES = 8 * 1024 * 1024; // 8 MB
const BUCKET_NAME = "transfer-proofs";

export async function POST(req: NextRequest) {
  try {
    await db.hydrateFromSupabase();
    const formData = await req.formData();

    const code = String(formData.get("code") || "").trim();
    const transferReference = String(formData.get("transferReference") || "")
      .replace(/[<>|]/g, "")
      .trim()
      .slice(0, 100);
    const file = formData.get("file");

    if (!code) {
      return NextResponse.json({ error: "Missing confirmation code" }, { status: 400 });
    }

    const reservation = db.getReservation(code);
    if (!reservation) {
      return NextResponse.json({ error: "Reservation not found" }, { status: 404 });
    }

    if (reservation.bookingStatus === "cancelled") {
      return NextResponse.json(
        { error: "Cancelled reservations cannot accept transfer proofs" },
        { status: 400 }
      );
    }

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json(
        { error: "Please attach your bank transfer receipt or screenshot (PDF, JPG, PNG, or WEBP)" },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: "File is too large. Maximum allowed size is 8 MB." },
        { status: 400 }
      );
    }

    const extFromMime = ALLOWED_TYPES[file.type.toLowerCase()];
    const rawExt = file.name.split(".").pop()?.toLowerCase() || "";
    const safeExt =
      extFromMime ||
      (["jpg", "jpeg", "png", "webp", "pdf"].includes(rawExt) ? (rawExt === "jpeg" ? "jpg" : rawExt) : "");

    if (!safeExt) {
      return NextResponse.json(
        { error: "Unsupported file format. Please upload a PDF, JPG, PNG, or WEBP document." },
        { status: 400 }
      );
    }

    const safeCode = reservation.confirmationCode.replace(/[^a-zA-Z0-9_-]/g, "");
    const fileName = `proof-${safeCode}-${Date.now()}.${safeExt}`;
    const buffer = Buffer.from(await file.arrayBuffer());

    let proofUrl = "";

    // Upload to Supabase Storage so proofs persist across serverless deployments (Vercel)
    try {
      const supabase = getSupabaseAdmin();
      await supabase.storage.createBucket(BUCKET_NAME, { public: true }).catch(() => {});

      const { error: uploadErr } = await supabase.storage
        .from(BUCKET_NAME)
        .upload(fileName, buffer, {
          contentType: file.type || (safeExt === "pdf" ? "application/pdf" : `image/${safeExt}`),
          upsert: true,
        });

      if (uploadErr) {
        throw uploadErr;
      }

      const { data: pub } = supabase.storage.from(BUCKET_NAME).getPublicUrl(fileName);
      if (pub?.publicUrl) {
        proofUrl = pub.publicUrl;
      }
    } catch (storageErr) {
      console.warn("[Supabase Storage Upload Fallback]", storageErr);
    }

    // Local disk fallback (for local dev or VPS if Supabase Storage bucket is unreachable)
    if (!proofUrl) {
      const uploadDir = path.join(process.cwd(), "public", "uploads", "transfer-proofs");
      await fs.mkdir(uploadDir, { recursive: true });
      await fs.writeFile(path.join(uploadDir, fileName), buffer);
      proofUrl = `/uploads/transfer-proofs/${fileName}`;
    }

    const nowIso = new Date().toISOString();
    const noteParts = [
      reservation.internalNotes || "",
      `Transfer Proof: ${proofUrl}`,
      `Proof Submitted At: ${nowIso}`,
      transferReference ? `Guest Transfer Ref: ${transferReference}` : "",
    ]
      .map((s) => s.trim())
      .filter(Boolean);

    const { reservation: updated } = db.updateReservationDetails(reservation.id, {
      internalNotes: noteParts.join(" | "),
    });

    if (updated) {
      await sendManagerBookingNotification("transfer_proof_uploaded", updated, {
        proofUrl,
        transferRef: transferReference || undefined,
      }).catch((err) => console.error("Manager email error:", err));
    }

    return NextResponse.json({
      status: "success",
      proofUrl,
      message:
        "Payment proof document uploaded! Our concierge team will verify your transfer and confirm your booking shortly.",
      reservation: updated,
    });
  } catch (err: any) {
    console.error("[Transfer Proof Upload Error]", err);
    return NextResponse.json(
      { error: err.message || "Unable to upload transfer proof" },
      { status: 500 }
    );
  }
}
