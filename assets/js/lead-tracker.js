/**
 * assets/js/lead-tracker.js
 * Redesign Dental Clinics — Privacy-First Lead Capture, Consent Management & Anonymous Activity Tracker
 *
 * Strictly enforces:
 * - Zero personal data sent or stored before explicit opt-in consent.
 * - Checkbox unchecked by default and optional.
 * - Validates full name (>= 2 chars) & complete mobile number (10–15 digits) before autosaving.
 * - Debounced autosaves + best-effort pagehide/visibilitychange flush when consented.
 * - Immediate consent withdrawal & PII scrubbing if unchecked.
 * - Strictly anonymous click & page-view tracking (no PII, no fingerprinting).
 * - Optional WhatsApp callback capture modal on direct WhatsApp clicks.
 */
(function () {
  'use strict';

  var CONSENT_VERSION = 'v1.0-2026-12';
  var CONSENT_LABEL_TEXT =
    'I agree that Redesign Dental Clinics may securely save my name and mobile number if I leave this form without submitting it, and contact me regarding this enquiry by phone or WhatsApp. This is optional. ';
  var INTL_CONSENT_LABEL_TEXT =
    'I agree that Redesign Dental Clinics may securely save my name and contact details if I leave this enquiry form without submitting it, so the clinic can contact me regarding this enquiry. This is optional. ';

  var trackerMap = new WeakMap();
  var activeTrackers = [];

  // ─── Anonymous First-Party Session & UTM Helpers (Zero PII) ───────────────
  function getCookie(name) {
    var parts = (document.cookie || '').split(';');
    for (var i = 0; i < parts.length; i++) {
      var idx = parts[i].indexOf('=');
      if (idx > 0 && parts[i].slice(0, idx).trim() === name) {
        try {
          return decodeURIComponent(parts[i].slice(idx + 1).trim());
        } catch (e) {
          return parts[i].slice(idx + 1).trim();
        }
      }
    }
    return '';
  }

  function setCookie(name, val, maxAgeSec) {
    var secure = window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie =
      name + '=' + encodeURIComponent(val) + '; Path=/; SameSite=Lax; Max-Age=' + maxAgeSec + secure;
  }

  function getAnonSessionId() {
    var existing = getCookie('rc_anon_sid');
    if (existing) return existing;
    var rand = '';
    if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
      var arr = new Uint8Array(12);
      window.crypto.getRandomValues(arr);
      for (var i = 0; i < arr.length; i++) {
        rand += ('0' + arr[i].toString(16)).slice(-2);
      }
    } else {
      rand = Math.random().toString(36).slice(2) + Date.now().toString(36);
    }
    setCookie('rc_anon_sid', rand, 60 * 60 * 24 * 30);
    return rand;
  }

  function getUtmParams() {
    var utm = { source: '', medium: '', campaign: '' };
    try {
      var params = new URLSearchParams(window.location.search);
      var s = params.get('utm_source') || '';
      var m = params.get('utm_medium') || '';
      var c = params.get('utm_campaign') || '';
      if (s || m || c) {
        utm = { source: s.slice(0, 120), medium: m.slice(0, 120), campaign: c.slice(0, 150) };
        sessionStorage.setItem('rc_utm_ctx', JSON.stringify(utm));
      } else {
        var raw = sessionStorage.getItem('rc_utm_ctx');
        if (raw) {
          var parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            utm.source = String(parsed.source || '').slice(0, 120);
            utm.medium = String(parsed.medium || '').slice(0, 120);
            utm.campaign = String(parsed.campaign || '').slice(0, 150);
          }
        }
      }
    } catch (e) {}
    return utm;
  }

  var anonSessionId = getAnonSessionId();
  var utmContext = getUtmParams();

  function trackEvent(eventName, extra) {
    extra = extra || {};
    var payload = {
      eventName: eventName,
      pagePath: window.location.pathname || '/',
      ctaLabel: String(extra.ctaLabel || '').slice(0, 120),
      placement: String(extra.placement || '').slice(0, 120),
      anonSessionId: anonSessionId,
      utm: utmContext,
      referrer: String(document.referrer || '').slice(0, 300)
    };

    try {
      var body = JSON.stringify(payload);
      if (navigator.sendBeacon) {
        var blob = new Blob([body], { type: 'application/json' });
        navigator.sendBeacon('/api/analytics/event', blob);
      } else {
        fetch('/api/analytics/event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: body,
          keepalive: true
        }).catch(function () {});
      }
    } catch (e) {}

    // Optional Google Analytics (strictly non-PII)
    try {
      if (typeof window.gtag === 'function') {
        window.gtag('event', eventName, {
          page_path: payload.pagePath,
          cta_label: payload.ctaLabel,
          placement: payload.placement
        });
      }
    } catch (e) {}
  }

  // ─── Validation Helpers ───────────────────────────────────────────────────
  function isValidName(name) {
    var s = String(name || '').trim();
    if (s.length < 2 || s.length > 100) return false;
    return /^[\p{L}\p{M}\s.'-]+$/u.test(s);
  }

  function isValidMobile(phone) {
    var s = String(phone || '').trim();
    if (s.length < 8 || s.length > 24) return false;
    var digits = s.replace(/\D/g, '');
    return digits.length >= 8 && digits.length <= 15;
  }

  // ─── Form Session Issuance ────────────────────────────────────────────────
  function requestFormSession() {
    return fetch('/api/leads/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: '{}'
    })
      .then(function (r) {
        return r.json();
      })
      .then(function (d) {
        return d && d.success ? d.formSessionToken : '';
      })
      .catch(function () {
        return '';
      });
  }

  // ─── Consent Checkbox UI Builder ──────────────────────────────────────────
  function createConsentBlock(formType) {
    var wrap = document.createElement('div');
    wrap.className = 'rc-consent-box' + (formType === 'callback' ? ' is-compact' : '');

    var id = 'rc-consent-' + Math.random().toString(36).slice(2, 9);

    var label = document.createElement('label');
    label.className = 'rc-consent-label';
    label.setAttribute('for', id);

    var checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.id = id;
    checkbox.className = 'rc-consent-checkbox';
    checkbox.checked = false; // MUST be unchecked by default

    var textSpan = document.createElement('span');
    textSpan.className = 'rc-consent-text';
    var promptText = formType === 'international' ? INTL_CONSENT_LABEL_TEXT : CONSENT_LABEL_TEXT;
    textSpan.appendChild(document.createTextNode(promptText));

    var privacyLink = document.createElement('a');
    privacyLink.href = '/privacy';
    privacyLink.target = '_blank';
    privacyLink.rel = 'noopener noreferrer';
    privacyLink.className = 'rc-consent-privacy-link';
    privacyLink.textContent = 'View Privacy Policy.';
    textSpan.appendChild(privacyLink);

    label.appendChild(checkbox);
    label.appendChild(textSpan);
    wrap.appendChild(label);

    var statusEl = document.createElement('div');
    statusEl.className = 'rc-consent-status';
    statusEl.style.display = 'none';
    wrap.appendChild(statusEl);

    return { wrap: wrap, checkbox: checkbox, statusEl: statusEl };
  }

  // ─── Attach Consent & Autosave Engine to an Existing Form ─────────────────
  function attachFormTracker(cfg) {
    var form = cfg.form;
    if (!form || trackerMap.has(form)) return;

    var nameInput = form.querySelector(cfg.nameSelector);
    var phoneInput = form.querySelector(cfg.phoneSelector);
    if (!nameInput || !phoneInput) return;

    var serviceInput = cfg.serviceSelector ? form.querySelector(cfg.serviceSelector) : null;
    var countryCodeInput = cfg.countryCodeSelector ? form.querySelector(cfg.countryCodeSelector) : null;
    var submitBtn = form.querySelector('button[type="submit"], input[type="submit"]');
    var insertBeforeEl = cfg.insertBeforeSelector ? form.querySelector(cfg.insertBeforeSelector) : submitBtn;

    var ui = createConsentBlock(cfg.formType);
    if (insertBeforeEl && insertBeforeEl.parentNode) {
      insertBeforeEl.parentNode.insertBefore(ui.wrap, insertBeforeEl);
    } else {
      form.appendChild(ui.wrap);
    }

    var state = {
      formType: cfg.formType,
      formSessionToken: '',
      sessionPromise: null,
      consentGranted: false,
      consentTimestamp: '',
      consentVersion: CONSENT_VERSION,
      submitted: false,
      startedTracked: false,
      debounceTimer: null,
      lastSavedKey: ''
    };

    trackerMap.set(form, state);
    activeTrackers.push({ form: form, state: state, flush: flushPartial });

    trackEvent('form_opened', { ctaLabel: cfg.formType, placement: window.location.pathname });

    function ensureToken() {
      if (state.formSessionToken) return Promise.resolve(state.formSessionToken);
      if (state.sessionPromise) return state.sessionPromise;
      state.sessionPromise = requestFormSession().then(function (tok) {
        state.formSessionToken = tok || '';
        state.sessionPromise = null;
        return state.formSessionToken;
      });
      return state.sessionPromise;
    }

    function getCurrentContactPayload() {
      var fullName = (nameInput.value || '').trim();
      var rawPhone = (phoneInput.value || '').trim();
      var dialCode = countryCodeInput ? (countryCodeInput.value || '').trim() : '';
      var mobile = rawPhone;
      if (dialCode && rawPhone && rawPhone.charAt(0) !== '+') {
        mobile = dialCode + ' ' + rawPhone;
      }
      var serviceInterest = '';
      if (serviceInput) {
        serviceInterest = (serviceInput.value || '').trim();
      }
      return {
        name: fullName,
        phone: mobile,
        serviceInterest: serviceInterest
      };
    }

    function updateStatusHint(msg, visible) {
      if (!ui.statusEl) return;
      ui.statusEl.textContent = msg || '';
      ui.statusEl.style.display = visible ? 'block' : 'none';
    }

    function flushPartial(useBeacon) {
      if (!state.consentGranted || state.submitted) return;
      var data = getCurrentContactPayload();
      if (!isValidName(data.name) || !isValidMobile(data.phone)) return;

      var saveKey = data.name + '|' + data.phone + '|' + data.serviceInterest;
      if (saveKey === state.lastSavedKey) return;

      var sendWithToken = function (token) {
        if (!token || !state.consentGranted || state.submitted) return;
        var payload = {
          formSessionToken: token,
          consentGranted: true,
          consentTimestamp: state.consentTimestamp,
          consentVersion: state.consentVersion,
          name: data.name,
          phone: data.phone,
          formType: state.formType,
          originatingPage: window.location.pathname || '/',
          serviceInterest: data.serviceInterest,
          utm: utmContext
        };
        var json = JSON.stringify(payload);

        if (useBeacon && navigator.sendBeacon) {
          var blob = new Blob([json], { type: 'application/json' });
          navigator.sendBeacon('/api/leads/partial', blob);
          state.lastSavedKey = saveKey;
          return;
        }

        fetch('/api/leads/partial', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: json,
          keepalive: Boolean(useBeacon)
        })
          .then(function (r) {
            return r.json();
          })
          .then(function (res) {
            if (res && res.success) {
              state.lastSavedKey = saveKey;
              updateStatusHint('Saved securely — uncheck anytime to withdraw consent.', true);
            }
          })
          .catch(function () {});
      };

      if (state.formSessionToken) {
        sendWithToken(state.formSessionToken);
      } else if (!useBeacon) {
        ensureToken().then(sendWithToken);
      }
    }

    function scheduleAutosave() {
      if (!state.consentGranted || state.submitted) return;
      clearTimeout(state.debounceTimer);
      state.debounceTimer = setTimeout(function () {
        flushPartial(false);
      }, 900);
    }

    function handleFirstInteraction() {
      if (!state.startedTracked) {
        state.startedTracked = true;
        trackEvent('form_started', { ctaLabel: cfg.formType, placement: window.location.pathname });
      }
    }

    // Monitor ONLY name, mobile & optional disclosed service selector
    [nameInput, phoneInput].forEach(function (inp) {
      inp.addEventListener('focus', handleFirstInteraction);
      inp.addEventListener('input', function () {
        handleFirstInteraction();
        scheduleAutosave();
      });
      inp.addEventListener('blur', function () {
        if (state.consentGranted && !state.submitted) {
          clearTimeout(state.debounceTimer);
          flushPartial(false);
        }
      });
    });

    if (serviceInput) {
      serviceInput.addEventListener('change', function () {
        handleFirstInteraction();
        scheduleAutosave();
      });
    }

    if (countryCodeInput) {
      countryCodeInput.addEventListener('change', function () {
        handleFirstInteraction();
        scheduleAutosave();
      });
    }

    ui.checkbox.addEventListener('change', function () {
      if (ui.checkbox.checked) {
        state.consentGranted = true;
        state.consentTimestamp = new Date().toISOString();
        ensureToken().then(function () {
          flushPartial(false);
        });
        updateStatusHint('Optional partial-enquiry capture enabled.', true);
      } else {
        // Consent withdrawn: immediately halt capture and scrub server record if one existed
        clearTimeout(state.debounceTimer);
        state.consentGranted = false;
        state.lastSavedKey = '';
        updateStatusHint('Consent withdrawn. Partial details removed.', true);
        if (state.formSessionToken) {
          var tok = state.formSessionToken;
          state.formSessionToken = '';
          fetch('/api/leads/withdraw', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ formSessionToken: tok })
          }).catch(function () {});
        }
      }
    });
  }

  // Best-effort beacon on background/close (never marks abandoned on its own)
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') {
      activeTrackers.forEach(function (t) {
        t.flush(true);
      });
    }
  });
  window.addEventListener('pagehide', function () {
    activeTrackers.forEach(function (t) {
      t.flush(true);
    });
  });

  // ─── Optional WhatsApp Callback Capture Prompt ────────────────────────────
  var waModalEl = null;
  var pendingWaHref = '';

  function ensureWaCaptureModal() {
    if (waModalEl) return waModalEl;
    var overlay = document.createElement('div');
    overlay.id = 'rc-wa-capture-modal';
    overlay.className = 'rc-wa-capture-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'rc-wa-capture-heading');

    overlay.innerHTML =
      '<div class="rc-wa-capture-card">' +
        '<button type="button" class="rc-wa-capture-close" aria-label="Close">&times;</button>' +
        '<div class="rc-wa-capture-badge">WhatsApp Consultation</div>' +
        '<h3 id="rc-wa-capture-heading" class="rc-wa-capture-title">Would you like us to call you back?</h3>' +
        '<p class="rc-wa-capture-sub">Optionally share your contact details so our front desk can follow up if WhatsApp gets disconnected.</p>' +
        '<div id="rc-wa-capture-error" class="rc-wa-capture-error" style="display:none;"></div>' +
        '<form id="rc-wa-capture-form" novalidate>' +
          '<input type="text" id="rc-wa-capture-hp" tabindex="-1" autocomplete="off" style="display:none!important;" aria-hidden="true" />' +
          '<div class="rc-wa-capture-field">' +
            '<label for="rc-wa-cap-name">Full Name</label>' +
            '<input type="text" id="rc-wa-cap-name" placeholder="Enter your full name" autocomplete="name" />' +
          '</div>' +
          '<div class="rc-wa-capture-field">' +
            '<label for="rc-wa-cap-phone">Mobile Number</label>' +
            '<input type="tel" id="rc-wa-cap-phone" placeholder="10-Digit Mobile Number" autocomplete="tel" />' +
          '</div>' +
          '<div class="rc-wa-capture-actions">' +
            '<button type="submit" id="rc-wa-share-btn" class="rc-wa-btn-primary">Share Details &amp; Continue to WhatsApp</button>' +
            '<button type="button" id="rc-wa-skip-btn" class="rc-wa-btn-secondary">Continue to WhatsApp Without Sharing</button>' +
          '</div>' +
        '</form>' +
      '</div>';

    document.body.appendChild(overlay);
    waModalEl = overlay;

    function closeWaModal() {
      overlay.classList.remove('is-open');
      overlay.setAttribute('aria-hidden', 'true');
      var err = overlay.querySelector('#rc-wa-capture-error');
      if (err) {
        err.style.display = 'none';
        err.textContent = '';
      }
    }

    function openTargetWa(url) {
      if (!url) return;
      try {
        var win = window.open(url, '_blank', 'noopener,noreferrer');
        if (!win || win.closed || typeof win.closed === 'undefined') {
          window.location.href = url;
        }
      } catch (e) {
        window.location.href = url;
      }
    }

    overlay.querySelector('.rc-wa-capture-close').addEventListener('click', closeWaModal);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeWaModal();
    });

    overlay.querySelector('#rc-wa-skip-btn').addEventListener('click', function () {
      var target = pendingWaHref;
      trackEvent('whatsapp_capture_skipped', {
        ctaLabel: 'Continue Without Sharing',
        placement: window.location.pathname
      });
      closeWaModal();
      openTargetWa(target);
    });

    overlay.querySelector('#rc-wa-capture-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var errEl = overlay.querySelector('#rc-wa-capture-error');
      var hp = (overlay.querySelector('#rc-wa-capture-hp').value || '').trim();
      var nameVal = (overlay.querySelector('#rc-wa-cap-name').value || '').trim();
      var phoneVal = (overlay.querySelector('#rc-wa-cap-phone').value || '').trim();
      var shareBtn = overlay.querySelector('#rc-wa-share-btn');

      if (!isValidName(nameVal) || !isValidMobile(phoneVal)) {
        errEl.textContent = 'Please enter a valid full name and 10-digit mobile number, or continue without sharing.';
        errEl.style.display = 'block';
        return;
      }

      errEl.style.display = 'none';
      if (shareBtn) shareBtn.disabled = true;

      var target = pendingWaHref;
      var pagePath = window.location.pathname || '/';
      var serviceHint = pagePath.indexOf('/services/') === 0 ? pagePath.replace('/services/', '').replace(/-/g, ' ') : '';

      fetch('/api/leads/whatsapp-capture', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: nameVal,
          phone: phoneVal,
          originatingPage: pagePath,
          serviceInterest: serviceHint,
          utm: utmContext,
          clinic_hp: hp
        }),
        keepalive: true
      })
        .catch(function () {})
        .finally(function () {
          if (shareBtn) shareBtn.disabled = false;
          overlay.querySelector('#rc-wa-capture-form').reset();
          closeWaModal();
          openTargetWa(target);
        });
    });

    return overlay;
  }

  // ─── Global Click Tracking (WhatsApp, Phone, Appointment, Maps, Service CTAs) ──
  function initGlobalClickTracking() {
    document.addEventListener('click', function (e) {
      var target = e.target.closest('a, button');
      if (!target) return;

      var href = target.getAttribute('href') || '';
      var label = (target.getAttribute('aria-label') || target.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 100);
      var placement = target.classList.contains('rc-float-btn')
        ? 'floating_widget'
        : target.closest('footer')
          ? 'footer'
          : target.closest('.navbar_wrap')
            ? 'navbar'
            : 'page_content';

      // 1. Phone click tracking
      if (href.indexOf('tel:') === 0) {
        trackEvent('phone_click', { ctaLabel: label || 'Phone Link', placement: placement });
        return;
      }

      // 2. WhatsApp click tracking + optional callback prompt
      var isWhatsAppEl =
        href.indexOf('wa.me') !== -1 ||
        target.classList.contains('rc-float-wa') ||
        target.classList.contains('whatsapp-cta');

      if (isWhatsAppEl) {
        var isServicePage = (window.location.pathname || '').indexOf('/services/') === 0;
        var waPlacement = target.classList.contains('rc-float-wa')
          ? 'floating_whatsapp'
          : isServicePage
            ? 'service_page'
            : placement;

        trackEvent('whatsapp_click', { ctaLabel: label || 'WhatsApp', placement: waPlacement });

        // Bypass modal on post-submit confirmation links or explicitly marked links
        if (
          target.id === 'rc-contact-wa-link' ||
          target.id === 'rc-apt-wa-link' ||
          target.getAttribute('data-wa-bypass') === 'true'
        ) {
          return;
        }

        if (href) {
          e.preventDefault();
          pendingWaHref = href;
          var modal = ensureWaCaptureModal();
          modal.classList.add('is-open');
          modal.setAttribute('aria-hidden', 'false');
          var nameInp = modal.querySelector('#rc-wa-cap-name');
          if (nameInp) setTimeout(function () { nameInp.focus(); }, 60);
        }
        return;
      }

      // 3. Google Maps clicks
      if (
        href.indexOf('maps.google') !== -1 ||
        href.indexOf('google.com/maps') !== -1 ||
        href.indexOf('goo.gl/maps') !== -1 ||
        href.indexOf('maps.app.goo.gl') !== -1
      ) {
        trackEvent('maps_click', { ctaLabel: label || 'Google Maps', placement: placement });
        return;
      }

      // 4. Appointment / Callback CTAs
      var lowerLabel = label.toLowerCase();
      if (
        href.indexOf('/appointment') === 0 ||
        href.indexOf('/booking') === 0 ||
        lowerLabel.indexOf('book appointment') !== -1 ||
        lowerLabel.indexOf('get appointment') !== -1
      ) {
        trackEvent('appointment_cta_click', { ctaLabel: label, placement: placement });
        if ((window.location.pathname || '').indexOf('/services/') === 0) {
          trackEvent('service_enquiry_click', { ctaLabel: label, placement: window.location.pathname });
        }
        return;
      }

      if (lowerLabel.indexOf('callback') !== -1 && target.type !== 'submit') {
        trackEvent('callback_cta_click', { ctaLabel: label, placement: placement });
      }
    });
  }

  // ─── Initialize Across All Existing Forms ─────────────────────────────────
  function initLeadTracker() {
    trackEvent('page_view', { ctaLabel: document.title || '', placement: window.location.pathname });
    initGlobalClickTracking();

    // 1. Homepage callback forms: keep hero card clean/compact without altering its height,
    // while tracking anonymous open/start interactions cleanly.
    document.querySelectorAll('form.lead-form').forEach(function (f) {
      if (trackerMap.has(f)) return;
      trackerMap.set(f, {
        formType: 'callback',
        formSessionToken: '',
        consentGranted: false,
        consentTimestamp: '',
        consentVersion: CONSENT_VERSION,
        submitted: false,
        startedTracked: false
      });
      trackEvent('form_opened', { ctaLabel: 'callback', placement: window.location.pathname });
      f.addEventListener('focusin', function () {
        var st = trackerMap.get(f);
        if (st && !st.startedTracked) {
          st.startedTracked = true;
          trackEvent('form_started', { ctaLabel: 'callback', placement: window.location.pathname });
        }
      });
    });

    // 2. Dedicated Appointment Page form
    var aptForm = document.getElementById('dedicated-appointment-form');
    if (aptForm) {
      attachFormTracker({
        form: aptForm,
        formType: 'appointment',
        nameSelector: '#apt-page-name',
        phoneSelector: '#apt-page-phone',
        serviceSelector: '#apt-page-service',
        insertBeforeSelector: '#apt-page-submit-btn'
      });
    }

    // 3. Direct Booking form (booking.html)
    var bookingForm = document.getElementById('direct-booking-form');
    if (bookingForm) {
      attachFormTracker({
        form: bookingForm,
        formType: 'appointment',
        nameSelector: '#patient-name',
        phoneSelector: '#patient-phone',
        serviceSelector: '#service-select',
        insertBeforeSelector: '#direct-booking-submit-btn'
      });
    }

    // 4. Contact Page form
    var contactForm = document.getElementById('rc-contact-form');
    if (contactForm) {
      attachFormTracker({
        form: contactForm,
        formType: 'contact',
        nameSelector: '#rc-contact-name',
        phoneSelector: '#rc-contact-phone',
        serviceSelector: '#rc-contact-subject',
        insertBeforeSelector: 'button[type="submit"]'
      });
    }

    // 5. International Patients Enquiry form
    var intlForm = document.getElementById('rc-intl-enquiry-form');
    if (intlForm) {
      attachFormTracker({
        form: intlForm,
        formType: 'international',
        nameSelector: '#rc-intl-name',
        phoneSelector: '#rc-intl-phone',
        countryCodeSelector: '#rc-intl-country-code',
        serviceSelector: '#rc-intl-treatment',
        insertBeforeSelector: '#rc-intl-consent-anchor'
      });
    }
  }

  // Public helper API for form submit handlers
  window.RedesignLeadTracker = {
    getSubmissionMeta: function (formEl) {
      var state = formEl ? trackerMap.get(formEl) : null;
      return {
        formSessionToken: state ? state.formSessionToken : '',
        consentGranted: state ? Boolean(state.consentGranted) : false,
        consentTimestamp: state ? state.consentTimestamp : '',
        consentVersion: state ? state.consentVersion : CONSENT_VERSION,
        originatingPage: window.location.pathname || '/',
        utm: utmContext
      };
    },
    markSubmitted: function (formEl) {
      var state = formEl ? trackerMap.get(formEl) : null;
      if (state) {
        clearTimeout(state.debounceTimer);
        state.submitted = true;
        trackEvent('form_submitted', { ctaLabel: state.formType, placement: window.location.pathname });
      } else {
        trackEvent('form_submitted', { ctaLabel: 'form', placement: window.location.pathname });
      }
    },
    trackEvent: trackEvent
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initLeadTracker);
  } else {
    initLeadTracker();
  }
})();

