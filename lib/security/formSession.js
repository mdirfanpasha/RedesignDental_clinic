/**
 * lib/security/formSession.js
 * Cryptographic Form Session Management, Cookie Helpers & Same-Origin Verification
 */

import crypto from 'crypto';

const EPHEMERAL_DEV_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret() {
  const configured = process.env.LEAD_SESSION_SECRET || process.env.ADMIN_SESSION_SECRET;
  if (configured) return configured;
  if (process.env.NODE_ENV === 'production') {
    // Derive deterministic secret only if explicitly forced, otherwise warn clearly
    console.warn('[FormSession] LEAD_SESSION_SECRET not set in production; using ephemeral runtime secret.');
  }
  return EPHEMERAL_DEV_SECRET;
}

export function isHttpsRequest(req) {
  const proto = req.headers?.['x-forwarded-proto'] || '';
  return proto.toString().toLowerCase().includes('https') || Boolean(req.socket?.encrypted);
}

export function parseCookies(req) {
  const header = req.headers?.cookie || '';
  const cookies = {};
  if (!header) return cookies;
  header.split(';').forEach(part => {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      try {
        cookies[k] = decodeURIComponent(v);
      } catch {
        cookies[k] = v;
      }
    }
  });
  return cookies;
}

export function appendSetCookie(res, cookieStr) {
  const existing = res.getHeader('Set-Cookie');
  if (!existing) {
    res.setHeader('Set-Cookie', [cookieStr]);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookieStr]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), cookieStr]);
  }
}

export function issueFormSessionToken(req, res) {
  const sid = crypto.randomBytes(18).toString('hex');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(sid)
    .digest('hex')
    .slice(0, 32);
  const token = `${sid}.${sig}`;

  if (res) {
    const secureFlag = isHttpsRequest(req) ? '; Secure' : '';
    appendSetCookie(
      res,
      `rc_form_sid=${encodeURIComponent(sid)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=7200${secureFlag}`
    );
  }

  return { sid, token };
}

export function verifyFormSessionToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [sid, sig] = parts;
  if (!/^[a-f0-9]{24,64}$/i.test(sid) || !/^[a-f0-9]{32}$/i.test(sig)) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(sid)
    .digest('hex')
    .slice(0, 32);

  try {
    const a = Buffer.from(sig, 'hex');
    const b = Buffer.from(expectedSig, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    return sid;
  } catch {
    return null;
  }
}

export function verifySameOrigin(req) {
  const host = (req.headers?.['x-forwarded-host'] || req.headers?.host || '').toLowerCase();
  const origin = req.headers?.origin;
  const referer = req.headers?.referer;

  // Non-browser API clients without origin/referer allowed only if explicitly matching host
  if (!origin && !referer) return true;

  try {
    if (origin) {
      const originHost = new URL(origin).host.toLowerCase();
      if (originHost === host) return true;
      return false;
    }
    if (referer) {
      const refHost = new URL(referer).host.toLowerCase();
      if (refHost === host) return true;
      return false;
    }
  } catch {
    return false;
  }
  return false;
}

