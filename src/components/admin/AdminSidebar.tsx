"use client";

import React from "react";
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
} from "lucide-react";

interface AdminSidebarProps {
  currentRole: AdminRole;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export function AdminSidebar({
  currentRole,
  mobileOpen = false,
  onCloseMobile,
}: AdminSidebarProps) {
  const pathname = usePathname();

  const navGroups = [
    {
      title: "Operations",
      items: [
        { label: "Daily Operations", href: "/admin", icon: LayoutDashboard, roles: ["admin", "ops"] },
        { label: "Calendar", href: "/admin/calendar", icon: CalendarDays, roles: ["admin", "ops", "owner"] },
        { label: "Reservations", href: "/admin/reservations", icon: BookmarkCheck, roles: ["admin", "ops"] },
        { label: "Listings", href: "/admin/listings", icon: Building, roles: ["admin", "ops", "owner"] },
        { label: "Guest Inbox", href: "/admin/inbox", icon: Mail, roles: ["admin", "ops"] },
      ],
    },
    {
      title: "Finance & Growth",
      items: [
        { label: "CMI Payments", href: "/admin/payments", icon: CreditCard, roles: ["admin"] },
        { label: "Reports", href: "/admin/reports", icon: BarChart3, roles: ["admin"] },
        { label: "Owner Leads", href: "/admin/leads", icon: UserPlus, roles: ["admin"] },
        { label: "Settings", href: "/admin/settings", icon: Settings, roles: ["admin"] },
      ],
    },
  ];

  const renderSidebarContent = () => (
    <div className="flex flex-col justify-between h-full py-6">
      <div className="space-y-6 px-3">
        {navGroups.map((group) => {
          const visibleItems = group.items.filter((item) => item.roles.includes(currentRole));
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.title} className="space-y-1">
              <div className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-brand-gold/65">
                {group.title}
              </div>
              {visibleItems.map((item) => {
                const isActive = pathname === item.href;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onCloseMobile}
                    className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium transition-all ${
                      isActive
                        ? "bg-gradient-to-r from-[#DFBA69] to-[#EBD08E] text-brand-black font-bold shadow-md"
                        : "text-brand-ivory/80 hover:bg-white/8 hover:text-white"
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? "text-brand-black" : "text-brand-gold"}`} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          );
        })}
      </div>

      <div className="px-4 pt-5 border-t border-white/10 space-y-3">
        <Link
          href="/"
          target="_blank"
          className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-brand-ivory/90 hover:text-brand-gold transition-colors"
        >
          <span>View Public Site</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </Link>
        <div className="px-2 flex items-center gap-2 text-[11px] text-brand-taupe">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>
            Hostaway: <strong className="text-emerald-400">Live (151810)</strong>
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-60 shrink-0 bg-[#1B1814] text-brand-ivory border-r border-brand-gold/15 flex-col min-h-[calc(100vh-68px)] print:hidden">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Slide-over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex print:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] bg-[#1B1814] text-brand-ivory h-full shadow-2xl border-r border-brand-gold/20">
            {renderSidebarContent()}
          </aside>
        </div>
      )}
    </>
  );
}
