"use client";

import React, { useState, useEffect, useCallback } from "react";
import { MultiPropertyTimeline } from "@/components/admin/MultiPropertyTimeline";
import { SinglePropertyMonth } from "@/components/admin/SinglePropertyMonth";
import { ReservationDetailSheet } from "@/components/admin/ReservationDetailSheet";
import { useSupabaseProperties } from "@/lib/supabase/useProperties";
import { db, CalendarDay, Reservation } from "@/lib/store/database";
import {
  CalendarDays,
  LayoutGrid,
  RefreshCw,
  ShieldCheck,
  CheckCircle2,
  Link2,
} from "lucide-react";

export default function AdminCalendarPage() {
  const { properties } = useSupabaseProperties();
  const [calendarDays, setCalendarDays] = useState<CalendarDay[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [selectedRes, setSelectedRes] = useState<Reservation | null>(null);
  const [activeLayout, setActiveLayout] = useState<"timeline" | "single">("timeline");
  const [focusedPropertyId, setFocusedPropertyId] = useState<string>("");

  const [isSyncingHostaway, setIsSyncingHostaway] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncBanner, setSyncBanner] = useState<string | null>(null);

  const loadCalendarState = useCallback(() => {
    setCalendarDays(db.getAllCalendarDays("2020-01-01", "2030-12-31"));
    setReservations(db.getAllReservations());
  }, []);

  const handleSyncWithHostaway = useCallback(
    async (specificListingId?: string, silent = false) => {
      setIsSyncingHostaway(true);
      if (!silent) setSyncBanner(null);
      try {
        const qs = specificListingId
          ? `?sync=1&listingId=${encodeURIComponent(specificListingId)}`
          : `?sync=1`;
        const res = await fetch(`/api/hostaway/calendar${qs}`, { cache: "no-store" });
        const data = await res.json();
        if (Array.isArray(data.calendarDays)) {
          setCalendarDays(data.calendarDays);
        }
        if (Array.isArray(data.reservations)) {
          setReservations(data.reservations);
        }
        if (data.lastSync) {
          setLastSyncedAt(data.lastSync);
        } else {
          setLastSyncedAt(new Date().toISOString());
        }
        if (!silent) {
          setSyncBanner(
            specificListingId
              ? `Live synced Hostaway Listing #${specificListingId} calendar & rates with Hostaway API & Supabase.`
              : `Live synced all ${properties.length || 20} Hostaway listings (Account #151810) with Hostaway API.`
          );
          setTimeout(() => setSyncBanner(null), 5000);
        }
      } catch (err) {
        console.error("Failed to sync Hostaway calendar:", err);
      } finally {
        setIsSyncingHostaway(false);
      }
    },
    [properties.length]
  );

  useEffect(() => {
    loadCalendarState();
    const unsub = db.subscribe(loadCalendarState);

    // Immediately pull live Hostaway calendar & reservations on mount
    handleSyncWithHostaway(undefined, true);

    // Background live sync every 60 seconds
    const interval = setInterval(() => {
      handleSyncWithHostaway(undefined, true);
    }, 60000);

    return () => {
      unsub();
      clearInterval(interval);
    };
  }, [loadCalendarState, handleSyncWithHostaway]);

  const handleUpdateDays = async (propertyId: string, dates: string[], updates: any) => {
    // Optimistic local + Supabase update
    db.updateCalendarDays(propertyId, dates, updates);
    loadCalendarState();

    // Two-way push to Hostaway API + Supabase via /api/hostaway/calendar
    try {
      const res = await fetch("/api/hostaway/calendar", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          propertyId,
          dates,
          ...updates,
        }),
      });
      const data = await res.json();
      if (data.lastSync) setLastSyncedAt(data.lastSync);
      const prop = properties.find((p) => p.id === propertyId);
      setSyncBanner(
        `Updated ${dates.length} day(s) for ${prop?.name || `Listing #${propertyId}`} ${
          data.hostawaySynced ? "and pushed live to Hostaway API (#151810)" : "in Supabase"
        }.`
      );
      setTimeout(() => setSyncBanner(null), 5000);
    } catch (err) {
      console.error("Error pushing calendar update to Hostaway:", err);
    }
  };

  const handleOpenSinglePropertyCalendar = (propertyId: string) => {
    setFocusedPropertyId(propertyId);
    setActiveLayout("single");
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Top Header */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-brand-charcoal">
              Operations Calendar
            </h1>
            <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>
                Hostaway #151810 Live ({properties.length || 20} Listings
                {lastSyncedAt
                  ? ` • Synced ${new Date(lastSyncedAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}`
                  : ""}
                )
              </span>
            </span>
          </div>
          <p className="text-xs text-brand-taupe mt-1">
            Real-time two-way sync with your 20 Hostaway listings — manage nightly MAD rates, blocks, Airbnb/Booking.com stays, and direct CMI holds.
          </p>
        </div>

        {/* Actions: Live Hostaway Sync + View Switcher */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => handleSyncWithHostaway(undefined, false)}
            disabled={isSyncingHostaway}
            className="btn-luxe-secondary px-4 h-[42px] min-h-[42px] rounded-full text-xs disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-brand-bronze ${isSyncingHostaway ? "animate-spin" : ""}`} />
            <span>{isSyncingHostaway ? "Syncing Hostaway Live..." : "Sync Hostaway Calendars"}</span>
          </button>

          {/* View Switcher Pill */}
          <div className="flex items-center bg-brand-stoneLight p-1 rounded-full border border-brand-stone">
            <button
              type="button"
              onClick={() => setActiveLayout("timeline")}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 min-h-[36px] rounded-full text-xs font-semibold transition-colors ${
                activeLayout === "timeline"
                  ? "bg-brand-charcoal text-brand-gold shadow-sm"
                  : "text-brand-taupe hover:text-brand-charcoal"
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Multi-Property Timeline</span>
              <span className="sm:hidden">Timeline</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveLayout("single")}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 min-h-[36px] rounded-full text-xs font-semibold transition-colors ${
                activeLayout === "single"
                  ? "bg-brand-charcoal text-brand-gold shadow-sm"
                  : "text-brand-taupe hover:text-brand-charcoal"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Single Listing Month</span>
              <span className="sm:hidden">Single Listing</span>
            </button>
          </div>
        </div>
      </div>

      {/* Sync Confirmation Banner */}
      {syncBanner && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center justify-between gap-2 animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{syncBanner}</span>
          </div>
          <span className="text-[10px] uppercase tracking-wider text-emerald-700 font-bold flex items-center gap-1">
            <Link2 className="w-3 h-3" />
            Hostaway API v1 Live
          </span>
        </div>
      )}

      {/* Main View Area */}
      {activeLayout === "timeline" ? (
        <MultiPropertyTimeline
          properties={properties}
          calendarDays={calendarDays}
          reservations={reservations}
          currentRole="admin"
          onSelectReservation={(res) => setSelectedRes(res)}
          onUpdateDays={handleUpdateDays}
          onSyncListing={(listingId) => handleSyncWithHostaway(listingId, false)}
          onSelectPropertyMonth={handleOpenSinglePropertyCalendar}
        />
      ) : (
        <SinglePropertyMonth
          properties={properties}
          calendarDays={calendarDays}
          reservations={reservations}
          initialPropertyId={focusedPropertyId}
          onSelectReservation={(res) => setSelectedRes(res)}
          onUpdateDays={handleUpdateDays}
          onSyncListing={(listingId) => handleSyncWithHostaway(listingId, false)}
        />
      )}

      {/* Reservation Details Sheet */}
      <ReservationDetailSheet
        reservation={selectedRes}
        isOpen={!!selectedRes}
        onClose={() => setSelectedRes(null)}
        currentRole="admin"
      />
    </div>
  );
}
