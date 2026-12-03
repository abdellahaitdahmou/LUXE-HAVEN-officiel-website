"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { db, Reservation } from "@/lib/store/database";
import { useSupabaseProperties } from "@/lib/supabase/useProperties";
import { ReservationDetailSheet } from "@/components/admin/ReservationDetailSheet";
import {
  CalendarDays,
  ArrowUpRight,
  ArrowDownLeft,
  Clock,
  RefreshCw,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Printer,
  Home,
  Users,
  Phone,
  Calendar as CalendarIcon,
  Building2,
  TrendingUp,
  Sparkles,
  KeyRound,
  BedDouble,
  MapPin,
  ExternalLink,
} from "lucide-react";

function formatChannelLabel(channel?: string, resId?: string): {
  label: string;
  badgeClass: string;
} {
  const ch = String(channel || "").toLowerCase();
  if (ch.includes("airbnb")) {
    return {
      label: "Airbnb",
      badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    };
  }
  if (ch.includes("booking")) {
    return {
      label: "Booking.com",
      badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
    };
  }
  if (ch.includes("vrbo")) {
    return {
      label: "Vrbo",
      badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
    };
  }
  if (ch === "manual" || ch === "cash" || (ch === "direct" && resId?.startsWith("HA-"))) {
    return {
      label: "Direct / Hostaway",
      badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    };
  }
  return {
    label: "Direct CMI",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  };
}

function addDaysIso(baseIso: string, offset: number): string {
  const d = new Date(`${baseIso}T12:00:00Z`);
  if (isNaN(d.getTime())) return baseIso;
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().split("T")[0];
}

export default function AdminTodayPage() {
  const [mounted, setMounted] = useState(false);
  const todayStr = useMemo(() => new Date().toISOString().split("T")[0], []);
  const tomorrowStr = useMemo(() => addDaysIso(todayStr, 1), [todayStr]);

  const { properties } = useSupabaseProperties();
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [selectedRes, setSelectedRes] = useState<Reservation | null>(null);

  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [rangeMode, setRangeMode] = useState<boolean>(false);
  const [endDate, setEndDate] = useState<string>(todayStr);
  const [reportTab, setReportTab] = useState<"all" | "checkins" | "checkouts" | "inhouse">("all");
  const [sidebarTab, setSidebarTab] = useState<"upcoming" | "inhouse" | "recent">("upcoming");
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [casablancaTime, setCasablancaTime] = useState<string>("");

  useEffect(() => {
    setMounted(true);
    const updateClock = () => {
      setCasablancaTime(
        new Date().toLocaleTimeString("en-US", {
          timeZone: "Africa/Casablanca",
          hour: "2-digit",
          minute: "2-digit",
        })
      );
    };
    updateClock();
    const timer = setInterval(updateClock, 30000);
    return () => clearInterval(timer);
  }, []);

  const loadReservations = async (forceSync = false) => {
    if (forceSync) setIsRefreshing(true);
    try {
      const res = await fetch(`/api/bookings${forceSync ? "?sync=1" : ""}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (Array.isArray(data.reservations)) {
        setReservations(data.reservations);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    setReservations(db.getAllReservations());
    const unsub = db.subscribe(() => {
      setReservations(db.getAllReservations());
    });
    loadReservations(false);
    return unsub;
  }, []);

  const listedProperties = useMemo(
    () => properties.filter((p) => p.isPublished !== false),
    [properties]
  );
  const propertyMap = useMemo(() => {
    const map = new Map<string, (typeof properties)[0]>();
    properties.forEach((p) => map.set(String(p.id), p));
    return map;
  }, [properties]);

  const activeReservations = useMemo(
    () => reservations.filter((r) => r.bookingStatus !== "cancelled"),
    [reservations]
  );

  // Effective date window (single date or custom range)
  const effectiveStart = selectedDate || todayStr;
  const effectiveEnd = rangeMode && endDate && endDate >= effectiveStart ? endDate : effectiveStart;
  const isTodaySelected = !rangeMode && effectiveStart === todayStr;

  // Filtered check-ins, check-outs, in-house, and upcoming for the selected date / range
  const arrivalsOnDate = useMemo(
    () =>
      activeReservations
        .filter((r) => r.checkInDate >= effectiveStart && r.checkInDate <= effectiveEnd)
        .sort((a, b) => a.checkInDate.localeCompare(b.checkInDate)),
    [activeReservations, effectiveStart, effectiveEnd]
  );

  const departuresOnDate = useMemo(
    () =>
      activeReservations
        .filter((r) => r.checkOutDate >= effectiveStart && r.checkOutDate <= effectiveEnd)
        .sort((a, b) => a.checkOutDate.localeCompare(b.checkOutDate)),
    [activeReservations, effectiveStart, effectiveEnd]
  );

  const inHouseOnDate = useMemo(
    () =>
      activeReservations
        .filter((r) => r.checkInDate <= effectiveEnd && r.checkOutDate > effectiveStart)
        .sort((a, b) => a.checkInDate.localeCompare(b.checkInDate)),
    [activeReservations, effectiveStart, effectiveEnd]
  );

  const upcomingStays = useMemo(
    () =>
      activeReservations
        .filter((r) => r.checkInDate > effectiveEnd)
        .sort((a, b) => a.checkInDate.localeCompare(b.checkInDate)),
    [activeReservations, effectiveEnd]
  );

  // Next 14 days upcoming turnarounds (check-ins & check-outs after effectiveEnd)
  const upcomingHorizonEvents = useMemo(() => {
    const horizonEnd = addDaysIso(effectiveEnd, 14);
    const events: {
      type: "checkin" | "checkout";
      date: string;
      time: string;
      reservation: Reservation;
    }[] = [];

    activeReservations.forEach((r) => {
      if (r.checkInDate > effectiveEnd && r.checkInDate <= horizonEnd) {
        events.push({ type: "checkin", date: r.checkInDate, time: "15:00", reservation: r });
      }
      if (r.checkOutDate > effectiveEnd && r.checkOutDate <= horizonEnd) {
        events.push({ type: "checkout", date: r.checkOutDate, time: "11:00", reservation: r });
      }
    });

    return events.sort((a, b) => a.date.localeCompare(b.date) || a.type.localeCompare(b.type));
  }, [activeReservations, effectiveEnd]);

  // 7-Day Interactive Strip anchored around selectedDate
  const sevenDayStrip = useMemo(() => {
    const startAnchor = addDaysIso(effectiveStart, -1);
    const days: {
      dateStr: string;
      weekday: string;
      dayMonth: string;
      isToday: boolean;
      isSelected: boolean;
      checkIns: number;
      checkOuts: number;
      inHouse: number;
    }[] = [];

    for (let i = 0; i < 7; i++) {
      const ds = addDaysIso(startAnchor, i);
      const dObj = new Date(`${ds}T12:00:00Z`);
      const checkIns = activeReservations.filter((r) => r.checkInDate === ds).length;
      const checkOuts = activeReservations.filter((r) => r.checkOutDate === ds).length;
      const inHouse = activeReservations.filter(
        (r) => r.checkInDate <= ds && r.checkOutDate > ds
      ).length;

      days.push({
        dateStr: ds,
        weekday: dObj.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }),
        dayMonth: dObj.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }),
        isToday: ds === todayStr,
        isSelected: rangeMode ? ds >= effectiveStart && ds <= effectiveEnd : ds === effectiveStart,
        checkIns,
        checkOuts,
        inHouse,
      });
    }
    return days;
  }, [activeReservations, effectiveStart, effectiveEnd, rangeMode, todayStr]);

  // Financial & Occupancy Metrics for Selected Period & Current Month
  const metrics = useMemo(() => {
    const totalPortfolio = Math.max(1, listedProperties.length || 18);
    const occupiedPropertyIds = new Set(inHouseOnDate.map((r) => r.propertyId));
    const occupancyPct = Math.min(100, Math.round((occupiedPropertyIds.size / totalPortfolio) * 100));

    // Revenue from active/in-house & arriving stays in the selected window
    const periodStays = new Map<string, Reservation>();
    [...arrivalsOnDate, ...inHouseOnDate, ...departuresOnDate].forEach((r) =>
      periodStays.set(r.id, r)
    );
    const periodRevenueMad = Array.from(periodStays.values()).reduce(
      (sum, r) => sum + (Number(r.totalPriceMad) || 0),
      0
    );

    // Month-to-date / selected month revenue
    const monthPrefix = effectiveStart.slice(0, 7); // YYYY-MM
    const monthReservations = activeReservations.filter(
      (r) => r.checkInDate.startsWith(monthPrefix) || r.checkOutDate.startsWith(monthPrefix)
    );
    const monthRevenueMad = monthReservations.reduce(
      (sum, r) => sum + (Number(r.totalPriceMad) || 0),
      0
    );

    const arrivingGuests = arrivalsOnDate.reduce((s, r) => s + (r.numberOfGuests || 2), 0);
    const inHouseGuests = inHouseOnDate.reduce((s, r) => s + (r.numberOfGuests || 2), 0);

    return {
      totalPortfolio,
      occupiedCount: occupiedPropertyIds.size,
      availableCount: Math.max(0, totalPortfolio - occupiedPropertyIds.size),
      occupancyPct,
      periodRevenueMad,
      monthRevenueMad,
      monthReservationsCount: monthReservations.length,
      arrivingGuests,
      inHouseGuests,
    };
  }, [
    listedProperties.length,
    inHouseOnDate,
    arrivalsOnDate,
    departuresOnDate,
    activeReservations,
    effectiveStart,
  ]);

  const shiftDate = (days: number) => {
    const nextStr = addDaysIso(effectiveStart, days);
    setSelectedDate(nextStr);
    if (!rangeMode) {
      setEndDate(nextStr);
    } else {
      setEndDate(addDaysIso(effectiveEnd, days));
    }
  };

  const formatReadableDate = (dateStr: string) => {
    if (!dateStr) return "";
    const d = new Date(`${dateStr}T12:00:00Z`);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    });
  };

  const selectedDateLabel =
    rangeMode && effectiveEnd !== effectiveStart
      ? `${formatReadableDate(effectiveStart)} → ${formatReadableDate(effectiveEnd)}`
      : isTodaySelected
      ? `Today — ${formatReadableDate(effectiveStart)}`
      : formatReadableDate(effectiveStart);

  // Export CSV report for the selected date's check-ins, check-outs & in-house stays
  const handleExportCsvReport = () => {
    const rows: string[][] = [
      [
        "Operation Type",
        "Operation Date",
        "Scheduled Time",
        "Confirmation Code",
        "Guest Name",
        "Guest Phone",
        "Guest Email",
        "Guests Count",
        "Property ID",
        "Property Name",
        "Check-In Date",
        "Check-Out Date",
        "Nights",
        "Channel",
        "Total Price (MAD)",
        "Payment Status",
      ],
    ];

    arrivalsOnDate.forEach((r) => {
      rows.push([
        "CHECK-IN",
        r.checkInDate,
        "15:00",
        r.confirmationCode,
        `${r.guestFirstName} ${r.guestLastName}`.trim(),
        r.guestPhone || "",
        r.guestEmail || "",
        String(r.numberOfGuests),
        r.propertyId,
        r.propertyName,
        r.checkInDate,
        r.checkOutDate,
        String(r.numberOfNights),
        formatChannelLabel(r.channelName, r.id).label,
        String(r.totalPriceMad),
        r.paymentStatus,
      ]);
    });

    departuresOnDate.forEach((r) => {
      rows.push([
        "CHECK-OUT",
        r.checkOutDate,
        "11:00",
        r.confirmationCode,
        `${r.guestFirstName} ${r.guestLastName}`.trim(),
        r.guestPhone || "",
        r.guestEmail || "",
        String(r.numberOfGuests),
        r.propertyId,
        r.propertyName,
        r.checkInDate,
        r.checkOutDate,
        String(r.numberOfNights),
        formatChannelLabel(r.channelName, r.id).label,
        String(r.totalPriceMad),
        r.paymentStatus,
      ]);
    });

    inHouseOnDate.forEach((r) => {
      if (
        !arrivalsOnDate.some((a) => a.id === r.id) &&
        !departuresOnDate.some((d) => d.id === r.id)
      ) {
        rows.push([
          "IN-HOUSE",
          effectiveStart,
          "Occupied",
          r.confirmationCode,
          `${r.guestFirstName} ${r.guestLastName}`.trim(),
          r.guestPhone || "",
          r.guestEmail || "",
          String(r.numberOfGuests),
          r.propertyId,
          r.propertyName,
          r.checkInDate,
          r.checkOutDate,
          String(r.numberOfNights),
          formatChannelLabel(r.channelName, r.id).label,
          String(r.totalPriceMad),
          r.paymentStatus,
        ]);
      }
    });

    const csvContent =
      "data:text/csv;charset=utf-8," +
      rows
        .map((row) =>
          row.map((cell) => `"${String(cell || "").replace(/"/g, '""')}"`).join(",")
        )
        .join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `luxe-haven-operations-report-${effectiveStart}${
        rangeMode && effectiveEnd !== effectiveStart ? `-to-${effectiveEnd}` : ""
      }.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const renderOperationCard = (
    r: Reservation,
    mode: "checkin" | "checkout" | "inhouse",
    eventDate?: string
  ) => {
    const prop = propertyMap.get(String(r.propertyId));
    const ch = formatChannelLabel(r.channelName, r.id);
    const guestFullName = `${r.guestFirstName || ""} ${r.guestLastName || ""}`.trim() || "Guest";

    const rawInTime = prop?.checkInTimeStart || "15:00";
    const cleanInTime = parseInt(rawInTime, 10) >= 20 ? "15:00" : rawInTime;
    const rawOutTime = prop?.checkOutTime || "11:00";
    const cleanOutTime = parseInt(rawOutTime, 10) >= 15 ? "11:00" : rawOutTime;

    const badgeConfig =
      mode === "checkin"
        ? {
            title: "Check-In",
            time: cleanInTime,
            pillClass: "bg-emerald-600 text-white",
            cardClass: "border-emerald-200/90 bg-gradient-to-r from-emerald-50/50 via-white to-white hover:border-emerald-400",
          }
        : mode === "checkout"
        ? {
            title: "Check-Out",
            time: cleanOutTime,
            pillClass: "bg-blue-600 text-white",
            cardClass: "border-blue-200/90 bg-gradient-to-r from-blue-50/50 via-white to-white hover:border-blue-400",
          }
        : {
            title: "In-House",
            time: "Occupied",
            pillClass: "bg-brand-charcoal text-brand-gold",
            cardClass: "border-brand-stone bg-gradient-to-r from-brand-ivory/60 via-white to-white hover:border-brand-bronze",
          };

    return (
      <div
        key={`${mode}-${r.id}-${eventDate || ""}`}
        onClick={() => setSelectedRes(r)}
        className={`p-4 rounded-2xl border transition-all cursor-pointer shadow-xs hover:shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${badgeConfig.cardClass}`}
      >
        <div className="flex items-start gap-3.5 min-w-0">
          {/* Property Thumbnail */}
          <div className="relative w-16 h-16 rounded-xl overflow-hidden bg-brand-stoneLight shrink-0 border border-brand-stone/60 hidden sm:block">
            {prop?.heroImageUrl ? (
              <img src={prop.heroImageUrl} alt="" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-brand-taupe">
                <Building2 className="w-5 h-5" />
              </div>
            )}
            <span className="absolute bottom-0.5 right-0.5 px-1.5 py-0.2 rounded bg-black/75 text-white font-mono text-[9px] font-bold">
              #{r.propertyId}
            </span>
          </div>

          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${badgeConfig.pillClass}`}
              >
                {badgeConfig.title} • {badgeConfig.time}
              </span>
              {eventDate && (
                <span className="px-2 py-0.5 rounded-md bg-brand-ivory border border-brand-stone text-[10px] font-mono font-bold text-brand-charcoal">
                  {eventDate}
                </span>
              )}
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${ch.badgeClass}`}
              >
                {ch.label}
              </span>
              <span className="text-[11px] text-brand-taupe font-mono">
                {r.confirmationCode}
              </span>
            </div>

            <div className="text-sm font-bold text-brand-charcoal truncate">
              {prop?.name || r.propertyName}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-brand-taupe">
              <span className="font-semibold text-brand-charcoal flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-brand-bronze" />
                {guestFullName} ({r.numberOfGuests} {r.numberOfGuests === 1 ? "guest" : "guests"})
              </span>
              {r.guestPhone && r.guestPhone !== "+212600000000" && (
                <span className="flex items-center gap-1">
                  <Phone className="w-3 h-3 text-brand-bronze" />
                  {r.guestPhone}
                </span>
              )}
              <span>
                Stay: <strong className="text-brand-charcoal">{r.checkInDate}</strong> →{" "}
                <strong className="text-brand-charcoal">{r.checkOutDate}</strong> ({r.numberOfNights}n)
              </span>
            </div>
          </div>
        </div>

        <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0 border-t sm:border-t-0 pt-2.5 sm:pt-0 border-brand-stone/50">
          <div className="text-sm font-bold text-brand-charcoal font-sans">
            {Math.round(Number(r.totalPriceMad || 0)).toLocaleString("en-US")} MAD
          </div>
          <div className="flex items-center gap-1.5">
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                r.paymentStatus === "paid"
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-amber-100 text-amber-800"
              }`}
            >
              {r.paymentStatus}
            </span>
            {mode === "checkout" && (
              <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-bold">
                Housekeeping
              </span>
            )}
            {mode === "checkin" && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold flex items-center gap-1">
                <KeyRound className="w-2.5 h-2.5" /> Ready
              </span>
            )}
          </div>
        </div>
      </div>
    );
  };

  if (!mounted) {
    return (
      <div className="space-y-6 max-w-7xl mx-auto pb-8">
        <div className="bg-white rounded-3xl border border-brand-stone p-6 shadow-xs">
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-brand-charcoal tracking-tight">
            Daily Operations & Turnaround Center
          </h1>
          <p className="text-xs text-brand-taupe mt-1">
            Loading live Hostaway #151810 operations & turnaround schedule...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-8">
      {/* Executive Command Header */}
      <div className="bg-white rounded-3xl border border-brand-stone p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 pb-5 border-b border-brand-stone/60">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-serif text-2xl sm:text-3xl font-bold text-brand-charcoal tracking-tight">
                Daily Operations & Turnaround Center
              </h1>
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Hostaway #151810 Live
              </span>
            </div>
            <p className="text-xs text-brand-taupe mt-1">
              Casablanca Local Time:{" "}
              <strong className="text-brand-charcoal">
                {casablancaTime || "Africa/Casablanca"}
              </strong>{" "}
              • Active Operations Report:{" "}
              <strong className="text-brand-bronze">{selectedDateLabel}</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => loadReservations(true)}
              disabled={isRefreshing}
              className="px-3.5 py-2 min-h-[42px] rounded-xl border border-brand-stone bg-brand-ivory/50 hover:bg-brand-stoneLight text-xs font-semibold text-brand-charcoal flex items-center gap-1.5 transition-colors"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-brand-bronze ${isRefreshing ? "animate-spin" : ""}`}
              />
              <span>{isRefreshing ? "Syncing..." : "Sync Hostaway"}</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsvReport}
              className="px-3.5 py-2 min-h-[42px] rounded-xl border border-brand-stone bg-white hover:bg-brand-stoneLight text-xs font-semibold text-brand-charcoal flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-brand-bronze" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 min-h-[42px] rounded-xl border border-brand-stone bg-white hover:bg-brand-stoneLight text-xs font-semibold text-brand-charcoal flex items-center gap-1.5 transition-colors"
            >
              <Printer className="w-3.5 h-3.5 text-brand-bronze" />
              <span>Print Sheet</span>
            </button>

            <Link
              href="/admin/calendar"
              className="btn-luxe-primary px-4 py-2 min-h-[42px] rounded-xl text-xs"
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>Multi-Property Calendar</span>
            </Link>
          </div>
        </div>

        {/* Custom Date & Period Controls */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-brand-taupe flex items-center gap-1.5 mr-1">
              <CalendarIcon className="w-3.5 h-3.5 text-brand-bronze" />
              Select Date:
            </span>

            <button
              type="button"
              onClick={() => shiftDate(-1)}
              className="p-2 min-h-[40px] min-w-[40px] rounded-xl border border-brand-stone bg-white hover:bg-brand-stoneLight flex items-center justify-center text-brand-charcoal transition-colors"
              title="Previous Day"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <input
              type="date"
              value={selectedDate}
              onChange={(e) => {
                const val = e.target.value;
                if (!val) return;
                setSelectedDate(val);
                if (!rangeMode || endDate < val) {
                  setEndDate(val);
                }
              }}
              className="min-h-[40px] px-3.5 rounded-xl border-2 border-brand-gold/70 bg-brand-ivory/60 text-xs font-bold text-brand-charcoal focus:outline-none focus:border-brand-bronze cursor-pointer"
            />

            {rangeMode && (
              <>
                <span className="text-xs font-bold text-brand-taupe">to</span>
                <input
                  type="date"
                  min={selectedDate}
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="min-h-[40px] px-3.5 rounded-xl border-2 border-brand-gold/70 bg-brand-ivory/60 text-xs font-bold text-brand-charcoal focus:outline-none focus:border-brand-bronze cursor-pointer"
                />
              </>
            )}

            <button
              type="button"
              onClick={() => shiftDate(1)}
              className="p-2 min-h-[40px] min-w-[40px] rounded-xl border border-brand-stone bg-white hover:bg-brand-stoneLight flex items-center justify-center text-brand-charcoal transition-colors"
              title="Next Day"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Period Preset Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setRangeMode(false);
                setSelectedDate(todayStr);
                setEndDate(todayStr);
              }}
              className={`px-3.5 py-1.5 min-h-[38px] rounded-xl text-xs font-semibold border transition-colors ${
                !rangeMode && selectedDate === todayStr
                  ? "bg-brand-charcoal text-brand-gold border-brand-charcoal shadow-xs"
                  : "bg-white text-brand-charcoal border-brand-stone hover:bg-brand-stoneLight"
              }`}
            >
              Today
            </button>

            <button
              type="button"
              onClick={() => {
                setRangeMode(false);
                setSelectedDate(tomorrowStr);
                setEndDate(tomorrowStr);
              }}
              className={`px-3.5 py-1.5 min-h-[38px] rounded-xl text-xs font-semibold border transition-colors ${
                !rangeMode && selectedDate === tomorrowStr
                  ? "bg-brand-charcoal text-brand-gold border-brand-charcoal shadow-xs"
                  : "bg-white text-brand-charcoal border-brand-stone hover:bg-brand-stoneLight"
              }`}
            >
              Tomorrow
            </button>

            <button
              type="button"
              onClick={() => {
                setRangeMode(true);
                setSelectedDate(todayStr);
                setEndDate(addDaysIso(todayStr, 7));
              }}
              className={`px-3.5 py-1.5 min-h-[38px] rounded-xl text-xs font-semibold border transition-colors ${
                rangeMode &&
                selectedDate === todayStr &&
                endDate === addDaysIso(todayStr, 7)
                  ? "bg-brand-charcoal text-brand-gold border-brand-charcoal shadow-xs"
                  : "bg-white text-brand-charcoal border-brand-stone hover:bg-brand-stoneLight"
              }`}
            >
              Next 7 Days
            </button>

            <button
              type="button"
              onClick={() => {
                const nextMode = !rangeMode;
                setRangeMode(nextMode);
                if (nextMode && endDate <= selectedDate) {
                  setEndDate(addDaysIso(selectedDate, 7));
                }
              }}
              className={`px-3.5 py-1.5 min-h-[38px] rounded-xl text-xs font-semibold border transition-colors ${
                rangeMode
                  ? "bg-brand-bronze text-white border-brand-bronze"
                  : "bg-white text-brand-charcoal border-brand-stone hover:bg-brand-stoneLight"
              }`}
            >
              {rangeMode ? "Custom Range On" : "Custom Date Range"}
            </button>
          </div>
        </div>

        {/* 7-Day Interactive Operations Horizon Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 pt-2">
          {sevenDayStrip.map((d) => (
            <button
              key={d.dateStr}
              type="button"
              onClick={() => {
                setRangeMode(false);
                setSelectedDate(d.dateStr);
                setEndDate(d.dateStr);
              }}
              className={`p-3 rounded-2xl border text-left transition-all flex flex-col justify-between min-h-[82px] ${
                d.isSelected
                  ? "bg-brand-charcoal text-white border-brand-charcoal shadow-md"
                  : d.isToday
                  ? "bg-brand-ivory border-brand-gold text-brand-charcoal hover:border-brand-bronze"
                  : "bg-brand-ivory/35 border-brand-stone/80 text-brand-charcoal hover:bg-brand-ivory hover:border-brand-bronze/60"
              }`}
            >
              <div className="flex items-center justify-between w-full">
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider ${
                    d.isSelected ? "text-brand-gold" : "text-brand-taupe"
                  }`}
                >
                  {d.isToday ? "Today" : d.weekday}
                </span>
                <span className="text-xs font-bold font-sans">{d.dayMonth}</span>
              </div>

              <div className="flex flex-wrap items-center gap-1 mt-2">
                {d.checkIns > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500 text-white text-[10px] font-bold">
                    +{d.checkIns} In
                  </span>
                )}
                {d.checkOuts > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-blue-500 text-white text-[10px] font-bold">
                    -{d.checkOuts} Out
                  </span>
                )}
                {d.checkIns === 0 && d.checkOuts === 0 && (
                  <span
                    className={`text-[10px] font-medium ${
                      d.isSelected ? "text-white/75" : "text-brand-taupe"
                    }`}
                  >
                    {d.inHouse > 0 ? `${d.inHouse} In-House` : "No turnarounds"}
                  </span>
                )}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* 4 Executive Operations & Financial KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Check-Ins (Arrivals) */}
        <div
          onClick={() => setReportTab("checkins")}
          className={`bg-white rounded-2xl p-5 border shadow-xs cursor-pointer transition-all flex items-start justify-between ${
            reportTab === "checkins"
              ? "border-emerald-500 ring-2 ring-emerald-500/15"
              : "border-brand-stone hover:border-emerald-400"
          }`}
        >
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-brand-taupe">
              {isTodaySelected ? "Check-Ins Today" : "Check-Ins (Selected)"}
            </div>
            <div className="text-3xl font-bold text-brand-charcoal font-sans mt-1.5">
              {arrivalsOnDate.length}
            </div>
            <div className="text-[11px] text-emerald-700 font-semibold mt-1.5 flex items-center gap-1">
              <Users className="w-3.5 h-3.5" />
              <span>
                {arrivalsOnDate.length > 0
                  ? `${metrics.arrivingGuests} arriving guests • 15:00`
                  : "No arrivals on selected date"}
              </span>
            </div>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
            <ArrowDownLeft className="w-5 h-5" />
          </div>
        </div>

        {/* Card 2: Check-Outs (Departures & Turnarounds) */}
        <div
          onClick={() => setReportTab("checkouts")}
          className={`bg-white rounded-2xl p-5 border shadow-xs cursor-pointer transition-all flex items-start justify-between ${
            reportTab === "checkouts"
              ? "border-blue-500 ring-2 ring-blue-500/15"
              : "border-brand-stone hover:border-blue-400"
          }`}
        >
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-brand-taupe">
              {isTodaySelected ? "Check-Outs Today" : "Check-Outs (Selected)"}
            </div>
            <div className="text-3xl font-bold text-brand-charcoal font-sans mt-1.5">
              {departuresOnDate.length}
            </div>
            <div className="text-[11px] text-blue-700 font-semibold mt-1.5 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {departuresOnDate.length > 0
                  ? `${departuresOnDate.length} housekeeping turnaround(s) • 11:00`
                  : "No departures on selected date"}
              </span>
            </div>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-blue-50 text-blue-700 border border-blue-200 flex items-center justify-center shrink-0">
            <ArrowUpRight className="w-5 h-5" />
          </div>
        </div>

        {/* Card 3: In-House Stays & Portfolio Occupancy */}
        <div
          onClick={() => setReportTab("inhouse")}
          className={`bg-white rounded-2xl p-5 border shadow-xs cursor-pointer transition-all flex items-start justify-between ${
            reportTab === "inhouse"
              ? "border-brand-bronze ring-2 ring-brand-bronze/15"
              : "border-brand-stone hover:border-brand-bronze"
          }`}
        >
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-brand-taupe">
              In-House / Occupancy
            </div>
            <div className="flex items-baseline gap-2 mt-1.5">
              <span className="text-3xl font-bold text-brand-charcoal font-sans">
                {inHouseOnDate.length}
              </span>
              <span className="text-xs font-bold text-brand-bronze">
                / {metrics.totalPortfolio} Listed ({metrics.occupancyPct}%)
              </span>
            </div>
            <div className="text-[11px] text-brand-taupe font-medium mt-1.5">
              {metrics.availableCount} residences ready for instant booking
            </div>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-amber-50 text-brand-bronze border border-amber-200 flex items-center justify-center shrink-0">
            <Home className="w-5 h-5" />
          </div>
        </div>

        {/* Card 4: Revenue & Active Portfolio Health */}
        <div className="bg-white rounded-2xl p-5 border border-brand-stone shadow-xs flex items-start justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-brand-taupe">
              Active Month Revenue
            </div>
            <div className="text-2xl sm:text-3xl font-bold text-brand-bronze font-sans mt-1.5">
              {Math.round(metrics.monthRevenueMad).toLocaleString("en-US")} <span className="text-sm">MAD</span>
            </div>
            <div className="text-[11px] text-brand-taupe font-medium mt-1.5 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>
                {metrics.monthReservationsCount} stays in {effectiveStart.slice(0, 7)} •{" "}
                {upcomingStays.length} upcoming
              </span>
            </div>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Main Two-Column Operations Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns: Selected Date Check-Ins, Check-Outs & In-House Schedule */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-3xl border border-brand-stone p-6 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-brand-stone">
              <div>
                <h2 className="font-serif text-xl font-bold text-brand-charcoal">
                  Check-Ins, Check-Outs & In-House Schedule
                </h2>
                <p className="text-xs text-brand-bronze font-semibold mt-0.5">
                  {selectedDateLabel} • {arrivalsOnDate.length} Check-In(s) •{" "}
                  {departuresOnDate.length} Check-Out(s) • {inHouseOnDate.length} In-House
                </p>
              </div>

              {/* Filter Tabs */}
              <div className="flex flex-wrap items-center gap-1 bg-brand-ivory p-1 rounded-xl border border-brand-stone/80">
                {[
                  {
                    id: "all",
                    label: `All (${
                      arrivalsOnDate.length + departuresOnDate.length + inHouseOnDate.length
                    })`,
                  },
                  { id: "checkins", label: `Check-Ins (${arrivalsOnDate.length})` },
                  { id: "checkouts", label: `Check-Outs (${departuresOnDate.length})` },
                  { id: "inhouse", label: `In-House (${inHouseOnDate.length})` },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setReportTab(t.id as any)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      reportTab === t.id
                        ? "bg-brand-charcoal text-brand-gold shadow-xs"
                        : "text-brand-taupe hover:text-brand-charcoal"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Selected Date Operations List */}
            <div className="space-y-3">
              {(reportTab === "all" || reportTab === "checkins") &&
                arrivalsOnDate.map((r) => renderOperationCard(r, "checkin"))}

              {(reportTab === "all" || reportTab === "checkouts") &&
                departuresOnDate.map((r) => renderOperationCard(r, "checkout"))}

              {(reportTab === "all" || reportTab === "inhouse") &&
                inHouseOnDate
                  .filter(
                    (r) =>
                      reportTab === "inhouse" ||
                      (!arrivalsOnDate.some((a) => a.id === r.id) &&
                        !departuresOnDate.some((d) => d.id === r.id))
                  )
                  .map((r) => renderOperationCard(r, "inhouse"))}

              {((reportTab === "all" &&
                arrivalsOnDate.length === 0 &&
                departuresOnDate.length === 0 &&
                inHouseOnDate.length === 0) ||
                (reportTab === "checkins" && arrivalsOnDate.length === 0) ||
                (reportTab === "checkouts" && departuresOnDate.length === 0) ||
                (reportTab === "inhouse" && inHouseOnDate.length === 0)) && (
                <div className="rounded-2xl border border-dashed border-brand-stone bg-brand-ivory/30 p-8 text-center space-y-2">
                  <div className="text-sm font-bold text-brand-charcoal">
                    No{" "}
                    {reportTab === "checkins"
                      ? "check-ins"
                      : reportTab === "checkouts"
                      ? "check-outs"
                      : reportTab === "inhouse"
                      ? "in-house stays"
                      : "check-ins or check-outs"}{" "}
                    scheduled on {selectedDateLabel}
                  </div>
                  <p className="text-xs text-brand-taupe max-w-md mx-auto">
                    All {metrics.availableCount} active residences are clean, inspected, and ready for
                    instant direct or OTA booking. See the upcoming 14-day turnaround schedule below.
                  </p>
                </div>
              )}
            </div>

            {/* Upcoming 14-Day Turnaround Horizon (Always keeps the operations board actionable) */}
            {upcomingHorizonEvents.length > 0 && (
              <div className="pt-5 border-t border-brand-stone space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-brand-bronze" />
                    <h3 className="font-serif text-base font-bold text-brand-charcoal">
                      Next 14 Days Turnaround Schedule (Check-Ins & Check-Outs)
                    </h3>
                  </div>
                  <span className="text-[11px] font-semibold text-brand-taupe">
                    {upcomingHorizonEvents.length} scheduled movement(s)
                  </span>
                </div>

                <div className="space-y-2.5">
                  {upcomingHorizonEvents.slice(0, 6).map((ev) =>
                    renderOperationCard(ev.reservation, ev.type, ev.date)
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Portfolio Availability Snapshot & Chronological Bookings Feed */}
        <div className="space-y-6">
          {/* Portfolio Status Snapshot on Selected Date */}
          <div className="bg-white rounded-3xl border border-brand-stone p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-brand-stone">
              <div>
                <h3 className="font-serif text-base font-bold text-brand-charcoal">
                  Portfolio Status Snapshot
                </h3>
                <p className="text-[11px] text-brand-taupe">{selectedDateLabel}</p>
              </div>
              <Link
                href="/admin/listings"
                className="text-xs font-bold text-brand-bronze hover:underline flex items-center gap-1"
              >
                <span>Manage ({listedProperties.length})</span>
                <ExternalLink className="w-3 h-3" />
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200">
                <div className="text-lg font-bold text-emerald-800 font-sans">
                  {metrics.availableCount}
                </div>
                <div className="text-[10px] font-bold uppercase text-emerald-700">Available</div>
              </div>
              <div className="p-3 rounded-2xl bg-amber-50/70 border border-amber-200">
                <div className="text-lg font-bold text-amber-900 font-sans">
                  {metrics.occupiedCount}
                </div>
                <div className="text-[10px] font-bold uppercase text-amber-800">Occupied</div>
              </div>
              <div className="p-3 rounded-2xl bg-blue-50/70 border border-blue-200">
                <div className="text-lg font-bold text-blue-900 font-sans">
                  {arrivalsOnDate.length + departuresOnDate.length}
                </div>
                <div className="text-[10px] font-bold uppercase text-blue-800">Turnarounds</div>
              </div>
            </div>

            {/* Occupied vs Available Quick Residence List */}
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1 pt-1">
              {listedProperties.map((prop) => {
                const activeStay = inHouseOnDate.find((r) => r.propertyId === prop.id);
                const arrivingToday = arrivalsOnDate.find((r) => r.propertyId === prop.id);
                const departingToday = departuresOnDate.find((r) => r.propertyId === prop.id);

                return (
                  <div
                    key={prop.id}
                    className="p-2.5 rounded-xl border border-brand-stone/70 bg-brand-ivory/30 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <img
                        src={prop.heroImageUrl}
                        alt=""
                        className="w-8 h-8 rounded-lg object-cover shrink-0 border border-brand-stone"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-brand-charcoal truncate" title={prop.name}>
                          {prop.name}
                        </div>
                        <div className="text-[10px] text-brand-taupe">
                          #{prop.id} • {prop.city} • {prop.basePriceMad} MAD
                        </div>
                      </div>
                    </div>

                    {arrivingToday ? (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold shrink-0">
                        Check-In
                      </span>
                    ) : departingToday ? (
                      <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-bold shrink-0">
                        Check-Out
                      </span>
                    ) : activeStay ? (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold shrink-0">
                        In-House
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-white border border-brand-stone text-brand-taupe text-[10px] font-semibold shrink-0">
                        Ready
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Upcoming & Active Bookings Sidebar Feed */}
          <div className="bg-white rounded-3xl border border-brand-stone p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-brand-stone">
              <h3 className="font-serif text-base font-bold text-brand-charcoal">
                Hostaway & Direct Bookings
              </h3>
              <Link
                href="/admin/reservations"
                className="text-xs font-bold text-brand-bronze hover:underline"
              >
                All ({activeReservations.length})
              </Link>
            </div>

            {/* Sidebar Filter Pills */}
            <div className="flex items-center gap-1 bg-brand-ivory p-1 rounded-xl border border-brand-stone/70">
              {[
                { id: "upcoming", label: `Upcoming (${upcomingStays.length})` },
                { id: "inhouse", label: `In-House (${inHouseOnDate.length})` },
                { id: "recent", label: "All Recent" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSidebarTab(tab.id as any)}
                  className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors ${
                    sidebarTab === tab.id
                      ? "bg-brand-charcoal text-brand-gold shadow-xs"
                      : "text-brand-taupe hover:text-brand-charcoal"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
              {(sidebarTab === "upcoming"
                ? upcomingStays
                : sidebarTab === "inhouse"
                ? inHouseOnDate
                : [...activeReservations].sort((a, b) =>
                    b.checkInDate.localeCompare(a.checkInDate)
                  )
              )
                .slice(0, 10)
                .map((r) => {
                  const ch = formatChannelLabel(r.channelName, r.id);
                  const prop = propertyMap.get(String(r.propertyId));
                  return (
                    <div
                      key={r.id}
                      onClick={() => setSelectedRes(r)}
                      className="p-3.5 rounded-2xl border border-brand-stone hover:border-brand-bronze hover:bg-brand-ivory/40 cursor-pointer transition-all flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-brand-charcoal truncate">
                            {`${r.guestFirstName || ""} ${r.guestLastName || ""}`.trim() || "Guest"}
                          </span>
                          <span
                            className={`text-[9px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${ch.badgeClass}`}
                          >
                            {ch.label}
                          </span>
                        </div>
                        <div className="text-[11px] text-brand-taupe mt-0.5 truncate">
                          {prop?.name || r.propertyName}
                        </div>
                        <div className="text-[11px] font-mono text-brand-bronze font-semibold mt-0.5">
                          {r.checkInDate} → {r.checkOutDate} ({r.numberOfNights}n)
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-bold text-brand-charcoal font-sans">
                          {Math.round(Number(r.totalPriceMad || 0)).toLocaleString("en-US")} MAD
                        </div>
                        <div className="text-[10px] text-emerald-700 font-bold uppercase">
                          {r.paymentStatus}
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      </div>

      {/* Reservation Drawer */}
      <ReservationDetailSheet
        reservation={selectedRes}
        isOpen={!!selectedRes}
        onClose={() => setSelectedRes(null)}
        currentRole="admin"
      />
    </div>
  );
}
