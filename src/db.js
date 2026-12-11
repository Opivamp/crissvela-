import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { generateRequestReference, sha256Hex } from './security.js';
import crypto from 'node:crypto';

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

export function createDatabase(dbPath) {
  const dir = path.dirname(dbPath);
  fs.mkdirSync(dir, { recursive: true });

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS services (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      icon TEXT NOT NULL DEFAULT 'wrench',
      sort_order INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS service_areas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      city TEXT NOT NULL DEFAULT '',
      region TEXT NOT NULL DEFAULT '',
      postal_codes TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS requests (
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
    );

    CREATE INDEX IF NOT EXISTS idx_requests_status ON requests(status);
    CREATE INDEX IF NOT EXISTS idx_requests_created_at ON requests(created_at DESC);

    CREATE TABLE IF NOT EXISTS staff_sessions (
      token_hash TEXT PRIMARY KEY,
      username TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );
  `);

  const now = new Date().toISOString();

  // Seed missing settings keys with blank defaults
  const insertSetting = db.prepare(
    'INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES (?, ?, ?)'
  );
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
    insertSetting.run(k, v, now);
  }

  // Seed default 6 services only on fresh DB
  const serviceCount = db.prepare('SELECT COUNT(*) AS count FROM services').get().count;
  if (serviceCount === 0) {
    const insertService = db.prepare(`
      INSERT INTO services (name, description, category, icon, sort_order, active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 1, ?, ?)
    `);
    for (const svc of DEFAULT_SERVICES) {
      insertService.run(svc.name, svc.description, svc.category, svc.icon, svc.sortOrder, now, now);
    }
  }

  function getSettings() {
    const rows = db.prepare('SELECT key, value FROM settings').all();
    const out = { ...DEFAULT_SETTINGS };
    for (const row of rows) {
      out[row.key] = row.value;
    }
    return out;
  }

  function updateSettings(updates) {
    const ts = new Date().toISOString();
    const stmt = db.prepare(`
      INSERT INTO settings (key, value, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `);
    for (const key of Object.keys(DEFAULT_SETTINGS)) {
      if (updates[key] !== undefined) {
        stmt.run(key, String(updates[key]), ts);
      }
    }
    return getSettings();
  }

  function listServices({ activeOnly = false } = {}) {
    const sql = activeOnly
      ? 'SELECT * FROM services WHERE active = 1 ORDER BY sort_order ASC, id ASC'
      : 'SELECT * FROM services ORDER BY sort_order ASC, id ASC';
    return db.prepare(sql).all().map(mapServiceRow);
  }

  function getServiceById(id) {
    const row = db.prepare('SELECT * FROM services WHERE id = ?').get(Number(id));
    return row ? mapServiceRow(row) : null;
  }

  function createService(data) {
    const ts = new Date().toISOString();
    const result = db
      .prepare(
        `INSERT INTO services (name, description, category, icon, sort_order, active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(data.name, data.description, data.category, data.icon, data.sortOrder, data.active ? 1 : 0, ts, ts);
    return getServiceById(result.lastInsertRowid);
  }

  function updateService(id, data) {
    const ts = new Date().toISOString();
    const result = db
      .prepare(
        `UPDATE services
         SET name = ?, description = ?, category = ?, icon = ?, sort_order = ?, active = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(
        data.name,
        data.description,
        data.category,
        data.icon,
        data.sortOrder,
        data.active ? 1 : 0,
        ts,
        Number(id)
      );
    if (result.changes === 0) return null;
    return getServiceById(id);
  }

  function deleteService(id) {
    const result = db.prepare('DELETE FROM services WHERE id = ?').run(Number(id));
    return result.changes > 0;
  }

  function listServiceAreas({ activeOnly = false } = {}) {
    const sql = activeOnly
      ? 'SELECT * FROM service_areas WHERE active = 1 ORDER BY city ASC, id ASC'
      : 'SELECT * FROM service_areas ORDER BY city ASC, id ASC';
    return db.prepare(sql).all().map(mapAreaRow);
  }

  function getServiceAreaById(id) {
    const row = db.prepare('SELECT * FROM service_areas WHERE id = ?').get(Number(id));
    return row ? mapAreaRow(row) : null;
  }

  function createServiceArea(data) {
    const ts = new Date().toISOString();
    const result = db
      .prepare(
        `INSERT INTO service_areas (city, region, postal_codes, notes, active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(data.city, data.region, data.postalCodes, data.notes, data.active ? 1 : 0, ts, ts);
    return getServiceAreaById(result.lastInsertRowid);
  }

  function updateServiceArea(id, data) {
    const ts = new Date().toISOString();
    const result = db
      .prepare(
        `UPDATE service_areas
         SET city = ?, region = ?, postal_codes = ?, notes = ?, active = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(
        data.city,
        data.region,
        data.postalCodes,
        data.notes,
        data.active ? 1 : 0,
        ts,
        Number(id)
      );
    if (result.changes === 0) return null;
    return getServiceAreaById(id);
  }

  function deleteServiceArea(id) {
    const result = db.prepare('DELETE FROM service_areas WHERE id = ?').run(Number(id));
    return result.changes > 0;
  }

  function lookupCoverage(rawQuery) {
    const query = String(rawQuery || '').trim();
    const activeAreas = listServiceAreas({ activeOnly: true });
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

  function createRequest(data) {
    const ts = new Date().toISOString();
    let referenceCode = generateRequestReference();
    for (let i = 0; i < 5; i++) {
      const existing = db
        .prepare('SELECT id FROM requests WHERE reference_code = ?')
        .get(referenceCode);
      if (!existing) break;
      referenceCode = generateRequestReference();
    }

    const result = db
      .prepare(
        `INSERT INTO requests (
          reference_code, name, email, phone, city_or_postal, service_name,
          urgency, preferred_date, confirmed_date, status, description, internal_notes,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', 'New', ?, '', ?, ?)`
      )
      .run(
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
        ts
      );

    return getRequestById(result.lastInsertRowid);
  }

  function getRequestById(id) {
    const row = db.prepare('SELECT * FROM requests WHERE id = ?').get(Number(id));
    return row ? mapRequestRow(row) : null;
  }

  function getPublicRequestStatus(rawRef) {
    const ref = String(rawRef || '').trim().toUpperCase();
    if (!ref) return null;
    const row = db
      .prepare('SELECT reference_code, status, confirmed_date FROM requests WHERE reference_code = ?')
      .get(ref);
    if (!row) return null;
    return {
      referenceCode: row.reference_code,
      status: row.status,
      confirmedDate: row.confirmed_date || null,
    };
  }

  function listRequests({ q = '', status = '', urgency = '' } = {}) {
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
    const rows = db
      .prepare(`SELECT * FROM requests ${whereClause} ORDER BY created_at DESC, id DESC`)
      .all(...params);
    return rows.map(mapRequestRow);
  }

  function getRequestCounts() {
    const row = db
      .prepare(
        `SELECT
          COUNT(*) AS total,
          COALESCE(SUM(CASE WHEN status = 'New' THEN 1 ELSE 0 END), 0) AS newCount,
          COALESCE(SUM(CASE WHEN status = 'In review' THEN 1 ELSE 0 END), 0) AS inReviewCount,
          COALESCE(SUM(CASE WHEN status = 'Scheduled' THEN 1 ELSE 0 END), 0) AS scheduledCount,
          COALESCE(SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END), 0) AS completedCount,
          COALESCE(SUM(CASE WHEN status = 'Closed' THEN 1 ELSE 0 END), 0) AS closedCount
         FROM requests`
      )
      .get();
    return {
      total: row.total,
      new: row.newCount,
      inReview: row.inReviewCount,
      scheduled: row.scheduledCount,
      completed: row.completedCount,
      closed: row.closedCount,
    };
  }

  function updateRequestAdmin(id, data) {
    const ts = new Date().toISOString();
    const result = db
      .prepare(
        `UPDATE requests
         SET status = ?, confirmed_date = ?, internal_notes = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(data.status, data.confirmedDate, data.internalNotes, ts, Number(id));
    if (result.changes === 0) return null;
    return getRequestById(id);
  }

  function createSession(username, ttlMs = 12 * 60 * 60 * 1000) {
    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = sha256Hex(rawToken);
    const nowMs = Date.now();
    const expiresAt = nowMs + ttlMs;
    db.prepare('DELETE FROM staff_sessions WHERE expires_at < ?').run(nowMs);
    db.prepare(
      'INSERT INTO staff_sessions (token_hash, username, expires_at, created_at) VALUES (?, ?, ?, ?)'
    ).run(tokenHash, username, expiresAt, nowMs);
    return { token: rawToken, expiresAt };
  }

  function getSession(rawToken) {
    if (!rawToken) return null;
    const tokenHash = sha256Hex(rawToken);
    const row = db.prepare('SELECT * FROM staff_sessions WHERE token_hash = ?').get(tokenHash);
    if (!row) return null;
    if (row.expires_at <= Date.now()) {
      db.prepare('DELETE FROM staff_sessions WHERE token_hash = ?').run(tokenHash);
      return null;
    }
    return { username: row.username, expiresAt: row.expires_at };
  }

  function deleteSession(rawToken) {
    if (!rawToken) return;
    db.prepare('DELETE FROM staff_sessions WHERE token_hash = ?').run(sha256Hex(rawToken));
  }

  function close() {
    db.close();
  }

  return {
    db,
    getSettings,
    updateSettings,
    listServices,
    getServiceById,
    createService,
    updateService,
    deleteService,
    listServiceAreas,
    getServiceAreaById,
    createServiceArea,
    updateServiceArea,
    deleteServiceArea,
    lookupCoverage,
    createRequest,
    getRequestById,
    getPublicRequestStatus,
    listRequests,
    getRequestCounts,
    updateRequestAdmin,
    createSession,
    getSession,
    deleteSession,
    close,
  };
}

function mapServiceRow(row) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    category: row.category,
    icon: row.icon,
    sortOrder: row.sort_order,
    active: Boolean(row.active),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapAreaRow(row) {
  return {
    id: row.id,
    city: row.city,
    region: row.region,
    postalCodes: row.postal_codes,
    notes: row.notes,
    active: Boolean(row.active),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapRequestRow(row) {
  return {
    id: row.id,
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
