import { escapeHtml } from '../security.js';
import { brandDropletSvg } from '../icons.js';
import { REQUEST_STATUSES, SERVICE_CATEGORIES, SERVICE_ICONS } from '../validation.js';

export function renderAdminDashboard({
  username,
  csrfToken,
  counts,
  requests,
  settings,
  services,
  serviceAreas,
}) {
  const statusOptionsHtml = REQUEST_STATUSES.map(
    (st) => `<option value="${escapeHtml(st)}">${escapeHtml(st)}</option>`
  ).join('');

  const categoryOptionsHtml = SERVICE_CATEGORIES.map(
    (cat) => `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`
  ).join('');

  const iconOptionsHtml = SERVICE_ICONS.map(
    (ic) => `<option value="${escapeHtml(ic)}">${escapeHtml(ic)}</option>`
  ).join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Staff Dashboard | CrissVela Plumbing</title>
  <meta name="robots" content="noindex, nofollow">
  <meta name="csrf-token" content="${escapeHtml(csrfToken)}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/css/styles.css">
</head>
<body class="admin-body">
  <a class="skip-link visually-hidden" href="#admin-main">Skip to dashboard content</a>

  <header class="admin-header">
    <div class="container admin-header-inner">
      <div class="admin-brand-group">
        <a class="site-logo site-logo-light" href="/admin">
          ${brandDropletSvg('brand-mark')}
          <span class="brand-wordmark brand-wordmark-light">CrissVela</span>
        </a>
        <span class="admin-badge">Staff Dashboard</span>
      </div>

      <div class="admin-header-actions">
        <span class="admin-user-pill">Signed in as <strong>${escapeHtml(username)}</strong></span>
        <a class="btn btn-outline-light" href="/" target="_blank" rel="noopener noreferrer">View Public Site</a>
        <form action="/admin/logout" method="POST" class="inline-form">
          <input type="hidden" name="_csrf" value="${escapeHtml(csrfToken)}">
          <button type="submit" class="btn btn-gold">Sign Out</button>
        </form>
      </div>
    </div>
  </header>

  <main id="admin-main" class="admin-main">
    <div class="container">
      <div class="admin-page-head">
        <div>
          <p class="section-eyebrow">Operations</p>
          <h1 class="admin-page-title">Dispatch &amp; Site Management</h1>
        </div>
        <div id="admin-toast" class="status-banner" role="status" aria-live="polite" hidden></div>
      </div>

      <section aria-labelledby="metrics-heading" class="admin-section">
        <h2 id="metrics-heading" class="visually-hidden">Request summary counts</h2>
        <div class="metrics-grid">
          <div class="card metric-card">
            <span class="metric-label">Total Requests</span>
            <strong class="metric-value" id="count-total">${counts.total}</strong>
          </div>
          <div class="card metric-card metric-card-new">
            <span class="metric-label">New</span>
            <strong class="metric-value" id="count-new">${counts.new}</strong>
          </div>
          <div class="card metric-card metric-card-scheduled">
            <span class="metric-label">Scheduled</span>
            <strong class="metric-value" id="count-scheduled">${counts.scheduled}</strong>
          </div>
          <div class="card metric-card metric-card-completed">
            <span class="metric-label">Completed</span>
            <strong class="metric-value" id="count-completed">${counts.completed}</strong>
          </div>
        </div>
      </section>

      <nav class="admin-tabs" aria-label="Dashboard sections">
        <button type="button" class="admin-tab-btn is-active" data-tab="inbox" aria-pressed="true">Request Inbox</button>
        <button type="button" class="admin-tab-btn" data-tab="settings" aria-pressed="false">Business Settings</button>
        <button type="button" class="admin-tab-btn" data-tab="areas" aria-pressed="false">Service Areas</button>
        <button type="button" class="admin-tab-btn" data-tab="services" aria-pressed="false">Services</button>
      </nav>

      <!-- TAB 1: REQUEST INBOX -->
      <section id="tab-inbox" class="admin-tab-panel" aria-labelledby="inbox-heading">
        <div class="card admin-panel-card">
          <div class="panel-toolbar">
            <div>
              <h2 id="inbox-heading" class="panel-title">Service Request Inbox</h2>
              <p class="panel-subtitle">Search, filter, schedule appointments, record private internal notes, and export filtered CSV.</p>
            </div>
            <button type="button" id="export-csv-btn" class="btn btn-navy-outline">Export Filtered CSV</button>
          </div>

          <search>
            <form id="inbox-filter-form" class="inbox-filters">
              <div class="form-field">
                <label for="inbox-search">Search requests</label>
                <input type="search" id="inbox-search" name="q" placeholder="Reference, name, email, city/postal...">
              </div>
              <div class="form-field">
                <label for="inbox-status">Status</label>
                <select id="inbox-status" name="status">
                  <option value="All">All Statuses</option>
                  ${statusOptionsHtml}
                </select>
              </div>
              <div class="form-field">
                <label for="inbox-urgency">Urgency</label>
                <select id="inbox-urgency" name="urgency">
                  <option value="All">All Urgencies</option>
                  <option value="Standard">Standard</option>
                  <option value="Urgent">Urgent</option>
                  <option value="Emergency">Emergency</option>
                </select>
              </div>
              <div class="form-field filter-submit-wrap">
                <button type="submit" class="btn btn-gold">Apply Filters</button>
              </div>
            </form>
          </search>

          <div class="table-wrap">
            <table class="admin-table" id="requests-table">
              <caption class="visually-hidden">Customer plumbing service requests</caption>
              <thead>
                <tr>
                  <th scope="col">Reference</th>
                  <th scope="col">Customer</th>
                  <th scope="col">Service &amp; Urgency</th>
                  <th scope="col">Location</th>
                  <th scope="col">Dates</th>
                  <th scope="col">Status</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody id="requests-tbody">
                ${
                  requests.length === 0
                    ? '<tr><td colspan="7" class="empty-cell">No service requests found.</td></tr>'
                    : ''
                }
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- TAB 2: BUSINESS SETTINGS -->
      <section id="tab-settings" class="admin-tab-panel" aria-labelledby="settings-heading" hidden>
        <div class="card admin-panel-card">
          <div class="panel-toolbar">
            <div>
              <h2 id="settings-heading" class="panel-title">Business Contact &amp; Hours</h2>
              <p class="panel-subtitle">Leave any field blank to hide its public link and metadata until verified.</p>
            </div>
          </div>

          <form id="settings-form" class="admin-form" novalidate>
            <div class="form-grid">
              <div class="form-field">
                <label for="set-phone">Business phone (click-to-call &amp; hero button)</label>
                <input type="tel" id="set-phone" name="phone" value="${escapeHtml(settings.phone)}" placeholder="e.g., (555) 234-5678">
              </div>

              <div class="form-field">
                <label for="set-whatsapp">WhatsApp number (include country code)</label>
                <input type="text" id="set-whatsapp" name="whatsapp" value="${escapeHtml(settings.whatsapp)}" placeholder="e.g., 15552345678">
              </div>

              <div class="form-field">
                <label for="set-email">Business email (mailto: link)</label>
                <input type="email" id="set-email" name="email" value="${escapeHtml(settings.email)}" placeholder="e.g., dispatch@crissvela.example">
              </div>

              <div class="form-field">
                <label for="set-hours">Operating hours</label>
                <input type="text" id="set-hours" name="hours" value="${escapeHtml(settings.hours)}" placeholder="e.g., Mon–Sat 7:00 AM – 6:00 PM">
              </div>

              <div class="form-field form-field-full">
                <label for="set-area-label">Service area summary (shown in top strip &amp; structured data)</label>
                <input type="text" id="set-area-label" name="serviceAreaLabel" value="${escapeHtml(settings.serviceAreaLabel)}" placeholder="e.g., Springfield &amp; Sangamon County">
              </div>

              <div class="form-field">
                <label for="set-street">Street address (optional for structured data)</label>
                <input type="text" id="set-street" name="streetAddress" value="${escapeHtml(settings.streetAddress)}">
              </div>

              <div class="form-field">
                <label for="set-locality">City / Locality (optional)</label>
                <input type="text" id="set-locality" name="locality" value="${escapeHtml(settings.locality)}">
              </div>

              <div class="form-field">
                <label for="set-region">State / Region (optional)</label>
                <input type="text" id="set-region" name="region" value="${escapeHtml(settings.region)}">
              </div>

              <div class="form-field">
                <label for="set-postal">Postal code (optional)</label>
                <input type="text" id="set-postal" name="postalCode" value="${escapeHtml(settings.postalCode)}">
              </div>
            </div>

            <div class="form-actions">
              <button type="submit" class="btn btn-gold">Save Business Settings</button>
            </div>
          </form>
        </div>
      </section>

      <!-- TAB 3: SERVICE AREAS -->
      <section id="tab-areas" class="admin-tab-panel" aria-labelledby="areas-admin-heading" hidden>
        <div class="admin-two-col">
          <div class="card admin-panel-card">
            <h2 id="areas-admin-heading" class="panel-title">Add or Edit Service Area</h2>
            <form id="area-form" class="admin-form" novalidate>
              <input type="hidden" id="area-id" name="id" value="">
              <div class="form-field">
                <label for="area-city">City name</label>
                <input type="text" id="area-city" name="city" placeholder="e.g., Springfield">
              </div>
              <div class="form-field">
                <label for="area-region">State / Province / Region</label>
                <input type="text" id="area-region" name="region" placeholder="e.g., IL">
              </div>
              <div class="form-field">
                <label for="area-postals">Postal codes (comma-separated)</label>
                <input type="text" id="area-postals" name="postalCodes" placeholder="e.g., 62701, 62702, 62704">
              </div>
              <div class="form-field">
                <label for="area-notes">Dispatch note (optional)</label>
                <input type="text" id="area-notes" name="notes" placeholder="e.g., Same-day residential &amp; commercial coverage">
              </div>
              <div class="form-checkbox-row">
                <input type="checkbox" id="area-active" name="active" checked>
                <label for="area-active">Active in public coverage lookup</label>
              </div>
              <div class="form-actions inline-actions">
                <button type="submit" class="btn btn-gold" id="area-save-btn">Save Service Area</button>
                <button type="button" class="btn btn-navy-outline" id="area-reset-btn" hidden>Cancel Edit</button>
              </div>
            </form>
          </div>

          <div class="card admin-panel-card">
            <h3 class="panel-title">Configured Cities &amp; Postal Codes</h3>
            <div id="areas-list" class="admin-item-list"></div>
          </div>
        </div>
      </section>

      <!-- TAB 4: SERVICES -->
      <section id="tab-services" class="admin-tab-panel" aria-labelledby="services-admin-heading" hidden>
        <div class="admin-two-col">
          <div class="card admin-panel-card">
            <h2 id="services-admin-heading" class="panel-title">Add or Edit Plumbing Service</h2>
            <form id="service-form" class="admin-form" novalidate>
              <input type="hidden" id="svc-id" name="id" value="">
              <div class="form-field">
                <label for="svc-name">Service name</label>
                <input type="text" id="svc-name" name="name" required>
              </div>
              <div class="form-field">
                <label for="svc-category">Category</label>
                <select id="svc-category" name="category" required>
                  ${categoryOptionsHtml}
                </select>
              </div>
              <div class="form-field">
                <label for="svc-icon">Icon</label>
                <select id="svc-icon" name="icon" required>
                  ${iconOptionsHtml}
                </select>
              </div>
              <div class="form-field">
                <label for="svc-order">Display order</label>
                <input type="number" id="svc-order" name="sortOrder" value="1" min="0" max="999">
              </div>
              <div class="form-field">
                <label for="svc-desc">Description</label>
                <textarea id="svc-desc" name="description" rows="3" required></textarea>
              </div>
              <div class="form-checkbox-row">
                <input type="checkbox" id="svc-active" name="active" checked>
                <label for="svc-active">Visible on public site</label>
              </div>
              <div class="form-actions inline-actions">
                <button type="submit" class="btn btn-gold" id="svc-save-btn">Save Service</button>
                <button type="button" class="btn btn-navy-outline" id="svc-reset-btn" hidden>Cancel Edit</button>
              </div>
            </form>
          </div>

          <div class="card admin-panel-card">
            <h3 class="panel-title">Current Services</h3>
            <div id="services-admin-list" class="admin-item-list"></div>
          </div>
        </div>
      </section>
    </div>
  </main>

  <dialog id="request-modal" class="admin-dialog" aria-labelledby="modal-req-title" closedby="any">
    <div class="dialog-header">
      <div>
        <p class="section-eyebrow">Request Details</p>
        <h2 id="modal-req-title" class="dialog-title">Manage Request</h2>
      </div>
      <button type="button" class="btn btn-navy-outline btn-sm" id="modal-close-btn">Close</button>
    </div>

    <div id="modal-req-details" class="modal-details-grid"></div>

    <form id="modal-req-form" class="admin-form">
      <input type="hidden" id="modal-req-id" name="id">
      <div class="form-grid">
        <div class="form-field">
          <label for="modal-req-status">Status</label>
          <select id="modal-req-status" name="status" required>
            ${statusOptionsHtml}
          </select>
        </div>
        <div class="form-field">
          <label for="modal-req-confirmed">Confirmed appointment date</label>
          <input type="date" id="modal-req-confirmed" name="confirmedDate">
          <p class="field-hint">Customer's preferred date remains a request until confirmed here.</p>
        </div>
        <div class="form-field form-field-full">
          <label for="modal-req-notes">Private internal notes (staff only)</label>
          <textarea id="modal-req-notes" name="internalNotes" rows="3" placeholder="Technician assignment, parts needed, access instructions..."></textarea>
        </div>
      </div>
      <div class="form-actions inline-actions">
        <button type="submit" class="btn btn-gold">Save Request Update</button>
      </div>
    </form>
  </dialog>

  <script id="admin-initial-data" type="application/json">${JSON.stringify({
    requests,
    services,
    serviceAreas,
    settings,
    counts,
  }).replace(/</g, '\\u003c')}</script>
  <script type="module" src="/js/admin.js"></script>
</body>
</html>`;
}
