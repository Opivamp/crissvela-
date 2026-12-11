import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createDatabase } from '../src/db.js';
import { createApp } from '../src/app.js';
import { getConfig } from '../src/config.js';
import { hashPassword } from '../src/security.js';

function extractCookie(setCookieHeaders, name) {
  const arr = Array.isArray(setCookieHeaders) ? setCookieHeaders : [setCookieHeaders].filter(Boolean);
  for (const raw of arr) {
    const first = raw.split(';')[0];
    const eq = first.indexOf('=');
    if (eq > 0 && first.slice(0, eq).trim() === name) {
      return first.trim();
    }
  }
  return '';
}

describe('CrissVela Plumbing full workflow & security integration tests', () => {
  let tmpDir;
  let db;
  let server;
  let baseUrl;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'crissvela-test-'));
    const dbPath = path.join(tmpDir, 'test.sqlite');
    const config = getConfig({
      port: 0,
      nodeEnv: 'test',
      dbPath,
      adminUsername: 'staff_admin',
      adminPassword: '',
      adminPasswordHash: hashPassword('SuperSecret!2026'),
      sessionSecret: 'test-session-secret-with-at-least-32-characters',
      minFormSubmitMs: 0,
    });

    db = await createDatabase(dbPath);
    server = createApp({ db, config });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  test('1. Public homepage hides unconfigured contact links and renders default hero + 6 services', async () => {
    const res = await fetch(`${baseUrl}/`);
    assert.equal(res.status, 200);
    const html = await res.text();

    assert.match(html, /Plumbing help when you need it/);
    assert.match(html, /Explore Services/);
    assert.doesNotMatch(html, /href="tel:/);
    assert.doesNotMatch(html, /https:\/\/wa\.me\//);
    assert.doesNotMatch(html, /href="mailto:/);

    for (const svc of [
      'Leak Detection &amp; Repair',
      'Drain Cleaning',
      'Water Heater Service',
      'Fixture Installation',
      'Pipe Repair',
      'Commercial Maintenance',
    ]) {
      assert.ok(html.includes(svc), `Expected service ${svc} on homepage`);
    }

    const sitemapRes = await fetch(`${baseUrl}/sitemap.xml`);
    assert.equal(sitemapRes.status, 200);
    const sitemapXml = await sitemapRes.text();
    assert.match(sitemapXml, /<urlset/);
  });

  test('2. Signed-out users cannot access /admin or any /api/admin/* endpoint', async () => {
    const adminPage = await fetch(`${baseUrl}/admin`, { redirect: 'manual' });
    assert.equal(adminPage.status, 302);
    assert.equal(adminPage.headers.get('location'), '/admin/login');

    const endpoints = [
      ['GET', '/api/admin/requests'],
      ['GET', '/api/admin/requests/export'],
      ['PATCH', '/api/admin/requests/1'],
      ['PUT', '/api/admin/settings'],
      ['POST', '/api/admin/areas'],
      ['POST', '/api/admin/services'],
    ];

    for (const [method, url] of endpoints) {
      const r = await fetch(`${baseUrl}${url}`, { method });
      assert.equal(r.status, 401, `Expected 401 for signed-out ${method} ${url}`);
    }
  });

  test('3. Request form validation, spam protection, creation, staff scheduling, CSV export, and public tracking', async () => {
    // Get formToken from homepage
    const homeRes = await fetch(`${baseUrl}/`);
    const homeHtml = await homeRes.text();
    const tokenMatch = homeHtml.match(/id="req-form-token" value="([^"]+)"/);
    assert.ok(tokenMatch, 'Expected signed formToken in homepage HTML');
    const formToken = tokenMatch[1];

    // Honeypot triggers rejection
    const spamRes = await fetch(`${baseUrl}/api/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Spam Bot',
        email: 'bot@example.com',
        cityOrPostal: '62701',
        serviceName: 'Pipe Repair',
        urgency: 'Standard',
        description: 'Buy spam links here please now!',
        companyUrl: 'https://spam.example',
        formToken,
      }),
    });
    assert.equal(spamRes.status, 400);

    // Invalid email / short description fails server-side validation
    const invalidRes = await fetch(`${baseUrl}/api/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'A',
        email: 'not-an-email',
        cityOrPostal: '62701',
        serviceName: 'Unknown Service',
        urgency: 'Standard',
        description: 'short',
        companyUrl: '',
        formToken,
      }),
    });
    assert.equal(invalidRes.status, 400);
    const invalidJson = await invalidRes.json();
    assert.ok(invalidJson.errors.name);
    assert.ok(invalidJson.errors.email);
    assert.ok(invalidJson.errors.serviceName);
    assert.ok(invalidJson.errors.description);

    // Valid submission
    const createRes = await fetch(`${baseUrl}/api/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Jordan Taylor',
        email: 'jordan@example.com',
        phone: '(555) 890-1234',
        cityOrPostal: '62701',
        serviceName: 'Leak Detection & Repair',
        urgency: 'Urgent',
        preferredDate: '2026-12-18',
        description: 'Slow steady drip under the kitchen sink shutoff valve.',
        companyUrl: '',
        formToken,
      }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.match(created.referenceCode, /^CV-[23456789A-HJ-NP-Z]{4}-[23456789A-HJ-NP-Z]{4}-[23456789A-HJ-NP-Z]{2}$/);
    assert.equal(created.status, 'New');

    // Public lookup before scheduling exposes ONLY referenceCode, status, confirmedDate=null
    const lookupBeforeRes = await fetch(
      `${baseUrl}/api/requests/lookup?ref=${encodeURIComponent(created.referenceCode)}`
    );
    assert.equal(lookupBeforeRes.status, 200);
    const lookupBefore = await lookupBeforeRes.json();
    assert.deepEqual(Object.keys(lookupBefore).sort(), [
      'confirmedDate',
      'found',
      'referenceCode',
      'status',
    ]);
    assert.equal(lookupBefore.status, 'New');
    assert.equal(lookupBefore.confirmedDate, null);

    // Bad staff login fails
    const badLogin = await fetch(`${baseUrl}/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ username: 'staff_admin', password: 'wrong' }),
      redirect: 'manual',
    });
    assert.equal(badLogin.status, 401);

    // Valid staff login
    const loginRes = await fetch(`${baseUrl}/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ username: 'staff_admin', password: 'SuperSecret!2026' }),
      redirect: 'manual',
    });
    assert.equal(loginRes.status, 302);
    assert.equal(loginRes.headers.get('location'), '/admin');
    const cookie = extractCookie(loginRes.headers.getSetCookie(), 'crissvela_session');
    assert.ok(cookie, 'Expected session cookie on login');

    // Load dashboard & extract CSRF token
    const dashRes = await fetch(`${baseUrl}/admin`, { headers: { Cookie: cookie } });
    assert.equal(dashRes.status, 200);
    const dashHtml = await dashRes.text();
    const csrfMatch = dashHtml.match(/<meta name="csrf-token" content="([^"]+)">/);
    assert.ok(csrfMatch, 'Expected CSRF token in admin dashboard');
    const csrfToken = csrfMatch[1];

    // Find request in admin inbox
    const inboxRes = await fetch(
      `${baseUrl}/api/admin/requests?q=${encodeURIComponent(created.referenceCode)}`,
      { headers: { Cookie: cookie } }
    );
    assert.equal(inboxRes.status, 200);
    const inboxData = await inboxRes.json();
    assert.equal(inboxData.counts.total, 1);
    assert.equal(inboxData.counts.new, 1);
    assert.equal(inboxData.requests.length, 1);
    const reqRecord = inboxData.requests[0];
    assert.equal(reqRecord.name, 'Jordan Taylor');

    // Schedule request with confirmedDate and private internalNotes
    const patchRes = await fetch(`${baseUrl}/api/admin/requests/${reqRecord.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
        'X-CSRF-Token': csrfToken,
      },
      body: JSON.stringify({
        status: 'Scheduled',
        confirmedDate: '2026-12-20',
        internalNotes: 'Bring 1/2-inch compression shutoff valve.',
      }),
    });
    assert.equal(patchRes.status, 200);
    const patched = await patchRes.json();
    assert.equal(patched.counts.scheduled, 1);
    assert.equal(patched.counts.new, 0);

    // Public lookup now shows Scheduled + confirmedDate, still no PII or internalNotes
    const lookupAfterRes = await fetch(
      `${baseUrl}/api/requests/lookup?ref=${encodeURIComponent(created.referenceCode)}`
    );
    assert.equal(lookupAfterRes.status, 200);
    const lookupAfter = await lookupAfterRes.json();
    assert.equal(lookupAfter.status, 'Scheduled');
    assert.equal(lookupAfter.confirmedDate, '2026-12-20');
    assert.equal(lookupAfter.internalNotes, undefined);
    assert.equal(lookupAfter.email, undefined);

    // Filtered CSV export includes scheduled request
    const csvRes = await fetch(`${baseUrl}/api/admin/requests/export?status=Scheduled`, {
      headers: { Cookie: cookie },
    });
    assert.equal(csvRes.status, 200);
    assert.match(csvRes.headers.get('content-type'), /text\/csv/);
    const csvText = await csvRes.text();
    assert.ok(csvText.includes(created.referenceCode));
    assert.ok(csvText.includes('Jordan Taylor'));
    assert.ok(csvText.includes('2026-12-20'));

    // Save phone, WhatsApp, email, hours, and serviceAreaLabel -> verify public links update
    const settingsRes = await fetch(`${baseUrl}/api/admin/settings`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
        'X-CSRF-Token': csrfToken,
      },
      body: JSON.stringify({
        phone: '(555) 234-5678',
        whatsapp: '15552345678',
        email: 'service@crissvela.example',
        hours: 'Mon-Sat 7:00 AM - 6:00 PM',
        serviceAreaLabel: 'Springfield Metro',
        streetAddress: '',
        locality: 'Springfield',
        region: 'IL',
        postalCode: '62701',
      }),
    });
    assert.equal(settingsRes.status, 200);

    // Add a service area & verify coverage lookup
    const areaRes = await fetch(`${baseUrl}/api/admin/areas`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
        'X-CSRF-Token': csrfToken,
      },
      body: JSON.stringify({
        city: 'Springfield',
        region: 'IL',
        postalCodes: '62701, 62702',
        notes: 'Full residential and commercial coverage',
        active: true,
      }),
    });
    assert.equal(areaRes.status, 201);

    const covHit = await fetch(`${baseUrl}/api/coverage?q=62701`);
    assert.equal(covHit.status, 200);
    const covHitJson = await covHit.json();
    assert.equal(covHitJson.covered, true);

    const covMiss = await fetch(`${baseUrl}/api/coverage?q=99999`);
    assert.equal(covMiss.status, 200);
    const covMissJson = await covMiss.json();
    assert.equal(covMissJson.covered, false);

    // Verify public homepage reflects updated phone, WhatsApp, email, hours, and JSON-LD
    const updatedHomeRes = await fetch(`${baseUrl}/`);
    assert.equal(updatedHomeRes.status, 200);
    const updatedHtml = await updatedHomeRes.text();
    assert.ok(updatedHtml.includes('Call (555) 234-5678'));
    assert.ok(updatedHtml.includes('href="tel:5552345678"'));
    assert.ok(updatedHtml.includes('https://wa.me/15552345678?text='));
    assert.ok(updatedHtml.includes('href="mailto:service@crissvela.example"'));
    assert.ok(updatedHtml.includes('Mon-Sat 7:00 AM - 6:00 PM'));
    assert.ok(updatedHtml.includes('Serving Springfield Metro'));
    assert.ok(updatedHtml.includes('"telephone":"(555) 234-5678"'));
    assert.ok(updatedHtml.includes('"email":"service@crissvela.example"'));

    // CSRF rejection when X-CSRF-Token is missing
    const noCsrfRes = await fetch(`${baseUrl}/api/admin/settings`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
      },
      body: JSON.stringify({ phone: '(555) 000-0000' }),
    });
    assert.equal(noCsrfRes.status, 403);

    // Edit an existing service and confirm homepage updates
    const svcListRes = await fetch(`${baseUrl}/api/admin/services`, {
      headers: { Cookie: cookie },
    });
    assert.equal(svcListRes.status, 200);
    const svcList = await svcListRes.json();
    const pipeSvc = svcList.services.find((s) => s.name === 'Pipe Repair');
    assert.ok(pipeSvc);

    const svcUpdateRes = await fetch(`${baseUrl}/api/admin/services/${pipeSvc.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
        'X-CSRF-Token': csrfToken,
      },
      body: JSON.stringify({
        name: 'Emergency Pipe Repair',
        description: 'Fast copper, PEX, and PVC pipe repairs for residential and commercial lines.',
        category: 'Repairs',
        icon: 'wrench',
        sortOrder: pipeSvc.sortOrder,
        active: true,
      }),
    });
    assert.equal(svcUpdateRes.status, 200);

    const svcHomeRes = await fetch(`${baseUrl}/`);
    const svcHomeHtml = await svcHomeRes.text();
    assert.ok(svcHomeHtml.includes('Emergency Pipe Repair'));

    // Unknown reference lookup returns 404
    const unknownLookup = await fetch(`${baseUrl}/api/requests/lookup?ref=CV-XXXX-XXXX-XX`);
    assert.equal(unknownLookup.status, 404);

    // Sign out invalidates session
    const logoutRes = await fetch(`${baseUrl}/admin/logout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Cookie: cookie,
      },
      body: new URLSearchParams({ _csrf: csrfToken }),
      redirect: 'manual',
    });
    assert.equal(logoutRes.status, 302);

    const postLogoutApi = await fetch(`${baseUrl}/api/admin/requests`, {
      headers: { Cookie: cookie },
    });
    assert.equal(postLogoutApi.status, 401);
  });

  test('4. Vercel serverless handler (api/index.js) serves requests cleanly on simulated VERCEL env', async () => {
    const prevVercel = process.env.VERCEL;
    const prevDbPath = process.env.DB_PATH;
    const vercelTmpDb = path.join(tmpDir, 'vercel-sim.sqlite');
    process.env.VERCEL = '1';
    process.env.DB_PATH = vercelTmpDb;

    try {
      const mod = await import(`../api/index.js?t=${Date.now()}`);
      const vercelServer = (await import('node:http')).default.createServer(mod.default);
      await new Promise((resolve) => vercelServer.listen(0, '127.0.0.1', resolve));
      const addr = vercelServer.address();
      const vUrl = `http://127.0.0.1:${addr.port}`;

      const res = await fetch(`${vUrl}/`);
      assert.equal(res.status, 200);
      const html = await res.text();
      assert.match(html, /Plumbing help when you need it/);

      await new Promise((resolve) => vercelServer.close(resolve));
      await mod.__closeForTest();
    } finally {
      if (prevVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = prevVercel;
      if (prevDbPath === undefined) delete process.env.DB_PATH;
      else process.env.DB_PATH = prevDbPath;
    }
  });
});
