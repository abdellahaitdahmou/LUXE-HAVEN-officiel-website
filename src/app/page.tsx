"use client";

import React, { useState, useRef } from "react";
import Link from "next/link";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { SearchWidget } from "@/components/booking/SearchWidget";
import { PropertyCard } from "@/components/booking/PropertyCard";
import { useSupabaseProperties } from "@/lib/supabase/useProperties";
import { matchesDestinationFilter } from "@/lib/hostaway/mockData";
import { useTranslation } from "@/lib/translations";
import {
  Sparkles,
  ShieldCheck,
  CreditCard,
  MessageSquare,
  Compass,
  ArrowRight,
  Star,
  CheckCircle,
  Building2,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Waves,
  Sun,
  Shield,
  MapPin,
} from "lucide-react";

export default function HomePage() {
  const { t, formatCurrency, locale } = useTranslation();

  const { properties: liveProperties } = useSupabaseProperties();
  const publishedProperties = liveProperties.filter((p) => p.isPublished !== false);

  // Featured properties first, padded with published properties up to 8 cards (2 full rows of 4)
  const featuredOnly = publishedProperties.filter((p) => p.isFeatured);
  const nonFeatured = publishedProperties.filter((p) => !p.isFeatured);
  const featuredProperties = [...featuredOnly, ...nonFeatured].slice(0, 8);

  const countByCity = (keyword: string, fallback: number) => {
    if (publishedProperties.length === 0) return fallback;
    const matched = publishedProperties.filter((p) => matchesDestinationFilter(p, keyword)).length;
    return matched > 0 ? matched : fallback;
  };

  const getImageByCity = (keyword: string, fallbackUrl: string) => {
    const matched = publishedProperties.find(
      (p) => matchesDestinationFilter(p, keyword) && p.heroImageUrl
    );
    return matched?.heroImageUrl || fallbackUrl;
  };

  const destinationCollections = [
    {
      name: "Agadir Bay & Founty",
      city: "agadir",
      tagline:
        locale === "fr"
          ? "Penthouses marina, appartements d'architecte & confort contemporain"
          : locale === "ar"
          ? "بنتهاوس المارينا، شقق معمارية وفخامة عصرية"
          : "Marina penthouses, architectural apartments & modern luxury",
      count: countByCity("agadir", 13),
      image: getImageByCity(
        "agadir",
        "https://hostaway-platform.s3.us-west-2.amazonaws.com/listing/151810-616839-NU94i-7pCj631MLbpMRHZSgK9o3IUP15rg8---nq4pHE-6ae890cd8a868"
      ),
    },
    {
      name: "Tamraght & Taghazout",
      city: "tamraght",
      tagline:
        locale === "fr"
          ? "Villas privées avec coucher de soleil & havres contemporains sur les hauteurs"
          : locale === "ar"
          ? "فيلات خاصة بإطلالة الغروب وملاذات هادئة على التلال"
          : "Private sunset villas & contemporary hillside sanctuaries",
      count: countByCity("tamraght", 4),
      image: getImageByCity(
        "tamraght",
        "https://hostaway-platform.s3.us-west-2.amazonaws.com/listing/151810-604976-Qcf1i8ylpL8yEOpKv8X1w4Bk0IAwpfdioAg45Fhnv4Q-6add15df058bd"
      ),
    },
    {
      name: "Marrakech Palmeraie",
      city: "marrakech",
      tagline:
        locale === "fr"
          ? "Propriétés d'architecte ultra-luxe avec piscine privée & jardins arborés"
          : locale === "ar"
          ? "فيلات معمارية فائقة الفخامة مع مسابح وحدائق خاصة"
          : "Ultra-luxury architectural estates with private pool & gardens",
      count: countByCity("marrakech", 1),
      image: getImageByCity(
        "marrakech",
        "https://hostaway-platform.s3.us-west-2.amazonaws.com/listing/151810-606874-BHM--u7-9myDNbLb7kR3MnrzIvm4yxvV--a7h-8mRrFWk-6aff5b33843bb"
      ),
    },
    {
      name: "Anza Coast",
      city: "anza",
      tagline:
        locale === "fr"
          ? "Résidences contemporaines face à l'océan avec baies vitrées panoramiques"
          : locale === "ar"
          ? "إقامات شاطئية حديثة مع واجهات زجاجية بانورامية"
          : "Modern seaside residences with floor-to-ceiling panoramic views",
      count: countByCity("anza", 1),
      image: getImageByCity(
        "anza",
        "https://hostaway-platform.s3.us-west-2.amazonaws.com/listing/151810-607654-pu-JBy--7pLCUFpGqpTc8Mv973b7cPKPbS2Tisqq3IwQ-6adb317e46550"
      ),
    },
  ];

  return (
    <div className="min-h-screen bg-brand-ivory flex flex-col justify-between selection:bg-brand-gold selection:text-brand-black">
      {/* Light Luxury Navbar */}
      <Navbar variant="light" />

      {/* Real Estate Cinematic Light Hero Section */}
      <section className="relative w-full pt-12 sm:pt-16 pb-28 sm:pb-36 px-4 sm:px-6 lg:px-8 overflow-hidden bg-[#FAF7EF]">
        {/* Background Cinematic Luxury Property Video */}
        <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
          <video
            autoPlay
            loop
            muted
            playsInline
            className="w-full h-full object-cover object-center transition-opacity duration-700 brightness-[1.03] contrast-[1.06] saturate-[1.08]"
            poster="https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=2000&q=85"
          >
            <source src="/videos/luxury-villa-estate.mp4?v=2" type="video/mp4" />
          </video>

          {/* Crystal-Clear Edge Blend & Soft Central Daylight Halo (hides top sky strip on small screens) */}
          <div className="absolute inset-x-0 top-0 h-40 sm:h-24 bg-gradient-to-b from-[#FAF7EF] via-[#FAF7EF] via-45% sm:via-20% to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-b from-[#FAF7EF]/45 via-transparent to-[#FAF7EF]" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_56%_42%_at_50%_36%,_rgba(250,247,239,0.78)_0%,_rgba(250,247,239,0.32)_62%,_transparent_100%)]" />
        </div>

        {/* Hero Content */}
        <div className="relative z-10 max-w-5xl mx-auto text-center space-y-5 sm:space-y-6 pt-2 sm:pt-6">
          {/* Tagline Pill */}
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-brand-bronze/30 bg-white/95 backdrop-blur-md text-xs font-bold uppercase tracking-[0.22em] text-brand-bronze shadow-sm">
            <Sparkles className="w-3.5 h-3.5 text-brand-gold" />
            <span>{t.hero.tagline}</span>
          </div>

          {/* Refined Headline */}
          <h1 className="font-serif text-3xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-brand-charcoal leading-[1.12] max-w-4xl mx-auto drop-shadow-[0_2px_12px_rgba(255,255,255,0.85)]">
            {t.hero.headline}
          </h1>

          {/* Subheadline */}
          <p className="max-w-2xl mx-auto text-sm sm:text-base text-brand-charcoal/90 font-medium leading-relaxed drop-shadow-[0_1px_8px_rgba(255,255,255,0.9)]">
            {t.hero.subheadline}
          </p>

          {/* Prominent Floating Search Widget */}
          <div className="pt-4 sm:pt-6 max-w-4xl mx-auto relative z-30">
            <SearchWidget />
          </div>

          {/* Fast Destination Discovery Quick-Pills */}
          <div className="pt-3 flex flex-wrap items-center justify-center gap-2.5 text-xs">
            <span className="text-[11px] font-bold uppercase tracking-wider text-brand-charcoal/80 mr-1 hidden sm:inline">
              {t.home.propertiesIn}
            </span>
            {[
              { label: "Agadir Bay Residences", city: "agadir", icon: "🏢" },
              { label: "Taghazout Luxury Villas", city: "tamraght", icon: "🏡" },
              { label: "Marrakech Palmeraie", city: "marrakech", icon: "🏰" },
              { label: "Anza Design Suites", city: "anza", icon: "🏙️" },
              { label: "Tiznit Private Estates", city: "tiznit", icon: "🏺" },
            ].map((dest) => (
              <Link
                key={dest.city}
                href={`/search?city=${dest.city}`}
                className="btn-luxe-secondary px-4 py-2 min-h-[40px] rounded-full text-xs"
              >
                <span>{dest.icon}</span>
                <span>{dest.label}</span>
              </Link>
            ))}
          </div>

          {/* Hospitality & Real Estate Trust Strip */}
          <div className="pt-6 grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-4xl mx-auto text-left">
            <div className="bg-white/85 backdrop-blur-md rounded-2xl p-3.5 border border-brand-stone/80 shadow-xs flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
              </div>
              <div>
                <div className="text-xs font-bold text-brand-charcoal">{t.home.ratingBadge}</div>
                <div className="text-[10px] text-brand-taupe">{t.home.ratingSub}</div>
              </div>
            </div>

            <div className="bg-white/85 backdrop-blur-md rounded-2xl p-3.5 border border-brand-stone/80 shadow-xs flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-bold text-brand-charcoal">{t.home.hostawayBadge}</div>
                <div className="text-[10px] text-brand-taupe">{t.home.hostawaySub}</div>
              </div>
            </div>

            <div className="bg-white/85 backdrop-blur-md rounded-2xl p-3.5 border border-brand-stone/80 shadow-xs flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                <CreditCard className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-bold text-brand-charcoal">{t.home.cmiBadge}</div>
                <div className="text-[10px] text-brand-taupe">{t.home.cmiSub}</div>
              </div>
            </div>

            <div className="bg-white/85 backdrop-blur-md rounded-2xl p-3.5 border border-brand-stone/80 shadow-xs flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-bold text-brand-charcoal">{t.home.mgmtBadge}</div>
                <div className="text-[10px] text-brand-taupe">{t.home.mgmtSub}</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Why Book Direct Section */}
      <section className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full">
        <div className="text-center max-w-2xl mx-auto mb-14">
          <span className="text-xs uppercase tracking-[0.2em] font-bold text-brand-bronze block mb-2">
            {t.home.theDifference}
          </span>
          <h2 className="font-serif text-3xl sm:text-4xl font-bold text-brand-charcoal">
            {t.hero.whyDirect}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="bg-white rounded-2xl p-8 border border-brand-stone shadow-sm hover:shadow-md transition-shadow">
            <div className="w-12 h-12 rounded-xl bg-brand-gold/20 text-brand-bronze flex items-center justify-center mb-6">
              <CreditCard className="w-6 h-6" />
            </div>
            <h3 className="font-serif text-xl font-bold text-brand-charcoal mb-2">
              {t.hero.perks.bestRate}
            </h3>
            <p className="text-xs text-brand-taupe leading-relaxed">
              {t.hero.perks.bestRateDesc}
            </p>
          </div>

          <div className="bg-white rounded-2xl p-8 border border-brand-stone shadow-sm hover:shadow-md transition-shadow">
            <div className="w-12 h-12 rounded-xl bg-brand-gold/20 text-brand-bronze flex items-center justify-center mb-6">
              <MessageSquare className="w-6 h-6" />
            </div>
            <h3 className="font-serif text-xl font-bold text-brand-charcoal mb-2">
              {t.hero.perks.support}
            </h3>
            <p className="text-xs text-brand-taupe leading-relaxed">
              {t.hero.perks.supportDesc}
            </p>
          </div>

          <div className="bg-white rounded-2xl p-8 border border-brand-stone shadow-sm hover:shadow-md transition-shadow">
            <div className="w-12 h-12 rounded-xl bg-brand-gold/20 text-brand-bronze flex items-center justify-center mb-6">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h3 className="font-serif text-xl font-bold text-brand-charcoal mb-2">
              {t.hero.perks.verified}
            </h3>
            <p className="text-xs text-brand-taupe leading-relaxed">
              {t.hero.perks.verifiedDesc}
            </p>
          </div>
        </div>
      </section>

      {/* Featured Properties Section */}
      <section className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full border-t border-brand-stone/60">
        <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between mb-10 gap-4">
          <div>
            <span className="text-xs uppercase tracking-[0.2em] font-bold text-brand-bronze block mb-2">
              {t.home.handpicked}
            </span>
            <h2 className="font-serif text-3xl sm:text-4xl font-bold text-brand-charcoal">
              {t.home.featuredResidences}
            </h2>
          </div>
          <Link
            href="/search"
            className="inline-flex items-center justify-center gap-2.5 w-full sm:w-auto px-7 py-3.5 min-h-[48px] rounded-full bg-[#1C1814] text-[#DFBA69] hover:bg-[#2D261F] text-sm font-bold tracking-wide shadow-md hover:shadow-xl transition-all group"
          >
            <span>{t.home.exploreAll.replace("{count}", String(publishedProperties.length || 20))}</span>
            <ArrowRight className="w-4 h-4 text-[#DFBA69] transition-transform group-hover:translate-x-1" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {featuredProperties.map((prop) => (
            <PropertyCard key={prop.id} property={prop} />
          ))}
        </div>
      </section>

      {/* Destination Collections Section */}
      <section className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full border-t border-brand-stone/60">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <span className="text-xs uppercase tracking-[0.2em] font-bold text-brand-bronze block mb-2">
            {t.home.curatedLocations}
          </span>
          <h2 className="font-serif text-3xl sm:text-4xl font-bold text-brand-charcoal">
            {t.home.exploreDestination}
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {destinationCollections.map((dest) => (
            <Link
              key={dest.city}
              href={`/search?city=${dest.city}`}
              className="group relative rounded-2xl overflow-hidden aspect-[3/4] shadow-md hover:shadow-2xl transition-all"
            >
              <img
                src={dest.image}
                alt={dest.name}
                className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-brand-black via-brand-black/30 to-transparent" />
              <div className="absolute bottom-6 left-6 right-6 text-white space-y-1">
                <span className="text-[10px] font-bold tracking-widest uppercase text-brand-gold">
                  {t.home.publishedStays.replace("{count}", String(dest.count))}
                </span>
                <h3 className="font-serif text-xl font-bold leading-tight group-hover:text-brand-gold transition-colors">
                  {dest.name}
                </h3>
                <p className="text-[11px] text-white/80 line-clamp-2">{dest.tagline}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <Footer />
    </div>
  );
}
