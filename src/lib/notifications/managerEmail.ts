import nodemailer from "nodemailer";
import { Reservation } from "@/lib/store/database";
import { BANK_TRANSFER_INFO } from "@/lib/policies/firmPolicy";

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

  return deliverEmail({ to: recipients, subject, html, text });
}

async function deliverEmail({
  to,
  subject,
  html,
  text,
}: {
  to: string[];
  subject: string;
  html: string;
  text: string;
}): Promise<{ sent: boolean; recipients: string[]; reason?: string }> {
  if (to.length === 0) {
    return { sent: false, recipients: [], reason: "No recipients" };
  }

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
          to,
          subject,
          html,
          text,
        }),
      });
      if (!res.ok) {
        const errBody = await res.text();
        console.error("[Email][Resend Error]", errBody);
        return { sent: false, recipients: to, reason: errBody };
      }
      return { sent: true, recipients: to };
    } catch (err: any) {
      console.error("[Email][Resend Exception]", err);
      return { sent: false, recipients: to, reason: err.message };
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

      const from = process.env.SMTP_FROM || `"Luxe Haven" <service@luxehaven.ma>`;
      await transporter.sendMail({
        from,
        replyTo: "service@luxehaven.ma",
        to: to.join(", "),
        subject,
        text,
        html,
      });
      return { sent: true, recipients: to };
    } catch (err: any) {
      console.error("[Email][SMTP Error]", err);
      return { sent: false, recipients: to, reason: err.message };
    }
  }

  console.warn(
    `[Email] Skipped (no RESEND_API_KEY or SMTP_HOST/SMTP_USER/SMTP_PASS configured). Recipients: ${to.join(", ")}`
  );
  return { sent: false, recipients: to, reason: "No email provider configured" };
}

/**
 * Automated email sent to the guest when Admin confirms their bank transfer.
 * Instructs the guest to send all guests' ID/Passport documents via WhatsApp
 * before receiving private check-in details.
 */
export async function sendGuestBookingConfirmedEmail(
  reservation: Reservation
): Promise<{ sent: boolean; recipients: string[]; reason?: string }> {
  const guestEmail = String(reservation.guestEmail || "").trim();
  if (!guestEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail)) {
    return { sent: false, recipients: [], reason: "Invalid guest email" };
  }

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://www.luxehaven.ma").replace(/\/$/, "");
  const stayPassUrl = `${appUrl}/booking/${reservation.confirmationCode}`;
  const whatsappUrl = `https://wa.me/${BANK_TRANSFER_INFO.whatsappNumber}?text=${encodeURIComponent(
    `Hello Luxe Haven, my booking ${reservation.confirmationCode} (${reservation.propertyName}) is confirmed. Here are the ID/Passport documents for all ${reservation.numberOfGuests} guest(s):`
  )}`;

  const subject = `[Luxe Haven] Booking Confirmed (${reservation.confirmationCode}) — Send Guest Documents via WhatsApp`;

  const html = `
    <div style="font-family: Arial, Helvetica, sans-serif; background:#FAF7EF; padding:24px; color:#211D18;">
      <div style="max-width:600px; margin:0 auto; background:#ffffff; border:1px solid #E5DED1; border-radius:16px; overflow:hidden;">
        <div style="background:#211D18; color:#DFBA69; padding:22px 24px;">
          <div style="font-size:11px; letter-spacing:2px; text-transform:uppercase; opacity:0.85;">Luxe Haven Morocco</div>
          <h2 style="margin:6px 0 0; font-size:20px; color:#ffffff;">Your Reservation Is Confirmed!</h2>
        </div>

        <div style="padding:24px; font-size:14px; line-height:1.6;">
          <p style="margin-top:0;">Dear <strong>${reservation.guestFirstName} ${reservation.guestLastName}</strong>,</p>
          <p>We have verified your bank transfer and your stay at <strong>${reservation.propertyName}</strong> is officially <strong>confirmed</strong>.</p>

          <table style="width:100%; border-collapse:collapse; font-size:13px; margin:16px 0;">
            <tr><td style="padding:8px 0; color:#6b6359; border-bottom:1px solid #f0ebe1;">Confirmation Code</td><td style="padding:8px 0; font-weight:bold; text-align:right; border-bottom:1px solid #f0ebe1;">${reservation.confirmationCode}</td></tr>
            <tr><td style="padding:8px 0; color:#6b6359; border-bottom:1px solid #f0ebe1;">Check-in</td><td style="padding:8px 0; font-weight:bold; text-align:right; border-bottom:1px solid #f0ebe1;">${reservation.checkInDate} (from 15:00)</td></tr>
            <tr><td style="padding:8px 0; color:#6b6359; border-bottom:1px solid #f0ebe1;">Check-out</td><td style="padding:8px 0; font-weight:bold; text-align:right; border-bottom:1px solid #f0ebe1;">${reservation.checkOutDate} (by 11:00)</td></tr>
            <tr><td style="padding:8px 0; color:#6b6359;">Guests</td><td style="padding:8px 0; font-weight:bold; text-align:right;">${reservation.numberOfGuests} guest(s)</td></tr>
          </table>

          <div style="background:#FFFBEB; border:1px solid #FDE68A; border-radius:12px; padding:16px; margin:18px 0;">
            <div style="font-weight:bold; color:#92400E; margin-bottom:6px;">Required Next Step to Receive Check-In Details</div>
            <p style="margin:0 0 10px; font-size:13px; color:#78350F;">
              In accordance with Moroccan hospitality regulations, please send <strong>photos/scans of all guests' IDs or Passports</strong> (and marriage certificate if applicable for Moroccan mixed groups) to our confirmation WhatsApp number below.
            </p>
            <p style="margin:0; font-size:13px; color:#78350F;">
              Once our team verifies all guest documents, your private <strong>check-in details, lockbox PIN, and Wi-Fi credentials</strong> will be unlocked and sent to you.
            </p>
          </div>

          <div style="margin-top:20px; display:flex; gap:10px; flex-wrap:wrap;">
            <a href="${whatsappUrl}" style="display:inline-block; background:#059669; color:#ffffff; text-decoration:none; padding:12px 18px; border-radius:999px; font-size:13px; font-weight:bold; margin-right:8px;">
              Send Guest Documents on WhatsApp (+${BANK_TRANSFER_INFO.whatsappNumber})
            </a>
            <a href="${stayPassUrl}" style="display:inline-block; background:#211D18; color:#DFBA69; text-decoration:none; padding:12px 18px; border-radius:999px; font-size:13px; font-weight:bold;">
              Open Your Guest Stay Pass
            </a>
          </div>
        </div>
      </div>
    </div>
  `;

  const text = [
    `Dear ${reservation.guestFirstName} ${reservation.guestLastName},`,
    `Your reservation ${reservation.confirmationCode} at ${reservation.propertyName} (${reservation.checkInDate} -> ${reservation.checkOutDate}) is CONFIRMED!`,
    ``,
    `REQUIRED NEXT STEP TO RECEIVE CHECK-IN DETAILS:`,
    `Please send photos of all guests' IDs or Passports (and marriage certificate if applicable) on WhatsApp:`,
    `${whatsappUrl}`,
    ``,
    `Once our team verifies all guest documents, your check-in details, lockbox PIN, and Wi-Fi credentials will be unlocked on your Guest Stay Pass:`,
    `${stayPassUrl}`,
  ].join("\n");

  return deliverEmail({ to: [guestEmail], subject, html, text });
}

/**
 * Automated email sent to the guest once Admin verifies their WhatsApp documents
 * and unlocks private check-in details.
 */
export async function sendGuestCheckInUnlockedEmail(
  reservation: Reservation
): Promise<{ sent: boolean; recipients: string[]; reason?: string }> {
  const guestEmail = String(reservation.guestEmail || "").trim();
  if (!guestEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail)) {
    return { sent: false, recipients: [], reason: "Invalid guest email" };
  }

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://www.luxehaven.ma").replace(/\/$/, "");
  const stayPassUrl = `${appUrl}/booking/${reservation.confirmationCode}`;
  const subject = `[Luxe Haven] Check-In Details Unlocked — ${reservation.confirmationCode}`;

  const html = `
    <div style="font-family: Arial, Helvetica, sans-serif; background:#FAF7EF; padding:24px; color:#211D18;">
      <div style="max-width:600px; margin:0 auto; background:#ffffff; border:1px solid #E5DED1; border-radius:16px; overflow:hidden;">
        <div style="background:#211D18; color:#DFBA69; padding:22px 24px;">
          <div style="font-size:11px; letter-spacing:2px; text-transform:uppercase; opacity:0.85;">Luxe Haven Morocco</div>
          <h2 style="margin:6px 0 0; font-size:20px; color:#ffffff;">Your Check-In Details Are Now Unlocked</h2>
        </div>
        <div style="padding:24px; font-size:14px; line-height:1.6;">
          <p style="margin-top:0;">Dear <strong>${reservation.guestFirstName} ${reservation.guestLastName}</strong>,</p>
          <p>Thank you for providing your guest documents! Your private access instructions, lockbox PIN, and Wi-Fi credentials for <strong>${reservation.propertyName}</strong> are now unlocked on your Guest Stay Pass.</p>
          <div style="margin-top:20px;">
            <a href="${stayPassUrl}" style="display:inline-block; background:#211D18; color:#DFBA69; text-decoration:none; padding:12px 20px; border-radius:999px; font-size:13px; font-weight:bold;">
              View Check-In Details & Stay Pass
            </a>
          </div>
        </div>
      </div>
    </div>
  `;

  const text = `Dear ${reservation.guestFirstName} ${reservation.guestLastName},\nYour guest documents are verified! Your check-in details for ${reservation.propertyName} (${reservation.confirmationCode}) are now unlocked here:\n${stayPassUrl}`;

  return deliverEmail({ to: [guestEmail], subject, html, text });
}

/**
 * Automated email sent to the guest from service@luxehaven.ma right after
 * placing a 24h bank transfer hold, with RIB/IBAN & proof upload link.
 */
export async function sendGuestBookingReceivedEmail(
  reservation: Reservation
): Promise<{ sent: boolean; recipients: string[]; reason?: string }> {
  const guestEmail = String(reservation.guestEmail || "").trim();
  if (!guestEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail)) {
    return { sent: false, recipients: [], reason: "Invalid guest email" };
  }

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://www.luxehaven.ma").replace(/\/$/, "");
  const stayPassUrl = `${appUrl}/booking/${reservation.confirmationCode}`;
  const subject = `[Luxe Haven] Dates Held (24h) — Complete Bank Transfer (${reservation.confirmationCode})`;

  const html = `
    <div style="font-family: Arial, Helvetica, sans-serif; background:#FAF7EF; padding:24px; color:#211D18;">
      <div style="max-width:600px; margin:0 auto; background:#ffffff; border:1px solid #E5DED1; border-radius:16px; overflow:hidden;">
        <div style="background:#211D18; color:#DFBA69; padding:22px 24px;">
          <div style="font-size:11px; letter-spacing:2px; text-transform:uppercase; opacity:0.85;">Luxe Haven Morocco</div>
          <h2 style="margin:6px 0 0; font-size:20px; color:#ffffff;">Your Dates Are Held for 24 Hours</h2>
        </div>

        <div style="padding:24px; font-size:14px; line-height:1.6;">
          <p style="margin-top:0;">Dear <strong>${reservation.guestFirstName} ${reservation.guestLastName}</strong>,</p>
          <p>Thank you for reserving <strong>${reservation.propertyName}</strong> (${reservation.checkInDate} → ${reservation.checkOutDate}).</p>

          <div style="background:#FAF7EF; border:1px solid #E5DED1; border-radius:12px; padding:16px; margin:16px 0; font-size:13px;">
            <div><strong>Amount Due:</strong> ${Number(reservation.totalPriceMad || 0).toLocaleString()} MAD</div>
            <div><strong>Beneficiary:</strong> ${BANK_TRANSFER_INFO.beneficiary} (${BANK_TRANSFER_INFO.bankName})</div>
            <div><strong>RIB:</strong> <span style="font-family:monospace;">${BANK_TRANSFER_INFO.rib}</span></div>
            <div><strong>IBAN:</strong> <span style="font-family:monospace;">${BANK_TRANSFER_INFO.iban}</span> (SWIFT: ${BANK_TRANSFER_INFO.swift})</div>
            <div><strong>Transfer Reference:</strong> <span style="font-family:monospace;">${reservation.confirmationCode}</span></div>
          </div>

          <p style="font-size:13px;">After completing your bank transfer, please upload your transfer receipt document on your Guest Stay Pass so we can confirm your booking:</p>

          <div style="margin-top:18px;">
            <a href="${stayPassUrl}" style="display:inline-block; background:#211D18; color:#DFBA69; text-decoration:none; padding:12px 20px; border-radius:999px; font-size:13px; font-weight:bold;">
              Upload Transfer Proof on Stay Pass
            </a>
          </div>
        </div>
      </div>
    </div>
  `;

  const text = [
    `Dear ${reservation.guestFirstName} ${reservation.guestLastName},`,
    `Your dates at ${reservation.propertyName} (${reservation.checkInDate} -> ${reservation.checkOutDate}) are held for 24 hours.`,
    `Amount Due: ${reservation.totalPriceMad} MAD`,
    `Beneficiary: ${BANK_TRANSFER_INFO.beneficiary} (${BANK_TRANSFER_INFO.bankName})`,
    `RIB: ${BANK_TRANSFER_INFO.rib}`,
    `IBAN: ${BANK_TRANSFER_INFO.iban} (SWIFT: ${BANK_TRANSFER_INFO.swift})`,
    `Reference: ${reservation.confirmationCode}`,
    ``,
    `Upload your transfer proof document here to confirm your booking: ${stayPassUrl}`,
  ].join("\n");

  return deliverEmail({ to: [guestEmail], subject, html, text });
}
