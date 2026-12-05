/**
 * api/leads/whatsapp-capture.js
 * Optional callback lead capture when visitor chooses "Share Details & Continue to WhatsApp".
 */

import { whatsappCapturePayloadSchema } from '../../lib/security/schemas.js';
import { sanitizeText, maskName, maskPhone } from '../../lib/security/sanitize.js';
import { formRateLimiter } from '../../lib/security/rateLimiter.js';
import { verifySameOrigin } from '../../lib/security/formSession.js';
import { createWhatsAppCaptureLead, hashIp } from '../../lib/db/leadsDb.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  if (!verifySameOrigin(req)) {
    return res.status(403).json({ success: false, error: 'Forbidden origin' });
  }

  const rate = formRateLimiter.check(req);
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.resetTime));
    return res.status(429).json({ success: false, error: 'Too many requests. Please try again shortly.' });
  }

  try {
    const rawBody = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    if (rawBody.clinic_hp) {
      return res.status(400).json({ success: false, error: 'Submission rejected' });
    }

    const parsed = whatsappCapturePayloadSchema.safeParse(rawBody);
    if (!parsed.success) {
      const msg = parsed.error.issues?.[0]?.message || 'Please enter a valid name and 10-digit mobile number';
      return res.status(400).json({ success: false, error: msg });
    }

    const data = parsed.data;
    const cleanName = sanitizeText(data.name, 100);
    const cleanPhone = sanitizeText(data.phone, 20);
    const cleanPage = sanitizeText(data.originatingPage || '/', 300);
    const cleanService = sanitizeText(data.serviceInterest || '', 150);
    const remoteIp = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '';

    const lead = createWhatsAppCaptureLead({
      fullName: cleanName,
      mobileNumber: cleanPhone,
      originatingPage: cleanPage,
      serviceInterest: cleanService,
      utm: data.utm || {},
      ipHash: hashIp(remoteIp)
    });

    console.log(`[WhatsApp Capture] Lead created (${lead.lead_id}) for ${maskName(cleanName)} (${maskPhone(cleanPhone)})`);

    return res.status(200).json({
      success: true,
      referenceId: lead.lead_id
    });
  } catch {
    return res.status(400).json({ success: false, error: 'Invalid request payload' });
  }
}

