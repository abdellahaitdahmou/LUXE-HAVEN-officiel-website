"use client";

import React, { useState, Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { BookingPanel } from "@/components/booking/BookingPanel";
import { PhotoGalleryModal } from "@/components/booking/PhotoGalleryModal";
import { useSupabaseProperties } from "@/lib/supabase/useProperties";
import { useTranslation } from "@/lib/translations";
import {
  Users,
  Bed,
  Bath,
  Wifi,
  Tv,
  Car,
  Waves,
  Sun,
  ShieldCheck,
  CheckCircle2,
  Calendar,
  Grid,
  MapPin,
  Clock,
  Sparkles,
  HelpCircle,
  Share2,
  Check,
} from "lucide-react";

function PropertyDetailContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const { t, locale } = useTranslation();
  const { properties: liveProperties } = useSupabaseProperties();

  const id = Array.isArray(params?.id) ? params.id[0] : (params?.id as string) || "604976";
  const property = liveProperties.find((p) => p.id === id || p.slug === id) || liveProperties[0];

  const checkInParam = searchParams.get("checkIn") || "";
  const checkOutParam = searchParams.get("checkOut") || "";
  const guestsParam = Number(searchParams.get("guests") || 2);

  // Gallery modal
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);
  const [selectedPhotoIdx, setSelectedPhotoIdx] = useState(0);
  const [copiedLink, setCopiedLink] = useState(false);

  const handleShareProperty = async () => {
    if (typeof window === "undefined" || !property) return;
    const shareUrl = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: property.name,
          text: `${property.name} — ${property.city}`,
          url: shareUrl,
        });
        return;
      } catch (err: any) {
        if (err?.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard?.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {}
  };

  if (!property) {
    return (
      <div className="min-h-screen bg-brand-ivory flex flex-col justify-between">
        <Navbar />
        <main className="max-w-7xl mx-auto px-4 py-24 text-center text-sm font-medium text-brand-taupe">
          {t.common.loading}
        </main>
        <Footer />
      </div>
    );
  }

  const photos = property.photos && property.photos.length > 0 ? property.photos : [{ id: "1", url: property.heroImageUrl, caption: "", sortOrder: 0 }];

  const amenitiesList = [
    {
      label:
        locale === "fr"
          ? "WiFi Fibre très haut débit"
          : locale === "ar"
          ? "إنترنت ألياف بصرية سريع"
          : "High-speed Fiber WiFi",
      icon: Wifi,
    },
    {
      label:
        locale === "fr"
          ? "Smart TV avec Netflix & chaînes satellite"
          : locale === "ar"
          ? "تلفزيون ذكي مع نيتفليكس وقنوات فضائية"
          : "Smart TV with Netflix & Satellite",
      icon: Tv,
    },
    {
      label:
        locale === "fr"
          ? "Espace de travail dédié"
          : locale === "ar"
          ? "مساحة عمل مخصصة"
          : "Dedicated Workspace",
      icon: CheckCircle2,
    },
    {
      label:
        locale === "fr"
          ? "Lave-linge & fer à repasser"
          : locale === "ar"
          ? "غسالة ملابس ومكواة"
          : "Washing Machine & Iron",
      icon: CheckCircle2,
    },
    {
      label:
        locale === "fr"
          ? "Climatisation & régulation thermique"
          : locale === "ar"
          ? "تكييف هواء وتدفئة"
          : "Air Conditioning & Climate Control",
      icon: Sun,
    },
    {
      label:
        locale === "fr"
          ? "Parking privé sécurisé sur place"
          : locale === "ar"
          ? "موقف سيارات خاص ومجاني"
          : "Private Parking on Premises",
      icon: Car,
    },
    {
      label: property.name.toLowerCase().includes("pool")
        ? locale === "fr"
          ? "Accès piscine privée"
          : locale === "ar"
          ? "مسبح خاص"
          : "Swimming Pool Access"
        : locale === "fr"
        ? "Balcon / Terrasse vue mer"
        : locale === "ar"
        ? "شرفة / تراس بإطلالة بحرية"
        : "Balcony / Ocean Terrace",
      icon: Waves,
    },
    {
      label:
        locale === "fr"
          ? "Cuisine équipée & machine Espresso"
          : locale === "ar"
          ? "مطبخ مجهز بالكامل وآلة إسبريسو"
          : "Fully Equipped Kitchenette & Espresso",
      icon: CheckCircle2,
    },
  ];

  return (
    <div className="min-h-screen bg-brand-ivory flex flex-col justify-between">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 pb-28 md:pb-10 w-full flex-1">
        {/* Title & Location Header */}
        <div className="mb-6">
          <div className="flex items-center justify-between gap-3 mb-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-brand-bronze min-w-0">
              <MapPin className="w-4 h-4 shrink-0" />
              <span className="truncate">
                {property.city}, {t.common.morocco} • {property.address}
              </span>
            </div>

            <button
              type="button"
              onClick={handleShareProperty}
              className="shrink-0 inline-flex items-center gap-1.5 px-3.5 h-[36px] min-h-[36px] rounded-full bg-white border border-brand-stone hover:border-brand-bronze hover:bg-brand-stoneLight/50 text-xs font-semibold text-brand-charcoal shadow-xs transition-colors"
              aria-label="Share property link"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700">
                    {locale === "fr" ? "Lien copié" : locale === "ar" ? "تم النسخ" : "Copied"}
                  </span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5 text-brand-bronze" />
                  <span>
                    {locale === "fr" ? "Partager" : locale === "ar" ? "مشاركة" : "Share"}
                  </span>
                </>
              )}
            </button>
          </div>
          <h1 className="font-serif text-2xl sm:text-4xl font-bold text-brand-charcoal">
            {property.name}
          </h1>
          <div className="flex flex-wrap items-center gap-3 sm:gap-6 text-xs text-brand-taupe mt-3">
            <span className="font-semibold text-brand-charcoal">
              {property.personCapacity} {t.property.guestsCapacity}
            </span>
            <span>•</span>
            <span>
              {property.bedrooms} {t.property.bedroomsCount}
            </span>
            <span>•</span>
            <span>
              {property.beds} {t.property.bedsCount}
            </span>
            <span>•</span>
            <span>
              {property.bathrooms} {t.property.bathroomsCount}
            </span>
            <span>•</span>
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold text-[10px] uppercase">
              {t.propertyDetails.hostawayVerified}
            </span>
          </div>
        </div>

        {/* Mosaic Photo Grid (Desktop) / Swipeable Hero (Mobile) */}
        <div className="relative rounded-3xl overflow-hidden mb-12 shadow-md">
          {/* Desktop Mosaic Layout */}
          <div className="hidden sm:grid grid-cols-4 grid-rows-2 gap-2 aspect-[2/1] max-h-[520px]">
            {/* Main Hero Photo */}
            <div
              className="col-span-2 row-span-2 relative cursor-pointer group overflow-hidden"
              onClick={() => {
                setSelectedPhotoIdx(0);
                setIsGalleryOpen(true);
              }}
            >
              <img
                src={photos[0]?.url || property.heroImageUrl}
                alt={property.name}
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                onError={(e) => {
                  const target = e.currentTarget;
                  target.onerror = null;
                  target.src =
                    String(property.id) === "606872"
                      ? "https://hostaway-platform.s3.us-west-2.amazonaws.com/listing/151810-616839-NU94i-7pCj631MLbpMRHZSgK9o3IUP15rg8---nq4pHE-6ae890cd8a868"
                      : "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1600&q=80";
                }}
              />
              <div className="absolute inset-0 bg-black/10 group-hover:bg-black/0 transition-colors" />
            </div>

            {/* Sub photos */}
            {photos.slice(1, 5).map((photo, idx) => (
              <div
                key={photo.id || idx}
                className="relative cursor-pointer group overflow-hidden"
                onClick={() => {
                  setSelectedPhotoIdx(idx + 1);
                  setIsGalleryOpen(true);
                }}
              >
                <img
                  src={photo.url}
                  alt=""
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  onError={(e) => {
                    e.currentTarget.src =
                      "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1600&q=80";
                  }}
                />
                <div className="absolute inset-0 bg-black/10 group-hover:bg-black/0 transition-colors" />
              </div>
            ))}
          </div>

          {/* Mobile Single Hero with Counter */}
          <div
            className="sm:hidden relative aspect-[4/3] cursor-pointer"
            onClick={() => {
              setSelectedPhotoIdx(0);
              setIsGalleryOpen(true);
            }}
          >
            <img
              src={photos[0]?.url || property.heroImageUrl}
              alt={property.name}
              className="w-full h-full object-cover"
              onError={(e) => {
                const target = e.currentTarget;
                target.onerror = null;
                target.src =
                  String(property.id) === "606872"
                    ? "https://hostaway-platform.s3.us-west-2.amazonaws.com/listing/151810-616839-NU94i-7pCj631MLbpMRHZSgK9o3IUP15rg8---nq4pHE-6ae890cd8a868"
                    : "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1600&q=80";
              }}
            />
          </div>

          {/* View All Photos Button */}
          <button
            type="button"
            onClick={() => setIsGalleryOpen(true)}
            className="btn-luxe-secondary absolute bottom-3 right-3 sm:bottom-4 sm:right-4 px-3.5 sm:px-5 h-[40px] sm:h-[44px] min-h-[40px] sm:min-h-[44px] rounded-full text-[11px] sm:text-xs"
          >
            <Grid className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-brand-bronze" />
            <span>{t.property.viewAllPhotos.replace("{count}", String(photos.length))}</span>
          </button>
        </div>

        {/* Content Layout: 2 Columns on Desktop */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 lg:gap-12 items-start pb-8 sm:pb-16">
          {/* Left Column: Details */}
          <div className="lg:col-span-2 space-y-10">
            {/* Direct Booking Highlight */}
            <div className="p-5 rounded-2xl bg-white border border-brand-stone flex items-center justify-between gap-4 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-brand-gold/30 text-brand-bronze flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-brand-charcoal">
                    {t.propertyDetails.directBookingTitle}
                  </h4>
                  <p className="text-xs text-brand-taupe mt-0.5">
                    {t.propertyDetails.directBookingDesc}
                  </p>
                </div>
              </div>
            </div>

            {/* Description */}
            <div>
              <h2 className="font-serif text-2xl font-bold text-brand-charcoal mb-4">
                {t.propertyDetails.aboutResidence}
              </h2>
              <div className="text-sm text-brand-taupe leading-relaxed whitespace-pre-line bg-white rounded-2xl p-6 border border-brand-stone">
                {property.description}
              </div>
            </div>

            {/* Amenities */}
            <div>
              <h2 className="font-serif text-2xl font-bold text-brand-charcoal mb-4">
                {t.property.amenitiesTitle}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white rounded-2xl p-6 border border-brand-stone">
                {amenitiesList.map((amenity, idx) => {
                  const Icon = amenity.icon;
                  return (
                    <div key={idx} className="flex items-center gap-3 py-2 text-xs text-brand-charcoal">
                      <Icon className="w-4 h-4 text-brand-bronze shrink-0" />
                      <span>{amenity.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Check-in & Rules */}
            <div>
              <h2 className="font-serif text-2xl font-bold text-brand-charcoal mb-4">
                {t.property.houseRulesTitle}
              </h2>
              <div className="bg-white rounded-2xl p-6 border border-brand-stone space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-4 pb-4 border-b border-brand-stone/60">
                  <div>
                    <span className="font-bold text-brand-charcoal block">{t.search.checkIn}</span>
                    <span className="text-brand-taupe">{t.propertyDetails.checkInFrom.replace("{time}", property.checkInTimeStart)}</span>
                  </div>
                  <div>
                    <span className="font-bold text-brand-charcoal block">{t.search.checkOut}</span>
                    <span className="text-brand-taupe">{t.propertyDetails.checkOutBy.replace("{time}", property.checkOutTime)}</span>
                  </div>
                </div>
                <div className="text-brand-taupe leading-relaxed whitespace-pre-line">
                  {property.houseRules}
                </div>
              </div>
            </div>

            {/* Cancellation Policy */}
            <div>
              <h2 className="font-serif text-2xl font-bold text-brand-charcoal mb-4">
                {t.property.cancellationTitle}
              </h2>
              <div className="bg-white rounded-2xl p-6 border border-brand-stone text-xs text-brand-taupe leading-relaxed">
                {property.cancellationPolicy}
              </div>
            </div>
          </div>

          {/* Right Column: Sticky Booking Card */}
          <div className="lg:col-span-1 lg:sticky lg:top-24">
            <BookingPanel
              property={property}
              initialCheckIn={checkInParam}
              initialCheckOut={checkOutParam}
              initialGuests={guestsParam}
            />
          </div>
        </div>
      </main>

      {/* Full screen photo modal */}
      <PhotoGalleryModal
        photos={photos}
        initialIndex={selectedPhotoIdx}
        isOpen={isGalleryOpen}
        onClose={() => setIsGalleryOpen(false)}
        propertyName={property.name}
      />

      <Footer />
    </div>
  );
}

export default function PropertyDetailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-brand-ivory p-12 text-center text-xs text-brand-taupe">Loading residence details...</div>}>
      <PropertyDetailContent />
    </Suspense>
  );
}
