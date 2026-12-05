/**
 * assets/js/admin-leads.js
 * Private Lead & Conversion Management Dashboard Client
 * Loaded ONLY on /admin/leads (never on public pages).
 */
(function () {
  'use strict';

  var currentTab = 'all';
  var currentDetailLeadId = null;

  function esc(str) {
    return String(str === null || str === undefined ? '' : str).replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m];
    });
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    try {
      var d = new Date(iso);
      if (isNaN(d.getTime())) return esc(iso);
      return d.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (e) {
      return esc(iso);
    }
  }

  function statusPillClass(status) {
    var s = String(status || '').toLowerCase();
    if (s.indexOf('abandoned') !== -1) return 'is-abandoned';
    if (s.indexOf('converted') !== -1) return 'is-converted';
    if (s.indexOf('submitted') !== -1 || s.indexOf('booked') !== -1) return 'is-submitted';
    if (s.indexOf('withdrawn') !== -1 || s.indexOf('expired') !== -1) return 'is-withdrawn';
    return 'is-new';
  }

  function consentPillClass(consent) {
    if (consent === 'granted') return 'is-consent-granted';
    if (consent === 'withdrawn') return 'is-consent-withdrawn';
    return 'is-consent-none';
  }

  var loginView = document.getElementById('admin-login-view');
  var dashView = document.getElementById('admin-dashboard-view');
  var loginErr = document.getElementById('adm-login-error');

  function showLogin(msg) {
    dashView.style.display = 'none';
    loginView.style.display = 'flex';
    if (msg) {
      loginErr.textContent = msg;
      loginErr.style.display = 'block';
    } else {
      loginErr.style.display = 'none';
    }
  }

  function showDashboard(user) {
    loginView.style.display = 'none';
    dashView.style.display = 'block';
    var badge = document.getElementById('adm-user-badge');
    if (badge && user) badge.textContent = user.username + ' (' + user.role + ')';
    loadDashboardData();
  }

  function buildFilterQuery() {
    var params = new URLSearchParams();
    params.set('tab', currentTab);
    var search = document.getElementById('adm-search').value.trim();
    var formType = document.getElementById('adm-filter-form').value;
    var source = document.getElementById('adm-filter-source').value;
    var status = document.getElementById('adm-filter-status').value;
    var countryEl = document.getElementById('adm-filter-country');
    var treatmentEl = document.getElementById('adm-filter-treatment');
    var country = countryEl ? countryEl.value.trim() : '';
    var serviceInterest = treatmentEl ? treatmentEl.value : '';
    var dateFrom = document.getElementById('adm-date-from').value;
    var dateTo = document.getElementById('adm-date-to').value;
    if (search) params.set('search', search);
    if (formType) params.set('formType', formType);
    if (source) params.set('leadSource', source);
    if (status) params.set('status', status);
    if (country) params.set('country', country);
    if (serviceInterest) params.set('serviceInterest', serviceInterest);
    if (dateFrom) params.set('dateFrom', dateFrom);
    if (dateTo) params.set('dateTo', dateTo);
    return params.toString();
  }

  function renderKpis(metrics) {
    var l = metrics.leads || {};
    var a = metrics.anonymousEvents || {};

    var leadCards = [
      { label: 'Total Identified Leads', val: l.totalIdentified || 0, cls: 'is-highlight' },
      { label: 'New Enquiries', val: l.newEnquiries || 0 },
      { label: 'Abandoned Enquiries', val: l.abandonedEnquiries || 0, cls: (l.abandonedEnquiries > 0 ? 'is-warn' : '') },
      { label: 'Submitted Enquiries', val: l.submittedEnquiries || 0 },
      { label: 'Appointments Booked', val: l.appointmentsBooked || 0 },
      { label: 'Converted Leads', val: l.convertedLeads || 0, cls: 'is-highlight' },
      { label: 'Follow-ups Due', val: l.followupsDue || 0, cls: (l.followupsOverdue > 0 ? 'is-warn' : '') },
      { label: 'International Patients', val: l.internationalEnquiries || 0, cls: (l.internationalEnquiries > 0 ? 'is-highlight' : '') },
      { label: 'Callback Enquiries', val: l.callbackEnquiries || 0 }
    ];

    document.getElementById('adm-lead-kpis').innerHTML = leadCards
      .map(function (c) {
        return (
          '<div class="adm-kpi-card ' + (c.cls || '') + '">' +
            '<div class="adm-kpi-label">' + esc(c.label) + '</div>' +
            '<div class="adm-kpi-value">' + esc(c.val) + '</div>' +
          '</div>'
        );
      })
      .join('');

    var anonCards = [
      { label: 'Website Visits (Anonymous)', val: a.websiteVisits || 0 },
      { label: 'WhatsApp Clicks', val: a.whatsappClicks || 0 },
      { label: 'Phone Clicks', val: a.phoneClicks || 0 },
      { label: 'Appointment CTA Clicks', val: a.appointmentCtaClicks || 0 },
      { label: 'Service Page Views', val: a.servicePageViews || 0 }
    ];

    document.getElementById('adm-anon-kpis').innerHTML = anonCards
      .map(function (c) {
        return (
          '<div class="adm-kpi-card">' +
            '<div class="adm-kpi-label">' + esc(c.label) + '</div>' +
            '<div class="adm-kpi-value">' + esc(c.val) + '</div>' +
          '</div>'
        );
      })
      .join('');

    var alertBadge = document.getElementById('adm-followup-alert');
    if (l.followupsDue > 0 || l.followupsOverdue > 0) {
      alertBadge.style.display = 'inline-block';
      alertBadge.classList.toggle('has-overdue', l.followupsOverdue > 0);
      alertBadge.textContent =
        l.followupsOverdue > 0
          ? l.followupsOverdue + ' Overdue / ' + l.followupsDue + ' Due Follow-ups'
          : l.followupsDue + ' Follow-ups Due';
    } else {
      alertBadge.style.display = 'none';
    }
  }

  function renderLeadsTable(items) {
    var tbody = document.getElementById('adm-leads-tbody');
    var empty = document.getElementById('adm-empty-state');

    if (!items || items.length === 0) {
      tbody.innerHTML = '';
      empty.style.display = 'block';
      return;
    }
    empty.style.display = 'none';

    tbody.innerHTML = items
      .map(function (row) {
        var isIntl = row.lead_type === 'International Patient' || row.form_type === 'international';
        var intlMeta = isIntl
          ? ' <span class="adm-pill is-submitted" style="margin-left:4px;">International' + (row.country ? ': ' + esc(row.country) : '') + '</span>'
          : '';
        return (
          '<tr>' +
            '<td><strong>' + esc(row.lead_id) + '</strong>' + intlMeta + '</td>' +
            '<td>' + esc(row.full_name || '—') + '</td>' +
            '<td>' + esc(row.mobile_number || '—') + '</td>' +
            '<td>' + esc(row.form_type) + ' <span style="color:#64748b;font-size:0.74rem;">(' + esc(row.lead_source) + (row.preferred_contact_method ? ' · ' + esc(row.preferred_contact_method) : '') + ')</span></td>' +
            '<td>' + esc(row.originating_page) + '</td>' +
            '<td>' + fmtDate(row.created_at) + '</td>' +
            '<td>' + fmtDate(row.last_activity) + '</td>' +
            '<td><span class="adm-pill ' + consentPillClass(row.consent_status) + '">' + esc(row.consent_status) + '</span></td>' +
            '<td><span class="adm-pill ' + statusPillClass(row.lead_status) + '">' + esc(row.lead_status) + '</span></td>' +
            '<td>' + (row.follow_up_date ? fmtDate(row.follow_up_date) : '—') + '</td>' +
            '<td><button type="button" class="adm-btn-outline adm-open-detail" data-lead-id="' + esc(row.lead_id) + '">Manage</button></td>' +
          '</tr>'
        );
      })
      .join('');
  }

  function renderReports(metrics) {
    var l = metrics.leads || {};
    var a = metrics.anonymousEvents || {};
    var r = metrics.rates || {};

    document.getElementById('adm-rates-box').innerHTML = [
      {
        name: 'Submitted Enquiry Conversion Rate',
        val: (r.submittedConversionRate || 0) + '%',
        def: r.submittedConversionFormula
      },
      {
        name: 'Abandoned Enquiry Rate',
        val: (r.abandonedEnquiryRate || 0) + '%',
        def: r.abandonedEnquiryFormula
      },
      {
        name: 'Callback / Appointment / Contact Submissions',
        val: (l.callbackEnquiries || 0) + ' / ' + (l.appointmentSubmissions || 0) + ' / ' + (l.contactSubmissions || 0),
        def: 'Submitted form enquiries separated by form type'
      },
      {
        name: 'Unique Tracked Visitors / Total Visits',
        val: (a.uniqueTrackedVisitors || 0) + ' / ' + (a.websiteVisits || 0),
        def: 'Anonymous first-party session page views'
      }
    ]
      .map(function (it) {
        return (
          '<div class="adm-rate-item">' +
            '<div><strong>' + esc(it.name) + '</strong><div class="adm-rate-def">' + esc(it.def) + '</div></div>' +
            '<div style="font-weight:700; color:#0f766e;">' + esc(it.val) + '</div>' +
          '</div>'
        );
      })
      .join('');

    var dist = metrics.leadSourceDistribution || [];
    var maxDist = dist.reduce(function (m, x) { return Math.max(m, x.count); }, 1);
    document.getElementById('adm-source-dist').innerHTML = dist.length
      ? dist
          .map(function (d) {
            var pct = Math.round((d.count / maxDist) * 100);
            return (
              '<div class="adm-bar-row">' +
                '<div style="display:flex;justify-content:space-between;"><span>' + esc(d.lead_source) + '</span><strong>' + esc(d.count) + '</strong></div>' +
                '<div class="adm-bar-track"><div class="adm-bar-fill" style="width:' + pct + '%;"></div></div>' +
              '</div>'
            );
          })
          .join('')
      : '<div class="adm-note">No lead source data yet.</div>';

    var services = metrics.popularServicePages || [];
    document.getElementById('adm-popular-services').innerHTML = services.length
      ? services
          .map(function (s) {
            return '<div class="adm-list-row"><span>' + esc(s.page_path) + '</span><strong>' + esc(s.views) + ' views</strong></div>';
          })
          .join('')
      : '<div class="adm-note">No service page views recorded yet.</div>';

    var followups = metrics.upcomingFollowups || [];
    document.getElementById('adm-followups-panel').innerHTML = followups.length
      ? followups
          .map(function (f) {
            return (
              '<div class="adm-list-row">' +
                '<div><strong>' + esc(f.full_name) + '</strong> (' + esc(f.mobile_number) + ')<div class="adm-rate-def">' + esc(f.lead_status) + ' • ' + esc(f.lead_id) + '</div></div>' +
                '<div>' + fmtDate(f.follow_up_date) + '</div>' +
              '</div>'
            );
          })
          .join('')
      : '<div class="adm-note">No upcoming follow-ups scheduled.</div>';
  }

  function loadDashboardData() {
    var qs = buildFilterQuery();
    fetch('/api/admin/leads?' + qs, { credentials: 'same-origin' })
      .then(function (r) {
        if (r.status === 401) {
          showLogin();
          throw new Error('unauthorized');
        }
        return r.json();
      })
      .then(function (data) {
        if (!data || !data.success) return;
        renderKpis(data.metrics);
        renderLeadsTable(data.leads.items);
        renderReports(data.metrics);
      })
      .catch(function () {});
  }

  // ─── Lead Detail Drawer ───────────────────────────────────────────────────
  var drawer = document.getElementById('adm-detail-drawer');
  var drawerBody = document.getElementById('adm-drawer-body');

  function closeDrawer() {
    drawer.classList.remove('is-open');
    drawer.setAttribute('aria-hidden', 'true');
    currentDetailLeadId = null;
  }

  function openLeadDetail(leadId) {
    currentDetailLeadId = leadId;
    drawer.classList.add('is-open');
    drawer.setAttribute('aria-hidden', 'false');
    drawerBody.innerHTML = '<div class="adm-note">Loading lead details...</div>';

    fetch('/api/admin/leads/' + encodeURIComponent(leadId), { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (!data || !data.success) {
          drawerBody.innerHTML = '<div class="adm-alert is-error">Unable to load lead details.</div>';
          return;
        }
        var lead = data.lead;
        var history = data.history || [];
        document.getElementById('adm-det-id').textContent = lead.lead_id;
        document.getElementById('adm-det-name').textContent = lead.full_name || 'Lead Details';

        var cleanPhoneDigits = String(lead.mobile_number || '').replace(/\D/g, '');
        var waNum = cleanPhoneDigits.length === 10 ? '91' + cleanPhoneDigits : cleanPhoneDigits;
        var isLocked = lead.lifecycle_state === 'WITHDRAWN' || lead.lifecycle_state === 'EXPIRED';

        var detailPairs = [
          ['Full Name', lead.full_name],
          ['Lead Type', lead.lead_type],
          ['Country of Residence', lead.country],
          ['City', lead.city],
          ['Mobile Number', lead.mobile_number],
          ['Email', lead.email],
          ['Preferred Contact Method', lead.preferred_contact_method],
          ['Time Zone', lead.timezone],
          ['Preferred Contact Time', lead.preferred_time],
          ['Expected Visit Period', lead.visit_period],
          ['Form Type', lead.form_type],
          ['Lead Source', lead.lead_source],
          ['Originating Page', lead.originating_page],
          ['Service / Treatment Interest', lead.service_interest],
          ['Preferred Doctor', lead.preferred_doctor],
          ['Preferred Date', lead.preferred_date],
          ['Lifecycle State', lead.lifecycle_state],
          ['Lead Status', lead.lead_status],
          ['Created At', fmtDate(lead.created_at)],
          ['Last Activity', fmtDate(lead.last_activity)],
          ['Submitted At', lead.submitted_at ? fmtDate(lead.submitted_at) : ''],
          ['Abandoned At', lead.abandoned_at ? fmtDate(lead.abandoned_at) : ''],
          ['Consent Status', lead.consent_status],
          ['Consent Timestamp', lead.consent_timestamp ? fmtDate(lead.consent_timestamp) : ''],
          ['Consent Version', lead.consent_version]
        ].filter(function (pair) {
          return pair[1] !== null && pair[1] !== undefined && String(pair[1]).trim() !== '';
        });

        var quickContactHtml = '';
        if (!isLocked && cleanPhoneDigits) {
          quickContactHtml +=
            '<a href="tel:' + esc(lead.mobile_number) + '" class="adm-action-btn is-call" data-contact-method="phone">Call Lead</a>' +
            '<a href="https://wa.me/' + esc(waNum) + '" target="_blank" rel="noopener noreferrer" class="adm-action-btn is-wa" data-contact-method="whatsapp">Open WhatsApp</a>';
        }
        if (!isLocked && lead.email) {
          quickContactHtml +=
            '<a href="mailto:' + esc(lead.email) + '?subject=' + encodeURIComponent('Redesign Dental Clinics — Enquiry ' + lead.lead_id) + '" class="adm-action-btn" data-contact-method="email">Send Email</a>';
        }

        var statusButtons = !isLocked
          ? [
              'Contacted',
              'Follow-up Required',
              'Appointment Booked',
              'Converted',
              'Not Interested'
            ]
              .map(function (st) {
                return '<button type="button" class="adm-action-btn adm-status-btn" data-status="' + esc(st) + '">Mark ' + esc(st) + '</button>';
              })
              .join('')
          : '';

        var followDateVal = lead.follow_up_date ? String(lead.follow_up_date).slice(0, 16) : '';

        drawerBody.innerHTML =
          '<div class="adm-det-section">' +
            '<h4>Collected Details</h4>' +
            '<div class="adm-kv-grid">' +
              detailPairs.map(function (p) {
                return '<div><div class="adm-kv-label">' + esc(p[0]) + '</div><div class="adm-kv-val">' + esc(p[1]) + '</div></div>';
              }).join('') +
            '</div>' +
            (lead.message ? '<div style="margin-top:10px;"><div class="adm-kv-label">Submitted Message</div><div class="adm-kv-val">' + esc(lead.message) + '</div></div>' : '') +
            (lead.consent_text ? '<div style="margin-top:10px;"><div class="adm-kv-label">Consent Wording</div><div class="adm-rate-def">' + esc(lead.consent_text) + '</div></div>' : '') +
          '</div>' +
          '<div class="adm-det-section">' +
            '<h4>Quick Actions</h4>' +
            '<div class="adm-quick-actions">' + quickContactHtml + statusButtons + '</div>' +
          '</div>' +
          (!isLocked
            ? '<div class="adm-det-section">' +
                '<h4>Schedule Follow-up &amp; Notes</h4>' +
                '<form id="adm-followup-form">' +
                  '<div class="adm-field"><label>Next Follow-up Date &amp; Time</label><input type="datetime-local" id="adm-fu-date" value="' + esc(followDateVal) + '" /></div>' +
                  '<div class="adm-field"><label>Contact Method</label><select id="adm-fu-method" class="adm-select" style="width:100%;"><option value="">— Optional —</option><option value="phone">Phone Call</option><option value="whatsapp">WhatsApp</option><option value="email">Email</option></select></div>' +
                  '<div class="adm-field"><label>Outcome</label><input type="text" id="adm-fu-outcome" placeholder="e.g. Spoke with patient, requested callback tomorrow" /></div>' +
                  '<div class="adm-field"><label>Internal Notes</label><textarea id="adm-fu-notes" class="adm-textarea">' + esc(lead.internal_notes || '') + '</textarea></div>' +
                  '<button type="submit" class="adm-btn-primary adm-btn-sm">Save Follow-up &amp; Notes</button>' +
                '</form>' +
              '</div>'
            : '') +
          '<div class="adm-det-section">' +
            '<h4>Follow-up &amp; Audit Timeline</h4>' +
            (history.length
              ? history.map(function (h) {
                  return (
                    '<div class="adm-history-item">' +
                      '<div class="adm-history-meta">' + fmtDate(h.created_at) + ' • ' + esc(h.actor) + (h.contact_method ? ' via ' + esc(h.contact_method) : '') + '</div>' +
                      '<div><strong>' + esc(h.outcome || h.action_type) + '</strong> ' + esc(h.note || '') + '</div>' +
                    '</div>'
                  );
                }).join('')
              : '<div class="adm-note">No activity history yet.</div>') +
          '</div>' +
          '<div class="adm-det-section" style="border-bottom:none;">' +
            '<h4>Privacy &amp; Deletion Controls</h4>' +
            '<div class="adm-quick-actions">' +
              '<button type="button" id="adm-anonymize-btn" class="adm-btn-danger-outline">Anonymize PII</button>' +
              '<button type="button" id="adm-delete-btn" class="adm-btn-danger-outline">Delete Record</button>' +
            '</div>' +
          '</div>';

        // Bind quick actions inside drawer
        drawerBody.querySelectorAll('[data-contact-method]').forEach(function (a) {
          a.addEventListener('click', function () {
            var method = a.getAttribute('data-contact-method');
            patchLead(leadId, {
              contactMethod: method,
              contactedAt: new Date().toISOString(),
              contactOutcome: 'Administrator initiated ' + method,
              logNote: 'Deliberate ' + method + ' action triggered by administrator.'
            });
          });
        });

        drawerBody.querySelectorAll('.adm-status-btn').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var st = btn.getAttribute('data-status');
            patchLead(leadId, { leadStatus: st, logNote: 'Status updated to ' + st });
          });
        });

        var fuForm = document.getElementById('adm-followup-form');
        if (fuForm) {
          fuForm.addEventListener('submit', function (e) {
            e.preventDefault();
            patchLead(leadId, {
              followUpDate: document.getElementById('adm-fu-date').value,
              contactMethod: document.getElementById('adm-fu-method').value,
              contactOutcome: document.getElementById('adm-fu-outcome').value,
              internalNotes: document.getElementById('adm-fu-notes').value
            });
          });
        }

        document.getElementById('adm-anonymize-btn').addEventListener('click', function () {
          if (!confirm('Scrub personal details for this lead while keeping audit metadata?')) return;
          deleteLead(leadId, 'anonymize');
        });
        document.getElementById('adm-delete-btn').addEventListener('click', function () {
          if (!confirm('Permanently delete this lead record?')) return;
          deleteLead(leadId, 'delete');
        });
      });
  }

  function patchLead(leadId, payload) {
    fetch('/api/admin/leads/' + encodeURIComponent(leadId), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(payload)
    })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (res && res.success) {
          openLeadDetail(leadId);
          loadDashboardData();
        }
      });
  }

  function deleteLead(leadId, mode) {
    fetch('/api/admin/leads/' + encodeURIComponent(leadId) + '?mode=' + mode, {
      method: 'DELETE',
      credentials: 'same-origin'
    })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (res && res.success) {
          closeDrawer();
          loadDashboardData();
        }
      });
  }

  // ─── Event Wiring ─────────────────────────────────────────────────────────
  document.getElementById('adm-login-form').addEventListener('submit', function (e) {
    e.preventDefault();
    loginErr.style.display = 'none';
    var u = document.getElementById('adm-username').value.trim();
    var p = document.getElementById('adm-password').value;
    fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ username: u, password: p })
    })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (data && data.success) {
          showDashboard(data.user);
        } else {
          showLogin((data && data.error) || 'Login failed');
        }
      })
      .catch(function () {
        showLogin('Network error while signing in.');
      });
  });

  document.getElementById('adm-logout-btn').addEventListener('click', function () {
    fetch('/api/admin/logout', { method: 'POST', credentials: 'same-origin' }).finally(function () {
      showLogin();
    });
  });

  document.getElementById('adm-refresh-btn').addEventListener('click', loadDashboardData);
  document.getElementById('adm-export-btn').addEventListener('click', function () {
    window.location.href = '/api/admin/export?' + buildFilterQuery();
  });

  document.querySelectorAll('.adm-view-tab').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('.adm-view-tab').forEach(function (b) { b.classList.remove('is-active'); });
      btn.classList.add('is-active');
      var panel = btn.getAttribute('data-panel');
      document.getElementById('adm-panel-leads').style.display = panel === 'leads' ? 'block' : 'none';
      document.getElementById('adm-panel-reports').style.display = panel === 'reports' ? 'block' : 'none';
    });
  });

  document.getElementById('adm-category-tabs').addEventListener('click', function (e) {
    var btn = e.target.closest('.adm-tab');
    if (!btn) return;
    document.querySelectorAll('#adm-category-tabs .adm-tab').forEach(function (b) { b.classList.remove('is-active'); });
    btn.classList.add('is-active');
    currentTab = btn.getAttribute('data-tab') || 'all';
    loadDashboardData();
  });

  var searchTimer = null;
  document.getElementById('adm-search').addEventListener('input', function () {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadDashboardData, 250);
  });

  var countryTimer = null;
  var filterCountryEl = document.getElementById('adm-filter-country');
  if (filterCountryEl) {
    filterCountryEl.addEventListener('input', function () {
      clearTimeout(countryTimer);
      countryTimer = setTimeout(loadDashboardData, 250);
    });
  }

  ['adm-filter-form', 'adm-filter-source', 'adm-filter-status', 'adm-filter-treatment', 'adm-date-from', 'adm-date-to'].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) el.addEventListener('change', loadDashboardData);
  });

  document.getElementById('adm-clear-filters').addEventListener('click', function () {
    document.getElementById('adm-search').value = '';
    document.getElementById('adm-filter-form').value = '';
    document.getElementById('adm-filter-source').value = '';
    document.getElementById('adm-filter-status').value = '';
    if (document.getElementById('adm-filter-country')) document.getElementById('adm-filter-country').value = '';
    if (document.getElementById('adm-filter-treatment')) document.getElementById('adm-filter-treatment').value = '';
    document.getElementById('adm-date-from').value = '';
    document.getElementById('adm-date-to').value = '';
    loadDashboardData();
  });

  document.getElementById('adm-leads-tbody').addEventListener('click', function (e) {
    var btn = e.target.closest('.adm-open-detail');
    if (btn) openLeadDetail(btn.getAttribute('data-lead-id'));
  });

  document.getElementById('adm-drawer-close').addEventListener('click', closeDrawer);
  document.getElementById('adm-drawer-backdrop').addEventListener('click', closeDrawer);

  // Initial session check
  fetch('/api/admin/me', { credentials: 'same-origin' })
    .then(function (r) { return r.json().then(function (d) { return { status: r.status, data: d }; }); })
    .then(function (res) {
      if (res.status === 200 && res.data && res.data.success) {
        showDashboard(res.data.user);
      } else if (res.status === 503) {
        showLogin(res.data.error);
      } else {
        showLogin();
      }
    })
    .catch(function () {
      showLogin();
    });
})();

