/**
 * api/admin/login.js
 * Protected Admin Login Endpoint with Rate Limiting & Timing-Safe Password Verification
 */

import { adminLoginRateLimiter } from '../../lib/security/rateLimiter.js';
import { verifyAdminCredentials, startAdminSession } from '../../lib/security/adminAuth.js';
import { verifySameOrigin } from '../../lib/security/formSession.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  if (!verifySameOrigin(req)) {
    return res.status(403).json({ success: false, error: 'Invalid request origin' });
  }

  const rate = adminLoginRateLimiter.check(req);
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.resetTime));
    return res.status(429).json({
      success: false,
      error: 'Too many login attempts. Please wait before trying again.'
    });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const username = String(body.username || '').trim();
    const password = String(body.password || '');

    if (!username || !password) {
      return res.status(400).json({ success: false, error: 'Username and password are required' });
    }

    const result = verifyAdminCredentials(username, password);
    if (!result.configured) {
      return res.status(503).json({
        success: false,
        error: 'Admin authentication is not configured. Set ADMIN_USERNAME and ADMIN_PASSWORD (or ADMIN_PASSWORD_HASH) in server environment variables.'
      });
    }

    if (!result.valid) {
      return res.status(401).json({ success: false, error: 'Invalid username or password' });
    }

    const session = startAdminSession(req, res, result.username, 'admin');
    return res.status(200).json({
      success: true,
      user: { username: session.username, role: session.role, expiresAt: session.expiresAt }
    });
  } catch {
    return res.status(400).json({ success: false, error: 'Invalid request payload' });
  }
}

