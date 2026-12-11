import {
  escapeHtml,
  sanitizeEmailHref,
  sanitizePhoneHref,
  sanitizeWhatsAppHref,
} from '../security.js';
import { brandDropletSvg, uiIconSvg } from '../icons.js';

export function buildVerifiedContact(settings, serviceAreas = []) {
  const phone = (settings.phone || '').trim();
  const whatsapp = (settings.whatsapp || '').trim();
  const email = (settings.email || '').trim();
  const hours = (settings.hours || '').trim();
  const serviceAreaLabel = (settings.serviceAreaLabel || '').trim();

  const activeCities = serviceAreas
    .filter((a) => a.active && a.city)
    .map((a) => (a.region ? `${a.city}, ${a.region}` : a.city));

  const areaSummary =
    serviceAreaLabel || (activeCities.length > 0 ? activeCities.slice(0, 4).join(' · ') : '');

  return {
    phone,
    phoneHref: sanitizePhoneHref(phone),
    whatsapp,
    whatsappHref: sanitizeWhatsAppHref(
      whatsapp,
      'Hello CrissVela, I would like to ask about residential or commercial plumbing service.'
    ),
    email,
    emailHref: sanitizeEmailHref(email),
    hours,
    serviceAreaLabel,
    areaSummary,
    streetAddress: (settings.streetAddress || '').trim(),
    locality: (settings.locality || '').trim(),
    region: (settings.region || '').trim(),
    postalCode: (settings.postalCode || '').trim(),
  };
}

export function buildStructuredData({ siteUrl, settings, services, serviceAreas }) {
  const contact = buildVerifiedContact(settings, serviceAreas);
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Plumber',
    name: 'CrissVela',
    url: siteUrl,
    description:
      'Residential and commercial plumbing diagnostics, repairs, fixture and water heater installations, and preventative maintenance.',
  };

  if (contact.phone) {
    schema.telephone = contact.phone;
  }
  if (contact.email) {
    schema.email = contact.email;
  }
  if (contact.hours) {
    schema.openingHours = contact.hours;
  }

  const areaNames = [];
  if (contact.serviceAreaLabel) areaNames.push(contact.serviceAreaLabel);
  for (const area of serviceAreas) {
    if (area.active && area.city) {
      areaNames.push(area.region ? `${area.city}, ${area.region}` : area.city);
    }
  }
  if (areaNames.length > 0) {
    schema.areaServed = [...new Set(areaNames)].map((name) => ({
      '@type': 'Place',
      name,
    }));
  }

  if (contact.streetAddress || contact.locality || contact.region || contact.postalCode) {
    schema.address = {
      '@type': 'PostalAddress',
      ...(contact.streetAddress ? { streetAddress: contact.streetAddress } : {}),
      ...(contact.locality ? { addressLocality: contact.locality } : {}),
      ...(contact.region ? { addressRegion: contact.region } : {}),
      ...(contact.postalCode ? { postalCode: contact.postalCode } : {}),
    };
  }

  const activeServices = (services || []).filter((s) => s.active);
  if (activeServices.length > 0) {
    schema.hasOfferCatalog = {
      '@type': 'OfferCatalog',
      name: 'Plumbing Services',
      itemListElement: activeServices.map((s) => ({
        '@type': 'Offer',
        itemOffered: {
          '@type': 'Service',
          name: s.name,
          description: s.description,
          category: s.category,
        },
      })),
    };
  }

  return JSON.stringify(schema).replace(/</g, '\\u003c');
}

export function renderPublicLayout({
  title,
  description,
  canonicalUrl,
  settings,
  services = [],
  serviceAreas = [],
  currentPath = '/',
  bodyHtml,
  includeScripts = true,
}) {
  const contact = buildVerifiedContact(settings, serviceAreas);
  const jsonLd = buildStructuredData({
    siteUrl: canonicalUrl.replace(/\/$/, '') || canonicalUrl,
    settings,
    services,
    serviceAreas,
  });

  const hasContactStripItems = Boolean(
    contact.areaSummary || contact.hours || contact.phoneHref || contact.emailHref || contact.whatsappHref
  );

  const contactStripHtml = hasContactStripItems
    ? `<div class="top-strip" aria-label="Service coverage and business contact">
        <div class="container top-strip-inner">
          <div class="top-strip-meta">
            ${
              contact.areaSummary
                ? `<span class="strip-item">${uiIconSvg('pin')}<span>Serving ${escapeHtml(contact.areaSummary)}</span></span>`
                : ''
            }
            ${
              contact.hours
                ? `<span class="strip-item">${uiIconSvg('clock')}<span>${escapeHtml(contact.hours)}</span></span>`
                : ''
            }
          </div>
          <div class="top-strip-links">
            ${
              contact.phoneHref
                ? `<a class="strip-link" href="${escapeHtml(contact.phoneHref)}">${uiIconSvg('phone')}<span>${escapeHtml(contact.phone)}</span></a>`
                : ''
            }
            ${
              contact.whatsappHref
                ? `<a class="strip-link" href="${escapeHtml(contact.whatsappHref)}" target="_blank" rel="noopener noreferrer">${uiIconSvg('whatsapp')}<span>WhatsApp</span></a>`
                : ''
            }
            ${
              contact.emailHref
                ? `<a class="strip-link" href="${escapeHtml(contact.emailHref)}">${uiIconSvg('mail')}<span>${escapeHtml(contact.email)}</span></a>`
                : ''
            }
          </div>
        </div>
      </div>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/css/styles.css">
  <script type="application/ld+json">${jsonLd}</script>
</head>
<body>
  <a class="skip-link visually-hidden" href="#main-content">Skip to main content</a>
  ${contactStripHtml}
  <header class="site-header" id="site-header">
    <div class="container header-inner">
      <a class="site-logo" href="/" aria-label="CrissVela Home">
        ${brandDropletSvg('brand-mark')}
        <span class="brand-wordmark">CrissVela</span>
      </a>
      <nav class="site-nav" aria-label="Primary">
        <button
          class="menu-button"
          type="button"
          popovertarget="site-menu"
          popovertargetaction="toggle"
          aria-controls="site-menu"
          aria-expanded="false"
        >
          ${uiIconSvg('menu')}
          <span>Menu</span>
        </button>
        <ul id="site-menu" class="site-menu" popover="auto">
          <li><a href="/#top" ${currentPath === '/' ? 'aria-current="page"' : ''}>Home</a></li>
          <li><a href="/#services">Services</a></li>
          <li><a href="/#service-areas">Service Areas</a></li>
          <li><a href="/#faqs">FAQs</a></li>
          <li class="nav-cta-item">
            <a class="btn btn-gold nav-cta" href="/#request-service">Request Service</a>
          </li>
        </ul>
      </nav>
    </div>
  </header>

  <main id="main-content">
    ${bodyHtml}
  </main>

  <footer class="site-footer">
    <div class="container footer-grid">
      <div class="footer-brand">
        <a class="site-logo site-logo-light" href="/#top">
          ${brandDropletSvg('brand-mark')}
          <span class="brand-wordmark brand-wordmark-light">CrissVela</span>
        </a>
        <p class="footer-tagline">
          Residential and commercial plumbing repairs, installations, and preventative maintenance.
        </p>
      </div>

      <nav class="footer-nav" aria-label="Footer">
        <h2 class="footer-heading">Navigation</h2>
        <ul>
          <li><a href="/#top">Home</a></li>
          <li><a href="/#services">Services</a></li>
          <li><a href="/#service-areas">Service Areas</a></li>
          <li><a href="/#request-service">Request Service</a></li>
          <li><a href="/#track-request">Track Request</a></li>
          <li><a href="/#faqs">FAQs</a></li>
          <li><a href="/admin">Staff Portal</a></li>
        </ul>
      </nav>

      <div class="footer-contact">
        <h2 class="footer-heading">Contact &amp; Hours</h2>
        ${
          contact.phoneHref || contact.whatsappHref || contact.emailHref || contact.hours || contact.areaSummary
            ? `<ul class="footer-contact-list">
                ${
                  contact.phoneHref
                    ? `<li><a href="${escapeHtml(contact.phoneHref)}">${uiIconSvg('phone')}<span>${escapeHtml(contact.phone)}</span></a></li>`
                    : ''
                }
                ${
                  contact.whatsappHref
                    ? `<li><a href="${escapeHtml(contact.whatsappHref)}" target="_blank" rel="noopener noreferrer">${uiIconSvg('whatsapp')}<span>Message on WhatsApp</span></a></li>`
                    : ''
                }
                ${
                  contact.emailHref
                    ? `<li><a href="${escapeHtml(contact.emailHref)}">${uiIconSvg('mail')}<span>${escapeHtml(contact.email)}</span></a></li>`
                    : ''
                }
                ${
                  contact.hours
                    ? `<li class="footer-meta-item">${uiIconSvg('clock')}<span>${escapeHtml(contact.hours)}</span></li>`
                    : ''
                }
                ${
                  contact.areaSummary
                    ? `<li class="footer-meta-item">${uiIconSvg('pin')}<span>${escapeHtml(contact.areaSummary)}</span></li>`
                    : ''
                }
              </ul>`
            : `<p class="footer-empty">Submit a service request online anytime and our team will follow up directly.</p>`
        }
      </div>
    </div>
    <div class="container footer-bottom">
      <p>&copy; ${new Date().getFullYear()} CrissVela Plumbing. All rights reserved.</p>
      <p><a href="/sitemap.xml">Sitemap</a></p>
    </div>
  </footer>

  ${includeScripts ? '<script type="module" src="/js/main.js"></script>' : ''}
</body>
</html>`;
}
