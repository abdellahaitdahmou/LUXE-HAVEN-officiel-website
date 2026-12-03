"use client";

import React from "react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { useTranslation } from "@/lib/translations";
import { Sparkles, ShieldCheck, HeartHandshake, Compass } from "lucide-react";

export default function AboutPage() {
  const { t, locale } = useTranslation();

  return (
    <div className="min-h-screen bg-brand-ivory flex flex-col justify-between">
      <Navbar />

      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16 w-full flex-1 space-y-12">
        <div className="text-center space-y-4">
          <span className="text-xs uppercase tracking-[0.2em] font-bold text-brand-bronze block">
            {locale === "fr"
              ? "Notre Histoire au Maroc"
              : locale === "ar"
              ? "قصتنا في المغرب"
              : "Our Moroccan Story"}
          </span>
          <h1 className="font-serif text-3xl sm:text-5xl font-bold text-brand-charcoal">
            {locale === "fr"
              ? "Sublimer l'Hospitalité Marocaine"
              : locale === "ar"
              ? "الارتقاء بالضيافة المغربية"
              : "Elevating Moroccan Hospitality"}
          </h1>
          <p className="text-sm text-brand-taupe max-w-xl mx-auto leading-relaxed">
            {locale === "fr"
              ? "LUXE HAVEN a été fondée pour offrir aux voyageurs une expérience authentique et sereine du Maroc, alliant l'indépendance de résidences de prestige à l'excellence d'une conciergerie locale dédiée."
              : locale === "ar"
              ? "تأسست لوكس هافن لتقدم تجربة إقامة راقية وموثوقة بالمغرب، تجمع بين استقلالية الفيلات الفاخرة وخدمات الكونسيرج الفندقية الميدانية."
              : "LUXE HAVEN was founded to offer travelers a sophisticated, reliable way to experience Morocco—combining the independence of luxury villas with hotel-grade on-ground concierge support."}
          </p>
        </div>

        <div className="bg-white rounded-3xl border border-brand-stone p-8 sm:p-12 space-y-8 shadow-xs">
          <div className="space-y-4 text-xs sm:text-sm text-brand-taupe leading-relaxed">
            <h3 className="font-serif text-2xl font-bold text-brand-charcoal">
              {locale === "fr"
                ? "Une Collection Raffinée à Agadir, Taghazout et Marrakech"
                : locale === "ar"
                ? "مجموعة منتقاة بعناية في أكادير، تغازوت، ومراكش"
                : "Crafted Around Agadir, Taghazout, and Marrakech"}
            </h3>
            <p>
              {locale === "fr"
                ? "Des studios en front de mer avec terrasses panoramiques à Tamraght jusqu'aux somptueuses villas privées de 5 chambres à Marrakech avec piscine et salle de cinéma, chaque résidence Luxe Haven est gérée en direct par notre équipe hôtelière marocaine."
                : locale === "ar"
                ? "من استوديوهات التراس البانورامية المطلة على شواطئ تغازوت إلى الفيلات الفاخرة المكونة من 5 غرف في مراكش بمسبح خاص وقاعة سينما، تتم إدارة كل عقار مباشرة بواسطة فريقنا المحلي."
                : "From sunset terrace studios overlooking the surf points of Tamraght to palatial 5-bedroom private villas in Marrakech with private pools and cinema rooms, every Luxe Haven residence is operated directly by our local Moroccan hospitality team."}
            </p>
            <p>
              {locale === "fr"
                ? "Nous privilégions une tarification directe, juste et transparente en Dirhams Marocains (MAD), sans marge d'agence intermédiaire, avec règlement sécurisé par virement bancaire direct."
                : locale === "ar"
                ? "نؤمن بالشفافية الكاملة في الأسعار المباشرة بالدرهم المغربي، دون زيادات منصات الوساطة، مع ضمان الدفع الآمن عبر التحويل البنكي المباشر."
                : "We believe in honest, transparent direct pricing in Moroccan Dirhams (MAD), avoiding third-party agency markups with secure settlement via direct bank transfer."}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-6 border-t border-brand-stone">
            <div>
              <div className="text-2xl font-bold text-brand-bronze font-serif">20+</div>
              <div className="text-xs text-brand-charcoal font-semibold mt-1">
                {locale === "fr" ? "Résidences d'Exception" : locale === "ar" ? "إقامات حصرية" : "Exclusive Residences"}
              </div>
              <div className="text-[11px] text-brand-taupe">
                {locale === "fr" ? "Inspectées et vérifiées" : locale === "ar" ? "مفحوصة ومعتمدة" : "Inspected and verified"}
              </div>
            </div>
            <div>
              <div className="text-2xl font-bold text-brand-bronze font-serif">100%</div>
              <div className="text-xs text-brand-charcoal font-semibold mt-1">
                {locale === "fr" ? "Équipe Hôte Directe" : locale === "ar" ? "طاقم ضيافة مغربي 100%" : "Direct Moroccan Host Team"}
              </div>
              <div className="text-[11px] text-brand-taupe">
                {locale === "fr" ? "Sans aucun intermédiaire" : locale === "ar" ? "حجز مباشر بدون وسيط" : "No intermediaries"}
              </div>
            </div>
            <div>
              <div className="text-2xl font-bold text-brand-bronze font-serif">24/7</div>
              <div className="text-xs text-brand-charcoal font-semibold mt-1">
                {locale === "fr" ? "Conciergerie WhatsApp" : locale === "ar" ? "كونسيرج واتساب 24/7" : "WhatsApp Concierge"}
              </div>
              <div className="text-[11px] text-brand-taupe">
                {locale === "fr" ? "Assistance personnalisée" : locale === "ar" ? "عناية متواصلة بالضيوف" : "Personalized guest care"}
              </div>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
