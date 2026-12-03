"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Property } from "@/lib/hostaway/mockData";
import { useLiveRates } from "@/lib/supabase/useLiveRates";
import { useTranslation } from "@/lib/translations";
import { Users, Bed, Bath, Sparkles, MapPin, ChevronLeft, ChevronRight } from "lucide-react";

interface PropertyCardProps {
  property: Property;
  searchParams?: { checkIn?: string; checkOut?: string; guests?: number };
}

const LUXE_FALLBACK_IMAGE =
  "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1600&q=80";
const AGADIR_BAY_BACKUP_IMAGE =
  "https://hostaway-platform.s3.us-west-2.amazonaws.com/listing/151810-616839-NU94i-7pCj631MLbpMRHZSgK9o3IUP15rg8---nq4pHE-6ae890cd8a868";

export function PropertyCard({ property, searchParams }: PropertyCardProps) {
  const { t, formatCurrency } = useTranslation();
  const [photoIdx, setPhotoIdx] = useState(0);
  // Same live Hostaway rate the property page shows in its booking panel
  const { getRate } = useLiveRates(searchParams?.checkIn, searchParams?.checkOut);
  const displayRate = getRate(property);
  const hasDates = Boolean(
    searchParams?.checkIn && searchParams?.checkOut && searchParams.checkOut > searchParams.checkIn
  );

  const photos = property.photos && property.photos.length > 0
    ? property.photos
    : [{ id: "1", url: property.heroImageUrl, caption: "", sortOrder: 0 }];

  const nextPhoto = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setPhotoIdx((prev) => (prev + 1) % photos.length);
  };

  const prevPhoto = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setPhotoIdx((prev) => (prev - 1 + photos.length) % photos.length);
  };

  // Build query string
  const query = new URLSearchParams();
  if (searchParams?.checkIn) query.set("checkIn", searchParams.checkIn);
  if (searchParams?.checkOut) query.set("checkOut", searchParams.checkOut);
  if (searchParams?.guests) query.set("guests", String(searchParams.guests));
  const queryString = query.toString() ? `?${query.toString()}` : "";

  const propertyHref = `/properties/${property.id}${queryString}`;

  return (
    <Link
      href={propertyHref}
      className="group rounded-2xl bg-white border border-brand-stone overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col cursor-pointer"
    >
      {/* Photo with Carousel Controls */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-brand-stoneLight">
        <img
          src={
            property.id === "606872" && (photos[photoIdx]?.url?.includes("151810-606872-") || !photos[photoIdx]?.url)
              ? AGADIR_BAY_BACKUP_IMAGE
              : photos[photoIdx]?.url || property.heroImageUrl || LUXE_FALLBACK_IMAGE
          }
          alt={property.name}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          loading="lazy"
          onError={(e) => {
            const target = e.currentTarget;
            target.onerror = null;
            if (String(property.id) === "606872" || property.city?.toLowerCase() === "agadir") {
              target.src = AGADIR_BAY_BACKUP_IMAGE;
            } else {
              target.src = LUXE_FALLBACK_IMAGE;
            }
          }}
        />

        {/* Badge Overlay */}
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5 z-10">
          <span className="px-2.5 py-1 rounded-full bg-brand-black/80 backdrop-blur-sm text-[10px] font-semibold tracking-wider text-brand-gold uppercase">
            {property.propertyType}
          </span>
          {property.isFeatured && (
            <span className="px-2.5 py-1 rounded-full bg-brand-gold text-brand-black text-[10px] font-bold tracking-wider uppercase flex items-center gap-1 shadow-sm">
              <Sparkles className="w-2.5 h-2.5" />
              {t.common.featured}
            </span>
          )}
        </div>

        {/* Carousel buttons on hover (always accessible on touch/mobile) */}
        {photos.length > 1 && (
          <div className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity z-10">
            <button
              type="button"
              onClick={prevPhoto}
              className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 text-brand-charcoal hover:bg-white flex items-center justify-center shadow-md min-w-[32px] min-h-[32px]"
              aria-label="Previous photo"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={nextPhoto}
              className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 text-brand-charcoal hover:bg-white flex items-center justify-center shadow-md min-w-[32px] min-h-[32px]"
              aria-label="Next photo"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Dots Counter */}
        {photos.length > 1 && (
          <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1 z-10 bg-black/40 backdrop-blur-xs px-2 py-0.5 rounded-full">
            <span className="text-[10px] font-medium text-white">
              {photoIdx + 1} / {photos.length}
            </span>
          </div>
        )}
      </div>

      {/* Content */}
      <div className="p-5 flex-1 flex flex-col justify-between">
        <div>
          {/* Location & City */}
          <div className="flex items-center gap-1 text-xs font-semibold text-brand-bronze mb-1">
            <MapPin className="w-3.5 h-3.5" />
            <span>{property.city}, {t.common.morocco}</span>
          </div>

          {/* Title */}
          <h3 className="font-serif text-lg font-bold text-brand-charcoal line-clamp-1 group-hover:text-brand-bronze transition-colors">
            {property.name}
          </h3>

          {/* Key specs */}
          <div className="flex items-center gap-4 text-xs text-brand-taupe mt-3 pb-4 border-b border-brand-stone/60">
            <div className="flex items-center gap-1">
              <Users className="w-3.5 h-3.5" />
              <span>{property.personCapacity} {t.property.guestsCapacity}</span>
            </div>
            <div className="flex items-center gap-1">
              <Bed className="w-3.5 h-3.5" />
              <span>{property.bedrooms} {t.property.bedroomsCount}</span>
            </div>
            <div className="flex items-center gap-1">
              <Bath className="w-3.5 h-3.5" />
              <span>{property.bathrooms} {t.property.bathroomsCount}</span>
            </div>
          </div>
        </div>

        {/* Price & Action */}
        <div className="pt-4 flex items-baseline justify-between">
          <div>
            <span className="text-[11px] text-brand-taupe font-medium">
              {hasDates ? t.common.avg : `${t.property.from} `}
            </span>
            <span className="text-xl font-bold text-brand-charcoal font-sans tracking-tight">
              {formatCurrency(displayRate)}
            </span>
            <span className="text-xs text-brand-taupe"> {t.property.perNight}</span>
          </div>

          <span className="btn-luxe-primary px-4 sm:px-5 h-[42px] min-h-[42px] rounded-full text-xs tracking-wide whitespace-nowrap shrink-0">
            <span>{t.common.viewStay}</span>
          </span>
        </div>
      </div>
    </Link>
  );
}
