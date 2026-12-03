"use client";

import React, { useState } from "react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { useTranslation } from "@/lib/translations";
import {
  Building2,
  TrendingUp,
  ShieldCheck,
  CheckCircle2,
  Sparkles,
  ArrowRight,
  Send,
  MessageSquare,
} from "lucide-react";

export default function ListWithUsPage() {
  const { t } = useTranslation();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("Agadir");
  const [propertyType, setPropertyType] = useState("Apartment");
  const [unitsCount, setUnitsCount] = useState(1);
  const [notes, setNotes] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          phone,
          city,
          propertyType,
          unitsCount,
          notes,
          source: "owner_landing_page",
        }),
      });
      setSubmitted(true);
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-brand-ivory flex flex-col justify-between">
      <Navbar />

      {/* Hero Section */}
      <section className="bg-brand-black text-brand-ivory py-20 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
        <div className="max-w-4xl mx-auto text-center space-y-6 relative z-10">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-brand-gold/40 bg-white/5 text-xs font-semibold uppercase tracking-[0.2em] text-brand-gold">
            <Building2 className="w-4 h-4" />
            <span>Property Partnership</span>
          </div>

          <h1 className="font-serif text-3xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-white leading-tight">
            {t.owner.heroTitle}
          </h1>

          <p className="max-w-2xl mx-auto text-sm sm:text-base text-brand-stone/80 leading-relaxed">
            {t.owner.heroSubtitle}
          </p>
        </div>
      </section>

      {/* Services Grid & Lead Form */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 w-full flex-1">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">
          {/* Services & Value Props */}
          <div className="space-y-8">
            <div>
              <span className="text-xs uppercase tracking-[0.2em] font-bold text-brand-bronze block mb-2">
                Complete Property Care
              </span>
              <h2 className="font-serif text-3xl font-bold text-brand-charcoal">
                What Luxe Haven delivers for owners
              </h2>
            </div>

            <div className="space-y-6">
              {[
                {
                  title: "Professional Listing Setup & Photography",
                  desc: "Editorial photo shoots, bilingual copywriting, Moroccan regulatory compliance, and multi-channel distribution setup across Airbnb, Booking.com, and direct booking.",
                  icon: Sparkles,
                },
                {
                  title: "Dynamic Revenue Optimization & Calendar Sync",
                  desc: "Nightly rate adjustments reflecting Moroccan seasonal surges (summer coast, surf season in Taghazout, Marrakech holidays), keeping occupancy and MAD yield at peak.",
                  icon: TrendingUp,
                },
                {
                  title: "On-Ground Moroccan Hospitality & Turnaround",
                  desc: "Hotel-grade linen washing, meticulous property cleaning between stays, 24/7 key coordination, and continuous maintenance oversight.",
                  icon: ShieldCheck,
                },
                {
                  title: "Transparent Owner Portal & Monthly Payouts",
                  desc: "Owners access an Airbnb-inspired operations calendar showing real-time bookings, with verified direct CMI bank payouts every month.",
                  icon: CheckCircle2,
                },
              ].map((service, idx) => {
                const Icon = service.icon;
                return (
                  <div key={idx} className="bg-white rounded-2xl p-6 border border-brand-stone shadow-xs flex gap-4">
                    <div className="w-10 h-10 rounded-xl bg-brand-gold/20 text-brand-bronze flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-brand-charcoal mb-1">{service.title}</h4>
                      <p className="text-xs text-brand-taupe leading-relaxed">{service.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Lead Inquiry Form */}
          <div className="bg-white rounded-3xl border border-brand-stone p-8 sm:p-10 shadow-xl lg:sticky lg:top-24">
            {submitted ? (
              <div className="text-center py-12 space-y-4 animate-in fade-in">
                <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-10 h-10" />
                </div>
                <h3 className="font-serif text-2xl font-bold text-brand-charcoal">
                  Consultation Request Received
                </h3>
                <p className="text-xs text-brand-taupe max-w-sm mx-auto leading-relaxed">
                  {t.owner.successMsg}
                </p>
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="mt-4 px-5 py-2.5 min-h-[44px] rounded-xl bg-brand-bronze text-white text-xs font-semibold"
                >
                  Submit Another Property
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <h3 className="font-serif text-xl font-bold text-brand-charcoal">
                    {t.owner.submitLead}
                  </h3>
                  <p className="text-xs text-brand-taupe mt-1">
                    Receive a free rental income estimate and property management proposal.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-brand-charcoal mb-1">
                    {t.owner.fullName} *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Karim Bennani"
                    className="w-full min-h-[48px] px-3.5 border border-brand-stone rounded-xl text-xs sm:text-sm focus:ring-2 focus:ring-brand-bronze focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-brand-charcoal mb-1">
                      {t.owner.email} *
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="karim@example.com"
                      className="w-full min-h-[48px] px-3.5 border border-brand-stone rounded-xl text-xs sm:text-sm focus:ring-2 focus:ring-brand-bronze focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-brand-charcoal mb-1">
                      {t.owner.phone} *
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+212 661 000000"
                      className="w-full min-h-[48px] px-3.5 border border-brand-stone rounded-xl text-xs sm:text-sm focus:ring-2 focus:ring-brand-bronze focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-brand-charcoal mb-1">
                      {t.owner.city}
                    </label>
                    <select
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full min-h-[48px] px-3 border border-brand-stone rounded-xl text-xs font-semibold bg-white"
                    >
                      <option value="Agadir">Agadir</option>
                      <option value="Tamraght">Tamraght / Taghazout</option>
                      <option value="Anza">Anza</option>
                      <option value="Marrakech">Marrakech</option>
                      <option value="Tiznit">Tiznit</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-brand-charcoal mb-1">
                      {t.owner.propertyType}
                    </label>
                    <select
                      value={propertyType}
                      onChange={(e) => setPropertyType(e.target.value)}
                      className="w-full min-h-[48px] px-3 border border-brand-stone rounded-xl text-xs font-semibold bg-white"
                    >
                      <option value="Apartment">Apartment</option>
                      <option value="Villa">Luxury Villa</option>
                      <option value="Studio">Studio</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-brand-charcoal mb-1">
                      {t.owner.units}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={unitsCount}
                      onChange={(e) => setUnitsCount(Number(e.target.value))}
                      className="w-full min-h-[48px] px-3 border border-brand-stone rounded-xl text-xs font-semibold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-brand-charcoal mb-1">
                    Property Location & Details
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. Marina front, sea view, furnished with private pool..."
                    className="w-full p-3 border border-brand-stone rounded-xl text-xs sm:text-sm focus:ring-2 focus:ring-brand-bronze focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="btn-luxe-primary w-full h-[54px] min-h-[54px] rounded-full text-xs uppercase tracking-wider disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  <span>{isSubmitting ? "Submitting Inquiry..." : "Submit Inquiry"}</span>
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
