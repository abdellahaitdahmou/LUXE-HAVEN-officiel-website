import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import {
  ADMIN_COOKIE_NAME,
  ADMIN_SESSION_TTL_SECONDS,
  createSessionToken,
  safeEqual,
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";

// Simple in-memory brute-force throttle: 5 failed attempts / 15 min / IP
const attempts = new Map<string, { count: number; first: number }>();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;

function clientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    req.headers.get("x-real-ip") ||
    "local"
  );
}

function verifyScrypt(password: string, stored: string): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const parts = stored.split("$");
      if (parts.length !== 3 || parts[0] !== "scrypt") return resolve(false);
      const salt = Buffer.from(parts[1], "hex");
      const expectedKey = Buffer.from(parts[2], "hex");
      crypto.scrypt(password, salt, expectedKey.length, (err, derivedKey) => {
        if (err) return resolve(false);
        resolve(crypto.timingSafeEqual(derivedKey, expectedKey));
      });
    } catch {
      resolve(false);
    }
  });
}

export async function POST(req: NextRequest) {
  const ip = clientIp(req);
  const now = Date.now();
  const rec = attempts.get(ip);
  if (rec && now - rec.first > WINDOW_MS) attempts.delete(ip);

  const current = attempts.get(ip);
  if (current && current.count >= MAX_ATTEMPTS) {
    const retryAfter = Math.ceil((WINDOW_MS - (now - current.first)) / 1000);
    return NextResponse.json(
      { error: "Too many failed attempts. Try again later." },
      { status: 429, headers: { "Retry-After": String(retryAfter) } }
    );
  }

  const sessionSecret = process.env.ADMIN_SESSION_SECRET;
  const envPassword = process.env.ADMIN_PASSWORD;
  const envEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const envName = process.env.ADMIN_NAME || "Administrator";
  const envAccountsRaw = process.env.ADMIN_ACCOUNTS;

  if (!sessionSecret || sessionSecret.length < 32 || (!envPassword && !envAccountsRaw)) {
    return NextResponse.json(
      { error: "Admin login is not configured on the server." },
      { status: 500 }
    );
  }

  let email = "";
  let password = "";
  try {
    const body = await req.json();
    email = String(body?.email ?? "").trim().toLowerCase();
    password = String(body?.password ?? "");
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  let authenticatedAdmin: { name: string; email: string } | null = null;

  // 1. Check direct ADMIN_EMAIL & ADMIN_PASSWORD in environment
  if (envPassword) {
    const passwordMatch = await safeEqual(password, envPassword);
    const emailMatch = !envEmail || !email || email === envEmail;
    if (passwordMatch && emailMatch) {
      authenticatedAdmin = {
        name: envName,
        email: envEmail || email || "admin@luxehaven.ma",
      };
    }
  }

  // 2. Check accounts list from ADMIN_ACCOUNTS
  if (!authenticatedAdmin && envAccountsRaw) {
    try {
      const accounts = JSON.parse(envAccountsRaw);
      if (Array.isArray(accounts)) {
        for (const acc of accounts) {
          const accEmail = String(acc.email || "").trim().toLowerCase();
          if (email && accEmail && accEmail !== email) continue;

          let passMatch = false;
          if (acc.passwordHash) {
            passMatch = await verifyScrypt(password, acc.passwordHash);
          } else if (acc.password) {
            passMatch = await safeEqual(password, String(acc.password));
          }

          if (passMatch) {
            authenticatedAdmin = {
              name: String(acc.name || "Administrator"),
              email: accEmail || email,
            };
            break;
          }
        }
      }
    } catch {
      // Ignore JSON parse errors
    }
  }

  if (!authenticatedAdmin) {
    const prev = attempts.get(ip);
    attempts.set(ip, { count: (prev?.count || 0) + 1, first: prev?.first || now });
    // Small delay to mitigate brute force timing attacks
    await new Promise((r) => setTimeout(r, 600));
    return NextResponse.json({ error: "Incorrect email or password." }, { status: 401 });
  }

  attempts.delete(ip);
  const token = await createSessionToken({
    email: authenticatedAdmin.email,
    name: authenticatedAdmin.name,
  });

  if (!token) {
    return NextResponse.json({ error: "Session could not be created." }, { status: 500 });
  }

  const res = NextResponse.json({
    status: "ok",
    admin: authenticatedAdmin,
  });

  res.cookies.set(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ADMIN_SESSION_TTL_SECONDS,
  });

  return res;
}
