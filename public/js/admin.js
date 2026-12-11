const initialDataEl = document.getElementById('admin-initial-data');
const state = initialDataEl
  ? JSON.parse(initialDataEl.textContent || '{}')
  : { requests: [], services: [], serviceAreas: [], settings: {}, counts: {} };

const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
const toastEl = document.getElementById('admin-toast');

function showToast(tone, message) {
  if (!toastEl) return;
  toastEl.hidden = false;
  toastEl.className = `status-banner ${tone}`;
  toastEl.textContent = message;
}

async function apiRequest(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrfToken,
      ...(options.headers || {}),
    },
  });
  if (res.status === 401) {
    window.location.href = '/admin/login';
    throw new Error('Authentication required');
  }
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Request failed');
  }
  return data;
}

// Tabs
function initTabs() {
  const buttons = Array.from(document.querySelectorAll('.admin-tab-btn'));
  const panels = Array.from(document.querySelectorAll('.admin-tab-panel'));

  for (const btn of buttons) {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      for (const b of buttons) {
        const active = b.dataset.tab === target;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      }
      for (const p of panels) {
        p.hidden = p.id !== `tab-${target}`;
      }
    });
  }
}

function updateCounts(counts) {
  if (!counts) return;
  const map = {
    'count-total': counts.total,
    'count-new': counts.new,
    'count-scheduled': counts.scheduled,
    'count-completed': counts.completed,
  };
  for (const [id, val] of Object.entries(map)) {
    const el = document.getElementById(id);
    if (el && val !== undefined) el.textContent = String(val);
  }
}

function makeTextEl(tag, text, className = '') {
  const el = document.createElement(tag);
  if (className) el.className = className;
  el.textContent = text;
  return el;
}

// Request Inbox
function renderRequestsTable() {
  const tbody = document.getElementById('requests-tbody');
  if (!tbody) return;
  tbody.textContent = '';

  if (!state.requests || state.requests.length === 0) {
    const tr = document.createElement('tr');
    const td = makeTextEl('td', 'No service requests match the current filter.', 'empty-cell');
    td.colSpan = 7;
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }

  for (const req of state.requests) {
    const tr = document.createElement('tr');

    const refTd = document.createElement('td');
    refTd.appendChild(makeTextEl('strong', req.referenceCode));
    refTd.appendChild(document.createElement('br'));
    refTd.appendChild(makeTextEl('small', req.createdAt.slice(0, 10)));

    const custTd = document.createElement('td');
    custTd.appendChild(makeTextEl('strong', req.name));
    custTd.appendChild(document.createElement('br'));
    custTd.appendChild(makeTextEl('small', req.email));
    if (req.phone) {
      custTd.appendChild(document.createElement('br'));
      custTd.appendChild(makeTextEl('small', req.phone));
    }

    const svcTd = document.createElement('td');
    svcTd.appendChild(makeTextEl('div', req.serviceName));
    svcTd.appendChild(makeTextEl('small', `Urgency: ${req.urgency}`));

    const locTd = makeTextEl('td', req.cityOrPostal);

    const dateTd = document.createElement('td');
    dateTd.appendChild(
      makeTextEl('div', `Preferred: ${req.preferredDate || 'None'}`)
    );
    dateTd.appendChild(
      makeTextEl('strong', `Confirmed: ${req.confirmedDate || 'Not set'}`)
    );

    const statusTd = document.createElement('td');
    statusTd.appendChild(
      makeTextEl('span', req.status, `status-pill status-pill-${req.status.replace(/\s+/g, '')}`)
    );

    const actionTd = document.createElement('td');
    const editBtn = makeTextEl('button', 'Manage', 'btn btn-navy-outline btn-sm');
    editBtn.type = 'button';
    editBtn.addEventListener('click', () => openRequestModal(req));
    actionTd.appendChild(editBtn);

    tr.append(refTd, custTd, svcTd, locTd, dateTd, statusTd, actionTd);
    tbody.appendChild(tr);
  }
}

async function fetchFilteredRequests() {
  const q = document.getElementById('inbox-search')?.value || '';
  const status = document.getElementById('inbox-status')?.value || 'All';
  const urgency = document.getElementById('inbox-urgency')?.value || 'All';

  const params = new URLSearchParams({ q, status, urgency });
  const data = await apiRequest(`/api/admin/requests?${params.toString()}`, { method: 'GET' });
  state.requests = data.requests;
  state.counts = data.counts;
  updateCounts(data.counts);
  renderRequestsTable();
}

function initInbox() {
  const filterForm = document.getElementById('inbox-filter-form');
  const exportBtn = document.getElementById('export-csv-btn');

  filterForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      await fetchFilteredRequests();
    } catch (err) {
      showToast('is-error', err.message);
    }
  });

  document.getElementById('inbox-status')?.addEventListener('change', () => {
    fetchFilteredRequests().catch((err) => showToast('is-error', err.message));
  });

  document.getElementById('inbox-urgency')?.addEventListener('change', () => {
    fetchFilteredRequests().catch((err) => showToast('is-error', err.message));
  });

  exportBtn?.addEventListener('click', () => {
    const q = document.getElementById('inbox-search')?.value || '';
    const status = document.getElementById('inbox-status')?.value || 'All';
    const urgency = document.getElementById('inbox-urgency')?.value || 'All';
    const params = new URLSearchParams({ q, status, urgency });
    window.location.href = `/api/admin/requests/export?${params.toString()}`;
  });

  renderRequestsTable();
}

// Request Modal
function openRequestModal(req) {
  const dialog = document.getElementById('request-modal');
  const detailsEl = document.getElementById('modal-req-details');
  const idInput = document.getElementById('modal-req-id');
  const statusSelect = document.getElementById('modal-req-status');
  const confirmedInput = document.getElementById('modal-req-confirmed');
  const notesInput = document.getElementById('modal-req-notes');
  const titleEl = document.getElementById('modal-req-title');
  if (!dialog || !detailsEl) return;

  titleEl.textContent = `Manage ${req.referenceCode}`;
  idInput.value = String(req.id);
  statusSelect.value = req.status;
  confirmedInput.value = req.confirmedDate || '';
  notesInput.value = req.internalNotes || '';

  detailsEl.textContent = '';
  const items = [
    ['Customer', req.name],
    ['Email', req.email],
    ['Phone', req.phone || 'Not provided'],
    ['City / Postal', req.cityOrPostal],
    ['Service', req.serviceName],
    ['Urgency', req.urgency],
    ['Requested Preferred Date', req.preferredDate || 'None requested'],
    ['Submitted At', req.createdAt],
    ['Problem Description', req.description, true],
  ];

  for (const [label, val, full] of items) {
    const box = document.createElement('div');
    box.className = full ? 'modal-detail-item modal-detail-full' : 'modal-detail-item';
    box.appendChild(makeTextEl('strong', label));
    box.appendChild(makeTextEl('span', val));
    detailsEl.appendChild(box);
  }

  dialog.showModal();
}

function initModal() {
  const dialog = document.getElementById('request-modal');
  const closeBtn = document.getElementById('modal-close-btn');
  const form = document.getElementById('modal-req-form');

  closeBtn?.addEventListener('click', () => dialog?.close());

  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const id = document.getElementById('modal-req-id').value;
    const payload = {
      status: document.getElementById('modal-req-status').value,
      confirmedDate: document.getElementById('modal-req-confirmed').value,
      internalNotes: document.getElementById('modal-req-notes').value,
    };

    try {
      const data = await apiRequest(`/api/admin/requests/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      updateCounts(data.counts);
      await fetchFilteredRequests();
      dialog?.close();
      showToast('is-success', `Updated request ${data.request.referenceCode}.`);
    } catch (err) {
      showToast('is-error', err.message);
    }
  });
}

// Settings Form
function initSettings() {
  const form = document.getElementById('settings-form');
  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const payload = {
      phone: form.elements.phone.value.trim(),
      whatsapp: form.elements.whatsapp.value.trim(),
      email: form.elements.email.value.trim(),
      hours: form.elements.hours.value.trim(),
      serviceAreaLabel: form.elements.serviceAreaLabel.value.trim(),
      streetAddress: form.elements.streetAddress.value.trim(),
      locality: form.elements.locality.value.trim(),
      region: form.elements.region.value.trim(),
      postalCode: form.elements.postalCode.value.trim(),
    };

    try {
      const data = await apiRequest('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      state.settings = data.settings;
      showToast('is-success', 'Business settings saved. Public links and metadata are updated.');
    } catch (err) {
      showToast('is-error', err.message);
    }
  });
}

// Service Areas Manager
function renderAreasList() {
  const listEl = document.getElementById('areas-list');
  if (!listEl) return;
  listEl.textContent = '';

  if (!state.serviceAreas || state.serviceAreas.length === 0) {
    listEl.appendChild(
      makeTextEl('p', 'No cities or postal codes configured yet. Add one using the form.', 'muted-note')
    );
    return;
  }

  for (const area of state.serviceAreas) {
    const row = document.createElement('div');
    row.className = 'admin-list-row';

    const info = document.createElement('div');
    const titleText = area.region ? `${area.city}, ${area.region}` : area.city || 'Postal Zone';
    info.appendChild(makeTextEl('h4', `${titleText}${area.active ? '' : ' (Inactive)'}`));
    if (area.postalCodes) {
      info.appendChild(makeTextEl('p', `Postal codes: ${area.postalCodes}`));
    }
    if (area.notes) {
      info.appendChild(makeTextEl('p', area.notes));
    }

    const actions = document.createElement('div');
    actions.className = 'inline-actions';

    const editBtn = makeTextEl('button', 'Edit', 'btn btn-navy-outline btn-sm');
    editBtn.type = 'button';
    editBtn.addEventListener('click', () => {
      document.getElementById('area-id').value = String(area.id);
      document.getElementById('area-city').value = area.city;
      document.getElementById('area-region').value = area.region;
      document.getElementById('area-postals').value = area.postalCodes;
      document.getElementById('area-notes').value = area.notes;
      document.getElementById('area-active').checked = Boolean(area.active);
      document.getElementById('area-reset-btn').hidden = false;
    });

    const delBtn = makeTextEl('button', 'Delete', 'btn btn-navy-outline btn-sm');
    delBtn.type = 'button';
    delBtn.addEventListener('click', async () => {
      try {
        const data = await apiRequest(`/api/admin/areas/${area.id}`, { method: 'DELETE' });
        state.serviceAreas = data.areas;
        renderAreasList();
        showToast('is-success', 'Service area deleted.');
      } catch (err) {
        showToast('is-error', err.message);
      }
    });

    actions.append(editBtn, delBtn);
    row.append(info, actions);
    listEl.appendChild(row);
  }
}

function initAreas() {
  const form = document.getElementById('area-form');
  const resetBtn = document.getElementById('area-reset-btn');

  function resetAreaForm() {
    form.reset();
    document.getElementById('area-id').value = '';
    document.getElementById('area-active').checked = true;
    resetBtn.hidden = true;
  }

  resetBtn?.addEventListener('click', resetAreaForm);

  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const id = document.getElementById('area-id').value;
    const payload = {
      city: document.getElementById('area-city').value.trim(),
      region: document.getElementById('area-region').value.trim(),
      postalCodes: document.getElementById('area-postals').value.trim(),
      notes: document.getElementById('area-notes').value.trim(),
      active: document.getElementById('area-active').checked,
    };

    try {
      const data = await apiRequest(id ? `/api/admin/areas/${id}` : '/api/admin/areas', {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      });
      state.serviceAreas = data.areas;
      renderAreasList();
      resetAreaForm();
      showToast('is-success', 'Service area saved.');
    } catch (err) {
      showToast('is-error', err.message);
    }
  });

  renderAreasList();
}

// Services Manager
function renderServicesAdminList() {
  const listEl = document.getElementById('services-admin-list');
  if (!listEl) return;
  listEl.textContent = '';

  for (const svc of state.services) {
    const row = document.createElement('div');
    row.className = 'admin-list-row';

    const info = document.createElement('div');
    info.appendChild(
      makeTextEl(
        'h4',
        `${svc.name} (${svc.category}, icon: ${svc.icon})${svc.active ? '' : ' [Hidden]'}`
      )
    );
    info.appendChild(makeTextEl('p', svc.description));

    const actions = document.createElement('div');
    actions.className = 'inline-actions';

    const editBtn = makeTextEl('button', 'Edit', 'btn btn-navy-outline btn-sm');
    editBtn.type = 'button';
    editBtn.addEventListener('click', () => {
      document.getElementById('svc-id').value = String(svc.id);
      document.getElementById('svc-name').value = svc.name;
      document.getElementById('svc-category').value = svc.category;
      document.getElementById('svc-icon').value = svc.icon;
      document.getElementById('svc-order').value = String(svc.sortOrder);
      document.getElementById('svc-desc').value = svc.description;
      document.getElementById('svc-active').checked = Boolean(svc.active);
      document.getElementById('svc-reset-btn').hidden = false;
    });

    const delBtn = makeTextEl('button', 'Delete', 'btn btn-navy-outline btn-sm');
    delBtn.type = 'button';
    delBtn.addEventListener('click', async () => {
      try {
        const data = await apiRequest(`/api/admin/services/${svc.id}`, { method: 'DELETE' });
        state.services = data.services;
        renderServicesAdminList();
        showToast('is-success', 'Service removed.');
      } catch (err) {
        showToast('is-error', err.message);
      }
    });

    actions.append(editBtn, delBtn);
    row.append(info, actions);
    listEl.appendChild(row);
  }
}

function initServicesManager() {
  const form = document.getElementById('service-form');
  const resetBtn = document.getElementById('svc-reset-btn');

  function resetSvcForm() {
    form.reset();
    document.getElementById('svc-id').value = '';
    document.getElementById('svc-order').value = '1';
    document.getElementById('svc-active').checked = true;
    resetBtn.hidden = true;
  }

  resetBtn?.addEventListener('click', resetSvcForm);

  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const id = document.getElementById('svc-id').value;
    const payload = {
      name: document.getElementById('svc-name').value.trim(),
      category: document.getElementById('svc-category').value,
      icon: document.getElementById('svc-icon').value,
      sortOrder: Number(document.getElementById('svc-order').value || 0),
      description: document.getElementById('svc-desc').value.trim(),
      active: document.getElementById('svc-active').checked,
    };

    try {
      const data = await apiRequest(id ? `/api/admin/services/${id}` : '/api/admin/services', {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      });
      state.services = data.services;
      renderServicesAdminList();
      resetSvcForm();
      showToast('is-success', 'Service catalog updated.');
    } catch (err) {
      showToast('is-error', err.message);
    }
  });

  renderServicesAdminList();
}

initTabs();
initInbox();
initModal();
initSettings();
initAreas();
initServicesManager();
