"use client";

import React, { useState, useEffect, useMemo, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import QRCode from "qrcode";
import { useSupabaseProperties } from "@/lib/supabase/useProperties";
import {
  Building2,
  QrCode,
  ClipboardCheck,
  Plus,
  Copy,
  Check,
  RefreshCw,
  Ban,
  Clock,
  Eye,
  Download,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  X,
  FileCheck2,
  Shield,
} from "lucide-react";

type TabKey = "buildings" | "links" | "checkins";

function AdminBuildingCheckinContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { properties } = useSupabaseProperties();

  const tabParam = (searchParams?.get("tab") as TabKey) || "buildings";
  const [activeTab, setActiveTab] = useState<TabKey>(tabParam);

  useEffect(() => {
    if (["buildings", "links", "checkins"].includes(tabParam)) {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  const switchTab = (tab: TabKey) => {
    setActiveTab(tab);
    router.replace(`/admin/building-checkin?tab=${tab}`);
  };

  const [liveModeEnabled, setLiveModeEnabled] = useState(false);
  const [buildings, setBuildings] = useState<any[]>([]);
  const [links, setLinks] = useState<any[]>([]);
  const [checkins, setCheckins] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Building form
  const [editingBuildingId, setEditingBuildingId] = useState<string | null>(null);
  const [bldName, setBldName] = useState("");
  const [bldCity, setBldCity] = useState("Agadir");
  const [bldAddress, setBldAddress] = useState("");
  const [bldNotes, setBldNotes] = useState("");
  const [bldPropertyIds, setBldPropertyIds] = useState<string[]>([]);
  const [bldPropertyLabels, setBldPropertyLabels] = useState<Record<string, string>>({});

  // Guard link form
  const [linkBuildingId, setLinkBuildingId] = useState("");
  const [linkLabel, setLinkLabel] = useState("Poste Sécurité Entrée");
  const [linkPasscode, setLinkPasscode] = useState("");
  const [linkMaxGuests, setLinkMaxGuests] = useState(1);
  const [linkHours, setLinkHours] = useState(24 * 365);
  const [newlyGenerated, setNewlyGenerated] = useState<{
    url: string;
    passcode: string;
    buildingName: string;
  } | null>(null);
  const [qrModal, setQrModal] = useState<{ url: string; dataUrl: string; label: string } | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Check-ins filters & actions
  const [filterBuildingId, setFilterBuildingId] = useState("");
  const [filterDate, setFilterDate] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [revealedDocs, setRevealedDocs] = useState<Record<string, string>>({});
  const [declareTarget, setDeclareTarget] = useState<any | null>(null);
  const [filingRefInput, setFilingRefInput] = useState("");

  const loadData = async () => {
    try {
      const qs = new URLSearchParams();
      if (filterBuildingId) qs.set("buildingId", filterBuildingId);
      if (filterDate) qs.set("date", filterDate);
      if (filterStatus) qs.set("status", filterStatus);

      const res = await fetch(`/api/admin/building-checkin?${qs.toString()}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setLiveModeEnabled(Boolean(data.liveModeEnabled));
      setBuildings(data.buildings || []);
      setLinks(data.links || []);
      setCheckins(data.checkins || []);
      setAuditLogs(data.auditLogs || []);
      if (!linkBuildingId && data.buildings?.length > 0) {
        setLinkBuildingId(data.buildings[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterBuildingId, filterDate, filterStatus]);

  const propertyMap = useMemo(() => {
    const m = new Map<string, string>();
    properties.forEach((p) => m.set(p.id, p.name));
    return m;
  }, [properties]);

  const buildingMap = useMemo(() => {
    const m = new Map<string, any>();
    buildings.forEach((b) => m.set(b.id, b));
    return m;
  }, [buildings]);

  const handleSaveBuilding = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const res = await fetch("/api/admin/building-checkin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        editingBuildingId
          ? {
              action: "update_building",
              id: editingBuildingId,
              name: bldName,
              city: bldCity,
              address: bldAddress,
              notes: bldNotes,
              propertyIds: bldPropertyIds,
              propertyLabels: bldPropertyLabels,
            }
          : {
              action: "create_building",
              name: bldName,
              city: bldCity,
              address: bldAddress,
              notes: bldNotes,
              propertyIds: bldPropertyIds,
              propertyLabels: bldPropertyLabels,
            }
      ),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: "error", text: data.error || "Failed to save building" });
      return;
    }
    setFeedback({
      type: "success",
      text: editingBuildingId ? "Building updated." : "Building created.",
    });
    setEditingBuildingId(null);
    setBldName("");
    setBldAddress("");
    setBldNotes("");
    setBldPropertyIds([]);
    setBldPropertyLabels({});
    await loadData();
  };

  const handleEditBuilding = (b: any) => {
    setEditingBuildingId(b.id);
    setBldName(b.name);
    setBldCity(b.city || "Agadir");
    setBldAddress(b.address || "");
    setBldNotes(b.notes || "");
    setBldPropertyIds(b.propertyIds || []);
    setBldPropertyLabels(b.propertyLabels || {});
  };

  const handleGenerateLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const res = await fetch("/api/admin/building-checkin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_link",
        buildingId: linkBuildingId,
        label: linkLabel,
        passcode: linkPasscode || undefined,
        maxGuests: linkMaxGuests,
        expiresInHours: linkHours,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: "error", text: data.error || "Failed to generate link" });
      return;
    }
    const origin = typeof window !== "undefined" ? window.location.origin : "https://www.luxehaven.ma";
    const fullUrl = `${origin}/security/check-in/${data.rawToken}`;
    const bName = buildingMap.get(linkBuildingId)?.name || linkBuildingId;
    setNewlyGenerated({ url: fullUrl, passcode: data.passcode, buildingName: bName });
    setLinkPasscode("");
    setFeedback({ type: "success", text: `Guard link generated for ${bName}.` });
    await loadData();
  };

  const handleLinkAction = async (
    action: "rotate_link" | "expire_link" | "revoke_link" | "approve_link",
    linkId: string
  ) => {
    setFeedback(null);
    const res = await fetch("/api/admin/building-checkin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, linkId }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: "error", text: data.error || "Action failed" });
      return;
    }
    if (action === "rotate_link" && data.rawToken) {
      const origin = typeof window !== "undefined" ? window.location.origin : "https://www.luxehaven.ma";
      const fullUrl = `${origin}/security/check-in/${data.rawToken}`;
      const bName = buildingMap.get(data.link.buildingId)?.name || data.link.buildingId;
      setNewlyGenerated({ url: fullUrl, passcode: data.passcode, buildingName: bName });
      setFeedback({ type: "success", text: "Link rotated! Old link is now permanently invalidated." });
    } else if (action === "approve_link") {
      setFeedback({
        type: "success",
        text: "Documents approved! The guard link is now closed and invalidated.",
      });
    } else {
      setFeedback({ type: "success", text: `Link updated (${action.replace("_link", "")}).` });
    }
    await loadData();
  };

  const handleApproveCheckin = async (checkinId: string) => {
    setFeedback(null);
    const res = await fetch("/api/admin/building-checkin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "approve_checkin", checkinId }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: "error", text: data.error || "Approval failed" });
      return;
    }
    setFeedback({
      type: "success",
      text: data.linkClosed
        ? "Check-in approved! All guests for this link are approved and the link is now closed."
        : "Check-in approved!",
    });
    await loadData();
  };

  const handleShowQr = async (url: string, label: string) => {
    const dataUrl = await QRCode.toDataURL(url, { width: 280, margin: 2 });
    setQrModal({ url, dataUrl, label });
  };

  const handleRevealDoc = async (checkinId: string) => {
    const res = await fetch("/api/admin/building-checkin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reveal_doc", checkinId }),
    });
    const data = await res.json();
    if (res.ok && data.documentNumber) {
      setRevealedDocs((prev) => ({ ...prev, [checkinId]: data.documentNumber }));
      await loadData();
    } else {
      setFeedback({ type: "error", text: data.error || "Unable to reveal document number" });
    }
  };

  const handleMarkNeedsReview = async (checkinId: string) => {
    const res = await fetch("/api/admin/building-checkin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "mark_needs_review", checkinId }),
    });
    if (res.ok) await loadData();
  };

  const handleMarkDeclared = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!declareTarget) return;
    const res = await fetch("/api/admin/building-checkin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "mark_declared",
        checkinId: declareTarget.id,
        officialFilingRef: filingRefInput,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: "error", text: data.error || "Official filing reference required" });
      return;
    }
    setDeclareTarget(null);
    setFilingRefInput("");
    setFeedback({ type: "success", text: "Check-in marked Declared with official filing reference." });
    await loadData();
  };

  const handleExportCsv = async (includeUnmasked: boolean) => {
    const res = await fetch("/api/admin/building-checkin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "export_csv",
        buildingId: filterBuildingId,
        date: filterDate,
        status: filterStatus,
        includeUnmasked,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.csv) {
      setFeedback({ type: "error", text: data.error || "Export failed" });
      return;
    }
    const blob = new Blob([data.csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `building-checkins-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    await loadData();
  };

  return (
    <div className="space-y-6">
      {/* Header & Feature Flag Banner */}
      <div className="bg-white rounded-3xl border border-brand-stone p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-brand-bronze mb-1">
            <Shield className="w-3.5 h-3.5" />
            <span>Building Arrival &amp; Security Intake</span>
          </div>
          <h1 className="font-serif text-2xl font-bold text-brand-charcoal">
            Building Check-in Management
          </h1>
          <p className="text-xs text-brand-taupe mt-1">
            Manage multi-apartment buildings, cryptographic guard links, and arrival check-ins with masked document numbers and audit logging.
          </p>
        </div>

        <div
          className={`px-4 py-2.5 rounded-2xl border text-xs font-bold flex items-center gap-2 shrink-0 ${
            liveModeEnabled
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-amber-50 border-amber-200 text-amber-900"
          }`}
        >
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>
            {liveModeEnabled
              ? "LIVE MODE ENABLED (CNDP Active)"
              : "DEMO MODE ONLY — Real Guest Data Disabled"}
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: "buildings" as TabKey, label: `Buildings (${buildings.length})`, icon: Building2 },
          { key: "links" as TabKey, label: `Guard Links (${links.length})`, icon: QrCode },
          { key: "checkins" as TabKey, label: `Check-ins (${checkins.length})`, icon: ClipboardCheck },
        ].map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => switchTab(t.key)}
              className={`px-4 h-[42px] rounded-xl text-xs font-bold border flex items-center gap-2 transition-colors ${
                active
                  ? "bg-brand-charcoal text-brand-gold border-brand-charcoal"
                  : "bg-white text-brand-charcoal border-brand-stone hover:bg-brand-stoneLight"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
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
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* TAB 1: BUILDINGS */}
      {activeTab === "buildings" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveBuilding}
            className="lg:col-span-5 bg-white rounded-3xl border border-brand-stone p-6 shadow-xs space-y-4 text-xs"
          >
            <h2 className="font-serif text-lg font-bold text-brand-charcoal">
              {editingBuildingId ? "Edit Building & Apartments" : "Create Building"}
            </h2>
            <div>
              <label className="block text-[10px] font-bold uppercase text-brand-taupe mb-1">
                Building Name *
              </label>
              <input
                required
                value={bldName}
                onChange={(e) => setBldName(e.target.value)}
                placeholder="e.g. Résidence Arwa — Haut Founty"
                className="w-full min-h-[40px] px-3 border border-brand-stone rounded-xl"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-bold uppercase text-brand-taupe mb-1">
                  City
                </label>
                <input
                  value={bldCity}
                  onChange={(e) => setBldCity(e.target.value)}
                  className="w-full min-h-[40px] px-3 border border-brand-stone rounded-xl"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-brand-taupe mb-1">
                  Address
                </label>
                <input
                  value={bldAddress}
                  onChange={(e) => setBldAddress(e.target.value)}
                  className="w-full min-h-[40px] px-3 border border-brand-stone rounded-xl"
                />
              </div>
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-brand-taupe mb-1">
                Assign Properties ({bldPropertyIds.length} selected) — Guard sees only Address
              </label>
              <div className="max-h-60 overflow-y-auto border border-brand-stone rounded-xl p-2 space-y-1.5 bg-brand-ivory/40">
                {properties.map((p) => {
                  const checked = bldPropertyIds.includes(p.id);
                  return (
                    <div key={p.id} className="rounded-lg hover:bg-white p-1.5 space-y-1">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const isChecked = e.target.checked;
                            setBldPropertyIds((prev) =>
                              isChecked ? [...prev, p.id] : prev.filter((id) => id !== p.id)
                            );
                            if (isChecked && !bldPropertyLabels[p.id]) {
                              setBldPropertyLabels((prev) => ({
                                ...prev,
                                [p.id]: p.address || "",
                              }));
                            }
                          }}
                        />
                        <span className="truncate font-medium">
                          {p.address || p.name}{" "}
                          <span className="text-brand-taupe">({p.name})</span>
                        </span>
                      </label>
                      {checked && (
                        <input
                          type="text"
                          value={bldPropertyLabels[p.id] ?? p.address ?? ""}
                          onChange={(e) =>
                            setBldPropertyLabels((prev) => ({
                              ...prev,
                              [p.id]: e.target.value,
                            }))
                          }
                          placeholder="Guard-facing address / unit (e.g. Résidence Arwa, Appt 3)"
                          className="w-full min-h-[34px] px-2.5 text-[11px] bg-white border border-brand-stone rounded-lg"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="flex gap-2">
              {editingBuildingId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingBuildingId(null);
                    setBldName("");
                    setBldAddress("");
                    setBldNotes("");
                    setBldPropertyIds([]);
                  }}
                  className="px-4 h-[42px] rounded-xl border border-brand-stone font-semibold"
                >
                  Cancel
                </button>
              )}
              <button type="submit" className="btn-luxe-primary flex-1 h-[42px] rounded-xl">
                <Plus className="w-4 h-4" />
                <span>{editingBuildingId ? "Save Changes" : "Create Building"}</span>
              </button>
            </div>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {buildings.map((b) => (
              <div
                key={b.id}
                className="bg-white rounded-2xl border border-brand-stone p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
              >
                <div className="space-y-1">
                  <div className="font-bold text-sm text-brand-charcoal">{b.name}</div>
                  <div className="text-brand-taupe">
                    {b.city} {b.address ? `• ${b.address}` : ""} • ID: <code>{b.id}</code>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {(b.propertyIds || []).map((pid: string) => (
                      <span
                        key={pid}
                        className="px-2 py-0.5 rounded-full bg-brand-ivory border border-brand-stone text-[10px] font-semibold"
                      >
                        {propertyMap.get(pid) || `#${pid}`}
                      </span>
                    ))}
                    {(b.propertyIds || []).length === 0 && (
                      <span className="text-[11px] text-amber-700">No apartments assigned yet</span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleEditBuilding(b)}
                  className="btn-luxe-secondary px-4 h-[38px] rounded-xl shrink-0"
                >
                  Edit / Assign
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: GUARD LINKS */}
      {activeTab === "links" && (
        <div className="space-y-6">
          <form
            onSubmit={handleGenerateLink}
            className="bg-white rounded-3xl border border-brand-stone p-6 shadow-xs grid grid-cols-1 md:grid-cols-5 gap-3 items-end text-xs"
          >
            <div>
              <label className="block text-[10px] font-bold uppercase text-brand-taupe mb-1">
                Building
              </label>
              <select
                value={linkBuildingId}
                onChange={(e) => setLinkBuildingId(e.target.value)}
                className="w-full min-h-[42px] px-3 border border-brand-stone rounded-xl bg-white font-semibold"
              >
                {buildings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-brand-taupe mb-1">
                Post / Guard Label
              </label>
              <input
                value={linkLabel}
                onChange={(e) => setLinkLabel(e.target.value)}
                className="w-full min-h-[42px] px-3 border border-brand-stone rounded-xl"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-brand-taupe mb-1">
                Guard PIN (blank = auto 6-digit)
              </label>
              <input
                value={linkPasscode}
                onChange={(e) => setLinkPasscode(e.target.value)}
                placeholder="Auto-generate"
                className="w-full min-h-[42px] px-3 border border-brand-stone rounded-xl font-mono"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-brand-taupe mb-1">
                Number of Guests
              </label>
              <input
                type="number"
                min={1}
                max={50}
                value={linkMaxGuests}
                onChange={(e) => setLinkMaxGuests(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
                className="w-full min-h-[42px] px-3 border border-brand-stone rounded-xl font-bold"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-brand-taupe mb-1">
                Validity
              </label>
              <select
                value={linkHours}
                onChange={(e) => setLinkHours(Number(e.target.value))}
                className="w-full min-h-[42px] px-3 border border-brand-stone rounded-xl bg-white"
              >
                <option value={24 * 365}>Until Admin Approves</option>
                <option value={24}>24 Hours Max</option>
                <option value={24 * 7}>7 Days Max</option>
                <option value={24 * 30}>30 Days Max</option>
              </select>
            </div>
            <button type="submit" className="btn-luxe-primary h-[42px] rounded-xl px-4">
              <QrCode className="w-4 h-4" />
              <span>Generate Link</span>
            </button>
          </form>

          {newlyGenerated && (
            <div className="bg-emerald-50 border-2 border-emerald-300 rounded-3xl p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <div className="font-bold text-emerald-950 text-sm">
                  New Guard Link Ready — {newlyGenerated.buildingName} (Copy now; raw token is never stored)
                </div>
                <button
                  type="button"
                  onClick={() => setNewlyGenerated(null)}
                  className="p-1 rounded-lg hover:bg-emerald-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  readOnly
                  value={newlyGenerated.url}
                  className="flex-1 min-w-[220px] px-3 py-2 rounded-xl bg-white border border-emerald-200 font-mono text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(newlyGenerated.url);
                    setCopiedUrl(true);
                    setTimeout(() => setCopiedUrl(false), 2000);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-white border border-emerald-300 font-bold flex items-center gap-1.5"
                >
                  {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedUrl ? "Copied" : "Copy Link"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleShowQr(newlyGenerated.url, newlyGenerated.buildingName)}
                  className="px-3.5 py-2 rounded-xl bg-brand-charcoal text-brand-gold font-bold flex items-center gap-1.5"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>QR Code</span>
                </button>
              </div>
              <div className="text-emerald-900">
                Guard Verification PIN: <strong className="font-mono text-sm bg-white px-2 py-0.5 rounded border border-emerald-200">{newlyGenerated.passcode}</strong>
              </div>
            </div>
          )}

          <div className="bg-white rounded-3xl border border-brand-stone overflow-x-auto shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-brand-ivory border-b border-brand-stone text-[10px] uppercase font-bold text-brand-taupe">
                <tr>
                  <th className="p-4">Building &amp; Label</th>
                  <th className="p-4">Guests Scanned</th>
                  <th className="p-4">Status</th>
                  <th className="p-4">Last Used</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-stone/60">
                {links.map((l) => (
                  <tr key={l.id}>
                    <td className="p-4">
                      <div className="font-bold text-brand-charcoal">
                        {buildingMap.get(l.buildingId)?.name || l.buildingId}
                      </div>
                      <div className="text-[11px] text-brand-taupe">
                        {l.label} • <code>{l.id}</code>
                      </div>
                    </td>
                    <td className="p-4 font-mono font-bold text-xs">
                      <span className="px-2.5 py-1 rounded-full bg-brand-ivory border border-brand-stone">
                        {l.submittedCount || 0} / {l.maxGuests || 1}
                      </span>
                    </td>
                    <td className="p-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                          l.status === "approved"
                            ? "bg-emerald-600 text-white"
                            : l.status === "active" && (l.submittedCount || 0) > 0
                            ? "bg-amber-100 text-amber-900"
                            : l.status === "active"
                            ? "bg-emerald-100 text-emerald-800"
                            : l.status === "rotated"
                            ? "bg-blue-100 text-blue-800"
                            : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {l.status === "approved"
                          ? "Approved (Closed)"
                          : l.status === "active" && (l.submittedCount || 0) >= (l.maxGuests || 1)
                          ? "Ready for Approval"
                          : l.status}
                      </span>
                    </td>
                    <td className="p-4 font-mono text-[11px]">
                      {l.lastUsedAt ? l.lastUsedAt.slice(0, 16).replace("T", " ") : "Never"}
                    </td>
                    <td className="p-4 text-right space-x-1.5 whitespace-nowrap">
                      {l.status === "active" && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleLinkAction("approve_link", l.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 font-semibold inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleLinkAction("rotate_link", l.id)}
                            className="px-2.5 py-1.5 rounded-lg border border-brand-stone hover:bg-brand-stoneLight font-semibold inline-flex items-center gap-1"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Rotate</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleLinkAction("expire_link", l.id)}
                            className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 font-semibold inline-flex items-center gap-1"
                          >
                            <Clock className="w-3 h-3" />
                            <span>Expire</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleLinkAction("revoke_link", l.id)}
                            className="px-2.5 py-1.5 rounded-lg border border-rose-300 bg-rose-50 text-rose-700 font-semibold inline-flex items-center gap-1"
                          >
                            <Ban className="w-3 h-3" />
                            <span>Revoke</span>
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
                {links.length === 0 && (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-brand-taupe">
                      No guard links generated yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: CHECK-INS */}
      {activeTab === "checkins" && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-brand-stone p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={filterBuildingId}
                onChange={(e) => setFilterBuildingId(e.target.value)}
                className="min-h-[38px] px-3 border border-brand-stone rounded-xl bg-white"
              >
                <option value="">All Buildings</option>
                {buildings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                className="min-h-[38px] px-3 border border-brand-stone rounded-xl"
              />
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="min-h-[38px] px-3 border border-brand-stone rounded-xl bg-white"
              >
                <option value="">All Statuses</option>
                <option value="received">Received</option>
                <option value="needs_review">Needs review</option>
                <option value="declared">Declared</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleExportCsv(false)}
                className="btn-luxe-secondary px-3.5 h-[38px] rounded-xl"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Masked CSV</span>
              </button>
              <button
                type="button"
                onClick={() => handleExportCsv(true)}
                className="px-3.5 h-[38px] rounded-xl bg-brand-charcoal text-brand-gold font-semibold flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Full CSV (Audited)</span>
              </button>
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-brand-stone overflow-x-auto shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-brand-ivory border-b border-brand-stone text-[10px] uppercase font-bold text-brand-taupe">
                <tr>
                  <th className="p-4">Reference</th>
                  <th className="p-4">Building &amp; Apartment</th>
                  <th className="p-4">Guest &amp; Document</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-stone/60">
                {checkins.map((c) => {
                  const revealed = revealedDocs[c.id];
                  return (
                    <tr key={c.id}>
                      <td className="p-4 font-mono font-bold">
                        <div>{c.referenceCode}</div>
                        <div className="text-[10px] font-normal text-brand-taupe">
                          {c.createdAt.slice(0, 16).replace("T", " ")} {c.isDemo ? "• DEMO" : "• LIVE"}
                        </div>
                      </td>
                      <td className="p-4">
                        <div className="font-bold text-brand-charcoal">
                          {buildingMap.get(c.buildingId)?.name || c.buildingId}
                        </div>
                        <div className="text-[11px] text-brand-taupe">
                          {propertyMap.get(c.propertyId) || `#${c.propertyId}`}
                        </div>
                      </td>
                      <td className="p-4">
                        <div className="font-bold text-brand-charcoal">{c.fullName}</div>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="uppercase text-[10px] font-bold text-brand-bronze">
                            {c.documentType === "passport" ? "Passport" : "National ID"}
                          </span>
                          <span className="font-mono font-semibold">
                            {revealed || c.documentNumberMasked}
                          </span>
                          {!revealed && (
                            <button
                              type="button"
                              onClick={() => handleRevealDoc(c.id)}
                              className="text-[10px] text-brand-bronze hover:underline inline-flex items-center gap-1 font-semibold"
                            >
                              <Eye className="w-3 h-3" />
                              <span>Reveal</span>
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="p-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                              c.status === "declared"
                                ? "bg-emerald-100 text-emerald-800"
                                : c.status === "needs_review"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-blue-100 text-blue-800"
                            }`}
                          >
                            {c.status === "needs_review"
                              ? "Needs review"
                              : c.status === "declared"
                              ? "Declared"
                              : "Received"}
                          </span>
                          {c.approvedAt && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold uppercase">
                              Approved
                            </span>
                          )}
                        </div>
                        {c.officialFilingRef && (
                          <div className="text-[10px] font-mono text-emerald-800 mt-1">
                            Filing: {c.officialFilingRef}
                          </div>
                        )}
                      </td>
                      <td className="p-4 text-right space-x-1.5 whitespace-nowrap">
                        {!c.approvedAt && (
                          <button
                            type="button"
                            onClick={() => handleApproveCheckin(c.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 font-semibold inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Approve</span>
                          </button>
                        )}
                        {c.status !== "needs_review" && c.status !== "declared" && (
                          <button
                            type="button"
                            onClick={() => handleMarkNeedsReview(c.id)}
                            className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 font-semibold"
                          >
                            Needs review
                          </button>
                        )}
                        {c.status !== "declared" && (
                          <button
                            type="button"
                            onClick={() => setDeclareTarget(c)}
                            className="px-3 py-1.5 rounded-lg bg-brand-charcoal text-brand-gold font-semibold inline-flex items-center gap-1"
                          >
                            <FileCheck2 className="w-3 h-3" />
                            <span>Record Official Filing</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {checkins.length === 0 && !loading && (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-brand-taupe">
                      No check-in submissions yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {auditLogs.length > 0 && (
            <div className="bg-white rounded-2xl border border-brand-stone p-4 text-xs space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-brand-taupe">
                Recent Access &amp; Compliance Audit Log
              </div>
              <div className="space-y-1 max-h-40 overflow-y-auto font-mono text-[11px]">
                {auditLogs.slice(0, 15).map((a) => (
                  <div key={a.id} className="text-brand-charcoal">
                    [{a.createdAt.slice(0, 19).replace("T", " ")}] {a.actorEmail} —{" "}
                    <strong>{a.action}</strong> ({a.checkinId}) {a.details || ""}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* QR Code Modal */}
      {qrModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 text-center space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-base font-bold">{qrModal.label}</h3>
              <button type="button" onClick={() => setQrModal(null)} className="p-1 rounded-lg hover:bg-brand-stoneLight">
                <X className="w-4 h-4" />
              </button>
            </div>
            <img src={qrModal.dataUrl} alt="Guard Link QR" className="mx-auto rounded-xl border border-brand-stone" />
            <p className="text-[11px] text-brand-taupe break-all font-mono">{qrModal.url}</p>
          </div>
        </div>
      )}

      {/* Official Filing Modal */}
      {declareTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleMarkDeclared}
            className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-bold">Record Official Filing Reference</h3>
              <button
                type="button"
                onClick={() => setDeclareTarget(null)}
                className="p-1 rounded-lg hover:bg-brand-stoneLight"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-brand-taupe">
              Check-in <strong>{declareTarget.referenceCode}</strong> will only be marked <strong>Declared</strong> after you record the official filing reference from your manual police/authority declaration. Luxe Haven does not send data to police automatically.
            </p>
            <input
              required
              minLength={3}
              value={filingRefInput}
              onChange={(e) => setFilingRefInput(e.target.value)}
              placeholder="e.g. DGSN-2026-00491"
              className="w-full min-h-[42px] px-3 border border-brand-stone rounded-xl font-mono font-bold"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeclareTarget(null)}
                className="px-4 h-[40px] rounded-xl border border-brand-stone font-semibold"
              >
                Cancel
              </button>
              <button type="submit" className="btn-luxe-primary px-5 h-[40px] rounded-xl">
                Confirm Declared
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default function AdminBuildingCheckinPage() {
  return (
    <Suspense fallback={<div className="p-8 text-xs text-brand-taupe">Loading Building Check-in...</div>}>
      <AdminBuildingCheckinContent />
    </Suspense>
  );
}
