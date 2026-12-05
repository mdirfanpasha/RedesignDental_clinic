/**
 * api/admin/me.js
 * Checks current authenticated admin session.
 */

import { requireAdmin, isAdminAuthConfigured } from '../../lib/security/adminAuth.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }
  if (!isAdminAuthConfigured()) {
    return res.status(503).json({ success: false, configured: false, error: 'Admin auth not configured' });
  }
  const session = requireAdmin(req, res);
  if (!session) return;
  return res.status(200).json({
    success: true,
    configured: true,
    user: { username: session.username, role: session.role, expiresAt: session.expires_at }
  });
}

