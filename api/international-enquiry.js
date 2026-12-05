/**
 * api/international-enquiry.js
 * Hardened Production Endpoint for International Patient & Dental Tourism Enquiries
 */

import { internationalEnquiryPayloadSchema } from '../lib/security/schemas.js';
import { sanitizeText, maskPhone, maskName } from '../lib/security/sanitize.js';
import { formRateLimiter } from '../lib/security/rateLimiter.js';
import { verifyRecaptcha } from '../lib/verifyRecaptcha.js';
import { generateReferenceId, checkDuplicateSubmission, saveBookingRecord, updateNotificationStatus } from '../lib/storage/bookings.js';
import { sendCallbackWhatsAppNotification } from '../lib/notifications/whatsapp.js';
import { markLeadSubmitted, hashIp, CONSENT_VERSION } from '../lib/db/leadsDb.js';
import { verifyFormSessionToken } from '../lib/security/formSession.js';

const INTL_CONSENT_TEXT =
  'I agree that Redesign Dental Clinics may securely save my name and contact details if I leave this enquiry form without submitting it, so the clinic can contact me regarding this enquiry. This is optional. View Privacy Policy.';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const contentType = req.headers['content-type'] || '';
  if (!contentType.includes('application/json')) {
    return res.status(400).json({ success: false, error: 'Invalid Content-Type. Expected application/json' });
  }

  const rateLimit = formRateLimiter.check(req);
  res.setHeader('X-RateLimit-Limit', '5');
  res.setHeader('X-RateLimit-Remaining', String(rateLimit.remaining));
  res.setHeader('X-RateLimit-Reset', String(rateLimit.resetTime));

  if (!rateLimit.allowed) {
    res.setHeader('Retry-After', String(rateLimit.resetTime));
    return res.status(429).json({
      success: false,
      error: 'Too many requests. For your security, please wait a few minutes before trying again.'
    });
  }

  try {
    const rawBody = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};

    if (rawBody.clinic_hp || rawBody.website_hp) {
      console.warn('[Security Alert] Honeypot triggered on international enquiry form');
      return res.status(400).json({ success: false, error: 'Submission rejected' });
    }

    if (rawBody._timer && typeof rawBody._timer === 'number') {
      const durationMs = Date.now() - rawBody._timer;
      if (durationMs < 1200) {
        console.warn('[Security Alert] Automated bot timing detected on international enquiry form');
        return res.status(400).json({ success: false, error: 'Submission rejected' });
      }
    }

    const parseResult = internationalEnquiryPayloadSchema.safeParse(rawBody);
    if (!parseResult.success) {
      const firstError =
        parseResult.error.issues?.[0]?.message ||
        parseResult.error.errors?.[0]?.message ||
        'Please complete all required international enquiry fields.';
      return res.status(400).json({ success: false, error: firstError });
    }

    const validData = parseResult.data;
    const remoteIp = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '';

    const cleanName = sanitizeText(validData.name, 100);
    const cleanCountry = sanitizeText(validData.country, 100);
    const cleanCity = sanitizeText(validData.city || '', 100);
    const cleanEmail = sanitizeText(validData.email, 150);
    const cleanPhone = sanitizeText(validData.phone, 24);
    const cleanPreferredMethod = sanitizeText(validData.preferredContactMethod, 40);
    const cleanTimezone = sanitizeText(validData.timezone || '', 80);
    const cleanPreferredTime = sanitizeText(validData.preferredContactTime || '', 80);
    const cleanTreatment = sanitizeText(validData.treatmentInterest, 120);
    const cleanVisitPeriod = sanitizeText(validData.visitPeriod, 60);
    const cleanMessage = sanitizeText(validData.message || '', 2000);

    const captchaResult = await verifyRecaptcha(validData.token, remoteIp);
    if (!captchaResult.success) {
      return res.status(400).json({
        success: false,
        error: captchaResult.error || 'Security verification failed. Please refresh and try again.'
      });
    }

    const duplicate = checkDuplicateSubmission({ type: 'international', name: cleanName, phone: cleanPhone });
    if (duplicate) {
      return res.status(200).json({
        success: true,
        referenceId: duplicate.referenceId,
        isDuplicate: true,
        message: 'Your international enquiry has already been received. Our team will review it and contact you.'
      });
    }

    const formSessionId = verifyFormSessionToken(validData.formSessionToken);
    const referenceId = generateReferenceId('international');
    const summaryMsg = [
      cleanMessage || '',
      `Country: ${cleanCountry}${cleanCity ? ', ' + cleanCity : ''}`,
      `Preferred Contact: ${cleanPreferredMethod}${cleanTimezone ? ' (' + cleanTimezone + ')' : ''}${cleanPreferredTime ? ' @ ' + cleanPreferredTime : ''}`,
      `Expected Visit: ${cleanVisitPeriod}`
    ]
      .filter(Boolean)
      .join('\n');

    const leadRecord = markLeadSubmitted({
      formSessionId,
      referenceId,
      fullName: cleanName,
      mobileNumber: cleanPhone,
      email: cleanEmail,
      formType: 'international',
      leadType: 'International Patient',
      leadSource: 'international_page',
      originatingPage: '/international-patients',
      country: cleanCountry,
      city: cleanCity,
      preferredContactMethod: cleanPreferredMethod,
      timezone: cleanTimezone,
      visitPeriod: cleanVisitPeriod,
      serviceInterest: cleanTreatment,
      preferredTime: cleanPreferredTime,
      message: cleanMessage,
      consentGranted: Boolean(validData.consentGranted),
      consentTimestamp: validData.consentTimestamp || null,
      consentVersion: validData.consentVersion || CONSENT_VERSION,
      consentText: INTL_CONSENT_TEXT,
      whatsappStatus: 'pending',
      utm: validData.utm || {},
      ipHash: hashIp(remoteIp)
    });

    const finalRefId = leadRecord?.lead_id || referenceId;
    const backupRecord = {
      referenceId: finalRefId,
      type: 'international',
      leadType: 'International Patient',
      name: cleanName,
      phone: cleanPhone,
      email: cleanEmail,
      country: cleanCountry,
      city: cleanCity,
      reason: `International Enquiry: ${cleanTreatment}`,
      preferredTime: `${cleanPreferredMethod}${cleanPreferredTime ? ' - ' + cleanPreferredTime : ''}`,
      message: summaryMsg,
      ip: remoteIp,
      whatsappStatus: 'pending'
    };

    saveBookingRecord(backupRecord);
    console.log(
      `[International Enquiry API] Saved ${finalRefId} from ${maskName(cleanName)} (${cleanCountry}, ${maskPhone(cleanPhone)})`
    );

    try {
      const waResult = await sendCallbackWhatsAppNotification(backupRecord);
      const status = waResult.success ? 'sent' : 'failed';
      updateNotificationStatus(finalRefId, status, waResult.results);
    } catch {
      updateNotificationStatus(finalRefId, 'failed', [{ error: 'Notification delivery failed' }]);
    }

    return res.status(200).json({
      success: true,
      referenceId: finalRefId,
      message:
        'Thank you. Your international patient enquiry has been received. Our clinic team will review your details and contact you via your preferred method.'
    });
  } catch (err) {
    console.error('[International Enquiry API Error]:', err?.message || err);
    return res.status(500).json({
      success: false,
      error: 'An internal error occurred while saving your enquiry. Please try again or contact us on WhatsApp.'
    });
  }
}
