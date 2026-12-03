"use client";

import React, { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { useTranslation } from "@/lib/translations";
import { CheckCircle2, XCircle, ArrowRight, ShieldCheck, FileText, RefreshCw, AlertCircle } from "lucide-react";

function PaymentReturnContent() {
  const searchParams = useSearchParams();
  const { t, formatCurrency, locale } = useTranslation();

  const oid = searchParams.get("oid") || "";
  const statusParam = searchParams.get("status") || "success";

  const [reservation, setReservation] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [isSuccess, setIsSuccess] = useState(statusParam === "success");

  useEffect(() => {
    // Look up transaction / reservation
    if (oid) {
      fetch(`/api/bookings?oid=${encodeURIComponent(oid)}`)
        .then((res) => res.json())
        .then((data) => {
          if (data && data.reservation) {
            setReservation(data.reservation);
            setIsSuccess(data.reservation.paymentStatus === "paid");
          }
        })
        .catch((err) => console.error(err))
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, [oid]);

  return (
    <div className="min-h-screen bg-brand-ivory flex flex-col justify-between">
      <Navbar />

      <main className="max-w-2xl mx-auto px-4 py-16 w-full flex-1 flex items-center justify-center">
        <div className="w-full bg-white rounded-3xl border border-brand-stone p-8 sm:p-10 shadow-2xl text-center space-y-6">
          {loading ? (
            <div className="py-12 space-y-4">
              <RefreshCw className="w-8 h-8 animate-spin text-brand-bronze mx-auto" />
              <h2 className="font-serif text-xl font-bold text-brand-charcoal">
                {t.payment.processingTitle}
              </h2>
              <p className="text-xs text-brand-taupe">
                {locale === "fr"
                  ? "Vérification en cours avec la passerelle bancaire marocaine..."
                  : locale === "ar"
                  ? "جاري التحقق من المعاملة مع بوابة الدفع البنكية المغربية..."
                  : "Confirming transaction with Moroccan banking gateway..."}
              </p>
            </div>
          ) : isSuccess ? (
            /* Successful Payment & Confirmation */
            <div className="space-y-6 animate-in fade-in">
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-sm">
                <CheckCircle2 className="w-10 h-10" />
              </div>

              <div>
                <span className="text-[11px] font-bold uppercase tracking-widest text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                  {locale === "fr" ? "Paiement Validé (CMI 3D Secure)" : locale === "ar" ? "تم التحقق من الدفع (CMI 3D Secure)" : "Payment Verified (CMI 3D Secure)"}
                </span>
                <h1 className="font-serif text-3xl font-bold text-brand-charcoal mt-3">
                  {t.payment.successTitle}
                </h1>
                <p className="text-sm text-brand-taupe mt-2">{t.payment.successSubtitle}</p>
              </div>

              {/* Booking Voucher Summary */}
              <div className="bg-brand-ivory/60 rounded-2xl p-5 border border-brand-stone/80 text-left text-xs space-y-3">
                <div className="flex justify-between items-center pb-2 border-b border-brand-stone/60">
                  <span className="text-brand-taupe">{t.payment.merchantRef}</span>
                  <span className="font-mono font-bold text-sm text-brand-charcoal">
                    {reservation?.confirmationCode || oid}
                  </span>
                </div>
                {reservation && (
                  <>
                    <div className="flex justify-between text-brand-taupe">
                      <span>{t.bookingPage.propertyDetails}</span>
                      <span className="font-semibold text-brand-charcoal">{reservation.propertyName}</span>
                    </div>
                    <div className="flex justify-between text-brand-taupe">
                      <span>{t.bookingPage.stayDates}</span>
                      <span className="font-semibold text-brand-charcoal">
                        {reservation.checkInDate} to {reservation.checkOutDate} ({reservation.numberOfNights} {t.common.nights})
                      </span>
                    </div>
                    <div className="flex justify-between text-brand-taupe">
                      <span>{t.search.guests}</span>
                      <span className="font-semibold text-brand-charcoal">
                        {reservation.guestFirstName} {reservation.guestLastName}
                      </span>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-brand-stone text-sm font-bold text-brand-charcoal">
                      <span>{t.payment.amountPaid}</span>
                      <span className="text-brand-bronze text-base">
                        {formatCurrency(reservation.totalPriceMad)}
                      </span>
                    </div>
                  </>
                )}
              </div>

              <div className="pt-2 flex flex-col sm:flex-row items-center gap-3">
                <Link
                  href={`/booking/${reservation?.confirmationCode || oid}`}
                  className="w-full sm:flex-1 min-h-[48px] rounded-xl bg-brand-bronze text-white font-semibold text-xs flex items-center justify-center gap-2 hover:bg-brand-bronzeHover transition-colors shadow-md"
                >
                  <FileText className="w-4 h-4" />
                  <span>{t.payment.viewBookingBtn}</span>
                </Link>
                <Link
                  href="/"
                  className="w-full sm:flex-1 min-h-[48px] rounded-xl border border-brand-stone bg-brand-ivory text-brand-charcoal font-semibold text-xs flex items-center justify-center hover:bg-brand-stoneLight transition-colors"
                >
                  {t.common.backToHome}
                </Link>
              </div>
            </div>
          ) : (
            /* Declined / Cancelled Payment */
            <div className="space-y-6 animate-in fade-in">
              <div className="w-16 h-16 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto shadow-sm">
                <XCircle className="w-10 h-10" />
              </div>

              <div>
                <span className="text-[11px] font-bold uppercase tracking-widest text-rose-700 bg-rose-50 px-3 py-1 rounded-full border border-rose-200">
                  {locale === "fr" ? "Transaction Interrompue" : locale === "ar" ? "المعاملة غير مكتملة" : "Transaction Incomplete"}
                </span>
                <h1 className="font-serif text-3xl font-bold text-brand-charcoal mt-3">
                  {t.payment.failedTitle}
                </h1>
                <p className="text-sm text-brand-taupe mt-2">{t.payment.failedSubtitle}</p>
              </div>

              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs text-left flex items-start gap-3">
                <AlertCircle className="w-5 h-5 shrink-0 text-amber-600 mt-0.5" />
                <div>
                  <strong>{locale === "fr" ? "Aucun débit n'a été prélevé." : locale === "ar" ? "لم يتم خصم أي مبالغ." : "No funds were deducted."}</strong>{" "}
                  {locale === "fr"
                    ? "Votre session de commande et vos dates peuvent être relancées immédiatement, ou vous pouvez contacter notre conciergerie via WhatsApp."
                    : locale === "ar"
                    ? "يمكنكم إعادة المحاولة فوراً أو التواصل مع خدمة الكونسيرج عبر واتساب."
                    : "Your checkout session and property dates can be retried immediately, or you can contact our concierge via WhatsApp for alternative arrangements."}
                </div>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row items-center gap-3">
                <Link
                  href="/search"
                  className="w-full sm:flex-1 min-h-[48px] rounded-xl bg-brand-bronze text-white font-semibold text-xs flex items-center justify-center gap-2 hover:bg-brand-bronzeHover transition-colors shadow-md"
                >
                  <span>{t.payment.retryBtn}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <a
                  href="https://wa.me/212661000000"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:flex-1 min-h-[48px] rounded-xl border border-brand-stone bg-brand-ivory text-brand-charcoal font-semibold text-xs flex items-center justify-center hover:bg-brand-stoneLight transition-colors"
                >
                  {t.footer.whatsappConcierge}
                </a>
              </div>
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}

export default function PaymentReturnPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-brand-ivory p-12 text-center text-xs text-brand-taupe">Verifying payment status...</div>}>
      <PaymentReturnContent />
    </Suspense>
  );
}
