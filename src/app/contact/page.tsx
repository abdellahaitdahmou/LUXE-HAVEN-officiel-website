"use client";

import React, { useState } from "react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { useTranslation } from "@/lib/translations";
import { MessageSquare, Phone, Mail, MapPin, Send, CheckCircle2 } from "lucide-react";

export default function ContactPage() {
  const [submitted, setSubmitted] = useState(false);
  const { t, locale } = useTranslation();

  return (
    <div className="min-h-screen bg-brand-ivory flex flex-col justify-between">
      <Navbar />

      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16 w-full flex-1 space-y-12">
        <div className="text-center space-y-3">
          <span className="text-xs uppercase tracking-[0.2em] font-bold text-brand-bronze block">
            {locale === "fr"
              ? "Service Conciergerie & Partenaires"
              : locale === "ar"
              ? "خدمة الكونسيرج والشركاء"
              : "Guest & Partner Concierge"}
          </span>
          <h1 className="font-serif text-3xl sm:text-5xl font-bold text-brand-charcoal">
            {locale === "fr"
              ? "Notre équipe est à votre écoute au Maroc"
              : locale === "ar"
              ? "فريقنا في خدمتكم دائماً بالمغرب"
              : "We are here in Morocco for you"}
          </h1>
          <p className="text-sm text-brand-taupe max-w-lg mx-auto">
            {locale === "fr"
              ? "Contactez directement notre conciergerie locale via WhatsApp ou envoyez-nous votre demande."
              : locale === "ar"
              ? "تواصل مع فريق الضيافة لدينا مباشرة عبر واتساب أو أرسل استفسارك."
              : "Contact our dedicated hospitality team via direct WhatsApp or submit an inquiry."}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {/* Direct channels */}
          <div className="bg-white rounded-3xl border border-brand-stone p-8 space-y-6 shadow-xs">
            <h3 className="font-serif text-xl font-bold text-brand-charcoal">
              {locale === "fr" ? "Contacts Directs" : locale === "ar" ? "قنوات الاتصال المباشر" : "Direct Contacts"}
            </h3>

            <div className="space-y-4 text-xs">
              <a
                href="https://wa.me/212661000000"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 hover:bg-emerald-100 transition-colors"
              >
                <MessageSquare className="w-5 h-5 text-emerald-600" />
                <div>
                  <div className="font-bold text-sm">
                    {locale === "fr"
                      ? "Conciergerie WhatsApp (Immédiat)"
                      : locale === "ar"
                      ? "كونسيرج واتساب (فوري)"
                      : "WhatsApp Concierge (Instant)"}
                  </div>
                  <div className="text-[11px] text-emerald-700">+212 661 00 00 00</div>
                </div>
              </a>

              <div className="flex items-center gap-3 p-4 rounded-2xl bg-brand-ivory border border-brand-stone">
                <Phone className="w-5 h-5 text-brand-bronze" />
                <div>
                  <div className="font-bold text-sm text-brand-charcoal">
                    {locale === "fr" ? "Opérations Téléphoniques" : locale === "ar" ? "الاتصال الهاتفي" : "Phone Operations"}
                  </div>
                  <a href="tel:+212528813305" className="text-[11px] text-brand-taupe hover:text-brand-bronze transition-colors">
                    +212528813305
                  </a>
                </div>
              </div>

              <div className="flex items-center gap-3 p-4 rounded-2xl bg-brand-ivory border border-brand-stone">
                <Mail className="w-5 h-5 text-brand-bronze" />
                <div>
                  <div className="font-bold text-sm text-brand-charcoal">
                    {locale === "fr" ? "Demandes par E-mail" : locale === "ar" ? "البريد الإلكتروني" : "Email Inquiries"}
                  </div>
                  <a href="mailto:service@luxehaven.ma" className="text-[11px] text-brand-taupe hover:text-brand-bronze transition-colors">
                    service@luxehaven.ma
                  </a>
                </div>
              </div>

              <div className="flex items-center gap-3 p-4 rounded-2xl bg-brand-ivory border border-brand-stone">
                <MapPin className="w-5 h-5 text-brand-bronze" />
                <div>
                  <div className="font-bold text-sm text-brand-charcoal">
                    {locale === "fr" ? "Pôle Opérationnel" : locale === "ar" ? "المقر التشغيلي" : "Operational Hub"}
                  </div>
                  <div className="text-[11px] text-brand-taupe">
                    Marina d'Agadir & Hivernage Marrakech, {t.common.morocco}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Inquiry form */}
          <div className="bg-white rounded-3xl border border-brand-stone p-8 shadow-xs">
            {submitted ? (
              <div className="text-center py-12 space-y-3">
                <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
                <h4 className="font-serif text-xl font-bold text-brand-charcoal">
                  {locale === "fr"
                    ? "Message Transmis avec Succès"
                    : locale === "ar"
                    ? "تم إرسال رسالتكم بنجاح"
                    : "Message Dispatched"}
                </h4>
                <p className="text-xs text-brand-taupe">
                  {locale === "fr"
                    ? "Notre équipe de conciergerie vous répondra sous 2 heures."
                    : locale === "ar"
                    ? "سيتواصل معكم فريق الكونسيرج خلال ساعتين."
                    : "Our concierge will reply within 2 hours."}
                </p>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setSubmitted(true);
                }}
                className="space-y-4 text-xs"
              >
                <h3 className="font-serif text-xl font-bold text-brand-charcoal">
                  {locale === "fr" ? "Envoyer un message" : locale === "ar" ? "أرسل رسالة" : "Send a Message"}
                </h3>
                <div>
                  <label className="block font-semibold text-brand-charcoal mb-1">
                    {locale === "fr" ? "Votre Nom" : locale === "ar" ? "الاسم الكامل" : "Your Name"}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={locale === "fr" ? "Nom et prénom" : locale === "ar" ? "الاسم الكامل" : "Full name"}
                    className="w-full min-h-[44px] px-3.5 border border-brand-stone rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-brand-charcoal mb-1">
                    {locale === "fr" ? "Adresse E-mail" : locale === "ar" ? "البريد الإلكتروني" : "Email"}
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="email@example.com"
                    className="w-full min-h-[44px] px-3.5 border border-brand-stone rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-brand-charcoal mb-1">
                    {locale === "fr" ? "Votre Message" : locale === "ar" ? "الرسالة" : "Message"}
                  </label>
                  <textarea
                    rows={4}
                    required
                    placeholder={
                      locale === "fr"
                        ? "Comment notre conciergerie peut-elle vous assister pour votre séjour au Maroc ?"
                        : locale === "ar"
                        ? "كيف يمكن لفريقنا مساعدتكم في إقامتكم بالمغرب؟"
                        : "How may our concierge assist your Moroccan stay?"
                    }
                    className="w-full p-3 border border-brand-stone rounded-xl"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full min-h-[48px] rounded-xl bg-brand-bronze text-white font-semibold flex items-center justify-center gap-2 hover:bg-brand-bronzeHover transition-colors shadow-sm"
                >
                  <Send className="w-4 h-4" />
                  <span>
                    {locale === "fr" ? "Envoyer le message" : locale === "ar" ? "إرسال الرسالة" : "Send Message"}
                  </span>
                </button>
              </form>
            )}
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
