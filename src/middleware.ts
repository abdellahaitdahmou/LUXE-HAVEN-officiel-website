import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME, verifySessionToken } from "@/lib/auth/session";

/**
 * Admin protection layer.
 *  - /admin/**                      → requires valid admin session (else redirect to /admin/login)
 *  - sensitive API routes            → requires valid admin session (else 401 JSON)
 * Public guest flows (search, property pages, quotes, holds, checkout, guest booking pass,
 * payment return, CMI callback, Hostaway webhook, owner lead submission) stay open.
 */
export async function middleware(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl;
  const method = req.method.toUpperCase();

  const isAdminPage = pathname === "/admin" || pathname.startsWith("/admin/");
  const isLoginPage = pathname === "/admin/login";

  const isProtectedApi =
    (pathname.startsWith("/api/admin/") && pathname !== "/api/admin/login" && pathname !== "/api/admin/logout") ||
    pathname === "/api/cmi/refund" ||
    (pathname === "/api/leads" && method === "GET") ||
    (pathname === "/api/hostaway/sync" && method === "POST") ||
    (pathname === "/api/hostaway/calendar" && method !== "GET") ||
    // Full reservation list (guest PII) is admin-only; single lookups by code/oid/id stay public for guest pages
    (pathname === "/api/bookings" &&
      method === "GET" &&
      !searchParams.get("code") &&
      !searchParams.get("oid") &&
      !searchParams.get("id"));

  if ((isAdminPage && !isLoginPage) || isProtectedApi) {
    const token = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
    const ok = await verifySessionToken(token);

    if (!ok) {
      if (isProtectedApi) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      const loginUrl = req.nextUrl.clone();
      loginUrl.pathname = "/admin/login";
      loginUrl.search = "";
      if (pathname !== "/admin") loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  // Already signed in → skip the login screen
  if (isLoginPage) {
    const token = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
    if (await verifySessionToken(token)) {
      const dest = req.nextUrl.clone();
      dest.pathname = "/admin";
      dest.search = "";
      return NextResponse.redirect(dest);
    }
  }

  const res = NextResponse.next();
  if (isAdminPage || pathname.startsWith("/api/admin/")) {
    res.headers.set("Cache-Control", "no-store");
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  return res;
}

export const config = {
  matcher: [
    "/admin",
    "/admin/:path*",
    "/api/admin/:path*",
    "/api/cmi/refund",
    "/api/leads",
    "/api/hostaway/sync",
    "/api/hostaway/calendar",
    "/api/bookings",
  ],
};
