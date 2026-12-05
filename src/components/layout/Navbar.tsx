"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { BrandLogo } from "../brand/BrandLogo";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { useTranslation } from "@/lib/translations";
import { Menu, X, MessageSquare, Compass, Home, Shield } from "lucide-react";

interface NavbarProps {
  variant?: "dark" | "light";
}

export function Navbar({ variant = "light" }: NavbarProps) {
  const { t, locale } = useTranslation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [hiddenOnScroll, setHiddenOnScroll] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const lastScrollY = useRef(0);
  const scrollDelta = useRef(0);
  const ticking = useRef(false);

  useEffect(() => {
    const updateHeader = () => {
      const currentY = Math.max(0, window.scrollY || 0);
      const diff = currentY - lastScrollY.current;

      setIsScrolled(currentY > 24);

      if (mobileMenuOpen || currentY < 100) {
        setHiddenOnScroll(false);
        scrollDelta.current = 0;
        lastScrollY.current = currentY;
        ticking.current = false;
        return;
      }

      // Accumulate directional delta to prevent jitter on trackpad/touch bounce
      if ((diff > 0 && scrollDelta.current < 0) || (diff < 0 && scrollDelta.current > 0)) {
        scrollDelta.current = 0;
      }
      scrollDelta.current += diff;

      if (scrollDelta.current > 48 && currentY > 140) {
        setHiddenOnScroll(true);
        scrollDelta.current = 0;
      } else if (scrollDelta.current < -16) {
        setHiddenOnScroll(false);
        scrollDelta.current = 0;
      }

      lastScrollY.current = currentY;
      ticking.current = false;
    };

    const handleScroll = () => {
      if (!ticking.current) {
        ticking.current = true;
        window.requestAnimationFrame(updateHeader);
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [mobileMenuOpen]);

  const isLight = variant === "light";

  return (
    <header
      className={`sticky top-0 z-40 w-full transition-all duration-300 ease-out will-change-transform ${
        hiddenOnScroll ? "-translate-y-full pointer-events-none" : "translate-y-0"
      } ${
        isLight
          ? isScrolled
            ? "bg-[#FAF7EF]/92 backdrop-blur-xl border-b border-brand-stone/80 shadow-[0_8px_30px_-12px_rgba(33,29,24,0.14)]"
            : "bg-[#FAF7EF]/95 backdrop-blur-md border-b border-brand-stone/50"
          : isScrolled
          ? "bg-brand-black/92 backdrop-blur-xl border-b border-brand-stone/30 shadow-lg"
          : "bg-brand-black/95 backdrop-blur-md border-b border-brand-stone/20"
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div
          className={`flex items-center justify-between transition-all duration-300 ${
            isScrolled ? "h-14 sm:h-16" : "h-16 sm:h-20"
          }`}
        >
          {/* Brand Mark */}
          <div className="flex-shrink-0 flex items-center">
            <BrandLogo variant={isLight ? "light" : "dark"} size="md" />
          </div>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-7">
            <Link
              href="/"
              className={`text-xs uppercase tracking-[0.16em] transition-colors font-semibold py-2 ${
                isLight
                  ? "text-brand-charcoal/80 hover:text-brand-bronze"
                  : "text-brand-ivory/80 hover:text-brand-gold"
              }`}
            >
              {t.nav.home}
            </Link>
            <Link
              href="/search"
              className={`text-xs uppercase tracking-[0.16em] transition-colors font-semibold py-2 ${
                isLight
                  ? "text-brand-charcoal/80 hover:text-brand-bronze"
                  : "text-brand-ivory/80 hover:text-brand-gold"
              }`}
            >
              {t.nav.stays}
            </Link>
            <div className="relative group">
              <span
                className={`text-xs uppercase tracking-[0.16em] transition-colors font-semibold py-2 cursor-pointer flex items-center gap-1 ${
                  isLight
                    ? "text-brand-charcoal/80 hover:text-brand-bronze"
                    : "text-brand-ivory/80 hover:text-brand-gold"
                }`}
              >
                {t.nav.destinations}
              </span>
              <div className="absolute top-full -left-2 w-48 pt-2 hidden group-hover:block z-50">
                <div
                  className={`border rounded-xl p-2 shadow-2xl backdrop-blur-lg ${
                    isLight
                      ? "bg-white border-brand-stone text-brand-charcoal"
                      : "bg-brand-charcoal border-brand-stone/30 text-brand-ivory"
                  }`}
                >
                  {[
                    { name: "Agadir Bay", slug: "agadir" },
                    { name: "Tamraght & Taghazout", slug: "tamraght" },
                    { name: "Anza Coast", slug: "anza" },
                    { name: "Marrakech Villas", slug: "marrakech" },
                    { name: "Tiznit & South", slug: "tiznit" },
                  ].map((dest) => (
                    <Link
                      key={dest.slug}
                      href={`/search?city=${dest.slug}`}
                      className={`block px-3 py-2 text-xs rounded-lg transition-colors ${
                        isLight
                          ? "text-brand-charcoal hover:bg-brand-stoneLight hover:text-brand-bronze"
                          : "text-brand-ivory/90 hover:text-brand-gold hover:bg-white/5"
                      }`}
                    >
                      {dest.name}
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          </nav>

          {/* Actions & Utilities */}
          <div className="hidden md:flex items-center gap-3">
            {/* Currency Pill */}
            <div
              className={`flex items-center gap-2 px-3.5 h-10 min-h-[40px] rounded-full border text-xs font-semibold tracking-wider select-none ${
                isLight
                  ? "border-brand-stone bg-white/95 text-brand-charcoal shadow-xs"
                  : "border-brand-stone/30 bg-white/5 text-brand-ivory"
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-emerald-500/20"></span>
              <span>MAD</span>
            </div>

            {/* Language Switcher */}
            <LanguageSwitcher isLight={isLight} />

            {/* WhatsApp Concierge */}
            <a
              href="https://wa.me/212661000000?text=Hello%20Luxe%20Haven%2C%20I%20would%20like%20to%20inquire%20about%20a%20luxury%20stay"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="WhatsApp Concierge"
              className={`flex items-center gap-2 px-4 h-10 min-h-[40px] rounded-full text-xs font-semibold transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 ${
                isLight
                  ? "bg-emerald-50/90 text-emerald-900 border border-emerald-300/80 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 shadow-xs"
                  : "bg-white/10 text-brand-ivory hover:bg-emerald-600"
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0" />
              <span>WhatsApp</span>
            </a>
          </div>

          {/* Mobile Menu Button */}
          <div className="flex items-center gap-2 md:hidden">
            <LanguageSwitcher isLight={isLight} />
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className={`p-2 min-h-[44px] min-w-[44px] rounded-lg transition-colors flex items-center justify-center ${
                isLight
                  ? "text-brand-charcoal hover:bg-brand-stoneLight"
                  : "text-brand-ivory hover:bg-white/10"
              }`}
              aria-label="Toggle Navigation Menu"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className={`md:hidden border-t px-4 pt-4 pb-6 space-y-3 max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain animate-in slide-in-from-top duration-200 ${
            isLight
              ? "bg-white border-brand-stone text-brand-charcoal"
              : "bg-brand-charcoal border-brand-stone/20 text-brand-ivory"
          }`}
        >
          <Link
            href="/"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center gap-3 px-4 py-3 min-h-[44px] text-sm hover:bg-brand-stoneLight/50 rounded-xl font-medium"
          >
            <Home className="w-4 h-4 text-brand-bronze" />
            <span>{t.nav.home}</span>
          </Link>
          <Link
            href="/search"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center gap-3 px-4 py-3 min-h-[44px] text-sm hover:bg-brand-stoneLight/50 rounded-xl font-medium"
          >
            <Compass className="w-4 h-4 text-brand-bronze" />
            <span>{t.nav.stays}</span>
          </Link>
          <div className="border-t border-brand-stone/40 pt-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-brand-taupe px-4 mb-2">
              {t.footer.popularDestinations}
            </div>
            <div className="grid grid-cols-2 gap-2 px-2">
              {[
                { name: "Agadir", slug: "agadir" },
                { name: "Tamraght", slug: "tamraght" },
                { name: "Anza", slug: "anza" },
                { name: "Marrakech", slug: "marrakech" },
              ].map((c) => (
                <Link
                  key={c.slug}
                  href={`/search?city=${c.slug}`}
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-3 py-2 text-xs text-brand-charcoal bg-brand-ivory rounded-lg text-center font-medium"
                >
                  {c.name}
                </Link>
              ))}
            </div>
          </div>
          <div className="border-t border-brand-stone/40 pt-4 flex flex-col gap-2">
            <a
              href="https://wa.me/212661000000?text=Hello%20Luxe%20Haven%2C%20I%20would%20like%20to%20inquire%20about%20a%20stay"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 px-4 py-3 min-h-[44px] rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-sm font-medium"
            >
              <MessageSquare className="w-4 h-4 text-emerald-600" />
              <span>{t.footer.whatsappConcierge}</span>
            </a>
          </div>
        </div>
      )}
    </header>
  );
}
