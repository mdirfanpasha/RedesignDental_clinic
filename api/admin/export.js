/**
 * api/admin/export.js
 * Protected Restricted CSV Export Endpoint (Authenticated Admins Only, Formula-Injection Safe)
 */

import { requireAdmin } from '../../lib/security/adminAuth.js';
import { exportLeadsCsv } from '../../lib/db/leadsDb.js';

function getQueryParams(req) {
  if (req.query && typeof req.query === 'object') return req.query;
  try {
    const u = new URL(req.url, 'http://localhost');
    return Object.fromEntries(u.searchParams.entries());
  } catch {
    return {};
  }
}

export default async function handler(req, res) {
  const session = requireAdmin(req, res);
  if (!session) return;

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const q = getQueryParams(req);
  const csv = exportLeadsCsv({
    tab: q.tab || 'all',
    search: q.search || '',
    formType: q.formType || '',
    leadSource: q.leadSource || '',
    status: q.status || '',
    country: q.country || '',
    serviceInterest: q.serviceInterest || '',
    dateFrom: q.dateFrom || '',
    dateTo: q.dateTo || ''
  });

  const dateStamp = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="redesign-leads-${dateStamp}.csv"`);
  return res.status(200).send(csv);
}

