"use client";

import React, { useState, useMemo, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { PropertyCard } from "@/components/booking/PropertyCard";
import { SearchWidget } from "@/components/booking/SearchWidget";
import { Property, matchesDestinationFilter } from "@/lib/hostaway/mockData";
import { useSupabaseProperties } from "@/lib/supabase/useProperties";
import { useLiveRates } from "@/lib/supabase/useLiveRates";
import { useTranslation } from "@/lib/translations";
import {
  SlidersHorizontal,
  MapPin,
  List,
  Map as MapIcon,
  X,
  Check,
  RotateCcw,
  Sparkles,
  ChevronDown,
} from "lucide-react";

function SearchContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { t, locale } = useTranslation();

  // Read URL query parameters
  const cityParam = searchParams.get("city") || "";
  const checkInParam = searchParams.get("checkIn") || "";
  const checkOutParam = searchParams.get("checkOut") || "";
  const guestsParam = Number(searchParams.get("guests") || 2);

  // Filter states
  const [selectedCity, setSelectedCity] = useState(cityParam);
  const [selectedType, setSelectedType] = useState<string>("all");
  const [maxPrice, setMaxPrice] = useState<number>(15000);
  const [bedrooms, setBedrooms] = useState<number>(0);
  const [sortBy, setSortBy] = useState<"recommended" | "price_asc" | "price_desc">("recommended");
  const [sortOpen, setSortOpen] = useState(false);
  const sortRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (sortRef.current && !sortRef.current.contains(e.target as Node)) {
        setSortOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const [viewMode, setViewMode] = useState<"list" | "map">("list");
  const [isFilterDrawerOpen, setIsFilterDrawerOpen] = useState(false);

  const { properties: liveProperties } = useSupabaseProperties();
  const { getRate } = useLiveRates(checkInParam, checkOutParam);
  const [unavailableListingIds, setUnavailableListingIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    setSelectedCity(cityParam);
  }, [cityParam]);

  // Check live Hostaway calendar availability when check-in & check-out dates are searched
  useEffect(() => {
    if (!checkInParam || !checkOutParam || checkInParam >= checkOutParam) {
      setUnavailableListingIds(new Set());
      return;
    }

    fetch(
      `/api/hostaway/calendar?startDate=${encodeURIComponent(checkInParam)}&endDate=${encodeURIComponent(
        checkOutParam
      )}`
    )
      .then((res) => res.json())
      .then((data) => {
        const blocked = new Set<string>();
        if (Array.isArray(data.calendarDays)) {
          data.calendarDays.forEach((d: any) => {
            if (d.date >= checkInParam && d.date < checkOutParam) {
              if (!d.isAvailable || d.status !== "available") {
                blocked.add(String(d.propertyId));
              }
            }
          });
        }
        if (Array.isArray(data.reservations)) {
          data.reservations.forEach((r: any) => {
            if (r.bookingStatus === "cancelled") return;
            if (checkInParam < r.checkOutDate && checkOutParam > r.checkInDate) {
              blocked.add(String(r.propertyId));
            }
          });
        }
        setUnavailableListingIds(blocked);
      })
      .catch(() => {});
  }, [checkInParam, checkOutParam]);

  // Filter and sort listings from Supabase & live Hostaway calendar
  const filteredProperties = useMemo(() => {
    const requestedNights =
      checkInParam && checkOutParam && checkOutParam > checkInParam
        ? Math.round(
            (new Date(checkOutParam).getTime() - new Date(checkInParam).getTime()) / 86400000
          )
        : 0;

    return liveProperties.filter((p) => {
      if (p.isPublished === false) return false;
      // Live Hostaway calendar availability check
      if (requestedNights > 0) {
        if (unavailableListingIds.has(p.id)) return false;
        if (requestedNights < p.minStayNights) return false;
      }
      // City check (handles Marrakesh/Marrakech, Tamraght/Taghazout, Anza, Agadir, Tiznit)
      if (selectedCity && selectedCity !== "all") {
        if (!matchesDestinationFilter(p, selectedCity)) return false;
      }
      // Capacity check
      if (guestsParam && p.personCapacity < guestsParam) {
        return false;
      }
      // Property type check
      if (selectedType !== "all" && p.propertyType.toLowerCase() !== selectedType.toLowerCase()) {
        return false;
      }
      // Max price check (15000 = no upper bound)
      if (maxPrice < 15000 && getRate(p) > maxPrice) {
        return false;
      }
      // Bedrooms check: exact match for 1, 2, 3 bedrooms; 5+ for luxury villas
      if (bedrooms > 0) {
        if (bedrooms >= 5 ? p.bedrooms < 5 : p.bedrooms !== bedrooms) {
          return false;
        }
      }
      return true;
    }).sort((a, b) => {
      if (sortBy === "price_asc") return getRate(a) - getRate(b);
      if (sortBy === "price_desc") return getRate(b) - getRate(a);
      // Recommended: featured first
      return (b.isFeatured ? 1 : 0) - (a.isFeatured ? 1 : 0);
    });
  }, [
    liveProperties,
    getRate,
    unavailableListingIds,
    checkInParam,
    checkOutParam,
    selectedCity,
    guestsParam,
    selectedType,
    maxPrice,
    bedrooms,
    sortBy,
  ]);

  const handleResetFilters = () => {
    setSelectedType("all");
    setMaxPrice(15000);
    setBedrooms(0);
    setSortBy("recommended");
    if (selectedCity) {
      setSelectedCity("");
      const params = new URLSearchParams(searchParams.toString());
      params.delete("city");
      router.push(`/search${params.toString() ? `?${params.toString()}` : ""}`);
    }
  };

  const activeFilterCount =
    (selectedType !== "all" ? 1 : 0) +
    (maxPrice < 15000 ? 1 : 0) +
    (bedrooms > 0 ? 1 : 0);

  return (
    <div className="min-h-screen bg-brand-ivory flex flex-col justify-between">
      <Navbar />

      {/* Top Search Subheader (Transparent Champagne-Gold Banner) */}
      <div className="search-section-gold py-7 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <SearchWidget
            initialCity={selectedCity}
            initialCheckIn={checkInParam}
            initialCheckOut={checkOutParam}
            initialGuests={guestsParam}
            compact={true}
          />
        </div>
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex-1">
        {/* Results Bar & Filters Toolbar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 pb-6 border-b border-brand-stone/60">
          <div>
            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-brand-charcoal">
              {selectedCity
                ? `${selectedCity.charAt(0).toUpperCase() + selectedCity.slice(1)}, ${t.common.morocco}`
                : t.common.moroccanStays}
            </h1>
            <p className="text-xs text-brand-taupe mt-1">
              {t.common.showing} <strong>{filteredProperties.length}</strong> {t.search.propertiesFound}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Filter Drawer Toggle */}
            <button
              type="button"
              onClick={() => setIsFilterDrawerOpen(true)}
              className="btn-luxe-secondary px-4 h-[44px] min-h-[44px] rounded-full text-xs relative"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-brand-bronze" />
              <span>{t.search.filters}</span>
              {activeFilterCount > 0 && (
                <span className="ml-1 w-5 h-5 rounded-full bg-brand-bronze text-white text-[10px] font-bold flex items-center justify-center">
                  {activeFilterCount}
                </span>
              )}
            </button>

            {/* Custom Luxury Sort Dropdown */}
            <div className="relative" ref={sortRef}>
              <button
                type="button"
                onClick={() => setSortOpen((prev) => !prev)}
                className="flex items-center gap-2 px-4 h-[44px] min-h-[44px] rounded-full border border-brand-stone bg-white text-xs font-semibold text-brand-charcoal hover:border-brand-bronze shadow-xs transition-colors cursor-pointer select-none"
              >
                <span>
                  {sortBy === "price_asc"
                    ? t.search.sortPriceAsc
                    : sortBy === "price_desc"
                    ? t.search.sortPriceDesc
                    : t.search.sortRecommended}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-brand-bronze transition-transform duration-200 ${
                    sortOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {sortOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-brand-gold/40 bg-white/98 backdrop-blur-xl shadow-2xl p-1.5 z-50 animate-in fade-in zoom-in-95 duration-100">
                  <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-brand-taupe border-b border-brand-stone/50">
                    {t.search.filters}
                  </div>
                  {[
                    { id: "recommended", label: t.search.sortRecommended },
                    { id: "price_asc", label: t.search.sortPriceAsc },
                    { id: "price_desc", label: t.search.sortPriceDesc },
                  ].map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => {
                        setSortBy(option.id as any);
                        setSortOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                        sortBy === option.id
                          ? "bg-brand-ivory text-brand-bronze font-bold"
                          : "text-brand-charcoal hover:bg-brand-gold/10"
                      }`}
                    >
                      <span>{option.label}</span>
                      {sortBy === option.id && <Check className="w-3.5 h-3.5 text-brand-bronze" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* List / Map Switcher */}
            <div className="hidden sm:flex items-center rounded-full border border-brand-stone bg-white p-1 shadow-xs">
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={`p-2 min-h-[36px] min-w-[36px] rounded-full transition-colors flex items-center justify-center ${
                  viewMode === "list" ? "bg-brand-charcoal text-brand-gold" : "text-brand-taupe hover:text-brand-charcoal"
                }`}
                title="List View"
              >
                <List className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("map")}
                className={`p-2 min-h-[36px] min-w-[36px] rounded-full transition-colors flex items-center justify-center ${
                  viewMode === "map" ? "bg-brand-charcoal text-brand-gold" : "text-brand-taupe hover:text-brand-charcoal"
                }`}
                title="Map View"
              >
                <MapIcon className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Active Filter Chips Bar */}
        {(selectedCity || selectedType !== "all" || bedrooms > 0 || maxPrice < 15000) && (
          <div className="flex flex-wrap items-center gap-2 pt-4">
            {selectedCity && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCity("");
                  const params = new URLSearchParams(searchParams.toString());
                  params.delete("city");
                  router.push(`/search${params.toString() ? `?${params.toString()}` : ""}`);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-brand-gold/60 text-xs font-semibold text-brand-charcoal hover:bg-brand-ivory transition-colors shadow-xs"
              >
                <span>{selectedCity.charAt(0).toUpperCase() + selectedCity.slice(1)}</span>
                <X className="w-3.5 h-3.5 text-brand-bronze" />
              </button>
            )}
            {selectedType !== "all" && (
              <button
                type="button"
                onClick={() => setSelectedType("all")}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-brand-gold/60 text-xs font-semibold text-brand-charcoal hover:bg-brand-ivory transition-colors shadow-xs"
              >
                <span>{selectedType}</span>
                <X className="w-3.5 h-3.5 text-brand-bronze" />
              </button>
            )}
            {bedrooms > 0 && (
              <button
                type="button"
                onClick={() => setBedrooms(0)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-brand-gold/60 text-xs font-semibold text-brand-charcoal hover:bg-brand-ivory transition-colors shadow-xs"
              >
                <span>{bedrooms} {bedrooms === 1 ? "Bedroom" : "Bedrooms"}</span>
                <X className="w-3.5 h-3.5 text-brand-bronze" />
              </button>
            )}
            {maxPrice < 15000 && (
              <button
                type="button"
                onClick={() => setMaxPrice(15000)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-brand-gold/60 text-xs font-semibold text-brand-charcoal hover:bg-brand-ivory transition-colors shadow-xs"
              >
                <span>≤ {maxPrice.toLocaleString()} MAD</span>
                <X className="w-3.5 h-3.5 text-brand-bronze" />
              </button>
            )}
            <button
              type="button"
              onClick={handleResetFilters}
              className="text-xs font-bold text-brand-bronze hover:text-brand-charcoal underline underline-offset-4 ml-1"
            >
              {t.search.clearFilters}
            </button>
          </div>
        )}

        {/* Content Area: Grid or Map */}
        {viewMode === "list" ? (
          <div className="py-8">
            {filteredProperties.length === 0 ? (
              <div className="text-center py-20 bg-white rounded-3xl border border-brand-stone p-8 space-y-4">
                <div className="w-12 h-12 rounded-full bg-brand-stoneLight text-brand-taupe flex items-center justify-center mx-auto">
                  <MapPin className="w-6 h-6" />
                </div>
                <h3 className="font-serif text-xl font-bold text-brand-charcoal">
                  {t.searchPage.noMatch}
                </h3>
                <p className="text-xs text-brand-taupe max-w-sm mx-auto">
                  {t.searchPage.noMatchDesc}
                </p>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="btn-luxe-primary px-6 h-[46px] min-h-[46px] rounded-full text-xs"
                >
                  {t.searchPage.resetFilters}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {filteredProperties.map((prop) => (
                  <PropertyCard
                    key={prop.id}
                    property={prop}
                    searchParams={{
                      checkIn: checkInParam,
                      checkOut: checkOutParam,
                      guests: guestsParam,
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        ) : (
          /* Map View Mode */
          <div className="py-8 grid grid-cols-1 lg:grid-cols-3 gap-6 h-[75vh]">
            <div className="lg:col-span-1 overflow-y-auto space-y-4 pr-2">
              {filteredProperties.map((prop) => (
                <div
                  key={prop.id}
                  className="bg-white rounded-xl border border-brand-stone p-3 flex gap-3 hover:shadow-md transition-shadow"
                >
                  <img
                    src={prop.heroImageUrl}
                    alt=""
                    className="w-20 h-20 rounded-lg object-cover shrink-0"
                  />
                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div>
                      <div className="text-[10px] font-bold uppercase text-brand-bronze">
                        {prop.city}
                      </div>
                      <div className="text-xs font-bold text-brand-charcoal truncate">{prop.name}</div>
                    </div>
                    <div className="text-xs font-bold text-brand-charcoal font-sans">
                      {getRate(prop)} MAD <span className="text-[10px] text-brand-taupe">/ night</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Interactive Map Visual Simulator */}
            <div className="lg:col-span-2 bg-slate-200 rounded-3xl border border-brand-stone relative overflow-hidden flex items-center justify-center">
              <div
                className="absolute inset-0 bg-cover bg-center opacity-70"
                style={{
                  backgroundImage:
                    "url('https://images.unsplash.com/photo-1548013146-72479768bada?auto=format&fit=crop&w=1400&q=80')",
                }}
              />
              <div className="absolute inset-0 bg-brand-charcoal/40 backdrop-blur-[2px]" />

              <div className="relative z-10 text-center p-6 bg-white/90 backdrop-blur-md rounded-2xl border border-brand-stone shadow-2xl max-w-sm">
                <MapPin className="w-8 h-8 text-brand-bronze mx-auto mb-2" />
                <h4 className="font-serif text-lg font-bold text-brand-charcoal">
                  Moroccan Coast & Marrakech Map
                </h4>
                <p className="text-xs text-brand-taupe mt-1">
                  GPS coordinates verified: Agadir (30.42° N), Taghazout/Tamraght (30.54° N), Anza (30.45° N), Marrakech (31.62° N).
                </p>
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  className="mt-4 px-4 py-2 min-h-[44px] rounded-xl bg-brand-charcoal text-brand-gold text-xs font-semibold"
                >
                  {t.searchPage.returnToCards}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Filter Modal / Drawer */}
      {isFilterDrawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-end animate-in fade-in">
          <div className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col justify-between overflow-y-auto animate-in slide-in-from-right duration-200">
            <div className="p-6 border-b border-brand-stone flex items-center justify-between">
              <h3 className="font-serif text-xl font-bold text-brand-charcoal">{t.search.filters}</h3>
              <button
                type="button"
                onClick={() => setIsFilterDrawerOpen(false)}
                className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-brand-stoneLight"
                aria-label="Close filters"
              >
                <X className="w-5 h-5 text-brand-charcoal" />
              </button>
            </div>

            <div className="p-6 space-y-6 flex-1 text-xs">
              {/* Destination Filter */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-brand-taupe mb-2">
                  {t.search.destination}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: "", label: t.common.all },
                    { id: "agadir", label: "Agadir Bay" },
                    { id: "tamraght", label: "Tamraght & Taghazout" },
                    { id: "marrakech", label: "Marrakech" },
                    { id: "anza", label: "Anza Coast" },
                  ].map((dest) => {
                    const isSelected = selectedCity.toLowerCase() === dest.id;
                    return (
                      <button
                        key={dest.id || "all"}
                        type="button"
                        onClick={() => {
                          setSelectedCity(dest.id);
                          const params = new URLSearchParams(searchParams.toString());
                          if (dest.id) params.set("city", dest.id);
                          else params.delete("city");
                          router.push(`/search${params.toString() ? `?${params.toString()}` : ""}`);
                        }}
                        className={`p-2.5 rounded-xl border text-center font-semibold min-h-[42px] transition-colors ${
                          isSelected
                            ? "bg-brand-charcoal text-brand-gold border-brand-charcoal"
                            : "border-brand-stone hover:bg-brand-stoneLight text-brand-charcoal"
                        }`}
                      >
                        {dest.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Property Type */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-brand-taupe mb-2">
                  {t.search.propertyType}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {["all", "Apartment", "Studio", "Villa"].map((typ) => {
                    const typeCount = liveProperties.filter((p) => {
                      if (p.isPublished === false) return false;
                      if (selectedCity && selectedCity !== "all" && !matchesDestinationFilter(p, selectedCity)) return false;
                      if (typ !== "all" && p.propertyType.toLowerCase() !== typ.toLowerCase()) return false;
                      return true;
                    }).length;
                    return (
                      <button
                        key={typ}
                        type="button"
                        onClick={() => setSelectedType(typ)}
                        className={`p-2.5 rounded-xl border text-center font-semibold capitalize min-h-[44px] transition-colors flex items-center justify-center gap-1.5 ${
                          selectedType.toLowerCase() === typ.toLowerCase()
                            ? "bg-brand-charcoal text-brand-gold border-brand-charcoal"
                            : "border-brand-stone hover:bg-brand-stoneLight text-brand-charcoal"
                        }`}
                      >
                        <span>{typ === "all" ? t.common.all : typ}</span>
                        <span className="text-[10px] opacity-75">({typeCount})</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Price Range Slider */}
              <div>
                <div className="flex justify-between items-center mb-2">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-brand-taupe">
                    {t.search.priceRange}
                  </label>
                  <span className="font-bold text-brand-charcoal font-sans">
                    {maxPrice >= 15000
                      ? t.searchPage.anyPrice
                      : t.searchPage.upTo.replace(
                          "{price}",
                          maxPrice.toLocaleString(locale === "fr" ? "fr-FR" : "en-US")
                        )}
                  </span>
                </div>
                <input
                  type="range"
                  min={400}
                  max={15000}
                  step={100}
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(Number(e.target.value))}
                  className="w-full accent-brand-bronze cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-brand-taupe mt-1">
                  <span>400 MAD</span>
                  <span>15,000+ MAD</span>
                </div>
              </div>

              {/* Bedrooms */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-brand-taupe mb-2">
                  {t.search.bedrooms}
                </label>
                <div className="flex items-center gap-2">
                  {[0, 1, 2, 3, 5].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setBedrooms(num)}
                      className={`flex-1 py-2 rounded-xl border font-semibold min-h-[44px] transition-colors ${
                        bedrooms === num
                          ? "bg-brand-bronze text-white border-brand-bronze"
                          : "border-brand-stone hover:bg-brand-stoneLight text-brand-charcoal"
                      }`}
                    >
                      {num === 0 ? t.searchPage.anyBedrooms : `${num} BR`}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="p-6 border-t border-brand-stone flex items-center gap-3 bg-brand-ivory/50">
              <button
                type="button"
                onClick={handleResetFilters}
                className="btn-luxe-secondary flex-1 h-[48px] min-h-[48px] rounded-full text-xs"
              >
                {t.search.clearFilters}
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode("list");
                  setIsFilterDrawerOpen(false);
                }}
                className="btn-luxe-primary flex-1 h-[48px] min-h-[48px] rounded-full text-xs"
              >
                <span>{t.search.applyFilters} ({filteredProperties.length})</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-brand-ivory p-12 text-center text-xs text-brand-taupe">Loading Moroccan residences...</div>}>
      <SearchContent />
    </Suspense>
  );
}
