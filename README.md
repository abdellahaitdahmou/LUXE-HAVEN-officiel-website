# LUXE HAVEN — Moroccan Hospitality Booking Platform & Operations Dashboard

Production-ready direct-booking website and Airbnb-inspired property management dashboard for **LUXE HAVEN**, a premier Moroccan hospitality brand.

---

## 1. Architecture & Design Tokens

Built with **Next.js 14 App Router, TypeScript, Tailwind CSS, shadcn/ui principles, Lucide Icons, and Supabase Postgres/RLS schema**.

### Moroccan Brand Palette (Designed around the Architectural Mark)

| Token | Hex | Application |
|---|---|---|
| **Signature black** | `#050505` | Brand headers, footers, logo backdrops |
| **Charcoal ink** | `#211D18` | Headlines, body copy, admin navigation rail |
| **Champagne gold** | `#E7CC8B` | Primary buttons on dark sections, architectural emblem, accents |
| **Deep bronze** | `#76531E` | Primary buttons on light surfaces, links, active tabs |
| **Warm ivory** | `#FAF7EF` | Website backgrounds, editorial sections |
| **Soft white** | `#FFFFFF` | Property cards, checkout panels, admin dialogs |
| **Warm stone** | `#E5DED1` | Borders, subtle dividers |
| **Muted taupe** | `#6B6256` | Secondary typography, metadata |

### Localization & Timezone
- **Languages**: English (`en`), Français (`fr`), and العربية (`ar`) with true layout-level RTL (`dir="rtl"`).
- **Default Currency**: **MAD** (Moroccan Dirham).
- **Timezone**: `Africa/Casablanca`. Stays are modeled as local date ranges with checkout day excluded.

---

## 2. Complete Routes Map

### Public Guest Journey
- `/` — Homepage: prominent search (destination, dates, guests), featured stays, destination collections (Agadir, Tamraght, Anza, Marrakech, Tiznit), direct-booking CTA.
- `/search` — Search results: price slider, property type filter, bedrooms, list/map switch, persistent URL state.
- `/properties/[id]` — Property page: full-screen photo gallery, rooms/beds, amenities, house rules, Moroccan mixed-group regulations, interactive booking panel with date picker & itemized quote.
- `/checkout/[id]` — Guest checkout: contact info, accepted policy version, 15-minute anti-overbooking hold, signed CMI payment redirect.
- `/payment/simulator` — Interactive CMI hosted 3D Secure test adapter for merchant QA and verification.
- `/payment/return` — CMI status verification return page.
- `/booking/[code]` — Secure guest pass: receipt, check-in guide, WiFi password, key safe pin.
- `/list-with-us` — Property owner acquisition landing page & inquiry funnel.
- `/about`, `/contact`, `/faq`, `/policies/[slug]` — Company and legal policy pages.

### Hostaway Admin Operations Dashboard
- `/admin` — **Today**: arrivals, departures, upcoming stays, pending payments, sync health.
- `/admin/calendar` — **Airbnb-Inspired Calendar**: multi-property timeline with sticky property names & date headers, today marker, reservation bars, range selection editor for rates & blocks, and single-property month/agenda view.
- `/admin/reservations` — Full reservations list, channel filtering (Direct, Airbnb, Booking.com), detail drawer, CMI refund actions.
- `/admin/listings` — 20 real Hostaway listings imported from account #151810, publication controls, featured toggles.
- `/admin/inbox` — Multi-channel guest messaging hub with draft vs sent status.
- `/admin/payments` — CMI settlement & transaction reconciliation table with partial and full refund execution.
- `/admin/reports` — Occupancy %, nights booked, direct revenue, channel breakdown in MAD.
- `/admin/leads` — Owner acquisition pipeline (New -> Contacted -> Qualified -> Closed).
- `/admin/settings` — Hostaway API credentials, CMI gateway settings, team roles.

---

## 3. Hostaway & CMI Integration

### Hostaway Public API Integration (Account #151810)
- **Token Exchange**: Server-side OAuth2 client credentials flow (`POST https://api.hostaway.com/v1/accessTokens`) with in-memory expiration caching.
- **Authoritative Inventory**: 20 real Moroccan properties with high-resolution photography, descriptions, house rules, and room layouts.
- **Calendar Synchronization**: Two-way sync for calendar availability and rates (`GET/PUT /v1/listings/{id}/calendar`).
- **Webhooks**: Idempotent processing at `/api/hostaway/webhook`.

### CMI Hosted Payment Integration (Morocco)
- **Form Parameters**: `clientid`, `amount`, `currency=504`, `oid`, `okUrl`, `failUrl`, `callbackUrl`, `storetype=3D_PAY_HOSTING`, `hashAlgorithm=ver3`.
- **SHA-512 Security**: Computed across alphabetically sorted parameter values with the private `storeKey`.
- **Server Callback**: `/api/cmi/callback` verifies incoming signature, confirms booking on Hostaway, updates transaction status, and responds with `ACTION=POSTAUTH`.
- **Anti-Overbooking**: Short-lived 15-minute transactional holds prevent conflicting checkouts.

---

## 4. Quick Start & Local Run

```powershell
# Run development server
npm run dev

# Or build and run production server
npm run build
npm run start
```

Server binds to `http://localhost:3000`.
To access from a browser outside the terminal sandbox, launch using PowerShell or command prompt.
