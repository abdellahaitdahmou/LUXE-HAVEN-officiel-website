"use client";

import React, { useState, useEffect, useMemo } from "react";
import { Property } from "@/lib/hostaway/mockData";
import { useSupabaseProperties } from "@/lib/supabase/useProperties";
import { DEFAULT_CHECKIN_TEMPLATE, renderCheckInTemplate } from "@/lib/policies/firmPolicy";
import {
  KeyRound,
  Wifi,
  Search,
  Save,
  CheckCircle2,
  Sparkles,
  Eye,
  Lock,
  RefreshCw,
} from "lucide-react";

const TEMPLATE_VARIABLES = [
  { key: "{{guest_name}}", label: "Guest Name" },
  { key: "{{property_name}}", label: "Property Name" },
  { key: "{{confirmation_code}}", label: "Booking Code" },
  { key: "{{check_in_date}}", label: "Check-In Date" },
  { key: "{{check_out_date}}", label: "Check-Out Date" },
  { key: "{{access_code}}", label: "Door / Lockbox PIN" },
  { key: "{{wifi_ssid}}", label: "Wi-Fi Network" },
  { key: "{{wifi_password}}", label: "Wi-Fi Password" },
];

export default function AdminCheckInTemplatesPage() {
  const { properties: liveProperties } = useSupabaseProperties();
  const [propertyOverrides, setPropertyOverrides] = useState<Record<string, Partial<Property>>>({});
  const properties = useMemo(
    () => liveProperties.map((p) => (propertyOverrides[p.id] ? { ...p, ...propertyOverrides[p.id] } : p)),
    [liveProperties, propertyOverrides]
  );
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string>("");

  const [accessCode, setAccessCode] = useState("");
  const [wifiSsid, setWifiSsid] = useState("");
  const [wifiPassword, setWifiPassword] = useState("");
  const [templateText, setTemplateText] = useState("");

  const [isSaving, setIsSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const filteredProperties = useMemo(() => {
    const q = search.trim().toLowerCase();
    return properties.filter((p) => {
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q) ||
        String(p.id).toLowerCase().includes(q)
      );
    });
  }, [properties, search]);

  useEffect(() => {
    if (!selectedId && properties.length > 0) {
      setSelectedId(properties[0].id);
    }
  }, [properties, selectedId]);

  const selectedProperty: Property | undefined = useMemo(
    () => properties.find((p) => p.id === selectedId),
    [properties, selectedId]
  );

  useEffect(() => {
    if (selectedProperty) {
      setAccessCode(selectedProperty.accessCode || "");
      setWifiSsid(selectedProperty.wifiSsid || "");
      setWifiPassword(selectedProperty.wifiPassword || "");
      setTemplateText(selectedProperty.checkInInstructions || "");
      setSaveFeedback(null);
    }
  }, [selectedProperty]);

  const handleInsertVar = (token: string) => {
    setTemplateText((prev) => (prev ? `${prev}${prev.endsWith(" ") || prev.endsWith("\n") ? "" : " "}${token}` : token));
  };

  const handleUseDefault = () => {
    setTemplateText(DEFAULT_CHECKIN_TEMPLATE);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProperty) return;
    setIsSaving(true);
    setSaveFeedback(null);
    try {
      const res = await fetch("/api/admin/listings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedProperty.id,
          updates: {
            accessCode: accessCode.trim(),
            wifiSsid: wifiSsid.trim(),
            wifiPassword: wifiPassword.trim(),
            checkInInstructions: templateText.trim(),
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save check-in template");
      setPropertyOverrides((prev) => ({
        ...prev,
        [selectedProperty.id]: {
          accessCode: accessCode.trim(),
          wifiSsid: wifiSsid.trim(),
          wifiPassword: wifiPassword.trim(),
          checkInInstructions: templateText.trim(),
        },
      }));
      setSaveFeedback({
        type: "success",
        text: `Check-in template saved for ${selectedProperty.name}. Guests will receive this once their WhatsApp documents are verified.`,
      });
    } catch (err: any) {
      setSaveFeedback({ type: "error", text: err.message });
    } finally {
      setIsSaving(false);
    }
  };

  const previewText = useMemo(() => {
    return renderCheckInTemplate(templateText, {
      guestName: "Youssef El Amrani",
      propertyName: selectedProperty?.name || "Luxe Haven Residence",
      checkInDate: "2026-12-15",
      checkOutDate: "2026-12-20",
      confirmationCode: "LXH-2026-8412",
      accessCode: accessCode || "4829#",
      wifiSsid: wifiSsid || "LuxeHaven_Residence",
      wifiPassword: wifiPassword || "Welcome2026",
    });
  }, [templateText, selectedProperty, accessCode, wifiSsid, wifiPassword]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-3xl border border-brand-stone p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-brand-bronze mb-1">
            <KeyRound className="w-3.5 h-3.5" />
            <span>Automated Arrival Messaging</span>
          </div>
          <h1 className="font-serif text-2xl font-bold text-brand-charcoal">
            Check-In Message Templates
          </h1>
          <p className="text-xs text-brand-taupe mt-1">
            Configure custom door/lockbox codes, Wi-Fi credentials, and check-in instructions for each apartment. Sent automatically once guest WhatsApp documents are verified.
          </p>
        </div>
        <div className="text-xs font-semibold text-brand-charcoal bg-brand-ivory border border-brand-stone px-4 py-2.5 rounded-2xl shrink-0">
          {properties.filter((p) => Boolean(p.checkInInstructions?.trim() || p.accessCode?.trim())).length} / {properties.length} Listings Configured
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Listing Selector */}
        <div className="lg:col-span-4 bg-white rounded-3xl border border-brand-stone p-4 shadow-xs space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-brand-taupe absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search apartment or city..."
              className="w-full min-h-[40px] pl-9 pr-3 border border-brand-stone rounded-xl text-xs focus:ring-2 focus:ring-brand-bronze focus:outline-none"
            />
          </div>

          <div className="space-y-1.5 max-h-[620px] overflow-y-auto pr-1">
            {filteredProperties.map((p) => {
              const isSelected = p.id === selectedId;
              const isConfigured = Boolean(p.checkInInstructions?.trim() || p.accessCode?.trim());
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedId(p.id)}
                  className={`w-full text-left p-2.5 rounded-2xl border transition-all flex items-center gap-3 ${
                    isSelected
                      ? "bg-brand-charcoal text-white border-brand-charcoal shadow-sm"
                      : "bg-brand-ivory/40 hover:bg-brand-stoneLight/60 text-brand-charcoal border-brand-stone/60"
                  }`}
                >
                  <img
                    src={p.heroImageUrl || p.photos?.[0]?.url || ""}
                    alt={p.name}
                    className="w-12 h-10 rounded-xl object-cover shrink-0 bg-brand-stoneLight"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold truncate">{p.name}</div>
                    <div
                      className={`text-[10px] truncate mt-0.5 ${
                        isSelected ? "text-brand-gold/80" : "text-brand-taupe"
                      }`}
                    >
                      #{p.id} • {p.city}
                    </div>
                  </div>
                  <span
                    className={`text-[9px] font-bold uppercase px-2 py-0.5 rounded-full shrink-0 ${
                      isConfigured
                        ? isSelected
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-emerald-100 text-emerald-800"
                        : isSelected
                        ? "bg-amber-500/20 text-amber-200"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {isConfigured ? "Ready" : "Default"}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Template Editor & Live Preview */}
        <div className="lg:col-span-8 space-y-6">
          {selectedProperty ? (
            <form
              onSubmit={handleSave}
              className="bg-white rounded-3xl border border-brand-stone p-6 sm:p-7 shadow-xs space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-brand-stone">
                <div>
                  <h2 className="font-serif text-lg font-bold text-brand-charcoal">
                    {selectedProperty.name}
                  </h2>
                  <p className="text-[11px] text-brand-taupe">
                    Listing #{selectedProperty.id} • {selectedProperty.address || selectedProperty.city}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleUseDefault}
                  className="px-3 py-1.5 rounded-xl border border-brand-stone bg-brand-ivory hover:bg-brand-stoneLight text-[11px] font-semibold text-brand-charcoal flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5 text-brand-bronze" />
                  <span>Use Luxury Default Template</span>
                </button>
              </div>

              {saveFeedback && (
                <div
                  className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
                    saveFeedback.type === "success"
                      ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                      : "bg-rose-50 border-rose-200 text-rose-800"
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{saveFeedback.text}</span>
                </div>
              )}

              {/* Access & Wi-Fi Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-brand-taupe mb-1">
                    <Lock className="w-3 h-3 inline mr-1 text-brand-bronze" />
                    Door / Lockbox Code
                  </label>
                  <input
                    type="text"
                    value={accessCode}
                    onChange={(e) => setAccessCode(e.target.value)}
                    placeholder="e.g. 4829#"
                    className="w-full min-h-[42px] px-3.5 border border-brand-stone rounded-xl text-xs font-mono font-bold focus:ring-2 focus:ring-brand-bronze focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-brand-taupe mb-1">
                    <Wifi className="w-3 h-3 inline mr-1 text-brand-bronze" />
                    Wi-Fi Network (SSID)
                  </label>
                  <input
                    type="text"
                    value={wifiSsid}
                    onChange={(e) => setWifiSsid(e.target.value)}
                    placeholder="e.g. LuxeHaven_5G"
                    className="w-full min-h-[42px] px-3.5 border border-brand-stone rounded-xl text-xs font-semibold focus:ring-2 focus:ring-brand-bronze focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-brand-taupe mb-1">
                    <KeyRound className="w-3 h-3 inline mr-1 text-brand-bronze" />
                    Wi-Fi Password
                  </label>
                  <input
                    type="text"
                    value={wifiPassword}
                    onChange={(e) => setWifiPassword(e.target.value)}
                    placeholder="e.g. Agadir2026!"
                    className="w-full min-h-[42px] px-3.5 border border-brand-stone rounded-xl text-xs font-mono font-semibold focus:ring-2 focus:ring-brand-bronze focus:outline-none"
                  />
                </div>
              </div>

              {/* Dynamic Variables Bar */}
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-brand-taupe mb-2">
                  Click to Insert Dynamic Variable
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {TEMPLATE_VARIABLES.map((v) => (
                    <button
                      key={v.key}
                      type="button"
                      onClick={() => handleInsertVar(v.key)}
                      className="px-2.5 py-1 rounded-lg bg-brand-ivory hover:bg-brand-gold/20 border border-brand-stone text-[11px] font-medium text-brand-charcoal transition-colors"
                    >
                      + {v.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Message Template Textarea */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-brand-taupe mb-1.5">
                  Check-In Message Template
                </label>
                <textarea
                  rows={8}
                  value={templateText}
                  onChange={(e) => setTemplateText(e.target.value)}
                  placeholder={DEFAULT_CHECKIN_TEMPLATE}
                  className="w-full p-4 border border-brand-stone rounded-2xl text-xs leading-relaxed font-sans focus:ring-2 focus:ring-brand-bronze focus:outline-none"
                />
              </div>

              {/* Live Guest Preview */}
              <div className="rounded-2xl bg-brand-ivory/70 border border-brand-stone p-4 space-y-2">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-brand-bronze">
                  <Eye className="w-3.5 h-3.5" />
                  <span>Live Guest Message Preview</span>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-xs text-brand-charcoal leading-relaxed">
                  {previewText}
                </pre>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="btn-luxe-primary px-6 h-[46px] min-h-[46px] rounded-full text-xs"
                >
                  {isSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>{isSaving ? "Saving Template..." : "Save Check-In Template"}</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="bg-white rounded-3xl border border-brand-stone p-12 text-center text-xs text-brand-taupe">
              Loading listings...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
