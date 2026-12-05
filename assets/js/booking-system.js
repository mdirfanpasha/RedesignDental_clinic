/**
 * assets/js/booking-system.js
 * Universal Redirection, Booking Navigation Handler, reCAPTCHA Helper,
 * Contact Form Handler, Floating Actions & Lead Tracker Loader
 */
(function () {
  'use strict';

  var _pageInitTime = Date.now();

  // Global RedesignBooking API for modal/page transitions across the site
  window.RedesignBooking = {
    openAppointmentModal: function (serviceReason) {
      if (serviceReason) {
        window.location.href = '/appointment?service=' + encodeURIComponent(serviceReason);
      } else {
        window.location.href = '/appointment';
      }
    },
    openCallbackModal: function () {
      window.location.href = '/appointment';
    }
  };

  // ─── Google reCAPTCHA v3 Helper ──────────────────────────────────────────
  var RecaptchaWidget = (function () {
    var isScriptLoading = false;
    var loadCallbacks = [];

    function getSiteKey() {
      return window.NEXT_PUBLIC_RECAPTCHA_SITE_KEY || '6LdkaZQtAAAAAlkSLA78ABt5Xeo0EgbfLbeqHZWu';
    }

    function loadRecaptchaScript(callback) {
      var siteKey = getSiteKey();
      if (window.grecaptcha && typeof window.grecaptcha.execute === 'function') {
        if (callback) callback();
        return;
      }

      if (callback) loadCallbacks.push(callback);
      if (isScriptLoading) return;

      var existingScript = document.querySelector('script[src*="recaptcha/api.js"]');
      if (!existingScript) {
        isScriptLoading = true;
        var script = document.createElement('script');
        script.src = 'https://www.google.com/recaptcha/api.js?render=' + encodeURIComponent(siteKey);
        script.async = true;
        script.defer = true;
        script.onload = function () {
          isScriptLoading = false;
          if (window.grecaptcha && window.grecaptcha.ready) {
            window.grecaptcha.ready(function () {
              while (loadCallbacks.length > 0) {
                var cb = loadCallbacks.shift();
                try { cb(); } catch (e) { }
              }
            });
          }
        };
        script.onerror = function () {
          isScriptLoading = false;
          while (loadCallbacks.length > 0) {
            var cb = loadCallbacks.shift();
            try { cb(); } catch (e) { }
          }
        };
        document.head.appendChild(script);
      } else {
        var tries = 0;
        var poll = setInterval(function () {
          tries++;
          if (window.grecaptcha && typeof window.grecaptcha.execute === 'function') {
            clearInterval(poll);
            while (loadCallbacks.length > 0) {
              var cb = loadCallbacks.shift();
              try { cb(); } catch (e) { }
            }
          } else if (tries > 25) {
            clearInterval(poll);
            while (loadCallbacks.length > 0) {
              var cb2 = loadCallbacks.shift();
              try { cb2(); } catch (e) { }
            }
          }
        }, 120);
      }
    }

    return {
      render: function (containerId) {
        var el = document.getElementById(containerId);
        if (!el || el.dataset.rendered === '1') return;
        el.dataset.rendered = '1';
        el.innerHTML =
          '<div class="rc-v3-badge-container">' +
          '<div class="rc-v3-badge-icon" aria-hidden="true">' +
          '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0d9488" stroke-width="2.2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>' +
          '</div>' +
          '<div class="rc-v3-badge-text">' +
          '<span class="rc-v3-badge-title">Protected by Google reCAPTCHA</span>' +
          '<span class="rc-v3-badge-sub">Automated spam &amp; abuse protection active</span>' +
          '</div>' +
          '</div>';
      },
      execute: function (action) {
        return new Promise(function (resolve) {
          var timer = setTimeout(function () {
            resolve('__timeout__');
          }, 3500);

          loadRecaptchaScript(function () {
            if (!window.grecaptcha || typeof window.grecaptcha.execute !== 'function') {
              clearTimeout(timer);
              resolve('__unavailable__');
              return;
            }
            try {
              window.grecaptcha.ready(function () {
                try {
                  window.grecaptcha
                    .execute(getSiteKey(), { action: action || 'submit' })
                    .then(function (token) {
                      clearTimeout(timer);
                      resolve(token || '__unavailable__');
                    })
                    .catch(function () {
                      clearTimeout(timer);
                      resolve('__error__');
                    });
                } catch (innerErr) {
                  clearTimeout(timer);
                  resolve('__error__');
                }
              });
            } catch (e) {
              clearTimeout(timer);
              resolve('__error__');
            }
          });
        });
      }
    };
  })();

  window.RecaptchaWidget = RecaptchaWidget;

  // Intercept legacy or hash-based booking clicks and route to /appointment
  function handleBookingLinkClick(e) {
    var link = e.target.closest('a, button');
    if (!link) return;

    var href = link.getAttribute('href');

    if (href === '#book' || href === '/contact#book' || href === '#appointment' || href === '/booking' || (href && href.startsWith('/booking'))) {
      e.preventDefault();
      var targetUrl = '/appointment';
      if (href.includes('?')) {
        targetUrl += '?' + href.split('?')[1];
      }
      window.location.href = targetUrl;
      return;
    }

    if (href) {
      var text = (link.textContent || '').trim().toLowerCase();
      var aria = (link.getAttribute('aria-label') || '').toLowerCase();
      var isBookText = text.includes('get appointment') || text.includes('book appointment') || text.includes('book consultation') ||
        text.includes('book online') || aria.includes('get appointment') || aria.includes('book appointment') || aria.includes('book consultation');
      if (isBookText && (href === '/contact' || href.startsWith('/contact#') || href === '#' || href === '/booking' || href.startsWith('/booking?'))) {
        e.preventDefault();
        var nextUrl = '/appointment';
        if (href.includes('?')) {
          nextUrl += '?' + href.split('?')[1];
        }
        window.location.href = nextUrl;
        return;
      }
    }
  }

  document.addEventListener('click', handleBookingLinkClick, true);

  function loadLeadTrackerScript() {
    if (window.RedesignLeadTracker || document.getElementById('rc-lead-tracker-script') || document.querySelector('script[src*="lead-tracker.js"]')) {
      return;
    }
    var script = document.createElement('script');
    script.id = 'rc-lead-tracker-script';
    script.src = '/assets/js/lead-tracker.js?v=20261205intl2';
    script.defer = true;
    document.body.appendChild(script);
  }

  function ensureChatbotStylesheet() {
    if (document.querySelector('link[href*="dr-suhail-chatbot"]')) return;
    var link = document.createElement('link');
    link.id = 'rc-suhail-chatbot-css';
    link.rel = 'stylesheet';
    link.type = 'text/css';
    link.href = '/assets/css/dr-suhail-chatbot.min.css';
    document.head.appendChild(link);
  }

  function loadChatbotScript(onReady) {
    ensureChatbotStylesheet();

    if (window.DrSuhailChatbot) {
      if (typeof onReady === 'function') onReady();
      return;
    }

    var existingScript = document.getElementById('rc-suhail-chatbot-script') ||
      document.querySelector('script[src*="dr-suhail-chatbot"]');
    if (existingScript) {
      if (typeof onReady === 'function') {
        existingScript.addEventListener('load', onReady, { once: true });
      }
      return;
    }

    var script = document.createElement('script');
    script.id = 'rc-suhail-chatbot-script';
    script.src = '/assets/js/dr-suhail-chatbot.js';
    script.defer = true;
    if (typeof onReady === 'function') {
      script.addEventListener('load', onReady, { once: true });
    }
    document.body.appendChild(script);
  }

  function getWhatsAppUrl() {
    var waNumber = (window.whatsappConfig && window.whatsappConfig.clinicNumber)
      ? String(window.whatsappConfig.clinicNumber).replace(/\D/g, '')
      : '918179738737';
    return 'https://wa.me/' + waNumber + '?text=Hi%20Redesign%20Dental%20Clinics%2C%20I%20would%20like%20to%20book%20an%20appointment';
  }

  function initFloatingActionButtons() {
    loadLeadTrackerScript();

    if (document.getElementById('rc-floating-actions-root')) return;
    loadChatbotScript();

    var container = document.createElement('div');
    container.id = 'rc-floating-actions-root';
    container.className = 'rc-floating-actions';
    container.innerHTML =
      '<button type="button" class="rc-float-btn rc-float-doc" id="rc-float-doctor-btn" aria-label="Ask Dr. Suhail\'s Assistant">' +
      '<span class="rc-float-doc-label sh-doc-tooltip">Need help? Ask Dr. Suhail</span>' +
      '<div class="rc-float-doc-wrap">' +
      '<img src="/assets/img/dr-suhail-floating-icon.webp" onerror="if(!this.dataset.fb){this.dataset.fb=1;this.src=\'/assets/img/dr-suhail-floating-icon.png\';}else{this.onerror=null;this.src=\'/assets/img/suhail_icon-removebg-preview.png\';}" alt="Dr. Suhail\'s Virtual Assistant" class="rc-float-doc-img" width="112" height="112" decoding="async" />' +
      '</div>' +
      '</button>' +
      '<a href="' + getWhatsAppUrl() + '" target="_blank" rel="noopener noreferrer" class="rc-float-btn rc-float-wa" aria-label="Chat on WhatsApp">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.572-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/></svg>' +
      '<span>WhatsApp Us</span>' +
      '</a>' +
      '<a href="https://www.instagram.com/redesign.dental.clinics/" target="_blank" rel="noopener noreferrer" class="rc-float-btn rc-float-ig" aria-label="Follow on Instagram">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/></svg>' +
      '<span>Instagram</span>' +
      '</a>';

    document.body.appendChild(container);

    var docBtn = container.querySelector('#rc-float-doctor-btn');
    if (docBtn) {
      docBtn.addEventListener('click', function (e) {
        e.preventDefault();
        if (window.DrSuhailChatbot) {
          window.DrSuhailChatbot.toggle(docBtn);
        } else {
          loadChatbotScript(function () {
            if (window.DrSuhailChatbot) {
              window.DrSuhailChatbot.open(docBtn);
            }
          });
        }
      });
    }

    if (window.i18n && typeof window.i18n.translateDOM === 'function') {
      window.i18n.translateDOM(container);
    }
  }

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m];
    });
  }

  function initContactForm() {
    var formView = document.getElementById('rc-contact-form-view');
    var form = document.getElementById('rc-contact-form');
    if (!form || form.dataset.rcContactInit === '1') return;
    form.dataset.rcContactInit = '1';

    RecaptchaWidget.render('rc-contact-recaptcha');

    form.addEventListener('submit', function (e) {
      e.preventDefault();

      var errBox = document.getElementById('rc-contact-error');
      var capErr = document.getElementById('rc-contact-captcha-error');
      if (errBox) errBox.style.display = 'none';
      if (capErr) capErr.style.display = 'none';

      var name = (document.getElementById('rc-contact-name')?.value || '').trim();
      var phone = (document.getElementById('rc-contact-phone')?.value || '').trim();
      var email = (document.getElementById('rc-contact-email')?.value || '').trim();
      var subject = (document.getElementById('rc-contact-subject')?.value || 'General Enquiry').trim();
      var messageText = (document.getElementById('rc-contact-message')?.value || '').trim();

      if (!name || name.length < 2 || !phone || phone.replace(/\D/g, '').length < 10) {
        if (errBox) {
          errBox.textContent = 'Please enter your full name and a valid 10-digit mobile number.';
          errBox.style.display = 'block';
        }
        return;
      }

      var btn = form.querySelector('button[type="submit"]');
      var btnSpan = btn ? btn.querySelector('span') : null;
      var originalBtnText = btnSpan ? btnSpan.textContent : 'Send Message';
      if (btn) btn.disabled = true;
      if (btnSpan) btnSpan.textContent = 'Sending...';

      var meta = window.RedesignLeadTracker ? window.RedesignLeadTracker.getSubmissionMeta(form) : {};
      var hpVal = (document.getElementById('rc-contact-hp')?.value || '').trim();

      RecaptchaWidget.execute('contact_form')
        .then(function (token) {
          return fetch('/api/contact', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({
              name: name,
              phone: phone,
              email: email,
              subject: subject,
              message: messageText,
              token: token,
              clinic_hp: hpVal,
              _timer: _pageInitTime,
              formSessionToken: meta.formSessionToken || '',
              consentGranted: Boolean(meta.consentGranted),
              consentTimestamp: meta.consentTimestamp || '',
              consentVersion: meta.consentVersion || '',
              originatingPage: meta.originatingPage || '/contact',
              utm: meta.utm || {}
            })
          });
        })
        .then(function (r) { return r.json(); })
        .then(function (data) {
          if (btn) btn.disabled = false;
          if (btnSpan) btnSpan.textContent = originalBtnText;

          if (data && data.success) {
            if (window.RedesignLeadTracker) window.RedesignLeadTracker.markSubmitted(form);
            if (formView) formView.style.display = 'none';
            var successView = document.getElementById('rc-contact-success-view');
            if (successView) successView.style.display = 'block';
            var refHtml = data.referenceId ? ' <span style="font-size:0.85em; opacity:0.85;">(Ref: ' + escapeHtml(data.referenceId) + ')</span>' : '';
            var successText = document.getElementById('rc-contact-success-text');
            if (successText) {
              successText.innerHTML =
                'Thank you, <strong>' + escapeHtml(name) + '</strong>!' + refHtml +
                '<br/>We have received your enquiry regarding <strong>' + escapeHtml(subject) +
                '</strong>. Our team will review your message and get back to you shortly.';
            }
          } else {
            if (errBox) {
              errBox.textContent = (data && data.error) || 'Unable to send your enquiry. Please try again.';
              errBox.style.display = 'block';
            }
          }
        })
        .catch(function () {
          if (btn) btn.disabled = false;
          if (btnSpan) btnSpan.textContent = originalBtnText;
          if (errBox) {
            errBox.textContent = 'Network error. Please check your connection and try again.';
            errBox.style.display = 'block';
          }
        });
    });
  }

  function initAll() {
    initFloatingActionButtons();
    initContactForm();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAll);
  } else {
    initAll();
  }
})();
