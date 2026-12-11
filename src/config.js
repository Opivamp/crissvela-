import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

/**
 * Loads key=value pairs from a local .env file without overriding existing
 * process.env variables.
 */
export function loadDotEnv(envPath = path.resolve(process.cwd(), '.env')) {
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

let ephemeralSecret = null;

export function getConfig(overrides = {}) {
  loadDotEnv();

  const isVercel = Boolean(process.env.VERCEL || process.env.VERCEL_ENV);

  const sessionSecretEnv = overrides.sessionSecret ?? process.env.SESSION_SECRET ?? '';
  let sessionSecret = sessionSecretEnv.trim();
  if (!sessionSecret) {
    if (!ephemeralSecret) {
      ephemeralSecret = crypto.randomBytes(32).toString('hex');
      if ((overrides.nodeEnv ?? process.env.NODE_ENV) !== 'test') {
        console.warn(
          '[CrissVela] SESSION_SECRET is not set. Using an ephemeral secret for this process; configure SESSION_SECRET in .env for persistent sessions.'
        );
      }
    }
    sessionSecret = ephemeralSecret;
  }

  const port = Number(overrides.port ?? process.env.PORT ?? 3000);
  const minFormSubmitMsRaw = overrides.minFormSubmitMs ?? process.env.MIN_FORM_SUBMIT_MS;
  const minFormSubmitMs =
    minFormSubmitMsRaw !== undefined && minFormSubmitMsRaw !== ''
      ? Math.max(0, Number(minFormSubmitMsRaw))
      : 800;

  const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL || '';
  const defaultSiteUrl = vercelHost ? `https://${vercelHost}` : 'http://localhost:3000';
  const defaultDbPath = isVercel ? '/tmp/crissvela.sqlite' : './data/crissvela.sqlite';

  return {
    port: Number.isFinite(port) && port > 0 ? port : 3000,
    nodeEnv: overrides.nodeEnv ?? process.env.NODE_ENV ?? 'development',
    isVercel,
    siteUrl: (overrides.siteUrl ?? process.env.SITE_URL ?? defaultSiteUrl).replace(/\/+$/, ''),
    dbPath: path.resolve(overrides.dbPath ?? process.env.DB_PATH ?? defaultDbPath),
    tursoUrl: (overrides.tursoUrl ?? process.env.TURSO_DATABASE_URL ?? '').trim(),
    tursoAuthToken: (overrides.tursoAuthToken ?? process.env.TURSO_AUTH_TOKEN ?? '').trim(),
    adminUsername: (overrides.adminUsername ?? process.env.ADMIN_USERNAME ?? '').trim(),
    adminPassword: overrides.adminPassword ?? process.env.ADMIN_PASSWORD ?? '',
    adminPasswordHash: (overrides.adminPasswordHash ?? process.env.ADMIN_PASSWORD_HASH ?? '').trim(),
    sessionSecret,
    minFormSubmitMs: Number.isFinite(minFormSubmitMs) ? minFormSubmitMs : 800,
  };
}
