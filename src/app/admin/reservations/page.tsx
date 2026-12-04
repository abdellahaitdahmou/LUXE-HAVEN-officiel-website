"use client";

import React, { useState, useEffect, useMemo } from "react";
import { Reservation } from "@/lib/store/database";
import { useSupabaseProperties } from "@/lib/supabase/useProperties";
import { ReservationDetailSheet } from "@/components/admin/ReservationDetailSheet";
import {
  Search,
  Filter,
  RefreshCw,
  Download,
  BookmarkCheck,
  TrendingUp,
  Clock,
  AlertCircle,
} from "lucide-react";

export default function AdminReservationsPage() {
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const { properties } = useSupabaseProperties();
  const [search, setSearch] = useState("");
  const [channelFilter, setChannelFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [timelineFilter, setTimelineFilter] = useState<"all" | "upcoming" | "inhouse" | "past">("all");
  const [selectedRes, setSelectedRes] = useState<Reservation | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  const todayStr = useMemo(() => new Date().toISOString().split("T")[0], []);

  const propertyCoverMap = useMemo(() => {
    const map = new Map<string, { coverUrl: string; city: string }>();
    properties.forEach((p) => {
      const coverUrl = p.heroImageUrl || p.photos?.[0]?.url || "";
      if (p.id) map.set(String(p.id), { coverUrl, city: p.city || "" });
      if (p.name) map.set(p.name.trim().toLowerCase(), { coverUrl, city: p.city || "" });
    });
    return map;
  }, [properties]);

  const getPropertyMeta = (res: Reservation) =>
    propertyCoverMap.get(String(res.propertyId)) ||
    propertyCoverMap.get(String(res.propertyName || "").trim().toLowerCase()) ||
    null;

  const getChannelType = (r: Reservation) => {
    const isHostaway =
      Boolean(r.hostawayReservationId) ||
      r.id.startsWith("HA-") ||
      r.id.startsWith("LXH-HA-") ||
      (Boolean(r.confirmationCode) && r.confirmationCode.includes("-HA-")) ||
      (Boolean(r.guestEmail) &&
        (r.guestEmail.includes("hostaway") || r.guestEmail.includes("guest+luxe-cash-")));
    const raw = String(r.channelName || "").toLowerCase();
    if (raw.includes("booking")) return "bookingcom";
    if (raw.includes("vrbo")) return "vrbo";
    if (raw.includes("airbnb")) return "airbnbOfficial";
    if (isHostaway || raw === "manual" || raw === "cash" || raw === "direct") return "manual";
    return "direct";
  };

  const channelCounts = useMemo(() => {
    let direct = 0;
    let manual = 0;
    let airbnb = 0;
    let booking = 0;
    reservations.forEach((r) => {
      const type = getChannelType(r);
      if (type === "direct") direct++;
      else if (type === "manual") manual++;
      else if (type === "airbnbOfficial") airbnb++;
      else if (type === "bookingcom") booking++;
    });
    return { direct, manual, airbnb, booking };
  }, [reservations]);

  const fetchReservations = (sync = false) => {
    setIsSyncing(true);
    const url = sync ? "/api/bookings?sync=1" : "/api/bookings";
    fetch(url, { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (data.reservations) setReservations(data.reservations);
      })
      .catch((err) => console.error(err))
      .finally(() => setIsSyncing(false));
  };

  useEffect(() => {
    fetchReservations(false);
  }, []);

  const filtered = useMemo(() => {
    return reservations.filter((r) => {
      if (timelineFilter === "upcoming" && r.checkInDate <= todayStr) return false;
      if (timelineFilter === "inhouse" && !(r.checkInDate <= todayStr && r.checkOutDate > todayStr))
        return false;
      if (timelineFilter === "past" && r.checkOutDate > todayStr) return false;

      if (channelFilter !== "all") {
        const type = getChannelType(r);
        if (type !== channelFilter) return false;
      }
      if (statusFilter !== "all" && r.paymentStatus !== statusFilter) return false;
      if (search) {
        const q = search.toLowerCase();
        const matchName = `${r.guestFirstName} ${r.guestLastName}`.toLowerCase().includes(q);
        const matchCode = r.confirmationCode.toLowerCase().includes(q);
        const matchProp = r.propertyName.toLowerCase().includes(q);
        if (!matchName && !matchCode && !matchProp) return false;
      }
      return true;
    });
  }, [reservations, timelineFilter, channelFilter, statusFilter, search, todayStr]);

  const summary = useMemo(() => {
    const totalRevenue = filtered.reduce((s, r) => s + (Number(r.totalPriceMad) || 0), 0);
    const totalNights = filtered.reduce((s, r) => s + (Number(r.numberOfNights) || 0), 0);
    const unpaidCount = filtered.filter((r) => r.paymentStatus === "unpaid").length;
    return { totalRevenue, totalNights, unpaidCount };
  }, [filtered]);

  const handleExportCsv = () => {
    const rows = [
      [
        "Confirmation Code",
        "Guest Name",
        "Email",
        "Property",
        "Check-In",
        "Check-Out",
        "Nights",
        "Channel",
        "Total (MAD)",
        "Payment Status",
      ],
      ...filtered.map((r) => [
        r.confirmationCode,
        `${r.guestFirstName} ${r.guestLastName}`.trim(),
        r.guestEmail,
        r.propertyName,
        r.checkInDate,
        r.checkOutDate,
        String(r.numberOfNights),
        getChannelType(r),
        String(r.totalPriceMad),
        r.paymentStatus,
      ]),
    ];
    const csv =
      "data:text/csv;charset=utf-8," +
      rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const link = document.createElement("a");
    link.href = encodeURI(csv);
    link.download = `luxe-haven-reservations-${todayStr}.csv`;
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
            Reservations Management
          </h1>
          <p className="text-xs text-brand-taupe mt-1">
            Tracking direct Luxe Haven CMI bookings and synced Hostaway OTA channels.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="btn-luxe-secondary px-4 h-[42px] min-h-[42px] rounded-xl text-xs"
          >
            <Download className="w-3.5 h-3.5 text-brand-bronze" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={() => fetchReservations(true)}
            disabled={isSyncing}
            className="btn-luxe-primary px-4 h-[42px] min-h-[42px] rounded-xl text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin" : ""}`} />
            <span>{isSyncing ? "Syncing Hostaway..." : "Sync Reservations"}</span>
          </button>
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-brand-stone shadow-xs flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-brand-taupe">
              Filtered Stays
            </div>
            <div className="text-2xl font-bold text-brand-charcoal font-sans mt-1">
              {filtered.length}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-brand-ivory text-brand-bronze flex items-center justify-center">
            <BookmarkCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-brand-stone shadow-xs flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-brand-taupe">
              Total Value (Filtered)
            </div>
            <div className="text-2xl font-bold text-brand-bronze font-sans mt-1">
              {Math.round(summary.totalRevenue).toLocaleString("en-US")} MAD
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-brand-stone shadow-xs flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-brand-taupe">
              Total Nights
            </div>
            <div className="text-2xl font-bold text-brand-charcoal font-sans mt-1">
              {summary.totalNights.toLocaleString("en-US")}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-brand-stone shadow-xs flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-brand-taupe">
              Pending / Unpaid
            </div>
            <div className="text-2xl font-bold text-brand-charcoal font-sans mt-1">
              {summary.unpaidCount}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
            <AlertCircle className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white rounded-2xl border border-brand-stone p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Timeline Pills */}
          <div className="flex items-center bg-brand-ivory p-1 rounded-xl border border-brand-stone/80">
            {[
              { id: "all", label: "All" },
              { id: "upcoming", label: "Upcoming" },
              { id: "inhouse", label: "In-House" },
              { id: "past", label: "Past" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTimelineFilter(tab.id as any)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  timelineFilter === tab.id
                    ? "bg-brand-charcoal text-brand-gold shadow-xs"
                    : "text-brand-taupe hover:text-brand-charcoal"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search Input */}
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-brand-taupe" />
            <input
              type="text"
              placeholder="Search guest, code, property..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 pr-4 py-2 min-h-[40px] border border-brand-stone rounded-xl text-xs text-brand-charcoal focus:outline-none w-48 sm:w-60"
            />
          </div>

          {/* Channel Filter */}
          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value)}
            className="px-3 py-2 min-h-[40px] border border-brand-stone rounded-xl text-xs font-semibold text-brand-charcoal bg-white cursor-pointer focus:outline-none"
          >
            <option value="all">All Channels ({reservations.length})</option>
            <option value="direct">Direct Website (CMI) ({channelCounts.direct})</option>
            <option value="manual">Cash / Hostaway Direct ({channelCounts.manual})</option>
            <option value="airbnbOfficial">Airbnb ({channelCounts.airbnb})</option>
            <option value="bookingcom">Booking.com ({channelCounts.booking})</option>
          </select>

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 min-h-[40px] border border-brand-stone rounded-xl text-xs font-semibold text-brand-charcoal bg-white cursor-pointer focus:outline-none"
          >
            <option value="all">All Payment Statuses</option>
            <option value="paid">Paid</option>
            <option value="unpaid">Unpaid</option>
            <option value="refunded">Refunded</option>
          </select>
        </div>

        <div className="text-xs text-brand-taupe font-semibold">
          Showing {filtered.length} of {reservations.length} stays
        </div>
      </div>

      {/* Reservations Table */}
      <div className="bg-white rounded-3xl border border-brand-stone shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="bg-brand-ivory text-brand-charcoal border-b border-brand-stone font-bold uppercase text-[10px] tracking-wider">
                <th className="p-4">Reference</th>
                <th className="p-4">Guest</th>
                <th className="p-4">Property</th>
                <th className="p-4">Dates</th>
                <th className="p-4">Channel</th>
                <th className="p-4">Total (MAD)</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-stone/60">
              {filtered.map((res) => (
                <tr
                  key={res.id}
                  onClick={() => setSelectedRes(res)}
                  className="hover:bg-brand-ivory/50 cursor-pointer transition-colors"
                >
                  <td className="p-4 font-mono font-bold text-brand-charcoal">
                    {res.confirmationCode}
                  </td>
                  <td className="p-4 font-semibold text-brand-charcoal">
                    <div>
                      {res.guestFirstName} {res.guestLastName}
                    </div>
                    <div className="text-[10px] text-brand-taupe">{res.guestEmail}</div>
                  </td>
                  <td className="p-4 max-w-[260px]" title={res.propertyName}>
                    {(() => {
                      const meta = getPropertyMeta(res);
                      return (
                        <div className="flex items-center gap-3">
                          {meta?.coverUrl ? (
                            <img
                              src={meta.coverUrl}
                              alt={res.propertyName}
                              className="w-12 h-9 rounded-lg object-cover border border-brand-stone shrink-0 bg-brand-stoneLight"
                            />
                          ) : (
                            <div className="w-12 h-9 rounded-lg bg-brand-stoneLight border border-brand-stone shrink-0 flex items-center justify-center text-[10px] font-bold text-brand-taupe">
                              LH
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-brand-charcoal truncate">
                              {res.propertyName}
                            </div>
                            <div className="text-[10px] text-brand-taupe truncate">
                              #{res.propertyId}{meta?.city ? ` • ${meta.city}` : ""}
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </td>
                  <td className="p-4 text-brand-taupe">
                    <div className="font-mono text-brand-charcoal font-semibold">
                      {res.checkInDate} → {res.checkOutDate}
                    </div>
                    <div className="text-[10px] font-semibold text-brand-bronze">
                      {res.numberOfNights} Nights
                    </div>
                  </td>
                  <td className="p-4">
                    {(() => {
                      const type = getChannelType(res);
                      if (type === "direct") {
                        return (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-200">
                            Website (Direct)
                          </span>
                        );
                      }
                      if (type === "manual") {
                        return (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-200">
                            Cash / Direct
                          </span>
                        );
                      }
                      if (type === "airbnbOfficial") {
                        return (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-100 text-rose-800 border border-rose-200">
                            Airbnb
                          </span>
                        );
                      }
                      return (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-100 text-blue-800 border border-blue-200">
                          {res.channelName}
                        </span>
                      );
                    })()}
                  </td>
                  <td className="p-4 font-bold text-brand-charcoal font-sans text-sm">
                    {Math.round(Number(res.totalPriceMad || 0)).toLocaleString("en-US")} MAD
                  </td>
                  <td className="p-4">
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                        res.paymentStatus === "paid"
                          ? "bg-emerald-100 text-emerald-800"
                          : res.paymentStatus === "refunded"
                          ? "bg-rose-100 text-rose-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {res.paymentStatus}
                    </span>
                  </td>
                  <td className="p-4 text-right">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedRes(res);
                      }}
                      className="btn-luxe-secondary px-3 py-1.5 min-h-[34px] rounded-xl text-xs"
                    >
                      Details
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {filtered.length === 0 && (
            <div className="p-12 text-center bg-white">
              <div className="w-12 h-12 rounded-full bg-brand-gold/15 flex items-center justify-center mx-auto mb-3">
                <Filter className="w-5 h-5 text-brand-bronze" />
              </div>
              <h3 className="font-serif text-base font-bold text-brand-charcoal">
                {channelFilter === "direct"
                  ? "No Direct Website Bookings Yet"
                  : "No reservations matched your criteria"}
              </h3>
              <p className="text-xs text-brand-taupe max-w-md mx-auto mt-1">
                {channelFilter === "direct"
                  ? "Stays booked directly on Luxe Haven will appear here automatically."
                  : "Try clearing or selecting a different channel or payment status filter."}
              </p>
            </div>
          )}
        </div>
      </div>

      <ReservationDetailSheet
        reservation={selectedRes}
        isOpen={!!selectedRes}
        onClose={() => setSelectedRes(null)}
        currentRole="admin"
        onStatusUpdate={(id, bStatus, pStatus) => {
          setReservations((prev) =>
            prev.map((r) => (r.id === id ? { ...r, bookingStatus: bStatus, paymentStatus: pStatus } : r))
          );
        }}
      />
    </div>
  );
}
