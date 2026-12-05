"use client";

import React, { useState } from "react";
import { Reservation } from "@/lib/store/database";
import { extractTransferProofInfo } from "@/lib/policies/firmPolicy";
import { AdminRole } from "./AdminHeader";
import { X, ShieldCheck, FileText, CheckCircle2, RotateCcw, ExternalLink, Landmark, AlertCircle } from "lucide-react";

interface ReservationDetailSheetProps {
  reservation: Reservation | null;
  isOpen: boolean;
  onClose: () => void;
  currentRole: AdminRole;
  onStatusUpdate?: (resId: string, bookingStatus: any, paymentStatus: any) => void;
}

export function ReservationDetailSheet({
  reservation,
  isOpen,
  onClose,
  currentRole,
  onStatusUpdate,
}: ReservationDetailSheetProps) {
  const [isRefunding, setIsRefunding] = useState(false);
  const [refundSuccess, setRefundSuccess] = useState(false);
  const [isVerifyingTransfer, setIsVerifyingTransfer] = useState(false);
  const [transferNotice, setTransferNotice] = useState<string | null>(null);

  if (!isOpen || !reservation) return null;

  const isOwner = currentRole === "owner";
  const proofInfo = extractTransferProofInfo(reservation.internalNotes);
  const isImageProof = Boolean(proofInfo.proofUrl && /\.(jpg|jpeg|png|webp)$/i.test(proofInfo.proofUrl));

  const handleTransferDecision = async (decision: "confirm" | "reject" | "verify_docs") => {
    setIsVerifyingTransfer(true);
    setTransferNotice(null);
    try {
      const res = await fetch("/api/admin/confirm-transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reservationId: reservation.id,
          decision,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setTransferNotice(data.message);
        if (onStatusUpdate) {
          onStatusUpdate(
            reservation.id,
            decision === "reject" ? "pending" : "confirmed",
            decision === "reject" ? "unpaid" : "paid"
          );
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsVerifyingTransfer(false);
    }
  };

  const handleRefund = async () => {
    if (!confirm("Confirm full CMI refund of " + reservation.totalPriceMad + " MAD?")) return;
    setIsRefunding(true);
    try {
      const res = await fetch("/api/cmi/refund", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reservationId: reservation.id }),
      });
      if (res.ok) {
        setRefundSuccess(true);
        if (onStatusUpdate) {
          onStatusUpdate(reservation.id, "cancelled", "refunded");
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsRefunding(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-black/40 backdrop-blur-xs flex justify-end animate-in fade-in">
      <div className="w-full max-w-md sm:max-w-lg bg-white h-full shadow-2xl flex flex-col justify-between overflow-y-auto animate-in slide-in-from-right duration-200">
        {/* Header */}
        <div className="p-6 border-b border-brand-stone flex items-center justify-between bg-brand-ivory/50">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-serif text-lg font-bold text-brand-charcoal">
                {reservation.confirmationCode}
              </span>
              <span
                className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full ${
                  reservation.paymentStatus === "paid"
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {reservation.paymentStatus}
              </span>
            </div>
            <div className="text-xs text-brand-taupe mt-0.5">{reservation.propertyName}</div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-brand-stoneLight transition-colors"
            aria-label="Close details"
          >
            <X className="w-5 h-5 text-brand-charcoal" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6 flex-1">
          {/* Channel and Sync banner */}
          <div className="flex items-center justify-between p-3.5 rounded-xl bg-brand-stoneLight/70 border border-brand-stone/60 text-xs">
            <div>
              <span className="font-bold text-brand-charcoal">Channel: </span>
              <span className="font-semibold text-brand-bronze">
                {(() => {
                  const raw = String(reservation.channelName || "").toLowerCase();
                  const isHostaway = reservation.id.startsWith("HA-") || Boolean(reservation.hostawayReservationId);
                  if (raw.includes("booking")) return "Booking.com";
                  if (raw.includes("airbnb")) return "Airbnb";
                  if (raw.includes("vrbo")) return "VRBO";
                  if (raw === "manual" || raw === "cash" || (isHostaway && raw === "direct")) {
                    return "Cash / Hostaway Direct Booking";
                  }
                  return "Luxe Haven Direct (Bank Transfer)";
                })()}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Direct &amp; iCal Verified</span>
            </div>
          </div>

          {/* Dates & Guests */}
          <div className="grid grid-cols-2 gap-4 p-4 rounded-xl border border-brand-stone text-xs">
            <div>
              <span className="text-[10px] uppercase font-bold text-brand-taupe block">Check-in</span>
              <span className="text-sm font-bold text-brand-charcoal block mt-0.5">
                {reservation.checkInDate}
              </span>
              <span className="text-[11px] text-brand-taupe">From 15:00</span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-brand-taupe block">Check-out</span>
              <span className="text-sm font-bold text-brand-charcoal block mt-0.5">
                {reservation.checkOutDate}
              </span>
              <span className="text-[11px] text-brand-taupe">By 11:00</span>
            </div>
            <div className="col-span-2 pt-2 border-t border-brand-stone/50 flex justify-between text-brand-taupe">
              <span>Duration</span>
              <span className="font-semibold text-brand-charcoal">{reservation.numberOfNights} Nights</span>
            </div>
            <div className="col-span-2 flex justify-between text-brand-taupe">
              <span>Guests</span>
              <span className="font-semibold text-brand-charcoal">{reservation.numberOfGuests} Guests</span>
            </div>
          </div>

          {/* Guest Information (Protected from Owner view per compliance prompt rules) */}
          <div className="space-y-3">
            <h4 className="text-xs uppercase tracking-wider font-bold text-brand-taupe">
              Guest Contact
            </h4>
            {isOwner ? (
              <div className="p-3.5 rounded-xl bg-brand-ivory border border-brand-stone text-xs text-brand-taupe italic">
                Guest personal data and direct contact are restricted for Property Owner role in accordance with Luxe Haven privacy policy.
              </div>
            ) : (
              <div className="p-4 rounded-xl border border-brand-stone space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-brand-taupe">Name</span>
                  <span className="font-bold text-brand-charcoal">
                    {reservation.guestFirstName} {reservation.guestLastName}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-brand-taupe">Email</span>
                  <span className="font-medium text-brand-charcoal">{reservation.guestEmail}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-brand-taupe">Phone</span>
                  <span className="font-medium text-brand-charcoal">{reservation.guestPhone}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-brand-taupe">Country</span>
                  <span className="font-medium text-brand-charcoal">{reservation.guestCountry}</span>
                </div>
              </div>
            )}
          </div>

          {/* Financial Breakdown (Hidden from Owner) */}
          {!isOwner && (
            <div className="space-y-3">
              <h4 className="text-xs uppercase tracking-wider font-bold text-brand-taupe">
                Financial Breakdown
              </h4>
              <div className="p-4 rounded-xl border border-brand-stone space-y-2 text-xs">
                <div className="flex justify-between text-brand-taupe">
                  <span>Nightly Rate × {reservation.numberOfNights}</span>
                  <span className="font-semibold text-brand-charcoal">{reservation.nightsTotalMad} MAD</span>
                </div>
                <div className="flex justify-between text-brand-taupe">
                  <span>Cleaning Fee</span>
                  <span className="font-semibold text-brand-charcoal">{reservation.cleaningFeeMad} MAD</span>
                </div>
                <div className="flex justify-between text-brand-taupe">
                  <span>City Tourist Tax</span>
                  <span className="font-semibold text-brand-charcoal">{reservation.cityTaxMad} MAD</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-brand-stone text-sm font-bold text-brand-charcoal">
                  <span>Total Stay Amount</span>
                  <span className="text-brand-bronze text-base">{reservation.totalPriceMad} MAD</span>
                </div>
              </div>
            </div>
          )}

          {/* Bank Transfer Proof & Verification */}
          {!isOwner && (proofInfo.proofUrl || proofInfo.transferRef || reservation.bookingStatus !== "cancelled") && (
            <div className="space-y-3">
              <h4 className="text-xs uppercase tracking-wider font-bold text-brand-taupe flex items-center gap-1.5">
                <Landmark className="w-3.5 h-3.5 text-brand-bronze" />
                <span>Bank Transfer Proof & Verification</span>
              </h4>
              <div className="p-4 rounded-xl border border-brand-stone bg-brand-ivory/40 space-y-3 text-xs">
                {proofInfo.proofUrl ? (
                  <div className="space-y-2.5">
                    {isImageProof && (
                      <a href={proofInfo.proofUrl} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-xl border border-brand-stone bg-white">
                        <img
                          src={proofInfo.proofUrl}
                          alt="Guest transfer proof"
                          className="w-full max-h-56 object-contain"
                        />
                      </a>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-emerald-700 font-semibold flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Proof Document Uploaded</span>
                      </span>
                      <a
                        href={proofInfo.proofUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-white border border-brand-stone font-semibold text-brand-charcoal hover:bg-brand-stoneLight flex items-center gap-1"
                      >
                        <span>Open Document</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>Waiting for guest to upload bank transfer proof document.</span>
                  </div>
                )}

                {proofInfo.transferRef && (
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-brand-taupe">Guest Reference:</span>
                    <span className="font-mono font-bold text-brand-charcoal">{proofInfo.transferRef}</span>
                  </div>
                )}

                {transferNotice && (
                  <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-medium">
                    {transferNotice}
                  </div>
                )}

                {reservation.paymentStatus !== "paid" && reservation.bookingStatus !== "cancelled" && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isVerifyingTransfer}
                      onClick={() => handleTransferDecision("confirm")}
                      className="flex-1 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{isVerifyingTransfer ? "Saving..." : "Confirm Payment & Booking"}</span>
                    </button>
                    {proofInfo.proofUrl && (
                      <button
                        type="button"
                        disabled={isVerifyingTransfer}
                        onClick={() => handleTransferDecision("reject")}
                        className="px-3 min-h-[40px] rounded-xl border border-rose-300 bg-white text-rose-700 hover:bg-rose-50 font-semibold transition-colors disabled:opacity-50"
                      >
                        Reject
                      </button>
                    )}
                  </div>
                )}

                {reservation.paymentStatus === "paid" && reservation.bookingStatus !== "cancelled" && (
                  <div className="pt-2 border-t border-brand-stone/60 space-y-2">
                    {proofInfo.docsVerified ? (
                      <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>Guest WhatsApp Documents Verified • Check-In Details Unlocked</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isVerifyingTransfer}
                        onClick={() => handleTransferDecision("verify_docs")}
                        className="w-full min-h-[40px] rounded-xl bg-brand-charcoal hover:bg-brand-black text-brand-gold font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{isVerifyingTransfer ? "Saving..." : "Verify Guest Docs & Unlock Check-In"}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {refundSuccess && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Full refund processed and recorded on CMI merchant gateway.</span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        {!isOwner && (
          <div className="p-6 border-t border-brand-stone bg-brand-ivory/50 flex items-center gap-3">
            {reservation.paymentStatus === "paid" && (
              <button
                type="button"
                onClick={handleRefund}
                disabled={isRefunding || refundSuccess}
                className="flex-1 min-h-[44px] rounded-xl border border-rose-300 text-rose-700 bg-white hover:bg-rose-50 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isRefunding ? "Refunding..." : "CMI Refund"}</span>
              </button>
            )}
            <a
              href={`/booking/${reservation.confirmationCode}`}
              target="_blank"
              className="flex-1 min-h-[44px] rounded-xl bg-brand-charcoal text-white hover:bg-brand-black text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
            >
              <FileText className="w-3.5 h-3.5 text-brand-gold" />
              <span>Guest Pass</span>
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
