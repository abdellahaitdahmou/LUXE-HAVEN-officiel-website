import type { Metadata, Viewport } from "next";
import { TranslationProvider } from "@/lib/translations";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#050505",
};

export const metadata: Metadata = {
  title: "LUXE HAVEN | Exceptional Stays in Morocco",
  description:
    "Luxury apartments and villas in Agadir, Taghazout, and Marrakech. Direct bank transfer booking in MAD, verified availability calendars, and dedicated local Moroccan hospitality.",
  keywords: [
    "Luxe Haven",
    "Morocco luxury villa",
    "Agadir apartments",
    "Taghazout surf villa",
    "Marrakech luxury rental",
    "Direct bank transfer Morocco",
    "Morocco vacation rentals",
  ],
  authors: [{ name: "Luxe Haven Hospitality" }],
  icons: {
    icon: [
      { url: "/favicon.svg?v=6", type: "image/svg+xml" },
      { url: "/favicon.png?v=6", sizes: "64x64", type: "image/png" },
      { url: "/favicon-32x32.png?v=6", sizes: "32x32", type: "image/png" },
      { url: "/favicon.ico?v=6" },
    ],
    apple: [
      { url: "/apple-touch-icon.png?v=6", sizes: "180x180", type: "image/png" },
    ],
  },
  openGraph: {
    title: "LUXE HAVEN | Exceptional Moroccan Hospitality",
    description: "Curated apartments and villas in Morocco with transparent direct booking in MAD.",
    locale: "en_US",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" dir="ltr">
      <body className="font-sans min-h-screen bg-brand-ivory text-brand-charcoal antialiased">
        <TranslationProvider>{children}</TranslationProvider>
      </body>
    </html>
  );
}
