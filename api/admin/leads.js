/**
 * api/admin/leads.js
 * Protected Admin Endpoint: List/filter leads + dashboard KPIs & conversion analytics.
 */

import { requireAdmin } from '../../lib/security/adminAuth.js';
import { queryLeads, getDashboardMetrics } from '../../lib/db/leadsDb.js';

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

  try {
    const q = getQueryParams(req);
    const leads = queryLeads({
      tab: q.tab || 'all',
      search: q.search || '',
      formType: q.formType || '',
      leadSource: q.leadSource || '',
      status: q.status || '',
      country: q.country || '',
      serviceInterest: q.serviceInterest || '',
      dateFrom: q.dateFrom || '',
      dateTo: q.dateTo || '',
      limit: Number(q.limit) || 50,
      offset: Number(q.offset) || 0
    });

    const metrics = getDashboardMetrics({
      dateFrom: q.dateFrom || '',
      dateTo: q.dateTo || ''
    });

    return res.status(200).json({
      success: true,
      leads,
      metrics
    });
  } catch (err) {
    console.error('[Admin Leads API Error]', err?.message || err);
    return res.status(500).json({ success: false, error: 'Failed to load leads' });
  }
}

