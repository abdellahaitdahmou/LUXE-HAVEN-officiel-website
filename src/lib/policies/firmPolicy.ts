/**
 * Luxe Haven Official Bank Transfer Coordinates & Firm Cancellation Policy
 */

export const BANK_TRANSFER_INFO = {
  beneficiary: "LUXE HAVEN SARL",
  bankName: "Attijariwafa Bank — Agence AGADIR TALBORJT",
  rib: "007 010 0005031000000421 77",
  iban: "MA64 0070 1000 0503 1000 0004 2177",
  swift: "BCMAMAMC",
  currency: "MAD (Moroccan Dirham)",
  holdHours: 24,
  whatsappNumber: "212661000000",
};

export interface FirmCancellationQuote {
  daysUntilCheckIn: number;
  tier: "unpaid_hold" | "full_refund" | "partial_refund" | "non_refundable";
  refundPercent: number;
  refundAmountMad: number;
  retainedAmountMad: number;
  summaryEn: string;
  summaryFr: string;
  summaryAr: string;
}

export function calculateFirmCancellation(
  checkInDate: string,
  totalPriceMad: number,
  paymentStatus: string
): FirmCancellationQuote {
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const checkIn = new Date(`${checkInDate}T00:00:00Z`);
  const daysUntilCheckIn = Math.ceil((checkIn.getTime() - todayUtc) / 86400000);

  if (paymentStatus !== "paid") {
    return {
      daysUntilCheckIn,
      tier: "unpaid_hold",
      refundPercent: 0,
      refundAmountMad: 0,
      retainedAmountMad: 0,
      summaryEn:
        "Free cancellation — your bank transfer has not been settled yet. Cancelling will immediately release your reserved dates.",
      summaryFr:
        "Annulation gratuite — votre virement bancaire n'a pas encore été réglé. L'annulation libère immédiatement vos dates.",
      summaryAr:
        "إلغاء مجاني — لم يتم تأكيد التحويل البنكي بعد. سيؤدي الإلغاء إلى تحرير التواريخ فوراً.",
    };
  }

  if (daysUntilCheckIn >= 30) {
    return {
      daysUntilCheckIn,
      tier: "full_refund",
      refundPercent: 100,
      refundAmountMad: totalPriceMad,
      retainedAmountMad: 0,
      summaryEn: `Firm Policy (30+ days before check-in): Eligible for a 100% full refund (${totalPriceMad.toLocaleString()} MAD) via bank transfer within 3–5 business days.`,
      summaryFr: `Politique Ferme (30+ jours avant l'arrivée) : Remboursement intégral à 100% (${totalPriceMad.toLocaleString()} MAD) par virement bancaire sous 3 à 5 jours ouvrés.`,
      summaryAr: `السياسة الصارمة (30 يوماً فأكثر قبل الوصول): مؤهل لاسترداد كامل 100% (${totalPriceMad.toLocaleString()} درهم) عبر التحويل البنكي خلال 3-5 أيام عمل.`,
    };
  }

  if (daysUntilCheckIn >= 14) {
    const refundAmountMad = Math.round(totalPriceMad * 0.5);
    const retainedAmountMad = Math.max(0, totalPriceMad - refundAmountMad);
    return {
      daysUntilCheckIn,
      tier: "partial_refund",
      refundPercent: 50,
      refundAmountMad,
      retainedAmountMad,
      summaryEn: `Firm Policy (14–29 days before check-in): Eligible for a 50% refund (${refundAmountMad.toLocaleString()} MAD) via bank transfer within 3–5 business days.`,
      summaryFr: `Politique Ferme (14 à 29 jours avant l'arrivée) : Remboursement à 50% (${refundAmountMad.toLocaleString()} MAD) par virement bancaire sous 3 à 5 jours ouvrés.`,
      summaryAr: `السياسة الصارمة (14 إلى 29 يوماً قبل الوصول): مؤهل لاسترداد 50% (${refundAmountMad.toLocaleString()} درهم) عبر التحويل البنكي خلال 3-5 أيام عمل.`,
    };
  }

  return {
    daysUntilCheckIn,
    tier: "non_refundable",
    refundPercent: 0,
    refundAmountMad: 0,
    retainedAmountMad: totalPriceMad,
    summaryEn: `Firm Policy (less than 14 days before check-in): Non-refundable (0% refund). You may still edit your stay dates if available, or cancel to release the property.`,
    summaryFr: `Politique Ferme (moins de 14 jours avant l'arrivée) : Non remboursable (0%). Vous pouvez toutefois modifier vos dates selon disponibilité ou annuler.`,
    summaryAr: `السياسة الصارمة (أقل من 14 يوماً قبل الوصول): غير قابل للاسترداد (0%). يمكنك تعديل التواريخ حسب التوفر أو إلغاء الحجز.`,
  };
}

export interface TransferProofInfo {
  proofUrl: string | null;
  transferRef: string | null;
  submittedAt: string | null;
  rejectedReason: string | null;
  docsVerified: boolean;
}

export function extractTransferProofInfo(internalNotes?: string): TransferProofInfo {
  const notes = String(internalNotes || "");
  const proofMatches = [...notes.matchAll(/Transfer Proof:\s*((?:https?:\/\/|\/uploads\/transfer-proofs\/)[^\s|]+)/g)];
  const refMatches = [...notes.matchAll(/(?:Guest Transfer Ref|Transfer Ref Submitted):\s*([^|(]+)/g)];
  const timeMatches = [...notes.matchAll(/Proof Submitted At:\s*([^\s|]+)/g)];
  const rejectMatches = [...notes.matchAll(/Transfer Proof Rejected:\s*([^|]+)/g)];

  const proofUrl = proofMatches.length > 0 ? proofMatches[proofMatches.length - 1][1].trim() : null;
  const transferRef = refMatches.length > 0 ? refMatches[refMatches.length - 1][1].trim() : null;
  const submittedAt = timeMatches.length > 0 ? timeMatches[timeMatches.length - 1][1].trim() : null;
  const rejectedReason = rejectMatches.length > 0 ? rejectMatches[rejectMatches.length - 1][1].trim() : null;
  const docsVerified = notes.includes("Guest Docs Verified:");

  return { proofUrl, transferRef, submittedAt, rejectedReason, docsVerified };
}

export const DEFAULT_CHECKIN_TEMPLATE = `Welcome to {{property_name}}, {{guest_name}}!

We are delighted to host you from {{check_in_date}} (check-in from 15:00) to {{check_out_date}} (check-out by 11:00).

• Door / Lockbox Code: {{access_code}}
• Wi-Fi Network: {{wifi_ssid}}
• Wi-Fi Password: {{wifi_password}}

If you need anything during your stay, our concierge team is available on WhatsApp or +212528813305.`;

export function renderCheckInTemplate(
  template: string | undefined,
  vars: {
    guestName?: string;
    propertyName?: string;
    checkInDate?: string;
    checkOutDate?: string;
    confirmationCode?: string;
    accessCode?: string;
    wifiSsid?: string;
    wifiPassword?: string;
  }
): string {
  const source = (template && template.trim()) || DEFAULT_CHECKIN_TEMPLATE;
  return source
    .replace(/\{\{guest_name\}\}/gi, vars.guestName || "Guest")
    .replace(/\{\{property_name\}\}/gi, vars.propertyName || "Luxe Haven Residence")
    .replace(/\{\{check_in_date\}\}/gi, vars.checkInDate || "")
    .replace(/\{\{check_out_date\}\}/gi, vars.checkOutDate || "")
    .replace(/\{\{confirmation_code\}\}/gi, vars.confirmationCode || "")
    .replace(/\{\{access_code\}\}/gi, vars.accessCode || "Provided by concierge")
    .replace(/\{\{wifi_ssid\}\}/gi, vars.wifiSsid || "LuxeHaven_WiFi")
    .replace(/\{\{wifi_password\}\}/gi, vars.wifiPassword || "Provided on arrival");
}
