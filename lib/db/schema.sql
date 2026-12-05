-- Redesign Dental Clinics — Central Lead & Conversion Management Schema
-- Compatible with SQLite (node:sqlite) and adaptable to PostgreSQL/MySQL.

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_id TEXT NOT NULL UNIQUE,
  form_session_id TEXT UNIQUE,
  full_name TEXT NOT NULL DEFAULT '',
  mobile_number TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  form_type TEXT NOT NULL,
  lead_type TEXT NOT NULL DEFAULT 'General',
  lead_source TEXT NOT NULL,
  originating_page TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  preferred_contact_method TEXT NOT NULL DEFAULT '',
  timezone TEXT NOT NULL DEFAULT '',
  visit_period TEXT NOT NULL DEFAULT '',
  service_interest TEXT NOT NULL DEFAULT '',
  preferred_doctor TEXT NOT NULL DEFAULT '',
  preferred_date TEXT NOT NULL DEFAULT '',
  preferred_time TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  last_activity TEXT NOT NULL,
  submitted_at TEXT,
  abandoned_at TEXT,
  withdrawn_at TEXT,
  expires_at TEXT,
  consent_status TEXT NOT NULL DEFAULT 'not_granted',
  consent_timestamp TEXT,
  consent_version TEXT NOT NULL DEFAULT '',
  consent_text TEXT NOT NULL DEFAULT '',
  lifecycle_state TEXT NOT NULL DEFAULT 'IN_PROGRESS',
  lead_status TEXT NOT NULL DEFAULT 'New',
  follow_up_date TEXT,
  last_contacted_at TEXT,
  last_contact_method TEXT NOT NULL DEFAULT '',
  last_contact_outcome TEXT NOT NULL DEFAULT '',
  internal_notes TEXT NOT NULL DEFAULT '',
  whatsapp_status TEXT NOT NULL DEFAULT 'pending',
  utm_source TEXT NOT NULL DEFAULT '',
  utm_medium TEXT NOT NULL DEFAULT '',
  utm_campaign TEXT NOT NULL DEFAULT '',
  ip_hash TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_leads_lifecycle_activity ON leads (lifecycle_state, last_activity);
CREATE INDEX IF NOT EXISTS idx_leads_status ON leads (lead_status);
CREATE INDEX IF NOT EXISTS idx_leads_created_at ON leads (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_followup ON leads (follow_up_date);
CREATE INDEX IF NOT EXISTS idx_leads_form_type ON leads (form_type);
CREATE INDEX IF NOT EXISTS idx_leads_source ON leads (lead_source);

CREATE TABLE IF NOT EXISTS lead_followups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_id TEXT NOT NULL,
  action_type TEXT NOT NULL,
  contact_method TEXT NOT NULL DEFAULT '',
  outcome TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  scheduled_for TEXT,
  actor TEXT NOT NULL DEFAULT 'system',
  created_at TEXT NOT NULL,
  FOREIGN KEY (lead_id) REFERENCES leads (lead_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_followups_lead_id ON lead_followups (lead_id, created_at DESC);

CREATE TABLE IF NOT EXISTS analytics_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_name TEXT NOT NULL,
  page_path TEXT NOT NULL,
  cta_label TEXT NOT NULL DEFAULT '',
  placement TEXT NOT NULL DEFAULT '',
  anon_session_id TEXT NOT NULL DEFAULT '',
  utm_source TEXT NOT NULL DEFAULT '',
  utm_medium TEXT NOT NULL DEFAULT '',
  utm_campaign TEXT NOT NULL DEFAULT '',
  referrer TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_analytics_created_event ON analytics_events (created_at DESC, event_name);
CREATE INDEX IF NOT EXISTS idx_analytics_page ON analytics_events (page_path, event_name);

CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin',
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_expires ON admin_sessions (expires_at);

