/**
 * lib/db/migrations.js
 * Idempotent SQLite migrations + one-time import of legacy data/bookings.json
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SCHEMA_PATH = path.join(__dirname, 'schema.sql');
const LEGACY_BOOKINGS_PATH = path.resolve(__dirname, '../../data/bookings.json');

export function runMigrations(db) {
  const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf-8');
  db.exec(schemaSql);

  const nowIso = new Date().toISOString();
  const applied = db
    .prepare('SELECT version FROM schema_migrations WHERE version = ?')
    .get('001_initial_leads_schema');

  if (!applied) {
    db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
      '001_initial_leads_schema',
      nowIso
    );
  }

  // Migration 002: International patient lead attributes (idempotent ALTER TABLE for existing DBs)
  const cols = new Set(db.prepare('PRAGMA table_info(leads)').all().map(c => c.name));
  const intlColumns = [
    ['lead_type', "TEXT NOT NULL DEFAULT 'General'"],
    ['country', "TEXT NOT NULL DEFAULT ''"],
    ['city', "TEXT NOT NULL DEFAULT ''"],
    ['preferred_contact_method', "TEXT NOT NULL DEFAULT ''"],
    ['timezone', "TEXT NOT NULL DEFAULT ''"],
    ['visit_period', "TEXT NOT NULL DEFAULT ''"]
  ];
  for (const [colName, colDef] of intlColumns) {
    if (!cols.has(colName)) {
      db.exec(`ALTER TABLE leads ADD COLUMN ${colName} ${colDef};`);
    }
  }
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_leads_lead_type ON leads (lead_type);
    CREATE INDEX IF NOT EXISTS idx_leads_country ON leads (country);
  `);
  const applied002 = db
    .prepare('SELECT version FROM schema_migrations WHERE version = ?')
    .get('002_international_patient_fields');
  if (!applied002) {
    db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
      '002_international_patient_fields',
      nowIso
    );
  }

  // One-time import of existing bookings.json records if leads table is empty
  const existingCount = db.prepare('SELECT COUNT(*) AS cnt FROM leads').get().cnt;
  if (existingCount === 0 && fs.existsSync(LEGACY_BOOKINGS_PATH)) {
    try {
      const raw = fs.readFileSync(LEGACY_BOOKINGS_PATH, 'utf-8');
      const rows = JSON.parse(raw || '[]');
      if (Array.isArray(rows) && rows.length > 0) {
        const insertStmt = db.prepare(`
          INSERT OR IGNORE INTO leads (
            lead_id, full_name, mobile_number, email, form_type, lead_source,
            originating_page, service_interest, preferred_doctor, preferred_date,
            preferred_time, message, created_at, last_activity, submitted_at,
            consent_status, consent_timestamp, consent_version, lifecycle_state,
            lead_status, whatsapp_status, updated_at
          ) VALUES (
            ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
          )
        `);

        for (const item of rows) {
          if (!item || !item.referenceId) continue;
          const created = item.createdAt || nowIso;
          const formType = item.type === 'appointment' || item.type === 'contact' ? item.type : 'callback';
          insertStmt.run(
            String(item.referenceId),
            String(item.name || '').slice(0, 100),
            String(item.phone || '').slice(0, 20),
            String(item.email || '').slice(0, 150),
            formType,
            'website_form',
            formType === 'appointment' ? '/appointment' : formType === 'contact' ? '/contact' : '/',
            String(item.reason || '').slice(0, 120),
            String(item.doctor || '').slice(0, 120),
            String(item.date || '').slice(0, 30),
            String(item.time || item.preferredTime || '').slice(0, 60),
            String(item.customMsg || item.message || '').slice(0, 2000),
            created,
            created,
            created,
            'granted',
            created,
            'legacy-submission',
            'SUBMITTED',
            'Submitted',
            String(item.whatsappStatus || 'pending'),
            created
          );
        }
      }
    } catch (err) {
      console.warn('[LeadsDB Migration] Legacy bookings import skipped:', err.message);
    }
  }
}

