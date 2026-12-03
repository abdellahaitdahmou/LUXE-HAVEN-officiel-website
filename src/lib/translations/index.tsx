"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import { en } from "./en";
import { fr } from "./fr";
import { ar } from "./ar";

export type Locale = "en" | "fr" | "ar";

export const translations = {
  en,
  fr,
  ar,
};

interface TranslationContextType {
  locale: Locale;
  t: typeof en;
  dir: "ltr" | "rtl";
  setLocale: (locale: Locale) => void;
  formatCurrency: (amount: number) => string;
}

const TranslationContext = createContext<TranslationContextType | undefined>(undefined);

export function TranslationProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("en");

  useEffect(() => {
    const saved = localStorage.getItem("luxe_haven_locale") as Locale;
    if (saved && (saved === "en" || saved === "fr" || saved === "ar")) {
      setLocaleState(saved);
    }
  }, []);

  const setLocale = (newLocale: Locale) => {
    setLocaleState(newLocale);
    localStorage.setItem("luxe_haven_locale", newLocale);
    if (newLocale === "ar") {
      document.documentElement.dir = "rtl";
      document.documentElement.lang = "ar";
    } else {
      document.documentElement.dir = "ltr";
      document.documentElement.lang = newLocale;
    }
  };

  useEffect(() => {
    if (locale === "ar") {
      document.documentElement.dir = "rtl";
      document.documentElement.lang = "ar";
    } else {
      document.documentElement.dir = "ltr";
      document.documentElement.lang = locale;
    }
  }, [locale]);

  const dir = locale === "ar" ? "rtl" : "ltr";
  const t = translations[locale] || translations.en;

  // Format currency with Moroccan standard
  const formatCurrency = (amount: number) => {
    const rounded = Math.round(amount);
    if (locale === "ar") {
      return `${rounded.toLocaleString("ar-MA")} د.م.`;
    } else if (locale === "fr") {
      return `${rounded.toLocaleString("fr-FR")} MAD`;
    }
    return `${rounded.toLocaleString("en-US")} MAD`;
  };

  return (
    <TranslationContext.Provider
      value={{
        locale,
        t,
        dir,
        setLocale,
        formatCurrency,
      }}
    >
      {children}
    </TranslationContext.Provider>
  );
}

export function useTranslation() {
  const context = useContext(TranslationContext);
  if (!context) {
    // Graceful fallback for components outside provider
    return {
      locale: "en" as Locale,
      t: en,
      dir: "ltr" as const,
      setLocale: () => {},
      formatCurrency: (amount: number) => `${Math.round(amount)} MAD`,
    };
  }
  return context;
}
