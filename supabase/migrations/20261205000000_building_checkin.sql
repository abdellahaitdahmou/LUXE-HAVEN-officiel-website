-- Building Check-in Module Migration (Luxe Haven)
-- NOTE: Do not apply to production until CNDP compliance & review are complete.

CREATE TABLE IF NOT EXISTS buildings (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  city TEXT NOT NULL DEFAULT 'Agadir',
  address TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS building_properties (
  building_id TEXT NOT NULL REFERENCES buildings(id) ON DELETE CASCADE,
  property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  unit_label TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (building_id, property_id)
);

CREATE TABLE IF NOT EXISTS building_guard_links (
  id TEXT PRIMARY KEY,
  building_id TEXT NOT NULL REFERENCES buildings(id) ON DELETE CASCADE,
  token_hash TEXT UNIQUE NOT NULL,
  passcode_hash TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT 'Poste Sécurité',
  max_guests INTEGER NOT NULL DEFAULT 1,
  submitted_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'approved', 'rotated', 'revoked', 'expired')),
  expires_at TIMESTAMPTZ NOT NULL,
  last_used_at TIMESTAMPTZ,
  approved_by TEXT,
  approved_at TIMESTAMPTZ,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_guard_links_building ON building_guard_links(building_id);
CREATE INDEX IF NOT EXISTS idx_guard_links_token_hash ON building_guard_links(token_hash);

CREATE TABLE IF NOT EXISTS building_checkins (
  id TEXT PRIMARY KEY,
  reference_code TEXT UNIQUE NOT NULL,
  building_id TEXT NOT NULL REFERENCES buildings(id) ON DELETE CASCADE,
  property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  link_id TEXT REFERENCES building_guard_links(id) ON DELETE SET NULL,
  idempotency_key TEXT UNIQUE NOT NULL,
  document_type TEXT NOT NULL CHECK (document_type IN ('passport', 'national_id')),
  full_name TEXT NOT NULL,
  document_number_masked TEXT NOT NULL,
  document_number_enc TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'needs_review', 'declared')),
  ocr_used BOOLEAN NOT NULL DEFAULT false,
  confirmed_by_guard BOOLEAN NOT NULL DEFAULT true,
  is_demo BOOLEAN NOT NULL DEFAULT true,
  official_filing_ref TEXT,
  declared_by TEXT,
  declared_at TIMESTAMPTZ,
  approved_by TEXT,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_building_checkins_building_date ON building_checkins(building_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_building_checkins_status ON building_checkins(status);

CREATE TABLE IF NOT EXISTS building_checkin_audit_logs (
  id TEXT PRIMARY KEY,
  checkin_id TEXT NOT NULL REFERENCES building_checkins(id) ON DELETE CASCADE,
  actor_email TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('reveal_doc_number', 'export_csv', 'mark_declared', 'mark_needs_review', 'approve_checkin')),
  details TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_checkin_audit_checkin ON building_checkin_audit_logs(checkin_id, created_at DESC);

ALTER TABLE buildings ENABLE ROW LEVEL SECURITY;
ALTER TABLE building_properties ENABLE ROW LEVEL SECURITY;
ALTER TABLE building_guard_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE building_checkins ENABLE ROW LEVEL SECURITY;
ALTER TABLE building_checkin_audit_logs ENABLE ROW LEVEL SECURITY;
