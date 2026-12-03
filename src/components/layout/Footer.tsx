"use client";

import React from "react";
import Link from "next/link";
import { BrandLogo } from "../brand/BrandLogo";
import { useTranslation } from "@/lib/translations";
import { ShieldCheck, Lock, CreditCard, Phone, Mail, MapPin } from "lucide-react";

export function Footer() {
  const { t } = useTranslation();

  return (
    <footer className="bg-brand-black text-brand-ivory border-t border-brand-stone/15 pt-16 pb-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10 pb-12 border-b border-brand-stone/20">
          {/* Brand info */}
          <div className="lg:col-span-2 space-y-4">
            <BrandLogo variant="dark" size="lg" />
            <p className="text-xs text-brand-taupe leading-relaxed max-w-sm mt-3">
              {t.footer.description}
            </p>
            <div className="pt-2 flex flex-col gap-2 text-xs text-brand-stone/80">
              <div className="flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 text-brand-gold" />
                <span>Marina d'Agadir & Hivernage Marrakech, {t.common.morocco}</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-brand-gold" />
                <a href="tel:+212528813305" className="hover:text-brand-gold transition-colors">
                  +212528813305
                </a>
              </div>
              <div className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-brand-gold" />
                <a href="mailto:service@luxehaven.ma" className="hover:text-brand-gold transition-colors">
                  service@luxehaven.ma
                </a>
              </div>
            </div>
          </div>

          {/* Destinations */}
          <div>
            <h4 className="text-xs uppercase tracking-[0.2em] font-semibold text-brand-gold mb-4">
              {t.footer.destinationsTitle}
            </h4>
            <ul className="space-y-2.5 text-xs text-brand-stone/90">
              <li>
                <Link href="/search?city=agadir" className="hover:text-brand-gold transition-colors">
                  Agadir Bay & Founty
                </Link>
              </li>
              <li>
                <Link href="/search?city=tamraght" className="hover:text-brand-gold transition-colors">
                  Tamraght & Taghazout
                </Link>
              </li>
              <li>
                <Link href="/search?city=anza" className="hover:text-brand-gold transition-colors">
                  Anza Oceanfront
                </Link>
              </li>
              <li>
                <Link href="/search?city=marrakech" className="hover:text-brand-gold transition-colors">
                  Marrakech Villas
                </Link>
              </li>
              <li>
                <Link href="/search?city=tiznit" className="hover:text-brand-gold transition-colors">
                  Tiznit & Mirleft
                </Link>
              </li>
            </ul>
          </div>

          {/* Company & Owners */}
          <div>
            <h4 className="text-xs uppercase tracking-[0.2em] font-semibold text-brand-gold mb-4">
              {t.footer.companyTitle}
            </h4>
            <ul className="space-y-2.5 text-xs text-brand-stone/90">
              <li>
                <Link href="/about" className="hover:text-brand-gold transition-colors">
                  {t.footer.aboutCollection}
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-brand-gold transition-colors">
                  {t.footer.conciergeSupport}
                </Link>
              </li>
              <li>
                <Link href="/faq" className="hover:text-brand-gold transition-colors">
                  {t.footer.guestFaq}
                </Link>
              </li>
            </ul>
          </div>

          {/* Legal & CMI Payment */}
          <div>
            <h4 className="text-xs uppercase tracking-[0.2em] font-semibold text-brand-gold mb-4">
              {t.footer.secureTitle}
            </h4>
            <div className="space-y-3 text-xs text-brand-stone/80">
              <p className="text-[11px] leading-relaxed">
                {t.footer.secureDesc}
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="px-2 py-1 rounded bg-white/10 text-[10px] font-bold tracking-wider text-brand-ivory border border-white/15">
                  BANK TRANSFER
                </span>
                <span className="px-2 py-1 rounded bg-white/10 text-[10px] font-bold tracking-wider text-brand-ivory border border-white/15">
                  VIREMENT MAD
                </span>
                <span className="px-2 py-1 rounded bg-white/10 text-[10px] font-bold tracking-wider text-brand-ivory border border-white/15">
                  RIB / IBAN
                </span>
                <span className="px-2 py-1 rounded bg-white/10 text-[10px] font-bold tracking-wider text-brand-ivory border border-white/15">
                  FIRM POLICY
                </span>
              </div>
              <ul className="space-y-1.5 pt-2 text-[11px]">
                <li>
                  <Link href="/policies/terms" className="hover:text-brand-gold transition-colors">
                    {t.footer.terms}
                  </Link>
                </li>
                <li>
                  <Link href="/policies/mixed-groups" className="hover:text-brand-gold transition-colors">
                    {t.footer.mixedGroups}
                  </Link>
                </li>
                <li>
                  <Link href="/policies/cancellation" className="hover:text-brand-gold transition-colors">
                    {t.footer.cancellation}
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between text-[11px] text-brand-taupe gap-4">
          <p>© {new Date().getFullYear()} LUXE HAVEN SARL. {t.footer.rights}</p>
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1 text-emerald-400">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{t.footer.hostawayVerified}</span>
            </span>
            <span>•</span>
            <span className="flex items-center gap-1 text-brand-gold">
              <Lock className="w-3.5 h-3.5" />
              <span>{t.footer.cmiEncrypted}</span>
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
