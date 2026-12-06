"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AdminRole } from "./AdminHeader";
import {
  CalendarDays,
  LayoutDashboard,
  BookmarkCheck,
  Building,
  Mail,
  CreditCard,
  BarChart3,
  UserPlus,
  Settings,
  ExternalLink,
  ShieldCheck,
  PanelLeftClose,
  X,
  KeyRound,
  Link2,
  Building2,
  QrCode,
  ClipboardCheck,
} from "lucide-react";

interface AdminSidebarProps {
  currentRole: AdminRole;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  desktopOpen?: boolean;
  onToggleDesktop?: () => void;
}

export function AdminSidebar({
  currentRole,
  mobileOpen = false,
  onCloseMobile,
  desktopOpen = true,
  onToggleDesktop,
}: AdminSidebarProps) {
  const pathname = usePathname();
  const [currentTab, setCurrentTab] = useState("");

  useEffect(() => {
    const syncTab = () => {
      if (typeof window !== "undefined") {
        setCurrentTab(new URLSearchParams(window.location.search).get("tab") || "");
      }
    };
    syncTab();
    window.addEventListener("popstate", syncTab);
    return () => window.removeEventListener("popstate", syncTab);
  }, [pathname]);

  const navGroups = [
    {
      title: "Operations",
      items: [
        { label: "Daily Operations", href: "/admin", icon: LayoutDashboard, roles: ["admin", "ops"] },
        { label: "Calendar", href: "/admin/calendar", icon: CalendarDays, roles: ["admin", "ops", "owner"] },
        { label: "Reservations", href: "/admin/reservations", icon: BookmarkCheck, roles: ["admin", "ops"] },
        { label: "Listings", href: "/admin/listings", icon: Building, roles: ["admin", "ops", "owner"] },
        { label: "Airbnb iCal Sync", href: "/admin/airbnb-sync", icon: Link2, roles: ["admin", "ops"] },
        { label: "Check-In Templates", href: "/admin/check-in-templates", icon: KeyRound, roles: ["admin", "ops"] },
        { label: "Guest Inbox", href: "/admin/inbox", icon: Mail, roles: ["admin", "ops"] },
      ],
    },
    {
      title: "Building Check-in",
      items: [
        { label: "Buildings", href: "/admin/building-checkin?tab=buildings", icon: Building2, roles: ["admin", "ops"] },
        { label: "Guard Links", href: "/admin/building-checkin?tab=links", icon: QrCode, roles: ["admin", "ops"] },
        { label: "Check-ins", href: "/admin/building-checkin?tab=checkins", icon: ClipboardCheck, roles: ["admin", "ops"] },
      ],
    },
    {
      title: "Finance & Growth",
      items: [
        { label: "Bank & Payments", href: "/admin/payments", icon: CreditCard, roles: ["admin"] },
        { label: "Reports", href: "/admin/reports", icon: BarChart3, roles: ["admin"] },
        { label: "Owner Leads", href: "/admin/leads", icon: UserPlus, roles: ["admin"] },
        { label: "Settings", href: "/admin/settings", icon: Settings, roles: ["admin"] },
      ],
    },
  ];

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex flex-col justify-between h-full py-5">
      <div className="space-y-5 px-3.5">
        {/* Sidebar Top Console Bar with Quick Hide Button */}
        <div className="flex items-center justify-between px-2.5 pb-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-brand-gold shadow-[0_0_8px_rgba(223,186,105,0.8)]" />
            <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand-ivory/90">
              Host Console
            </span>
          </div>
          {isMobile ? (
            <button
              type="button"
              onClick={onCloseMobile}
              className="p-1.5 rounded-lg text-brand-ivory/70 hover:text-white hover:bg-white/10 transition-colors"
              aria-label="Close navigation menu"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            onToggleDesktop && (
              <button
                type="button"
                onClick={onToggleDesktop}
                title="Hide sidebar"
                className="p-1.5 rounded-lg text-brand-ivory/65 hover:text-brand-gold hover:bg-white/10 transition-colors"
                aria-label="Hide sidebar"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            )
          )}
        </div>

        {navGroups.map((group) => {
          const visibleItems = group.items.filter((item) => item.roles.includes(currentRole));
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.title} className="space-y-1">
              <div className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-brand-gold/60">
                {group.title}
              </div>
              {visibleItems.map((item) => {
                const [itemPath, itemQuery] = item.href.split("?");
                const itemTab = itemQuery ? new URLSearchParams(itemQuery).get("tab") : "";
                const isActive = itemTab
                  ? pathname === itemPath && (currentTab === itemTab || (!currentTab && itemTab === "buildings"))
                  : pathname === item.href;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => {
                      if (itemTab) setCurrentTab(itemTab);
                      onCloseMobile?.();
                    }}
                    className={`group flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs transition-all duration-200 ${
                      isActive
                        ? "bg-gradient-to-r from-[#DFBA69] via-[#E7CA83] to-[#DFBA69] text-[#181511] font-bold shadow-[0_8px_20px_-6px_rgba(223,186,105,0.55)]"
                        : "text-brand-ivory/80 font-medium hover:bg-white/[0.07] hover:text-white hover:translate-x-0.5"
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 transition-colors ${
                        isActive ? "text-[#181511]" : "text-brand-gold/85 group-hover:text-brand-gold"
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          );
        })}
      </div>

      <div className="px-4 pt-4 border-t border-white/10 space-y-3">
        <Link
          href="/"
          target="_blank"
          className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-brand-ivory/90 hover:text-brand-gold transition-all"
        >
          <span>View Public Site</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </Link>
        <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center gap-2 text-[11px] text-brand-ivory/80">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span className="truncate">
            Airbnb Sync: <strong className="text-emerald-400">Direct iCal</strong>
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Collapsible / Hideable Sidebar */}
      <aside
        className={`hidden lg:flex shrink-0 bg-gradient-to-b from-[#1A1713] via-[#1F1B16] to-[#14110E] text-brand-ivory flex-col min-h-[calc(100vh-68px)] print:hidden transition-all duration-300 ease-in-out overflow-hidden ${
          desktopOpen ? "w-64 border-r border-[#DFBA69]/20 opacity-100" : "w-0 border-r-0 opacity-0 pointer-events-none"
        }`}
      >
        <div className="w-64 h-full">{renderSidebarContent(false)}</div>
      </aside>

      {/* Mobile Slide-over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex print:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 w-68 max-w-[82vw] bg-gradient-to-b from-[#1A1713] via-[#1F1B16] to-[#14110E] text-brand-ivory h-full shadow-2xl border-r border-[#DFBA69]/25 overflow-y-auto">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
