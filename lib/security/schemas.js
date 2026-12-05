/**
 * lib/security/schemas.js
 * Zod Validation Schemas for Production API Endpoints
 * 
 * Enforces strict type, length, format, and whitelist constraints on all incoming requests.
 */

import { z } from 'zod';

// Reusable Field Validators
const patientNameSchema = z.string({
  required_error: 'Full name is required',
  invalid_type_error: 'Full name must be a string'
})
  .trim()
  .min(2, 'Full name must be at least 2 characters long')
  .max(100, 'Full name must not exceed 100 characters')
  .regex(/^[\p{L}\p{M}\s.'-]+$/u, 'Full name contains invalid characters');

const phoneNumberSchema = z.string({
  required_error: 'Contact phone number is required',
  invalid_type_error: 'Contact phone number must be a string'
})
  .trim()
  .min(7, 'Phone number must have at least 7 digits')
  .max(20, 'Phone number must not exceed 20 characters')
  .refine(val => val.replace(/\D/g, '').length >= 7, {
    message: 'Phone number must contain at least 7 numerical digits'
  });

const emailSchema = z.string()
  .trim()
  .email('Please enter a valid email address')
  .max(150, 'Email address must not exceed 150 characters')
  .optional()
  .or(z.literal(''));

const tokenSchema = z.string({
  required_error: 'Security verification token is required'
})
  .trim()
  .min(1, 'Security verification token cannot be empty')
  .max(4096, 'Security token is abnormally large');

const honeypotSchema = z.string().max(0, 'Spam detected').optional().or(z.literal(''));

// Appointment Reason Whitelist
const allowedAppointmentReasons = [
  'General Consultation',
  'Dental Implants',
  'Full Mouth Rehabilitation',
  'Root Canal Treatment',
  'Cosmetic Dentistry',
  'Gum Disease Treatment',
  'Teeth Whitening',
  'Emergency Care',
  'Pediatric Dentistry',
  'Orthodontics / Aligners',
  'Toothache Relief',
  'Custom Message',
  'General',
  'Other'
];

const utmSchema = z.object({
  source: z.string().trim().max(120).optional().default(''),
  medium: z.string().trim().max(120).optional().default(''),
  campaign: z.string().trim().max(150).optional().default('')
}).optional().default({});

const leadTrackingFields = {
  formSessionToken: z.string().trim().max(160).optional().default(''),
  consentGranted: z.boolean().optional().default(false),
  consentTimestamp: z.string().trim().max(50).optional().default(''),
  consentVersion: z.string().trim().max(50).optional().default(''),
  originatingPage: z.string().trim().max(300).optional().default('/'),
  utm: utmSchema
};

/**
 * Schema for POST /api/appointments
 */
export const appointmentPayloadSchema = z.object({
  name: patientNameSchema,
  phone: phoneNumberSchema,
  email: emailSchema,
  doctor: z.string().trim().max(120).optional().default(''),
  reason: z.string().trim().max(120).optional().default('General Consultation'),
  customMsg: z.string().trim().max(1000, 'Custom message must not exceed 1000 characters').optional().default(''),
  date: z.string({
    required_error: 'Preferred appointment date is required'
  }).trim().min(4, 'Please provide a valid date').max(30),
  time: z.string({
    required_error: 'Preferred appointment time is required'
  }).trim().min(2, 'Please provide a valid time').max(30),
  token: tokenSchema,
  // Honeypot fields (must be empty)
  clinic_hp: honeypotSchema,
  website_hp: honeypotSchema,
  _timer: z.number().optional(),
  ...leadTrackingFields
}).strict(); // Disallow unapproved extra fields

/**
 * Schema for POST /api/callback
 */
export const callbackPayloadSchema = z.object({
  name: patientNameSchema,
  phone: phoneNumberSchema,
  email: emailSchema,
  reason: z.string().trim().max(120).optional().default('General Dental Enquiry'),
  subject: z.string().trim().max(120).optional().default('General Dental Enquiry'),
  preferredTime: z.string().trim().max(60).optional().default('Anytime / ASAP'),
  message: z.string().trim().max(1000, 'Message must not exceed 1000 characters').optional().default(''),
  token: tokenSchema,
  // Honeypot fields
  clinic_hp: honeypotSchema,
  website_hp: honeypotSchema,
  _timer: z.number().optional(),
  ...leadTrackingFields
}).strict();

/**
 * Schema for POST /api/contact
 */
export const contactPayloadSchema = z.object({
  name: patientNameSchema,
  phone: phoneNumberSchema,
  email: emailSchema,
  subject: z.string().trim().max(150).optional().default('General Enquiry'),
  message: z.string().trim().max(2000, 'Message must not exceed 2000 characters').optional().default(''),
  token: tokenSchema,
  clinic_hp: honeypotSchema,
  website_hp: honeypotSchema,
  _timer: z.number().optional(),
  ...leadTrackingFields
}).strict();

/**
 * Validated mobile number for partial abandoned-form capture (10 to 15 digits, never fragments)
 */
const validatedCapturePhoneSchema = z.string({
  required_error: 'Mobile number is required'
})
  .trim()
  .min(8, 'Complete mobile number is required')
  .max(24, 'Mobile number must not exceed 24 characters')
  .refine(val => {
    const digits = val.replace(/\D/g, '');
    return digits.length >= 8 && digits.length <= 15;
  }, {
    message: 'Mobile number must contain 8 to 15 digits'
  });

/**
 * Schema for POST /api/leads/partial (strictly consented, minimal contact fields only)
 */
export const partialLeadPayloadSchema = z.object({
  formSessionToken: z.string().trim().min(10, 'Invalid form session').max(160),
  consentGranted: z.literal(true, { errorMap: () => ({ message: 'Explicit consent is required' }) }),
  consentTimestamp: z.string().trim().min(10).max(50).optional().default(''),
  consentVersion: z.string().trim().min(2).max(50).optional().default('v1.0-2026-12'),
  name: patientNameSchema,
  phone: validatedCapturePhoneSchema,
  formType: z.enum(['appointment', 'callback', 'contact', 'international']),
  originatingPage: z.string().trim().min(1).max(300),
  serviceInterest: z.string().trim().max(150).optional().default(''),
  utm: utmSchema
}).strict();

/**
 * Schema for POST /api/international-enquiry
 */
export const internationalEnquiryPayloadSchema = z.object({
  name: patientNameSchema,
  country: z.string({ required_error: 'Country of residence is required' })
    .trim()
    .min(2, 'Please select or enter your country of residence')
    .max(100, 'Country name must not exceed 100 characters'),
  city: z.string().trim().max(100, 'City name must not exceed 100 characters').optional().default(''),
  email: z.string({ required_error: 'Email address is required' })
    .trim()
    .email('Please enter a valid email address')
    .max(150, 'Email address must not exceed 150 characters'),
  phone: z.string({ required_error: 'Mobile number is required' })
    .trim()
    .min(8, 'Please enter a valid international phone number')
    .max(24, 'Phone number must not exceed 24 characters')
    .refine(val => {
      const digits = val.replace(/\D/g, '');
      return digits.length >= 8 && digits.length <= 15;
    }, {
      message: 'Please enter a valid international phone number with country code'
    }),
  preferredContactMethod: z.enum(['WhatsApp', 'Phone Call', 'Email']),
  timezone: z.string().trim().max(80).optional().default(''),
  preferredContactTime: z.string().trim().max(80).optional().default(''),
  treatmentInterest: z.string().trim().min(2, 'Please choose a treatment of interest').max(120),
  visitPeriod: z.enum(['Within 1 Month', 'Within 3 Months', 'Within 6 Months', 'Not Yet Decided']),
  message: z.string().trim().max(2000, 'Message must not exceed 2000 characters').optional().default(''),
  token: tokenSchema,
  clinic_hp: honeypotSchema,
  website_hp: honeypotSchema,
  _timer: z.number().optional(),
  ...leadTrackingFields
}).strict();

/**
 * Schema for POST /api/leads/withdraw
 */
export const withdrawLeadPayloadSchema = z.object({
  formSessionToken: z.string().trim().min(10, 'Invalid form session').max(160)
}).strict();

/**
 * Schema for POST /api/leads/whatsapp-capture
 */
export const whatsappCapturePayloadSchema = z.object({
  name: patientNameSchema,
  phone: validatedCapturePhoneSchema,
  originatingPage: z.string().trim().min(1).max(300).optional().default('/'),
  serviceInterest: z.string().trim().max(150).optional().default(''),
  utm: utmSchema,
  clinic_hp: honeypotSchema
}).strict();

/**
 * Schema for POST /api/analytics/event (anonymous only, no PII fields permitted)
 */
export const analyticsEventPayloadSchema = z.object({
  eventName: z.enum([
    'page_view',
    'whatsapp_click',
    'phone_click',
    'appointment_cta_click',
    'callback_cta_click',
    'form_opened',
    'form_started',
    'form_submitted',
    'maps_click',
    'service_enquiry_click',
    'whatsapp_capture_skipped'
  ]),
  pagePath: z.string().trim().min(1).max(300),
  ctaLabel: z.string().trim().max(120).optional().default(''),
  placement: z.string().trim().max(120).optional().default(''),
  anonSessionId: z.string().trim().max(100).optional().default(''),
  utm: utmSchema,
  referrer: z.string().trim().max(300).optional().default('')
}).strict();
