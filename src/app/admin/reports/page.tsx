"use client";

import React, { useState, useEffect, useMemo } from "react";
import { db, Reservation } from "@/lib/store/database";
import { useSupabaseProperties } from "@/lib/supabase/useProperties";
import {
  TrendingUp,
  CreditCard,
  Building2,
  Moon,
  Download,
  MapPin,
  Award,
  CheckCircle2,
} from "lucide-react";

export default function AdminReportsPage() {
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const { properties } = useSupabaseProperties();
  const [periodFilter, setPeriodFilter] = useState<"all" | "this_month" | "last_30" | "next_30">("all");

  useEffect(() => {
    const syncState = () => setReservations([...db.getAllReservations()]);
    syncState();
    const unsub = db.subscribe(syncState);
    fetch("/api/bookings", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.reservations)) setReservations(d.reservations);
      })
      .catch(() => {});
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

  const todayStr = useMemo(() => new Date().toISOString().split("T")[0], []);

  const filteredValidStays = useMemo(() => {
    const valid = reservations.filter(
      (r) => r.bookingStatus === "confirmed" && r.paymentStatus === "paid"
    );

    if (periodFilter === "all") return valid;

    const now = new Date(`${todayStr}T12:00:00Z`);
    if (periodFilter === "this_month") {
      const prefix = todayStr.slice(0, 7);
      return valid.filter((r) => r.checkInDate.startsWith(prefix) || r.checkOutDate.startsWith(prefix));
    }
    if (periodFilter === "last_30") {
      const start = new Date(now);
      start.setUTCDate(start.getUTCDate() - 30);
      const startStr = start.toISOString().split("T")[0];
      return valid.filter((r) => r.checkInDate >= startStr && r.checkInDate <= todayStr);
    }
    // next_30
    const end = new Date(now);
    end.setUTCDate(end.getUTCDate() + 30);
    const endStr = end.toISOString().split("T")[0];
    return valid.filter((r) => r.checkInDate >= todayStr && r.checkInDate <= endStr);
  }, [reservations, periodFilter, todayStr]);

  const isHostawayStay = (r: Reservation) => {
    return (
      Boolean(r.hostawayReservationId) ||
      r.id.startsWith("HA-") ||
      r.id.startsWith("LXH-HA-") ||
      (Boolean(r.confirmationCode) && r.confirmationCode.includes("-HA-")) ||
      r.channelName === "manual"
    );
  };

  const isWebsiteDirect = (r: Reservation) => {
    if (isHostawayStay(r)) return false;
    return r.channelName === "direct" || r.id.startsWith("RES-");
  };

  const websiteDirectStays = filteredValidStays.filter(isWebsiteDirect);
  const websiteDirectRevenue = websiteDirectStays.reduce((sum, r) => sum + r.totalPriceMad, 0);

  const hostawayDirectStays = filteredValidStays.filter(
    (r) =>
      isHostawayStay(r) &&
      (r.channelName === "manual" ||
        r.channelName === "direct" ||
        (!r.channelName?.toLowerCase().includes("airbnb") &&
          !r.channelName?.toLowerCase().includes("booking") &&
          !r.channelName?.toLowerCase().includes("vrbo")))
  );
  const hostawayDirectRevenue = hostawayDirectStays.reduce((sum, r) => sum + r.totalPriceMad, 0);

  const hostawayAirbnbStays = filteredValidStays.filter(
    (r) => r.channelName === "airbnbOfficial" || r.channelName?.toLowerCase().includes("airbnb")
  );
  const hostawayAirbnbRevenue = hostawayAirbnbStays.reduce((sum, r) => sum + r.totalPriceMad, 0);

  const hostawayBookingComStays = filteredValidStays.filter(
    (r) => r.channelName === "bookingcom" || r.channelName?.toLowerCase().includes("booking")
  );
  const hostawayBookingComRevenue = hostawayBookingComStays.reduce((sum, r) => sum + r.totalPriceMad, 0);

  const totalRevenueMad = filteredValidStays.reduce((sum, r) => sum + r.totalPriceMad, 0);
  const totalNightsBooked = filteredValidStays.reduce((sum, r) => sum + r.numberOfNights, 0);
  const adrMad = totalNightsBooked > 0 ? Math.round(totalRevenueMad / totalNightsBooked) : 0;

  const unitCount = Math.max(1, listedProperties.length || 18);
  const windowDays = periodFilter === "last_30" || periodFilter === "next_30" || periodFilter === "this_month" ? 30 : 90;
  const occupancyRate = Math.min(
    100,
    Number(((totalNightsBooked / (unitCount * windowDays)) * 100).toFixed(1))
  );

  // Live Revenue by Moroccan Destination
  const cityBreakdown = useMemo(() => {
    const map = new Map<
      string,
      { city: string; units: number; stays: number; nights: number; revenue: number }
    >();

    listedProperties.forEach((p) => {
      const c = p.city || "Agadir";
      const cur = map.get(c) || { city: c, units: 0, stays: 0, nights: 0, revenue: 0 };
      cur.units += 1;
      map.set(c, cur);
    });

    filteredValidStays.forEach((r) => {
      const prop = propertyMap.get(String(r.propertyId));
      const c = prop?.city || "Agadir";
      const cur = map.get(c) || { city: c, units: 0, stays: 0, nights: 0, revenue: 0 };
      cur.stays += 1;
      cur.nights += Number(r.numberOfNights || 0);
      cur.revenue += Number(r.totalPriceMad || 0);
      map.set(c, cur);
    });

    return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
  }, [listedProperties, filteredValidStays, propertyMap]);

  // Top Performing Properties Leaderboard
  const topProperties = useMemo(() => {
    const map = new Map<
      string,
      { id: string; name: string; city: string; heroImageUrl?: string; stays: number; nights: number; revenue: number }
    >();

    filteredValidStays.forEach((r) => {
      const pid = String(r.propertyId);
      const prop = propertyMap.get(pid);
      const cur = map.get(pid) || {
        id: pid,
        name: prop?.name || r.propertyName || `Listing #${pid}`,
        city: prop?.city || "Morocco",
        heroImageUrl: prop?.heroImageUrl,
        stays: 0,
        nights: 0,
        revenue: 0,
      };
      cur.stays += 1;
      cur.nights += Number(r.numberOfNights || 0);
      cur.revenue += Number(r.totalPriceMad || 0);
      map.set(pid, cur);
    });

    return Array.from(map.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);
  }, [filteredValidStays, propertyMap]);

  const handleExportFinancialCsv = () => {
    const rows: string[][] = [
      ["Property ID", "Property Name", "City", "Confirmed Stays", "Nights Booked", "Revenue (MAD)"],
      ...topProperties.map((p) => [
        p.id,
        p.name,
        p.city,
        String(p.stays),
        String(p.nights),
        String(Math.round(p.revenue)),
      ]),
    ];
    const csv =
      "data:text/csv;charset=utf-8," +
      rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const link = document.createElement("a");
    link.href = encodeURI(csv);
    link.download = `luxe-haven-financial-report-${periodFilter}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-8">
      {/* Header */}
      <div className="bg-white rounded-3xl border border-brand-stone p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-brand-charcoal">
            Financial & Occupancy Reports
          </h1>
          <p className="text-xs text-brand-taupe mt-1">
            Live revenue intelligence computed from confirmed Hostaway & CMI Direct reservations in MAD.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center bg-brand-ivory p-1 rounded-xl border border-brand-stone/80">
            {[
              { id: "all", label: "All Time" },
              { id: "this_month", label: "This Month" },
              { id: "last_30", label: "Last 30d" },
              { id: "next_30", label: "Next 30d" },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriodFilter(p.id as any)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  periodFilter === p.id
                    ? "bg-brand-charcoal text-brand-gold shadow-xs"
                    : "text-brand-taupe hover:text-brand-charcoal"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportFinancialCsv}
            className="btn-luxe-secondary px-4 h-[40px] min-h-[40px] rounded-xl text-xs"
          >
            <Download className="w-3.5 h-3.5 text-brand-bronze" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-brand-stone shadow-xs flex items-start justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-brand-taupe">
              Direct Website (CMI)
            </div>
            <div className="text-2xl font-bold text-brand-charcoal font-sans mt-1.5">
              {Math.round(websiteDirectRevenue).toLocaleString("en-US")} MAD
            </div>
            <div className="text-[11px] text-emerald-700 font-semibold mt-1">
              {websiteDirectStays.length} stays • 0% OTA commission
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
            <CreditCard className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-brand-stone shadow-xs flex items-start justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-brand-taupe">
              Total Multi-Channel Revenue
            </div>
            <div className="text-2xl font-bold text-brand-bronze font-sans mt-1.5">
              {Math.round(totalRevenueMad).toLocaleString("en-US")} MAD
            </div>
            <div className="text-[11px] text-brand-taupe mt-1">
              {filteredValidStays.length} confirmed & paid stays
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-brand-bronze border border-amber-200 flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-brand-stone shadow-xs flex items-start justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-brand-taupe">
              Nights & Avg Nightly Rate
            </div>
            <div className="text-2xl font-bold text-brand-charcoal font-sans mt-1.5">
              {totalNightsBooked.toLocaleString("en-US")} Nights
            </div>
            <div className="text-[11px] text-brand-bronze font-semibold mt-1">
              ADR: {adrMad.toLocaleString("en-US")} MAD / night
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 flex items-center justify-center shrink-0">
            <Moon className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-brand-stone shadow-xs flex items-start justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-brand-taupe">
              Portfolio Occupancy
            </div>
            <div className="text-2xl font-bold text-emerald-700 font-sans mt-1.5">
              {occupancyRate}%
            </div>
            <div className="text-[11px] text-brand-taupe mt-1">
              Across {listedProperties.length || 18} listed residences
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-700 border border-purple-200 flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Revenue Breakdown by Channel + Destination */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-3xl border border-brand-stone p-6 shadow-xs space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-brand-stone">
            <h3 className="font-serif text-lg font-bold text-brand-charcoal">
              Revenue by Distribution Channel
            </h3>
            <span className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> Verified MAD
            </span>
          </div>

          <div className="space-y-4 text-xs">
            {[
              {
                label: "Luxe Haven Website (CMI Direct)",
                amount: websiteDirectRevenue,
                stays: websiteDirectStays.length,
                color: "bg-emerald-600",
              },
              {
                label: "Airbnb (Hostaway Synced)",
                amount: hostawayAirbnbRevenue,
                stays: hostawayAirbnbStays.length,
                color: "bg-rose-500",
              },
              {
                label: "Cash / Hostaway Direct Bookings",
                amount: hostawayDirectRevenue,
                stays: hostawayDirectStays.length,
                color: "bg-amber-500",
              },
              {
                label: "Booking.com (Hostaway Synced)",
                amount: hostawayBookingComRevenue,
                stays: hostawayBookingComStays.length,
                color: "bg-blue-600",
              },
            ].map((ch) => {
              const pct = ((ch.amount / (totalRevenueMad || 1)) * 100).toFixed(1);
              return (
                <div key={ch.label} className="space-y-1.5">
                  <div className="flex justify-between items-center font-semibold">
                    <span className="text-brand-charcoal">
                      {ch.label}{" "}
                      <span className="text-brand-taupe font-normal">({ch.stays} stays)</span>
                    </span>
                    <span className="font-bold text-brand-charcoal">
                      {Math.round(ch.amount).toLocaleString("en-US")} MAD ({pct}%)
                    </span>
                  </div>
                  <div className="w-full bg-brand-ivory h-3 rounded-full overflow-hidden border border-brand-stone/60">
                    <div
                      className={`${ch.color} h-full rounded-full transition-all duration-500`}
                      style={{ width: `${Math.min(100, Number(pct))}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Live Revenue by Moroccan Destination */}
        <div className="bg-white rounded-3xl border border-brand-stone p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-brand-stone">
            <h3 className="font-serif text-lg font-bold text-brand-charcoal flex items-center gap-2">
              <MapPin className="w-4 h-4 text-brand-bronze" />
              <span>Performance by Moroccan Destination</span>
            </h3>
            <span className="text-[11px] text-brand-taupe font-semibold">Live Data</span>
          </div>

          <div className="space-y-2.5 text-xs">
            {cityBreakdown.map((c) => (
              <div
                key={c.city}
                className="flex justify-between items-center p-3.5 rounded-2xl bg-brand-ivory/60 border border-brand-stone/70"
              >
                <div>
                  <div className="font-bold text-brand-charcoal text-sm">{c.city}</div>
                  <div className="text-[11px] text-brand-taupe mt-0.5">
                    {c.units} Listed Unit{c.units !== 1 ? "s" : ""} • {c.stays} Stay{c.stays !== 1 ? "s" : ""} •{" "}
                    {c.nights} Nights
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-brand-bronze text-sm font-sans">
                    {Math.round(c.revenue).toLocaleString("en-US")} MAD
                  </div>
                  <div className="text-[10px] text-brand-taupe">
                    {((c.revenue / (totalRevenueMad || 1)) * 100).toFixed(1)}% share
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Top Performing Properties Leaderboard */}
      <div className="bg-white rounded-3xl border border-brand-stone p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-brand-stone">
          <h3 className="font-serif text-lg font-bold text-brand-charcoal flex items-center gap-2">
            <Award className="w-5 h-5 text-brand-gold" />
            <span>Top Revenue-Generating Residences</span>
          </h3>
          <span className="text-xs text-brand-taupe font-semibold">Ranked by Confirmed MAD</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {topProperties.map((prop, index) => (
            <div
              key={prop.id}
              className="p-4 rounded-2xl border border-brand-stone bg-brand-ivory/35 flex items-center gap-3.5"
            >
              <div className="w-8 h-8 rounded-xl bg-brand-charcoal text-brand-gold font-bold text-xs flex items-center justify-center shrink-0">
                #{index + 1}
              </div>
              {prop.heroImageUrl && (
                <img
                  src={prop.heroImageUrl}
                  alt=""
                  className="w-12 h-12 rounded-xl object-cover shrink-0 border border-brand-stone"
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-brand-charcoal truncate" title={prop.name}>
                  {prop.name}
                </div>
                <div className="text-[11px] text-brand-taupe mt-0.5">
                  {prop.city} • {prop.stays} stays • {prop.nights} nights
                </div>
                <div className="text-xs font-bold text-brand-bronze mt-1">
                  {Math.round(prop.revenue).toLocaleString("en-US")} MAD
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
