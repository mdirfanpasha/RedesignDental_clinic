/**
 * api/analytics/event.js
 * Strictly Anonymous Visitor Activity & CTA Click Tracking (Zero PII).
 */

import { analyticsEventPayloadSchema } from '../../lib/security/schemas.js';
import { sanitizeText } from '../../lib/security/sanitize.js';
import { analyticsRateLimiter } from '../../lib/security/rateLimiter.js';
import { verifySameOrigin } from '../../lib/security/formSession.js';
import { recordAnalyticsEvent } from '../../lib/db/leadsDb.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  if (!verifySameOrigin(req)) {
    return res.status(403).json({ success: false, error: 'Forbidden origin' });
  }

  const rate = analyticsRateLimiter.check(req);
  if (!rate.allowed) {
    return res.status(429).json({ success: false, error: 'Rate limit exceeded' });
  }

  try {
    const rawBody = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const parsed = analyticsEventPayloadSchema.safeParse(rawBody);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: 'Invalid analytics event payload' });
    }

    const d = parsed.data;
    recordAnalyticsEvent({
      eventName: d.eventName,
      pagePath: sanitizeText(d.pagePath, 300),
      ctaLabel: sanitizeText(d.ctaLabel || '', 120),
      placement: sanitizeText(d.placement || '', 120),
      anonSessionId: sanitizeText(d.anonSessionId || '', 100),
      utmSource: sanitizeText(d.utm?.source || '', 120),
      utmMedium: sanitizeText(d.utm?.medium || '', 120),
      utmCampaign: sanitizeText(d.utm?.campaign || '', 150),
      referrer: sanitizeText(d.referrer || '', 300)
    });

    return res.status(200).json({ success: true });
  } catch {
    return res.status(400).json({ success: false, error: 'Invalid JSON payload' });
  }
}

