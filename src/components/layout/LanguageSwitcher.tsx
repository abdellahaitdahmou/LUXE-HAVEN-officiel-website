"use client";

import React, { useState, useRef, useEffect } from "react";
import { useTranslation, Locale } from "@/lib/translations";
import { Globe, Check } from "lucide-react";

export function LanguageSwitcher({ isLight = false }: { isLight?: boolean }) {
  const { locale, setLocale } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const languages: { code: Locale; label: string; flag: string }[] = [
    { code: "en", label: "English", flag: "🇬🇧" },
    { code: "fr", label: "Français", flag: "🇫🇷" },
    { code: "ar", label: "العربية", flag: "🇲🇦" },
  ];

  const current = languages.find((l) => l.code === locale) || languages[0];

  return (
    <div className="relative inline-block text-left" ref={ref}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label="Select language"
        className={`flex items-center gap-2 px-3.5 h-10 min-h-[40px] rounded-full border text-xs font-semibold tracking-wide transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 ${
          isLight
            ? "border-brand-stone bg-white/95 text-brand-charcoal hover:border-brand-bronze hover:text-brand-bronze shadow-xs"
            : "border-brand-gold/30 bg-brand-charcoal/80 text-brand-ivory hover:border-brand-gold hover:bg-brand-charcoal"
        }`}
      >
        <Globe className={`w-3.5 h-3.5 ${isLight ? "text-brand-bronze" : "text-brand-gold"}`} />
        <span className="font-semibold">{current.code.toUpperCase()}</span>
      </button>

      {isOpen && (
        <div
          className="absolute right-0 mt-2 w-44 rounded-xl border border-brand-stone bg-white shadow-xl py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100"
          role="menu"
        >
          <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-brand-taupe border-b border-brand-stone/60">
            Select Language
          </div>
          {languages.map((lang) => (
            <button
              key={lang.code}
              type="button"
              onClick={() => {
                setLocale(lang.code);
                setIsOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 min-h-[44px] text-xs transition-colors ${
                locale === lang.code
                  ? "bg-brand-ivory font-bold text-brand-bronze"
                  : "text-brand-charcoal hover:bg-brand-stoneLight"
              }`}
            >
              <div className="flex items-center gap-2">
                <span>{lang.flag}</span>
                <span className={lang.code === "ar" ? "font-arabic" : ""}>{lang.label}</span>
              </div>
              {locale === lang.code && <Check className="w-3.5 h-3.5 text-brand-bronze" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
