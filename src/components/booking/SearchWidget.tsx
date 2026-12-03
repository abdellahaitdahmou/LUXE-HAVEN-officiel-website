"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useTranslation } from "@/lib/translations";
import {
  MapPin,
  Calendar as CalendarIcon,
  Users,
  Search,
  X,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Minus,
  Plus,
  RotateCcw,
} from "lucide-react";

interface SearchWidgetProps {
  initialCity?: string;
  initialCheckIn?: string;
  initialCheckOut?: string;
  initialGuests?: number;
  className?: string;
  compact?: boolean;
}

export function SearchWidget({
  initialCity = "",
  initialCheckIn = "",
  initialCheckOut = "",
  initialGuests = 2,
  className = "",
  compact = false,
}: SearchWidgetProps) {
  const router = useRouter();
  const { t, dir, locale } = useTranslation();

  const [city, setCity] = useState(initialCity);
  const [checkIn, setCheckIn] = useState(initialCheckIn);
  const [checkOut, setCheckOut] = useState(initialCheckOut);
  const [guests, setGuests] = useState(initialGuests);

  const checkInInputRef = useRef<HTMLInputElement>(null);
  const checkOutInputRef = useRef<HTMLInputElement>(null);
  const mobileCheckInInputRef = useRef<HTMLInputElement>(null);
  const mobileCheckOutInputRef = useRef<HTMLInputElement>(null);

  const [destinationOpen, setDestinationOpen] = useState(false);
  const [guestsOpen, setGuestsOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calendarActiveField, setCalendarActiveField] = useState<"checkIn" | "checkOut">("checkIn");
  const [calendarViewMonth, setCalendarViewMonth] = useState(() => {
    const base = initialCheckIn ? new Date(`${initialCheckIn}T00:00:00`) : new Date();
    return isNaN(base.getTime()) ? new Date() : new Date(base.getFullYear(), base.getMonth(), 1);
  });
  const [hoveredCalendarDate, setHoveredCalendarDate] = useState<string | null>(null);

  const destinationRef = useRef<HTMLDivElement>(null);
  const guestsRef = useRef<HTMLDivElement>(null);
  const calendarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (destinationRef.current && !destinationRef.current.contains(e.target as Node)) {
        setDestinationOpen(false);
      }
      if (guestsRef.current && !guestsRef.current.contains(e.target as Node)) {
        setGuestsOpen(false);
      }
      if (calendarRef.current && !calendarRef.current.contains(e.target as Node)) {
        setCalendarOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const todayStr = React.useMemo(() => new Date().toISOString().split("T")[0], []);

  const formatDisplayDate = (dateStr: string) => {
    if (!dateStr) return "";
    const d = new Date(`${dateStr}T00:00:00`);
    if (isNaN(d.getTime())) return dateStr;
    if (locale === "fr") {
      return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
    }
    if (locale === "ar") {
      return d.toLocaleDateString("ar-MA", { day: "numeric", month: "short", year: "numeric" });
    }
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  };

  const getGuestsLabel = (count: number) => {
    if (locale === "fr") {
      return `${count} ${count > 1 ? "voyageurs" : "voyageur"}`;
    }
    if (locale === "ar") {
      return `${count} ${count > 1 ? "ضيوف" : "ضيف"}`;
    }
    return `${count} ${count > 1 ? "Guests" : "Guest"}`;
  };

  const calendarGrid = React.useMemo(() => {
    const year = calendarViewMonth.getFullYear();
    const month = calendarViewMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const startWeekday = (firstDay.getDay() + 6) % 7; // Monday = 0, Sunday = 6
    const daysCount = lastDay.getDate();

    const cells: {
      dateStr: string | null;
      dayNum: number | null;
      isPast: boolean;
      isToday: boolean;
    }[] = [];

    for (let i = 0; i < startWeekday; i++) {
      cells.push({ dateStr: null, dayNum: null, isPast: true, isToday: false });
    }

    for (let d = 1; d <= daysCount; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const isPast = dateStr < todayStr;
      const isToday = dateStr === todayStr;
      cells.push({ dateStr, dayNum: d, isPast, isToday });
    }

    return cells;
  }, [calendarViewMonth, todayStr]);

  useEffect(() => {
    setCity(initialCity);
  }, [initialCity]);

  useEffect(() => {
    setCheckIn(initialCheckIn);
  }, [initialCheckIn]);

  useEffect(() => {
    setCheckOut(initialCheckOut);
  }, [initialCheckOut]);

  useEffect(() => {
    setGuests(initialGuests);
  }, [initialGuests]);

  const pushSearchUrl = (nextCity: string, nextIn = checkIn, nextOut = checkOut, nextGuests = guests) => {
    const params = new URLSearchParams();
    if (nextCity) params.set("city", nextCity);
    if (nextIn) params.set("checkIn", nextIn);
    if (nextOut) params.set("checkOut", nextOut);
    if (nextGuests) params.set("guests", String(nextGuests));
    router.push(`/search?${params.toString()}`);
  };

  // Mobile modal states
  const [activeModal, setActiveModal] = useState<"destination" | "dates" | "guests" | null>(null);

  const destinations = [
    {
      name: "Agadir",
      label: "Agadir Bay & Founty",
      desc:
        locale === "fr"
          ? "Plages dorées & appartements marina"
          : locale === "ar"
          ? "شواطئ ذهبية وشقق المارينا"
          : "Golden beaches & marina apartments",
    },
    {
      name: "Tamraght",
      label: "Tamraght & Taghazout",
      desc:
        locale === "fr"
          ? "Côte de surf & terrasses panoramiques vue mer"
          : locale === "ar"
          ? "ساحل ركوب الأمواج وإطلالات بانورامية"
          : "Surf coast & panoramic ocean terraces",
    },
    {
      name: "Anza",
      label: "Anza Coast",
      desc:
        locale === "fr"
          ? "Résidences en front de mer & spots de surf"
          : locale === "ar"
          ? "واجهة بحرية وأماكن ركوب أمواج"
          : "Seaside retreats & surf points",
    },
    {
      name: "Marrakech",
      label: "Marrakech Palmeraie",
      desc:
        locale === "fr"
          ? "Villas privées, piscine & prestations de grand standing"
          : locale === "ar"
          ? "فيلات خاصة، مسابح ومرافق فاخرة"
          : "Private villas, pool & luxury amenities",
    },
    {
      name: "Tiznit",
      label: "Tiznit & South",
      desc:
        locale === "fr"
          ? "Échappées paisibles sur la côte atlantique"
          : locale === "ar"
          ? "إقامات هادئة على الساحل الأطلسي"
          : "Peaceful Atlantic coastal escapes",
    },
  ];

  const handleSearch = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const params = new URLSearchParams();
    if (city) params.set("city", city);
    if (checkIn) params.set("checkIn", checkIn);
    if (checkOut) params.set("checkOut", checkOut);
    if (guests) params.set("guests", String(guests));

    router.push(`/search?${params.toString()}`);
  };

  return (
    <div className={`w-full relative z-30 ${className}`}>
      {/* Desktop / Large Screen Bar */}
      <form
        onSubmit={handleSearch}
        className="hidden md:flex items-center search-bar-luxe-gold rounded-full p-2 divide-x divide-brand-gold/40 transition-all"
      >
        {/* Destination Custom Luxury Dropdown */}
        <div
          ref={destinationRef}
          className="relative flex-1 px-6 py-2 rounded-l-full hover:bg-brand-gold/15 transition-colors cursor-pointer select-none"
          onClick={() => {
            setDestinationOpen((prev) => !prev);
            setGuestsOpen(false);
          }}
        >
          <label className="block text-[10px] font-bold uppercase tracking-[0.15em] text-brand-bronze cursor-pointer select-none">
            {t.search.destination}
          </label>
          <div className="flex items-center justify-between gap-1 py-1">
            <span className="text-sm font-bold text-brand-charcoal truncate">
              {city
                ? destinations.find((d) => d.name.toLowerCase() === city.toLowerCase())?.label || city
                : t.search.allDestinationsWithCountry}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-brand-bronze transition-transform duration-200 shrink-0 ${
                destinationOpen ? "rotate-180" : ""
              }`}
            />
          </div>

          {/* Custom Luxury Floating Menu */}
          {destinationOpen && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute left-0 top-[calc(100%+14px)] w-80 sm:w-96 rounded-2xl border-2 border-brand-gold/60 bg-[#FFFDF9] shadow-[0_24px_60px_-12px_rgba(24,21,17,0.38)] p-2.5 z-[100] animate-in fade-in zoom-in-95 duration-150"
            >
              <div className="px-3 py-2 text-[10px] font-bold uppercase tracking-[0.15em] text-brand-taupe border-b border-brand-stone/60 flex items-center justify-between">
                <span>
                  {locale === "fr"
                    ? "Destinations au Maroc"
                    : locale === "ar"
                    ? "الوجهات في المغرب"
                    : "Destinations in Morocco"}
                </span>
                <span className="text-[10px] text-brand-bronze font-semibold">
                  6 {locale === "fr" ? "choix" : locale === "ar" ? "خيارات" : "options"}
                </span>
              </div>

              <div className="py-1 max-h-[340px] overflow-y-auto space-y-1">
                {/* All Destinations Option */}
                <button
                  type="button"
                  onClick={() => {
                    setCity("");
                    setDestinationOpen(false);
                    if (compact) pushSearchUrl("");
                  }}
                  className={`w-full flex items-center justify-between p-2.5 rounded-xl text-left transition-all ${
                    !city
                      ? "bg-brand-ivory border border-brand-gold/50 shadow-xs"
                      : "hover:bg-brand-gold/10"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-brand-gold/20 flex items-center justify-center shrink-0">
                      <Compass className="w-4 h-4 text-brand-bronze" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-brand-charcoal truncate">
                        {t.search.allDestinationsWithCountry}
                      </div>
                      <div className="text-[10px] text-brand-taupe truncate">
                        {locale === "fr"
                          ? "Toutes nos villas, riads & résidences"
                          : locale === "ar"
                          ? "جميع الفيلات والشقق والرياضات"
                          : "All luxury stays across Morocco"}
                      </div>
                    </div>
                  </div>
                  {!city && <Check className="w-4 h-4 text-brand-bronze shrink-0" />}
                </button>

                {/* Each City Option */}
                {destinations.map((d) => {
                  const isSelected = city.toLowerCase() === d.name.toLowerCase();
                  return (
                    <button
                      key={d.name}
                      type="button"
                      onClick={() => {
                        const val = d.name.toLowerCase();
                        setCity(val);
                        setDestinationOpen(false);
                        if (compact) pushSearchUrl(val);
                      }}
                      className={`w-full flex items-center justify-between p-2.5 rounded-xl text-left transition-all ${
                        isSelected
                          ? "bg-brand-ivory border border-brand-gold/50 shadow-xs"
                          : "hover:bg-brand-gold/10"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-brand-gold/15 flex items-center justify-center shrink-0">
                          <MapPin className="w-4 h-4 text-brand-bronze" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-brand-charcoal truncate">
                            {d.label}
                          </div>
                          <div className="text-[10px] text-brand-taupe truncate">
                            {d.desc}
                          </div>
                        </div>
                      </div>
                      {isSelected && <Check className="w-4 h-4 text-brand-bronze shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Combined Dates Container with Single-Click Luxury Calendar Popover */}
        <div ref={calendarRef} className="relative flex-1 flex divide-x divide-brand-gold/40">
          {/* Check-In */}
          <div
            onClick={() => {
              setCalendarOpen((prev) => (calendarActiveField === "checkIn" && prev ? false : true));
              setCalendarActiveField("checkIn");
              setDestinationOpen(false);
              setGuestsOpen(false);
            }}
            className={`flex-1 px-6 py-2 transition-colors cursor-pointer select-none ${
              calendarOpen && calendarActiveField === "checkIn" ? "bg-brand-gold/25" : "hover:bg-brand-gold/15"
            }`}
          >
            <label className="block text-[10px] font-bold uppercase tracking-[0.15em] text-brand-bronze cursor-pointer select-none">
              {t.search.checkIn}
            </label>
            <div className="flex items-center justify-between gap-1 py-1">
              <span
                className={`text-sm font-bold truncate ${
                  checkIn ? "text-brand-charcoal" : "text-brand-taupe font-medium"
                }`}
              >
                {checkIn ? formatDisplayDate(checkIn) : locale === "fr" ? "JJ/MM/AAAA" : "MM/DD/YYYY"}
              </span>
              <CalendarIcon className="w-3.5 h-3.5 text-brand-bronze shrink-0" />
            </div>
          </div>

          {/* Check-Out */}
          <div
            onClick={() => {
              setCalendarOpen((prev) => (calendarActiveField === "checkOut" && prev ? false : true));
              setCalendarActiveField("checkOut");
              setDestinationOpen(false);
              setGuestsOpen(false);
            }}
            className={`flex-1 px-6 py-2 transition-colors cursor-pointer select-none ${
              calendarOpen && calendarActiveField === "checkOut" ? "bg-brand-gold/25" : "hover:bg-brand-gold/15"
            }`}
          >
            <label className="block text-[10px] font-bold uppercase tracking-[0.15em] text-brand-bronze cursor-pointer select-none">
              {t.search.checkOut}
            </label>
            <div className="flex items-center justify-between gap-1 py-1">
              <span
                className={`text-sm font-bold truncate ${
                  checkOut ? formatDisplayDate(checkOut) : locale === "fr" ? "JJ/MM/AAAA" : "MM/DD/YYYY"
                }`}
              >
                {checkOut ? formatDisplayDate(checkOut) : locale === "fr" ? "JJ/MM/AAAA" : "MM/DD/YYYY"}
              </span>
              <CalendarIcon className="w-3.5 h-3.5 text-brand-bronze shrink-0" />
            </div>
          </div>

          {/* Floating Luxury Calendar Popover */}
          {calendarOpen && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute left-1/2 -translate-x-1/2 top-[calc(100%+14px)] w-[360px] sm:w-[400px] rounded-2xl border-2 border-brand-gold/60 bg-[#FFFDF9] shadow-[0_24px_60px_-12px_rgba(24,21,17,0.38)] p-4 z-[100] animate-in fade-in zoom-in-95 duration-150"
            >
              {/* Header with Step Prompt & Month Navigation */}
              <div className="pb-3 border-b border-brand-stone/60">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-brand-bronze">
                    {calendarActiveField === "checkIn"
                      ? locale === "fr"
                        ? "1. Date d'arrivée"
                        : locale === "ar"
                        ? "1. تاريخ الوصول"
                        : "1. Check-In Date"
                      : locale === "fr"
                      ? "2. Date de départ"
                      : locale === "ar"
                      ? "2. تاريخ المغادرة"
                      : "2. Check-Out Date"}
                  </span>
                  <span className="text-[10px] text-brand-taupe font-medium">
                    {checkIn && checkOut ? `${checkIn} → ${checkOut}` : locale === "fr" ? "1 clic pour choisir" : "1 click to pick"}
                  </span>
                </div>

                <div className="flex items-center justify-between mt-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      setCalendarViewMonth(
                        new Date(calendarViewMonth.getFullYear(), calendarViewMonth.getMonth() - 1, 1)
                      )
                    }
                    className="w-8 h-8 rounded-full border border-brand-stone bg-white flex items-center justify-center hover:bg-brand-stoneLight transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4 text-brand-charcoal" />
                  </button>

                  <span className="font-serif font-bold text-sm text-brand-charcoal capitalize">
                    {calendarViewMonth.toLocaleDateString(
                      locale === "fr" ? "fr-FR" : locale === "ar" ? "ar-MA" : "en-US",
                      { month: "long", year: "numeric" }
                    )}
                  </span>

                  <button
                    type="button"
                    onClick={() =>
                      setCalendarViewMonth(
                        new Date(calendarViewMonth.getFullYear(), calendarViewMonth.getMonth() + 1, 1)
                      )
                    }
                    className="w-8 h-8 rounded-full border border-brand-stone bg-white flex items-center justify-center hover:bg-brand-stoneLight transition-colors"
                  >
                    <ChevronRight className="w-4 h-4 text-brand-charcoal" />
                  </button>
                </div>
              </div>

              {/* Weekday Names Header */}
              <div className="grid grid-cols-7 gap-1 pt-3 pb-1 text-center">
                {(locale === "fr"
                  ? ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"]
                  : locale === "ar"
                  ? ["إثن", "ثلا", "أرب", "خمي", "جمع", "سبت", "أحد"]
                  : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
                ).map((w, idx) => (
                  <div key={idx} className="text-[10px] font-bold uppercase tracking-wider text-brand-taupe">
                    {w}
                  </div>
                ))}
              </div>

              {/* Month Days Grid */}
              <div className="grid grid-cols-7 gap-1 pt-1 pb-3 text-center">
                {calendarGrid.map((cell, idx) => {
                  if (!cell.dayNum || !cell.dateStr) {
                    return <div key={`empty-${idx}`} className="h-8" />;
                  }

                  const isSelectedIn = cell.dateStr === checkIn;
                  const isSelectedOut = cell.dateStr === checkOut;
                  const isInRange = checkIn && checkOut && cell.dateStr > checkIn && cell.dateStr < checkOut;
                  const isHoverRange =
                    calendarActiveField === "checkOut" &&
                    checkIn &&
                    !checkOut &&
                    hoveredCalendarDate &&
                    cell.dateStr > checkIn &&
                    cell.dateStr <= hoveredCalendarDate;

                  let cellClasses =
                    "relative h-8 w-8 mx-auto flex items-center justify-center text-xs font-semibold transition-all ";

                  if (cell.isPast) {
                    cellClasses += "text-brand-taupe/30 cursor-not-allowed";
                  } else if (isSelectedIn || isSelectedOut) {
                    cellClasses += "bg-brand-charcoal text-brand-gold font-bold shadow-md scale-105 z-10 rounded-full";
                  } else if (isInRange || isHoverRange) {
                    cellClasses += "bg-brand-gold/25 text-brand-charcoal font-bold rounded-none";
                  } else if (cell.isToday) {
                    cellClasses += "border border-brand-bronze text-brand-charcoal font-bold rounded-full hover:bg-brand-gold/20 cursor-pointer";
                  } else {
                    cellClasses += "text-brand-charcoal hover:bg-brand-gold/20 hover:scale-105 rounded-full cursor-pointer";
                  }

                  return (
                    <button
                      key={cell.dateStr}
                      type="button"
                      disabled={cell.isPast}
                      onMouseEnter={() => !cell.isPast && setHoveredCalendarDate(cell.dateStr)}
                      onMouseLeave={() => setHoveredCalendarDate(null)}
                      onClick={() => {
                        if (cell.isPast || !cell.dateStr) return;
                        if (calendarActiveField === "checkIn") {
                          setCheckIn(cell.dateStr);
                          if (checkOut && cell.dateStr >= checkOut) {
                            setCheckOut("");
                          }
                          setCalendarActiveField("checkOut");
                          if (compact && checkOut && cell.dateStr < checkOut) {
                            pushSearchUrl(city, cell.dateStr, checkOut, guests);
                          }
                        } else {
                          // Picking checkOut
                          if (!checkIn || cell.dateStr <= checkIn) {
                            setCheckIn(cell.dateStr);
                            setCheckOut("");
                            setCalendarActiveField("checkOut");
                          } else {
                            setCheckOut(cell.dateStr);
                            setCalendarOpen(false);
                            if (compact) {
                              pushSearchUrl(city, checkIn, cell.dateStr, guests);
                            }
                          }
                        }
                      }}
                      className={cellClasses}
                    >
                      {cell.dayNum}
                    </button>
                  );
                })}
              </div>

              {/* Quick Preset Buttons & Reset */}
              <div className="pt-2 border-t border-brand-stone/60 flex items-center justify-between text-[11px] gap-1">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const today = new Date();
                      const dayOfWeek = today.getDay();
                      const diffToFri = (5 - dayOfWeek + 7) % 7 || 7;
                      const friday = new Date(today);
                      friday.setDate(today.getDate() + diffToFri);
                      const sunday = new Date(friday);
                      sunday.setDate(friday.getDate() + 2);
                      const inStr = friday.toISOString().split("T")[0];
                      const outStr = sunday.toISOString().split("T")[0];
                      setCheckIn(inStr);
                      setCheckOut(outStr);
                      setCalendarOpen(false);
                      if (compact) pushSearchUrl(city, inStr, outStr, guests);
                    }}
                    className="px-2.5 py-1 rounded-full bg-brand-ivory hover:bg-brand-gold/20 text-brand-charcoal font-semibold border border-brand-stone/60 transition-colors"
                  >
                    {locale === "fr" ? "Ce week-end" : locale === "ar" ? "عطلة الأسبوع" : "This weekend"}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const today = new Date();
                      const dayOfWeek = today.getDay();
                      const diffToMon = (1 - dayOfWeek + 7) % 7 || 7;
                      const monday = new Date(today);
                      monday.setDate(today.getDate() + diffToMon);
                      const nextSunday = new Date(monday);
                      nextSunday.setDate(monday.getDate() + 6);
                      const inStr = monday.toISOString().split("T")[0];
                      const outStr = nextSunday.toISOString().split("T")[0];
                      setCheckIn(inStr);
                      setCheckOut(outStr);
                      setCalendarOpen(false);
                      if (compact) pushSearchUrl(city, inStr, outStr, guests);
                    }}
                    className="px-2.5 py-1 rounded-full bg-brand-ivory hover:bg-brand-gold/20 text-brand-charcoal font-semibold border border-brand-stone/60 transition-colors"
                  >
                    {locale === "fr" ? "Semaine prochaine" : locale === "ar" ? "الأسبوع القادم" : "Next week"}
                  </button>
                </div>

                {(checkIn || checkOut) && (
                  <button
                    type="button"
                    onClick={() => {
                      setCheckIn("");
                      setCheckOut("");
                      setCalendarActiveField("checkIn");
                      if (compact) pushSearchUrl(city, "", "", guests);
                    }}
                    className="text-brand-taupe hover:text-brand-charcoal font-bold flex items-center gap-1 text-[10px] uppercase tracking-wider"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{locale === "fr" ? "Effacer" : locale === "ar" ? "مسح" : "Clear"}</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Guests Custom Luxury Dropdown */}
        <div
          ref={guestsRef}
          className="relative w-44 px-6 py-2 hover:bg-brand-gold/15 transition-colors cursor-pointer select-none"
          onClick={() => {
            setGuestsOpen((prev) => !prev);
            setDestinationOpen(false);
            setCalendarOpen(false);
          }}
        >
          <label className="block text-[10px] font-bold uppercase tracking-[0.15em] text-brand-bronze cursor-pointer select-none">
            {t.search.guests}
          </label>
          <div className="flex items-center justify-between gap-1 py-1">
            <span className="text-sm font-bold text-brand-charcoal truncate">
              {getGuestsLabel(guests)}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-brand-bronze transition-transform duration-200 shrink-0 ${
                guestsOpen ? "rotate-180" : ""
              }`}
            />
          </div>

          {/* Custom Luxury Floating Guests Menu */}
          {guestsOpen && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute right-0 top-[calc(100%+14px)] w-72 rounded-2xl border-2 border-brand-gold/60 bg-[#FFFDF9] shadow-[0_24px_60px_-12px_rgba(24,21,17,0.38)] p-3.5 z-[100] animate-in fade-in zoom-in-95 duration-150"
            >
              <div className="px-2 pb-2 text-[10px] font-bold uppercase tracking-[0.15em] text-brand-taupe border-b border-brand-stone/60 flex items-center justify-between">
                <span>{t.search.guests}</span>
                <span className="text-brand-bronze font-semibold">Max 12</span>
              </div>

              {/* Interactive Stepper */}
              <div className="flex items-center justify-between p-3 my-2.5 rounded-xl bg-brand-ivory border border-brand-stone/60">
                <div>
                  <div className="text-xs font-bold text-brand-charcoal">
                    {guests} {guests === 1 ? t.common.guest : t.common.guests}
                  </div>
                  <div className="text-[10px] text-brand-taupe">
                    {locale === "fr"
                      ? "Adultes & enfants inclus"
                      : locale === "ar"
                      ? "البالغين والأطفال"
                      : "Adults & children"}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={guests <= 1}
                    onClick={(e) => {
                      e.stopPropagation();
                      const next = Math.max(1, guests - 1);
                      setGuests(next);
                      if (compact) pushSearchUrl(city, checkIn, checkOut, next);
                    }}
                    className="w-8 h-8 rounded-full border border-brand-stone bg-white flex items-center justify-center font-bold text-sm text-brand-charcoal hover:bg-brand-stoneLight disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                  >
                    <Minus className="w-3.5 h-3.5 text-brand-charcoal" />
                  </button>
                  <span className="w-5 text-center font-bold font-sans text-sm text-brand-charcoal">
                    {guests}
                  </span>
                  <button
                    type="button"
                    disabled={guests >= 12}
                    onClick={(e) => {
                      e.stopPropagation();
                      const next = Math.min(12, guests + 1);
                      setGuests(next);
                      if (compact) pushSearchUrl(city, checkIn, checkOut, next);
                    }}
                    className="w-8 h-8 rounded-full border border-brand-stone bg-white flex items-center justify-center font-bold text-sm text-brand-charcoal hover:bg-brand-stoneLight disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                  >
                    <Plus className="w-3.5 h-3.5 text-brand-charcoal" />
                  </button>
                </div>
              </div>

              {/* Quick Presets Grid */}
              <div className="grid grid-cols-4 gap-1.5 pt-1">
                {[1, 2, 3, 4, 5, 6, 8, 10].map((num) => {
                  const isSelected = guests === num;
                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() => {
                        setGuests(num);
                        setGuestsOpen(false);
                        if (compact) pushSearchUrl(city, checkIn, checkOut, num);
                      }}
                      className={`py-2 px-1 rounded-xl text-xs font-bold transition-all text-center ${
                        isSelected
                          ? "bg-brand-charcoal text-brand-gold shadow-sm scale-105"
                          : "bg-white hover:bg-brand-gold/15 text-brand-charcoal border border-brand-stone/60"
                      }`}
                    >
                      {num} {locale === "ar" ? "أفراد" : "pers."}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setGuestsOpen(false)}
                className="w-full mt-3 py-2 rounded-xl text-xs font-bold bg-brand-charcoal text-brand-gold hover:bg-brand-bronze hover:text-white transition-colors"
              >
                {locale === "fr" ? "Confirmer" : locale === "ar" ? "تأكيد" : "Done"}
              </button>
            </div>
          )}
        </div>

        {/* Submit Button */}
        <div className="pl-2 pr-0.5 py-0.5 border-none">
          <button
            type="submit"
            className="btn-luxe-primary h-[54px] min-h-[54px] px-7 py-3.5 rounded-full text-sm tracking-wide whitespace-nowrap group"
          >
            <span className="w-7 h-7 rounded-full bg-brand-gold/20 flex items-center justify-center transition-transform group-hover:scale-110">
              <Search className="w-4 h-4 text-brand-gold group-hover:text-white transition-colors" />
            </span>
            <span>{t.search.searchBtn}</span>
          </button>
        </div>
      </form>

      {/* Mobile Screen Trigger Box */}
      <div className="md:hidden search-bar-luxe-gold rounded-2xl p-4 space-y-3">
        <button
          type="button"
          onClick={() => setActiveModal("destination")}
          className="w-full flex items-center justify-between p-3.5 min-h-[52px] rounded-xl bg-brand-ivory text-left border border-brand-stone/60 hover:border-brand-bronze/50 transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-brand-gold/20 flex items-center justify-center">
              <MapPin className="w-4 h-4 text-brand-bronze" />
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-brand-taupe">
                {t.search.destination}
              </div>
              <div className="text-xs font-semibold text-brand-charcoal">
                {city ? city.charAt(0).toUpperCase() + city.slice(1) : t.search.allDestinations}
              </div>
            </div>
          </div>
          <span className="text-xs text-brand-bronze font-semibold px-2.5 py-1 rounded-full bg-white border border-brand-stone/60">
            {t.common.edit}
          </span>
        </button>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setActiveModal("dates")}
            className="flex items-center justify-between p-3 min-h-[52px] rounded-xl bg-brand-ivory text-left border border-brand-stone/60 hover:border-brand-bronze/50 transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <CalendarIcon className="w-4 h-4 text-brand-bronze shrink-0" />
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase text-brand-taupe">{t.common.dates}</div>
                <div className="text-xs font-semibold text-brand-charcoal truncate">
                  {checkIn ? `${checkIn.slice(5)} to ${checkOut ? checkOut.slice(5) : "..."}` : t.common.addDates}
                </div>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveModal("guests")}
            className="flex items-center justify-between p-3 min-h-[52px] rounded-xl bg-brand-ivory text-left border border-brand-stone/60 hover:border-brand-bronze/50 transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <Users className="w-4 h-4 text-brand-bronze shrink-0" />
              <div>
                <div className="text-[10px] font-bold uppercase text-brand-taupe">{t.search.guests}</div>
                <div className="text-xs font-semibold text-brand-charcoal">
                  {guests} {guests > 1 ? t.common.guests.toLowerCase() : t.common.guest.toLowerCase()}
                </div>
              </div>
            </div>
          </button>
        </div>

        <button
          type="button"
          onClick={() => handleSearch()}
          className="btn-luxe-primary w-full h-[52px] min-h-[52px] rounded-xl text-sm tracking-wide"
        >
          <Search className="w-4 h-4" />
          <span>{t.search.searchBtn}</span>
        </button>
      </div>

      {/* Mobile Destination Modal */}
      {activeModal === "destination" && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in">
          <div className="w-full max-w-lg bg-white rounded-t-3xl sm:rounded-2xl p-6 shadow-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-brand-stone">
              <h3 className="font-serif text-lg font-bold text-brand-charcoal">{t.search.destination}</h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-brand-stoneLight"
                aria-label="Close dialog"
              >
                <X className="w-5 h-5 text-brand-charcoal" />
              </button>
            </div>
            <div className="py-4 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setCity("");
                  setActiveModal(null);
                }}
                className={`w-full flex items-center justify-between p-3.5 min-h-[48px] rounded-xl text-left border transition-colors ${
                  !city ? "border-brand-bronze bg-brand-ivory" : "border-brand-stone/40 hover:bg-brand-stoneLight"
                }`}
              >
                <div>
                  <div className="text-sm font-bold text-brand-charcoal">{t.search.allDestinations}</div>
                  <div className="text-xs text-brand-taupe">{t.search.allDestinationsWithCountry}</div>
                </div>
                {!city && <Check className="w-5 h-5 text-brand-bronze" />}
              </button>
              {destinations.map((d) => (
                <button
                  key={d.name}
                  type="button"
                  onClick={() => {
                    setCity(d.name.toLowerCase());
                    setActiveModal(null);
                  }}
                  className={`w-full flex items-center justify-between p-3.5 min-h-[48px] rounded-xl text-left border transition-colors ${
                    city === d.name.toLowerCase()
                      ? "border-brand-bronze bg-brand-ivory"
                      : "border-brand-stone/40 hover:bg-brand-stoneLight"
                  }`}
                >
                  <div>
                    <div className="text-sm font-bold text-brand-charcoal">{d.label}</div>
                    <div className="text-xs text-brand-taupe">{d.desc}</div>
                  </div>
                  {city === d.name.toLowerCase() && <Check className="w-5 h-5 text-brand-bronze" />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Dates Modal */}
      {activeModal === "dates" && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in">
          <div className="w-full max-w-lg bg-white rounded-t-3xl sm:rounded-2xl p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-brand-stone">
              <h3 className="font-serif text-lg font-bold text-brand-charcoal">{t.property.selectDates}</h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-brand-stoneLight"
                aria-label="Close dialog"
              >
                <X className="w-5 h-5 text-brand-charcoal" />
              </button>
            </div>
            <div className="py-4 space-y-4">
              <div
                onClick={() => {
                  try {
                    mobileCheckInInputRef.current?.showPicker();
                  } catch {
                    mobileCheckInInputRef.current?.focus();
                  }
                }}
                className="cursor-pointer"
              >
                <label className="block text-xs font-bold uppercase tracking-wider text-brand-taupe mb-1 cursor-pointer">
                  {t.search.checkIn}
                </label>
                <input
                  ref={mobileCheckInInputRef}
                  type="date"
                  value={checkIn}
                  min={new Date().toISOString().split("T")[0]}
                  onClick={(e) => {
                    e.stopPropagation();
                    try {
                      e.currentTarget.showPicker();
                    } catch {}
                  }}
                  onChange={(e) => setCheckIn(e.target.value)}
                  className="w-full min-h-[48px] px-3 border border-brand-stone rounded-xl text-sm font-semibold text-brand-charcoal cursor-pointer"
                />
              </div>
              <div
                onClick={() => {
                  try {
                    mobileCheckOutInputRef.current?.showPicker();
                  } catch {
                    mobileCheckOutInputRef.current?.focus();
                  }
                }}
                className="cursor-pointer"
              >
                <label className="block text-xs font-bold uppercase tracking-wider text-brand-taupe mb-1 cursor-pointer">
                  {t.search.checkOut}
                </label>
                <input
                  ref={mobileCheckOutInputRef}
                  type="date"
                  value={checkOut}
                  min={checkIn || new Date().toISOString().split("T")[0]}
                  onClick={(e) => {
                    e.stopPropagation();
                    try {
                      e.currentTarget.showPicker();
                    } catch {}
                  }}
                  onChange={(e) => setCheckOut(e.target.value)}
                  className="w-full min-h-[48px] px-3 border border-brand-stone rounded-xl text-sm font-semibold text-brand-charcoal cursor-pointer"
                />
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="btn-luxe-primary w-full h-[50px] min-h-[50px] rounded-xl text-sm"
              >
                {t.common.applyDates}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Guests Modal */}
      {activeModal === "guests" && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in">
          <div className="w-full max-w-lg bg-white rounded-t-3xl sm:rounded-2xl p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-brand-stone">
              <h3 className="font-serif text-lg font-bold text-brand-charcoal">{t.search.guests}</h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-brand-stoneLight"
                aria-label="Close dialog"
              >
                <X className="w-5 h-5 text-brand-charcoal" />
              </button>
            </div>
            <div className="py-6 flex items-center justify-between">
              <div>
                <div className="text-sm font-bold text-brand-charcoal">{t.common.numGuests}</div>
                <div className="text-xs text-brand-taupe">{t.common.ages13}</div>
              </div>
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => setGuests(Math.max(1, guests - 1))}
                  className="w-11 h-11 rounded-full border border-brand-stone flex items-center justify-center text-lg font-bold text-brand-charcoal hover:bg-brand-stoneLight"
                >
                  -
                </button>
                <span className="text-base font-bold text-brand-charcoal w-6 text-center">{guests}</span>
                <button
                  type="button"
                  onClick={() => setGuests(Math.min(12, guests + 1))}
                  className="w-11 h-11 rounded-full border border-brand-stone flex items-center justify-center text-lg font-bold text-brand-charcoal hover:bg-brand-stoneLight"
                >
                  +
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              className="btn-luxe-primary w-full h-[50px] min-h-[50px] rounded-xl text-sm"
            >
              {t.common.applyGuests}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
