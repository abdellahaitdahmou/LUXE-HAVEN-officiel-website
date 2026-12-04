"use client";

import React, { useState } from "react";
import { usePathname } from "next/navigation";
import { AdminHeader, AdminRole } from "@/components/admin/AdminHeader";
import { AdminSidebar } from "@/components/admin/AdminSidebar";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [currentRole, setCurrentRole] = useState<AdminRole>("admin");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);

  // Login screen renders without the dashboard chrome
  if (pathname === "/admin/login") {
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen bg-brand-ivory flex flex-col font-sans">
      <AdminHeader
        currentRole={currentRole}
        onRoleChange={(newRole) => setCurrentRole(newRole)}
        mobileNavOpen={mobileNavOpen}
        onToggleMobileNav={() => setMobileNavOpen((prev) => !prev)}
        desktopSidebarOpen={desktopSidebarOpen}
        onToggleDesktopSidebar={() => setDesktopSidebarOpen((prev) => !prev)}
      />

      <div className="flex-1 flex overflow-hidden">
        <AdminSidebar
          currentRole={currentRole}
          mobileOpen={mobileNavOpen}
          onCloseMobile={() => setMobileNavOpen(false)}
          desktopOpen={desktopSidebarOpen}
          onToggleDesktop={() => setDesktopSidebarOpen((prev) => !prev)}
        />
        <main className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-6 lg:p-8 transition-all duration-300">
          {children}
        </main>
      </div>
    </div>
  );
}
