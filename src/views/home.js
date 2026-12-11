import { escapeHtml } from '../security.js';
import { serviceIconSvg, uiIconSvg } from '../icons.js';
import { buildVerifiedContact } from './layout.js';

const APPROVED_FAQS = [
  {
    q: 'How does scheduling and the preferred date field work?',
    a: 'When you submit a service request, you may optionally share a preferred date. A preferred date is a request rather than a guaranteed booking—our staff reviews availability and updates your request with a confirmed appointment date.',
  },
  {
    q: 'How do I check the status of my plumbing request?',
    a: 'After submitting the form, you will receive a unique request reference code (for example, CV-XXXX-XXXX-XX). Enter that code in the Track a Request section to check your current status and confirmed appointment date.',
  },
  {
    q: 'Do you service both residential homes and commercial properties?',
    a: 'Yes. CrissVela handles residential plumbing diagnostics, fixture installations, water heater service, drain clearing, pipe repair, and scheduled commercial plumbing maintenance.',
  },
  {
    q: 'What should I include in my problem description?',
    a: 'Share where the issue is located (such as kitchen sink, main bath, utility room, or commercial suite), any visible signs like active dripping, slow drainage, or low pressure, and whether you have already turned off a local shut-off valve.',
  },
  {
    q: 'What if my city or postal code is not listed in the coverage checker?',
    a: 'Our service area list is actively maintained by our staff. If your city or postal code is not listed, you can still submit a service request and our team will confirm whether we can accommodate your location.',
  },
];

export function renderHomePage({ settings, services, serviceAreas, formToken }) {
  const contact = buildVerifiedContact(settings, serviceAreas);
  const activeServices = services.filter((s) => s.active);

  const secondaryHeroCta = contact.phoneHref
    ? `<a class="btn btn-outline-light" href="${escapeHtml(contact.phoneHref)}">
        ${uiIconSvg('phone')}
        <span>Call ${escapeHtml(contact.phone)}</span>
      </a>`
    : `<a class="btn btn-outline-light" href="#services">
        <span>Explore Services</span>
        ${uiIconSvg('arrowRight')}
      </a>`;

  const serviceCardsHtml = activeServices
    .map(
      (svc) => `<article class="service-card" data-category="${escapeHtml(svc.category)}">
        <div class="service-card-top">
          <div class="service-icon" aria-hidden="true">${serviceIconSvg(svc.icon)}</div>
          <span class="service-category-tag">${escapeHtml(svc.category)}</span>
        </div>
        <h3 class="service-card-title">${escapeHtml(svc.name)}</h3>
        <p class="service-card-desc">${escapeHtml(svc.description)}</p>
        <div class="service-card-actions">
          <button
            type="button"
            class="btn btn-navy-outline select-service-btn"
            data-service-name="${escapeHtml(svc.name)}"
          >
            Request ${escapeHtml(svc.name)}
          </button>
        </div>
      </article>`
    )
    .join('\n');

  const serviceSelectOptions = activeServices
    .map((svc) => `<option value="${escapeHtml(svc.name)}">${escapeHtml(svc.name)}</option>`)
    .join('\n');

  const activeAreasPreview = serviceAreas
    .filter((a) => a.active)
    .slice(0, 8)
    .map(
      (a) =>
        `<span class="area-chip">${escapeHtml(
          a.region ? `${a.city}, ${a.region}` : a.city || a.postalCodes
        )}</span>`
    )
    .join('');

  const hasAnyDirectContact = Boolean(
    contact.phoneHref || contact.whatsappHref || contact.emailHref || contact.hours || contact.areaSummary
  );

  const faqHtml = APPROVED_FAQS.map(
    (item) => `<details class="faq-item">
      <summary class="faq-question">${escapeHtml(item.q)}</summary>
      <div class="faq-answer">
        <p>${escapeHtml(item.a)}</p>
      </div>
    </details>`
  ).join('\n');

  return `
    <section class="hero" id="top" aria-labelledby="hero-heading">
      <img
        class="hero-bg-image"
        src="/images/hero-plumber.jpg"
        alt="CrissVela plumber using a wrench on pipes beneath a kitchen sink"
        width="1600"
        height="900"
        fetchpriority="high"
        decoding="async"
      >
      <div class="hero-gradient" aria-hidden="true"></div>
      <div class="container hero-inner">
        <div class="hero-content">
          <p class="section-eyebrow hero-eyebrow">Residential &amp; Commercial Plumbing</p>
          <h1 id="hero-heading" class="hero-title">
            Plumbing help when you need it<span class="hero-period">.</span>
          </h1>
          <p class="hero-subtitle">
            Dependable leak detection, drain clearing, water heater service, fixture installation,
            pipe repairs, and commercial maintenance delivered with clear communication.
          </p>
          <div class="hero-actions">
            <a class="btn btn-gold" href="#request-service">Request Service</a>
            ${secondaryHeroCta}
          </div>
        </div>
      </div>
    </section>

    <section class="quick-actions-band" aria-label="Quick actions">
      <div class="container quick-actions-grid">
        <a class="quick-action-card" href="#request-service">
          <span class="quick-action-icon">${uiIconSvg('calendar')}</span>
          <span class="quick-action-text">
            <strong>Request a visit</strong>
            <span>Describe your issue and preferred date</span>
          </span>
          <span class="quick-action-arrow">${uiIconSvg('arrowRight')}</span>
        </a>
        <a class="quick-action-card" href="#service-areas">
          <span class="quick-action-icon">${uiIconSvg('pin')}</span>
          <span class="quick-action-text">
            <strong>Check your area</strong>
            <span>Search covered cities and postal codes</span>
          </span>
          <span class="quick-action-arrow">${uiIconSvg('arrowRight')}</span>
        </a>
        <a class="quick-action-card" href="#track-request">
          <span class="quick-action-icon">${uiIconSvg('search')}</span>
          <span class="quick-action-text">
            <strong>Track a request</strong>
            <span>Check live status and confirmed date</span>
          </span>
          <span class="quick-action-arrow">${uiIconSvg('arrowRight')}</span>
        </a>
      </div>
    </section>

    <section class="section section-offwhite" id="services" aria-labelledby="services-heading">
      <div class="container">
        <div class="section-header">
          <p class="section-eyebrow">Our Services</p>
          <h2 id="services-heading" class="section-title">Plumbing solutions for homes &amp; businesses</h2>
          <p class="section-lead">
            Filter by service category and select any card to prefill your service request below.
          </p>
        </div>

        <div class="filter-bar" role="group" aria-label="Filter plumbing services by category">
          <button type="button" class="filter-btn is-active" data-filter="All Services" aria-pressed="true">All Services</button>
          <button type="button" class="filter-btn" data-filter="Repairs" aria-pressed="false">Repairs</button>
          <button type="button" class="filter-btn" data-filter="Installations" aria-pressed="false">Installations</button>
          <button type="button" class="filter-btn" data-filter="Maintenance" aria-pressed="false">Maintenance</button>
        </div>
        <p id="services-filter-status" class="visually-hidden" role="status" aria-live="polite"></p>

        <div class="services-grid" id="services-grid">
          ${serviceCardsHtml}
        </div>
      </div>
    </section>

    <section class="section section-white" id="service-areas" aria-labelledby="areas-heading">
      <div class="container">
        <div class="coverage-layout">
          <div class="coverage-copy">
            <p class="section-eyebrow">Service Areas</p>
            <h2 id="areas-heading" class="section-title">Check your area</h2>
            <p class="section-lead">
              Enter your city name or postal code to confirm whether your property is within our
              staff-managed service coverage.
            </p>
            ${
              activeAreasPreview
                ? `<div class="area-chips-wrap" aria-label="Configured service areas">
                    ${activeAreasPreview}
                  </div>`
                : `<p class="muted-note">Coverage regions are maintained directly by our dispatch team.</p>`
            }
          </div>

          <div class="coverage-card card">
            <search>
              <form id="coverage-form" class="coverage-form" novalidate>
                <div class="form-field">
                  <label for="coverage-query">City or postal code</label>
                  <div class="coverage-input-row">
                    <input
                      type="text"
                      id="coverage-query"
                      name="q"
                      autocomplete="postal-code"
                      autocorrect="off"
                      spellcheck="false"
                      placeholder="e.g., Springfield or 62701"
                      required
                    >
                    <button type="submit" class="btn btn-gold">Check Coverage</button>
                  </div>
                </div>
              </form>
            </search>
            <div id="coverage-result" class="status-banner" role="status" aria-live="polite" hidden></div>
          </div>
        </div>
      </div>
    </section>

    <section class="section section-blue" id="request-service" aria-labelledby="request-heading">
      <div class="container">
        <div class="section-header">
          <p class="section-eyebrow">Request Service</p>
          <h2 id="request-heading" class="section-title">Schedule a plumbing visit</h2>
          <p class="section-lead">
            Tell us about your plumbing need. You will receive a private reference code immediately
            to track confirmation and scheduling updates.
          </p>
        </div>

        <div class="request-layout">
          <div class="card request-form-card">
            <form id="service-request-form" action="/api/requests" method="POST" novalidate>
              <input type="hidden" name="formToken" id="req-form-token" value="${escapeHtml(formToken)}">

              <div class="visually-hidden" aria-hidden="true">
                <label for="req-company-url">Company website</label>
                <input type="text" id="req-company-url" name="companyUrl" tabindex="-1" autocomplete="off">
              </div>

              <div id="request-form-error-summary" class="alert alert-error" role="alert" tabindex="-1" hidden></div>

              <div class="form-grid">
                <div class="form-field">
                  <label for="req-name">Full name <span class="req-mark" aria-hidden="true">*</span></label>
                  <input type="text" id="req-name" name="name" autocomplete="name" required maxlength="120" aria-describedby="err-req-name">
                  <p id="err-req-name" class="field-error" hidden></p>
                </div>

                <div class="form-field">
                  <label for="req-email">Email address <span class="req-mark" aria-hidden="true">*</span></label>
                  <input type="email" id="req-email" name="email" autocomplete="email" inputmode="email" autocorrect="off" autocapitalize="none" spellcheck="false" required maxlength="160" aria-describedby="err-req-email">
                  <p id="err-req-email" class="field-error" hidden></p>
                </div>

                <div class="form-field">
                  <label for="req-phone">Phone number <span class="optional-label">(optional)</span></label>
                  <input type="tel" id="req-phone" name="phone" autocomplete="tel" inputmode="tel" maxlength="40" aria-describedby="err-req-phone">
                  <p id="err-req-phone" class="field-error" hidden></p>
                </div>

                <div class="form-field">
                  <label for="req-city-postal">City or postal code <span class="req-mark" aria-hidden="true">*</span></label>
                  <input type="text" id="req-city-postal" name="cityOrPostal" autocomplete="postal-code" required maxlength="120" aria-describedby="err-req-city-postal">
                  <p id="err-req-city-postal" class="field-error" hidden></p>
                </div>

                <div class="form-field">
                  <label for="req-service">Service needed <span class="req-mark" aria-hidden="true">*</span></label>
                  <select id="req-service" name="serviceName" required aria-describedby="err-req-service">
                    <option value="">Select a service...</option>
                    ${serviceSelectOptions}
                  </select>
                  <p id="err-req-service" class="field-error" hidden></p>
                </div>

                <div class="form-field">
                  <label for="req-urgency">Urgency <span class="req-mark" aria-hidden="true">*</span></label>
                  <select id="req-urgency" name="urgency" required aria-describedby="err-req-urgency">
                    <option value="Standard">Standard — Routine visit</option>
                    <option value="Urgent">Urgent — Active issue within 24–48 hours</option>
                    <option value="Emergency">Emergency — Immediate shut-off or active leak</option>
                  </select>
                  <p id="err-req-urgency" class="field-error" hidden></p>
                </div>

                <div class="form-field form-field-full">
                  <label for="req-preferred-date">Preferred date <span class="optional-label">(optional)</span></label>
                  <input type="date" id="req-preferred-date" name="preferredDate" aria-describedby="hint-req-preferred-date err-req-preferred-date">
                  <p id="hint-req-preferred-date" class="field-hint">
                    A preferred date is a request only until confirmed by our staff.
                  </p>
                  <p id="err-req-preferred-date" class="field-error" hidden></p>
                </div>

                <div class="form-field form-field-full">
                  <label for="req-description">Problem description <span class="req-mark" aria-hidden="true">*</span></label>
                  <textarea id="req-description" name="description" rows="4" required minlength="10" maxlength="2000" aria-describedby="err-req-description" placeholder="Describe the fixture, pipe, leak, or drain issue and any access notes..."></textarea>
                  <p id="err-req-description" class="field-error" hidden></p>
                </div>
              </div>

              <div class="form-actions">
                <button type="submit" id="req-submit-btn" class="btn btn-gold">Submit Service Request</button>
              </div>
            </form>

            <div id="request-success-panel" class="success-panel" role="status" aria-live="polite" tabindex="-1" hidden>
              <div class="success-panel-head">
                <span class="success-badge">${uiIconSvg('check')}</span>
                <div>
                  <h3>Service request received</h3>
                  <p>Save your unique reference code below to check your status and confirmed date.</p>
                </div>
              </div>
              <div class="reference-box">
                <div>
                  <span class="reference-label">Request Reference</span>
                  <strong id="created-reference-code" class="reference-code"></strong>
                </div>
                <div class="reference-actions">
                  <button type="button" id="copy-reference-btn" class="btn btn-navy-outline">
                    ${uiIconSvg('copy')}
                    <span>Copy Reference</span>
                  </button>
                  <button type="button" id="track-created-btn" class="btn btn-gold">Track Status</button>
                </div>
              </div>
              <p id="copy-feedback" class="copy-feedback" role="status" aria-live="polite"></p>
            </div>
          </div>

          <aside class="request-sidebar">
            <div class="card sidebar-card">
              <h3>What happens next</h3>
              <ol class="steps-list">
                <li><strong>1. Request logged:</strong> You receive a private reference code right away.</li>
                <li><strong>2. Staff review:</strong> Our team reviews your issue details and service area.</li>
                <li><strong>3. Confirmed date:</strong> Once scheduled, your confirmed date appears in the tracker.</li>
              </ol>
            </div>

            ${
              hasAnyDirectContact
                ? `<div class="card sidebar-card sidebar-contact-card">
                    <h3>Direct contact</h3>
                    <ul class="direct-contact-list">
                      ${
                        contact.phoneHref
                          ? `<li>
                              <a class="contact-link-row" href="${escapeHtml(contact.phoneHref)}">
                                <span class="contact-link-icon">${uiIconSvg('phone')}</span>
                                <span>
                                  <strong>Call ${escapeHtml(contact.phone)}</strong>
                                  <small>Tap to call directly</small>
                                </span>
                              </a>
                            </li>`
                          : ''
                      }
                      ${
                        contact.whatsappHref
                          ? `<li>
                              <a class="contact-link-row" href="${escapeHtml(contact.whatsappHref)}" target="_blank" rel="noopener noreferrer">
                                <span class="contact-link-icon">${uiIconSvg('whatsapp')}</span>
                                <span>
                                  <strong>WhatsApp Message</strong>
                                  <small>Opens chat with prefilled message</small>
                                </span>
                              </a>
                            </li>`
                          : ''
                      }
                      ${
                        contact.emailHref
                          ? `<li>
                              <a class="contact-link-row" href="${escapeHtml(contact.emailHref)}">
                                <span class="contact-link-icon">${uiIconSvg('mail')}</span>
                                <span>
                                  <strong>${escapeHtml(contact.email)}</strong>
                                  <small>Send an email inquiry</small>
                                </span>
                              </a>
                            </li>`
                          : ''
                      }
                      ${
                        contact.hours
                          ? `<li class="contact-meta-row">
                              <span class="contact-link-icon">${uiIconSvg('clock')}</span>
                              <span>
                                <strong>Business hours</strong>
                                <small>${escapeHtml(contact.hours)}</small>
                              </span>
                            </li>`
                          : ''
                      }
                      ${
                        contact.areaSummary
                          ? `<li class="contact-meta-row">
                              <span class="contact-link-icon">${uiIconSvg('pin')}</span>
                              <span>
                                <strong>Service area</strong>
                                <small>${escapeHtml(contact.areaSummary)}</small>
                              </span>
                            </li>`
                          : ''
                      }
                    </ul>
                  </div>`
                : ''
            }
          </aside>
        </div>
      </div>
    </section>

    <section class="section section-offwhite" id="track-request" aria-labelledby="track-heading">
      <div class="container">
        <div class="tracker-card card">
          <div class="tracker-copy">
            <p class="section-eyebrow">Track a Request</p>
            <h2 id="track-heading" class="section-title">Check your request status</h2>
            <p class="section-lead">
              Enter your unique request reference code to view only your current status and
              confirmed appointment date.
            </p>
          </div>
          <div class="tracker-controls">
            <search>
              <form id="tracker-form" class="tracker-form" novalidate>
                <div class="form-field">
                  <label for="tracker-ref">Request reference code</label>
                  <div class="coverage-input-row">
                    <input
                      type="text"
                      id="tracker-ref"
                      name="ref"
                      autocorrect="off"
                      autocapitalize="characters"
                      spellcheck="false"
                      placeholder="e.g., CV-8K4M-9X2P-7Q"
                      required
                    >
                    <button type="submit" class="btn btn-gold">Check Status</button>
                  </div>
                </div>
              </form>
            </search>
            <div id="tracker-result" class="status-banner" role="status" aria-live="polite" hidden></div>
          </div>
        </div>
      </div>
    </section>

    <section class="section section-white" id="faqs" aria-labelledby="faqs-heading">
      <div class="container faq-container">
        <div class="section-header">
          <p class="section-eyebrow">FAQs</p>
          <h2 id="faqs-heading" class="section-title">Frequently asked questions</h2>
        </div>
        <div class="accordion" aria-labelledby="faqs-heading">
          ${faqHtml}
        </div>
      </div>
    </section>
  `;
}
