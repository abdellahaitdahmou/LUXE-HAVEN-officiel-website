"use client";

import React, { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { Lock, Mail, AlertCircle, Loader2, Eye, EyeOff, ShieldCheck } from "lucide-react";

function LoginForm() {
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Sign-in failed");
        setLoading(false);
        return;
      }
      // Only allow same-site relative redirects
      const next = searchParams.get("next") || "/admin";
      window.location.href = next.startsWith("/admin") ? next : "/admin";
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF7EF] relative flex items-center justify-center p-4 overflow-hidden">
      {/* Subtle Champagne Gold Architectural Glow */}
      <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_60%_50%_at_50%_20%,_rgba(223,186,105,0.22)_0%,_transparent_70%)]" />

      <div className="relative z-10 w-full max-w-md bg-white rounded-3xl border border-brand-gold/40 shadow-2xl p-8 sm:p-10 space-y-6">
        <div className="text-center space-y-3">
          <div className="flex justify-center">
            <BrandLogo variant="light" size="md" withLink={false} />
          </div>
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-ivory border border-brand-stone text-[10px] font-bold uppercase tracking-[0.18em] text-brand-bronze">
              <ShieldCheck className="w-3.5 h-3.5 text-brand-gold" />
              Host Operations Portal
            </span>
            <h1 className="font-serif text-2xl font-bold text-brand-charcoal mt-3">
              Luxe Haven Admin
            </h1>
            <p className="text-xs text-brand-taupe mt-1">
              Authorized Management Access • Hostaway #151810
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-brand-taupe mb-1.5">
              Admin Email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-taupe" />
              <input
                type="email"
                autoFocus
                autoComplete="username email"
                placeholder="admin@luxehaven.ma"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full min-h-[46px] pl-10 pr-3.5 border border-brand-stone rounded-xl text-sm text-brand-charcoal focus:outline-none focus:ring-2 focus:ring-brand-bronze bg-brand-ivory/35"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-brand-taupe mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-taupe" />
              <input
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter admin password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full min-h-[46px] pl-10 pr-10 border border-brand-stone rounded-xl text-sm text-brand-charcoal focus:outline-none focus:ring-2 focus:ring-brand-bronze bg-brand-ivory/35"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-brand-taupe hover:text-brand-charcoal transition-colors p-1"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs animate-in fade-in">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !password || !email}
            className="btn-luxe-primary w-full min-h-[48px] rounded-xl text-sm disabled:opacity-50"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{loading ? "Signing in..." : "Sign in to Dashboard"}</span>
          </button>
        </form>

        <div className="text-center pt-2 border-t border-brand-stone/60">
          <p className="text-[11px] text-brand-taupe">
            Protected by encrypted HMAC session cookies.
          </p>
        </div>
      </div>
    </div>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
