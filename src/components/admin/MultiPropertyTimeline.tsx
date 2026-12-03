"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { Property } from "@/lib/hostaway/mockData";
import { CalendarDay, Reservation } from "@/lib/store/database";
import { AdminRole } from "./AdminHeader";
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  Lock,
  Wrench,
  Check,
  Search,
  RefreshCw,
  X,
  ExternalLink,
  Link2,
} from "lucide-react";

interface MultiPropertyTimelineProps {
  properties: Property[];
  calendarDays: CalendarDay[];
  reservations: Reservation[];
  currentRole: AdminRole;
  onSelectReservation: (res: Reservation) => void;
  onUpdateDays: (propertyId: string, dates: string[], updates: any) => Promise<void>;
  onSyncListing?: (listingId: string) => void;
  onSelectPropertyMonth?: (propertyId: string) => void;
}

export function MultiPropertyTimeline({
  properties,
  calendarDays,
  reservations,
  currentRole,
  onSelectReservation,
  onUpdateDays,
  onSyncListing,
  onSelectPropertyMonth,
}: MultiPropertyTimelineProps) {
  // Timeline dates: 28 days window from baseDate
  const [baseDate, setBaseDate] = useState<Date>(new Date());
  const [filterCity, setFilterCity] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Date selection state for rate/block editing modal
  const [selectedPropertyId, setSelectedPropertyId] = useState<string | null>(null);
  const [selectionRange, setSelectionRange] = useState<{ start: string; end: string } | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [newPrice, setNewPrice] = useState<number>(1000);
  const [newStatus, setNewStatus] = useState<"available" | "blocked" | "maintenance">("available");
  const [isSaving, setIsSaving] = useState(false);

  // Generate 28 visible days
  const days = useMemo(() => {
    const list: { dateStr: string; dayNum: number; dayName: string; isToday: boolean }[] = [];
    const todayStr = new Date().toISOString().split("T")[0];

    for (let i = 0; i < 28; i++) {
      const d = new Date(baseDate);
      d.setDate(d.getDate() + i);
      const dateStr = d.toISOString().split("T")[0];
      list.push({
        dateStr,
        dayNum: d.getDate(),
        dayName: d.toLocaleDateString("en-US", { weekday: "short" }),
        isToday: dateStr === todayStr,
      });
    }
    return list;
  }, [baseDate]);

  // Fast map lookup: `propertyId:dateStr` -> CalendarDay
  const calendarMap = useMemo(() => {
    const map = new Map<string, CalendarDay>();
    calendarDays.forEach((cd) => {
      map.set(`${cd.propertyId}:${cd.date}`, cd);
    });
    return map;
  }, [calendarDays]);

  // Fast map lookup: `reservationId` -> Reservation
  const reservationMap = useMemo(() => {
    const map = new Map<string, Reservation>();
    reservations.forEach((r) => {
      map.set(r.id, r);
    });
    return map;
  }, [reservations]);

  // Fast lookup: `propertyId:dateStr` -> Reservation (links Hostaway reservations directly to listing timeline)
  const reservationByPropDateMap = useMemo(() => {
    const map = new Map<string, Reservation>();
    reservations.forEach((r) => {
      if (r.bookingStatus === "cancelled") return;
      const start = new Date(r.checkInDate);
      const end = new Date(r.checkOutDate);
      for (let d = new Date(start); d < end; d.setDate(d.getDate() + 1)) {
        const dateStr = d.toISOString().split("T")[0];
        map.set(`${r.propertyId}:${dateStr}`, r);
      }
    });
    return map;
  }, [reservations]);

  // Filtered properties (searchable by name, city, or Hostaway listing ID)
  const filteredProperties = useMemo(() => {
    return properties.filter((p) => {
      if (filterCity !== "all" && p.city.toLowerCase() !== filterCity.toLowerCase()) return false;
      if (
        searchQuery &&
        !p.name.toLowerCase().includes(searchQuery.toLowerCase()) &&
        !p.id.toLowerCase().includes(searchQuery.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [properties, filterCity, searchQuery]);

  const selectedProperty = useMemo(
    () => properties.find((p) => p.id === selectedPropertyId) || null,
    [properties, selectedPropertyId]
  );

  const handlePrevRange = () => {
    const d = new Date(baseDate);
    d.setDate(d.getDate() - 14);
    setBaseDate(d);
  };

  const handleNextRange = () => {
    const d = new Date(baseDate);
    d.setDate(d.getDate() + 14);
    setBaseDate(d);
  };

  const handleToday = () => {
    setBaseDate(new Date());
  };

  const handleCellClick = (
    prop: Property,
    dateStr: string,
    existingDay?: CalendarDay,
    overlappingRes?: Reservation
  ) => {
    if (overlappingRes) {
      onSelectReservation(overlappingRes);
      return;
    }

    if (existingDay?.reservationId) {
      const res = reservationMap.get(existingDay.reservationId);
      if (res) {
        onSelectReservation(res);
        return;
      }
    }

    // Open quick range editor linked to this Hostaway listing
    setSelectedPropertyId(prop.id);
    setSelectionRange({ start: dateStr, end: dateStr });
    setNewPrice(existingDay?.priceMad || prop.basePriceMad || 900);
    setNewStatus(
      existingDay?.status === "blocked"
        ? "blocked"
        : existingDay?.status === "maintenance"
        ? "maintenance"
        : "available"
    );
    setIsEditModalOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!selectedPropertyId || !selectionRange) return;
    setIsSaving(true);
    try {
      const datesToUpdate: string[] = [];
      const s = new Date(selectionRange.start);
      const e = new Date(selectionRange.end);
      for (let cur = new Date(s); cur <= e; cur.setDate(cur.getDate() + 1)) {
        datesToUpdate.push(cur.toISOString().split("T")[0]);
      }

      await onUpdateDays(selectedPropertyId, datesToUpdate, {
        status: newStatus,
        isAvailable: newStatus === "available",
        priceMad: Number(newPrice),
      });
      setIsEditModalOpen(false);
    } catch (err) {
      console.error(err);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="w-full bg-white rounded-2xl border border-brand-stone shadow-sm overflow-hidden flex flex-col">
      {/* Calendar Toolbar */}
      <div className="p-4 border-b border-brand-stone flex flex-wrap items-center justify-between gap-4 bg-brand-ivory/40">
        {/* Navigation & Jump to Today */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleToday}
            className="px-3 py-1.5 min-h-[40px] rounded-lg border border-brand-stone bg-white text-xs font-bold text-brand-charcoal hover:bg-brand-stoneLight transition-colors"
          >
            Today
          </button>
          <div className="flex items-center border border-brand-stone rounded-lg bg-white overflow-hidden">
            <button
              type="button"
              onClick={handlePrevRange}
              className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center hover:bg-brand-stoneLight text-brand-charcoal"
              aria-label="Previous 2 weeks"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNextRange}
              className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center hover:bg-brand-stoneLight text-brand-charcoal"
              aria-label="Next 2 weeks"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <span className="text-sm font-serif font-bold text-brand-charcoal ml-2">
            {baseDate.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
          </span>
        </div>

        {/* Filters */}
        <div className="flex items-center gap-3">
          {/* City Filter */}
          <select
            value={filterCity}
            onChange={(e) => setFilterCity(e.target.value)}
            className="px-3 py-1.5 min-h-[40px] rounded-lg border border-brand-stone bg-white text-xs font-semibold text-brand-charcoal focus:outline-none cursor-pointer"
          >
            <option value="all">All Hostaway Listings ({properties.length})</option>
            <option value="agadir">Agadir</option>
            <option value="tamraght">Tamraght / Taghazout</option>
            <option value="anza">Anza</option>
            <option value="tiznit">Tiznit</option>
          </select>

          {/* Quick Search by Name or Hostaway ID */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-brand-taupe" />
            <input
              type="text"
              placeholder="Listing name or Hostaway #ID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 pr-3 py-1.5 min-h-[40px] rounded-lg border border-brand-stone bg-white text-xs text-brand-charcoal focus:outline-none w-44 sm:w-56"
            />
          </div>
        </div>

        {/* Legend */}
        <div className="hidden xl:flex items-center gap-4 text-[11px] text-brand-taupe">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-emerald-600"></span>
            <span>Website (CMI)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-amber-600"></span>
            <span>Cash / Direct</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-rose-500"></span>
            <span>Airbnb</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-blue-600"></span>
            <span>Booking.com</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-slate-400"></span>
            <span>Blocked</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-amber-500"></span>
            <span>Maintenance</span>
          </div>
        </div>
      </div>

      {/* Scrollable Timeline Grid Container */}
      <div className="overflow-x-auto relative max-h-[72vh]">
        <table className="w-full border-collapse text-left select-none">
          {/* Header Row: Sticky Property Column + Date Cells */}
          <thead>
            <tr className="bg-brand-charcoal text-brand-ivory text-xs border-b border-brand-stone/40">
              <th className="sticky left-0 z-20 bg-brand-charcoal p-3.5 min-w-[260px] max-w-[260px] font-serif font-bold tracking-wider shadow-sm">
                Hostaway Listing ({filteredProperties.length})
              </th>
              {days.map((d) => (
                <th
                  key={d.dateStr}
                  className={`p-2 text-center min-w-[52px] border-r border-brand-stone/20 ${
                    d.isToday ? "bg-brand-gold text-brand-black font-extrabold" : ""
                  }`}
                >
                  <div className="text-[10px] uppercase opacity-75">{d.dayName}</div>
                  <div className="text-xs font-bold font-sans">{d.dayNum}</div>
                </th>
              ))}
            </tr>
          </thead>

          {/* Property Rows */}
          <tbody className="divide-y divide-brand-stone/60">
            {filteredProperties.map((prop) => (
              <tr key={prop.id} className="hover:bg-brand-stoneLight/30 transition-colors">
                {/* Sticky Property Name & Hostaway ID Cell */}
                <td className="sticky left-0 z-10 bg-white p-2.5 min-w-[260px] max-w-[260px] border-r border-brand-stone shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={prop.heroImageUrl}
                        alt=""
                        className="w-9 h-9 rounded-lg object-cover shrink-0 border border-brand-stone/60"
                      />
                      <div className="min-w-0">
                        <div
                          className="text-xs font-bold text-brand-charcoal truncate"
                          title={prop.name}
                        >
                          {prop.name}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-brand-ivory border border-brand-stone text-[9px] font-mono font-bold text-brand-charcoal">
                            <Link2 className="w-2.5 h-2.5 text-brand-bronze" />#{prop.id}
                          </span>
                          <span className="text-[10px] text-brand-bronze font-semibold truncate">
                            {prop.city} • {prop.basePriceMad} MAD
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Per-listing calendar & sync actions */}
                    <div className="flex items-center gap-1 shrink-0">
                      {onSelectPropertyMonth && (
                        <button
                          type="button"
                          onClick={() => onSelectPropertyMonth(prop.id)}
                          title="Open Month Calendar for this Hostaway listing"
                          className="p-1.5 rounded-md hover:bg-brand-stoneLight text-brand-taupe hover:text-brand-charcoal transition-colors"
                        >
                          <CalendarIcon className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {onSyncListing && (
                        <button
                          type="button"
                          onClick={() => onSyncListing(prop.id)}
                          title={`Sync Hostaway Listing #${prop.id} calendar`}
                          className="p-1.5 rounded-md hover:bg-brand-stoneLight text-brand-taupe hover:text-brand-bronze transition-colors"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <Link
                        href={`/properties/${prop.id}`}
                        title="View Public Listing Page"
                        className="p-1.5 rounded-md hover:bg-brand-stoneLight text-brand-taupe hover:text-brand-charcoal transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                </td>

                {/* Date Grid Cells */}
                {days.map((d) => {
                  const key = `${prop.id}:${d.dateStr}`;
                  const day = calendarMap.get(key);
                  const overlappingRes = reservationByPropDateMap.get(key);

                  const status = overlappingRes ? "reserved" : day?.status || "available";
                  const isReserved = status === "reserved";
                  const isBlocked = status === "blocked";
                  const isMaint = status === "maintenance";

                  let cellBg = "bg-white hover:bg-brand-ivory cursor-pointer";
                  let content = (
                    <span className="text-[10px] text-brand-taupe/85 tabular-nums font-mono">
                      {day?.priceMad || prop.basePriceMad}
                    </span>
                  );

                  if (isReserved) {
                    const channel =
                      overlappingRes?.channelName || day?.channelName || "airbnbOfficial";
                    const guestFullName = overlappingRes
                      ? `${overlappingRes.guestFirstName} ${overlappingRes.guestLastName}`.trim()
                      : day?.guestName || "Booked";
                    const isWebsiteDirect = channel === "direct" && !overlappingRes?.id.startsWith("HA-");
                    const isCashDirect = channel === "manual" || channel === "cash" || (channel === "direct" && !!overlappingRes?.id.startsWith("HA-"));
                    const isBdc = channel === "bookingcom";

                    cellBg = isWebsiteDirect
                      ? "bg-emerald-600 text-white font-semibold cursor-pointer"
                      : isCashDirect
                      ? "bg-amber-600 text-white font-semibold cursor-pointer"
                      : isBdc
                      ? "bg-blue-600 text-white font-semibold cursor-pointer"
                      : "bg-rose-500 text-white font-semibold cursor-pointer";

                    content = (
                      <div
                        className="text-[9px] truncate px-0.5 leading-tight"
                        title={`${guestFullName} (${channel})`}
                      >
                        {guestFullName.split(" ")[0] || "Booked"}
                      </div>
                    );
                  } else if (isBlocked) {
                    cellBg = "bg-slate-300 text-slate-800 cursor-pointer";
                    content = <Lock className="w-3 h-3 mx-auto" />;
                  } else if (isMaint) {
                    cellBg = "bg-amber-200 text-amber-900 cursor-pointer";
                    content = <Wrench className="w-3 h-3 mx-auto" />;
                  }

                  return (
                    <td
                      key={d.dateStr}
                      onClick={() => handleCellClick(prop, d.dateStr, day, overlappingRes)}
                      className={`p-1 text-center min-w-[52px] h-12 border-r border-brand-stone/40 transition-colors ${cellBg}`}
                    >
                      <div className="h-full flex items-center justify-center">{content}</div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Date Range & Price Editor Modal Linked to Hostaway Listing */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-brand-stone space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-brand-stone">
              <div>
                <h3 className="font-serif text-lg font-bold text-brand-charcoal">
                  Edit Hostaway Listing Calendar
                </h3>
                {selectedProperty && (
                  <p className="text-xs text-brand-bronze font-semibold mt-0.5">
                    {selectedProperty.name} • Hostaway #{selectedProperty.id}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full hover:bg-brand-stoneLight"
                aria-label="Close editor"
              >
                <X className="w-5 h-5 text-brand-charcoal" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-brand-taupe mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={selectionRange?.start || ""}
                    onClick={(e) => {
                      try {
                        e.currentTarget.showPicker();
                      } catch {}
                    }}
                    onChange={(e) =>
                      setSelectionRange((prev) => (prev ? { ...prev, start: e.target.value } : null))
                    }
                    className="w-full min-h-[42px] px-3 border border-brand-stone rounded-xl font-semibold cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-brand-taupe mb-1">
                    End Date
                  </label>
                  <input
                    type="date"
                    value={selectionRange?.end || ""}
                    onClick={(e) => {
                      try {
                        e.currentTarget.showPicker();
                      } catch {}
                    }}
                    onChange={(e) =>
                      setSelectionRange((prev) => (prev ? { ...prev, end: e.target.value } : null))
                    }
                    className="w-full min-h-[42px] px-3 border border-brand-stone rounded-xl font-semibold cursor-pointer"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-brand-taupe mb-1">
                  Availability Status
                </label>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value as any)}
                  className="w-full min-h-[42px] px-3 border border-brand-stone rounded-xl font-semibold text-brand-charcoal bg-white"
                >
                  <option value="available">Available for Booking</option>
                  <option value="blocked">Blocked (Owner / Personal)</option>
                  <option value="maintenance">Maintenance Block</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-brand-taupe mb-1">
                  Nightly Rate (MAD)
                </label>
                <input
                  type="number"
                  value={newPrice}
                  onChange={(e) => setNewPrice(Number(e.target.value))}
                  className="w-full min-h-[42px] px-3 border border-brand-stone rounded-xl font-semibold text-brand-charcoal"
                />
              </div>

              <div className="p-3 rounded-xl bg-brand-ivory text-brand-taupe text-[11px] flex items-start gap-2">
                <Link2 className="w-4 h-4 text-brand-bronze shrink-0 mt-0.5" />
                <span>
                  Saving updates both <strong>Supabase</strong> and{" "}
                  <strong>Hostaway Listing #{selectedPropertyId}</strong> via the Hostaway Calendar API.
                </span>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="px-4 py-2 min-h-[42px] rounded-xl border border-brand-stone text-xs font-semibold text-brand-charcoal hover:bg-brand-stoneLight"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                disabled={isSaving}
                className="btn-luxe-bronze px-5 h-[42px] min-h-[42px] rounded-xl text-xs disabled:opacity-50"
              >
                {isSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                <span>{isSaving ? "Syncing Hostaway..." : "Save & Sync Hostaway"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
