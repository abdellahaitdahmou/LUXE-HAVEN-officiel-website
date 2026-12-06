import nodemailer from "nodemailer";
import { Reservation } from "@/lib/store/database";
import { Property } from "@/lib/hostaway/mockData";
import { BANK_TRANSFER_INFO, renderCheckInTemplate } from "@/lib/policies/firmPolicy";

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

function escapeHtml(val: unknown): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildDetailRows(rows: Array<{ label: string; value: string; highlight?: boolean }>): string {
  return rows
    .map(
      (row, idx) => `
      <tr>
        <td style="padding:10px 0; font-size:13px; color:#6E655B; ${
          idx < rows.length - 1 ? "border-bottom:1px solid #EAE3D5;" : ""
        }">${escapeHtml(row.label)}</td>
        <td style="padding:10px 0; font-size:13px; text-align:right; font-weight:${
          row.highlight ? "700" : "600"
        }; color:${row.highlight ? "#76531E" : "#211D18"}; ${
          idx < rows.length - 1 ? "border-bottom:1px solid #EAE3D5;" : ""
        }">${row.value}</td>
      </tr>`
    )
    .join("");
}

function buildLuxeEmailLayout({
  preheader,
  eyebrow,
  title,
  badgeText,
  badgeBg = "#DFBA69",
  badgeColor = "#181511",
  bodyHtml,
}: {
  preheader: string;
  eyebrow: string;
  title: string;
  badgeText: string;
  badgeBg?: string;
  badgeColor?: string;
  bodyHtml: string;
}): string {
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://www.luxehaven.ma").replace(/\/$/, "");
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0; padding:0; background-color:#F5F0E6; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color:#211D18; -webkit-font-smoothing:antialiased;">
  <div style="display:none; max-height:0; overflow:hidden; opacity:0; mso-hide:all;">
    ${escapeHtml(preheader)}
  </div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F5F0E6; padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="max-width:600px; width:100%; background-color:#FFFFFF; border-radius:20px; overflow:hidden; border:1px solid #E5DED1; box-shadow:0 16px 40px -12px rgba(33,29,24,0.12);">
          <!-- Gold Hairline -->
          <tr>
            <td style="height:4px; background:linear-gradient(90deg, #76531E 0%, #DFBA69 50%, #76531E 100%); font-size:0; line-height:0;">&nbsp;</td>
          </tr>
          <!-- Obsidian Luxury Header -->
          <tr>
            <td style="background-color:#1C1814; padding:28px 32px 26px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td>
                    <div style="font-size:11px; font-weight:700; letter-spacing:3.2px; text-transform:uppercase; color:#DFBA69;">
                      LUXE HAVEN &bull; MOROCCO
                    </div>
                    <div style="font-size:10px; letter-spacing:1.4px; text-transform:uppercase; color:#A89F91; margin-top:4px;">
                      ${escapeHtml(eyebrow)}
                    </div>
                  </td>
                  <td align="right" valign="top">
                    <span style="display:inline-block; background-color:${badgeBg}; color:${badgeColor}; padding:5px 12px; border-radius:6px; font-size:10px; font-weight:700; letter-spacing:1px; text-transform:uppercase;">
                      ${escapeHtml(badgeText)}
                    </span>
                  </td>
                </tr>
              </table>
              <h1 style="margin:18px 0 0; font-family:Georgia, 'Times New Roman', serif; font-size:24px; line-height:1.28; font-weight:700; color:#FAF7EF; letter-spacing:-0.3px;">
                ${escapeHtml(title)}
              </h1>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style="padding:30px 32px 26px; font-size:14px; line-height:1.65; color:#332D26;">
              ${bodyHtml}
            </td>
          </tr>

          <!-- Luxury Footer -->
          <tr>
            <td style="background-color:#FAF7EF; border-top:1px solid #EAE3D5; padding:22px 32px; text-align:center;">
              <div style="font-size:11px; font-weight:700; letter-spacing:2px; text-transform:uppercase; color:#76531E;">
                Luxe Haven Private Residences
              </div>
              <div style="font-size:12px; color:#6E655B; margin-top:6px;">
                Agadir Bay &bull; Tamraght &bull; Taghazout &bull; Marrakech
              </div>
              <div style="font-size:12px; color:#6E655B; margin-top:8px;">
                <a href="mailto:service@luxehaven.ma" style="color:#211D18; font-weight:600; text-decoration:none;">service@luxehaven.ma</a>
                &nbsp;&bull;&nbsp;
                <a href="tel:+212528813305" style="color:#211D18; font-weight:600; text-decoration:none;">+212528813305</a>
                &nbsp;&bull;&nbsp;
                <a href="${appUrl}" style="color:#76531E; font-weight:600; text-decoration:none;">luxehaven.ma</a>
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function getEventHeading(event: ManagerBookingEvent): {
  badge: string;
  title: string;
  subjectPrefix: string;
  badgeBg: string;
  badgeColor: string;
} {
  switch (event) {
    case "new_booking":
      return {
        badge: "New 24h Hold",
        title: "New Direct Reservation Received",
        subjectPrefix: "New Booking",
        badgeBg: "#DFBA69",
        badgeColor: "#181511",
      };
    case "transfer_proof_uploaded":
      return {
        badge: "Action Required",
        title: "Guest Uploaded Payment Proof",
        subjectPrefix: "Transfer Proof Uploaded",
        badgeBg: "#2563EB",
        badgeColor: "#FFFFFF",
      };
    case "booking_edited":
      return {
        badge: "Modified",
        title: "Guest Updated Stay Details",
        subjectPrefix: "Booking Edited",
        badgeBg: "#D97706",
        badgeColor: "#FFFFFF",
      };
    case "booking_cancelled":
      return {
        badge: "Cancelled",
        title: "Reservation Cancelled by Guest",
        subjectPrefix: "Booking Cancelled",
        badgeBg: "#E11D48",
        badgeColor: "#FFFFFF",
      };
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
  const { badge, title, subjectPrefix, badgeBg, badgeColor } = getEventHeading(event);
  const subject = `[Luxe Haven] ${subjectPrefix}: ${reservation.confirmationCode} — ${reservation.propertyName}`;

  const fullProofUrl =
    extra?.proofUrl && extra.proofUrl.startsWith("/")
      ? `${appUrl}${extra.proofUrl}`
      : extra?.proofUrl || "";

  const detailsTable = buildDetailRows([
    { label: "Confirmation Code", value: `<span style="font-family:monospace; letter-spacing:0.5px;">${escapeHtml(reservation.confirmationCode)}</span>` },
    { label: "Residence", value: escapeHtml(reservation.propertyName) },
    { label: "Primary Guest", value: `${escapeHtml(reservation.guestFirstName)} ${escapeHtml(reservation.guestLastName)} (${reservation.numberOfGuests} guests)` },
    {
      label: "Guest Contact",
      value: `<a href="mailto:${escapeHtml(reservation.guestEmail)}" style="color:#76531E; text-decoration:none;">${escapeHtml(reservation.guestEmail)}</a> &bull; ${escapeHtml(reservation.guestPhone)}`,
    },
    { label: "Check-In / Out", value: `${escapeHtml(reservation.checkInDate)} &rarr; ${escapeHtml(reservation.checkOutDate)} (${reservation.numberOfNights} nights)` },
    { label: "Total Stay Amount", value: `${Number(reservation.totalPriceMad || 0).toLocaleString()} MAD`, highlight: true },
    { label: "Booking & Payment", value: `${escapeHtml(reservation.bookingStatus)} / ${escapeHtml(reservation.paymentStatus)}` },
  ]);

  const bodyHtml = `
    <p style="margin:0 0 18px;">Hello Team, a reservation update has been recorded in <strong>Luxe Haven Host Ops</strong>:</p>
    <div style="background-color:#FAF7EF; border:1px solid #E5DED1; border-radius:14px; padding:16px 20px;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
        ${detailsTable}
      </table>
    </div>
    ${
      extra?.transferRef
        ? `<div style="margin-top:16px; padding:12px 16px; background-color:#FFFDF8; border-left:3px solid #DFBA69; border-radius:6px; font-size:13px;">
             <strong>Guest Transfer Reference:</strong> <span style="font-family:monospace;">${escapeHtml(extra.transferRef)}</span>
           </div>`
        : ""
    }
    ${
      extra?.summaryNote
        ? `<div style="margin-top:16px; padding:12px 16px; background-color:#FFF5F5; border-left:3px solid #E11D48; border-radius:6px; font-size:13px; color:#881337;">
             ${escapeHtml(extra.summaryNote)}
           </div>`
        : ""
    }
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-top:24px;">
      <tr>
        ${
          fullProofUrl
            ? `<td style="padding-right:10px;">
                 <a href="${escapeHtml(fullProofUrl)}" style="display:inline-block; background-color:#1D4ED8; color:#FFFFFF; text-decoration:none; padding:12px 20px; border-radius:8px; font-size:13px; font-weight:700;">
                   View Payment Proof
                 </a>
               </td>`
            : ""
        }
        <td>
          <a href="${appUrl}/admin/reservations" style="display:inline-block; background-color:#211D18; color:#DFBA69; text-decoration:none; padding:12px 22px; border-radius:8px; font-size:13px; font-weight:700;">
            Open Admin Reservations
          </a>
        </td>
      </tr>
    </table>
  `;

  const html = buildLuxeEmailLayout({
    preheader: `${badge}: ${reservation.confirmationCode} — ${reservation.propertyName}`,
    eyebrow: "Host Operations Alert",
    title,
    badgeText: badge,
    badgeBg,
    badgeColor,
    bodyHtml,
  });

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

  // 2. SMTP via Nodemailer (CapConnect mail.luxehaven.ma)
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
  const subject = `[Luxe Haven] Dates Held (24h) — Bank Transfer Instructions (${reservation.confirmationCode})`;

  const bankRows = buildDetailRows([
    { label: "Amount Due", value: `${Number(reservation.totalPriceMad || 0).toLocaleString()} MAD`, highlight: true },
    { label: "Beneficiary", value: escapeHtml(BANK_TRANSFER_INFO.beneficiary) },
    { label: "Bank & Agency", value: escapeHtml(BANK_TRANSFER_INFO.bankName) },
    { label: "RIB (Morocco)", value: `<span style="font-family:monospace;">${escapeHtml(BANK_TRANSFER_INFO.rib)}</span>` },
    { label: "IBAN (SWIFT: " + escapeHtml(BANK_TRANSFER_INFO.swift) + ")", value: `<span style="font-family:monospace;">${escapeHtml(BANK_TRANSFER_INFO.iban)}</span>` },
    { label: "Transfer Reference", value: `<span style="font-family:monospace; color:#76531E;">${escapeHtml(reservation.confirmationCode)}</span>` },
  ]);

  const bodyHtml = `
    <p style="margin:0 0 12px;">Dear <strong>${escapeHtml(reservation.guestFirstName)} ${escapeHtml(reservation.guestLastName)}</strong>,</p>
    <p style="margin:0 0 18px;">
      Thank you for choosing <strong>Luxe Haven</strong>. Your dates at <strong>${escapeHtml(reservation.propertyName)}</strong>
      (<strong>${escapeHtml(reservation.checkInDate)}</strong> &rarr; <strong>${escapeHtml(reservation.checkOutDate)}</strong>) are exclusively held for the next <strong>24 hours</strong>.
    </p>

    <div style="background-color:#FAF7EF; border:1px solid #E5DED1; border-radius:14px; padding:16px 20px; margin-bottom:18px;">
      <div style="font-size:11px; font-weight:700; letter-spacing:1.4px; text-transform:uppercase; color:#76531E; margin-bottom:6px;">
        Direct Bank Transfer Coordinates
      </div>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
        ${bankRows}
      </table>
    </div>

    <div style="background-color:#FFFBEB; border:1px solid #FDE68A; border-radius:12px; padding:14px 18px; font-size:13px; color:#78350F;">
      <strong>Next Step:</strong> After completing your bank transfer, upload your receipt (PDF or screenshot) on your Guest Stay Pass so our concierge team can verify your payment and confirm your reservation.
    </div>

    <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-top:24px;">
      <tr>
        <td>
          <a href="${stayPassUrl}" style="display:inline-block; background-color:#211D18; color:#DFBA69; text-decoration:none; padding:13px 24px; border-radius:8px; font-size:13px; font-weight:700;">
            Upload Transfer Proof &amp; View Stay Pass
          </a>
        </td>
      </tr>
    </table>
  `;

  const html = buildLuxeEmailLayout({
    preheader: `Your dates at ${reservation.propertyName} are held for 24 hours. Upload your transfer proof to confirm.`,
    eyebrow: "Reservation Hold • 24 Hours",
    title: "Complete Your Bank Transfer",
    badgeText: reservation.confirmationCode,
    bodyHtml,
  });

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

  const stayRows = buildDetailRows([
    { label: "Confirmation Code", value: `<span style="font-family:monospace;">${escapeHtml(reservation.confirmationCode)}</span>` },
    { label: "Residence", value: escapeHtml(reservation.propertyName) },
    { label: "Check-In", value: `${escapeHtml(reservation.checkInDate)} (from 15:00)` },
    { label: "Check-Out", value: `${escapeHtml(reservation.checkOutDate)} (by 11:00)` },
    { label: "Guests", value: `${reservation.numberOfGuests} guest(s)` },
    { label: "Payment Status", value: `<span style="color:#059669;">Verified &amp; Confirmed</span>` },
  ]);

  const bodyHtml = `
    <p style="margin:0 0 12px;">Dear <strong>${escapeHtml(reservation.guestFirstName)} ${escapeHtml(reservation.guestLastName)}</strong>,</p>
    <p style="margin:0 0 18px;">
      We are pleased to confirm that your bank transfer has been verified and your stay at <strong>${escapeHtml(reservation.propertyName)}</strong> is officially <strong>confirmed</strong>.
    </p>

    <div style="background-color:#FAF7EF; border:1px solid #E5DED1; border-radius:14px; padding:16px 20px; margin-bottom:18px;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
        ${stayRows}
      </table>
    </div>

    <div style="background-color:#ECFDF5; border:1px solid #A7F3D0; border-radius:14px; padding:16px 20px; font-size:13px; color:#064E3B;">
      <div style="font-size:13px; font-weight:700; color:#065F46; margin-bottom:6px;">
        Required Before Check-In: Send All Guests&apos; Documents on WhatsApp
      </div>
      <p style="margin:0 0 8px;">
        In compliance with Moroccan hospitality regulations, please send clear photos or scans of <strong>all guests&apos; IDs or Passports</strong> (and a marriage certificate if applicable for Moroccan mixed groups) to our confirmation WhatsApp number.
      </p>
      <p style="margin:0;">
        Once our concierge team verifies your documents, your private <strong>check-in guide, lockbox PIN, and Wi-Fi credentials</strong> will be unlocked immediately.
      </p>
    </div>

    <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-top:24px;">
      <tr>
        <td style="padding-right:10px; padding-bottom:8px;">
          <a href="${whatsappUrl}" style="display:inline-block; background-color:#059669; color:#FFFFFF; text-decoration:none; padding:13px 20px; border-radius:8px; font-size:13px; font-weight:700;">
            Send Guest Docs on WhatsApp (+${BANK_TRANSFER_INFO.whatsappNumber})
          </a>
        </td>
        <td style="padding-bottom:8px;">
          <a href="${stayPassUrl}" style="display:inline-block; background-color:#211D18; color:#DFBA69; text-decoration:none; padding:13px 20px; border-radius:8px; font-size:13px; font-weight:700;">
            Open Stay Pass
          </a>
        </td>
      </tr>
    </table>
  `;

  const html = buildLuxeEmailLayout({
    preheader: `Your stay ${reservation.confirmationCode} is confirmed! Send guest IDs on WhatsApp to unlock check-in details.`,
    eyebrow: "Booking Confirmation",
    title: "Your Reservation Is Confirmed",
    badgeText: "Confirmed",
    badgeBg: "#059669",
    badgeColor: "#FFFFFF",
    bodyHtml,
  });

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
  reservation: Reservation,
  property?: Property | null
): Promise<{ sent: boolean; recipients: string[]; reason?: string }> {
  const guestEmail = String(reservation.guestEmail || "").trim();
  if (!guestEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail)) {
    return { sent: false, recipients: [], reason: "Invalid guest email" };
  }

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://www.luxehaven.ma").replace(/\/$/, "");
  const stayPassUrl = `${appUrl}/booking/${reservation.confirmationCode}`;
  const subject = `[Luxe Haven] Check-In Details Unlocked — ${reservation.confirmationCode}`;

  const renderedMessage = renderCheckInTemplate(property?.checkInInstructions, {
    guestName: `${reservation.guestFirstName} ${reservation.guestLastName}`.trim(),
    propertyName: reservation.propertyName,
    checkInDate: reservation.checkInDate,
    checkOutDate: reservation.checkOutDate,
    confirmationCode: reservation.confirmationCode,
    accessCode: property?.accessCode,
    wifiSsid: property?.wifiSsid,
    wifiPassword: property?.wifiPassword,
  });

  const accessRows = buildDetailRows([
    { label: "Door / Lockbox Code", value: `<span style="font-family:monospace; letter-spacing:1px;">${escapeHtml(property?.accessCode || "See instructions below")}</span>`, highlight: true },
    { label: "Wi-Fi Network (SSID)", value: escapeHtml(property?.wifiSsid || "LuxeHaven_Residence") },
    { label: "Wi-Fi Password", value: `<span style="font-family:monospace;">${escapeHtml(property?.wifiPassword || "See instructions below")}</span>` },
  ]);

  const bodyHtml = `
    <p style="margin:0 0 12px;">Dear <strong>${escapeHtml(reservation.guestFirstName)} ${escapeHtml(reservation.guestLastName)}</strong>,</p>
    <p style="margin:0 0 18px;">
      Thank you for completing your guest document verification. We look forward to welcoming you to <strong>${escapeHtml(reservation.propertyName)}</strong> on <strong>${escapeHtml(reservation.checkInDate)}</strong> (check-in from <strong>15:00</strong>).
    </p>

    <div style="background-color:#FAF7EF; border:1px solid #DFBA69; border-radius:14px; padding:18px 20px; margin-bottom:18px;">
      <div style="font-size:11px; font-weight:700; letter-spacing:1.4px; text-transform:uppercase; color:#76531E; margin-bottom:6px;">
        Private Access Credentials
      </div>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
        ${accessRows}
      </table>
    </div>

    <div style="background-color:#FFFDF8; border:1px solid #EAE3D5; border-radius:14px; padding:16px 20px; font-size:13px; color:#332D26; white-space:pre-line;">
      ${escapeHtml(renderedMessage)}
    </div>

    <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-top:24px;">
      <tr>
        <td>
          <a href="${stayPassUrl}" style="display:inline-block; background-color:#211D18; color:#DFBA69; text-decoration:none; padding:13px 24px; border-radius:8px; font-size:13px; font-weight:700;">
            Open Digital Stay Pass
          </a>
        </td>
      </tr>
    </table>
  `;

  const html = buildLuxeEmailLayout({
    preheader: `Your lockbox PIN, Wi-Fi, and arrival guide for ${reservation.propertyName} are now unlocked.`,
    eyebrow: "Arrival & Access Ready",
    title: "Your Check-In Details Are Unlocked",
    badgeText: "Ready for Arrival",
    badgeBg: "#DFBA69",
    badgeColor: "#181511",
    bodyHtml,
  });

  const text = `${renderedMessage}\n\nDigital Stay Pass: ${stayPassUrl}`;

  return deliverEmail({ to: [guestEmail], subject, html, text });
}

/**
 * Privacy-minimized alert sent to configured manager Gmail / staff address
 * when a building guard submits an arrival check-in.
 * Contains ONLY building label, internal reference, and secure dashboard link.
 * Never includes guest name, document number, or photo.
 */
export async function sendBuildingCheckinAlertEmail(input: {
  buildingName: string;
  referenceCode: string;
  isDemo: boolean;
}): Promise<{ sent: boolean; recipients: string[]; reason?: string }> {
  const recipients = getManagerEmails();
  if (recipients.length === 0) {
    return { sent: false, recipients: [], reason: "No manager email addresses found" };
  }

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://www.luxehaven.ma").replace(/\/$/, "");
  const dashboardUrl = `${appUrl}/admin/building-checkin`;
  const modeLabel = input.isDemo ? "DEMO MODE" : "LIVE";
  const subject = `[Luxe Haven] Building Check-in Ready (${input.referenceCode}) — ${input.buildingName}`;

  const rows = buildDetailRows([
    { label: "Building", value: escapeHtml(input.buildingName) },
    { label: "Internal Reference", value: `<span style="font-family:monospace;">${escapeHtml(input.referenceCode)}</span>`, highlight: true },
    { label: "Environment", value: escapeHtml(modeLabel) },
  ]);

  const bodyHtml = `
    <p style="margin:0 0 16px;">A building check-in submission is ready for review in your secure Luxe Haven dashboard.</p>
    <div style="background-color:#FAF7EF; border:1px solid #E5DED1; border-radius:14px; padding:16px 20px; margin-bottom:18px;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
        ${rows}
      </table>
    </div>
    <p style="margin:0 0 18px; font-size:12px; color:#6E655B;">
      For guest privacy and CNDP compliance, no identity fields or document numbers are included in email notifications.
    </p>
    <table role="presentation" cellspacing="0" cellpadding="0" border="0">
      <tr>
        <td>
          <a href="${dashboardUrl}" style="display:inline-block; background-color:#211D18; color:#DFBA69; text-decoration:none; padding:12px 22px; border-radius:8px; font-size:13px; font-weight:700;">
            Open Building Check-in Dashboard
          </a>
        </td>
      </tr>
    </table>
  `;

  const html = buildLuxeEmailLayout({
    preheader: `Check-in ${input.referenceCode} is ready for ${input.buildingName}.`,
    eyebrow: "Building Check-in Alert",
    title: "New Check-in Ready for Review",
    badgeText: input.isDemo ? "Demo" : "Received",
    badgeBg: input.isDemo ? "#D97706" : "#DFBA69",
    badgeColor: input.isDemo ? "#FFFFFF" : "#181511",
    bodyHtml,
  });

  const text = [
    `A building check-in is ready for review (${modeLabel}).`,
    `Building: ${input.buildingName}`,
    `Internal Reference: ${input.referenceCode}`,
    `Review securely in dashboard: ${dashboardUrl}`,
  ].join("\n");

  return deliverEmail({ to: recipients, subject, html, text });
}
