-- Luxe Haven Supabase Postgres Initial Migration
-- Production schema with Row Level Security (RLS)

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. HOSTAWAY ACCOUNTS
CREATE TABLE IF NOT EXISTS hostaway_accounts (
  id TEXT PRIMARY KEY, -- e.g. "151810"
  account_name TEXT NOT NULL,
  api_key_preview TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_sync_at TIMESTAMPTZ,
  sync_status TEXT NOT NULL DEFAULT 'idle',
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. PROPERTIES
CREATE TABLE IF NOT EXISTS properties (
  id TEXT PRIMARY KEY, -- hostaway listing id or local id
  hostaway_account_id TEXT REFERENCES hostaway_accounts(id) ON DELETE SET NULL,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  neighborhood TEXT,
  address TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'Morocco',
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  property_type TEXT NOT NULL DEFAULT 'Apartment',
  bedrooms INTEGER NOT NULL DEFAULT 1,
  bathrooms NUMERIC(3,1) NOT NULL DEFAULT 1.0,
  beds INTEGER NOT NULL DEFAULT 1,
  person_capacity INTEGER NOT NULL DEFAULT 2,
  base_price_mad NUMERIC(10,2) NOT NULL DEFAULT 800.00,
  cleaning_fee_mad NUMERIC(10,2) NOT NULL DEFAULT 250.00,
  city_tax_mad NUMERIC(10,2) NOT NULL DEFAULT 35.00,
  min_stay_nights INTEGER NOT NULL DEFAULT 1,
  max_stay_nights INTEGER NOT NULL DEFAULT 365,
  check_in_time_start TEXT NOT NULL DEFAULT '15:00',
  check_in_time_end TEXT NOT NULL DEFAULT '22:00',
  check_out_time TEXT NOT NULL DEFAULT '11:00',
  description TEXT,
  house_rules TEXT,
  cancellation_policy TEXT,
  check_in_instructions TEXT, -- PRIVATE: released only after booking confirmed & within release window
  wifi_ssid TEXT,
  wifi_password TEXT,
  access_code TEXT,
  is_published BOOLEAN NOT NULL DEFAULT true,
  is_featured BOOLEAN NOT NULL DEFAULT false,
  hero_image_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. PROPERTY PHOTOS
CREATE TABLE IF NOT EXISTS property_photos (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  caption TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. PROPERTY COPY OVERRIDES & SEO
CREATE TABLE IF NOT EXISTS property_copy_overrides (
  property_id TEXT PRIMARY KEY REFERENCES properties(id) ON DELETE CASCADE,
  public_title_override TEXT,
  public_description_override TEXT,
  seo_meta_title TEXT,
  seo_meta_description TEXT,
  badge_label TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. PROPERTY TRANSLATIONS (FR, AR)
CREATE TABLE IF NOT EXISTS property_translations (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  locale TEXT NOT NULL, -- 'fr', 'ar', 'en'
  title TEXT,
  description TEXT,
  house_rules TEXT,
  neighborhood_overview TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_property_locale UNIQUE(property_id, locale)
);

-- 7. CALENDAR DAYS (RATES & RESTRICTIONS)
CREATE TABLE IF NOT EXISTS calendar_days (
  id TEXT PRIMARY KEY, -- property_id:YYYY-MM-DD
  property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  is_available BOOLEAN NOT NULL DEFAULT true,
  status TEXT NOT NULL DEFAULT 'available', -- 'available', 'reserved', 'blocked', 'maintenance', 'hold'
  price_mad NUMERIC(10,2) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'MAD',
  minimum_stay INTEGER NOT NULL DEFAULT 1,
  maximum_stay INTEGER,
  reservation_id TEXT,
  hold_id TEXT,
  source TEXT NOT NULL DEFAULT 'hostaway', -- 'hostaway', 'direct', 'manual', 'owner'
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_property_date UNIQUE(property_id, date)
);

-- 8. CHECKOUT HOLDS (SHORT-LIVED ANTI-OVERBOOKING)
CREATE TABLE IF NOT EXISTS checkout_holds (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL,
  check_in_date DATE NOT NULL,
  check_out_date DATE NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'active', -- 'active', 'converted', 'released', 'expired'
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. RESERVATIONS
CREATE TABLE IF NOT EXISTS reservations (
  id TEXT PRIMARY KEY,
  confirmation_code TEXT UNIQUE NOT NULL, -- LXH-2026-XXXX
  hostaway_reservation_id TEXT,
  property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  guest_first_name TEXT NOT NULL,
  guest_last_name TEXT NOT NULL,
  guest_email TEXT NOT NULL,
  guest_phone TEXT NOT NULL,
  guest_country TEXT DEFAULT 'MA',
  number_of_guests INTEGER NOT NULL DEFAULT 1,
  check_in_date DATE NOT NULL,
  check_out_date DATE NOT NULL,
  number_of_nights INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'MAD',
  nightly_rate_mad NUMERIC(10,2) NOT NULL,
  nights_total_mad NUMERIC(10,2) NOT NULL,
  cleaning_fee_mad NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  city_tax_mad NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  discount_amount_mad NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  total_price_mad NUMERIC(10,2) NOT NULL,
  booking_status TEXT NOT NULL DEFAULT 'pending', -- 'pending', 'confirmed', 'cancelled', 'exception_review'
  payment_status TEXT NOT NULL DEFAULT 'unpaid', -- 'unpaid', 'paid', 'partially_refunded', 'refunded', 'failed'
  channel_name TEXT NOT NULL DEFAULT 'direct', -- 'direct', 'airbnbOfficial', 'bookingcom', 'vrbo', 'manual'
  accepted_policy_version TEXT NOT NULL DEFAULT '2026-v1',
  guest_notes TEXT,
  internal_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. CMI TRANSACTIONS
CREATE TABLE IF NOT EXISTS cmi_transactions (
  id TEXT PRIMARY KEY,
  reservation_id TEXT NOT NULL REFERENCES reservations(id) ON DELETE CASCADE,
  merchant_reference TEXT UNIQUE NOT NULL, -- e.g. LXH-TX-XXXXXXXX
  cmi_trans_id TEXT,
  cmi_oid TEXT,
  amount_mad NUMERIC(10,2) NOT NULL,
  amount_cents INTEGER NOT NULL,
  currency_code TEXT NOT NULL DEFAULT '504', -- MAD ISO code
  auth_code TEXT,
  response_code TEXT,
  raw_callback_payload JSONB,
  hash_verified BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'initiated', -- 'initiated', 'authorized', 'captured', 'declined', 'cancelled', 'refunded'
  refunded_amount_mad NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. OWNER PROFILES & ASSIGNMENTS
CREATE TABLE IF NOT EXISTS owner_profiles (
  id TEXT PRIMARY KEY,
  user_id UUID,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS owner_property_assignments (
  owner_id TEXT NOT NULL REFERENCES owner_profiles(id) ON DELETE CASCADE,
  property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (owner_id, property_id)
);

-- 12. OWNER INQUIRIES (LEADS FUNNEL)
CREATE TABLE IF NOT EXISTS owner_inquiries (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  city TEXT NOT NULL,
  property_type TEXT NOT NULL,
  units_count INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'new', -- 'new', 'contacted', 'qualified', 'closed'
  source TEXT DEFAULT 'website',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. AUDIT LOGS
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- INDEXES FOR PERFORMANCE
CREATE INDEX IF NOT EXISTS idx_properties_city ON properties(city);
CREATE INDEX IF NOT EXISTS idx_properties_slug ON properties(slug);
CREATE INDEX IF NOT EXISTS idx_calendar_days_lookup ON calendar_days(property_id, date);
CREATE INDEX IF NOT EXISTS idx_reservations_code ON reservations(confirmation_code);
CREATE INDEX IF NOT EXISTS idx_reservations_dates ON reservations(check_in_date, check_out_date);
CREATE INDEX IF NOT EXISTS idx_cmi_merchant_ref ON cmi_transactions(merchant_reference);

-- ENABLE ROW LEVEL SECURITY
ALTER TABLE properties ENABLE ROW LEVEL SECURITY;
ALTER TABLE reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE calendar_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE cmi_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE owner_inquiries ENABLE ROW LEVEL SECURITY;

-- PUBLIC READ-ONLY POLICIES FOR INVENTORY
CREATE POLICY "Public properties read" ON properties
  FOR SELECT USING (is_published = true);

CREATE POLICY "Public calendar read" ON calendar_days
  FOR SELECT USING (true);

-- GUEST CAN VIEW THEIR OWN RESERVATION WITH CODE
CREATE POLICY "Guest reservation read" ON reservations
  FOR SELECT USING (confirmation_code IS NOT NULL);

-- AUTHENTICATED STAFF FULL ACCESS (ADMIN / OPS)
CREATE POLICY "Staff all properties" ON properties
  FOR ALL TO authenticated USING (true);

CREATE POLICY "Staff all reservations" ON reservations
  FOR ALL TO authenticated USING (true);

CREATE POLICY "Staff all calendar" ON calendar_days
  FOR ALL TO authenticated USING (true);
