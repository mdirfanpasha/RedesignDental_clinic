/**
 * api/leads/withdraw.js
 * Immediately withdraws abandoned-form consent and scrubs partial contact details.
 */

import { withdrawLeadPayloadSchema } from '../../lib/security/schemas.js';
import { generalApiRateLimiter } from '../../lib/security/rateLimiter.js';
import { verifyFormSessionToken, verifySameOrigin } from '../../lib/security/formSession.js';
import { withdrawLeadConsent } from '../../lib/db/leadsDb.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  if (!verifySameOrigin(req)) {
    return res.status(403).json({ success: false, error: 'Forbidden origin' });
  }

  const rate = generalApiRateLimiter.check(req);
  if (!rate.allowed) {
    return res.status(429).json({ success: false, error: 'Too many requests' });
  }

  try {
    const rawBody = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const parsed = withdrawLeadPayloadSchema.safeParse(rawBody);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: 'Invalid withdrawal payload' });
    }

    const formSessionId = verifyFormSessionToken(parsed.data.formSessionToken);
    if (!formSessionId) {
      return res.status(401).json({ success: false, error: 'Invalid form session' });
    }

    const result = withdrawLeadConsent({ formSessionId });
    return res.status(200).json({ success: true, ...result });
  } catch {
    return res.status(400).json({ success: false, error: 'Invalid request payload' });
  }
}

