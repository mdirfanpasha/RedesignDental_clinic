/**
 * api/leads/partial.js
 * Consent-Based Partial / Abandoned-Form Capture Endpoint
 * Only stores Name & validated Mobile Number when explicit consent is granted.
 */

import { partialLeadPayloadSchema } from '../../lib/security/schemas.js';
import { sanitizeText, maskName, maskPhone } from '../../lib/security/sanitize.js';
import { autosaveRateLimiter } from '../../lib/security/rateLimiter.js';
import { verifyFormSessionToken, verifySameOrigin } from '../../lib/security/formSession.js';
import { upsertConsentedPartialLead, hashIp, CONSENT_TEXT } from '../../lib/db/leadsDb.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  if (!verifySameOrigin(req)) {
    return res.status(403).json({ success: false, error: 'Forbidden origin' });
  }

  const rate = autosaveRateLimiter.check(req);
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.resetTime));
    return res.status(429).json({ success: false, error: 'Too many autosave requests' });
  }

  try {
    const rawBody = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};

    const parsed = partialLeadPayloadSchema.safeParse(rawBody);
    if (!parsed.success) {
      const msg = parsed.error.issues?.[0]?.message || 'Invalid partial capture payload';
      return res.status(400).json({ success: false, error: msg });
    }

    const data = parsed.data;
    const formSessionId = verifyFormSessionToken(data.formSessionToken);
    if (!formSessionId) {
      return res.status(401).json({ success: false, error: 'Invalid or expired form session' });
    }

    const cleanName = sanitizeText(data.name, 100);
    const cleanPhone = sanitizeText(data.phone, 20);
    const cleanPage = sanitizeText(data.originatingPage, 300);
    const cleanService = sanitizeText(data.serviceInterest || '', 150);
    const remoteIp = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '';

    const result = upsertConsentedPartialLead({
      formSessionId,
      fullName: cleanName,
      mobileNumber: cleanPhone,
      formType: data.formType,
      originatingPage: cleanPage,
      serviceInterest: cleanService,
      consentTimestamp: data.consentTimestamp || new Date().toISOString(),
      consentVersion: data.consentVersion,
      consentText: CONSENT_TEXT,
      utm: data.utm || {},
      ipHash: hashIp(remoteIp)
    });

    if (result.action === 'withdrawn_blocked') {
      return res.status(403).json({ success: false, error: 'Consent was withdrawn for this session' });
    }

    console.log(
      `[Lead Partial Capture] ${result.action} (${result.lead?.lead_id}) for ${maskName(cleanName)} (${maskPhone(cleanPhone)})`
    );

    return res.status(200).json({
      success: true,
      action: result.action,
      lifecycleState: result.lead?.lifecycle_state || 'IN_PROGRESS'
    });
  } catch (err) {
    return res.status(400).json({ success: false, error: 'Invalid request payload' });
  }
}

