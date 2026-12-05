/**
 * api/admin/lead-detail.js
 * Protected Admin Endpoint: Single lead details, status/follow-up updates, and deletion/anonymization.
 */

import { requireAdmin } from '../../lib/security/adminAuth.js';
import { getLeadDetail, updateLeadAdmin, deleteOrAnonymizeLead } from '../../lib/db/leadsDb.js';
import { sanitizeText } from '../../lib/security/sanitize.js';

function resolveLeadId(req) {
  if (req.params?.id) return decodeURIComponent(req.params.id);
  if (req.query?.id) return String(req.query.id);
  const pathPart = (req.url || '').split('?')[0];
  const segments = pathPart.split('/').filter(Boolean);
  const last = segments[segments.length - 1];
  if (last && last !== 'lead-detail' && last !== 'leads') {
    return decodeURIComponent(last);
  }
  return '';
}

export default async function handler(req, res) {
  const session = requireAdmin(req, res);
  if (!session) return;

  const leadId = sanitizeText(resolveLeadId(req), 80);
  if (!leadId) {
    return res.status(400).json({ success: false, error: 'Lead ID is required' });
  }

  if (req.method === 'GET') {
    const detail = getLeadDetail(leadId);
    if (!detail) {
      return res.status(404).json({ success: false, error: 'Lead not found' });
    }
    return res.status(200).json({ success: true, ...detail });
  }

  if (req.method === 'PATCH' || req.method === 'POST') {
    try {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
      const updated = updateLeadAdmin(
        leadId,
        {
          leadStatus: body.leadStatus ? sanitizeText(body.leadStatus, 50) : undefined,
          followUpDate: body.followUpDate !== undefined ? sanitizeText(body.followUpDate || '', 40) : undefined,
          internalNotes: body.internalNotes !== undefined ? sanitizeText(body.internalNotes || '', 4000) : undefined,
          contactedAt: body.contactedAt ? sanitizeText(body.contactedAt, 40) : undefined,
          contactMethod: body.contactMethod ? sanitizeText(body.contactMethod, 40) : undefined,
          contactOutcome: body.contactOutcome ? sanitizeText(body.contactOutcome, 200) : undefined,
          logNote: body.logNote ? sanitizeText(body.logNote, 1000) : undefined,
          actionType: body.actionType ? sanitizeText(body.actionType, 40) : undefined
        },
        session.username
      );

      if (!updated) {
        return res.status(404).json({ success: false, error: 'Lead not found' });
      }
      return res.status(200).json({ success: true, ...updated });
    } catch (err) {
      return res.status(400).json({ success: false, error: err?.message || 'Unable to update lead' });
    }
  }

  if (req.method === 'DELETE') {
    const urlObj = new URL(req.url, 'http://localhost');
    const mode = urlObj.searchParams.get('mode') === 'delete' ? 'delete' : 'anonymize';
    const result = deleteOrAnonymizeLead(leadId, mode, session.username);
    if (!result.found) {
      return res.status(404).json({ success: false, error: 'Lead not found' });
    }
    return res.status(200).json({ success: true, ...result });
  }

  res.setHeader('Allow', 'GET, PATCH, DELETE');
  return res.status(405).json({ success: false, error: 'Method not allowed' });
}

