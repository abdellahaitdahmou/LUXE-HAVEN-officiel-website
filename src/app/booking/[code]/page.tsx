"use client";

import React, { useEffect, useState, useMemo } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { useTranslation } from "@/lib/translations";
import {
  BANK_TRANSFER_INFO,
  calculateFirmCancellation,
  extractTransferProofInfo,
} from "@/lib/policies/firmPolicy";
import {
  CheckCircle2,
  Key,
  Wifi,
  MessageSquare,
  Lock,
  Landmark,
  Copy,
  Check,
  Edit3,
  XCircle,
  AlertTriangle,
  X,
  Upload,
  FileText,
  ExternalLink,
  Clock,
  RefreshCw,
  FileCheck2,
} from "lucide-react";

export default function BookingGuestPassPage() {
  const params = useParams();
  const { t, formatCurrency, locale } = useTranslation();

  const code = Array.isArray(params?.code) ? params.code[0] : (params?.code as string) || "";
  const [reservation, setReservation] = useState<any>(null);
  const [propertyAccess, setPropertyAccess] = useState<{
    accessCode: string;
    wifiSsid: string;
    wifiPassword: string;
    renderedInstructions: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Bank transfer proof document & reference submission
  const [transferRefInput, setTransferRefInput] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [isUploadingProof, setIsUploadingProof] = useState(false);
  const [showReplaceProof, setShowReplaceProof] = useState(false);

  // Edit Reservation Modal
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editCheckIn, setEditCheckIn] = useState("");
  const [editCheckOut, setEditCheckOut] = useState("");
  const [editGuests, setEditGuests] = useState(2);
  const [editPhone, setEditPhone] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Cancel Reservation Modal
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [isCancelling, setIsCancelling] = useState(false);

  useEffect(() => {
    if (code) {
      fetch(`/api/bookings?code=${encodeURIComponent(code)}`, { cache: "no-store" })
        .then((res) => res.json())
        .then((data) => {
          if (data && data.reservation) {
            setReservation(data.reservation);
            if (data.propertyAccess) setPropertyAccess(data.propertyAccess);
            setEditCheckIn(data.reservation.checkInDate);
            setEditCheckOut(data.reservation.checkOutDate);
            setEditGuests(data.reservation.numberOfGuests || 2);
            setEditPhone(data.reservation.guestPhone || "");
            setEditNotes(data.reservation.guestNotes || "");
          }
        })
        .catch((err) => console.error(err))
        .finally(() => setLoading(false));
    }
  }, [code]);

  const handleCopy = (label: string, value: string) => {
    navigator.clipboard?.writeText(value);
    setCopiedField(label);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const firmPolicyQuote = useMemo(() => {
    if (!reservation) return null;
    return calculateFirmCancellation(
      reservation.checkInDate,
      Number(reservation.totalPriceMad || 0),
      reservation.paymentStatus
    );
  }, [reservation]);

  const handleUploadTransferProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proofFile || !reservation) return;
    setIsUploadingProof(true);
    setActionFeedback(null);
    try {
      const formData = new FormData();
      formData.append("code", reservation.confirmationCode);
      formData.append("file", proofFile);
      if (transferRefInput.trim()) {
        formData.append("transferReference", transferRefInput.trim());
      }

      const res = await fetch("/api/bookings/transfer-proof", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to upload payment proof");
      if (data.reservation) setReservation(data.reservation);
      setProofFile(null);
      setTransferRefInput("");
      setShowReplaceProof(false);
      setActionFeedback({ type: "success", text: data.message });
    } catch (err: any) {
      setActionFeedback({ type: "error", text: err.message });
    } finally {
      setIsUploadingProof(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reservation) return;
    setIsSavingEdit(true);
    setActionFeedback(null);
    try {
      const res = await fetch("/api/bookings/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: reservation.confirmationCode,
          action: "edit",
          checkInDate: editCheckIn,
          checkOutDate: editCheckOut,
          numberOfGuests: editGuests,
          guestPhone: editPhone,
          guestNotes: editNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to update reservation");
      if (data.reservation) setReservation(data.reservation);
      setEditModalOpen(false);
      setActionFeedback({
        type: "success",
        text: "Reservation updated successfully and calendar synchronized.",
      });
    } catch (err: any) {
      setActionFeedback({ type: "error", text: err.message });
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!reservation) return;
    setIsCancelling(true);
    setActionFeedback(null);
    try {
      const res = await fetch("/api/bookings/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: reservation.confirmationCode,
          action: "cancel",
          cancelReason,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to cancel reservation");
      if (data.reservation) setReservation(data.reservation);
      setCancelModalOpen(false);
      setActionFeedback({
        type: "success",
        text: `Reservation cancelled under our Firm Policy (${data.policyQuote?.refundPercent ?? 0}% refund). Dates have been released.`,
      });
    } catch (err: any) {
      setActionFeedback({ type: "error", text: err.message });
    } finally {
      setIsCancelling(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-brand-ivory flex flex-col justify-between">
        <Navbar />
        <div className="p-20 text-center text-xs text-brand-taupe">Loading reservation pass...</div>
        <Footer />
      </div>
    );
  }

  if (!reservation) {
    return (
      <div className="min-h-screen bg-brand-ivory flex flex-col justify-between">
        <Navbar />
        <main className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
          <h1 className="font-serif text-2xl font-bold text-brand-charcoal">
            Reservation Not Found
          </h1>
          <p className="text-xs text-brand-taupe">
            We could not find a stay matching confirmation code <strong>{code}</strong>.
          </p>
          <Link href="/" className="btn-luxe-primary inline-flex px-6 py-3 rounded-full text-xs">
            Return to Home
          </Link>
        </main>
        <Footer />
      </div>
    );
  }

  const isCancelled = reservation.bookingStatus === "cancelled";
  const isPaid = reservation.paymentStatus === "paid";
  const proofInfo = extractTransferProofInfo(reservation.internalNotes);
  const docsVerified = proofInfo.docsVerified;
  const whatsappHref = `https://wa.me/${BANK_TRANSFER_INFO.whatsappNumber}?text=${encodeURIComponent(
    `Hello Luxe Haven, here is my booking ${reservation.confirmationCode} (${reservation.propertyName}) for ${reservation.checkInDate} to ${reservation.checkOutDate}.`
  )}`;
  const whatsappDocsHref = `https://wa.me/${BANK_TRANSFER_INFO.whatsappNumber}?text=${encodeURIComponent(
    `Hello Luxe Haven, my booking ${reservation.confirmationCode} (${reservation.propertyName}) is confirmed. Here are the ID/Passport documents for all ${reservation.numberOfGuests} guest(s):`
  )}`;

  return (
    <div className="min-h-screen bg-brand-ivory flex flex-col justify-between">
      <Navbar />

      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 w-full flex-1 space-y-6">
        {actionFeedback && (
          <div
            className={`p-4 rounded-2xl border text-xs font-semibold flex items-center gap-2 animate-in fade-in ${
              actionFeedback.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-rose-50 border-rose-200 text-rose-800"
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{actionFeedback.text}</span>
          </div>
        )}

        {/* Pass Header & Self-Service Controls */}
        <div className="bg-white rounded-3xl border border-brand-stone p-6 sm:p-8 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-serif text-2xl sm:text-3xl font-bold text-brand-charcoal">
                {reservation.confirmationCode}
              </span>
              <span
                className={`text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full ${
                  isCancelled
                    ? "bg-rose-100 text-rose-800"
                    : isPaid
                    ? "bg-emerald-100 text-emerald-800"
                    : proofInfo.proofUrl
                    ? "bg-blue-100 text-blue-800"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {isCancelled
                  ? "Cancelled"
                  : isPaid
                  ? t.bookingPage.statusPaid
                  : proofInfo.proofUrl
                  ? "Proof Submitted • Awaiting Confirmation"
                  : "Upload Transfer Proof to Confirm"}
              </span>
            </div>
            <p className="text-xs text-brand-taupe mt-1">
              Official Guest Stay Pass • Manage your bank transfer, dates, or cancellation below.
            </p>
          </div>

          <div className="w-full md:w-auto grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
            {!isCancelled && (
              <>
                <button
                  type="button"
                  onClick={() => setEditModalOpen(true)}
                  className="btn-luxe-secondary px-3.5 h-[44px] min-h-[44px] rounded-xl text-xs w-full sm:w-auto justify-center"
                >
                  <Edit3 className="w-3.5 h-3.5 text-brand-bronze" />
                  <span>Edit Stay</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCancelModalOpen(true)}
                  className="px-3.5 h-[44px] min-h-[44px] rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors w-full sm:w-auto"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Cancel Booking</span>
                </button>
              </>
            )}

            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="col-span-2 sm:col-span-1 flex items-center justify-center gap-2 px-4 h-[44px] min-h-[44px] rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors shadow-sm"
            >
              <MessageSquare className="w-4 h-4" />
              <span>WhatsApp Concierge</span>
            </a>
          </div>
        </div>

        {/* Bank Transfer Payment Instructions (Shown while Unpaid & Active) */}
        {!isCancelled && !isPaid && (
          <div className="bg-white rounded-3xl border-2 border-brand-gold/70 p-6 sm:p-8 space-y-5 shadow-md">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-brand-stone">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-brand-charcoal text-brand-gold flex items-center justify-center shrink-0">
                  <Landmark className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-serif text-lg font-bold text-brand-charcoal">
                    Complete Your Bank Transfer (24-Hour Date Hold)
                  </h2>
                  <p className="text-xs text-brand-taupe">
                    Transfer <strong>{formatCurrency(reservation.totalPriceMad)}</strong> using your confirmation code{" "}
                    <strong className="text-brand-charcoal font-mono">{reservation.confirmationCode}</strong> as the payment reference.
                  </p>
                </div>
              </div>
              <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-bold">
                Due: {formatCurrency(reservation.totalPriceMad)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-brand-ivory/70 border border-brand-stone">
                <div className="text-[10px] font-bold uppercase text-brand-taupe">Beneficiary</div>
                <div className="font-bold text-brand-charcoal mt-0.5">{BANK_TRANSFER_INFO.beneficiary}</div>
                <div className="text-[11px] text-brand-taupe mt-0.5">{BANK_TRANSFER_INFO.bankName}</div>
              </div>

              <div className="p-3.5 rounded-2xl bg-brand-ivory/70 border border-brand-stone flex items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] font-bold uppercase text-brand-taupe">Transfer Reference (Label)</div>
                  <div className="font-mono font-bold text-brand-bronze text-sm mt-0.5">
                    {reservation.confirmationCode}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy("ref", reservation.confirmationCode)}
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-brand-stone text-[11px] font-semibold flex items-center gap-1"
                >
                  {copiedField === "ref" ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-brand-bronze" />}
                  <span>{copiedField === "ref" ? "Copied" : "Copy"}</span>
                </button>
              </div>

              <div className="p-3.5 rounded-2xl bg-brand-ivory/70 border border-brand-stone flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase text-brand-taupe">RIB (Morocco)</div>
                  <div className="font-mono font-bold text-brand-charcoal mt-0.5 truncate">
                    {BANK_TRANSFER_INFO.rib}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy("rib", BANK_TRANSFER_INFO.rib)}
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-brand-stone text-[11px] font-semibold flex items-center gap-1 shrink-0"
                >
                  {copiedField === "rib" ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-brand-bronze" />}
                  <span>{copiedField === "rib" ? "Copied" : "Copy"}</span>
                </button>
              </div>

              <div className="p-3.5 rounded-2xl bg-brand-ivory/70 border border-brand-stone flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase text-brand-taupe">
                    IBAN (SWIFT: {BANK_TRANSFER_INFO.swift})
                  </div>
                  <div className="font-mono font-bold text-brand-charcoal mt-0.5 truncate">
                    {BANK_TRANSFER_INFO.iban}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy("iban", BANK_TRANSFER_INFO.iban)}
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-brand-stone text-[11px] font-semibold flex items-center gap-1 shrink-0"
                >
                  {copiedField === "iban" ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-brand-bronze" />}
                  <span>{copiedField === "iban" ? "Copied" : "Copy"}</span>
                </button>
              </div>
            </div>

            {/* Step 2: Mandatory Payment Proof Document Upload */}
            <div className="pt-3 border-t border-brand-stone space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-brand-charcoal">
                    Step 2: Upload Payment Proof Document (Required to Confirm Booking)
                  </h3>
                  <p className="text-[11px] text-brand-taupe mt-0.5">
                    After sending your bank transfer, upload your bank receipt (PDF, JPG, PNG, or WEBP) so our team can verify and confirm your stay.
                  </p>
                </div>
                {proofInfo.proofUrl && (
                  <button
                    type="button"
                    onClick={() => setShowReplaceProof((v) => !v)}
                    className="text-[11px] font-semibold text-brand-bronze hover:underline"
                  >
                    {showReplaceProof ? "Hide Upload Form" : "Upload New Document"}
                  </button>
                )}
              </div>

              {proofInfo.rejectedReason && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold">Previous proof requires attention: </span>
                    <span>{proofInfo.rejectedReason}. Please upload a clear receipt below.</span>
                  </div>
                </div>
              )}

              {proofInfo.proofUrl && !showReplaceProof ? (
                <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                      <Clock className="w-4 h-4" />
                    </div>
                    <div className="text-xs">
                      <div className="font-bold text-blue-950">
                        Transfer Proof Received — Pending Verification
                      </div>
                      <div className="text-blue-800 mt-0.5">
                        Our concierge team is verifying your transfer to confirm your booking and unlock check-in codes.
                      </div>
                      {proofInfo.transferRef && (
                        <div className="text-[11px] font-mono text-blue-900 mt-1">
                          Reference: <strong>{proofInfo.transferRef}</strong>
                        </div>
                      )}
                    </div>
                  </div>
                  <a
                    href={proofInfo.proofUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 rounded-xl bg-white border border-blue-200 text-blue-900 text-xs font-semibold flex items-center gap-1.5 hover:bg-blue-50 shrink-0"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>View Uploaded Receipt</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              ) : (
                <form onSubmit={handleUploadTransferProof} className="space-y-3">
                  <label className="block cursor-pointer rounded-2xl border-2 border-dashed border-brand-stone hover:border-brand-bronze bg-brand-ivory/40 p-4 transition-colors">
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                      onChange={(e) => setProofFile(e.target.files?.[0] || null)}
                      className="hidden"
                    />
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-white border border-brand-stone flex items-center justify-center text-brand-bronze shrink-0">
                          <Upload className="w-4 h-4" />
                        </div>
                        <div className="text-xs">
                          <div className="font-bold text-brand-charcoal">
                            {proofFile
                              ? proofFile.name
                              : "Click to attach your bank transfer receipt (PDF or Image)"}
                          </div>
                          <div className="text-[11px] text-brand-taupe mt-0.5">
                            {proofFile
                              ? `${(proofFile.size / 1024).toFixed(1)} KB • Ready to upload`
                              : "Accepted formats: PDF, JPG, PNG, WEBP (max 8 MB)"}
                          </div>
                        </div>
                      </div>
                      <span className="px-3 py-1.5 rounded-lg bg-white border border-brand-stone text-[11px] font-semibold text-brand-charcoal shrink-0">
                        {proofFile ? "Change File" : "Browse File"}
                      </span>
                    </div>
                  </label>

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="text"
                      value={transferRefInput}
                      onChange={(e) => setTransferRefInput(e.target.value)}
                      placeholder="Optional: Bank transfer reference number..."
                      className="flex-1 min-h-[44px] px-3.5 border border-brand-stone rounded-xl text-xs focus:ring-2 focus:ring-brand-bronze focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={isUploadingProof || !proofFile}
                      className="btn-luxe-primary px-5 h-[44px] min-h-[44px] rounded-xl text-xs disabled:opacity-50"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>
                        {isUploadingProof ? "Uploading Proof..." : "Send Proof & Request Confirmation"}
                      </span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}

        {/* Property & Stay Summary */}
        <div className="bg-white rounded-3xl border border-brand-stone p-6 sm:p-8 space-y-6 shadow-sm">
          <h2 className="font-serif text-xl font-bold text-brand-charcoal pb-4 border-b border-brand-stone">
            {t.bookingPage.propertyDetails}
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <div className="text-sm font-bold text-brand-charcoal">{reservation.propertyName}</div>
              <div className="text-xs text-brand-taupe mt-1">
                {reservation.numberOfGuests} {t.property.guestsCapacity} • {reservation.numberOfNights}{" "}
                {reservation.numberOfNights > 1 ? t.common.nights : t.common.night}
              </div>
              <div className="mt-4 p-3 bg-brand-ivory rounded-xl text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-brand-taupe">{t.bookingPage.checkInTime}</span>
                  <span className="font-bold text-brand-charcoal">15:00</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-brand-taupe">{t.bookingPage.checkOutTime}</span>
                  <span className="font-bold text-brand-charcoal">11:00</span>
                </div>
              </div>
            </div>

            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-brand-taupe mb-2">
                {t.bookingPage.stayDates}
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 border border-brand-stone rounded-xl">
                  <span className="text-brand-taupe block text-[10px] uppercase font-bold">
                    {t.search.checkIn}
                  </span>
                  <span className="text-sm font-bold text-brand-charcoal block mt-0.5">
                    {reservation.checkInDate}
                  </span>
                </div>
                <div className="p-3 border border-brand-stone rounded-xl">
                  <span className="text-brand-taupe block text-[10px] uppercase font-bold">
                    {t.search.checkOut}
                  </span>
                  <span className="text-sm font-bold text-brand-charcoal block mt-0.5">
                    {reservation.checkOutDate}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Private Access Instructions — Gated by Bank Transfer Verification */}
        {!isCancelled && (
          <div className="bg-white rounded-3xl border border-brand-stone p-6 sm:p-8 space-y-6 shadow-sm">
            <div className="flex items-center justify-between pb-4 border-b border-brand-stone">
              <h2 className="font-serif text-xl font-bold text-brand-charcoal flex items-center gap-2">
                <Key className="w-5 h-5 text-brand-bronze" />
                <span>{t.bookingPage.accessGuide}</span>
              </h2>
              <span
                className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border ${
                  isPaid && docsVerified
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : isPaid
                    ? "bg-blue-50 text-blue-800 border-blue-200"
                    : "bg-amber-50 text-amber-800 border-amber-200"
                }`}
              >
                {isPaid && docsVerified
                  ? "Unlocked for Guest"
                  : isPaid
                  ? "Action Required • Send Guest Docs on WhatsApp"
                  : "Locked (Pending Transfer Verification)"}
              </span>
            </div>

            {isPaid && docsVerified ? (
              <div className="space-y-5 text-xs">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="p-5 rounded-2xl bg-brand-ivory border border-brand-stone space-y-3">
                    <div className="font-bold text-sm text-brand-charcoal flex items-center gap-2">
                      <Key className="w-4 h-4 text-brand-bronze" />
                      <span>Smart Lockbox &amp; Key Pass</span>
                    </div>
                    <div className="p-3 bg-white rounded-xl border border-brand-stone flex justify-between items-center">
                      <span className="text-brand-taupe">Door / Lockbox Code</span>
                      <span className="font-mono text-base font-bold text-brand-charcoal tracking-widest">
                        {propertyAccess?.accessCode || "4829"}
                      </span>
                    </div>
                  </div>

                  <div className="p-5 rounded-2xl bg-brand-ivory border border-brand-stone space-y-3">
                    <div className="font-bold text-sm text-brand-charcoal flex items-center gap-2">
                      <Wifi className="w-4 h-4 text-brand-bronze" />
                      <span>{t.bookingPage.wifiDetails}</span>
                    </div>
                    <div className="p-3 bg-white rounded-xl border border-brand-stone space-y-2">
                      <div className="flex justify-between">
                        <span className="text-brand-taupe">Network (SSID)</span>
                        <span className="font-bold text-brand-charcoal">
                          {propertyAccess?.wifiSsid || "LuxeHaven_Residence"}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-brand-taupe">Password</span>
                        <span className="font-mono font-bold text-brand-bronze">
                          {propertyAccess?.wifiPassword || "WelcomeToLuxeHaven2026"}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {propertyAccess?.renderedInstructions && (
                  <div className="p-5 rounded-2xl bg-brand-ivory/60 border border-brand-stone space-y-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-brand-bronze">
                      Arrival &amp; Check-In Instructions
                    </div>
                    <pre className="whitespace-pre-wrap font-sans text-xs text-brand-charcoal leading-relaxed">
                      {propertyAccess.renderedInstructions}
                    </pre>
                  </div>
                )}
              </div>
            ) : isPaid ? (
              <div className="p-5 sm:p-6 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-4 text-xs">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <MessageSquare className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <div className="font-bold text-sm text-emerald-950">
                      Booking Confirmed — Send All Guests&apos; Documents via WhatsApp
                    </div>
                    <p className="text-emerald-900 leading-relaxed">
                      Your payment is verified! To receive your private <strong>check-in details, lockbox PIN, and Wi-Fi credentials</strong>, please send photos of <strong>all guests&apos; IDs / Passports</strong> (and marriage certificate if applicable for Moroccan mixed groups) to our confirmation WhatsApp number.
                    </p>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  <span className="text-[11px] font-semibold text-emerald-900">
                    WhatsApp Concierge: +{BANK_TRANSFER_INFO.whatsappNumber}
                  </span>
                  <a
                    href={whatsappDocsHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 px-5 h-[44px] min-h-[44px] rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors shadow-sm"
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>Send Guest Documents on WhatsApp</span>
                  </a>
                </div>
              </div>
            ) : (
              <div className="p-6 rounded-2xl bg-brand-ivory/80 border border-brand-stone text-center space-y-2 text-xs">
                <Lock className="w-6 h-6 text-brand-bronze mx-auto" />
                <div className="font-bold text-brand-charcoal">
                  Smart Lockbox PIN & WiFi Credentials Protected
                </div>
                <p className="text-brand-taupe max-w-md mx-auto">
                  Private door access codes and WiFi credentials unlock once your bank transfer is confirmed and all guest IDs are verified via WhatsApp.
                </p>
              </div>
            )}
          </div>
        )}

        {/* Payment Summary & Firm Cancellation Policy */}
        <div className="bg-white rounded-3xl border border-brand-stone p-6 sm:p-8 space-y-4 shadow-sm text-xs">
          <h2 className="font-serif text-xl font-bold text-brand-charcoal pb-4 border-b border-brand-stone">
            Payment & Firm Policy Summary
          </h2>
          <div className="space-y-2">
            <div className="flex justify-between text-brand-taupe">
              <span>Payment Method</span>
              <span className="font-semibold text-brand-charcoal">Direct Bank Transfer (Virement Bancaire)</span>
            </div>
            <div className="flex justify-between text-brand-taupe">
              <span>Guest Name</span>
              <span className="font-semibold text-brand-charcoal">
                {reservation.guestFirstName} {reservation.guestLastName}
              </span>
            </div>
            <div className="flex justify-between text-brand-taupe">
              <span>Cancellation Policy</span>
              <span className="font-semibold text-brand-bronze flex items-center gap-1">
                <FileCheck2 className="w-3.5 h-3.5" />
                Firm (30+ days: 100% • 14–29 days: 50% • &lt;14 days: 0%)
              </span>
            </div>
            <div className="flex justify-between pt-3 border-t border-brand-stone text-base font-bold text-brand-charcoal">
              <span>{isPaid ? t.payment.amountPaid : "Total Amount Due"}</span>
              <span className="text-brand-bronze text-lg font-sans">
                {formatCurrency(reservation.totalPriceMad || 0)}
              </span>
            </div>
          </div>
        </div>
      </main>

      {/* Edit Reservation Modal */}
      {editModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl border border-brand-stone space-y-4 max-h-[90dvh] overflow-y-auto safe-area-bottom">
            <div className="flex items-center justify-between pb-3 border-b border-brand-stone">
              <h3 className="font-serif text-lg font-bold text-brand-charcoal">
                Edit Reservation ({reservation.confirmationCode})
              </h3>
              <button
                type="button"
                onClick={() => setEditModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-brand-stoneLight"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase text-[10px] text-brand-taupe mb-1">
                    Check-In
                  </label>
                  <input
                    type="date"
                    required
                    value={editCheckIn}
                    onChange={(e) => setEditCheckIn(e.target.value)}
                    className="w-full min-h-[42px] px-3 border border-brand-stone rounded-xl font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-[10px] text-brand-taupe mb-1">
                    Check-Out
                  </label>
                  <input
                    type="date"
                    required
                    min={editCheckIn}
                    value={editCheckOut}
                    onChange={(e) => setEditCheckOut(e.target.value)}
                    className="w-full min-h-[42px] px-3 border border-brand-stone rounded-xl font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase text-[10px] text-brand-taupe mb-1">
                    Guests
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={editGuests}
                    onChange={(e) => setEditGuests(Number(e.target.value))}
                    className="w-full min-h-[42px] px-3 border border-brand-stone rounded-xl font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-[10px] text-brand-taupe mb-1">
                    Phone
                  </label>
                  <input
                    type="tel"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full min-h-[42px] px-3 border border-brand-stone rounded-xl font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold uppercase text-[10px] text-brand-taupe mb-1">
                  Special Requests
                </label>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full p-3 border border-brand-stone rounded-xl"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  className="px-4 py-2 min-h-[42px] rounded-xl border border-brand-stone font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="btn-luxe-primary px-5 h-[42px] min-h-[42px] rounded-xl"
                >
                  {isSavingEdit && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isSavingEdit ? "Updating..." : "Save Changes"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cancel Reservation Modal (Firm Policy Calculation) */}
      {cancelModalOpen && firmPolicyQuote && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl border border-brand-stone space-y-4 max-h-[90dvh] overflow-y-auto safe-area-bottom">
            <div className="flex items-start justify-between">
              <div className="w-11 h-11 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <button
                type="button"
                onClick={() => setCancelModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-brand-stoneLight"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <h3 className="font-serif text-lg font-bold text-brand-charcoal">
                Cancel Reservation {reservation.confirmationCode}?
              </h3>
              <p className="text-xs text-brand-taupe mt-1">
                Check-in is in <strong>{firmPolicyQuote.daysUntilCheckIn} day(s)</strong> ({reservation.checkInDate}).
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-brand-ivory border border-brand-stone text-xs space-y-2">
              <div className="font-bold text-brand-charcoal">Firm Cancellation Policy Breakdown</div>
              <p className="text-brand-taupe leading-relaxed">{firmPolicyQuote.summaryEn}</p>
              <div className="pt-2 border-t border-brand-stone flex justify-between font-bold">
                <span>Estimated Refund:</span>
                <span className="text-brand-bronze">
                  {firmPolicyQuote.refundAmountMad.toLocaleString()} MAD ({firmPolicyQuote.refundPercent}%)
                </span>
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-brand-taupe mb-1">
                Cancellation Reason (Optional)
              </label>
              <input
                type="text"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g. Change of travel plans"
                className="w-full min-h-[42px] px-3 border border-brand-stone rounded-xl text-xs"
              />
            </div>

            <div className="pt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCancelModalOpen(false)}
                className="flex-1 py-2.5 rounded-xl border border-brand-stone text-xs font-semibold"
              >
                Keep Reservation
              </button>
              <button
                type="button"
                onClick={handleConfirmCancel}
                disabled={isCancelling}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                {isCancelling ? "Cancelling..." : "Confirm Cancellation"}
              </button>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
