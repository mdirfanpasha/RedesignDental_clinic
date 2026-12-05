/**
 * api/admin/logout.js
 */

import { endAdminSession } from '../../lib/security/adminAuth.js';
import { verifySameOrigin } from '../../lib/security/formSession.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }
  if (!verifySameOrigin(req)) {
    return res.status(403).json({ success: false, error: 'Invalid origin' });
  }
  endAdminSession(req, res);
  return res.status(200).json({ success: true });
}

