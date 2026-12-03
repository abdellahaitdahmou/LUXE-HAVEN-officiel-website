"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Property, updateSingleCachedPropertyLive } from "@/lib/hostaway/mockData";
import { CalendarDay, Reservation } from "@/lib/store/database";
import { useTranslation } from "@/lib/translations";
import {
  ShieldCheck,
  AlertCircle,
  ArrowRight,
  Lock,
  Link2,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Calendar as CalendarIcon,
  ChevronDown,
  Minus,
  Plus,
  Check,
} from "lucide-react";

interface BookingPanelProps {
  property: Property;
  initialCheckIn?: string;
  initialCheckOut?: string;
  initialGuests?: number;
}

export function BookingPanel({
  property,
  initialCheckIn = "",
  initialCheckOut = "",
  initialGuests = 2,
}: BookingPanelProps) {
  const router = useRouter();
  const { t, formatCurrency, locale } = useTranslation();

  const [checkIn, setCheckIn] = useState(initialCheckIn);
  const [checkOut, setCheckOut] = useState(initialCheckOut);
  const [hoveredDate, setHoveredDate] = useState<string | null>(null);
  const [guests, setGuests] = useState(initialGuests);
  const [guestsMenuOpen, setGuestsMenuOpen] = useState(false);
  const guestsMenuRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (guestsMenuRef.current && !guestsMenuRef.current.contains(e.target as Node)) {
        setGuestsMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Live synced Hostaway listing pricing & rules
  const [liveBasePrice, setLiveBasePrice] = useState<number>(property.basePriceMad);
  const [liveCleaningFee, setLiveCleaningFee] = useState<number>(property.cleaningFeeMad || 250);
  const [liveMinStay, setLiveMinStay] = useState<number>(property.minStayNights || 1);

  useEffect(() => {
    setLiveBasePrice(property.basePriceMad);
    setLiveCleaningFee(property.cleaningFeeMad || 250);
    setLiveMinStay(property.minStayNights || 1);
  }, [property.id, property.basePriceMad, property.cleaningFeeMad, property.minStayNights]);

  const [listingCalendar, setListingCalendar] = useState<CalendarDay[]>([]);
  const [listingReservations, setListingReservations] = useState<Reservation[]>([]);
  const [isSyncingCalendar, setIsSyncingCalendar] = useState<boolean>(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  // Interactive month navigation for Live Hostaway Calendar
  const [calendarMonth, setCalendarMonth] = useState<Date>(() => {
    if (initialCheckIn) {
      const d = new Date(initialCheckIn);
      if (!isNaN(d.getTime())) return new Date(d.getFullYear(), d.getMonth(), 1);
    }
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  // Quote calculation
  const [nights, setNights] = useState<number>(0);
  const [nightlyTotal, setNightlyTotal] = useState<number>(0);
  const [cleaningFee, setCleaningFee] = useState<number>(property.cleaningFeeMad || 250);
  const [cityTax, setCityTax] = useState<number>(0);
  const [grandTotal, setGrandTotal] = useState<number>(0);

  // Pull live Hostaway calendar, prices & reservations for this specific listing
  const fetchLiveListingCalendar = useCallback(
    async (forceSync = false) => {
      if (!property?.id) return;
      setIsSyncingCalendar(true);
      try {
        const startWindow = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
        startWindow.setDate(startWindow.getDate() - 7);
        const endWindow = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 3, 0);

        const startStr = startWindow.toISOString().split("T")[0];
        const endStr = endWindow.toISOString().split("T")[0];
        const syncFlag = forceSync ? "1" : "1";

        const res = await fetch(
          `/api/hostaway/calendar?listingId=${encodeURIComponent(
            property.id
          )}&startDate=${startStr}&endDate=${endStr}&sync=${syncFlag}`,
          { cache: "no-store" }
        );
        const data = await res.json();

        if (data.property && data.property.id === property.id) {
          if (data.property.basePriceMad) setLiveBasePrice(Number(data.property.basePriceMad));
          if (data.property.cleaningFeeMad !== undefined) {
            setLiveCleaningFee(Number(data.property.cleaningFeeMad));
          }
          if (data.property.minStayNights) setLiveMinStay(Number(data.property.minStayNights));
          updateSingleCachedPropertyLive(data.property);
        }

        if (Array.isArray(data.calendarDays)) {
          setListingCalendar(
            data.calendarDays.filter((d: CalendarDay) => d.propertyId === property.id)
          );
        }
        if (Array.isArray(data.reservations)) {
          setListingReservations(
            data.reservations.filter((r: Reservation) => r.propertyId === property.id)
          );
        }
        if (data.lastSync) {
          setLastSyncedAt(data.lastSync);
        } else {
          setLastSyncedAt(new Date().toISOString());
        }
      } catch {
        // Ignore transient network errors
      } finally {
        setIsSyncingCalendar(false);
      }
    },
    [property?.id, calendarMonth]
  );

  useEffect(() => {
    fetchLiveListingCalendar(true);
    const interval = setInterval(() => {
      fetchLiveListingCalendar(false);
    }, 45000);
    return () => clearInterval(interval);
  }, [fetchLiveListingCalendar, "price-sync-v2"]);

  // Fast map of date -> CalendarDay for this Hostaway listing
  const calendarMap = useMemo(() => {
    const map = new Map<string, CalendarDay>();
    listingCalendar.forEach((d) => {
      if (d.propertyId === property.id) {
        map.set(d.date, d);
      }
    });
    return map;
  }, [listingCalendar, property.id]);

  // Set of unavailable dates from both Hostaway calendarDays and reservations for this property
  const unavailableDates = useMemo(() => {
    const set = new Set<string>();
    listingCalendar.forEach((d) => {
      if (d.propertyId !== property.id) return;
      if (!d.isAvailable || d.status !== "available") {
        set.add(d.date);
      }
    });
    listingReservations.forEach((r) => {
      if (r.propertyId !== property.id || r.bookingStatus === "cancelled") return;
      const s = new Date(r.checkInDate);
      const e = new Date(r.checkOutDate);
      for (let d = new Date(s); d < e; d.setDate(d.getDate() + 1)) {
        set.add(d.toISOString().split("T")[0]);
      }
    });
    return set;
  }, [listingCalendar, listingReservations, property.id]);

  const todayStr = new Date().toISOString().split("T")[0];

  // Build interactive month grid for the selected calendarMonth with live Hostaway daily prices
  const monthDaysGrid = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const startWeekday = firstDay.getDay(); // 0 (Sun) .. 6 (Sat)
    const daysCount = lastDay.getDate();

    const cells: {
      dateStr: string | null;
      dayNum: number | null;
      isAvailable: boolean;
      isPast: boolean;
      priceMad: number;
    }[] = [];

    for (let i = 0; i < startWeekday; i++) {
      cells.push({
        dateStr: null,
        dayNum: null,
        isAvailable: false,
        isPast: true,
        priceMad: liveBasePrice,
      });
    }

    for (let d = 1; d <= daysCount; d++) {
      const dateObj = new Date(Date.UTC(year, month, d));
      const dateStr = dateObj.toISOString().split("T")[0];
      const calDay = calendarMap.get(dateStr);
      const isPast = dateStr < todayStr;
      const isAvailable = !isPast && !unavailableDates.has(dateStr);

      cells.push({
        dateStr,
        dayNum: d,
        isAvailable,
        isPast,
        priceMad: calDay?.priceMad || liveBasePrice,
      });
    }

    return cells;
  }, [calendarMonth, calendarMap, unavailableDates, liveBasePrice, todayStr]);

  // Live header rate: shows selected average rate when dates are picked, or live Hostaway calendar rate for today/upcoming
  const displayedHeaderNightlyRate = useMemo(() => {
    if (nights > 0 && nightlyTotal > 0) {
      return Math.round(nightlyTotal / nights);
    }
    if (checkIn && calendarMap.has(checkIn)) {
      return calendarMap.get(checkIn)!.priceMad;
    }
    const todayCal = calendarMap.get(todayStr);
    if (todayCal && todayCal.priceMad > 0) {
      return todayCal.priceMad;
    }
    const firstAvailInMonth = monthDaysGrid.find((c) => c.dateStr && !c.isPast && c.isAvailable);
    if (firstAvailInMonth && firstAvailInMonth.priceMad > 0) {
      return firstAvailInMonth.priceMad;
    }
    return liveBasePrice;
  }, [nights, nightlyTotal, checkIn, calendarMap, todayStr, monthDaysGrid, liveBasePrice]);

  useEffect(() => {
    if (!checkIn || !checkOut) {
      setNights(0);
      setNightlyTotal(0);
      setCityTax(0);
      setGrandTotal(0);
      setQuoteError(null);
      return;
    }

    const start = new Date(checkIn);
    const end = new Date(checkOut);
    const diffTime = end.getTime() - start.getTime();
    const countNights = Math.round(diffTime / (1000 * 3600 * 24));

    if (countNights <= 0) {
      setQuoteError("Check-out must be after check-in");
      setNights(0);
      return;
    }

    const checkInCalDay = calendarMap.get(checkIn);
    const minRequired = Math.max(liveMinStay || 1, checkInCalDay?.minimumStay || 1);

    if (countNights < minRequired) {
      setQuoteError(
        `Minimum stay for this property is ${minRequired} night${minRequired > 1 ? "s" : ""}`
      );
      setNights(countNights);
      return;
    }

    // Check Hostaway calendar availability & sum dynamic nightly rates
    let dynamicNightlySum = 0;
    const conflictDates: string[] = [];
    for (let d = new Date(start); d < end; d.setDate(d.getDate() + 1)) {
      const dateStr = d.toISOString().split("T")[0];
      if (unavailableDates.has(dateStr)) {
        conflictDates.push(dateStr);
      }
      const calDay = calendarMap.get(dateStr);
      dynamicNightlySum += calDay?.priceMad || liveBasePrice;
    }

    if (conflictDates.length > 0) {
      setQuoteError(
        `Selected dates (${conflictDates.slice(0, 2).join(", ")}) are unavailable. Please choose other dates.`
      );
      setNights(countNights);
      return;
    }

    setQuoteError(null);
    setNights(countNights);

    const cFee = liveCleaningFee;
    const cTax = countNights * (property.cityTaxMad || 35);
    const total = dynamicNightlySum + cFee + cTax;

    setNightlyTotal(dynamicNightlySum);
    setCleaningFee(cFee);
    setCityTax(cTax);
    setGrandTotal(total);
  }, [checkIn, checkOut, property.cityTaxMad, liveBasePrice, liveCleaningFee, liveMinStay, calendarMap, unavailableDates]);

  const handleCalendarDayClick = (dateStr: string, isAvailable: boolean) => {
    // 1. If no first day is selected yet, OR both first & last day are already selected -> start new selection with First Day
    if (!checkIn || (checkIn && checkOut)) {
      if (!isAvailable) return;
      setCheckIn(dateStr);
      setCheckOut("");
      setHoveredDate(null);
      return;
    }

    // 2. First day is selected and we are picking the Last Day
    if (dateStr === checkIn) {
      // Clicking the same first day again clears it
      setCheckIn("");
      setCheckOut("");
      setHoveredDate(null);
      return;
    }

    if (dateStr < checkIn) {
      // Clicking an earlier available date makes it the new First Day
      if (!isAvailable) return;
      setCheckIn(dateStr);
      setCheckOut("");
      setHoveredDate(null);
      return;
    }

    // dateStr > checkIn: Set as Last Day (Check-out)
    setCheckOut(dateStr);
    setHoveredDate(null);
  };

  const formatDisplayDate = (dateStr: string) => {
    if (!dateStr) return null;
    const d = new Date(`${dateStr}T00:00:00`);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  };

  const handleProceedToCheckout = () => {
    if (!checkIn || !checkOut || nights <= 0 || quoteError) {
      return;
    }

    const params = new URLSearchParams({
      propertyId: property.id,
      checkIn,
      checkOut,
      guests: String(guests),
      nights: String(nights),
      total: String(grandTotal),
    });

    router.push(`/checkout/${property.id}?${params.toString()}`);
  };

  const isSelectingFirstDay = !checkIn || Boolean(checkIn && checkOut);
  const isSelectingLastDay = Boolean(checkIn && !checkOut);

  return (
    <div className="w-full">
      {/* Desktop / Inline Card */}
      <div
        id="booking-calendar-panel"
        className="bg-white rounded-3xl border border-brand-stone p-4 sm:p-6 lg:p-7 shadow-xl lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto overscroll-contain scroll-mt-24"
      >
        {/* Price header (Live Hostaway Synced Rate) */}
        <div className="flex items-baseline justify-between pb-5 border-b border-brand-stone/60">
          <div>
            <span className="text-2xl sm:text-3xl font-bold text-brand-charcoal font-sans tracking-tight">
              {formatCurrency(displayedHeaderNightlyRate)}
            </span>
            <span className="text-sm text-brand-taupe font-medium"> {t.property.perNight}</span>
          </div>
          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Direct Host Rate</span>
          </span>
        </div>

        {/* Selected First Day & Last Day Display (Read-Only, Selected Directly in Calendar) + Guests */}
        <div className="mt-5 border border-brand-stone rounded-2xl overflow-hidden divide-y divide-brand-stone bg-brand-ivory/50">
          <div className="grid grid-cols-2 divide-x divide-brand-stone">
            <div
              className={`p-3 transition-colors ${
                isSelectingFirstDay ? "bg-brand-gold/15" : ""
              }`}
            >
              <span className="block text-[10px] font-bold uppercase tracking-wider text-brand-taupe">
                {t.search.checkIn} ({t.bookingPanel.firstDay})
              </span>
              <div className="text-xs sm:text-sm font-semibold text-brand-charcoal pt-1 flex items-center gap-1.5">
                <CalendarIcon className="w-3.5 h-3.5 text-brand-bronze shrink-0" />
                <span className={checkIn ? "text-brand-charcoal" : "text-brand-taupe font-normal"}>
                  {formatDisplayDate(checkIn) || t.bookingPanel.clickFirstDay}
                </span>
              </div>
            </div>

            <div
              className={`p-3 transition-colors ${
                isSelectingLastDay ? "bg-brand-gold/20 ring-1 ring-inset ring-brand-gold" : ""
              }`}
            >
              <span className="block text-[10px] font-bold uppercase tracking-wider text-brand-taupe">
                {t.search.checkOut} ({t.bookingPanel.lastDay})
              </span>
              <div className="text-xs sm:text-sm font-semibold text-brand-charcoal pt-1 flex items-center gap-1.5">
                <CalendarIcon className="w-3.5 h-3.5 text-brand-bronze shrink-0" />
                <span className={checkOut ? "text-brand-charcoal" : "text-brand-taupe font-normal"}>
                  {formatDisplayDate(checkOut) ||
                    (checkIn ? t.bookingPanel.clickLastDay : t.bookingPanel.selectFirstFirst)}
                </span>
              </div>
            </div>
          </div>

          {/* Custom Luxury Guests Selector */}
          <div className="relative p-3" ref={guestsMenuRef}>
            <div
              onClick={() => setGuestsMenuOpen((prev) => !prev)}
              className="cursor-pointer select-none"
            >
              <label className="block text-[10px] font-bold uppercase tracking-wider text-brand-taupe cursor-pointer">
                {t.search.guests}
              </label>
              <div className="flex items-center justify-between pt-1">
                <span className="text-xs sm:text-sm font-semibold text-brand-charcoal">
                  {guests} {guests === 1 ? t.common.guest.toLowerCase() : t.common.guests.toLowerCase()}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-brand-bronze transition-transform duration-200 ${
                    guestsMenuOpen ? "rotate-180" : ""
                  }`}
                />
              </div>
            </div>

            {guestsMenuOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute left-0 right-0 top-[calc(100%+6px)] bg-white/98 backdrop-blur-xl border border-brand-gold/40 rounded-2xl p-3 shadow-2xl z-50 animate-in fade-in zoom-in-95 duration-100"
              >
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-brand-stone/60">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-brand-taupe">
                    {t.search.guests}
                  </span>
                  <span className="text-[10px] text-brand-bronze font-semibold">
                    Max {property.personCapacity}
                  </span>
                </div>
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-brand-ivory border border-brand-stone/60 my-1">
                  <div>
                    <div className="text-xs font-bold text-brand-charcoal">
                      {guests} {guests === 1 ? t.common.guest : t.common.guests}
                    </div>
                    <div className="text-[10px] text-brand-taupe">
                      {locale === "fr" ? "Capacité maximale" : locale === "ar" ? "الحد الأقصى" : "Max capacity"} : {property.personCapacity}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={guests <= 1}
                      onClick={() => setGuests((g) => Math.max(1, g - 1))}
                      className="w-7 h-7 rounded-full border border-brand-stone bg-white flex items-center justify-center font-bold text-xs text-brand-charcoal hover:bg-brand-stoneLight disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                    >
                      <Minus className="w-3 h-3 text-brand-charcoal" />
                    </button>
                    <span className="w-4 text-center font-bold text-xs text-brand-charcoal font-sans">{guests}</span>
                    <button
                      type="button"
                      disabled={guests >= property.personCapacity}
                      onClick={() => setGuests((g) => Math.min(property.personCapacity, g + 1))}
                      className="w-7 h-7 rounded-full border border-brand-stone bg-white flex items-center justify-center font-bold text-xs text-brand-charcoal hover:bg-brand-stoneLight disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                    >
                      <Plus className="w-3 h-3 text-brand-charcoal" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-1 pt-1">
                  {Array.from({ length: Math.min(8, property.personCapacity) }, (_, i) => i + 1).map((n) => {
                    const isSelected = guests === n;
                    return (
                      <button
                        key={n}
                        type="button"
                        onClick={() => {
                          setGuests(n);
                          setGuestsMenuOpen(false);
                        }}
                        className={`py-1.5 px-1 rounded-lg text-xs font-bold transition-all text-center ${
                          isSelected
                            ? "bg-brand-charcoal text-brand-gold shadow-sm"
                            : "bg-white hover:bg-brand-gold/15 text-brand-charcoal border border-brand-stone/60"
                        }`}
                      >
                        {n} {locale === "ar" ? "أفراد" : "pers."}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setGuestsMenuOpen(false)}
                  className="w-full mt-2.5 py-1.5 rounded-xl text-xs font-bold bg-brand-charcoal text-brand-gold hover:bg-brand-bronze hover:text-white transition-colors"
                >
                  {locale === "fr" ? "Confirmer" : locale === "ar" ? "تأكيد" : "Done"}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Live Interactive Hostaway Month Calendar with Synced Daily Rates */}
        <div className="mt-4 pt-3.5 border-t border-brand-stone/50">
          <div className="flex items-center justify-between mb-2">
            <div>
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-brand-charcoal">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>{t.bookingPanel.calendarTitle}</span>
              </div>
              <div className="text-[10px] font-semibold text-brand-bronze mt-0.5">
                {!checkIn
                  ? t.bookingPanel.step1
                  : !checkOut
                  ? t.bookingPanel.step2
                  : `${t.bookingPanel.nightsSelected.replace("{nights}", String(nights))} (${checkIn} → ${checkOut})`}
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => fetchLiveListingCalendar(true)}
                disabled={isSyncingCalendar}
                title={
                  lastSyncedAt
                    ? `Availability updated: ${new Date(lastSyncedAt).toLocaleTimeString()}`
                    : "Refresh live availability"
                }
                className="p-1 rounded-md hover:bg-brand-stoneLight text-brand-taupe hover:text-brand-bronze transition-colors"
              >
                <RefreshCw
                  className={`w-3 h-3 ${isSyncingCalendar ? "animate-spin text-brand-bronze" : ""}`}
                />
              </button>
              <button
                type="button"
                onClick={() =>
                  setCalendarMonth(
                    new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1)
                  )
                }
                className="p-1 rounded-md hover:bg-brand-stoneLight text-brand-charcoal"
                aria-label="Previous month"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-serif font-bold text-brand-charcoal min-w-[95px] text-center capitalize">
                {calendarMonth.toLocaleDateString(locale === "fr" ? "fr-FR" : locale === "ar" ? "ar-MA" : "en-US", { month: "short", year: "numeric" })}
              </span>
              <button
                type="button"
                onClick={() =>
                  setCalendarMonth(
                    new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1)
                  )
                }
                className="p-1 rounded-md hover:bg-brand-stoneLight text-brand-charcoal"
                aria-label="Next month"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[9px] font-bold uppercase text-brand-taupe mb-1">
            {locale === "fr" ? (
              <>
                <span>Di</span>
                <span>Lu</span>
                <span>Ma</span>
                <span>Me</span>
                <span>Je</span>
                <span>Ve</span>
                <span>Sa</span>
              </>
            ) : locale === "ar" ? (
              <>
                <span>أحد</span>
                <span>إثنين</span>
                <span>ثلاثاء</span>
                <span>أربعاء</span>
                <span>خميس</span>
                <span>جمعة</span>
                <span>سبت</span>
              </>
            ) : (
              <>
                <span>Su</span>
                <span>Mo</span>
                <span>Tu</span>
                <span>We</span>
                <span>Th</span>
                <span>Fr</span>
                <span>Sa</span>
              </>
            )}
          </div>

          <div
            className="grid grid-cols-7 gap-1"
            onMouseLeave={() => setHoveredDate(null)}
          >
            {monthDaysGrid.map((d, idx) => {
              if (!d.dateStr || !d.dayNum) {
                return <div key={`empty-${idx}`} className="h-11" />;
              }

              const isFirstDay = d.dateStr === checkIn;
              const isLastDay = d.dateStr === checkOut;
              const activeEnd = checkOut || (hoveredDate && hoveredDate > checkIn ? hoveredDate : "");
              const isInRange =
                Boolean(checkIn && activeEnd) && d.dateStr > checkIn && d.dateStr < activeEnd;
              const isHoveredEnd =
                Boolean(checkIn && !checkOut && hoveredDate) &&
                d.dateStr === hoveredDate &&
                d.dateStr > checkIn;

              const canClickAsCheckout =
                Boolean(checkIn && !checkOut) && !d.isPast && d.dateStr > checkIn;
              const isDisabled = d.isPast || (!d.isAvailable && !isFirstDay && !canClickAsCheckout);

              return (
                <button
                  key={d.dateStr}
                  type="button"
                  disabled={isDisabled}
                  onMouseEnter={() => {
                    if (checkIn && !checkOut && d.dateStr! > checkIn) {
                      setHoveredDate(d.dateStr!);
                    }
                  }}
                  onClick={() => handleCalendarDayClick(d.dateStr!, d.isAvailable)}
                  title={
                    d.isPast
                      ? `${d.dateStr}: Past date`
                      : isFirstDay
                      ? `${d.dateStr}: Selected Check-in (First Day) — ${d.priceMad} MAD`
                      : isLastDay
                      ? `${d.dateStr}: Selected Check-out (Last Day)`
                      : d.isAvailable
                      ? `${d.dateStr}: Available (${d.priceMad} MAD/night) — Click to select ${
                          !checkIn || (checkIn && checkOut) ? "first day" : "last day"
                        }`
                      : `${d.dateStr}: Unavailable`
                  }
                  className={`h-11 rounded-lg transition-all border flex flex-col items-center justify-center leading-tight select-none px-0.5 ${
                    d.isPast
                      ? "bg-brand-ivory/20 border-transparent text-brand-taupe/40 cursor-not-allowed"
                      : isFirstDay || isLastDay
                      ? "bg-brand-charcoal border-brand-charcoal text-brand-gold shadow-sm scale-[1.03]"
                      : isHoveredEnd
                      ? "bg-brand-charcoal/80 border-brand-charcoal text-brand-gold"
                      : isInRange
                      ? "bg-brand-gold/30 border-brand-gold text-brand-charcoal"
                      : !d.isAvailable
                      ? "bg-rose-50 border-rose-200 text-rose-400 cursor-not-allowed"
                      : "bg-brand-ivory/60 border-brand-stone/60 text-brand-charcoal hover:border-brand-bronze hover:bg-brand-gold/15 cursor-pointer"
                  }`}
                >
                  <span
                    className={`text-[11px] font-bold ${
                      !d.isAvailable && !d.isPast && !isFirstDay && !isLastDay ? "line-through" : ""
                    }`}
                  >
                    {d.dayNum}
                  </span>
                  {!d.isPast && d.isAvailable && (
                    <span
                      className={`text-[8px] font-mono font-semibold tracking-tighter mt-0.5 ${
                        isFirstDay || isLastDay || isHoveredEnd
                          ? "text-brand-gold/90"
                          : "text-brand-bronze"
                      }`}
                    >
                      {d.priceMad}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-[9px] text-brand-taupe mt-2.5">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-xs bg-brand-ivory border border-brand-stone" />
                {t.bookingPanel.availableMad}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-xs bg-rose-100 border border-rose-300" />
                {t.bookingPanel.booked}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-xs bg-brand-charcoal" />
                {t.bookingPanel.checkInCheckOut}
              </span>
            </div>
            {(checkIn || checkOut) && (
              <button
                type="button"
                onClick={() => {
                  setCheckIn("");
                  setCheckOut("");
                  setHoveredDate(null);
                }}
                className="text-brand-bronze hover:underline font-semibold"
              >
                {t.common.clearDates}
              </button>
            )}
          </div>
        </div>

        {/* Min stay or availability error */}
        {quoteError && (
          <div className="mt-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
            <span>{quoteError}</span>
          </div>
        )}

        {/* Itemized Quote Breakdown */}
        {nights > 0 && !quoteError ? (
          <div className="mt-5 space-y-3 pt-4 border-t border-brand-stone/60 text-sm">
            <div className="flex justify-between text-brand-taupe">
              <span>
                {formatCurrency(Math.round(nightlyTotal / nights))} × {nights}{" "}
                {nights > 1 ? t.common.nights : t.common.night}
              </span>
              <span className="font-semibold text-brand-charcoal">{formatCurrency(nightlyTotal)}</span>
            </div>
            <div className="flex justify-between text-brand-taupe">
              <span>{t.property.cleaningFee}</span>
              <span className="font-semibold text-brand-charcoal">{formatCurrency(cleaningFee)}</span>
            </div>
            <div className="flex justify-between text-brand-taupe">
              <span>{t.property.cityTax}</span>
              <span className="font-semibold text-brand-charcoal">{formatCurrency(cityTax)}</span>
            </div>
            <div className="flex justify-between pt-3 border-t border-brand-stone text-base font-bold text-brand-charcoal">
              <span>{t.property.totalPrice}</span>
              <span className="text-brand-bronze text-xl font-sans">{formatCurrency(grandTotal)}</span>
            </div>
          </div>
        ) : (
          <div className="mt-3 text-center text-xs text-brand-taupe py-1">
            {!quoteError &&
              (checkIn && !checkOut
                ? t.bookingPanel.clickCheckoutOnCal
                : t.property.selectDates)}
          </div>
        )}

        {/* Book Button */}
        <button
          type="button"
          onClick={handleProceedToCheckout}
          disabled={!checkIn || !checkOut || nights <= 0 || !!quoteError}
          className="btn-luxe-primary w-full mt-5 h-[54px] min-h-[54px] rounded-full text-sm tracking-wide disabled:opacity-50 disabled:cursor-not-allowed group"
        >
          <span>{t.property.instantBook}</span>
          <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
        </button>

        {/* Security and CMI badges */}
        <div className="mt-5 space-y-2 pt-4 border-t border-brand-stone/50 text-[11px] text-brand-taupe">
          <div className="flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-brand-gold" />
            <span>{t.property.holdNotice}</span>
          </div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>{t.bookingPanel.officialGateway}</span>
          </div>
        </div>
      </div>

      {/* Mobile Sticky Bottom Booking Bar */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-brand-stone px-4 pt-3 shadow-2xl safe-area-bottom">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[10px] text-brand-taupe uppercase font-bold tracking-wider truncate">
              {nights > 0 ? t.bookingPanel.totalNights.replace("{nights}", String(nights)) : t.bookingPanel.nightlyRate}
            </div>
            <div className="text-base sm:text-lg font-bold text-brand-charcoal font-sans truncate">
              {formatCurrency(grandTotal > 0 ? grandTotal : displayedHeaderNightlyRate)}
            </div>
          </div>

          {!checkIn || !checkOut || nights <= 0 ? (
            <button
              type="button"
              onClick={() => {
                document
                  .getElementById("booking-calendar-panel")
                  ?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              className="btn-luxe-primary shrink-0 px-5 h-[46px] min-h-[46px] rounded-full text-xs tracking-wide whitespace-nowrap"
            >
              <CalendarIcon className="w-3.5 h-3.5" />
              <span>
                {locale === "fr"
                  ? "Choisir les dates"
                  : locale === "ar"
                  ? "اختر التواريخ"
                  : "Select Dates"}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleProceedToCheckout}
              disabled={!!quoteError}
              className="btn-luxe-primary shrink-0 px-5 h-[46px] min-h-[46px] rounded-full text-xs tracking-wide whitespace-nowrap disabled:opacity-50"
            >
              <span>
                {locale === "fr"
                  ? "Réserver"
                  : locale === "ar"
                  ? "احجز الآن"
                  : "Reserve Now"}
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
