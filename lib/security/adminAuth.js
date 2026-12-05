/**
 * lib/security/adminAuth.js
 * Secure Administrator Authentication & Session Management
 */

import crypto from 'crypto';
import { createAdminSession, getAdminSession, deleteAdminSession } from '../db/leadsDb.js';
import { parseCookies, appendSetCookie, isHttpsRequest, verifySameOrigin } from './formSession.js';

const ADMIN_COOKIE_NAME = 'rc_admin_session';

function getAdminSecret() {
  return process.env.ADMIN_SESSION_SECRET || process.env.LEAD_SESSION_SECRET || 'dev-only-admin-secret-change-me';
}

export function isAdminAuthConfigured() {
  const hasUser = Boolean(process.env.ADMIN_USERNAME);
  const hasPass = Boolean(process.env.ADMIN_PASSWORD_HASH || process.env.ADMIN_PASSWORD);
  return hasUser && hasPass;
}

function hashSessionToken(rawToken) {
  return crypto.createHmac('sha256', getAdminSecret()).update(rawToken).digest('hex');
}

function verifyPasswordHash(plainPassword, storedHash) {
  // Format: scrypt$saltHex$derivedHex
  const parts = String(storedHash || '').split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, saltHex, hashHex] = parts;
  try {
    const derived = crypto.scryptSync(plainPassword, saltHex, 64);
    const expected = Buffer.from(hashHex, 'hex');
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function verifyAdminCredentials(username, password) {
  const configuredUser = process.env.ADMIN_USERNAME;
  const configuredHash = process.env.ADMIN_PASSWORD_HASH;
  const configuredPlain = process.env.ADMIN_PASSWORD;

  if (!configuredUser || (!configuredHash && !configuredPlain)) {
    return { configured: false, valid: false };
  }

  const userBuf = Buffer.from(String(username || '').trim());
  const expectedUserBuf = Buffer.from(String(configuredUser).trim());
  const userMatch = userBuf.length === expectedUserBuf.length && crypto.timingSafeEqual(userBuf, expectedUserBuf);

  let passMatch = false;
  if (configuredHash) {
    passMatch = verifyPasswordHash(String(password || ''), configuredHash);
  } else if (configuredPlain) {
    const passBuf = Buffer.from(String(password || ''));
    const expectedPassBuf = Buffer.from(String(configuredPlain));
    passMatch = passBuf.length === expectedPassBuf.length && crypto.timingSafeEqual(passBuf, expectedPassBuf);
  }

  return { configured: true, valid: userMatch && passMatch, username: configuredUser };
}

export function startAdminSession(req, res, username, role = 'admin') {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(rawToken);
  const session = createAdminSession(tokenHash, username, role, 12);
  const secureFlag = isHttpsRequest(req) ? '; Secure' : '';
  appendSetCookie(
    res,
    `${ADMIN_COOKIE_NAME}=${encodeURIComponent(rawToken)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=43200${secureFlag}`
  );
  return session;
}

export function endAdminSession(req, res) {
  const cookies = parseCookies(req);
  const rawToken = cookies[ADMIN_COOKIE_NAME];
  if (rawToken) {
    deleteAdminSession(hashSessionToken(rawToken));
  }
  const secureFlag = isHttpsRequest(req) ? '; Secure' : '';
  appendSetCookie(
    res,
    `${ADMIN_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secureFlag}`
  );
}

export function authenticateAdminRequest(req) {
  const cookies = parseCookies(req);
  const rawToken = cookies[ADMIN_COOKIE_NAME];
  if (!rawToken) return null;
  const session = getAdminSession(hashSessionToken(rawToken));
  return session || null;
}

export function requireAdmin(req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');

  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !verifySameOrigin(req)) {
    res.status(403).json({ success: false, error: 'Invalid request origin' });
    return null;
  }

  const session = authenticateAdminRequest(req);
  if (!session) {
    res.status(401).json({ success: false, error: 'Authentication required' });
    return null;
  }
  return session;
}

