// Responsive Navigation (ResizeObserver + Popover API)
function initResponsiveNav() {
  const header = document.getElementById('site-header');
  const inner = header?.querySelector('.header-inner');
  const menu = document.getElementById('site-menu');
  const menuButton = header?.querySelector('.menu-button');
  if (!header || !inner || !menu || !menuButton) return;

  // Polyfill fallback only when native Popover API is missing
  if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
    import('https://unpkg.com/@oddbird/popover-polyfill@0.7.0/dist/popover.min.js').catch(() => {});
  }

  let lastWideWidth = 0;

  function syncNavLayout() {
    const wasWide = header.classList.contains('is-wide');
    const currentWidth = header.clientWidth;

    if (!wasWide && currentWidth <= lastWideWidth && lastWideWidth > 0) {
      return;
    }

    const wasOpen = !wasWide && menu.matches(':popover-open');
    if (wasOpen) {
      try {
        menu.hidePopover();
      } catch {
        // ignore if unsupported
      }
    }

    header.classList.add('is-measuring');
    header.classList.add('is-wide');
    menu.removeAttribute('popover');

    const fitsInline = inner.scrollWidth <= inner.clientWidth + 1;

    if (fitsInline) {
      lastWideWidth = 0;
      menuButton.setAttribute('aria-expanded', 'false');
    } else {
      header.classList.remove('is-wide');
      menu.setAttribute('popover', 'auto');
      lastWideWidth = currentWidth;
      if (wasOpen) {
        try {
          menu.showPopover();
        } catch {
          // ignore
        }
      }
    }

    requestAnimationFrame(() => {
      header.classList.remove('is-measuring');
    });
  }

  menu.addEventListener('toggle', (event) => {
    const isOpen = event.newState === 'open';
    menuButton.setAttribute('aria-expanded', String(isOpen));
  });

  menu.addEventListener('click', (event) => {
    const link = event.target.closest('a');
    if (link && !header.classList.contains('is-wide') && menu.matches(':popover-open')) {
      try {
        menu.hidePopover();
      } catch {
        // ignore
      }
    }
  });

  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => syncNavLayout());
    ro.observe(header);
  } else {
    window.addEventListener('resize', syncNavLayout);
  }

  syncNavLayout();
}

// Service Category Filter & Card Preselect
function initServicesSection() {
  const filterButtons = Array.from(document.querySelectorAll('.filter-btn'));
  const cards = Array.from(document.querySelectorAll('.service-card'));
  const statusEl = document.getElementById('services-filter-status');
  const serviceSelect = document.getElementById('req-service');
  const nameInput = document.getElementById('req-name');
  const requestSection = document.getElementById('request-service');

  function applyFilter(category) {
    let visibleCount = 0;
    for (const card of cards) {
      const match = category === 'All Services' || card.dataset.category === category;
      card.hidden = !match;
      if (match) visibleCount += 1;
    }
    for (const btn of filterButtons) {
      const active = btn.dataset.filter === category;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
    if (statusEl) {
      statusEl.textContent = `Showing ${visibleCount} service${visibleCount === 1 ? '' : 's'} for ${category}.`;
    }
  }

  for (const btn of filterButtons) {
    btn.addEventListener('click', () => {
      applyFilter(btn.dataset.filter || 'All Services');
    });
  }

  document.getElementById('services-grid')?.addEventListener('click', (event) => {
    const btn = event.target.closest('.select-service-btn');
    if (!btn || !serviceSelect) return;
    const svcName = btn.dataset.serviceName || '';
    if (svcName) {
      serviceSelect.value = svcName;
      clearFieldError(serviceSelect);
    }
    requestSection?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => {
      if (nameInput && !nameInput.value.trim()) {
        nameInput.focus({ preventScroll: true });
      } else {
        serviceSelect.focus({ preventScroll: true });
      }
    }, 300);
  });
}

// Coverage Lookup
function initCoverageChecker() {
  const form = document.getElementById('coverage-form');
  const input = document.getElementById('coverage-query');
  const resultEl = document.getElementById('coverage-result');
  if (!form || !input || !resultEl) return;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const q = input.value.trim();
    if (q.length < 2) {
      showBanner(resultEl, 'is-error', 'Please enter a city name or postal code (at least 2 characters).');
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return;
    }
    input.removeAttribute('aria-invalid');
    showBanner(resultEl, 'is-info', 'Checking service area coverage...');

    try {
      const res = await fetch(`/api/coverage?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (!res.ok) {
        showBanner(resultEl, 'is-error', data.error || 'Could not check coverage.');
        return;
      }
      if (data.covered) {
        showBanner(resultEl, 'is-success', data.message);
      } else {
        showBanner(resultEl, 'is-info', data.message);
      }
    } catch {
      showBanner(resultEl, 'is-error', 'Network error while checking coverage. Please try again.');
    }
  });
}

function showBanner(el, toneClass, message) {
  el.hidden = false;
  el.className = `status-banner ${toneClass}`;
  el.textContent = message;
}

function getErrorEl(field) {
  const id = field.id;
  return id ? document.getElementById(`err-${id}`) : null;
}

function setFieldError(field, message) {
  field.setAttribute('aria-invalid', 'true');
  const errEl = getErrorEl(field);
  if (errEl) {
    errEl.textContent = message;
    errEl.hidden = false;
  }
}

function clearFieldError(field) {
  field.removeAttribute('aria-invalid');
  const errEl = getErrorEl(field);
  if (errEl) {
    errEl.textContent = '';
    errEl.hidden = true;
  }
}

function validateClientField(field) {
  const name = field.name;
  const val = field.value.trim();
  if (name === 'name' && val.length < 2) {
    return 'Please enter your full name (at least 2 characters).';
  }
  if (name === 'email' && (!val || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val))) {
    return 'Please enter a valid email address.';
  }
  if (name === 'phone' && val) {
    const digits = val.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15) {
      return 'Phone number must contain 7 to 15 digits, or leave it blank.';
    }
  }
  if (name === 'cityOrPostal' && val.length < 2) {
    return 'Please enter your city or postal code.';
  }
  if (name === 'serviceName' && !val) {
    return 'Please select a plumbing service.';
  }
  if (name === 'description' && val.length < 10) {
    return 'Please describe the plumbing issue (at least 10 characters).';
  }
  return '';
}

// Service Request Form
function initRequestForm() {
  const form = document.getElementById('service-request-form');
  const summaryEl = document.getElementById('request-form-error-summary');
  const submitBtn = document.getElementById('req-submit-btn');
  const successPanel = document.getElementById('request-success-panel');
  const refCodeEl = document.getElementById('created-reference-code');
  const copyBtn = document.getElementById('copy-reference-btn');
  const copyFeedback = document.getElementById('copy-feedback');
  const trackBtn = document.getElementById('track-created-btn');
  const tokenInput = document.getElementById('req-form-token');
  if (!form) return;

  const fields = Array.from(form.querySelectorAll('input:not([type="hidden"]), select, textarea'));
  const editedFields = new Set();

  for (const field of fields) {
    if (field.name === 'companyUrl') continue;
    field.addEventListener('input', () => {
      editedFields.add(field.name);
      if (field.getAttribute('aria-invalid') === 'true') {
        const msg = validateClientField(field);
        if (!msg) clearFieldError(field);
      }
    });
    field.addEventListener('blur', () => {
      if (!editedFields.has(field.name) && !field.value.trim()) return;
      const msg = validateClientField(field);
      if (msg) setFieldError(field, msg);
      else clearFieldError(field);
    });
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (summaryEl) {
      summaryEl.hidden = true;
      summaryEl.textContent = '';
    }

    let firstInvalid = null;
    for (const field of fields) {
      if (field.name === 'companyUrl') continue;
      const msg = validateClientField(field);
      if (msg) {
        setFieldError(field, msg);
        if (!firstInvalid) firstInvalid = field;
      } else {
        clearFieldError(field);
      }
    }

    if (firstInvalid) {
      if (summaryEl) {
        summaryEl.textContent = 'Please correct the highlighted fields below.';
        summaryEl.hidden = false;
      }
      firstInvalid.focus();
      return;
    }

    const payload = {
      name: form.elements.name.value.trim(),
      email: form.elements.email.value.trim(),
      phone: form.elements.phone.value.trim(),
      cityOrPostal: form.elements.cityOrPostal.value.trim(),
      serviceName: form.elements.serviceName.value,
      urgency: form.elements.urgency.value,
      preferredDate: form.elements.preferredDate.value,
      description: form.elements.description.value.trim(),
      companyUrl: form.elements.companyUrl.value,
      formToken: form.elements.formToken.value,
    };

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Submitting...';
    }

    try {
      const res = await fetch('/api/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (data.newFormToken && tokenInput) {
        tokenInput.value = data.newFormToken;
      }

      if (!res.ok) {
        if (data.errors && typeof data.errors === 'object') {
          let firstField = null;
          for (const [key, msg] of Object.entries(data.errors)) {
            const target = form.elements[key];
            if (target) {
              setFieldError(target, msg);
              if (!firstField) firstField = target;
            }
          }
          if (firstField) firstField.focus();
        }
        if (summaryEl) {
          summaryEl.textContent = data.error || 'Could not submit your request.';
          summaryEl.hidden = false;
          if (!data.errors) summaryEl.focus();
        }
        return;
      }

      form.reset();
      editedFields.clear();
      if (data.newFormToken && tokenInput) {
        tokenInput.value = data.newFormToken;
      }
      if (refCodeEl) refCodeEl.textContent = data.referenceCode;
      if (copyFeedback) copyFeedback.textContent = '';
      if (successPanel) {
        successPanel.hidden = false;
        successPanel.focus();
      }
    } catch {
      if (summaryEl) {
        summaryEl.textContent = 'Network error while submitting your request. Please try again.';
        summaryEl.hidden = false;
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Submit Service Request';
      }
    }
  });

  copyBtn?.addEventListener('click', async () => {
    const code = refCodeEl?.textContent?.trim() || '';
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      if (copyFeedback) copyFeedback.textContent = `Copied ${code} to clipboard.`;
    } catch {
      const temp = document.createElement('textarea');
      temp.value = code;
      temp.setAttribute('readonly', '');
      temp.style.position = 'absolute';
      temp.style.left = '-9999px';
      document.body.appendChild(temp);
      temp.select();
      document.execCommand('copy');
      document.body.removeChild(temp);
      if (copyFeedback) copyFeedback.textContent = `Copied ${code} to clipboard.`;
    }
  });

  trackBtn?.addEventListener('click', () => {
    const code = refCodeEl?.textContent?.trim() || '';
    const trackerInput = document.getElementById('tracker-ref');
    const trackerForm = document.getElementById('tracker-form');
    const trackSection = document.getElementById('track-request');
    if (trackerInput && code) {
      trackerInput.value = code;
      trackSection?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      trackerForm?.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    }
  });
}

// Public Request Tracker
function initRequestTracker() {
  const form = document.getElementById('tracker-form');
  const input = document.getElementById('tracker-ref');
  const resultEl = document.getElementById('tracker-result');
  if (!form || !input || !resultEl) return;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const ref = input.value.trim().toUpperCase();
    if (ref.length < 4) {
      showBanner(resultEl, 'is-error', 'Please enter a valid request reference code.');
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return;
    }
    input.removeAttribute('aria-invalid');
    showBanner(resultEl, 'is-info', 'Looking up request status...');

    try {
      const res = await fetch(`/api/requests/lookup?ref=${encodeURIComponent(ref)}`);
      const data = await res.json();
      if (!res.ok || !data.found) {
        showBanner(resultEl, 'is-error', data.error || 'No request matched that reference code.');
        return;
      }

      resultEl.hidden = false;
      resultEl.className = 'status-banner is-success';
      resultEl.textContent = '';

      const title = document.createElement('strong');
      title.textContent = `Reference ${data.referenceCode}`;

      const grid = document.createElement('div');
      grid.className = 'tracker-status-grid';

      const statusBox = document.createElement('div');
      statusBox.className = 'tracker-meta-item';
      const statusLabel = document.createElement('span');
      statusLabel.textContent = 'Current Status';
      const statusValue = document.createElement('strong');
      statusValue.textContent = data.status;
      statusBox.append(statusLabel, statusValue);

      const dateBox = document.createElement('div');
      dateBox.className = 'tracker-meta-item';
      const dateLabel = document.createElement('span');
      dateLabel.textContent = 'Confirmed Appointment Date';
      const dateValue = document.createElement('strong');
      dateValue.textContent = data.confirmedDate ? data.confirmedDate : 'Pending staff confirmation';
      dateBox.append(dateLabel, dateValue);

      grid.append(statusBox, dateBox);
      resultEl.append(title, grid);
    } catch {
      showBanner(resultEl, 'is-error', 'Network error while looking up status. Please try again.');
    }
  });
}

initResponsiveNav();
initServicesSection();
initCoverageChecker();
initRequestForm();
initRequestTracker();
