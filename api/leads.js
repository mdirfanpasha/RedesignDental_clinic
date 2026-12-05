/**
 * api/leads.js
 * Consolidated Vercel Serverless Function for Lead Session, Partial Autosave, Withdraw & WhatsApp Capture.
 */

import sessionHandler from '../lib/handlers/leads/session.js';
import partialHandler from '../lib/handlers/leads/partial.js';
import withdrawHandler from '../lib/handlers/leads/withdraw.js';
import whatsappCaptureHandler from '../lib/handlers/leads/whatsapp-capture.js';

function resolveRoute(req) {
  if (req.query?.route) return String(req.query.route);
  const pathPart = (req.url || '').split('?')[0];
  if (pathPart.endsWith('/partial')) return 'partial';
  if (pathPart.endsWith('/withdraw')) return 'withdraw';
  if (pathPart.endsWith('/whatsapp-capture')) return 'whatsapp-capture';
  return 'session';
}

export default async function handler(req, res) {
  const route = resolveRoute(req);
  switch (route) {
    case 'partial':
      return partialHandler(req, res);
    case 'withdraw':
      return withdrawHandler(req, res);
    case 'whatsapp-capture':
      return whatsappCaptureHandler(req, res);
    case 'session':
    default:
      return sessionHandler(req, res);
  }
}
