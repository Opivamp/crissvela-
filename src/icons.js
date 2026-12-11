/**
 * Inline SVG icons kept clean, sharp, and accessible (decorative icons use aria-hidden="true").
 */

export function brandDropletSvg(className = 'brand-mark') {
  return `<svg class="${className}" viewBox="0 0 32 32" width="32" height="32" fill="none" aria-hidden="true">
    <path d="M16 3C16 3 6.5 13.7 6.5 20.2C6.5 25.6 10.75 29.5 16 29.5C21.25 29.5 25.5 25.6 25.5 20.2C25.5 13.7 16 3 16 3Z" fill="#F4BF4F"/>
    <path d="M12.5 20.5C12.5 22.9 14.1 24.7 16.4 25.1" stroke="#0B1B2B" stroke-width="2.2" stroke-linecap="round"/>
  </svg>`;
}

const SERVICE_ICON_PATHS = {
  leak: `<path d="M12 3s6.5 7.4 6.5 11.8a6.5 6.5 0 1 1-13 0C5.5 10.4 12 3 12 3Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9.5 15.2c0 1.6 1.1 2.9 2.7 3.3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`,
  drain: `<path d="M4 6h16M7 6v4a5 5 0 0 0 10 0V6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 15v6m-3-3h6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`,
  heater: `<rect x="6" y="3" width="12" height="18" rx="3" stroke="currentColor" stroke-width="1.8"/><path d="M12 15.5c1.5 0 2.5-1.1 2.5-2.4 0-1.6-1.4-2.8-2.5-4.1-1.1 1.3-2.5 2.5-2.5 4.1 0 1.3 1 2.4 2.5 2.4Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M9 6h6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`,
  fixture: `<path d="M5 12h9a3 3 0 0 1 3 3v1H5v-4Zm4-6h4m-2 0v6m6 4v2m-12 0v3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M17 19.5c0 .9-.7 1.5-1.5 1.5S14 20.4 14 19.5c0-.8 1.5-2.3 1.5-2.3s1.5 1.5 1.5 2.3Z" fill="currentColor"/>`,
  pipe: `<path d="M4 9h6v6H4V9Zm10-2h6v4h-3v6h3v4h-6V7Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M10 12h4" stroke="currentColor" stroke-width="1.8"/>`,
  commercial: `<path d="M4 20h16M6 20V5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v15m0-9h4a1 1 0 0 1 1 1v8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 8h2m-2 4h2m-2 4h2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`,
  wrench: `<path d="M14.7 6.3a4.5 4.5 0 0 0-5.4 6.9l-5 5a1.5 1.5 0 0 0 2.1 2.1l5-5a4.5 4.5 0 0 0 6.9-5.4l-2.6 2.6-2.1-.5-.5-2.1 2.6-2.6Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>`,
  shield: `<path d="M12 3 5 6v6c0 4.5 3 8.2 7 9.5 4-1.3 7-5 7-9.5V6l-7-3Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="m9.5 12.2 1.8 1.8 3.5-3.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
};

export function serviceIconSvg(iconKey = 'wrench') {
  const inner = SERVICE_ICON_PATHS[iconKey] || SERVICE_ICON_PATHS.wrench;
  return `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" aria-hidden="true">${inner}</svg>`;
}

export function uiIconSvg(name) {
  const map = {
    phone: `<path d="M6.6 10.8a15.2 15.2 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.24c1.1.36 2.3.56 3.6.56a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.6 21 3 13.4 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.56 3.56a1 1 0 0 1-.25 1.02L6.6 10.8Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>`,
    mail: `<rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" stroke-width="1.8"/><path d="m4 7 8 6 8-6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
    whatsapp: `<path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9.5 9.2c.2-.4.4-.4.7-.4h.5c.2 0 .4.1.5.4l.7 1.6c.1.2.1.4-.1.6l-.5.6a6.4 6.4 0 0 0 2.7 2.7l.6-.5c.2-.2.4-.2.6-.1l1.6.7c.3.1.4.3.4.5v.5c0 .3 0 .5-.4.7-.5.3-1.4.4-2.5 0a9.4 9.4 0 0 1-4.8-4.8c-.4-1.1-.3-2 0-2.5Z" fill="currentColor"/>`,
    clock: `<circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.8"/><path d="M12 7v5l3 2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
    pin: `<path d="M12 21s6.5-5.6 6.5-11a6.5 6.5 0 1 0-13 0c0 5.4 6.5 11 6.5 11Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="10" r="2.2" stroke="currentColor" stroke-width="1.8"/>`,
    search: `<circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="1.8"/><path d="m20 20-3.8-3.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`,
    calendar: `<rect x="3" y="5" width="18" height="16" rx="2" stroke="currentColor" stroke-width="1.8"/><path d="M16 3v4M8 3v4M3 10h18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`,
    copy: `<rect x="9" y="9" width="11" height="11" rx="2" stroke="currentColor" stroke-width="1.8"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" stroke="currentColor" stroke-width="1.8"/>`,
    menu: `<path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,
    arrowRight: `<path d="M5 12h14m-5-5 5 5-5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
    check: `<path d="m5 12.5 4.2 4.2L19 7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  };
  return `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" aria-hidden="true">${map[name] || ''}</svg>`;
}
