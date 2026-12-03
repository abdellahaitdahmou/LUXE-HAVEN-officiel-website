"use client";

import React from "react";
import Link from "next/link";

interface BrandLogoProps {
  className?: string;
  variant?: "dark" | "light"; // "dark" = for dark background, "light" = for ivory/white background
  size?: "sm" | "md" | "lg" | "xl";
  layout?: "horizontal" | "stacked";
  withLink?: boolean;
}

export function BrandLogo({
  className = "",
  variant = "light",
  size = "md",
  withLink = true,
}: BrandLogoProps) {
  const heights = {
    sm: "h-12 sm:h-14",
    md: "h-14 sm:h-16",
    lg: "h-20 sm:h-24",
    xl: "h-28 sm:h-36",
  }[size];

  const isLight = variant === "light";

  // Use the exact uploaded logo with transparent background (rich gold on light, luminous gold on dark)
  const logoSrc = isLight
    ? "/brand/logo-transparent.png?v=3"
    : "/brand/logo-dark-transparent.png?v=3";

  const content = (
    <div className={`flex items-center select-none ${className}`}>
      <img
        src={logoSrc}
        alt="LUXE HAVEN"
        className={`${heights} w-auto object-contain transition-transform duration-300 hover:scale-105`}
      />
    </div>
  );

  if (withLink) {
    return (
      <Link href="/" className="inline-block transition-opacity hover:opacity-95">
        {content}
      </Link>
    );
  }

  return content;
}
