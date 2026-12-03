"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { Property } from "@/lib/hostaway/mockData";
import { CalendarDay, Reservation } from "@/lib/store/database";
import {
  ChevronLeft,
  ChevronRight,
  Calendar,
  List,
  Clock,
  Lock,
  RefreshCw,
  Link2,
  ExternalLink,
  Check,
  X,
} from "lucide-react";

interface SinglePropertyMonthProps {
  properties: Property[];
  calendarDays: CalendarDay[];
  reservations: Reservation[];
  initialPropertyId?: string;
  onSelectReservation: (res: Reservation) => void;
  onUpdateDays?: (propertyId: string, dates: string[], updates: any) => Promise<void>;
  onSyncListing?: (listingId: string) => void;
}

export function SinglePropertyMonth({
  properties,
  calendarDays,
  reservations,
  initialPropertyId,
  onSelectReservation,
  onUpdateDays,
  onSyncListing,
}: SinglePropertyMonthProps) {
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>(
    initialPropertyId || properties[0]?.id || ""
  );
  const [viewMode, setViewMode] = useState<"month" | "agenda">("month");
  const [currentMonthDate, setCurrentMonthDate] = useState<Date>(new Date());

  // Edit day modal state
  const [editingDateStr, setEditingDateStr] = useState<string | null>(null);
  const [editPrice, setEditPrice] = useState<number>(900);
  const [editStatus, setEditStatus] = useState<"available" | "blocked" | "maintenance">("available");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (initialPropertyId) {
      setSelectedPropertyId(initialPropertyId);
    } else if (!selectedPropertyId && properties.length > 0) {
      setSelectedPropertyId(properties[0].id);
    }
  }, [initialPropertyId, properties, selectedPropertyId]);

  const activeProp = properties.find((p) => p.id === selectedPropertyId) || properties[0];

  // Fast map of CalendarDay for active property
  const dayMap = useMemo(() => {
    const map = new Map<string, CalendarDay>();
    if (!activeProp) return map;
    calendarDays
      .filter((d) => d.propertyId === activeProp.id)
      .forEach((d) => map.set(d.date, d));
    return map;
  }, [calendarDays, activeProp]);

  const resMap = useMemo(() => {
    const map = new Map<string, Reservation>();
    reservations.forEach((r) => map.set(r.id, r));
    return map;
  }, [reservations]);

  // Map dateStr -> Reservation for active property
  const resByDateMap = useMemo(() => {
    const map = new Map<string, Reservation>();
    if (!activeProp) return map;
    reservations
      .filter((r) => r.propertyId === activeProp.id && r.bookingStatus !== "cancelled")
      .forEach((r) => {
        const start = new Date(r.checkInDate);
        const end = new Date(r.checkOutDate);
        for (let d = new Date(start); d < end; d.setDate(d.getDate() + 1)) {
          map.set(d.toISOString().split("T")[0], r);
        }
      });
    return map;
  }, [reservations, activeProp]);

  // Generate full month calendar grid (leading blanks + days of month)
  const monthGrid = useMemo(() => {
    const year = currentMonthDate.getFullYear();
    const month = currentMonthDate.getMonth();
    const firstDayOfMonth = new Date(year, month, 1);
    const lastDayOfMonth = new Date(year, month + 1, 0);
    const startWeekday = firstDayOfMonth.getDay(); // 0 (Sun) - 6 (Sat)
    const daysInMonth = lastDayOfMonth.getDate();

    const cells: { dateStr: string | null; dayNum: number | null }[] = [];
    for (let i = 0; i < startWeekday; i++) {
      cells.push({ dateStr: null, dayNum: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dateObj = new Date(Date.UTC(year, month, d));
      const dateStr = dateObj.toISOString().split("T")[0];
      cells.push({ dateStr, dayNum: d });
    }
    return cells;
  }, [currentMonthDate]);

  // Upcoming agenda events for active property
  const todayStr = new Date().toISOString().split("T")[0];
  const upcomingReservations = reservations
    .filter((r) => r.propertyId === activeProp?.id && r.checkOutDate >= todayStr)
    .sort((a, b) => a.checkInDate.localeCompare(b.checkInDate));

  const handlePrevMonth = () => {
    setCurrentMonthDate(
      new Date(currentMonthDate.getFullYear(), currentMonthDate.getMonth() - 1, 1)
    );
  };

  const handleNextMonth = () => {
    setCurrentMonthDate(
      new Date(currentMonthDate.getFullYear(), currentMonthDate.getMonth() + 1, 1)
    );
  };

  const handleDayClick = (dateStr: string) => {
    const overlappingRes = resByDateMap.get(dateStr);
    if (overlappingRes) {
      onSelectReservation(overlappingRes);
      return;
    }

    const day = dayMap.get(dateStr);
    if (day?.reservationId) {
      const res = resMap.get(day.reservationId);
      if (res) {
        onSelectReservation(res);
        return;
      }
    }

    if (!onUpdateDays || !activeProp) return;
    setEditingDateStr(dateStr);
    setEditPrice(day?.priceMad || activeProp.basePriceMad || 900);
    setEditStatus(
      day?.status === "blocked"
        ? "blocked"
        : day?.status === "maintenance"
        ? "maintenance"
        : "available"
    );
  };

  const handleSaveDay = async () => {
    if (!editingDateStr || !activeProp || !onUpdateDays) return;
    setIsSaving(true);
    try {
      await onUpdateDays(activeProp.id, [editingDateStr], {
        status: editStatus,
        isAvailable: editStatus === "available",
        priceMad: Number(editPrice),
      });
      setEditingDateStr(null);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="w-full bg-white rounded-2xl border border-brand-stone p-4 sm:p-6 space-y-5">
      {/* Property Switcher, Hostaway Badge & View Switcher */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4 pb-4 border-b border-brand-stone/60">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <select
            value={activeProp?.id || ""}
            onChange={(e) => setSelectedPropertyId(e.target.value)}
            className="w-full sm:w-96 min-h-[44px] px-3.5 border border-brand-stone rounded-xl text-xs font-bold text-brand-charcoal bg-brand-ivory cursor-pointer focus:outline-none"
          >
            {properties.map((p) => (
              <option key={p.id} value={p.id}>
                #{p.id} — {p.name} ({p.city} • {p.basePriceMad} MAD)
              </option>
            ))}
          </select>

          {activeProp && (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-brand-ivory border border-brand-stone text-[11px] font-mono font-bold text-brand-charcoal">
                <Link2 className="w-3.5 h-3.5 text-brand-bronze" />
                Hostaway #{activeProp.id}
              </span>
              {onSyncListing && (
                <button
                  type="button"
                  onClick={() => onSyncListing(activeProp.id)}
                  className="px-3 py-1.5 min-h-[38px] rounded-lg border border-brand-stone bg-white hover:bg-brand-stoneLight text-xs font-semibold text-brand-charcoal flex items-center gap-1.5 transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-brand-bronze" />
                  <span>Sync Listing</span>
                </button>
              )}
              <Link
                href={`/properties/${activeProp.id}`}
                className="px-3 py-1.5 min-h-[38px] rounded-lg border border-brand-stone bg-white hover:bg-brand-stoneLight text-xs font-semibold text-brand-charcoal flex items-center gap-1.5 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5 text-brand-taupe" />
                <span>View Listing</span>
              </Link>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 bg-brand-ivory p-1 rounded-xl border border-brand-stone/60 self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setViewMode("month")}
            className={`px-3.5 py-1.5 min-h-[38px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              viewMode === "month" ? "bg-white text-brand-charcoal shadow-xs" : "text-brand-taupe"
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Month Calendar</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("agenda")}
            className={`px-3.5 py-1.5 min-h-[38px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              viewMode === "agenda" ? "bg-white text-brand-charcoal shadow-xs" : "text-brand-taupe"
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>Reservations ({upcomingReservations.length})</span>
          </button>
        </div>
      </div>

      {/* Agenda Mode */}
      {viewMode === "agenda" ? (
        <div className="space-y-3 pt-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-brand-taupe">
            Upcoming Hostaway & Direct Stays ({upcomingReservations.length})
          </div>
          {upcomingReservations.length === 0 ? (
            <div className="text-center py-8 text-xs text-brand-taupe border border-dashed border-brand-stone rounded-xl">
              No upcoming reservations for Hostaway Listing #{activeProp?.id}. All dates are available.
            </div>
          ) : (
            upcomingReservations.map((res) => (
              <div
                key={res.id}
                onClick={() => onSelectReservation(res)}
                className="p-4 rounded-xl border border-brand-stone/70 bg-brand-ivory/30 hover:bg-brand-ivory cursor-pointer transition-colors flex items-center justify-between"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-brand-charcoal">
                      {res.guestFirstName} {res.guestLastName}
                    </span>
                    <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                      {res.channelName}
                    </span>
                  </div>
                  <div className="text-xs text-brand-taupe mt-1 flex items-center gap-2">
                    <Clock className="w-3 h-3 text-brand-bronze" />
                    <span>
                      {res.checkInDate} → {res.checkOutDate} ({res.numberOfNights} nights)
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-bold text-brand-bronze">{res.totalPriceMad} MAD</div>
                  <div className="text-[10px] text-brand-taupe capitalize">{res.paymentStatus}</div>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        /* Month Grid Mode */
        <div className="space-y-4">
          {/* Month Navigation Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="p-2 rounded-lg border border-brand-stone hover:bg-brand-stoneLight text-brand-charcoal"
                aria-label="Previous Month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-serif text-base sm:text-lg font-bold text-brand-charcoal min-w-[160px] text-center">
                {currentMonthDate.toLocaleDateString("en-US", {
                  month: "long",
                  year: "numeric",
                })}
              </span>
              <button
                type="button"
                onClick={handleNextMonth}
                className="p-2 rounded-lg border border-brand-stone hover:bg-brand-stoneLight text-brand-charcoal"
                aria-label="Next Month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs text-brand-taupe hidden sm:block">
              Click any date cell to edit nightly rate or block dates on Hostaway #{activeProp?.id}
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center text-[10px] font-bold text-brand-taupe uppercase tracking-wider">
            <span>Sun</span>
            <span>Mon</span>
            <span>Tue</span>
            <span>Wed</span>
            <span>Thu</span>
            <span>Fri</span>
            <span>Sat</span>
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {monthGrid.map((cell, idx) => {
              if (!cell.dateStr || !cell.dayNum) {
                return (
                  <div
                    key={`blank-${idx}`}
                    className="min-h-[74px] sm:min-h-[88px] rounded-xl bg-brand-ivory/20 border border-transparent"
                  />
                );
              }

              const day = dayMap.get(cell.dateStr);
              const overlappingRes = resByDateMap.get(cell.dateStr);
              const isReserved = !!overlappingRes || day?.status === "reserved";
              const isBlocked = !isReserved && day?.status === "blocked";
              const isMaint = !isReserved && day?.status === "maintenance";
              const price = day?.priceMad || activeProp?.basePriceMad || 900;
              const isToday = cell.dateStr === todayStr;

              const guestLabel = overlappingRes
                ? `${overlappingRes.guestFirstName} ${overlappingRes.guestLastName}`.trim()
                : day?.guestName || "Booked";

              return (
                <div
                  key={cell.dateStr}
                  onClick={() => handleDayClick(cell.dateStr!)}
                  className={`min-h-[74px] sm:min-h-[88px] p-2 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                    isReserved
                      ? "bg-rose-50 border-rose-300 text-rose-900 font-semibold hover:bg-rose-100"
                      : isBlocked
                      ? "bg-slate-100 border-slate-300 text-slate-700"
                      : isMaint
                      ? "bg-amber-50 border-amber-300 text-amber-900"
                      : isToday
                      ? "bg-brand-ivory border-brand-gold ring-1 ring-brand-gold text-brand-charcoal"
                      : "bg-white border-brand-stone/80 hover:border-brand-bronze hover:bg-brand-ivory/40 text-brand-charcoal"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">{cell.dayNum}</span>
                    {isBlocked && <Lock className="w-3 h-3 text-slate-500" />}
                  </div>

                  {isReserved ? (
                    <div className="text-[10px] leading-tight truncate font-bold text-rose-800">
                      {guestLabel}
                    </div>
                  ) : isBlocked ? (
                    <div className="text-[10px] font-semibold text-slate-600">Blocked</div>
                  ) : (
                    <div className="text-[11px] font-mono font-semibold text-brand-bronze tabular-nums">
                      {price} MAD
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Single Day Edit Modal */}
      {editingDateStr && activeProp && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-brand-stone space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-brand-stone">
              <div>
                <h3 className="font-serif text-base font-bold text-brand-charcoal">
                  Update {editingDateStr}
                </h3>
                <p className="text-xs text-brand-bronze font-semibold">
                  Hostaway #{activeProp.id} • {activeProp.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingDateStr(null)}
                className="p-1.5 rounded-full hover:bg-brand-stoneLight"
              >
                <X className="w-4 h-4 text-brand-charcoal" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[10px] font-bold uppercase text-brand-taupe mb-1">
                  Availability Status
                </label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as any)}
                  className="w-full min-h-[42px] px-3 border border-brand-stone rounded-xl font-semibold text-brand-charcoal bg-white"
                >
                  <option value="available">Available</option>
                  <option value="blocked">Blocked</option>
                  <option value="maintenance">Maintenance</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-brand-taupe mb-1">
                  Nightly Rate (MAD)
                </label>
                <input
                  type="number"
                  value={editPrice}
                  onChange={(e) => setEditPrice(Number(e.target.value))}
                  className="w-full min-h-[42px] px-3 border border-brand-stone rounded-xl font-semibold text-brand-charcoal"
                />
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingDateStr(null)}
                className="px-4 py-2 min-h-[40px] rounded-xl border border-brand-stone text-xs font-semibold text-brand-charcoal"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveDay}
                disabled={isSaving}
                className="btn-luxe-bronze px-4 h-[40px] min-h-[40px] rounded-xl text-xs"
              >
                {isSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                <span>Save & Sync</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
