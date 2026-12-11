import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createCsrfToken,
  createFormToken,
  escapeCsvCell,
  escapeXml,
  isAuthConfigured,
  parseCookies,
  RateLimiter,
  verifyCsrfToken,
  verifyFormToken,
  verifyStaffCredentials,
} from './security.js';
import {
  validateAdminRequestUpdate,
  validateServiceAreaInput,
  validateServiceInput,
  validateServiceRequestInput,
  validateSettingsInput,
} from './validation.js';
import { renderPublicLayout } from './views/layout.js';
import { renderHomePage } from './views/home.js';
import { renderAdminLogin } from './views/adminLogin.js';
import { renderAdminDashboard } from './views/adminDashboard.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '../public');
const SESSION_COOKIE_NAME = 'crissvela_session';

const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
};

export function createAppHandler({ db, config }) {
  const submitLimiter = new RateLimiter(15 * 60 * 1000, 15);
  const lookupLimiter = new RateLimiter(5 * 60 * 1000, 60);
  const loginLimiter = new RateLimiter(15 * 60 * 1000, 12);

  function getClientIp(req) {
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim()) {
      return forwarded.split(',')[0].trim();
    }
    return req.socket?.remoteAddress || 'unknown';
  }

  function getBaseUrl(req) {
    const host = req.headers.host;
    if (host) {
      const proto = req.headers['x-forwarded-proto'] === 'https' ? 'https' : (config.isVercel ? 'https' : 'http');
      if (!config.siteUrl || config.siteUrl === 'http://localhost:3000') {
        return `${proto}://${host}`;
      }
    }
    return config.siteUrl || `http://localhost:${config.port}`;
  }

  function isHttpsRequest(req) {
    return Boolean(req.socket?.encrypted || req.headers['x-forwarded-proto'] === 'https');
  }

  function sendHeaders(res, status, headers = {}) {
    res.writeHead(status, {
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      ...headers,
    });
  }

  function sendHtml(res, status, html, extraHeaders = {}) {
    sendHeaders(res, status, {
      'Content-Type': 'text/html; charset=utf-8',
      ...extraHeaders,
    });
    res.end(html);
  }

  function sendJson(res, status, data, extraHeaders = {}) {
    sendHeaders(res, status, {
      'Content-Type': 'application/json; charset=utf-8',
      ...extraHeaders,
    });
    res.end(JSON.stringify(data));
  }

  function redirect(res, location, extraHeaders = {}) {
    sendHeaders(res, 302, {
      Location: location,
      ...extraHeaders,
    });
    res.end();
  }

  function parseRawBody(raw, contentType) {
    if (!raw) return {};
    if (contentType === 'application/json') {
      try {
        return JSON.parse(raw);
      } catch {
        throw new Error('INVALID_JSON');
      }
    }
    if (contentType === 'application/x-www-form-urlencoded') {
      const params = new URLSearchParams(raw);
      const obj = {};
      for (const [k, v] of params.entries()) {
        obj[k] = v;
      }
      return obj;
    }
    return { raw };
  }

  async function readBody(req, maxBytes = 1024 * 64) {
    const contentType = (req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();

    if (req.body !== undefined) {
      if (typeof req.body === 'string') {
        return parseRawBody(req.body, contentType);
      }
      if (Buffer.isBuffer(req.body)) {
        return parseRawBody(req.body.toString('utf8'), contentType);
      }
      if (typeof req.body === 'object' && req.body !== null) {
        return req.body;
      }
    }

    return new Promise((resolve, reject) => {
      const chunks = [];
      let size = 0;
      req.on('data', (chunk) => {
        size += chunk.length;
        if (size > maxBytes) {
          reject(new Error('PAYLOAD_TOO_LARGE'));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf8');
        try {
          resolve(parseRawBody(raw, contentType));
        } catch (err) {
          reject(err);
        }
      });
      req.on('error', reject);
    });
  }

  async function getAuthenticatedSession(req) {
    const cookies = parseCookies(req);
    const token = cookies[SESSION_COOKIE_NAME];
    if (!token) return null;
    const session = await db.getSession(token);
    if (!session) return null;
    return { token, username: session.username, expiresAt: session.expiresAt };
  }

  async function requireAdminApi(req, res) {
    const session = await getAuthenticatedSession(req);
    if (!session) {
      sendJson(res, 401, { error: 'Authentication required.' }, { 'Cache-Control': 'no-store' });
      return null;
    }
    return session;
  }

  function requireAdminCsrf(req, res, session, body = {}) {
    const token = req.headers['x-csrf-token'] || body._csrf || '';
    if (!verifyCsrfToken(session.token, String(token), config.sessionSecret)) {
      sendJson(res, 403, { error: 'Invalid CSRF token. Please refresh the dashboard.' }, { 'Cache-Control': 'no-store' });
      return false;
    }
    return true;
  }

  function serveStaticFile(req, res, pathname) {
    const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
    const fullPath = path.join(PUBLIC_DIR, safePath);
    if (!fullPath.startsWith(PUBLIC_DIR)) {
      sendJson(res, 403, { error: 'Forbidden' });
      return true;
    }
    if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
      return false;
    }
    const ext = path.extname(fullPath).toLowerCase();
    const mime = MIME_TYPES[ext] || 'application/octet-stream';
    const content = fs.readFileSync(fullPath);
    sendHeaders(res, 200, {
      'Content-Type': mime,
      'Cache-Control': ext === '.jpg' || ext === '.png' || ext === '.webp' ? 'public, max-age=86400' : 'public, max-age=300',
    });
    res.end(content);
    return true;
  }

  return async function handleRequest(req, res) {
    const url = new URL(req.url || '/', getBaseUrl(req));
    const pathname = url.pathname;
    const method = (req.method || 'GET').toUpperCase();

    try {
      // Static assets
      if (method === 'GET' && (pathname.startsWith('/css/') || pathname.startsWith('/js/') || pathname.startsWith('/images/'))) {
        if (serveStaticFile(req, res, pathname)) return;
      }

      // Robots.txt
      if (method === 'GET' && pathname === '/robots.txt') {
        const base = getBaseUrl(req);
        sendHeaders(res, 200, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/admin\n\nSitemap: ${base}/sitemap.xml\n`);
        return;
      }

      // Dynamic XML Sitemap
      if (method === 'GET' && pathname === '/sitemap.xml') {
        const base = getBaseUrl(req);
        const nowIso = new Date().toISOString().split('T')[0];
        const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${escapeXml(`${base}/`)}</loc>
    <lastmod>${escapeXml(nowIso)}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>`;
        sendHeaders(res, 200, { 'Content-Type': 'application/xml; charset=utf-8' });
        res.end(xml);
        return;
      }

      // Public Homepage
      if (method === 'GET' && pathname === '/') {
        const [settings, services, serviceAreas] = await Promise.all([
          db.getSettings(),
          db.listServices({ activeOnly: true }),
          db.listServiceAreas({ activeOnly: true }),
        ]);
        const formToken = createFormToken(config.sessionSecret);
        const baseUrl = getBaseUrl(req);

        const bodyHtml = renderHomePage({
          settings,
          services,
          serviceAreas,
          formToken,
        });

        const html = renderPublicLayout({
          title: 'CrissVela | Residential & Commercial Plumbing Services',
          description:
            'Dependable residential and commercial plumbing repairs, drain cleaning, water heater service, fixture installation, and maintenance from CrissVela.',
          canonicalUrl: `${baseUrl}/`,
          settings,
          services,
          serviceAreas,
          currentPath: '/',
          bodyHtml,
        });

        sendHtml(res, 200, html);
        return;
      }

      // Public Coverage Lookup API
      if (method === 'GET' && pathname === '/api/coverage') {
        const ip = getClientIp(req);
        if (!lookupLimiter.check(`cov:${ip}`).allowed) {
          sendJson(res, 429, { error: 'Too many lookups. Please wait a moment and try again.' });
          return;
        }
        const q = (url.searchParams.get('q') || '').trim();
        if (q.length < 2) {
          sendJson(res, 400, { error: 'Please enter a city name or postal code (at least 2 characters).' });
          return;
        }
        const result = await db.lookupCoverage(q);
        let message = '';
        if (!result.hasConfiguredAreas) {
          message =
            'Service areas have not been published yet. Please submit a request below and our team will confirm coverage for your address.';
        } else if (result.covered) {
          const areaLabels = result.matches
            .map((m) => (m.region ? `${m.city}, ${m.region}` : m.city || m.postalCodes))
            .filter(Boolean)
            .join('; ');
          message = `Good news — ${result.query} is within our active service area (${areaLabels}).`;
        } else {
          message = `We did not find "${result.query}" in our listed coverage areas yet. You can still submit a request and our team will confirm availability.`;
        }
        sendJson(res, 200, { ...result, message });
        return;
      }

      // Public Service Request Submission API
      if (method === 'POST' && pathname === '/api/requests') {
        const ip = getClientIp(req);
        if (!submitLimiter.check(`req:${ip}`).allowed) {
          sendJson(res, 429, { error: 'Too many requests from your connection. Please try again later.' });
          return;
        }

        const body = await readBody(req);

        // Honeypot check
        if (body.companyUrl && String(body.companyUrl).trim() !== '') {
          sendJson(res, 400, { error: 'Unable to process submission.' });
          return;
        }

        // Signed anti-spam token verification
        const tokenCheck = verifyFormToken(body.formToken, config.sessionSecret, config.minFormSubmitMs);
        if (!tokenCheck.valid) {
          sendJson(res, 400, {
            error: tokenCheck.reason,
            newFormToken: createFormToken(config.sessionSecret),
          });
          return;
        }

        const activeServices = (await db.listServices({ activeOnly: true })).map((s) => s.name);
        const validation = validateServiceRequestInput(body, activeServices);
        if (!validation.valid) {
          sendJson(res, 400, {
            error: 'Please review the highlighted fields and try again.',
            errors: validation.errors,
          });
          return;
        }

        const created = await db.createRequest(validation.data);
        sendJson(res, 201, {
          referenceCode: created.referenceCode,
          status: created.status,
          message: 'Your plumbing service request has been submitted.',
          newFormToken: createFormToken(config.sessionSecret),
        });
        return;
      }

      // Public Status Lookup API (strictly returns ONLY status & confirmedDate)
      if (method === 'GET' && pathname === '/api/requests/lookup') {
        const ip = getClientIp(req);
        if (!lookupLimiter.check(`trk:${ip}`).allowed) {
          sendJson(res, 429, { error: 'Too many status checks. Please wait a moment and try again.' });
          return;
        }
        const ref = (url.searchParams.get('ref') || '').trim();
        if (ref.length < 4) {
          sendJson(res, 400, { error: 'Please enter a valid request reference code.' });
          return;
        }

        const statusInfo = await db.getPublicRequestStatus(ref);
        if (!statusInfo) {
          sendJson(res, 404, {
            found: false,
            error: 'No request matched that reference code. Check your code and try again.',
          });
          return;
        }

        sendJson(res, 200, {
          found: true,
          referenceCode: statusInfo.referenceCode,
          status: statusInfo.status,
          confirmedDate: statusInfo.confirmedDate,
        });
        return;
      }

      // Staff Login Page
      if (method === 'GET' && pathname === '/admin/login') {
        const session = await getAuthenticatedSession(req);
        if (session) {
          redirect(res, '/admin');
          return;
        }
        sendHtml(
          res,
          200,
          renderAdminLogin({ authConfigured: isAuthConfigured(config) }),
          { 'Cache-Control': 'no-store' }
        );
        return;
      }

      // Staff Login POST
      if (method === 'POST' && pathname === '/admin/login') {
        const ip = getClientIp(req);
        if (!loginLimiter.check(`login:${ip}`).allowed) {
          sendHtml(
            res,
            429,
            renderAdminLogin({
              authConfigured: isAuthConfigured(config),
              error: 'Too many sign-in attempts. Please wait 15 minutes and try again.',
            }),
            { 'Cache-Control': 'no-store' }
          );
          return;
        }

        const body = await readBody(req);
        const username = String(body.username || '').trim();
        const password = String(body.password || '');

        if (!isAuthConfigured(config)) {
          sendHtml(
            res,
            503,
            renderAdminLogin({
              authConfigured: false,
              username,
            }),
            { 'Cache-Control': 'no-store' }
          );
          return;
        }

        if (!verifyStaffCredentials(username, password, config)) {
          sendHtml(
            res,
            401,
            renderAdminLogin({
              authConfigured: true,
              username,
              error: 'Invalid username or password.',
            }),
            { 'Cache-Control': 'no-store' }
          );
          return;
        }

        const { token } = await db.createSession(username);
        const cookieFlags = [
          `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
          'HttpOnly',
          'SameSite=Lax',
          'Path=/',
          `Max-Age=${12 * 60 * 60}`,
          isHttpsRequest(req) ? 'Secure' : '',
        ]
          .filter(Boolean)
          .join('; ');

        redirect(res, '/admin', {
          'Set-Cookie': cookieFlags,
          'Cache-Control': 'no-store',
        });
        return;
      }

      // Staff Logout POST
      if (method === 'POST' && pathname === '/admin/logout') {
        const session = await getAuthenticatedSession(req);
        const body = await readBody(req);
        if (session) {
          const csrfOk = verifyCsrfToken(
            session.token,
            String(body._csrf || req.headers['x-csrf-token'] || ''),
            config.sessionSecret
          );
          if (csrfOk) {
            await db.deleteSession(session.token);
          }
        }
        redirect(res, '/admin/login', {
          'Set-Cookie': `${SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`,
          'Cache-Control': 'no-store',
        });
        return;
      }

      // Protected Staff Dashboard Page
      if (method === 'GET' && pathname === '/admin') {
        const session = await getAuthenticatedSession(req);
        if (!session) {
          redirect(res, '/admin/login', { 'Cache-Control': 'no-store' });
          return;
        }

        const csrfToken = createCsrfToken(session.token, config.sessionSecret);
        const [counts, requests, settings, services, serviceAreas] = await Promise.all([
          db.getRequestCounts(),
          db.listRequests(),
          db.getSettings(),
          db.listServices({ activeOnly: false }),
          db.listServiceAreas({ activeOnly: false }),
        ]);

        sendHtml(
          res,
          200,
          renderAdminDashboard({
            username: session.username,
            csrfToken,
            counts,
            requests,
            settings,
            services,
            serviceAreas,
          }),
          { 'Cache-Control': 'no-store' }
        );
        return;
      }

      // Admin API: List Requests + Counts
      if (method === 'GET' && pathname === '/api/admin/requests') {
        const session = await requireAdminApi(req, res);
        if (!session) return;

        const q = url.searchParams.get('q') || '';
        const status = url.searchParams.get('status') || 'All';
        const urgency = url.searchParams.get('urgency') || 'All';

        const [counts, requests] = await Promise.all([
          db.getRequestCounts(),
          db.listRequests({ q, status, urgency }),
        ]);

        sendJson(res, 200, { counts, requests }, { 'Cache-Control': 'no-store' });
        return;
      }

      // Admin API: Export Filtered CSV
      if (method === 'GET' && pathname === '/api/admin/requests/export') {
        const session = await requireAdminApi(req, res);
        if (!session) return;

        const q = url.searchParams.get('q') || '';
        const status = url.searchParams.get('status') || 'All';
        const urgency = url.searchParams.get('urgency') || 'All';

        const rows = await db.listRequests({ q, status, urgency });
        const header = [
          'Reference',
          'Status',
          'Submitted At',
          'Name',
          'Email',
          'Phone',
          'City or Postal',
          'Service',
          'Urgency',
          'Preferred Date',
          'Confirmed Date',
          'Description',
          'Internal Notes',
        ];

        const csvLines = [header.map(escapeCsvCell).join(',')];
        for (const r of rows) {
          csvLines.push(
            [
              r.referenceCode,
              r.status,
              r.createdAt,
              r.name,
              r.email,
              r.phone,
              r.cityOrPostal,
              r.serviceName,
              r.urgency,
              r.preferredDate,
              r.confirmedDate,
              r.description,
              r.internalNotes,
            ]
              .map(escapeCsvCell)
              .join(',')
          );
        }

        sendHeaders(res, 200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="crissvela-requests.csv"',
          'Cache-Control': 'no-store',
        });
        res.end(csvLines.join('\r\n'));
        return;
      }

      // Admin API: Update Request (status, confirmedDate, internalNotes)
      const reqMatch = pathname.match(/^\/api\/admin\/requests\/(\d+)$/);
      if (method === 'PATCH' && reqMatch) {
        const session = await requireAdminApi(req, res);
        if (!session) return;
        const body = await readBody(req);
        if (!requireAdminCsrf(req, res, session, body)) return;

        const validation = validateAdminRequestUpdate(body);
        if (!validation.valid) {
          sendJson(
            res,
            400,
            { error: 'Validation failed.', errors: validation.errors },
            { 'Cache-Control': 'no-store' }
          );
          return;
        }

        const updated = await db.updateRequestAdmin(reqMatch[1], validation.data);
        if (!updated) {
          sendJson(res, 404, { error: 'Request not found.' }, { 'Cache-Control': 'no-store' });
          return;
        }

        sendJson(
          res,
          200,
          {
            request: updated,
            counts: await db.getRequestCounts(),
          },
          { 'Cache-Control': 'no-store' }
        );
        return;
      }

      // Admin API: Get/Update Settings
      if (method === 'GET' && pathname === '/api/admin/settings') {
        const session = await requireAdminApi(req, res);
        if (!session) return;
        sendJson(res, 200, { settings: await db.getSettings() }, { 'Cache-Control': 'no-store' });
        return;
      }

      if (method === 'PUT' && pathname === '/api/admin/settings') {
        const session = await requireAdminApi(req, res);
        if (!session) return;
        const body = await readBody(req);
        if (!requireAdminCsrf(req, res, session, body)) return;

        const validation = validateSettingsInput(body);
        if (!validation.valid) {
          sendJson(
            res,
            400,
            { error: 'Please fix the highlighted settings fields.', errors: validation.errors },
            { 'Cache-Control': 'no-store' }
          );
          return;
        }

        const settings = await db.updateSettings(validation.data);
        sendJson(res, 200, { settings }, { 'Cache-Control': 'no-store' });
        return;
      }

      // Admin API: Service Areas CRUD
      if (method === 'GET' && pathname === '/api/admin/areas') {
        const session = await requireAdminApi(req, res);
        if (!session) return;
        sendJson(res, 200, { areas: await db.listServiceAreas() }, { 'Cache-Control': 'no-store' });
        return;
      }

      if (method === 'POST' && pathname === '/api/admin/areas') {
        const session = await requireAdminApi(req, res);
        if (!session) return;
        const body = await readBody(req);
        if (!requireAdminCsrf(req, res, session, body)) return;

        const validation = validateServiceAreaInput(body);
        if (!validation.valid) {
          sendJson(res, 400, { error: 'Invalid service area.', errors: validation.errors }, { 'Cache-Control': 'no-store' });
          return;
        }

        const area = await db.createServiceArea(validation.data);
        sendJson(res, 201, { area, areas: await db.listServiceAreas() }, { 'Cache-Control': 'no-store' });
        return;
      }

      const areaMatch = pathname.match(/^\/api\/admin\/areas\/(\d+)$/);
      if (areaMatch && method === 'PUT') {
        const session = await requireAdminApi(req, res);
        if (!session) return;
        const body = await readBody(req);
        if (!requireAdminCsrf(req, res, session, body)) return;

        const validation = validateServiceAreaInput(body);
        if (!validation.valid) {
          sendJson(res, 400, { error: 'Invalid service area.', errors: validation.errors }, { 'Cache-Control': 'no-store' });
          return;
        }

        const area = await db.updateServiceArea(areaMatch[1], validation.data);
        if (!area) {
          sendJson(res, 404, { error: 'Service area not found.' }, { 'Cache-Control': 'no-store' });
          return;
        }
        sendJson(res, 200, { area, areas: await db.listServiceAreas() }, { 'Cache-Control': 'no-store' });
        return;
      }

      if (areaMatch && method === 'DELETE') {
        const session = await requireAdminApi(req, res);
        if (!session) return;
        const body = await readBody(req);
        if (!requireAdminCsrf(req, res, session, body)) return;

        const ok = await db.deleteServiceArea(areaMatch[1]);
        if (!ok) {
          sendJson(res, 404, { error: 'Service area not found.' }, { 'Cache-Control': 'no-store' });
          return;
        }
        sendJson(res, 200, { deleted: true, areas: await db.listServiceAreas() }, { 'Cache-Control': 'no-store' });
        return;
      }

      // Admin API: Services CRUD
      if (method === 'GET' && pathname === '/api/admin/services') {
        const session = await requireAdminApi(req, res);
        if (!session) return;
        sendJson(res, 200, { services: await db.listServices() }, { 'Cache-Control': 'no-store' });
        return;
      }

      if (method === 'POST' && pathname === '/api/admin/services') {
        const session = await requireAdminApi(req, res);
        if (!session) return;
        const body = await readBody(req);
        if (!requireAdminCsrf(req, res, session, body)) return;

        const validation = validateServiceInput(body);
        if (!validation.valid) {
          sendJson(res, 400, { error: 'Invalid service data.', errors: validation.errors }, { 'Cache-Control': 'no-store' });
          return;
        }

        const service = await db.createService(validation.data);
        sendJson(res, 201, { service, services: await db.listServices() }, { 'Cache-Control': 'no-store' });
        return;
      }

      const svcMatch = pathname.match(/^\/api\/admin\/services\/(\d+)$/);
      if (svcMatch && method === 'PUT') {
        const session = await requireAdminApi(req, res);
        if (!session) return;
        const body = await readBody(req);
        if (!requireAdminCsrf(req, res, session, body)) return;

        const validation = validateServiceInput(body);
        if (!validation.valid) {
          sendJson(res, 400, { error: 'Invalid service data.', errors: validation.errors }, { 'Cache-Control': 'no-store' });
          return;
        }

        const service = await db.updateService(svcMatch[1], validation.data);
        if (!service) {
          sendJson(res, 404, { error: 'Service not found.' }, { 'Cache-Control': 'no-store' });
          return;
        }
        sendJson(res, 200, { service, services: await db.listServices() }, { 'Cache-Control': 'no-store' });
        return;
      }

      if (svcMatch && method === 'DELETE') {
        const session = await requireAdminApi(req, res);
        if (!session) return;
        const body = await readBody(req);
        if (!requireAdminCsrf(req, res, session, body)) return;

        const ok = await db.deleteService(svcMatch[1]);
        if (!ok) {
          sendJson(res, 404, { error: 'Service not found.' }, { 'Cache-Control': 'no-store' });
          return;
        }
        sendJson(res, 200, { deleted: true, services: await db.listServices() }, { 'Cache-Control': 'no-store' });
        return;
      }

      // Catch-all for any unauthenticated or unknown /api/admin/* paths
      if (pathname.startsWith('/api/admin')) {
        const session = await requireAdminApi(req, res);
        if (!session) return;
        sendJson(res, 404, { error: 'Endpoint not found.' }, { 'Cache-Control': 'no-store' });
        return;
      }

      // 404 page
      const [settings, services, serviceAreas] = await Promise.all([
        db.getSettings(),
        db.listServices({ activeOnly: true }),
        db.listServiceAreas({ activeOnly: true }),
      ]);
      const html = renderPublicLayout({
        title: 'Page Not Found | CrissVela Plumbing',
        description: 'The requested page could not be found.',
        canonicalUrl: `${getBaseUrl(req)}${pathname}`,
        settings,
        services,
        serviceAreas,
        currentPath: pathname,
        bodyHtml: `<section class="section section-white"><div class="container"><h1>Page not found</h1><p class="section-lead">The page you requested does not exist.</p><p><a class="btn btn-gold" href="/">Return to Home</a></p></div></section>`,
        includeScripts: false,
      });
      sendHtml(res, 404, html);
    } catch (err) {
      if (err && err.message === 'PAYLOAD_TOO_LARGE') {
        sendJson(res, 413, { error: 'Request payload is too large.' });
        return;
      }
      if (err && err.message === 'INVALID_JSON') {
        sendJson(res, 400, { error: 'Invalid JSON payload.' });
        return;
      }
      console.error('[CrissVela] Request error:', err);
      sendJson(res, 500, { error: 'Internal server error.' });
    }
  };
}

export function createApp({ db, config }) {
  return http.createServer(createAppHandler({ db, config }));
}
