/**
 * api/admin.js
 * Consolidated Vercel Serverless Function for Admin Auth, Leads CRM, Detail, & Export.
 */

import loginHandler from '../lib/handlers/admin/login.js';
import logoutHandler from '../lib/handlers/admin/logout.js';
import meHandler from '../lib/handlers/admin/me.js';
import leadsHandler from '../lib/handlers/admin/leads.js';
import leadDetailHandler from '../lib/handlers/admin/lead-detail.js';
import exportHandler from '../lib/handlers/admin/export.js';

function resolveRoute(req) {
  if (req.query?.route) return String(req.query.route);
  const pathPart = (req.url || '').split('?')[0];
  if (pathPart.endsWith('/login')) return 'login';
  if (pathPart.endsWith('/logout')) return 'logout';
  if (pathPart.endsWith('/me')) return 'me';
  if (pathPart.endsWith('/export')) return 'export';
  if (pathPart.includes('/leads/')) return 'lead-detail';
  return 'leads';
}

export default async function handler(req, res) {
  const route = resolveRoute(req);
  switch (route) {
    case 'login':
      return loginHandler(req, res);
    case 'logout':
      return logoutHandler(req, res);
    case 'me':
      return meHandler(req, res);
    case 'export':
      return exportHandler(req, res);
    case 'lead-detail':
      return leadDetailHandler(req, res);
    case 'leads':
    default:
      return leadsHandler(req, res);
  }
}
