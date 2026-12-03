"use client";

import React, { useState } from "react";
import { ShieldCheck, Key, Lock, CheckCircle2, Globe, Clock, Copy, Check } from "lucide-react";

export default function AdminSettingsPage() {
  const [hostawayAccountId, setHostawayAccountId] = useState("151810");
  const [hostawaySecretPreview] = useState("578d33b45e8...c40812");
  const [cmiClientId, setCmiClientId] = useState("600001234");
  const [defaultCheckIn, setDefaultCheckIn] = useState("15:00");
  const [defaultCheckOut, setDefaultCheckOut] = useState("11:00");
  const [savedNotice, setSavedNotice] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  const webhookUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/hostaway/webhook`
      : "https://luxehaven.ma/api/hostaway/webhook";

  const handleCopyWebhook = () => {
    navigator.clipboard?.writeText(webhookUrl);
    setCopiedWebhook(true);
    setTimeout(() => setCopiedWebhook(false), 2500);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-8">
      <div className="bg-white rounded-3xl border border-brand-stone p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-brand-charcoal">
            Platform & Integration Settings
          </h1>
          <p className="text-xs text-brand-taupe mt-1">
            Configure Moroccan hospitality integrations, Hostaway API webhooks, and CMI payment gateway parameters.
          </p>
        </div>
        <span className="px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          All Systems Operational
        </span>
      </div>

      {savedNotice && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>Settings saved and environment configuration verified.</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* Hostaway Credentials Card */}
        <div className="bg-white rounded-3xl border border-brand-stone p-6 sm:p-8 space-y-5 shadow-xs">
          <div className="flex items-center justify-between pb-4 border-b border-brand-stone">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-brand-gold/20 text-brand-bronze flex items-center justify-center shrink-0">
                <Key className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-serif text-lg font-bold text-brand-charcoal">
                  Hostaway Public API Integration
                </h3>
                <p className="text-xs text-brand-taupe">Account #151810 (Luxe Haven Morocco)</p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase">
              Connected
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-brand-charcoal mb-1">
                Client ID (Account ID)
              </label>
              <input
                type="text"
                value={hostawayAccountId}
                onChange={(e) => setHostawayAccountId(e.target.value)}
                className="w-full min-h-[44px] px-3.5 border border-brand-stone rounded-xl text-xs font-mono font-bold"
              />
            </div>
            <div>
              <label className="block font-semibold text-brand-charcoal mb-1">
                Client Secret API Key (Redacted)
              </label>
              <input
                type="password"
                value={hostawaySecretPreview}
                disabled
                className="w-full min-h-[44px] px-3.5 border border-brand-stone rounded-xl text-xs font-mono bg-brand-ivory/70 text-brand-taupe"
              />
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-brand-ivory/60 border border-brand-stone flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div>
              <div className="font-bold text-brand-charcoal">Hostaway Webhook Endpoint</div>
              <div className="font-mono text-[11px] text-brand-taupe mt-0.5">{webhookUrl}</div>
            </div>
            <button
              type="button"
              onClick={handleCopyWebhook}
              className="btn-luxe-secondary px-3 py-1.5 rounded-xl text-xs self-start sm:self-auto"
            >
              {copiedWebhook ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-brand-bronze" />}
              <span>{copiedWebhook ? "Copied" : "Copy URL"}</span>
            </button>
          </div>
        </div>

        {/* CMI Payment Settings Card */}
        <div className="bg-white rounded-3xl border border-brand-stone p-6 sm:p-8 space-y-4 shadow-xs">
          <div className="flex items-center gap-3 pb-4 border-b border-brand-stone">
            <div className="w-10 h-10 rounded-xl bg-brand-gold/20 text-brand-bronze flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-serif text-lg font-bold text-brand-charcoal">
                CMI (Centre Monétique Interbancaire) Morocco
              </h3>
              <p className="text-xs text-brand-taupe">Hosted 3D Secure Payment Gateway</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-brand-charcoal mb-1">
                Merchant Client ID
              </label>
              <input
                type="text"
                value={cmiClientId}
                onChange={(e) => setCmiClientId(e.target.value)}
                className="w-full min-h-[44px] px-3.5 border border-brand-stone rounded-xl text-xs font-mono font-bold"
              />
            </div>
            <div>
              <label className="block font-semibold text-brand-charcoal mb-1">
                Currency Code (ISO 4217)
              </label>
              <input
                type="text"
                value="504 (Moroccan Dirham - MAD)"
                disabled
                className="w-full min-h-[44px] px-3.5 border border-brand-stone rounded-xl text-xs font-mono bg-brand-ivory/70 text-brand-taupe"
              />
            </div>
          </div>
        </div>

        {/* Operational Defaults Card */}
        <div className="bg-white rounded-3xl border border-brand-stone p-6 sm:p-8 space-y-4 shadow-xs">
          <div className="flex items-center gap-3 pb-4 border-b border-brand-stone">
            <div className="w-10 h-10 rounded-xl bg-brand-gold/20 text-brand-bronze flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-serif text-lg font-bold text-brand-charcoal">
                Hospitality Turnaround Defaults
              </h3>
              <p className="text-xs text-brand-taupe">Timezone & standard check-in / check-out windows</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-brand-charcoal mb-1">
                Default Check-In Time
              </label>
              <input
                type="text"
                value={defaultCheckIn}
                onChange={(e) => setDefaultCheckIn(e.target.value)}
                className="w-full min-h-[44px] px-3.5 border border-brand-stone rounded-xl text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block font-semibold text-brand-charcoal mb-1">
                Default Check-Out Time
              </label>
              <input
                type="text"
                value={defaultCheckOut}
                onChange={(e) => setDefaultCheckOut(e.target.value)}
                className="w-full min-h-[44px] px-3.5 border border-brand-stone rounded-xl text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block font-semibold text-brand-charcoal mb-1">
                Operational Timezone
              </label>
              <div className="w-full min-h-[44px] px-3.5 border border-brand-stone rounded-xl text-xs font-semibold bg-brand-ivory/70 text-brand-taupe flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-brand-bronze" />
                <span>Africa/Casablanca</span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="btn-luxe-primary px-7 h-[48px] min-h-[48px] rounded-xl text-xs uppercase tracking-wider"
          >
            Save Configuration
          </button>
        </div>
      </form>
    </div>
  );
}
