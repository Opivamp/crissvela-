import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { generateRequestReference, sha256Hex } from './security.js';

const DEFAULT_SETTINGS = {
  phone: '',
  whatsapp: '',
  email: '',
  hours: '',
  serviceAreaLabel: '',
  streetAddress: '',
  locality: '',
  region: '',
  postalCode: '',
};

const DEFAULT_SERVICES = [
  {
    name: 'Leak Detection & Repair',
    description:
      'Targeted diagnostics to pinpoint hidden supply, fixture, and under-slab leaks and complete lasting repairs.',
    category: 'Repairs',
    icon: 'leak',
    sortOrder: 1,
  },
  {
    name: 'Drain Cleaning',
    description:
      'Thorough clearing of slow or clogged kitchen, bathroom, and main drain lines to restore steady flow.',
    category: 'Maintenance',
    icon: 'drain',
    sortOrder: 2,
  },
  {
    name: 'Water Heater Service',
    description:
      'Installation, replacement, diagnostics, and maintenance for standard tank and tankless water heaters.',
    category: 'Installations',
    icon: 'heater',
    sortOrder: 3,
  },
  {
    name: 'Fixture Installation',
    description:
      'Precision installation and replacement of faucets, sinks, toilets, disposals, and shut-off valves.',
    category: 'Installations',
    icon: 'fixture',
    sortOrder: 4,
  },
  {
    name: 'Pipe Repair',
    description:
      'Dependable repair and section replacement for damaged, corroded, or leaking copper, PEX, and PVC piping.',
    category: 'Repairs',
    icon: 'pipe',
    sortOrder: 5,
  },
  {
    name: 'Commercial Maintenance',
    description:
      'Scheduled preventative inspections, valve checks, and responsive plumbing support for commercial properties.',
    category: 'Maintenance',
    icon: 'commercial',
    sortOrder: 6,
  },
];

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS services (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    category TEXT NOT NULL,
    icon TEXT NOT NULL DEFAULT 'wrench',
    sort_order INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS service_areas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    city TEXT NOT NULL DEFAULT '',
    region TEXT NOT NULL DEFAULT '',
    postal_codes TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    reference_code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    city_or_postal TEXT NOT NULL,
    service_name TEXT NOT NULL,
    urgency TEXT NOT NULL DEFAULT 'Standard',
    preferred_date TEXT NOT NULL DEFAULT '',
    confirmed_date TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'New',
    description TEXT NOT NULL,
    internal_notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_requests_status ON requests(status)`,
  `CREATE INDEX IF NOT EXISTS idx_requests_created_at ON requests(created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS staff_sessions (
    token_hash TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  )`,
];

function createSqliteDriver(DatabaseSync, dbPath) {
  const dir = path.dirname(dbPath);
  fs.mkdirSync(dir, { recursive: true });

  const sqlite = new DatabaseSync(dbPath);
  sqlite.exec('PRAGMA journal_mode = WAL;');
  sqlite.exec('PRAGMA foreign_keys = ON;');

  return {
    kind: 'sqlite',
    async execBatch(statements) {
      for (const sql of statements) {
        sqlite.exec(sql);
      }
    },
    async get(sql, params = []) {
      return sqlite.prepare(sql).get(...params) ?? null;
    },
    async all(sql, params = []) {
      return sqlite.prepare(sql).all(...params);
    },
    async run(sql, params = []) {
      const res = sqlite.prepare(sql).run(...params);
      return {
        changes: res.changes ?? 0,
        lastInsertRowid: Number(res.lastInsertRowid ?? 0),
      };
    },
    async close() {
      sqlite.close();
    },
  };
}

function toHranaArg(value) {
  if (value === null || value === undefined) return { type: 'null' };
  if (typeof value === 'number') {
    if (Number.isInteger(value)) return { type: 'integer', value: String(value) };
    return { type: 'float', value };
  }
  if (typeof value === 'boolean') {
    return { type: 'integer', value: value ? '1' : '0' };
  }
  return { type: 'text', value: String(value) };
}

function fromHranaCell(cell) {
  if (!cell || cell.type === 'null') return null;
  if (cell.type === 'integer') return Number(cell.value);
  if (cell.type === 'float') return Number(cell.value);
  return cell.value;
}

function createTursoDriver(tursoUrl, authToken, fetchImpl = fetch) {
  const normalizedBase = tursoUrl
    .replace(/^libsql:\/\//i, 'https://')
    .replace(/\/+$/, '');
  const endpoint = `${normalizedBase}/v2/pipeline`;

  async function executePipeline(stmts) {
    const requests = stmts.map((item) => ({
      type: 'execute',
      stmt: {
        sql: item.sql,
        args: (item.params || []).map(toHranaArg),
      },
    }));
    requests.push({ type: 'close' });

    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${authToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ requests }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`Turso HTTP error ${response.status}: ${errText}`);
    }

    const payload = await response.json();
    const out = [];
    for (let i = 0; i < stmts.length; i++) {
      const resItem = payload.results?.[i];
      if (!resItem || resItem.type === 'error') {
        throw new Error(resItem?.error?.message || 'Turso SQL execution error');
      }
      const result = resItem.response.result;
      const cols = (result.cols || []).map((c) => c.name);
      const rows = (result.rows || []).map((row) => {
        const obj = {};
        for (let c = 0; c < cols.length; c++) {
          obj[cols[c]] = fromHranaCell(row[c]);
        }
        return obj;
      });
      out.push({
        rows,
        changes: result.affected_row_count ?? 0,
        lastInsertRowid: result.last_insert_rowid ? Number(result.last_insert_rowid) : 0,
      });
    }
    return out;
  }

  return {
    kind: 'turso',
    async execBatch(statements) {
      await executePipeline(statements.map((sql) => ({ sql, params: [] })));
    },
    async get(sql, params = []) {
      const [res] = await executePipeline([{ sql, params }]);
      return res.rows[0] ?? null;
    },
    async all(sql, params = []) {
      const [res] = await executePipeline([{ sql, params }]);
      return res.rows;
    },
    async run(sql, params = []) {
      const [res] = await executePipeline([{ sql, params }]);
      return { changes: res.changes, lastInsertRowid: res.lastInsertRowid };
    },
    async close() {
      // Stateless HTTP client
    },
  };
}

/**
 * Fallback JSON store used only if node:sqlite is unavailable (e.g. Node < 24 without Turso configured).
 */
function createJsonFallbackStore(filePath) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });

  function readState() {
    if (!fs.existsSync(filePath)) {
      const now = new Date().toISOString();
      const initial = {
        settings: { ...DEFAULT_SETTINGS },
        services: DEFAULT_SERVICES.map((s, idx) => ({
          id: idx + 1,
          ...s,
          active: true,
          createdAt: now,
          updatedAt: now,
        })),
        serviceAreas: [],
        requests: [],
        sessions: {},
        nextIds: { service: DEFAULT_SERVICES.length + 1, area: 1, request: 1 },
      };
      fs.writeFileSync(filePath, JSON.stringify(initial), 'utf8');
      return initial;
    }
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  }

  function writeState(state) {
    fs.writeFileSync(filePath, JSON.stringify(state), 'utf8');
  }

  readState();

  return {
    kind: 'json-fallback',
    async getSettings() {
      return { ...DEFAULT_SETTINGS, ...readState().settings };
    },
    async updateSettings(updates) {
      const state = readState();
      for (const k of Object.keys(DEFAULT_SETTINGS)) {
        if (updates[k] !== undefined) state.settings[k] = String(updates[k]);
      }
      writeState(state);
      return { ...DEFAULT_SETTINGS, ...state.settings };
    },
    async listServices({ activeOnly = false } = {}) {
      const list = readState().services.slice().sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
      return activeOnly ? list.filter((s) => s.active) : list;
    },
    async getServiceById(id) {
      return readState().services.find((s) => s.id === Number(id)) || null;
    },
    async createService(data) {
      const state = readState();
      const ts = new Date().toISOString();
      const svc = {
        id: state.nextIds.service++,
        name: data.name,
        description: data.description,
        category: data.category,
        icon: data.icon,
        sortOrder: data.sortOrder,
        active: Boolean(data.active),
        createdAt: ts,
        updatedAt: ts,
      };
      state.services.push(svc);
      writeState(state);
      return svc;
    },
    async updateService(id, data) {
      const state = readState();
      const idx = state.services.findIndex((s) => s.id === Number(id));
      if (idx === -1) return null;
      const updated = {
        ...state.services[idx],
        name: data.name,
        description: data.description,
        category: data.category,
        icon: data.icon,
        sortOrder: data.sortOrder,
        active: Boolean(data.active),
        updatedAt: new Date().toISOString(),
      };
      state.services[idx] = updated;
      writeState(state);
      return updated;
    },
    async deleteService(id) {
      const state = readState();
      const before = state.services.length;
      state.services = state.services.filter((s) => s.id !== Number(id));
      writeState(state);
      return state.services.length < before;
    },
    async listServiceAreas({ activeOnly = false } = {}) {
      const list = readState().serviceAreas.slice().sort((a, b) => a.city.localeCompare(b.city) || a.id - b.id);
      return activeOnly ? list.filter((a) => a.active) : list;
    },
    async getServiceAreaById(id) {
      return readState().serviceAreas.find((a) => a.id === Number(id)) || null;
    },
    async createServiceArea(data) {
      const state = readState();
      const ts = new Date().toISOString();
      const area = {
        id: state.nextIds.area++,
        city: data.city,
        region: data.region,
        postalCodes: data.postalCodes,
        notes: data.notes,
        active: Boolean(data.active),
        createdAt: ts,
        updatedAt: ts,
      };
      state.serviceAreas.push(area);
      writeState(state);
      return area;
    },
    async updateServiceArea(id, data) {
      const state = readState();
      const idx = state.serviceAreas.findIndex((a) => a.id === Number(id));
      if (idx === -1) return null;
      const updated = {
        ...state.serviceAreas[idx],
        city: data.city,
        region: data.region,
        postalCodes: data.postalCodes,
        notes: data.notes,
        active: Boolean(data.active),
        updatedAt: new Date().toISOString(),
      };
      state.serviceAreas[idx] = updated;
      writeState(state);
      return updated;
    },
    async deleteServiceArea(id) {
      const state = readState();
      const before = state.serviceAreas.length;
      state.serviceAreas = state.serviceAreas.filter((a) => a.id !== Number(id));
      writeState(state);
      return state.serviceAreas.length < before;
    },
    async lookupCoverage(rawQuery) {
      const activeAreas = await this.listServiceAreas({ activeOnly: true });
      return matchCoverage(rawQuery, activeAreas);
    },
    async createRequest(data) {
      const state = readState();
      const ts = new Date().toISOString();
      let referenceCode = generateRequestReference();
      for (let i = 0; i < 5; i++) {
        if (!state.requests.some((r) => r.referenceCode === referenceCode)) break;
        referenceCode = generateRequestReference();
      }
      const reqObj = {
        id: state.nextIds.request++,
        referenceCode,
        name: data.name,
        email: data.email,
        phone: data.phone,
        cityOrPostal: data.cityOrPostal,
        serviceName: data.serviceName,
        urgency: data.urgency,
        preferredDate: data.preferredDate,
        confirmedDate: '',
        status: 'New',
        description: data.description,
        internalNotes: '',
        createdAt: ts,
        updatedAt: ts,
      };
      state.requests.unshift(reqObj);
      writeState(state);
      return reqObj;
    },
    async getRequestById(id) {
      return readState().requests.find((r) => r.id === Number(id)) || null;
    },
    async getPublicRequestStatus(rawRef) {
      const ref = String(rawRef || '').trim().toUpperCase();
      if (!ref) return null;
      const found = readState().requests.find((r) => r.referenceCode === ref);
      if (!found) return null;
      return {
        referenceCode: found.referenceCode,
        status: found.status,
        confirmedDate: found.confirmedDate || null,
      };
    },
    async listRequests({ q = '', status = '', urgency = '' } = {}) {
      let list = readState().requests.slice();
      if (status && status !== 'All') list = list.filter((r) => r.status === status);
      if (urgency && urgency !== 'All') list = list.filter((r) => r.urgency === urgency);
      if (q && q.trim()) {
        const needle = q.trim().toLowerCase();
        list = list.filter((r) =>
          [r.referenceCode, r.name, r.email, r.phone, r.cityOrPostal, r.serviceName, r.description]
            .some((v) => String(v || '').toLowerCase().includes(needle))
        );
      }
      return list;
    },
    async getRequestCounts() {
      const list = readState().requests;
      return {
        total: list.length,
        new: list.filter((r) => r.status === 'New').length,
        inReview: list.filter((r) => r.status === 'In review').length,
        scheduled: list.filter((r) => r.status === 'Scheduled').length,
        completed: list.filter((r) => r.status === 'Completed').length,
        closed: list.filter((r) => r.status === 'Closed').length,
      };
    },
    async updateRequestAdmin(id, data) {
      const state = readState();
      const idx = state.requests.findIndex((r) => r.id === Number(id));
      if (idx === -1) return null;
      state.requests[idx] = {
        ...state.requests[idx],
        status: data.status,
        confirmedDate: data.confirmedDate,
        internalNotes: data.internalNotes,
        updatedAt: new Date().toISOString(),
      };
      writeState(state);
      return state.requests[idx];
    },
    async createSession(username, ttlMs = 12 * 60 * 60 * 1000) {
      const state = readState();
      const nowMs = Date.now();
      for (const [k, s] of Object.entries(state.sessions)) {
        if (s.expiresAt < nowMs) delete state.sessions[k];
      }
      const rawToken = crypto.randomBytes(32).toString('base64url');
      state.sessions[sha256Hex(rawToken)] = {
        username,
        expiresAt: nowMs + ttlMs,
        createdAt: nowMs,
      };
      writeState(state);
      return { token: rawToken, expiresAt: nowMs + ttlMs };
    },
    async getSession(rawToken) {
      if (!rawToken) return null;
      const state = readState();
      const hash = sha256Hex(rawToken);
      const sess = state.sessions[hash];
      if (!sess) return null;
      if (sess.expiresAt <= Date.now()) {
        delete state.sessions[hash];
        writeState(state);
        return null;
      }
      return { username: sess.username, expiresAt: sess.expiresAt };
    },
    async deleteSession(rawToken) {
      if (!rawToken) return;
      const state = readState();
      delete state.sessions[sha256Hex(rawToken)];
      writeState(state);
    },
    async close() {},
  };
}

function matchCoverage(rawQuery, activeAreas) {
  const query = String(rawQuery || '').trim();
  if (activeAreas.length === 0) {
    return {
      query,
      hasConfiguredAreas: false,
      covered: false,
      matches: [],
    };
  }

  const qLower = query.toLowerCase();
  const qUpper = query.toUpperCase().replace(/\s+/g, '');

  const matches = activeAreas.filter((area) => {
    const cityLower = area.city.trim().toLowerCase();
    const regionLower = area.region.trim().toLowerCase();
    const cityFull = regionLower ? `${cityLower}, ${regionLower}` : cityLower;

    const postalTokens = area.postalCodes
      .split(/[,\s;]+/)
      .map((p) => p.trim().toUpperCase())
      .filter(Boolean);

    const postalMatch = postalTokens.some((code) => {
      const cleanCode = code.replace(/\s+/g, '');
      return (
        cleanCode === qUpper ||
        (qUpper.length >= 3 && cleanCode.startsWith(qUpper)) ||
        (cleanCode.length >= 3 && qUpper.includes(cleanCode))
      );
    });

    const cityMatch =
      Boolean(cityLower) &&
      (cityLower === qLower ||
        cityFull === qLower ||
        (qLower.length >= 3 && (cityLower.includes(qLower) || qLower.includes(cityLower))));

    return postalMatch || cityMatch;
  });

  return {
    query,
    hasConfiguredAreas: true,
    covered: matches.length > 0,
    matches: matches.map((m) => ({
      city: m.city,
      region: m.region,
      postalCodes: m.postalCodes,
      notes: m.notes,
    })),
  };
}

export async function createDatabase(configOrPath) {
  const options =
    typeof configOrPath === 'string'
      ? { dbPath: configOrPath, tursoUrl: '', tursoAuthToken: '' }
      : configOrPath || {};

  let driver = null;

  if (options.tursoUrl && options.tursoAuthToken) {
    driver = createTursoDriver(options.tursoUrl, options.tursoAuthToken, options.fetchImpl);
  } else {
    try {
      const { DatabaseSync } = await import('node:sqlite');
      driver = createSqliteDriver(DatabaseSync, options.dbPath);
    } catch (err) {
      const jsonPath = options.dbPath.replace(/\.sqlite$/i, '.json');
      console.warn(
        `[CrissVela] node:sqlite unavailable (${err.code || err.message}). Falling back to JSON store at ${jsonPath}. Configure TURSO_DATABASE_URL & TURSO_AUTH_TOKEN for persistent serverless SQLite.`
      );
      return createJsonFallbackStore(jsonPath);
    }
  }

  await driver.execBatch(SCHEMA_STATEMENTS);

  const now = new Date().toISOString();
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
    await driver.run(
      'INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES (?, ?, ?)',
      [k, v, now]
    );
  }

  const serviceCountRow = await driver.get('SELECT COUNT(*) AS count FROM services');
  if (Number(serviceCountRow?.count || 0) === 0) {
    for (const svc of DEFAULT_SERVICES) {
      await driver.run(
        `INSERT INTO services (name, description, category, icon, sort_order, active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
        [svc.name, svc.description, svc.category, svc.icon, svc.sortOrder, now, now]
      );
    }
  }

  return {
    kind: driver.kind,

    async getSettings() {
      const rows = await driver.all('SELECT key, value FROM settings');
      const out = { ...DEFAULT_SETTINGS };
      for (const row of rows) {
        out[row.key] = row.value;
      }
      return out;
    },

    async updateSettings(updates) {
      const ts = new Date().toISOString();
      for (const key of Object.keys(DEFAULT_SETTINGS)) {
        if (updates[key] !== undefined) {
          await driver.run(
            `INSERT INTO settings (key, value, updated_at)
             VALUES (?, ?, ?)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
            [key, String(updates[key]), ts]
          );
        }
      }
      return this.getSettings();
    },

    async listServices({ activeOnly = false } = {}) {
      const sql = activeOnly
        ? 'SELECT * FROM services WHERE active = 1 ORDER BY sort_order ASC, id ASC'
        : 'SELECT * FROM services ORDER BY sort_order ASC, id ASC';
      const rows = await driver.all(sql);
      return rows.map(mapServiceRow);
    },

    async getServiceById(id) {
      const row = await driver.get('SELECT * FROM services WHERE id = ?', [Number(id)]);
      return row ? mapServiceRow(row) : null;
    },

    async createService(data) {
      const ts = new Date().toISOString();
      const result = await driver.run(
        `INSERT INTO services (name, description, category, icon, sort_order, active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [data.name, data.description, data.category, data.icon, data.sortOrder, data.active ? 1 : 0, ts, ts]
      );
      return this.getServiceById(result.lastInsertRowid);
    },

    async updateService(id, data) {
      const ts = new Date().toISOString();
      const result = await driver.run(
        `UPDATE services
         SET name = ?, description = ?, category = ?, icon = ?, sort_order = ?, active = ?, updated_at = ?
         WHERE id = ?`,
        [
          data.name,
          data.description,
          data.category,
          data.icon,
          data.sortOrder,
          data.active ? 1 : 0,
          ts,
          Number(id),
        ]
      );
      if (result.changes === 0) return null;
      return this.getServiceById(id);
    },

    async deleteService(id) {
      const result = await driver.run('DELETE FROM services WHERE id = ?', [Number(id)]);
      return result.changes > 0;
    },

    async listServiceAreas({ activeOnly = false } = {}) {
      const sql = activeOnly
        ? 'SELECT * FROM service_areas WHERE active = 1 ORDER BY city ASC, id ASC'
        : 'SELECT * FROM service_areas ORDER BY city ASC, id ASC';
      const rows = await driver.all(sql);
      return rows.map(mapAreaRow);
    },

    async getServiceAreaById(id) {
      const row = await driver.get('SELECT * FROM service_areas WHERE id = ?', [Number(id)]);
      return row ? mapAreaRow(row) : null;
    },

    async createServiceArea(data) {
      const ts = new Date().toISOString();
      const result = await driver.run(
        `INSERT INTO service_areas (city, region, postal_codes, notes, active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [data.city, data.region, data.postalCodes, data.notes, data.active ? 1 : 0, ts, ts]
      );
      return this.getServiceAreaById(result.lastInsertRowid);
    },

    async updateServiceArea(id, data) {
      const ts = new Date().toISOString();
      const result = await driver.run(
        `UPDATE service_areas
         SET city = ?, region = ?, postal_codes = ?, notes = ?, active = ?, updated_at = ?
         WHERE id = ?`,
        [
          data.city,
          data.region,
          data.postalCodes,
          data.notes,
          data.active ? 1 : 0,
          ts,
          Number(id),
        ]
      );
      if (result.changes === 0) return null;
      return this.getServiceAreaById(id);
    },

    async deleteServiceArea(id) {
      const result = await driver.run('DELETE FROM service_areas WHERE id = ?', [Number(id)]);
      return result.changes > 0;
    },

    async lookupCoverage(rawQuery) {
      const activeAreas = await this.listServiceAreas({ activeOnly: true });
      return matchCoverage(rawQuery, activeAreas);
    },

    async createRequest(data) {
      const ts = new Date().toISOString();
      let referenceCode = generateRequestReference();
      for (let i = 0; i < 5; i++) {
        const existing = await driver.get('SELECT id FROM requests WHERE reference_code = ?', [referenceCode]);
        if (!existing) break;
        referenceCode = generateRequestReference();
      }

      const result = await driver.run(
        `INSERT INTO requests (
          reference_code, name, email, phone, city_or_postal, service_name,
          urgency, preferred_date, confirmed_date, status, description, internal_notes,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', 'New', ?, '', ?, ?)`,
        [
          referenceCode,
          data.name,
          data.email,
          data.phone,
          data.cityOrPostal,
          data.serviceName,
          data.urgency,
          data.preferredDate,
          data.description,
          ts,
          ts,
        ]
      );

      return this.getRequestById(result.lastInsertRowid);
    },

    async getRequestById(id) {
      const row = await driver.get('SELECT * FROM requests WHERE id = ?', [Number(id)]);
      return row ? mapRequestRow(row) : null;
    },

    async getPublicRequestStatus(rawRef) {
      const ref = String(rawRef || '').trim().toUpperCase();
      if (!ref) return null;
      const row = await driver.get(
        'SELECT reference_code, status, confirmed_date FROM requests WHERE reference_code = ?',
        [ref]
      );
      if (!row) return null;
      return {
        referenceCode: row.reference_code,
        status: row.status,
        confirmedDate: row.confirmed_date || null,
      };
    },

    async listRequests({ q = '', status = '', urgency = '' } = {}) {
      const where = [];
      const params = [];

      if (status && status !== 'All') {
        where.push('status = ?');
        params.push(status);
      }
      if (urgency && urgency !== 'All') {
        where.push('urgency = ?');
        params.push(urgency);
      }
      if (q && q.trim()) {
        const term = `%${q.trim()}%`;
        where.push(
          '(reference_code LIKE ? OR name LIKE ? OR email LIKE ? OR phone LIKE ? OR city_or_postal LIKE ? OR service_name LIKE ? OR description LIKE ?)'
        );
        params.push(term, term, term, term, term, term, term);
      }

      const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
      const rows = await driver.all(
        `SELECT * FROM requests ${whereClause} ORDER BY created_at DESC, id DESC`,
        params
      );
      return rows.map(mapRequestRow);
    },

    async getRequestCounts() {
      const row = await driver.get(
        `SELECT
          COUNT(*) AS total,
          COALESCE(SUM(CASE WHEN status = 'New' THEN 1 ELSE 0 END), 0) AS newCount,
          COALESCE(SUM(CASE WHEN status = 'In review' THEN 1 ELSE 0 END), 0) AS inReviewCount,
          COALESCE(SUM(CASE WHEN status = 'Scheduled' THEN 1 ELSE 0 END), 0) AS scheduledCount,
          COALESCE(SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END), 0) AS completedCount,
          COALESCE(SUM(CASE WHEN status = 'Closed' THEN 1 ELSE 0 END), 0) AS closedCount
         FROM requests`
      );
      return {
        total: Number(row?.total || 0),
        new: Number(row?.newCount || 0),
        inReview: Number(row?.inReviewCount || 0),
        scheduled: Number(row?.scheduledCount || 0),
        completed: Number(row?.completedCount || 0),
        closed: Number(row?.closedCount || 0),
      };
    },

    async updateRequestAdmin(id, data) {
      const ts = new Date().toISOString();
      const result = await driver.run(
        `UPDATE requests
         SET status = ?, confirmed_date = ?, internal_notes = ?, updated_at = ?
         WHERE id = ?`,
        [data.status, data.confirmedDate, data.internalNotes, ts, Number(id)]
      );
      if (result.changes === 0) return null;
      return this.getRequestById(id);
    },

    async createSession(username, ttlMs = 12 * 60 * 60 * 1000) {
      const rawToken = crypto.randomBytes(32).toString('base64url');
      const tokenHash = sha256Hex(rawToken);
      const nowMs = Date.now();
      const expiresAt = nowMs + ttlMs;
      await driver.run('DELETE FROM staff_sessions WHERE expires_at < ?', [nowMs]);
      await driver.run(
        'INSERT INTO staff_sessions (token_hash, username, expires_at, created_at) VALUES (?, ?, ?, ?)',
        [tokenHash, username, expiresAt, nowMs]
      );
      return { token: rawToken, expiresAt };
    },

    async getSession(rawToken) {
      if (!rawToken) return null;
      const tokenHash = sha256Hex(rawToken);
      const row = await driver.get('SELECT * FROM staff_sessions WHERE token_hash = ?', [tokenHash]);
      if (!row) return null;
      if (Number(row.expires_at) <= Date.now()) {
        await driver.run('DELETE FROM staff_sessions WHERE token_hash = ?', [tokenHash]);
        return null;
      }
      return { username: row.username, expiresAt: Number(row.expires_at) };
    },

    async deleteSession(rawToken) {
      if (!rawToken) return;
      await driver.run('DELETE FROM staff_sessions WHERE token_hash = ?', [sha256Hex(rawToken)]);
    },

    async close() {
      await driver.close();
    },
  };
}

function mapServiceRow(row) {
  return {
    id: Number(row.id),
    name: row.name,
    description: row.description,
    category: row.category,
    icon: row.icon,
    sortOrder: Number(row.sort_order),
    active: Boolean(Number(row.active)),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapAreaRow(row) {
  return {
    id: Number(row.id),
    city: row.city,
    region: row.region,
    postalCodes: row.postal_codes,
    notes: row.notes,
    active: Boolean(Number(row.active)),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapRequestRow(row) {
  return {
    id: Number(row.id),
    referenceCode: row.reference_code,
    name: row.name,
    email: row.email,
    phone: row.phone,
    cityOrPostal: row.city_or_postal,
    serviceName: row.service_name,
    urgency: row.urgency,
    preferredDate: row.preferred_date,
    confirmedDate: row.confirmed_date,
    status: row.status,
    description: row.description,
    internalNotes: row.internal_notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
