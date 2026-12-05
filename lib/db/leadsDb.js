/**
 * lib/db/leadsDb.js
 * Central SQLite Lead, Consent, Lifecycle, Analytics & Admin Session Repository
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { DatabaseSync } from 'node:sqlite';
import { runMigrations } from './migrations.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_DB_PATH = path.resolve(__dirname, '../../data/leads.db');
const FALLBACK_TMP_DB_PATH = '/tmp/redesign-leads.db';

export const CONSENT_VERSION = 'v1.0-2026-12';
export const CONSENT_TEXT =
  'I agree that Redesign Dental Clinics may securely save my name and mobile number if I leave this form without submitting it, and contact me regarding this enquiry by phone or WhatsApp. This is optional. View Privacy Policy.';

let _dbInstance = null;

function resolveDbPath() {
  if (process.env.LEADS_DB_PATH) return process.env.LEADS_DB_PATH;
  const dir = path.dirname(DEFAULT_DB_PATH);
  try {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.accessSync(dir, fs.constants.W_OK);
    return DEFAULT_DB_PATH;
  } catch {
    return FALLBACK_TMP_DB_PATH;
  }
}

export function getDb() {
  if (_dbInstance) return _dbInstance;
  const dbPath = resolveDbPath();
  const db = new DatabaseSync(dbPath);
  try {
    db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  } catch {
    db.exec('PRAGMA foreign_keys = ON;');
  }
  runMigrations(db);
  _dbInstance = db;
  return _dbInstance;
}

export function getAbandonMinutes() {
  const n = Number(process.env.LEAD_ABANDON_MINUTES || 30);
  return Number.isFinite(n) && n >= 1 ? n : 30;
}

export function getRetentionDays() {
  const n = Number(process.env.LEAD_RETENTION_DAYS || 30);
  return Number.isFinite(n) && n >= 1 ? n : 30;
}

export function hashIp(ip) {
  if (!ip) return '';
  const salt = process.env.ADMIN_SESSION_SECRET || process.env.LEAD_SESSION_SECRET || 'redesign-dental-salt';
  return crypto.createHmac('sha256', salt).update(String(ip)).digest('hex').slice(0, 24);
}

export function generateLeadId(type = 'lead') {
  let prefix = 'RDC-LEAD';
  if (type === 'appointment') prefix = 'RDC-APPT';
  else if (type === 'callback') prefix = 'RDC-CALL';
  else if (type === 'contact') prefix = 'RDC-ENQ';
  else if (type === 'international') prefix = 'RDC-INTL';
  else if (type === 'whatsapp_capture') prefix = 'RDC-WA';

  const istDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  })
    .format(new Date())
    .replace(/-/g, '');

  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${istDate}-${rand}`;
}

function addDaysIso(isoString, days) {
  const d = new Date(isoString || Date.now());
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString();
}

function addLogEntry(db, { leadId, actionType, contactMethod = '', outcome = '', note = '', scheduledFor = null, actor = 'system' }) {
  db.prepare(`
    INSERT INTO lead_followups (lead_id, action_type, contact_method, outcome, note, scheduled_for, actor, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(leadId, actionType, contactMethod, outcome, note, scheduledFor, actor, new Date().toISOString());
}

/**
 * Classifies stale IN_PROGRESS leads as ABANDONED after configured inactivity threshold,
 * and expires/anonymizes ABANDONED leads past retention window.
 */
export function classifyStaleLeadsAndExpire() {
  const db = getDb();
  const now = new Date();
  const nowIso = now.toISOString();
  const abandonCutoff = new Date(now.getTime() - getAbandonMinutes() * 60 * 1000).toISOString();
  const retentionDays = getRetentionDays();

  const staleRows = db
    .prepare(`
      SELECT lead_id FROM leads
      WHERE lifecycle_state = 'IN_PROGRESS'
        AND consent_status = 'granted'
        AND last_activity <= ?
    `)
    .all(abandonCutoff);

  const expireAtIso = addDaysIso(nowIso, retentionDays);
  const markAbandonedStmt = db.prepare(`
    UPDATE leads
    SET lifecycle_state = 'ABANDONED',
        lead_status = 'Abandoned Enquiry',
        abandoned_at = ?,
        expires_at = COALESCE(expires_at, ?),
        updated_at = ?
    WHERE lead_id = ? AND lifecycle_state = 'IN_PROGRESS'
  `);

  for (const row of staleRows) {
    const res = markAbandonedStmt.run(nowIso, expireAtIso, nowIso, row.lead_id);
    if (res.changes > 0) {
      addLogEntry(db, {
        leadId: row.lead_id,
        actionType: 'lifecycle_transition',
        contactMethod: 'system',
        outcome: 'Abandoned Enquiry',
        note: `Automatically classified as Abandoned Enquiry after ${getAbandonMinutes()} minutes of inactivity.`,
        actor: 'system'
      });
    }
  }

  // Expire abandoned leads past retention period
  const expiredRows = db
    .prepare(`
      SELECT lead_id FROM leads
      WHERE lifecycle_state = 'ABANDONED'
        AND expires_at IS NOT NULL
        AND expires_at <= ?
    `)
    .all(nowIso);

  const expireStmt = db.prepare(`
    UPDATE leads
    SET lifecycle_state = 'EXPIRED',
        lead_status = 'Expired',
        full_name = '[Expired]',
        mobile_number = '[Redacted]',
        email = '',
        message = '',
        internal_notes = '',
        updated_at = ?
    WHERE lead_id = ? AND lifecycle_state = 'ABANDONED'
  `);

  for (const row of expiredRows) {
    const res = expireStmt.run(nowIso, row.lead_id);
    if (res.changes > 0) {
      addLogEntry(db, {
        leadId: row.lead_id,
        actionType: 'lifecycle_transition',
        contactMethod: 'system',
        outcome: 'Expired',
        note: `Abandoned enquiry expired and PII redacted after ${retentionDays}-day retention window.`,
        actor: 'system'
      });
    }
  }

  return { abandonedCount: staleRows.length, expiredCount: expiredRows.length };
}

/**
 * Idempotent autosave for consented IN_PROGRESS form sessions.
 */
export function upsertConsentedPartialLead({
  formSessionId,
  fullName,
  mobileNumber,
  formType,
  originatingPage,
  serviceInterest = '',
  consentTimestamp,
  consentVersion = CONSENT_VERSION,
  consentText = CONSENT_TEXT,
  utm = {},
  ipHash = ''
}) {
  const db = getDb();
  const nowIso = new Date().toISOString();
  const expiresAt = addDaysIso(nowIso, getRetentionDays());

  const existing = db
    .prepare('SELECT * FROM leads WHERE form_session_id = ?')
    .get(formSessionId);

  const leadType = formType === 'international' ? 'International Patient' : 'General';

  if (existing) {
    if (existing.lifecycle_state === 'SUBMITTED') {
      return { lead: existing, action: 'already_submitted' };
    }
    if (existing.lifecycle_state === 'WITHDRAWN' || existing.consent_status === 'withdrawn') {
      return { lead: existing, action: 'withdrawn_blocked' };
    }

    const nextLifecycle = 'IN_PROGRESS';
    const nextStatus = existing.lead_status === 'Abandoned Enquiry' ? 'New' : existing.lead_status;

    db.prepare(`
      UPDATE leads
      SET full_name = ?,
          mobile_number = ?,
          form_type = ?,
          lead_type = ?,
          originating_page = ?,
          service_interest = CASE WHEN ? != '' THEN ? ELSE service_interest END,
          last_activity = ?,
          abandoned_at = NULL,
          lifecycle_state = ?,
          lead_status = ?,
          consent_status = 'granted',
          consent_timestamp = COALESCE(consent_timestamp, ?),
          consent_version = ?,
          consent_text = ?,
          utm_source = CASE WHEN ? != '' THEN ? ELSE utm_source END,
          utm_medium = CASE WHEN ? != '' THEN ? ELSE utm_medium END,
          utm_campaign = CASE WHEN ? != '' THEN ? ELSE utm_campaign END,
          expires_at = ?,
          updated_at = ?
      WHERE form_session_id = ?
    `).run(
      fullName,
      mobileNumber,
      formType,
      leadType,
      originatingPage,
      serviceInterest,
      serviceInterest,
      nowIso,
      nextLifecycle,
      nextStatus,
      consentTimestamp || nowIso,
      consentVersion,
      consentText,
      utm.source || '',
      utm.source || '',
      utm.medium || '',
      utm.medium || '',
      utm.campaign || '',
      utm.campaign || '',
      expiresAt,
      nowIso,
      formSessionId
    );

    const updated = db.prepare('SELECT * FROM leads WHERE form_session_id = ?').get(formSessionId);
    return { lead: updated, action: 'updated' };
  }

  const leadId = generateLeadId(formType);
  db.prepare(`
    INSERT INTO leads (
      lead_id, form_session_id, full_name, mobile_number, form_type, lead_type, lead_source,
      originating_page, service_interest, created_at, last_activity, expires_at,
      consent_status, consent_timestamp, consent_version, consent_text,
      lifecycle_state, lead_status, utm_source, utm_medium, utm_campaign, ip_hash, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'abandoned_capture', ?, ?, ?, ?, ?, 'granted', ?, ?, ?, 'IN_PROGRESS', 'New', ?, ?, ?, ?, ?)
  `).run(
    leadId,
    formSessionId,
    fullName,
    mobileNumber,
    formType,
    leadType,
    originatingPage,
    serviceInterest,
    nowIso,
    nowIso,
    expiresAt,
    consentTimestamp || nowIso,
    consentVersion,
    consentText,
    utm.source || '',
    utm.medium || '',
    utm.campaign || '',
    ipHash,
    nowIso
  );

  addLogEntry(db, {
    leadId,
    actionType: 'consent_event',
    contactMethod: 'system',
    outcome: 'Consent Granted',
    note: `Visitor explicitly granted abandoned-form capture consent (${consentVersion}) on ${originatingPage}.`,
    actor: 'visitor'
  });

  const created = db.prepare('SELECT * FROM leads WHERE lead_id = ?').get(leadId);
  return { lead: created, action: 'created' };
}

/**
 * Transitions a consented form session to SUBMITTED or creates a new SUBMITTED lead.
 * Guarantees no duplicate leads for the same formSessionId.
 */
export function markLeadSubmitted({
  formSessionId = null,
  referenceId,
  fullName,
  mobileNumber,
  email = '',
  formType,
  leadType = 'General',
  leadSource = 'website_form',
  originatingPage = '/',
  country = '',
  city = '',
  preferredContactMethod = '',
  timezone = '',
  visitPeriod = '',
  serviceInterest = '',
  preferredDoctor = '',
  preferredDate = '',
  preferredTime = '',
  message = '',
  consentGranted = false,
  consentTimestamp = null,
  consentVersion = CONSENT_VERSION,
  consentText = CONSENT_TEXT,
  whatsappStatus = 'pending',
  utm = {},
  ipHash = ''
}) {
  const db = getDb();
  const nowIso = new Date().toISOString();
  const resolvedLeadType = leadType || (formType === 'international' ? 'International Patient' : 'General');

  if (formSessionId) {
    const existing = db.prepare('SELECT * FROM leads WHERE form_session_id = ?').get(formSessionId);
    if (existing) {
      db.prepare(`
        UPDATE leads
        SET full_name = ?,
            mobile_number = ?,
            email = ?,
            form_type = ?,
            lead_type = ?,
            lead_source = ?,
            originating_page = CASE WHEN ? != '' THEN ? ELSE originating_page END,
            country = CASE WHEN ? != '' THEN ? ELSE country END,
            city = CASE WHEN ? != '' THEN ? ELSE city END,
            preferred_contact_method = CASE WHEN ? != '' THEN ? ELSE preferred_contact_method END,
            timezone = CASE WHEN ? != '' THEN ? ELSE timezone END,
            visit_period = CASE WHEN ? != '' THEN ? ELSE visit_period END,
            service_interest = CASE WHEN ? != '' THEN ? ELSE service_interest END,
            preferred_doctor = ?,
            preferred_date = ?,
            preferred_time = ?,
            message = ?,
            last_activity = ?,
            submitted_at = COALESCE(submitted_at, ?),
            abandoned_at = NULL,
            expires_at = NULL,
            lifecycle_state = 'SUBMITTED',
            lead_status = CASE
              WHEN lead_status IN ('New', 'Abandoned Enquiry', 'Withdrawn') THEN 'Submitted'
              ELSE lead_status
            END,
            consent_status = CASE WHEN ? = 1 THEN 'granted' ELSE consent_status END,
            consent_timestamp = COALESCE(consent_timestamp, ?),
            consent_version = CASE WHEN consent_version = '' THEN ? ELSE consent_version END,
            consent_text = CASE WHEN consent_text = '' THEN ? ELSE consent_text END,
            whatsapp_status = ?,
            utm_source = CASE WHEN ? != '' THEN ? ELSE utm_source END,
            utm_medium = CASE WHEN ? != '' THEN ? ELSE utm_medium END,
            utm_campaign = CASE WHEN ? != '' THEN ? ELSE utm_campaign END,
            updated_at = ?
        WHERE form_session_id = ?
      `).run(
        fullName,
        mobileNumber,
        email,
        formType,
        resolvedLeadType,
        leadSource,
        originatingPage,
        originatingPage,
        country,
        country,
        city,
        city,
        preferredContactMethod,
        preferredContactMethod,
        timezone,
        timezone,
        visitPeriod,
        visitPeriod,
        serviceInterest,
        serviceInterest,
        preferredDoctor,
        preferredDate,
        preferredTime,
        message,
        nowIso,
        nowIso,
        consentGranted ? 1 : 0,
        consentTimestamp || (consentGranted ? nowIso : null),
        consentGranted ? consentVersion : 'form-submission',
        consentGranted ? consentText : 'Submitted directly by visitor via website enquiry form.',
        whatsappStatus,
        utm.source || '',
        utm.source || '',
        utm.medium || '',
        utm.medium || '',
        utm.campaign || '',
        utm.campaign || '',
        nowIso,
        formSessionId
      );

      addLogEntry(db, {
        leadId: existing.lead_id,
        actionType: 'lifecycle_transition',
        contactMethod: 'system',
        outcome: 'Submitted',
        note: `Form submitted (${referenceId}). Converted session ${existing.lifecycle_state} -> SUBMITTED without creating duplicate.`,
        actor: 'visitor'
      });

      return db.prepare('SELECT * FROM leads WHERE form_session_id = ?').get(formSessionId);
    }
  }

  const leadId = referenceId || generateLeadId(formType);
  db.prepare(`
    INSERT INTO leads (
      lead_id, form_session_id, full_name, mobile_number, email, form_type, lead_type, lead_source,
      originating_page, country, city, preferred_contact_method, timezone, visit_period,
      service_interest, preferred_doctor, preferred_date, preferred_time,
      message, created_at, last_activity, submitted_at, consent_status, consent_timestamp,
      consent_version, consent_text, lifecycle_state, lead_status, whatsapp_status,
      utm_source, utm_medium, utm_campaign, ip_hash, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SUBMITTED', 'Submitted', ?, ?, ?, ?, ?, ?)
  `).run(
    leadId,
    formSessionId || null,
    fullName,
    mobileNumber,
    email,
    formType,
    resolvedLeadType,
    leadSource,
    originatingPage,
    country,
    city,
    preferredContactMethod,
    timezone,
    visitPeriod,
    serviceInterest,
    preferredDoctor,
    preferredDate,
    preferredTime,
    message,
    nowIso,
    nowIso,
    nowIso,
    consentGranted ? 'granted' : 'not_granted',
    consentTimestamp || (consentGranted ? nowIso : nowIso),
    consentGranted ? consentVersion : 'form-submission',
    consentGranted ? consentText : 'Submitted directly by visitor via website enquiry form.',
    whatsappStatus,
    utm.source || '',
    utm.medium || '',
    utm.campaign || '',
    ipHash,
    nowIso
  );

  addLogEntry(db, {
    leadId,
    actionType: 'lifecycle_transition',
    contactMethod: 'system',
    outcome: 'Submitted',
    note: `Direct ${formType} submission recorded from ${originatingPage}.`,
    actor: 'visitor'
  });

  return db.prepare('SELECT * FROM leads WHERE lead_id = ?').get(leadId);
}

/**
 * Immediately withdraws consent for an in-progress/abandoned form session and scrubs PII.
 */
export function withdrawLeadConsent({ formSessionId }) {
  const db = getDb();
  const nowIso = new Date().toISOString();
  const existing = db.prepare('SELECT * FROM leads WHERE form_session_id = ?').get(formSessionId);
  if (!existing) {
    return { found: false };
  }
  if (existing.lifecycle_state === 'SUBMITTED') {
    return { found: true, alreadySubmitted: true };
  }

  db.prepare(`
    UPDATE leads
    SET consent_status = 'withdrawn',
        lifecycle_state = 'WITHDRAWN',
        lead_status = 'Withdrawn',
        withdrawn_at = ?,
        full_name = '[Withdrawn]',
        mobile_number = '[Redacted]',
        email = '',
        message = '',
        internal_notes = '',
        updated_at = ?
    WHERE form_session_id = ?
  `).run(nowIso, nowIso, formSessionId);

  addLogEntry(db, {
    leadId: existing.lead_id,
    actionType: 'consent_event',
    contactMethod: 'system',
    outcome: 'Withdrawn',
    note: 'Visitor withdrew abandoned-form capture consent; partial contact details scrubbed.',
    actor: 'visitor'
  });

  return { found: true, withdrawn: true, leadId: existing.lead_id };
}

/**
 * Creates a lead from the optional WhatsApp callback capture prompt.
 */
export function createWhatsAppCaptureLead({
  fullName,
  mobileNumber,
  originatingPage = '/',
  serviceInterest = '',
  utm = {},
  ipHash = ''
}) {
  const db = getDb();
  const nowIso = new Date().toISOString();
  const leadId = generateLeadId('whatsapp_capture');

  db.prepare(`
    INSERT INTO leads (
      lead_id, full_name, mobile_number, form_type, lead_source,
      originating_page, service_interest, created_at, last_activity, submitted_at,
      consent_status, consent_timestamp, consent_version, consent_text,
      lifecycle_state, lead_status, whatsapp_status,
      utm_source, utm_medium, utm_campaign, ip_hash, updated_at
    ) VALUES (?, ?, ?, 'whatsapp_capture', 'whatsapp_capture', ?, ?, ?, ?, ?, 'granted', ?, ?, ?, 'SUBMITTED', 'New', 'redirected', ?, ?, ?, ?, ?)
  `).run(
    leadId,
    fullName,
    mobileNumber,
    originatingPage,
    serviceInterest,
    nowIso,
    nowIso,
    nowIso,
    nowIso,
    'wa-capture-v1',
    'Visitor voluntarily shared Name & Mobile Number in WhatsApp callback prompt before continuing to WhatsApp.',
    utm.source || '',
    utm.medium || '',
    utm.campaign || '',
    ipHash,
    nowIso
  );

  addLogEntry(db, {
    leadId,
    actionType: 'lifecycle_transition',
    contactMethod: 'whatsapp',
    outcome: 'WhatsApp Capture Submitted',
    note: `Visitor shared contact details on ${originatingPage} before continuing to WhatsApp.`,
    actor: 'visitor'
  });

  return db.prepare('SELECT * FROM leads WHERE lead_id = ?').get(leadId);
}

export function updateLeadWhatsappStatus(referenceId, status) {
  const db = getDb();
  db.prepare('UPDATE leads SET whatsapp_status = ?, updated_at = ? WHERE lead_id = ?').run(
    status,
    new Date().toISOString(),
    referenceId
  );
}

/**
 * Records strictly anonymous engagement & click events (NO PII).
 */
export function recordAnalyticsEvent({
  eventName,
  pagePath,
  ctaLabel = '',
  placement = '',
  anonSessionId = '',
  utmSource = '',
  utmMedium = '',
  utmCampaign = '',
  referrer = ''
}) {
  const db = getDb();
  db.prepare(`
    INSERT INTO analytics_events (
      event_name, page_path, cta_label, placement, anon_session_id,
      utm_source, utm_medium, utm_campaign, referrer, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    eventName,
    pagePath,
    ctaLabel,
    placement,
    anonSessionId,
    utmSource,
    utmMedium,
    utmCampaign,
    referrer,
    new Date().toISOString()
  );
}

/**
 * Queries leads for the Admin Dashboard with filtering and pagination.
 */
export function queryLeads({
  tab = 'all',
  search = '',
  formType = '',
  leadSource = '',
  status = '',
  country = '',
  serviceInterest = '',
  dateFrom = '',
  dateTo = '',
  limit = 50,
  offset = 0
} = {}) {
  classifyStaleLeadsAndExpire();
  const db = getDb();

  const where = [];
  const params = [];

  if (tab === 'international') {
    where.push("(lead_type = 'International Patient' OR form_type = 'international') AND lifecycle_state NOT IN ('WITHDRAWN', 'EXPIRED')");
  } else if (tab === 'new') {
    where.push("lead_status = 'New' AND lifecycle_state NOT IN ('WITHDRAWN', 'EXPIRED')");
  } else if (tab === 'abandoned') {
    where.push("lifecycle_state = 'ABANDONED' OR lead_status = 'Abandoned Enquiry'");
  } else if (tab === 'submitted') {
    where.push("lifecycle_state = 'SUBMITTED'");
  } else if (tab === 'contacted') {
    where.push("lead_status = 'Contacted'");
  } else if (tab === 'appointments') {
    where.push("(lead_status = 'Appointment Booked' OR (form_type = 'appointment' AND lifecycle_state = 'SUBMITTED'))");
  } else if (tab === 'converted') {
    where.push("lead_status = 'Converted'");
  } else if (tab === 'not_interested') {
    where.push("lead_status = 'Not Interested'");
  } else if (tab === 'withdrawn_expired') {
    where.push("lifecycle_state IN ('WITHDRAWN', 'EXPIRED')");
  } else {
    // 'all' excludes withdrawn/expired by default so ordinary follow-up queues stay clean
    where.push("lifecycle_state NOT IN ('WITHDRAWN', 'EXPIRED')");
  }

  if (search) {
    const q = `%${search.trim()}%`;
    where.push('(lead_id LIKE ? OR full_name LIKE ? OR mobile_number LIKE ? OR email LIKE ? OR country LIKE ? OR service_interest LIKE ?)');
    params.push(q, q, q, q, q, q);
  }
  if (formType) {
    where.push('form_type = ?');
    params.push(formType);
  }
  if (leadSource) {
    where.push('lead_source = ?');
    params.push(leadSource);
  }
  if (status) {
    where.push('lead_status = ?');
    params.push(status);
  }
  if (country) {
    where.push('country = ?');
    params.push(country);
  }
  if (serviceInterest) {
    where.push('service_interest = ?');
    params.push(serviceInterest);
  }
  if (dateFrom) {
    where.push('created_at >= ?');
    params.push(dateFrom);
  }
  if (dateTo) {
    where.push('created_at <= ?');
    params.push(dateTo.length === 10 ? `${dateTo}T23:59:59.999Z` : dateTo);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const totalRow = db.prepare(`SELECT COUNT(*) AS cnt FROM leads ${whereSql}`).get(...params);

  const safeLimit = Math.min(200, Math.max(1, Number(limit) || 50));
  const safeOffset = Math.max(0, Number(offset) || 0);

  const items = db
    .prepare(`SELECT * FROM leads ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
    .all(...params, safeLimit, safeOffset);

  return {
    total: totalRow ? totalRow.cnt : 0,
    items
  };
}

/**
 * Computes Admin Dashboard KPIs and Analytics & Conversion Reports.
 * Strictly keeps anonymous event metrics separate from identified lead counts.
 */
export function getDashboardMetrics({ dateFrom = '', dateTo = '' } = {}) {
  classifyStaleLeadsAndExpire();
  const db = getDb();

  const leadDateWhere = [];
  const leadParams = [];
  const eventDateWhere = [];
  const eventParams = [];

  if (dateFrom) {
    leadDateWhere.push('created_at >= ?');
    leadParams.push(dateFrom);
    eventDateWhere.push('created_at >= ?');
    eventParams.push(dateFrom);
  }
  if (dateTo) {
    const end = dateTo.length === 10 ? `${dateTo}T23:59:59.999Z` : dateTo;
    leadDateWhere.push('created_at <= ?');
    leadParams.push(end);
    eventDateWhere.push('created_at <= ?');
    eventParams.push(end);
  }

  const lWhere = leadDateWhere.length ? `AND ${leadDateWhere.join(' AND ')}` : '';
  const eWhere = eventDateWhere.length ? `WHERE ${eventDateWhere.join(' AND ')}` : '';
  const todayIso = new Date().toISOString().slice(0, 10);

  const summary = db
    .prepare(`
      SELECT
        COUNT(*) AS total_identified_leads,
        SUM(CASE WHEN lead_status = 'New' THEN 1 ELSE 0 END) AS new_enquiries,
        SUM(CASE WHEN lifecycle_state = 'ABANDONED' OR lead_status = 'Abandoned Enquiry' THEN 1 ELSE 0 END) AS abandoned_enquiries,
        SUM(CASE WHEN lifecycle_state = 'SUBMITTED' THEN 1 ELSE 0 END) AS submitted_enquiries,
        SUM(CASE WHEN lead_status = 'Appointment Booked' THEN 1 ELSE 0 END) AS appointments_booked,
        SUM(CASE WHEN lead_status = 'Converted' THEN 1 ELSE 0 END) AS converted_leads,
        SUM(CASE WHEN form_type = 'callback' AND lifecycle_state = 'SUBMITTED' THEN 1 ELSE 0 END) AS callback_submissions,
        SUM(CASE WHEN form_type = 'appointment' AND lifecycle_state = 'SUBMITTED' THEN 1 ELSE 0 END) AS appointment_submissions,
        SUM(CASE WHEN form_type = 'contact' AND lifecycle_state = 'SUBMITTED' THEN 1 ELSE 0 END) AS contact_submissions,
        SUM(CASE WHEN (lead_type = 'International Patient' OR form_type = 'international') THEN 1 ELSE 0 END) AS international_enquiries,
        SUM(CASE WHEN follow_up_date IS NOT NULL AND follow_up_date != '' AND lead_status NOT IN ('Converted', 'Not Interested') THEN 1 ELSE 0 END) AS followups_scheduled,
        SUM(CASE WHEN follow_up_date IS NOT NULL AND follow_up_date != '' AND substr(follow_up_date, 1, 10) <= ? AND lead_status NOT IN ('Converted', 'Not Interested') THEN 1 ELSE 0 END) AS followups_due,
        SUM(CASE WHEN follow_up_date IS NOT NULL AND follow_up_date != '' AND substr(follow_up_date, 1, 10) < ? AND lead_status NOT IN ('Converted', 'Not Interested') THEN 1 ELSE 0 END) AS followups_overdue,
        SUM(CASE WHEN consent_status = 'granted' AND form_session_id IS NOT NULL THEN 1 ELSE 0 END) AS consented_capture_sessions
      FROM leads
      WHERE lifecycle_state NOT IN ('WITHDRAWN', 'EXPIRED') ${lWhere}
    `)
    .get(todayIso, todayIso, ...leadParams);

  const withdrawnExpired = db
    .prepare(`
      SELECT
        SUM(CASE WHEN lifecycle_state = 'WITHDRAWN' THEN 1 ELSE 0 END) AS withdrawn_count,
        SUM(CASE WHEN lifecycle_state = 'EXPIRED' THEN 1 ELSE 0 END) AS expired_count
      FROM leads
    `)
    .get();

  const sourceDist = db
    .prepare(`
      SELECT lead_source, COUNT(*) AS count
      FROM leads
      WHERE lifecycle_state NOT IN ('WITHDRAWN', 'EXPIRED') ${lWhere}
      GROUP BY lead_source
      ORDER BY count DESC
    `)
    .all(...leadParams);

  const eventCountsRows = db
    .prepare(`
      SELECT event_name, COUNT(*) AS count
      FROM analytics_events
      ${eWhere}
      GROUP BY event_name
    `)
    .all(...eventParams);

  const eventsMap = {};
  for (const r of eventCountsRows) {
    eventsMap[r.event_name] = r.count;
  }

  const uniqueVisitorsRow = db
    .prepare(`
      SELECT COUNT(DISTINCT anon_session_id) AS unique_sessions
      FROM analytics_events
      ${eWhere ? `${eWhere} AND` : 'WHERE'} event_name = 'page_view' AND anon_session_id != ''
    `)
    .get(...eventParams);

  const serviceViews = db
    .prepare(`
      SELECT page_path, COUNT(*) AS views
      FROM analytics_events
      ${eWhere ? `${eWhere} AND` : 'WHERE'} event_name = 'page_view' AND page_path LIKE '/services%'
      GROUP BY page_path
      ORDER BY views DESC
      LIMIT 12
    `)
    .all(...eventParams);

  const topPages = db
    .prepare(`
      SELECT page_path, COUNT(*) AS views
      FROM analytics_events
      ${eWhere ? `${eWhere} AND` : 'WHERE'} event_name = 'page_view'
      GROUP BY page_path
      ORDER BY views DESC
      LIMIT 12
    `)
    .all(...eventParams);

  const upcomingFollowups = db
    .prepare(`
      SELECT lead_id, full_name, mobile_number, lead_status, follow_up_date, form_type, originating_page
      FROM leads
      WHERE follow_up_date IS NOT NULL AND follow_up_date != ''
        AND lifecycle_state NOT IN ('WITHDRAWN', 'EXPIRED')
        AND lead_status NOT IN ('Converted', 'Not Interested')
      ORDER BY follow_up_date ASC
      LIMIT 20
    `)
    .all();

  const trackedVisitors = uniqueVisitorsRow?.unique_sessions || 0;
  const websiteVisits = eventsMap.page_view || 0;
  const submittedEnquiries = summary?.submitted_enquiries || 0;
  const consentedSessions = summary?.consented_capture_sessions || 0;
  const abandonedEnquiries = summary?.abandoned_enquiries || 0;

  const submittedConversionRate =
    trackedVisitors > 0 ? Number(((submittedEnquiries / trackedVisitors) * 100).toFixed(2)) : 0;
  const abandonedEnquiryRate =
    consentedSessions > 0 ? Number(((abandonedEnquiries / consentedSessions) * 100).toFixed(2)) : 0;

  return {
    leads: {
      totalIdentified: summary?.total_identified_leads || 0,
      newEnquiries: summary?.new_enquiries || 0,
      abandonedEnquiries,
      submittedEnquiries,
      appointmentsBooked: summary?.appointments_booked || 0,
      convertedLeads: summary?.converted_leads || 0,
      callbackEnquiries: summary?.callback_submissions || 0,
      appointmentSubmissions: summary?.appointment_submissions || 0,
      contactSubmissions: summary?.contact_submissions || 0,
      internationalEnquiries: summary?.international_enquiries || 0,
      followupsScheduled: summary?.followups_scheduled || 0,
      followupsDue: summary?.followups_due || 0,
      followupsOverdue: summary?.followups_overdue || 0,
      withdrawnCount: withdrawnExpired?.withdrawn_count || 0,
      expiredCount: withdrawnExpired?.expired_count || 0
    },
    anonymousEvents: {
      websiteVisits,
      uniqueTrackedVisitors: trackedVisitors,
      servicePageViews: serviceViews.reduce((acc, s) => acc + s.views, 0),
      whatsappClicks: eventsMap.whatsapp_click || 0,
      phoneClicks: eventsMap.phone_click || 0,
      appointmentCtaClicks: eventsMap.appointment_cta_click || 0,
      callbackCtaClicks: eventsMap.callback_cta_click || 0,
      formsOpened: eventsMap.form_opened || 0,
      formsStarted: eventsMap.form_started || 0,
      mapsClicks: eventsMap.maps_click || 0
    },
    rates: {
      submittedConversionRate,
      submittedConversionFormula: 'Submitted enquiries / unique tracked visitors',
      abandonedEnquiryRate,
      abandonedEnquiryFormula: 'Abandoned enquiries / consented form sessions that reached capture'
    },
    leadSourceDistribution: sourceDist,
    popularServicePages: serviceViews,
    topPages,
    upcomingFollowups
  };
}

export function getLeadDetail(leadId) {
  classifyStaleLeadsAndExpire();
  const db = getDb();
  const lead = db.prepare('SELECT * FROM leads WHERE lead_id = ?').get(leadId);
  if (!lead) return null;
  const history = db
    .prepare('SELECT * FROM lead_followups WHERE lead_id = ? ORDER BY created_at DESC')
    .all(leadId);
  return { lead, history };
}

const ALLOWED_ADMIN_STATUSES = new Set([
  'New',
  'Abandoned Enquiry',
  'Submitted',
  'Contacted',
  'Follow-up Required',
  'Appointment Booked',
  'Converted',
  'Not Interested'
]);

export function updateLeadAdmin(leadId, patch, actor = 'admin') {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM leads WHERE lead_id = ?').get(leadId);
  if (!existing) return null;
  if (existing.lifecycle_state === 'WITHDRAWN' || existing.lifecycle_state === 'EXPIRED') {
    throw new Error('Withdrawn or expired records cannot be modified for follow-up.');
  }

  const nowIso = new Date().toISOString();
  const updates = [];
  const params = [];

  if (patch.leadStatus && ALLOWED_ADMIN_STATUSES.has(patch.leadStatus)) {
    updates.push('lead_status = ?');
    params.push(patch.leadStatus);
  }
  if (patch.followUpDate !== undefined) {
    updates.push('follow_up_date = ?');
    params.push(patch.followUpDate || null);
  }
  if (patch.internalNotes !== undefined) {
    updates.push('internal_notes = ?');
    params.push(String(patch.internalNotes || '').slice(0, 4000));
  }
  if (patch.contactedAt || patch.contactMethod || patch.contactOutcome) {
    updates.push('last_contacted_at = ?');
    params.push(patch.contactedAt || nowIso);
    if (patch.contactMethod) {
      updates.push('last_contact_method = ?');
      params.push(String(patch.contactMethod).slice(0, 40));
    }
    if (patch.contactOutcome) {
      updates.push('last_contact_outcome = ?');
      params.push(String(patch.contactOutcome).slice(0, 200));
    }
  }

  if (updates.length > 0) {
    updates.push('updated_at = ?');
    params.push(nowIso, leadId);
    db.prepare(`UPDATE leads SET ${updates.join(', ')} WHERE lead_id = ?`).run(...params);
  }

  addLogEntry(db, {
    leadId,
    actionType: patch.actionType || (patch.contactMethod ? 'contact_attempt' : 'follow_up'),
    contactMethod: patch.contactMethod || '',
    outcome: patch.contactOutcome || patch.leadStatus || '',
    note: patch.logNote || patch.internalNotes || (patch.followUpDate ? `Follow-up scheduled for ${patch.followUpDate}` : 'Lead updated'),
    scheduledFor: patch.followUpDate || null,
    actor
  });

  return getLeadDetail(leadId);
}

export function deleteOrAnonymizeLead(leadId, mode = 'anonymize', actor = 'admin') {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM leads WHERE lead_id = ?').get(leadId);
  if (!existing) return { found: false };

  if (mode === 'delete') {
    db.prepare('DELETE FROM leads WHERE lead_id = ?').run(leadId);
    return { found: true, mode: 'deleted' };
  }

  const nowIso = new Date().toISOString();
  db.prepare(`
    UPDATE leads
    SET full_name = '[Deleted by Admin]',
        mobile_number = '[Redacted]',
        email = '',
        message = '',
        internal_notes = '',
        consent_status = 'withdrawn',
        lifecycle_state = 'WITHDRAWN',
        lead_status = 'Withdrawn',
        withdrawn_at = ?,
        updated_at = ?
    WHERE lead_id = ?
  `).run(nowIso, nowIso, leadId);

  addLogEntry(db, {
    leadId,
    actionType: 'consent_event',
    contactMethod: 'system',
    outcome: 'Anonymized',
    note: 'Lead PII scrubbed by administrator request.',
    actor
  });

  return { found: true, mode: 'anonymized' };
}

function escapeCsvCell(val) {
  let s = String(val === null || val === undefined ? '' : val);
  // Prevent CSV formula injection
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportLeadsCsv(filters = {}) {
  const { items } = queryLeads({ ...filters, limit: 5000, offset: 0 });
  const headers = [
    'Lead ID',
    'Lead Type',
    'Full Name',
    'Country',
    'City',
    'Mobile Number',
    'Email',
    'Preferred Contact Method',
    'Time Zone',
    'Preferred Contact Time',
    'Visit Period',
    'Form Type',
    'Lead Source',
    'Originating Page',
    'Service Interest',
    'Preferred Date',
    'Consent Status',
    'Consent Timestamp',
    'Consent Version',
    'Lifecycle State',
    'Lead Status',
    'Follow-up Date',
    'Created At',
    'Last Activity'
  ];

  const rows = items.map(r => [
    r.lead_id,
    r.lead_type || 'General',
    r.full_name,
    r.country || '',
    r.city || '',
    r.mobile_number,
    r.email,
    r.preferred_contact_method || '',
    r.timezone || '',
    r.preferred_time || '',
    r.visit_period || '',
    r.form_type,
    r.lead_source,
    r.originating_page,
    r.service_interest,
    r.preferred_date,
    r.consent_status,
    r.consent_timestamp,
    r.consent_version,
    r.lifecycle_state,
    r.lead_status,
    r.follow_up_date,
    r.created_at,
    r.last_activity
  ]);

  return [headers, ...rows].map(row => row.map(escapeCsvCell).join(',')).join('\r\n');
}

// ─── Admin Sessions ──────────────────────────────────────────────────────────

export function createAdminSession(tokenHash, username, role = 'admin', ttlHours = 12) {
  const db = getDb();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlHours * 3600 * 1000).toISOString();
  db.prepare('DELETE FROM admin_sessions WHERE expires_at <= ?').run(now.toISOString());
  db.prepare(
    'INSERT INTO admin_sessions (token_hash, username, role, created_at, expires_at) VALUES (?, ?, ?, ?, ?)'
  ).run(tokenHash, username, role, now.toISOString(), expiresAt);
  return { username, role, expiresAt };
}

export function getAdminSession(tokenHash) {
  const db = getDb();
  const row = db.prepare('SELECT * FROM admin_sessions WHERE token_hash = ?').get(tokenHash);
  if (!row) return null;
  if (row.expires_at <= new Date().toISOString()) {
    db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }
  return row;
}

export function deleteAdminSession(tokenHash) {
  const db = getDb();
  db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(tokenHash);
}

