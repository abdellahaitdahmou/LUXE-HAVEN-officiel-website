import nodemailer from "nodemailer";
import { Reservation } from "@/lib/store/database";

export type ManagerBookingEvent =
  | "new_booking"
  | "transfer_proof_uploaded"
  | "booking_edited"
  | "booking_cancelled";

/**
 * Collects all manager / admin email addresses from ADMIN_ACCOUNTS, ADMIN_EMAIL,
 * and optional MANAGER_NOTIFICATION_EMAILS (comma-separated).
 */
export function getManagerEmails(): string[] {
  const emails = new Set<string>();

  const addEmail = (raw?: unknown) => {
    const val = String(raw || "").trim().toLowerCase();
    if (val && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
      emails.add(val);
    }
  };

  if (process.env.ADMIN_ACCOUNTS) {
    try {
      const parsed = JSON.parse(process.env.ADMIN_ACCOUNTS);
      if (Array.isArray(parsed)) {
        parsed.forEach((acc) => addEmail(acc?.email));
      }
    } catch {
      // Ignore malformed ADMIN_ACCOUNTS JSON
    }
  }

  addEmail(process.env.ADMIN_EMAIL);

  if (process.env.MANAGER_NOTIFICATION_EMAILS) {
    process.env.MANAGER_NOTIFICATION_EMAILS.split(",").forEach((e) => addEmail(e));
  }

  return Array.from(emails);
}

function getEventHeading(event: ManagerBookingEvent): { badge: string; subjectPrefix: string; color: string } {
  switch (event) {
    case "new_booking":
      return { badge: "New Direct Booking (24h Hold)", subjectPrefix: "New Booking", color: "#76531E" };
    case "transfer_proof_uploaded":
      return { badge: "Payment Proof Uploaded — Action Required", subjectPrefix: "Transfer Proof Uploaded", color: "#1d4ed8" };
    case "booking_edited":
      return { badge: "Reservation Modified by Guest", subjectPrefix: "Booking Edited", color: "#b45309" };
    case "booking_cancelled":
      return { badge: "Reservation Cancelled by Guest", subjectPrefix: "Booking Cancelled", color: "#be123c" };
  }
}

export async function sendManagerBookingNotification(
  event: ManagerBookingEvent,
  reservation: Reservation,
  extra?: { proofUrl?: string; transferRef?: string; summaryNote?: string }
): Promise<{ sent: boolean; recipients: string[]; reason?: string }> {
  const recipients = getManagerEmails();
  if (recipients.length === 0) {
    return { sent: false, recipients: [], reason: "No manager email addresses found" };
  }

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://www.luxehaven.ma").replace(/\/$/, "");
  const { badge, subjectPrefix, color } = getEventHeading(event);
  const subject = `[Luxe Haven] ${subjectPrefix}: ${reservation.confirmationCode} — ${reservation.propertyName}`;

  const fullProofUrl =
    extra?.proofUrl && extra.proofUrl.startsWith("/")
      ? `${appUrl}${extra.proofUrl}`
      : extra?.proofUrl || "";

  const html = `
    <div style="font-family: Arial, Helvetica, sans-serif; background:#FAF7EF; padding:24px; color:#211D18;">
      <div style="max-width:600px; margin:0 auto; background:#ffffff; border:1px solid #E5DED1; border-radius:16px; overflow:hidden;">
        <div style="background:#211D18; color:#DFBA69; padding:20px 24px;">
          <div style="font-size:11px; letter-spacing:2px; text-transform:uppercase; opacity:0.85;">Luxe Haven Host Operations</div>
          <h2 style="margin:6px 0 0; font-size:20px; color:#ffffff;">${badge}</h2>
        </div>

        <div style="padding:24px; font-size:14px; line-height:1.6;">
          <div style="display:inline-block; background:${color}; color:#ffffff; padding:4px 10px; border-radius:999px; font-size:11px; font-weight:bold; text-transform:uppercase; margin-bottom:16px;">
            ${reservation.confirmationCode}
          </div>

          <table style="width:100%; border-collapse:collapse; font-size:13px;">
            <tr><td style="padding:8px 0; color:#6b6359; border-bottom:1px solid #f0ebe1;">Property</td><td style="padding:8px 0; font-weight:bold; text-align:right; border-bottom:1px solid #f0ebe1;">${reservation.propertyName}</td></tr>
            <tr><td style="padding:8px 0; color:#6b6359; border-bottom:1px solid #f0ebe1;">Guest</td><td style="padding:8px 0; font-weight:bold; text-align:right; border-bottom:1px solid #f0ebe1;">${reservation.guestFirstName} ${reservation.guestLastName} (${reservation.numberOfGuests} guests)</td></tr>
            <tr><td style="padding:8px 0; color:#6b6359; border-bottom:1px solid #f0ebe1;">Guest Contact</td><td style="padding:8px 0; text-align:right; border-bottom:1px solid #f0ebe1;">${reservation.guestEmail} • ${reservation.guestPhone}</td></tr>
            <tr><td style="padding:8px 0; color:#6b6359; border-bottom:1px solid #f0ebe1;">Stay Dates</td><td style="padding:8px 0; font-weight:bold; text-align:right; border-bottom:1px solid #f0ebe1;">${reservation.checkInDate} → ${reservation.checkOutDate} (${reservation.numberOfNights} nights)</td></tr>
            <tr><td style="padding:8px 0; color:#6b6359; border-bottom:1px solid #f0ebe1;">Total Amount</td><td style="padding:8px 0; font-weight:bold; color:#76531E; text-align:right; border-bottom:1px solid #f0ebe1;">${Number(reservation.totalPriceMad || 0).toLocaleString()} MAD</td></tr>
            <tr><td style="padding:8px 0; color:#6b6359;">Status</td><td style="padding:8px 0; font-weight:bold; text-align:right;">${reservation.bookingStatus} / ${reservation.paymentStatus}</td></tr>
          </table>

          ${extra?.transferRef ? `<p style="margin:14px 0 0; font-size:13px;"><strong>Transfer Reference:</strong> ${extra.transferRef}</p>` : ""}
          ${extra?.summaryNote ? `<p style="margin:10px 0 0; font-size:13px; color:#4b453e;">${extra.summaryNote}</p>` : ""}
          ${
            fullProofUrl
              ? `<div style="margin-top:16px;"><a href="${fullProofUrl}" style="display:inline-block; background:#1d4ed8; color:#ffffff; text-decoration:none; padding:10px 16px; border-radius:10px; font-size:13px; font-weight:bold;">View Uploaded Payment Proof</a></div>`
              : ""
          }

          <div style="margin-top:22px; padding-top:16px; border-top:1px solid #E5DED1;">
            <a href="${appUrl}/admin/reservations" style="display:inline-block; background:#211D18; color:#DFBA69; text-decoration:none; padding:11px 18px; border-radius:999px; font-size:13px; font-weight:bold;">
              Open Admin Reservations
            </a>
          </div>
        </div>
      </div>
    </div>
  `;

  const text = [
    `${badge} — ${reservation.confirmationCode}`,
    `Property: ${reservation.propertyName}`,
    `Guest: ${reservation.guestFirstName} ${reservation.guestLastName} (${reservation.guestEmail}, ${reservation.guestPhone})`,
    `Dates: ${reservation.checkInDate} -> ${reservation.checkOutDate} (${reservation.numberOfNights} nights, ${reservation.numberOfGuests} guests)`,
    `Total: ${reservation.totalPriceMad} MAD (${reservation.bookingStatus} / ${reservation.paymentStatus})`,
    extra?.transferRef ? `Transfer Ref: ${extra.transferRef}` : "",
    fullProofUrl ? `Proof Document: ${fullProofUrl}` : "",
    extra?.summaryNote ? `Note: ${extra.summaryNote}` : "",
    `Admin: ${appUrl}/admin/reservations`,
  ]
    .filter(Boolean)
    .join("\n");

  // 1. Resend API (if configured)
  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey) {
    try {
      const from = process.env.RESEND_FROM || "Luxe Haven <service@luxehaven.ma>";
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: recipients,
          subject,
          html,
          text,
        }),
      });
      if (!res.ok) {
        const errBody = await res.text();
        console.error("[ManagerEmail][Resend Error]", errBody);
        return { sent: false, recipients, reason: errBody };
      }
      return { sent: true, recipients };
    } catch (err: any) {
      console.error("[ManagerEmail][Resend Exception]", err);
      return { sent: false, recipients, reason: err.message };
    }
  }

  // 2. SMTP via Nodemailer (e.g. CapConnect mail.luxehaven.ma or Gmail SMTP)
  const smtpHost = process.env.SMTP_HOST;
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;

  if (smtpHost && smtpUser && smtpPass) {
    try {
      const port = Number(process.env.SMTP_PORT || 465);
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port,
        secure: port === 465,
        auth: { user: smtpUser, pass: smtpPass },
      });

      const from = process.env.SMTP_FROM || `"Luxe Haven" <${smtpUser}>`;
      await transporter.sendMail({
        from,
        to: recipients.join(", "),
        subject,
        text,
        html,
      });
      return { sent: true, recipients };
    } catch (err: any) {
      console.error("[ManagerEmail][SMTP Error]", err);
      return { sent: false, recipients, reason: err.message };
    }
  }

  console.warn(
    `[ManagerEmail] Email skipped (no RESEND_API_KEY or SMTP_HOST/SMTP_USER/SMTP_PASS configured). Recipients: ${recipients.join(", ")}`
  );
  return { sent: false, recipients, reason: "No email provider configured" };
}
