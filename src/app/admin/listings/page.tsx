"use client";

import React, { useState, useEffect } from "react";
import { Property, ListingSyncChange } from "@/lib/hostaway/mockData";
import { db } from "@/lib/store/database";
import {
  RefreshCw,
  CheckCircle2,
  Eye,
  EyeOff,
  Sparkles,
  ExternalLink,
  Edit,
  ShieldCheck,
  Search,
  Trash2,
  X,
  Wifi,
  Clock,
  KeyRound,
  BedDouble,
  Bath,
  Users,
  Image as ImageIcon,
  ChevronDown,
  ChevronUp,
  Check,
} from "lucide-react";

interface SyncReport {
  timestamp: string;
  propertiesCount: number;
  listedCount: number;
  unlistedCount: number;
  newlyAddedCount: number;
  updatedCount: number;
  reservationsSynced: number;
  calendarDaysSynced: number;
  listingChanges: ListingSyncChange[];
}

export default function AdminListingsPage() {
  const [properties, setProperties] = useState<Property[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "listed" | "unlisted">("all");
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncReport, setSyncReport] = useState<SyncReport | null>(null);
  const [showReportDetails, setShowReportDetails] = useState(true);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);

  // Listing Details / Edit Modal State
  const [inspectedListing, setInspectedListing] = useState<Property | null>(null);
  const [editForm, setEditForm] = useState<Partial<Property>>({});
  const [isSavingDetails, setIsSavingDetails] = useState(false);

  useEffect(() => {
    const syncState = () => setProperties([...db.getAllPropertiesAdmin()]);
    syncState();
    const unsub = db.subscribe(syncState);

    const pullLiveListings = () => {
      fetch("/api/hostaway/sync", { cache: "no-store" })
        .then((r) => r.json())
        .then((data) => {
          if (Array.isArray(data.properties) && data.properties.length > 0) {
            db.applySyncedProperties(data.properties);
          }
        })
        .catch(() => {});
    };

    pullLiveListings();
    const interval = setInterval(pullLiveListings, 30000);
    return () => {
      unsub();
      clearInterval(interval);
    };
  }, []);

  const persistListingUpdate = async (id: string, updates: Partial<Property>) => {
    const updated = db.updateProperty(id, updates);
    if (updated) {
      setProperties([...db.getAllPropertiesAdmin()]);
    }
    try {
      const res = await fetch("/api/admin/listings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, updates }),
      });
      const data = await res.json();
      if (Array.isArray(data.properties)) {
        db.applySyncedProperties(data.properties);
        setProperties(data.properties);
      }
    } catch {}
  };

  const handleTogglePublish = async (id: string) => {
    const prop = properties.find((p) => p.id === id);
    if (!prop) return;
    await persistListingUpdate(id, { isPublished: !prop.isPublished });
    setSyncMessage(
      `Listing #${id} (${prop.name}) is now ${!prop.isPublished ? "Listed (Published)" : "Unlisted (Hidden)"}.`
    );
    setTimeout(() => setSyncMessage(null), 5000);
  };

  const handleToggleFeatured = async (id: string) => {
    const prop = properties.find((p) => p.id === id);
    if (!prop) return;
    await persistListingUpdate(id, { isFeatured: !prop.isFeatured });
  };

  const openListingDetails = (prop: Property) => {
    setInspectedListing(prop);
    setEditForm({ ...prop });
  };

  const handleSaveListingDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectedListing) return;
    setIsSavingDetails(true);
    try {
      await persistListingUpdate(inspectedListing.id, {
        name: editForm.name,
        city: editForm.city,
        address: editForm.address,
        propertyType: editForm.propertyType,
        bedrooms: Number(editForm.bedrooms || 1),
        bathrooms: Number(editForm.bathrooms || 1),
        beds: Number(editForm.beds || 1),
        personCapacity: Number(editForm.personCapacity || 2),
        basePriceMad: Number(editForm.basePriceMad || 800),
        cleaningFeeMad: Number(editForm.cleaningFeeMad || 250),
        minStayNights: Number(editForm.minStayNights || 1),
        maxStayNights: Number(editForm.maxStayNights || 365),
        checkInTimeStart: editForm.checkInTimeStart,
        checkOutTime: editForm.checkOutTime,
        wifiSsid: editForm.wifiSsid,
        wifiPassword: editForm.wifiPassword,
        accessCode: editForm.accessCode,
        description: editForm.description,
        houseRules: editForm.houseRules,
        checkInInstructions: editForm.checkInInstructions,
        isPublished: editForm.isPublished,
        isFeatured: editForm.isFeatured,
      });
      setSyncMessage(`Saved updated details for Hostaway Listing #${inspectedListing.id}.`);
      setTimeout(() => setSyncMessage(null), 5000);
      setInspectedListing(null);
    } finally {
      setIsSavingDetails(false);
    }
  };

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleConfirmRemove = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setIsRemoving(true);
    try {
      const res = await fetch("/api/admin/listings", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Removal failed");
      const remaining: Property[] = Array.isArray(data.properties) ? data.properties : [];
      db.applySyncedProperties(remaining, true);
      setProperties(remaining);
      setSelectedIds(new Set());
      setConfirmOpen(false);
      setSyncMessage(
        `Removed ${data.removed.length} listing${data.removed.length > 1 ? "s" : ""} from your website.`
      );
      setTimeout(() => setSyncMessage(null), 6000);
    } catch (err: any) {
      setSyncMessage("Removal error: " + err.message);
      setConfirmOpen(false);
    } finally {
      setIsRemoving(false);
    }
  };

  const handleSyncHostaway = async () => {
    setIsSyncing(true);
    setSyncMessage(null);
    try {
      const res = await fetch("/api/hostaway/sync", { method: "POST" });
      const data = await res.json();
      if (Array.isArray(data.properties) && data.properties.length > 0) {
        db.applySyncedProperties(data.properties);
        setProperties(data.properties);
      }

      const listedCount =
        data.listedCount ??
        (Array.isArray(data.properties)
          ? data.properties.filter((p: Property) => p.isPublished).length
          : 0);
      const unlistedCount =
        data.unlistedCount ??
        (Array.isArray(data.properties) ? data.properties.length - listedCount : 0);

      setSyncReport({
        timestamp: data.lastSync || new Date().toISOString(),
        propertiesCount: data.propertiesCount || data.properties?.length || 0,
        listedCount,
        unlistedCount,
        newlyAddedCount: data.newlyAddedCount || 0,
        updatedCount: data.updatedCount || 0,
        reservationsSynced: data.reservationsSynced || 0,
        calendarDaysSynced: data.calendarDaysSynced || 0,
        listingChanges: Array.isArray(data.listingChanges) ? data.listingChanges : [],
      });
      setShowReportDetails(true);

      const parts: string[] = [
        `${data.propertiesCount || 20} total (${listedCount} Listed, ${unlistedCount} Unlisted)`,
      ];
      if (data.newlyAddedCount > 0) {
        parts.push(`+${data.newlyAddedCount} new`);
      }
      if (data.updatedCount > 0) {
        parts.push(`${data.updatedCount} updated`);
      }
      setSyncMessage(`Synced Hostaway Account #151810: ${parts.join(" • ")}.`);
    } catch (err: any) {
      setSyncMessage("Sync error: " + err.message);
    } finally {
      setIsSyncing(false);
    }
  };

  const listedTotal = properties.filter((p) => p.isPublished).length;
  const unlistedTotal = properties.length - listedTotal;

  const filtered = properties.filter((p) => {
    if (statusFilter === "listed" && !p.isPublished) return false;
    if (statusFilter === "unlisted" && p.isPublished) return false;
    if (
      search &&
      !p.name.toLowerCase().includes(search.toLowerCase()) &&
      !p.city.toLowerCase().includes(search.toLowerCase()) &&
      !p.id.toLowerCase().includes(search.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-brand-charcoal">
            Hostaway Listings & Distribution
          </h1>
          <p className="text-xs text-brand-taupe mt-1">
            Manage channel synchronization, publication status, and Luxe Haven copy overrides.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSyncHostaway}
          disabled={isSyncing}
          className="flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-brand-charcoal text-brand-gold hover:bg-brand-black transition-colors text-xs font-semibold shadow-xs disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${isSyncing ? "animate-spin" : ""}`} />
          <span>{isSyncing ? "Syncing Hostaway Details..." : "Import / Re-sync Hostaway"}</span>
        </button>
      </div>

      {/* Sync Status Banner */}
      <div className="bg-white rounded-2xl border border-brand-stone p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-brand-charcoal">Hostaway Account #151810</span>
              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                Connected
              </span>
              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-brand-ivory border border-brand-stone text-brand-charcoal">
                {listedTotal} Listed
              </span>
              {unlistedTotal > 0 && (
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                  {unlistedTotal} Unlisted
                </span>
              )}
            </div>
            <div className="text-[11px] text-brand-taupe mt-0.5">
              Authoritative for inventory details, listed/unlisted status, photos, base rates & calendar reservations.
            </div>
          </div>
        </div>

        {syncMessage && (
          <div className="text-xs font-semibold text-emerald-800 bg-emerald-50 px-3.5 py-2 rounded-xl border border-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{syncMessage}</span>
          </div>
        )}
      </div>

      {/* Live Hostaway Sync Report & Per-Listing Changes Log */}
      {syncReport && (
        <div className="bg-white rounded-2xl border-2 border-brand-gold/60 shadow-md overflow-hidden animate-in fade-in">
          <div className="p-4 sm:p-5 bg-brand-ivory/70 border-b border-brand-stone flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <h2 className="font-serif text-base font-bold text-brand-charcoal">
                  Hostaway Sync Report — All Listing Details & Publication Status
                </h2>
              </div>
              <p className="text-[11px] text-brand-taupe mt-0.5">
                Synced at {new Date(syncReport.timestamp).toLocaleTimeString()} • Checked titles, descriptions, bedrooms/bathrooms/beds, rates, photos, Wi-Fi/check-in rules, and Listed/Unlisted state.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-xs font-bold">
                {syncReport.listedCount} Listed
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-slate-200 text-slate-800 text-xs font-bold">
                {syncReport.unlistedCount} Unlisted
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 text-xs font-bold">
                {syncReport.updatedCount} Changed / Updated
              </span>
              {syncReport.newlyAddedCount > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-blue-100 text-blue-800 text-xs font-bold">
                  +{syncReport.newlyAddedCount} New
                </span>
              )}
              <button
                type="button"
                onClick={() => setShowReportDetails((prev) => !prev)}
                className="px-3 py-1.5 rounded-lg border border-brand-stone bg-white text-xs font-semibold text-brand-charcoal flex items-center gap-1 hover:bg-brand-stoneLight"
              >
                <span>{showReportDetails ? "Hide Details" : "Show All Listings"}</span>
                {showReportDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setSyncReport(null)}
                className="p-1.5 rounded-lg hover:bg-brand-stoneLight text-brand-taupe"
                title="Dismiss report"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {showReportDetails && (
            <div className="max-h-80 overflow-y-auto divide-y divide-brand-stone/60">
              {syncReport.listingChanges.map((item) => {
                const matchedProp = properties.find((p) => p.id === item.id);
                return (
                  <div
                    key={item.id}
                    className="p-3.5 px-5 hover:bg-brand-ivory/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-brand-charcoal text-brand-gold">
                          #{item.id}
                        </span>
                        <span className="font-bold text-brand-charcoal">{item.name}</span>
                        <span className="text-[11px] text-brand-bronze font-semibold">
                          ({item.city})
                        </span>
                        {item.isPublished ? (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase flex items-center gap-1">
                            <Eye className="w-3 h-3" />
                            Listed
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold uppercase flex items-center gap-1">
                            <EyeOff className="w-3 h-3" />
                            Unlisted
                          </span>
                        )}
                        {item.status === "updated" && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold uppercase">
                            Updated
                          </span>
                        )}
                        {item.status === "new" && (
                          <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-900 text-[10px] font-bold uppercase">
                            New Listing
                          </span>
                        )}
                      </div>
                      <ul className="text-[11px] text-brand-taupe space-y-0.5 pl-1">
                        {item.changes.map((chg, i) => (
                          <li key={i} className="flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-brand-bronze shrink-0" />
                            <span>{chg}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {matchedProp && (
                      <button
                        type="button"
                        onClick={() => openListingDetails(matchedProp)}
                        className="self-start sm:self-center shrink-0 px-3 py-1.5 rounded-lg border border-brand-stone bg-white hover:bg-brand-stoneLight text-xs font-semibold text-brand-charcoal flex items-center gap-1.5"
                      >
                        <Edit className="w-3.5 h-3.5 text-brand-bronze" />
                        <span>View / Edit Details</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Search + Status Filter + Selection Bar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative max-w-sm flex-1 min-w-[220px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-brand-taupe" />
          <input
            type="text"
            placeholder="Filter listing by name, city, or #ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 min-h-[44px] border border-brand-stone rounded-xl text-xs bg-white text-brand-charcoal focus:outline-none"
          />
        </div>

        {/* Status Filter Pills (All / Listed / Unlisted) */}
        <div className="flex items-center bg-white p-1 rounded-xl border border-brand-stone">
          {[
            { id: "all", label: `All (${properties.length})` },
            { id: "listed", label: `Listed (${listedTotal})` },
            { id: "unlisted", label: `Unlisted (${unlistedTotal})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id as any)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                statusFilter === tab.id
                  ? "bg-brand-charcoal text-brand-gold"
                  : "text-brand-taupe hover:text-brand-charcoal"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-2 text-xs font-semibold text-brand-charcoal cursor-pointer select-none">
          <input
            type="checkbox"
            checked={filtered.length > 0 && filtered.every((p) => selectedIds.has(p.id))}
            onChange={(e) =>
              setSelectedIds(e.target.checked ? new Set(filtered.map((p) => p.id)) : new Set())
            }
            className="w-4 h-4 accent-brand-bronze"
          />
          Select all ({filtered.length})
        </label>

        {selectedIds.size > 0 && (
          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            className="ml-auto flex items-center gap-2 px-4 py-2 min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-xs transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            <span>Remove selected ({selectedIds.size})</span>
          </button>
        )}
      </div>

      {/* Remove Confirmation Modal */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl p-6 shadow-2xl">
            <div className="flex items-start justify-between">
              <div className="w-11 h-11 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center">
                <Trash2 className="w-5 h-5" />
              </div>
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="p-2 rounded-full hover:bg-brand-stoneLight"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <h3 className="font-serif text-lg font-bold text-brand-charcoal mt-3">
              Remove {selectedIds.size} listing{selectedIds.size > 1 ? "s" : ""} from your website?
            </h3>
            <ul className="mt-2 text-xs text-brand-taupe max-h-32 overflow-y-auto list-disc pl-4 space-y-0.5">
              {properties
                .filter((p) => selectedIds.has(p.id))
                .map((p) => (
                  <li key={p.id}>{p.name}</li>
                ))}
            </ul>
            <p className="text-xs text-brand-taupe mt-3">
              They disappear from the public site. Clicking &ldquo;Import / Re-sync Hostaway&rdquo; will re-import them if they are still active in Hostaway.
            </p>
            <div className="flex gap-2 mt-5">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                disabled={isRemoving}
                className="flex-1 py-2.5 rounded-xl border border-brand-stone text-xs font-semibold text-brand-charcoal hover:bg-brand-stoneLight"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRemove}
                disabled={isRemoving}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                {isRemoving ? "Removing..." : "Yes, remove"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Listings Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filtered.map((prop) => (
          <div
            key={prop.id}
            className={`bg-white rounded-2xl border overflow-hidden shadow-xs flex flex-col justify-between transition-all ${
              selectedIds.has(prop.id)
                ? "border-rose-400 ring-2 ring-rose-200"
                : !prop.isPublished
                ? "border-slate-300 opacity-85"
                : "border-brand-stone"
            }`}
          >
            <div>
              <div className="relative aspect-[16/9] bg-brand-stoneLight overflow-hidden">
                <label className="absolute top-2 right-2 z-10 w-7 h-7 rounded-md bg-white/95 shadow flex items-center justify-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedIds.has(prop.id)}
                    onChange={() => toggleSelected(prop.id)}
                    className="w-4 h-4 accent-rose-600"
                    aria-label={`Select ${prop.name}`}
                  />
                </label>
                <img
                  src={prop.heroImageUrl}
                  alt=""
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-2 left-2 flex flex-wrap gap-1">
                  <span className="px-2 py-0.5 rounded-md bg-black/75 backdrop-blur-sm text-[10px] font-bold text-white uppercase">
                    ID: {prop.hostawayListingId}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-brand-gold text-brand-black text-[10px] font-bold uppercase">
                    {prop.city}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-white/90 text-brand-charcoal text-[10px] font-bold uppercase">
                    {prop.propertyType}
                  </span>
                </div>
                <div className="absolute bottom-2 left-2">
                  {prop.isPublished ? (
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-600/95 text-white text-[10px] font-bold uppercase tracking-wider shadow-xs">
                      ● Listed
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-800/95 text-slate-200 text-[10px] font-bold uppercase tracking-wider shadow-xs">
                      ○ Unlisted
                    </span>
                  )}
                </div>
              </div>

              <div className="p-4 space-y-2">
                <h3
                  className="font-serif text-base font-bold text-brand-charcoal line-clamp-1"
                  title={prop.name}
                >
                  {prop.name}
                </h3>
                <div className="text-xs text-brand-taupe flex items-center justify-between">
                  <span>
                    {prop.bedrooms} BR • {prop.bathrooms} Bath • {prop.beds} Bed • {prop.personCapacity} Guests
                  </span>
                  <span className="font-bold text-brand-charcoal font-sans">
                    {prop.basePriceMad} MAD/nt
                  </span>
                </div>
                <div className="text-[11px] text-brand-taupe flex flex-wrap items-center gap-x-2 gap-y-1 pt-1">
                  <span>
                    Photos: <strong>{prop.photos?.length || 1}</strong>
                  </span>
                  <span>•</span>
                  <span>
                    Cleaning: <strong>{prop.cleaningFeeMad} MAD</strong>
                  </span>
                  <span>•</span>
                  <span>
                    Min stay: <strong>{prop.minStayNights}n</strong>
                  </span>
                  <span>•</span>
                  <span>
                    Check-in: <strong>{prop.checkInTimeStart}</strong>
                  </span>
                </div>
              </div>
            </div>

            {/* Controls */}
            <div className="p-3.5 bg-brand-ivory/50 border-t border-brand-stone flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => handleTogglePublish(prop.id)}
                className={`flex-1 py-1.5 px-2.5 min-h-[38px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  prop.isPublished
                    ? "bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100"
                    : "bg-slate-100 text-slate-700 border border-slate-300 hover:bg-slate-200"
                }`}
                title="Toggle Listed / Unlisted status"
              >
                {prop.isPublished ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span>{prop.isPublished ? "Listed" : "Unlisted"}</span>
              </button>

              <button
                type="button"
                onClick={() => handleToggleFeatured(prop.id)}
                className={`py-1.5 px-2.5 min-h-[38px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-colors ${
                  prop.isFeatured
                    ? "bg-amber-100 text-amber-900 border border-amber-300"
                    : "bg-white text-brand-taupe border border-brand-stone hover:bg-brand-stoneLight"
                }`}
                title="Toggle Featured status on homepage"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{prop.isFeatured ? "Featured" : "Regular"}</span>
              </button>

              <button
                type="button"
                onClick={() => openListingDetails(prop)}
                className="py-1.5 px-2.5 min-h-[38px] rounded-lg border border-brand-stone bg-white hover:bg-brand-stoneLight flex items-center justify-center gap-1 text-xs font-semibold text-brand-charcoal"
                title="View & Edit Full Hostaway Listing Details"
              >
                <Edit className="w-3.5 h-3.5 text-brand-bronze" />
                <span>Details</span>
              </button>

              <a
                href={`/properties/${prop.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2 min-h-[38px] min-w-[38px] rounded-lg border border-brand-stone bg-white hover:bg-brand-stoneLight flex items-center justify-center text-brand-charcoal"
                title="Preview Public Page"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        ))}
      </div>

      {/* Full Hostaway Listing Details & Override Drawer/Modal */}
      {inspectedListing && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-end animate-in fade-in">
          <div className="w-full max-w-2xl bg-white h-full shadow-2xl flex flex-col justify-between overflow-y-auto animate-in slide-in-from-right duration-200">
            <div className="p-6 border-b border-brand-stone flex items-center justify-between sticky top-0 bg-white z-10">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-brand-charcoal text-brand-gold font-mono text-xs font-bold">
                    Hostaway #{inspectedListing.id}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      editForm.isPublished
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-200 text-slate-700"
                    }`}
                  >
                    {editForm.isPublished ? "Listed (Published)" : "Unlisted (Hidden)"}
                  </span>
                </div>
                <h3 className="font-serif text-lg font-bold text-brand-charcoal mt-1">
                  {inspectedListing.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectedListing(null)}
                className="p-2 rounded-full hover:bg-brand-stoneLight"
              >
                <X className="w-5 h-5 text-brand-charcoal" />
              </button>
            </div>

            <form onSubmit={handleSaveListingDetails} className="p-6 space-y-6 flex-1 text-xs">
              {/* Publication & Distribution Status */}
              <div className="p-4 rounded-2xl bg-brand-ivory border border-brand-stone flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="font-bold text-brand-charcoal">Listing Publication Status</div>
                  <div className="text-[11px] text-brand-taupe">
                    Control whether this Hostaway listing is Listed (visible to guests) or Unlisted (hidden).
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditForm((prev) => ({ ...prev, isPublished: true }))}
                    className={`px-3.5 py-2 rounded-xl font-bold flex items-center gap-1.5 border ${
                      editForm.isPublished
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-white text-brand-charcoal border-brand-stone"
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Listed</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditForm((prev) => ({ ...prev, isPublished: false }))}
                    className={`px-3.5 py-2 rounded-xl font-bold flex items-center gap-1.5 border ${
                      !editForm.isPublished
                        ? "bg-slate-800 text-white border-slate-800"
                        : "bg-white text-brand-charcoal border-brand-stone"
                    }`}
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>Unlisted</span>
                  </button>
                </div>
              </div>

              {/* Core Identity & Location */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-bold uppercase text-brand-taupe mb-1">
                    Listing Name
                  </label>
                  <input
                    type="text"
                    value={editForm.name || ""}
                    onChange={(e) => setEditForm((prev) => ({ ...prev, name: e.target.value }))}
                    className="w-full min-h-[42px] px-3.5 border border-brand-stone rounded-xl font-semibold text-brand-charcoal"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-brand-taupe mb-1">
                    Property Type
                  </label>
                  <select
                    value={editForm.propertyType || "Apartment"}
                    onChange={(e) => setEditForm((prev) => ({ ...prev, propertyType: e.target.value }))}
                    className="w-full min-h-[42px] px-3.5 border border-brand-stone rounded-xl font-semibold text-brand-charcoal bg-white"
                  >
                    <option value="Apartment">Apartment</option>
                    <option value="Studio">Studio</option>
                    <option value="Villa">Villa</option>
                    <option value="Penthouse">Penthouse</option>
                    <option value="Riad">Riad</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-brand-taupe mb-1">
                    City / Destination
                  </label>
                  <input
                    type="text"
                    value={editForm.city || ""}
                    onChange={(e) => setEditForm((prev) => ({ ...prev, city: e.target.value }))}
                    className="w-full min-h-[42px] px-3.5 border border-brand-stone rounded-xl font-semibold text-brand-charcoal"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-bold uppercase text-brand-taupe mb-1">
                    Address
                  </label>
                  <input
                    type="text"
                    value={editForm.address || ""}
                    onChange={(e) => setEditForm((prev) => ({ ...prev, address: e.target.value }))}
                    className="w-full min-h-[42px] px-3.5 border border-brand-stone rounded-xl font-semibold text-brand-charcoal"
                  />
                </div>
              </div>

              {/* Capacity, Bedrooms, Bathrooms, Beds */}
              <div>
                <div className="text-[10px] font-bold uppercase text-brand-taupe mb-2 flex items-center gap-1.5">
                  <BedDouble className="w-3.5 h-3.5 text-brand-bronze" />
                  <span>Capacity & Rooms (Synced from Hostaway)</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[10px] text-brand-taupe mb-1">Bedrooms</label>
                    <input
                      type="number"
                      min={0}
                      value={editForm.bedrooms ?? 1}
                      onChange={(e) =>
                        setEditForm((prev) => ({ ...prev, bedrooms: Number(e.target.value) }))
                      }
                      className="w-full min-h-[40px] px-3 border border-brand-stone rounded-xl font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-brand-taupe mb-1">Bathrooms</label>
                    <input
                      type="number"
                      min={1}
                      value={editForm.bathrooms ?? 1}
                      onChange={(e) =>
                        setEditForm((prev) => ({ ...prev, bathrooms: Number(e.target.value) }))
                      }
                      className="w-full min-h-[40px] px-3 border border-brand-stone rounded-xl font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-brand-taupe mb-1">Beds</label>
                    <input
                      type="number"
                      min={1}
                      value={editForm.beds ?? 1}
                      onChange={(e) =>
                        setEditForm((prev) => ({ ...prev, beds: Number(e.target.value) }))
                      }
                      className="w-full min-h-[40px] px-3 border border-brand-stone rounded-xl font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-brand-taupe mb-1">Max Guests</label>
                    <input
                      type="number"
                      min={1}
                      value={editForm.personCapacity ?? 2}
                      onChange={(e) =>
                        setEditForm((prev) => ({ ...prev, personCapacity: Number(e.target.value) }))
                      }
                      className="w-full min-h-[40px] px-3 border border-brand-stone rounded-xl font-bold"
                    />
                  </div>
                </div>
              </div>

              {/* Rates & Stay Rules */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-brand-taupe mb-1">
                    Base Rate (MAD)
                  </label>
                  <input
                    type="number"
                    value={editForm.basePriceMad ?? 800}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, basePriceMad: Number(e.target.value) }))
                    }
                    className="w-full min-h-[40px] px-3 border border-brand-stone rounded-xl font-bold text-brand-bronze"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-brand-taupe mb-1">
                    Cleaning Fee (MAD)
                  </label>
                  <input
                    type="number"
                    value={editForm.cleaningFeeMad ?? 250}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, cleaningFeeMad: Number(e.target.value) }))
                    }
                    className="w-full min-h-[40px] px-3 border border-brand-stone rounded-xl font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-brand-taupe mb-1">
                    Min Stay (Nights)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={editForm.minStayNights ?? 1}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, minStayNights: Number(e.target.value) }))
                    }
                    className="w-full min-h-[40px] px-3 border border-brand-stone rounded-xl font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-brand-taupe mb-1">
                    Max Stay (Nights)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={editForm.maxStayNights ?? 365}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, maxStayNights: Number(e.target.value) }))
                    }
                    className="w-full min-h-[40px] px-3 border border-brand-stone rounded-xl font-bold"
                  />
                </div>
              </div>

              {/* Check-in, Wi-Fi & Access Code */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-brand-taupe mb-1">
                    Check-In Time
                  </label>
                  <input
                    type="text"
                    value={editForm.checkInTimeStart || "15:00"}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, checkInTimeStart: e.target.value }))
                    }
                    className="w-full min-h-[40px] px-3 border border-brand-stone rounded-xl font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-brand-taupe mb-1">
                    Check-Out Time
                  </label>
                  <input
                    type="text"
                    value={editForm.checkOutTime || "11:00"}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, checkOutTime: e.target.value }))
                    }
                    className="w-full min-h-[40px] px-3 border border-brand-stone rounded-xl font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-brand-taupe mb-1">
                    Wi-Fi Network
                  </label>
                  <input
                    type="text"
                    value={editForm.wifiSsid || ""}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, wifiSsid: e.target.value }))
                    }
                    placeholder="Wi-Fi SSID"
                    className="w-full min-h-[40px] px-3 border border-brand-stone rounded-xl font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-brand-taupe mb-1">
                    Access / Door Code
                  </label>
                  <input
                    type="text"
                    value={editForm.accessCode || ""}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, accessCode: e.target.value }))
                    }
                    placeholder="Keybox / Smartlock"
                    className="w-full min-h-[40px] px-3 border border-brand-stone rounded-xl font-semibold"
                  />
                </div>
              </div>

              {/* Description & House Rules */}
              <div>
                <label className="block text-[10px] font-bold uppercase text-brand-taupe mb-1">
                  Description (Synced from Hostaway)
                </label>
                <textarea
                  rows={5}
                  value={editForm.description || ""}
                  onChange={(e) =>
                    setEditForm((prev) => ({ ...prev, description: e.target.value }))
                  }
                  className="w-full p-3 border border-brand-stone rounded-xl text-xs leading-relaxed text-brand-charcoal"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-brand-taupe mb-1">
                  House Rules
                </label>
                <textarea
                  rows={3}
                  value={editForm.houseRules || ""}
                  onChange={(e) =>
                    setEditForm((prev) => ({ ...prev, houseRules: e.target.value }))
                  }
                  className="w-full p-3 border border-brand-stone rounded-xl text-xs leading-relaxed text-brand-charcoal"
                />
              </div>

              {/* Synced Photos Preview */}
              <div>
                <div className="text-[10px] font-bold uppercase text-brand-taupe mb-2 flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-brand-bronze" />
                  <span>Synced Hostaway Photos ({inspectedListing.photos?.length || 0})</span>
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-40 overflow-y-auto p-1">
                  {(inspectedListing.photos || []).slice(0, 18).map((ph, i) => (
                    <img
                      key={ph.id || i}
                      src={ph.url}
                      alt={ph.caption || ""}
                      className="w-full aspect-square object-cover rounded-lg border border-brand-stone"
                    />
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-brand-stone flex items-center justify-end gap-3 sticky bottom-0 bg-white py-3">
                <button
                  type="button"
                  onClick={() => setInspectedListing(null)}
                  className="px-4 py-2.5 rounded-xl border border-brand-stone text-xs font-semibold text-brand-charcoal hover:bg-brand-stoneLight"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingDetails}
                  className="btn-luxe-primary px-6 py-2.5 rounded-xl text-xs flex items-center gap-1.5"
                >
                  {isSavingDetails ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  <span>{isSavingDetails ? "Saving..." : "Save Listing Details"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
