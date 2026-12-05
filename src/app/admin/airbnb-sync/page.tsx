"use client";

import React, { useState, useEffect, useMemo } from "react";
import { Property } from "@/lib/hostaway/mockData";
import { useSupabaseProperties } from "@/lib/supabase/useProperties";
import {
  Link2,
  RefreshCw,
  Copy,
  Check,
  Save,
  CheckCircle2,
  AlertCircle,
  Search,
  CalendarDays,
  ArrowLeftRight,
} from "lucide-react";

export default function AdminAirbnbSyncPage() {
  const { properties: liveProperties } = useSupabaseProperties();
  const [icalDrafts, setIcalDrafts] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [isSyncingAll, setIsSyncingAll] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://www.luxehaven.ma";

  useEffect(() => {
    const next: Record<string, string> = {};
    liveProperties.forEach((p) => {
      next[p.id] = p.airbnbIcalUrl || "";
    });
    setIcalDrafts(next);
  }, [liveProperties]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return liveProperties.filter((p) => {
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q) ||
        String(p.id).toLowerCase().includes(q)
      );
    });
  }, [liveProperties, search]);

  const linkedCount = useMemo(
    () => liveProperties.filter((p) => Boolean((icalDrafts[p.id] ?? p.airbnbIcalUrl)?.trim())).length,
    [liveProperties, icalDrafts]
  );

  const handleCopyExportUrl = (propertyId: string) => {
    const url = `${origin}/api/ical/${propertyId}.ics`;
    navigator.clipboard?.writeText(url);
    setCopiedId(propertyId);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleSaveUrl = async (prop: Property) => {
    setSavingId(prop.id);
    setFeedback(null);
    try {
      const airbnbIcalUrl = (icalDrafts[prop.id] || "").trim();
      const res = await fetch("/api/admin/listings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: prop.id,
          updates: { airbnbIcalUrl },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save Airbnb iCal URL");
      setFeedback({
        type: "success",
        text: `Saved Airbnb iCal URL for ${prop.name}. Click "Sync Now" to import Airbnb bookings.`,
      });
    } catch (err: any) {
      setFeedback({ type: "error", text: err.message });
    } finally {
      setSavingId(null);
    }
  };

  const handleSyncOne = async (prop: Property) => {
    setSyncingId(prop.id);
    setFeedback(null);
    try {
      const icsUrl = (icalDrafts[prop.id] || "").trim();
      const res = await fetch("/api/admin/airbnb-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ propertyId: prop.id, icsUrl }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to sync Airbnb calendar");
      setFeedback({
        type: "success",
        text: `${prop.name}: Synced ${data.result.eventsCount} Airbnb event(s) — ${data.result.blockedNights} night(s) blocked, ${data.result.releasedNights} released.`,
      });
    } catch (err: any) {
      setFeedback({ type: "error", text: err.message });
    } finally {
      setSyncingId(null);
    }
  };

  const handleSyncAll = async () => {
    setIsSyncingAll(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/airbnb-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to sync Airbnb calendars");
      const okCount = (data.results || []).filter((r: any) => r.ok).length;
      setFeedback({
        type: "success",
        text: `Synced ${okCount} linked Airbnb calendar(s) across your portfolio.`,
      });
    } catch (err: any) {
      setFeedback({ type: "error", text: err.message });
    } finally {
      setIsSyncingAll(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-3xl border border-brand-stone p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-brand-bronze mb-1">
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>Direct Two-Way Calendar Sync (No Hostaway Required)</span>
          </div>
          <h1 className="font-serif text-2xl font-bold text-brand-charcoal">
            Direct Airbnb &harr; Luxe Haven iCal Sync
          </h1>
          <p className="text-xs text-brand-taupe mt-1 max-w-2xl">
            Link each apartment directly with Airbnb using standard iCalendar (.ics) feeds so bookings on Airbnb block your website dates and website bookings block Airbnb automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="text-xs font-semibold text-brand-charcoal bg-brand-ivory border border-brand-stone px-4 py-2.5 rounded-2xl">
            {linkedCount} / {liveProperties.length} Linked
          </div>
          <button
            type="button"
            onClick={handleSyncAll}
            disabled={isSyncingAll || linkedCount === 0}
            className="btn-luxe-primary px-5 h-[44px] min-h-[44px] rounded-full text-xs disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isSyncingAll ? "animate-spin" : ""}`} />
            <span>{isSyncingAll ? "Syncing All..." : "Sync All Linked Listings"}</span>
          </button>
        </div>
      </div>

      {/* 3-Step Guide */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="bg-white rounded-2xl border border-brand-stone p-4 space-y-1">
          <div className="font-bold text-brand-charcoal">1. Export Website &rarr; Airbnb</div>
          <p className="text-brand-taupe leading-relaxed">
            Copy each listing&apos;s <strong>Website Export (.ics)</strong> link below. In Airbnb, open <strong>Pricing &amp; availability &rarr; Calendar sync &rarr; Import calendar</strong> and paste it.
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-brand-stone p-4 space-y-1">
          <div className="font-bold text-brand-charcoal">2. Import Airbnb &rarr; Website</div>
          <p className="text-brand-taupe leading-relaxed">
            In Airbnb, click <strong>Export calendar</strong> to copy your Airbnb <code>.ics</code> link, paste it into the <strong>Airbnb iCal URL</strong> field below, and click <strong>Save</strong>.
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-brand-stone p-4 space-y-1">
          <div className="font-bold text-brand-charcoal">3. Sync &amp; Prevent Double-Bookings</div>
          <p className="text-brand-taupe leading-relaxed">
            Click <strong>Sync Now</strong> anytime to pull Airbnb reservations immediately (or automate with <code>/api/cron/airbnb-sync</code>).
          </p>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Search */}
      <div className="bg-white rounded-2xl border border-brand-stone p-3 flex items-center gap-2">
        <Search className="w-4 h-4 text-brand-taupe ml-2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search listing by name, city, or ID..."
          className="flex-1 text-xs py-1.5 focus:outline-none"
        />
      </div>

      {/* Listings Table / Cards */}
      <div className="space-y-3">
        {filtered.map((prop) => {
          const exportUrl = `${origin}/api/ical/${prop.id}.ics`;
          const draftUrl = icalDrafts[prop.id] ?? "";
          const isLinked = Boolean(draftUrl.trim());

          return (
            <div
              key={prop.id}
              className="bg-white rounded-2xl border border-brand-stone p-4 sm:p-5 shadow-xs space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={prop.heroImageUrl || prop.photos?.[0]?.url || ""}
                    alt={prop.name}
                    className="w-14 h-11 rounded-xl object-cover border border-brand-stone shrink-0 bg-brand-stoneLight"
                  />
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-brand-charcoal truncate">{prop.name}</div>
                    <div className="text-[11px] text-brand-taupe flex items-center gap-2">
                      <span>#{prop.id}</span>
                      <span>&bull;</span>
                      <span>{prop.city}</span>
                    </div>
                  </div>
                </div>

                <span
                  className={`self-start sm:self-center px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                    isLinked
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {isLinked ? "Airbnb Linked" : "Not Linked Yet"}
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
                {/* Website Export URL */}
                <div className="p-3 rounded-xl bg-brand-ivory/70 border border-brand-stone space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-brand-taupe flex items-center gap-1">
                    <CalendarDays className="w-3 h-3 text-brand-bronze" />
                    <span>Website Export (.ics) &mdash; Paste into Airbnb</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={exportUrl}
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white border border-brand-stone font-mono text-[11px] text-brand-charcoal"
                    />
                    <button
                      type="button"
                      onClick={() => handleCopyExportUrl(prop.id)}
                      className="px-3 py-1.5 rounded-lg bg-white border border-brand-stone hover:bg-brand-stoneLight font-semibold flex items-center gap-1 shrink-0"
                    >
                      {copiedId === prop.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span className="text-emerald-700">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-brand-bronze" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Airbnb Import URL */}
                <div className="p-3 rounded-xl bg-brand-ivory/70 border border-brand-stone space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-brand-taupe flex items-center gap-1">
                    <Link2 className="w-3 h-3 text-brand-bronze" />
                    <span>Airbnb Import (.ics) &mdash; Paste from Airbnb</span>
                  </div>
                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                    <input
                      type="url"
                      value={draftUrl}
                      onChange={(e) =>
                        setIcalDrafts((prev) => ({ ...prev, [prop.id]: e.target.value }))
                      }
                      placeholder="https://www.airbnb.com/calendar/ical/..."
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white border border-brand-stone font-mono text-[11px] focus:ring-2 focus:ring-brand-bronze focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveUrl(prop)}
                      disabled={savingId === prop.id}
                      className="px-3 py-1.5 rounded-lg bg-brand-charcoal text-brand-gold hover:bg-brand-bronze hover:text-white font-semibold flex items-center gap-1 shrink-0 disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{savingId === prop.id ? "Saving..." : "Save"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSyncOne(prop)}
                      disabled={syncingId === prop.id || !draftUrl.trim()}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center gap-1 shrink-0 disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${syncingId === prop.id ? "animate-spin" : ""}`} />
                      <span>{syncingId === prop.id ? "Syncing..." : "Sync Now"}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
