"use client";

import React, { useState } from "react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { useTranslation } from "@/lib/translations";
import { ChevronDown, ChevronUp, HelpCircle } from "lucide-react";

export default function FaqPage() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const { t, locale } = useTranslation();

  const faqsEn = [
    {
      q: "What currency are prices charged in?",
      a: "All stays are displayed and billed in Moroccan Dirhams (MAD). Direct bookings are settled via verified Moroccan bank transfer (Virement Bancaire / RIB-IBAN) with 0% gateway fees.",
    },
    {
      q: "What is the Moroccan Mixed Group Policy?",
      a: "In accordance with Moroccan legislation, mixed-gender groups where any member is a Moroccan national must present a valid legal marriage certificate upon arrival. Foreign travelers are unaffected.",
    },
    {
      q: "How does check-in and key handover work?",
      a: "Each property features either a self-check-in smart key safe or an on-ground host meet-and-greet. Exact access codes, WiFi passwords, and coordinates are unlocked on your guest pass 48 hours prior to arrival.",
    },
    {
      q: "What is your cancellation policy?",
      a: "Our standard policy offers a full 100% refund for cancellations made up to 5 days before check-in. For cancellations within 5 days, a 50% refund is provided minus the first night.",
    },
    {
      q: "Why should I book directly on Luxe Haven rather than Airbnb?",
      a: "Direct booking guarantees the lowest rate by eliminating third-party OTA commission markups, provides direct priority WhatsApp concierge, and holds your dates securely via direct bank transfer.",
    },
  ];

  const faqsFr = [
    {
      q: "Dans quelle devise les prix sont-ils facturés ?",
      a: "Tous les tarifs de nos séjours sont affichés et facturés en Dirhams Marocains (MAD). Le paiement direct en ligne s'effectue via le Centre Monétique Interbancaire (CMI) avec authentification 3D Secure.",
    },
    {
      q: "Quelle est la réglementation marocaine pour les groupes mixtes ?",
      a: "Conformément à la législation marocaine, les couples mixtes dont au moins un membre possède la nationalité marocaine doivent présenter un acte de mariage authentique lors de leur arrivée. Les ressortissants étrangers ne sont pas concernés par cette obligation.",
    },
    {
      q: "Comment se déroulent l'arrivée et la remise des clés ?",
      a: "Chaque logement dispose d'une boîte à clés sécurisée ou d'un accueil personnalisé par notre équipe sur place. Les codes d'accès exacts, les identifiants WiFi et le point GPS sont débloqués sur votre pass voyageur 48h avant votre arrivée.",
    },
    {
      q: "Quelle est votre politique d'annulation ?",
      a: "Notre politique standard prévoit un remboursement intégral (100%) pour toute annulation effectuée jusqu'à 5 jours avant le check-in. Pour les annulations intervenant à moins de 5 jours, un remboursement de 50% est effectué, déduction faite de la première nuit.",
    },
    {
      q: "Pourquoi réserver directement sur Luxe Haven plutôt que sur Airbnb ?",
      a: "La réservation en direct vous garantit le meilleur tarif sans commissions d'intermédiaire OTA, vous fait bénéficier d'une assistance prioritaire WhatsApp avec notre équipe locale et bloque immédiatement vos dates via la passerelle officielle CMI.",
    },
  ];

  const faqsAr = [
    {
      q: "بأي عملة يتم احتساب الأسعار ودفعها؟",
      a: "تُعرض وتُفوتر جميع الإقامات بالدرهم المغربي (MAD). يتم الدفع الإلكتروني المباشر عبر مركز النقديات المغربي (CMI) مع حماية 3D Secure البنكية.",
    },
    {
      q: "ما هي القوانين المغربية المنظمة للمجموعات المختلطة؟",
      a: "وفقاً للقوانين المغربية الجاري بها العمل، يُشترط على المجموعات المختلطة التي تضم مواطناً مغربياً تقديم عقد زواج قانوني صالح عند تسجيل الوصول. يستثنى المسافرون الأجانب من هذا الشرط.",
    },
    {
      q: "كيف تتم إجراءات تسجيل الوصول وتسليم المفاتيح؟",
      a: "تتميز عقاراتنا إما بصناديق مفاتيح ذكية للدخول الذاتي أو استقبال شخصي من قبل فريقنا الميداني. يتم تفعيل الرموز الدقيقة، كلمة سر الواي فاي، وتفاصيل العنوان على وثيقة إقامتكم قبل 48 ساعة من الوصول.",
    },
    {
      q: "ما هي سياسة الإلغاء المعتمدة لديكم؟",
      a: "تتيح سياستنا استرجاعاً كاملاً بنسبة 100% للإلغاءات التي تتم قبل 5 أيام من موعد الوصول. للإلغاء خلال أقل من 5 أيام، يتم استرجاع 50% مع خصم الليلة الأولى.",
    },
    {
      q: "لماذا الحجز المباشر عبر لوكس هافن أفضل من منصات أخرى؟",
      a: "يضمن لكم الحجز المباشر أفضل سعر دون أي عمولات لمنصات الوساطة، مع خدمة كونسيرج خاصة وفورية عبر واتساب، وحجز آمن ومؤكد فورا عبر بوابة CMI الرسمية.",
    },
  ];

  const faqs = locale === "fr" ? faqsFr : locale === "ar" ? faqsAr : faqsEn;

  return (
    <div className="min-h-screen bg-brand-ivory flex flex-col justify-between">
      <Navbar />

      <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16 w-full flex-1 space-y-10">
        <div className="text-center space-y-3">
          <span className="text-xs uppercase tracking-[0.2em] font-bold text-brand-bronze block">
            {locale === "fr" ? "Informations Voyageurs" : locale === "ar" ? "معلومات الضيوف" : "Guest Information"}
          </span>
          <h1 className="font-serif text-3xl sm:text-5xl font-bold text-brand-charcoal">
            {locale === "fr" ? "Foire Aux Questions" : locale === "ar" ? "الأسئلة الشائعة" : "Frequently Asked Questions"}
          </h1>
          <p className="text-sm text-brand-taupe">
            {locale === "fr"
              ? "Tout ce que vous devez savoir pour réserver et séjourner avec Luxe Haven au Maroc."
              : locale === "ar"
              ? "كل ما تود معرفته عن الحجز والإقامة مع لوكس هافن في المغرب."
              : "Everything you need to know about reserving and staying with Luxe Haven in Morocco."}
          </p>
        </div>

        <div className="space-y-4">
          {faqs.map((faq, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div
                key={idx}
                className="bg-white rounded-2xl border border-brand-stone overflow-hidden shadow-xs"
              >
                <button
                  type="button"
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                  className="w-full p-5 min-h-[52px] text-left flex items-center justify-between gap-4 font-serif font-bold text-base text-brand-charcoal hover:bg-brand-stoneLight/30 transition-colors"
                >
                  <span>{faq.q}</span>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-brand-bronze shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-brand-taupe shrink-0" />
                  )}
                </button>
                {isOpen && (
                  <div className="px-5 pb-5 text-xs text-brand-taupe leading-relaxed border-t border-brand-stone/40 pt-3">
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </main>

      <Footer />
    </div>
  );
}
