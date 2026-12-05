/**
 * assets/js/international-patients.js
 * Isolated interactive logic for /international-patients:
 * - Browser time zone prefill
 * - Accessible FAQ accordion
 * - International Patient Enquiry Form validation, reCAPTCHA v3 execution,
 *   submission to /api/international-enquiry, and lead tracker lifecycle integration.
 */
(function () {
  'use strict';

  var pageInitTime = Date.now();

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m];
    });
  }

  function initFaqAccordion() {
    var list = document.getElementById('ip-faq-list');
    if (!list) return;

    list.addEventListener('click', function (e) {
      var btn = e.target.closest('.ip-faq-trigger');
      if (!btn) return;
      var item = btn.closest('.ip-faq-item');
      if (!item) return;

      var willOpen = !item.classList.contains('is-open');
      list.querySelectorAll('.ip-faq-item.is-open').forEach(function (openItem) {
        if (openItem !== item) {
          openItem.classList.remove('is-open');
          var t = openItem.querySelector('.ip-faq-trigger');
          if (t) t.setAttribute('aria-expanded', 'false');
        }
      });

      item.classList.toggle('is-open', willOpen);
      btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    });
  }

  function initTimezonePrefill() {
    var tzInput = document.getElementById('rc-intl-timezone');
    if (!tzInput || tzInput.value) return;
    try {
      var detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (detected) {
        tzInput.value = detected;
      }
    } catch (e) {}
  }

  function initCountryCodeSync() {
    var countryInput = document.getElementById('rc-intl-country');
    var codeSelect = document.getElementById('rc-intl-country-code');
    if (!countryInput || !codeSelect) return;

    var countryCodeMap = {
      'united states': '+1',
      'usa': '+1',
      'canada': '+1',
      'united kingdom': '+44',
      'uk': '+44',
      'united arab emirates': '+971',
      'uae': '+971',
      'saudi arabia': '+966',
      'qatar': '+974',
      'kuwait': '+965',
      'oman': '+968',
      'bahrain': '+973',
      'australia': '+61',
      'new zealand': '+64',
      'singapore': '+65',
      'malaysia': '+60',
      'germany': '+49',
      'france': '+33',
      'india': '+91',
      'kenya': '+254',
      'nigeria': '+234',
      'south africa': '+27'
    };

    countryInput.addEventListener('change', function () {
      var key = String(countryInput.value || '').trim().toLowerCase();
      if (countryCodeMap[key]) {
        codeSelect.value = countryCodeMap[key];
      }
    });
  }

  function getRecaptchaToken(action) {
    if (window.RecaptchaWidget && typeof window.RecaptchaWidget.execute === 'function') {
      return window.RecaptchaWidget.execute(action || 'international_enquiry');
    }
    return new Promise(function (resolve) {
      var settled = false;
      function done(val) {
        if (settled) return;
        settled = true;
        resolve(val);
      }
      var timer = setTimeout(function () {
        done('__timeout__');
      }, 2200);
      var siteKey = '6LdkaZQtAAAAAlkSLA78ABt5Xeo0EgbfLbeqHZWu';
      if (window.grecaptcha && typeof window.grecaptcha.execute === 'function') {
        try {
          window.grecaptcha.ready(function () {
            try {
              window.grecaptcha
                .execute(siteKey, { action: action || 'international_enquiry' })
                .then(function (tok) {
                  clearTimeout(timer);
                  done(tok || '__unavailable__');
                })
                .catch(function () {
                  clearTimeout(timer);
                  done('__error__');
                });
            } catch (innerErr) {
              clearTimeout(timer);
              done('__error__');
            }
          });
          return;
        } catch (e) {}
      }
      clearTimeout(timer);
      done('__unavailable__');
    });
  }

  function initInternationalForm() {
    var form = document.getElementById('rc-intl-enquiry-form');
    var formWrap = document.getElementById('rc-intl-form-wrap');
    var successView = document.getElementById('rc-intl-success-view');
    if (!form) return;

    var isSubmitting = false;

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (isSubmitting) return;

      var errEl = document.getElementById('rc-intl-error');
      if (errEl) {
        errEl.style.display = 'none';
        errEl.textContent = '';
      }

      var name = (document.getElementById('rc-intl-name').value || '').trim();
      var country = (document.getElementById('rc-intl-country').value || '').trim();
      var city = (document.getElementById('rc-intl-city').value || '').trim();
      var email = (document.getElementById('rc-intl-email').value || '').trim();
      var dialCode = (document.getElementById('rc-intl-country-code').value || '+1').trim();
      var rawPhone = (document.getElementById('rc-intl-phone').value || '').trim();
      var fullPhone = rawPhone.charAt(0) === '+' ? rawPhone : (dialCode + ' ' + rawPhone).trim();
      var methodEl = form.querySelector('input[name="preferredContactMethod"]:checked');
      var preferredContactMethod = methodEl ? methodEl.value : 'WhatsApp';
      var timezone = (document.getElementById('rc-intl-timezone').value || '').trim();
      var preferredContactTime = (document.getElementById('rc-intl-contact-time').value || '').trim();
      var treatmentInterest = (document.getElementById('rc-intl-treatment').value || '').trim();
      var visitPeriod = (document.getElementById('rc-intl-visit-period').value || '').trim();
      var message = (document.getElementById('rc-intl-message').value || '').trim();
      var hp = (document.getElementById('rc-intl-hp').value || '').trim();

      function showError(msg) {
        if (!errEl) return;
        errEl.textContent = msg;
        errEl.style.display = 'block';
        errEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }

      if (!name || name.length < 2) {
        showError('Please enter your full name.');
        return;
      }
      if (!country || country.length < 2) {
        showError('Please enter or select your country of residence.');
        return;
      }
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showError('Please enter a valid email address.');
        return;
      }
      var digitCount = fullPhone.replace(/\D/g, '').length;
      if (digitCount < 8 || digitCount > 15) {
        showError('Please enter a valid mobile number with country code (8 to 15 digits total).');
        return;
      }
      if (!treatmentInterest) {
        showError('Please select a treatment of interest.');
        return;
      }
      if (!visitPeriod) {
        showError('Please select your expected visit period.');
        return;
      }

      var submitBtn = document.getElementById('rc-intl-submit-btn');
      var origLabel = submitBtn ? submitBtn.textContent : 'Send International Enquiry';
      isSubmitting = true;
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Sending Enquiry...';
      }

      var meta = window.RedesignLeadTracker ? window.RedesignLeadTracker.getSubmissionMeta(form) : {};

      getRecaptchaToken('international_enquiry')
        .then(function (token) {
          return fetch('/api/international-enquiry', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({
              name: name,
              country: country,
              city: city,
              email: email,
              phone: fullPhone,
              preferredContactMethod: preferredContactMethod,
              timezone: timezone,
              preferredContactTime: preferredContactTime,
              treatmentInterest: treatmentInterest,
              visitPeriod: visitPeriod,
              message: message,
              token: token,
              clinic_hp: hp,
              _timer: pageInitTime,
              formSessionToken: meta.formSessionToken || '',
              consentGranted: Boolean(meta.consentGranted),
              consentTimestamp: meta.consentTimestamp || '',
              consentVersion: meta.consentVersion || '',
              originatingPage: '/international-patients',
              utm: meta.utm || {}
            })
          });
        })
        .then(function (r) {
          return r.json();
        })
        .then(function (data) {
          isSubmitting = false;
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = origLabel;
          }

          if (data && data.success) {
            if (window.RedesignLeadTracker) {
              window.RedesignLeadTracker.markSubmitted(form);
            }
            if (formWrap) formWrap.style.display = 'none';
            if (successView) {
              successView.style.display = 'block';
              var refBadge = document.getElementById('rc-intl-ref-badge');
              var successMsg = document.getElementById('rc-intl-success-text');
              if (refBadge) {
                refBadge.textContent = 'Reference ID: ' + (data.referenceId || 'Recorded');
              }
              if (successMsg) {
                successMsg.innerHTML =
                  'Thank you, <strong>' + escapeHtml(name) + '</strong>. Your international dental enquiry from <strong>' +
                  escapeHtml(country) + '</strong> has been received. Our clinic team will review your information and contact you via <strong>' +
                  escapeHtml(preferredContactMethod) + '</strong>.';
              }
              successView.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
          } else {
            showError((data && data.error) || 'Unable to submit your enquiry. Please try again.');
          }
        })
        .catch(function () {
          isSubmitting = false;
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = origLabel;
          }
          showError('Network error while sending your enquiry. Please try again or reach us via WhatsApp.');
        });
    });
  }

  function init() {
    initFaqAccordion();
    initTimezonePrefill();
    initCountryCodeSync();
    initInternationalForm();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
