"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { useSupabaseProperties } from "@/lib/supabase/useProperties";
import { useTranslation } from "@/lib/translations";
import { BANK_TRANSFER_INFO } from "@/lib/policies/firmPolicy";
import {
  Lock,
  ShieldCheck,
  Landmark,
  AlertCircle,
  Clock,
  ArrowRight,
  Copy,
  Check,
  FileCheck2,
} from "lucide-react";

function CheckoutContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { t, formatCurrency, locale } = useTranslation();
  const { properties: liveProperties } = useSupabaseProperties();

  const id = Array.isArray(params?.id) ? params.id[0] : (params?.id as string) || "604976";
  const property = liveProperties.find((p) => p.id === id || p.slug === id) || liveProperties[0];

  const checkIn = searchParams.get("checkIn") || "";
  const checkOut = searchParams.get("checkOut") || "";
  const guests = Number(searchParams.get("guests") || 2);

  // Form Fields
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [country, setCountry] = useState("Morocco");
  const [specialRequests, setSpecialRequests] = useState("");
  const [transferReference, setTransferReference] = useState("");
  const [agreedToPolicies, setAgreedToPolicies] = useState(false);

  // Copy states
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Quote State
  const [quote, setQuote] = useState<any>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Hold Timer: 15 minutes countdown
  const [timeLeftSeconds, setTimeLeftSeconds] = useState(15 * 60);

  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeftSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Fetch / Calculate itemized server quote
  useEffect(() => {
    if (!checkIn || !checkOut || !property) return;

    fetch("/api/bookings/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ propertyId: property.id, checkIn, checkOut }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.error) {
          setErrorMessage(data.error);
        } else {
          setQuote(data);
        }
      })
      .catch((err) => {
        console.error("Quote fetch error", err);
      });
  }, [property?.id, checkIn, checkOut]);

  const handleCopy = (label: string, value: string) => {
    navigator.clipboard?.writeText(value);
    setCopiedField(label);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleSubmitTransferBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agreedToPolicies) {
      setErrorMessage(t.checkoutPage.acceptTermsError);
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const res = await fetch("/api/bookings/transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          propertyId: property.id,
          checkIn,
          checkOut,
          guests,
          firstName,
          lastName,
          email,
          phone,
          country,
          notes: specialRequests,
          transferReference,
        }),
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        setErrorMessage(data.error || "Failed to confirm your reservation.");
        setIsSubmitting(false);
        return;
      }

      router.push(`/booking/${data.confirmationCode}`);
    } catch (err: any) {
      setIsSubmitting(false);
      setErrorMessage("Network error while creating reservation: " + err.message);
    }
  };

  const minutes = Math.floor(timeLeftSeconds / 60);
  const seconds = timeLeftSeconds % 60;

  if (!property) {
    return (
      <div className="min-h-screen bg-brand-ivory flex flex-col justify-between">
        <Navbar />
        <main className="max-w-6xl mx-auto px-4 py-24 text-center text-sm font-medium text-brand-taupe">
          Loading checkout details...
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-brand-ivory flex flex-col justify-between">
      <Navbar />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 w-full flex-1">
        {/* Hold Countdown Header */}
        <div className="mb-8 p-4 rounded-2xl bg-amber-50 border border-amber-200/80 flex items-center justify-between text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-700" />
            <span className="font-semibold">{t.checkoutPage.holdLocked}</span>
          </div>
          <div className="font-mono font-bold text-sm text-amber-800">
            {String(minutes).padStart(2, "0")}:{String(seconds).padStart(2, "0")}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-10 items-start">
          {/* Left Column: Guest Details & Bank Transfer Instructions */}
          <div className="lg:col-span-2 space-y-8">
            <div>
              <h1 className="font-serif text-3xl font-bold text-brand-charcoal">
                {t.checkout.title}
              </h1>
              <p className="text-xs text-brand-taupe mt-1">
                {locale === "fr"
                  ? "Réservez vos dates instantanément et réglez par virement bancaire sécurisé (0% frais)."
                  : locale === "ar"
                  ? "احجز تواريخك فوراً وأتمم الدفع عبر التحويل البنكي المباشر (0% رسوم إضافية)."
                  : "Lock your dates immediately with a 24-hour reservation hold and settle via direct bank transfer (0% fee)."}
              </p>
            </div>

            <form onSubmit={handleSubmitTransferBooking} className="space-y-6">
              {/* Guest Details */}
              <div className="bg-white rounded-3xl border border-brand-stone p-6 sm:p-8 space-y-4 shadow-sm">
                <h3 className="text-xs uppercase font-bold tracking-wider text-brand-taupe pb-3 border-b border-brand-stone">
                  {t.checkout.guestInfo}
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-brand-charcoal mb-1">
                      {t.checkout.firstName} *
                    </label>
                    <input
                      type="text"
                      required
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder={locale === "fr" ? "ex. Sarah" : locale === "ar" ? "مثال: سارة" : "e.g. Sarah"}
                      className="w-full min-h-[48px] px-3.5 border border-brand-stone rounded-xl text-xs sm:text-sm focus:ring-2 focus:ring-brand-bronze focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-brand-charcoal mb-1">
                      {t.checkout.lastName} *
                    </label>
                    <input
                      type="text"
                      required
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder={locale === "fr" ? "ex. Benjelloun" : locale === "ar" ? "مثال: بنجلون" : "e.g. Benjelloun"}
                      className="w-full min-h-[48px] px-3.5 border border-brand-stone rounded-xl text-xs sm:text-sm focus:ring-2 focus:ring-brand-bronze focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-brand-charcoal mb-1">
                      {t.checkout.email} *
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="guest@example.com"
                      className="w-full min-h-[48px] px-3.5 border border-brand-stone rounded-xl text-xs sm:text-sm focus:ring-2 focus:ring-brand-bronze focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-brand-charcoal mb-1">
                      {t.checkout.phone} *
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+212 661 234567"
                      className="w-full min-h-[48px] px-3.5 border border-brand-stone rounded-xl text-xs sm:text-sm focus:ring-2 focus:ring-brand-bronze focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-brand-charcoal mb-1">
                    {t.checkout.country}
                  </label>
                  <select
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className="w-full min-h-[48px] px-3.5 border border-brand-stone rounded-xl text-xs sm:text-sm focus:ring-2 focus:ring-brand-bronze focus:outline-none bg-white"
                  >
                    <option value="Morocco">{locale === "fr" ? "Maroc" : locale === "ar" ? "المغرب" : "Morocco"}</option>
                    <option value="France">{locale === "fr" ? "France" : locale === "ar" ? "فرنسا" : "France"}</option>
                    <option value="United Kingdom">{locale === "fr" ? "Royaume-Uni" : locale === "ar" ? "المملكة المتحدة" : "United Kingdom"}</option>
                    <option value="Spain">{locale === "fr" ? "Espagne" : locale === "ar" ? "إسبانيا" : "Spain"}</option>
                    <option value="Germany">{locale === "fr" ? "Allemagne" : locale === "ar" ? "ألمانيا" : "Germany"}</option>
                    <option value="United States">{locale === "fr" ? "États-Unis" : locale === "ar" ? "الولايات المتحدة" : "United States"}</option>
                    <option value="Other">{locale === "fr" ? "Autre" : locale === "ar" ? "دولة أخرى" : "Other"}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-brand-charcoal mb-1">
                    {t.checkout.specialRequests}
                  </label>
                  <textarea
                    rows={2}
                    value={specialRequests}
                    onChange={(e) => setSpecialRequests(e.target.value)}
                    placeholder={
                      locale === "fr"
                        ? "Arrivée tardive, lit bébé, transfert aéroport..."
                        : locale === "ar"
                        ? "وصول متأخر، سرير رضيع، نقل من المطار..."
                        : "Late arrival, baby crib, or airport transfer coordination..."
                    }
                    className="w-full p-3 border border-brand-stone rounded-xl text-xs sm:text-sm focus:ring-2 focus:ring-brand-bronze focus:outline-none"
                  />
                </div>
              </div>

              {/* Direct Bank Transfer (Virement Bancaire) Payment Method Card */}
              <div className="bg-white rounded-3xl border-2 border-brand-gold/50 p-6 sm:p-8 space-y-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-brand-stone">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-brand-charcoal text-brand-gold flex items-center justify-center shrink-0">
                      <Landmark className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-serif text-base font-bold text-brand-charcoal">
                        {locale === "fr"
                          ? "Paiement par Virement Bancaire (MAD)"
                          : locale === "ar"
                          ? "الدفع عبر التحويل البنكي المباشر (درهم)"
                          : "Direct Bank Transfer (Virement Bancaire)"}
                      </h3>
                      <p className="text-[11px] text-brand-taupe">
                        {locale === "fr"
                          ? "Vos dates sont bloquées immédiatement pendant 24h le temps d'effectuer le virement."
                          : locale === "ar"
                          ? "يتم حجز تواريخك فوراً لمدة 24 ساعة لإتمام التحويل البنكي."
                          : "Your dates are held immediately for 24 hours while you complete the transfer."}
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold uppercase">
                    0% Gateway Fee
                  </span>
                </div>

                {/* Bank Coordinates */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3.5 rounded-2xl bg-brand-ivory/70 border border-brand-stone">
                    <div className="text-[10px] font-bold uppercase text-brand-taupe">Beneficiary</div>
                    <div className="font-bold text-brand-charcoal mt-0.5">{BANK_TRANSFER_INFO.beneficiary}</div>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-brand-ivory/70 border border-brand-stone">
                    <div className="text-[10px] font-bold uppercase text-brand-taupe">Bank & Branch</div>
                    <div className="font-bold text-brand-charcoal mt-0.5">{BANK_TRANSFER_INFO.bankName}</div>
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
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-brand-stone text-[11px] font-semibold text-brand-charcoal hover:bg-brand-stoneLight flex items-center gap-1 shrink-0"
                    >
                      {copiedField === "rib" ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-brand-bronze" />
                      )}
                      <span>{copiedField === "rib" ? "Copied" : "Copy"}</span>
                    </button>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-brand-ivory/70 border border-brand-stone flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase text-brand-taupe">
                        IBAN (SWIFT: {BANK_TRANSFER_INFO.swift})
                      </div>
                      <div className="font-mono text-[11px] sm:text-xs font-bold text-brand-charcoal mt-0.5 break-all">
                        {BANK_TRANSFER_INFO.iban}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy("iban", BANK_TRANSFER_INFO.iban)}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-brand-stone text-[11px] font-semibold text-brand-charcoal hover:bg-brand-stoneLight flex items-center gap-1 shrink-0"
                    >
                      {copiedField === "iban" ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-brand-bronze" />
                      )}
                      <span>{copiedField === "iban" ? "Copied" : "Copy"}</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-brand-charcoal mb-1">
                    {locale === "fr"
                      ? "Référence du virement (Optionnel — vous pouvez l'ajouter après)"
                      : locale === "ar"
                      ? "مرجع التحويل البنكي (اختياري — يمكن إضافته لاحقاً)"
                      : "Bank Transfer Reference (Optional — you can also submit this later on your Stay Pass)"}
                  </label>
                  <input
                    type="text"
                    value={transferReference}
                    onChange={(e) => setTransferReference(e.target.value)}
                    placeholder="e.g. VIR-2026-88412"
                    className="w-full min-h-[44px] px-3.5 border border-brand-stone rounded-xl text-xs sm:text-sm focus:ring-2 focus:ring-brand-bronze focus:outline-none"
                  />
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 mt-2">
                    {locale === "fr"
                      ? "Important : Après avoir réservé vos dates, vous devrez téléverser votre justificatif de virement (PDF ou capture d'écran) sur votre Pass Séjour afin que la réservation soit confirmée."
                      : locale === "ar"
                      ? "مهم: بعد حجز التواريخ، يجب رفع وثيقة إثبات التحويل البنكي (PDF أو صورة) في صفحة حجزك لتأكيد الحجز نهائياً."
                      : "Important: After holding your dates, you must upload your bank transfer proof document (PDF or screenshot) on your Guest Stay Pass so your booking can be confirmed."}
                  </p>
                </div>
              </div>

              {/* Firm Cancellation Policy & Agreement */}
              <div className="bg-white rounded-3xl border border-brand-stone p-6 space-y-4">
                <div className="flex items-start gap-3 p-4 rounded-2xl bg-brand-ivory/70 border border-brand-stone text-xs">
                  <FileCheck2 className="w-4 h-4 text-brand-bronze shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-bold text-brand-charcoal">
                      {locale === "fr"
                        ? "Politique d'Annulation : Ferme (Firm Policy)"
                        : locale === "ar"
                        ? "سياسة الإلغاء: صارمة (Firm Policy)"
                        : "Cancellation Policy: Firm"}
                    </div>
                    <p className="text-[11px] text-brand-taupe leading-relaxed">
                      {locale === "fr"
                        ? "• 30+ jours avant l'arrivée : Remboursement à 100%. • 14–29 jours : Remboursement à 50%. • Moins de 14 jours : Non remboursable. Vous pouvez modifier ou annuler votre séjour directement depuis votre Pass Séjour."
                        : locale === "ar"
                        ? "• قبل الوصول بـ 30 يوماً فأكثر: استرداد 100%. • من 14 إلى 29 يوماً: استرداد 50%. • أقل من 14 يوماً: غير قابل للاسترداد. يمكنك تعديل أو إلغاء الحجز من صفحة حجزك."
                        : "• 30+ days before check-in: 100% full refund. • 14–29 days before check-in: 50% refund. • Less than 14 days: Non-refundable. You can edit dates or cancel anytime from your Guest Stay Pass."}
                    </p>
                  </div>
                </div>

                <label className="flex items-start gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={agreedToPolicies}
                    onChange={(e) => setAgreedToPolicies(e.target.checked)}
                    className="mt-1 w-4 h-4 accent-brand-bronze rounded cursor-pointer shrink-0"
                  />
                  <span className="text-xs text-brand-charcoal leading-relaxed">
                    {t.checkout.policyAgreement}{" "}
                    <Link href="/policies/cancellation" target="_blank" className="text-brand-bronze underline font-semibold">
                      (Firm Cancellation Policy)
                    </Link>
                  </span>
                </label>
              </div>

              {errorMessage && (
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Confirm Reservation Button */}
              <button
                type="submit"
                disabled={isSubmitting || !quote}
                className="btn-luxe-primary w-full h-[56px] min-h-[56px] rounded-full text-sm tracking-wide disabled:opacity-50 group"
              >
                <Lock className="w-4 h-4 text-brand-gold" />
                <span>
                  {isSubmitting
                    ? locale === "fr"
                      ? "Confirmation en cours..."
                      : locale === "ar"
                      ? "جاري تأكيد الحجز..."
                      : "Locking Dates & Creating Stay Pass..."
                    : locale === "fr"
                    ? "Réserver & Payer par Virement Bancaire"
                    : locale === "ar"
                    ? "تأكيد الحجز والدفع بالتحويل البنكي"
                    : "Confirm Reservation & Bank Transfer Hold"}
                </span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </button>

              <div className="text-center text-[11px] text-brand-taupe space-y-1">
                <p>
                  {locale === "fr"
                    ? "Vous recevrez immédiatement votre code de confirmation et vos coordonnées de virement sur votre Pass Séjour."
                    : locale === "ar"
                    ? "ستحصل فوراً على رمز التأكيد وتفاصيل التحويل البنكي في صفحة حجزك."
                    : "You will immediately receive your confirmation code and Stay Pass where you can submit your transfer proof, edit dates, or cancel."}
                </p>
                <p className="font-semibold text-brand-charcoal">{t.checkout.currencyNotice}</p>
              </div>
            </form>
          </div>

          {/* Right Column: Reservation Breakdown Summary */}
          <div className="lg:col-span-1 lg:sticky lg:top-24">
            <div className="bg-white rounded-3xl border border-brand-stone p-6 shadow-xl space-y-5">
              {/* Property Card Thumbnail */}
              <div className="flex gap-4 pb-5 border-b border-brand-stone">
                <img
                  src={property.heroImageUrl}
                  alt=""
                  className="w-20 h-20 rounded-2xl object-cover shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <div className="text-[10px] font-bold uppercase text-brand-bronze tracking-wider">
                    {property.city}
                  </div>
                  <h3 className="font-serif text-sm font-bold text-brand-charcoal truncate">
                    {property.name}
                  </h3>
                  <div className="text-xs text-brand-taupe mt-1">
                    {guests} {t.search.guests} • {property.bedrooms} {t.property.bedroomsCount}
                  </div>
                </div>
              </div>

              {/* Stay Dates */}
              <div className="space-y-2 text-xs pb-4 border-b border-brand-stone">
                <div className="flex justify-between text-brand-taupe">
                  <span>{t.search.checkIn}</span>
                  <span className="font-bold text-brand-charcoal">{checkIn}</span>
                </div>
                <div className="flex justify-between text-brand-taupe">
                  <span>{t.search.checkOut}</span>
                  <span className="font-bold text-brand-charcoal">{checkOut}</span>
                </div>
                <div className="flex justify-between text-brand-taupe">
                  <span>{t.common.nights}</span>
                  <span className="font-bold text-brand-charcoal">
                    {quote?.nights || "..."} {quote?.nights > 1 ? t.common.nights : t.common.night}
                  </span>
                </div>
              </div>

              {/* Itemized Price */}
              <div className="space-y-3 text-xs">
                <div className="flex justify-between text-brand-taupe">
                  <span>{t.checkoutPage.nightlySubtotal}</span>
                  <span className="font-semibold text-brand-charcoal">
                    {quote ? formatCurrency(quote.nightlyTotalMad) : "..."}
                  </span>
                </div>
                <div className="flex justify-between text-brand-taupe">
                  <span>{t.property.cleaningFee}</span>
                  <span className="font-semibold text-brand-charcoal">
                    {quote ? formatCurrency(quote.cleaningFeeMad) : "..."}
                  </span>
                </div>
                <div className="flex justify-between text-brand-taupe">
                  <span>{t.property.cityTax}</span>
                  <span className="font-semibold text-brand-charcoal">
                    {quote ? formatCurrency(quote.cityTaxMad) : "..."}
                  </span>
                </div>
                <div className="flex justify-between pt-3 border-t border-brand-stone text-base font-bold text-brand-charcoal">
                  <span>{t.checkoutPage.totalAmountDue}</span>
                  <span className="text-brand-bronze text-xl font-sans">
                    {quote ? formatCurrency(quote.totalPriceMad) : "..."}
                  </span>
                </div>
              </div>

              {/* Trust Badges */}
              <div className="pt-3 border-t border-brand-stone/60 space-y-2 text-[11px] text-brand-taupe">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{t.checkoutPage.calendarProtection}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Landmark className="w-3.5 h-3.5 text-brand-gold" />
                  <span>Direct Bank Transfer (0% Processing Fee)</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-brand-ivory p-12 text-center text-xs text-brand-taupe">
          Loading checkout details...
        </div>
      }
    >
      <CheckoutContent />
    </Suspense>
  );
}
