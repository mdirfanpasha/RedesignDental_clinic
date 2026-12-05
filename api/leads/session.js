/**
 * api/leads/session.js
 * Issues an unpredictable, HMAC-signed form session token + HttpOnly cookie.
 */

import { generalApiRateLimiter } from '../../lib/security/rateLimiter.js';
import { issueFormSessionToken, verifySameOrigin } from '../../lib/security/formSession.js';
import { CONSENT_VERSION } from '../../lib/db/leadsDb.js';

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
    res.setHeader('Retry-After', String(rate.resetTime));
    return res.status(429).json({ success: false, error: 'Too many requests' });
  }

  res.setHeader('Cache-Control', 'no-store');
  const { token } = issueFormSessionToken(req, res);
  return res.status(200).json({
    success: true,
    formSessionToken: token,
    consentVersion: CONSENT_VERSION
  });
}

