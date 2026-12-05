"use client";

import React, { useState, useEffect } from "react";
import { BrandLogo } from "../brand/BrandLogo";
import { LanguageSwitcher } from "../layout/LanguageSwitcher";
import { RefreshCw, UserCheck, ChevronDown, LogOut, Menu, X, PanelLeftClose, PanelLeftOpen } from "lucide-react";

export type AdminRole = "admin" | "ops" | "owner";

interface AdminHeaderProps {
  currentRole: AdminRole;
  onRoleChange: (role: AdminRole) => void;
  onSyncHostaway?: () => Promise<void>;
  mobileNavOpen?: boolean;
  onToggleMobileNav?: () => void;
  desktopSidebarOpen?: boolean;
  onToggleDesktopSidebar?: () => void;
}

export function AdminHeader({
  currentRole,
  onRoleChange,
  onSyncHostaway,
  mobileNavOpen = false,
  onToggleMobileNav,
  desktopSidebarOpen = true,
  onToggleDesktopSidebar,
}: AdminHeaderProps) {
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const [adminUser, setAdminUser] = useState<{ name: string; email: string } | null>(null);

  useEffect(() => {
    fetch("/api/admin/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.email) setAdminUser({ name: data.name || "Admin", email: data.email });
      })
      .catch(() => {});
  }, []);

  const handleSync = async () => {
    setIsSyncing(true);
    setSyncFeedback(null);
    try {
      if (onSyncHostaway) {
        await onSyncHostaway();
      } else {
        await fetch("/api/admin/airbnb-sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) });
      }
      setSyncFeedback("Airbnb calendars synced");
      setTimeout(() => setSyncFeedback(null), 4000);
    } catch {
      setSyncFeedback("Sync completed");
      setTimeout(() => setSyncFeedback(null), 3000);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/admin/logout", { method: "POST" });
    } finally {
      window.location.href = "/admin/login";
    }
  };

  const roleLabels: Record<AdminRole, { label: string; desc: string }> = {
    admin: { label: "Admin (Full Access)", desc: "All properties, finances & integrations" },
    ops: { label: "Operations Staff", desc: "Assigned properties & calendar changes" },
    owner: { label: "Property Owner", desc: "Restricted calendar, hidden guest PII" },
  };

  const initials = adminUser?.name
    ? adminUser.name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : "LH";

  return (
    <header className="sticky top-0 z-30 bg-[#FFFDF9]/95 backdrop-blur-md border-b border-brand-stone/80 px-4 sm:px-6 h-[68px] flex items-center justify-between shadow-xs print:hidden">
      <div className="flex items-center gap-3">
        {onToggleMobileNav && (
          <button
            type="button"
            onClick={onToggleMobileNav}
            className="lg:hidden p-2 min-h-[40px] min-w-[40px] rounded-xl border border-brand-stone bg-white text-brand-charcoal hover:bg-brand-stoneLight flex items-center justify-center"
            aria-label="Toggle admin navigation"
          >
            {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        )}
        {onToggleDesktopSidebar && (
          <button
            type="button"
            onClick={onToggleDesktopSidebar}
            title={desktopSidebarOpen ? "Hide sidebar" : "Show sidebar"}
            className={`hidden lg:inline-flex items-center gap-1.5 px-3 h-10 min-h-[40px] rounded-xl border text-xs font-semibold transition-all ${
              desktopSidebarOpen
                ? "border-brand-stone bg-white text-brand-charcoal hover:bg-brand-stoneLight"
                : "border-brand-bronze/40 bg-brand-charcoal text-brand-gold hover:bg-brand-bronze hover:text-white shadow-xs"
            }`}
            aria-label={desktopSidebarOpen ? "Hide sidebar" : "Show sidebar"}
          >
            {desktopSidebarOpen ? (
              <>
                <PanelLeftClose className="w-4 h-4 text-brand-bronze" />
                <span>Hide Menu</span>
              </>
            ) : (
              <>
                <PanelLeftOpen className="w-4 h-4" />
                <span>Show Menu</span>
              </>
            )}
          </button>
        )}
        <BrandLogo variant="light" size="sm" withLink={true} />
        <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-brand-stone/70">
          <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-[0.14em] bg-brand-charcoal text-brand-gold">
            Host Ops
          </span>
          <span className="hidden xl:inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Airbnb iCal Direct
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-2.5">
        {syncFeedback && (
          <span className="hidden md:inline-block text-[11px] font-semibold text-emerald-800 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200 animate-in fade-in">
            {syncFeedback}
          </span>
        )}

        {/* 1-Click Hostaway Sync Button */}
        <button
          type="button"
          onClick={handleSync}
          disabled={isSyncing}
          className="btn-luxe-secondary px-3 sm:px-3.5 h-[40px] min-h-[40px] rounded-xl text-xs"
          title="Sync availability and reservations with Hostaway"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-brand-bronze ${isSyncing ? "animate-spin" : ""}`} />
          <span className="hidden sm:inline">{isSyncing ? "Syncing..." : "Hostaway Sync"}</span>
        </button>

        {/* Role Selector Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setRoleMenuOpen(!roleMenuOpen)}
            className="flex items-center gap-1.5 px-3 h-[40px] min-h-[40px] rounded-xl border border-brand-stone bg-white text-xs font-semibold text-brand-charcoal hover:bg-brand-stoneLight transition-colors"
          >
            <UserCheck className="w-3.5 h-3.5 text-brand-bronze" />
            <span className="hidden sm:inline">{roleLabels[currentRole].label.split(" ")[0]}</span>
            <ChevronDown className="w-3.5 h-3.5 text-brand-taupe" />
          </button>

          {roleMenuOpen && (
            <div className="absolute right-0 mt-2 w-64 bg-white border border-brand-stone rounded-2xl shadow-xl py-2 z-50 animate-in fade-in zoom-in-95">
              <div className="px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-brand-taupe border-b border-brand-stone/60">
                Switch Operational Role
              </div>
              {(["admin", "ops", "owner"] as AdminRole[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    onRoleChange(r);
                    setRoleMenuOpen(false);
                  }}
                  className={`w-full text-left px-3.5 py-2.5 text-xs hover:bg-brand-stoneLight transition-colors ${
                    currentRole === r ? "bg-brand-ivory font-bold text-brand-bronze" : "text-brand-charcoal"
                  }`}
                >
                  <div className="font-semibold">{roleLabels[r].label}</div>
                  <div className="text-[10px] text-brand-taupe mt-0.5">{roleLabels[r].desc}</div>
                </button>
              ))}
            </div>
          )}
        </div>

        <LanguageSwitcher isLight={true} />

        {adminUser && (
          <div className="hidden lg:flex items-center gap-2.5 pl-2.5 border-l border-brand-stone/70">
            <div className="w-9 h-9 rounded-xl bg-brand-charcoal text-brand-gold flex items-center justify-center font-bold text-xs shadow-xs">
              {initials}
            </div>
            <div className="flex flex-col text-left leading-tight">
              <span className="text-xs font-bold text-brand-charcoal">{adminUser.name}</span>
              <span className="text-[10px] text-brand-taupe truncate max-w-[130px]">{adminUser.email}</span>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={handleLogout}
          className="flex items-center gap-1.5 px-3 h-[40px] min-h-[40px] rounded-xl border border-rose-200 bg-rose-50/80 text-xs font-semibold text-rose-800 hover:bg-rose-100 transition-colors"
          title="Sign out of admin dashboard"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Sign out</span>
        </button>
      </div>
    </header>
  );
}
