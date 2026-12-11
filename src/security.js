import crypto from 'node:crypto';

const REF_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeXml(value) {
  return escapeHtml(value);
}

/**
 * RFC 4180 CSV escaping with spreadsheet formula-injection neutralization.
 */
export function escapeCsvCell(value) {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function generateRequestReference() {
  const bytes = crypto.randomBytes(10);
  let chars = '';
  for (let i = 0; i < 10; i++) {
    chars += REF_ALPHABET[bytes[i] % REF_ALPHABET.length];
  }
  return `CV-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 10)}`;
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function timingSafeTextEqual(a, b) {
  const hashA = crypto.createHash('sha256').update(String(a)).digest();
  const hashB = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function isAuthConfigured(config) {
  return Boolean(config.adminUsername && (config.adminPasswordHash || config.adminPassword));
}

export function verifyStaffCredentials(username, password, config) {
  if (!isAuthConfigured(config)) return false;
  if (!username || !password) return false;

  const usernameMatches = timingSafeTextEqual(username.trim(), config.adminUsername);
  let passwordMatches = false;

  if (config.adminPasswordHash && config.adminPasswordHash.startsWith('scrypt$')) {
    const parts = config.adminPasswordHash.split('$');
    if (parts.length === 3) {
      const [, salt, storedHex] = parts;
      try {
        const derived = crypto.scryptSync(password, salt, 64);
        const stored = Buffer.from(storedHex, 'hex');
        if (derived.length === stored.length) {
          passwordMatches = crypto.timingSafeEqual(derived, stored);
        }
      } catch {
        passwordMatches = false;
      }
    }
  } else if (config.adminPassword) {
    passwordMatches = timingSafeTextEqual(password, config.adminPassword);
  }

  return usernameMatches && passwordMatches;
}

export function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

export function signHmac(payload, secret) {
  return crypto.createHmac('sha256', secret).update(payload).digest('base64url');
}

export function verifyHmac(payload, signature, secret) {
  if (!payload || !signature || !secret) return false;
  const expected = signHmac(payload, secret);
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function createFormToken(secret) {
  const payloadObj = {
    ts: Date.now(),
    n: crypto.randomBytes(8).toString('hex'),
  };
  const payload = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const sig = signHmac(payload, secret);
  return `${payload}.${sig}`;
}

export function verifyFormToken(token, secret, minElapsedMs = 800, maxAgeMs = 12 * 60 * 60 * 1000) {
  if (!token || typeof token !== 'string') {
    return { valid: false, reason: 'Missing verification token. Please reload the page and try again.' };
  }
  const parts = token.split('.');
  if (parts.length !== 2) {
    return { valid: false, reason: 'Invalid verification token.' };
  }
  const [payload, sig] = parts;
  if (!verifyHmac(payload, sig, secret)) {
    return { valid: false, reason: 'Verification token could not be validated. Please reload and try again.' };
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    const age = Date.now() - Number(parsed.ts);
    if (!Number.isFinite(age) || age < 0 || age > maxAgeMs) {
      return { valid: false, reason: 'This form session expired. Please refresh and submit again.' };
    }
    if (minElapsedMs > 0 && age < minElapsedMs) {
      return { valid: false, reason: 'Submission was too fast. Please wait a moment and try again.' };
    }
    return { valid: true };
  } catch {
    return { valid: false, reason: 'Malformed verification token.' };
  }
}

export function parseCookies(req) {
  const header = req.headers.cookie;
  const cookies = {};
  if (!header) return cookies;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

export function createCsrfToken(sessionToken, secret) {
  return signHmac(`csrf:${sessionToken}`, secret);
}

export function verifyCsrfToken(sessionToken, csrfToken, secret) {
  if (!sessionToken || !csrfToken) return false;
  return verifyHmac(`csrf:${sessionToken}`, csrfToken, secret);
}

export function sanitizePhoneHref(phone) {
  if (!phone) return '';
  const cleaned = String(phone).trim();
  const hasPlus = cleaned.startsWith('+');
  const digits = cleaned.replace(/\D/g, '');
  if (digits.length < 7) return '';
  return `tel:${hasPlus ? '+' : ''}${digits}`;
}

export function sanitizeWhatsAppHref(whatsapp, prefilledText = 'Hello CrissVela, I would like to request plumbing service.') {
  if (!whatsapp) return '';
  const digits = String(whatsapp).replace(/\D/g, '');
  if (digits.length < 8 || digits.length > 15) return '';
  return `https://wa.me/${digits}?text=${encodeURIComponent(prefilledText)}`;
}

export function sanitizeEmailHref(email) {
  if (!email) return '';
  const trimmed = String(email).trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return '';
  return `mailto:${trimmed}`;
}

export class RateLimiter {
  constructor(windowMs = 15 * 60 * 1000, maxAttempts = 20) {
    this.windowMs = windowMs;
    this.maxAttempts = maxAttempts;
    this.hits = new Map();
  }

  check(key) {
    const now = Date.now();
    const cutoff = now - this.windowMs;
    const list = (this.hits.get(key) || []).filter((ts) => ts > cutoff);
    if (list.length >= this.maxAttempts) {
      this.hits.set(key, list);
      return { allowed: false, remaining: 0 };
    }
    list.push(now);
    this.hits.set(key, list);
    if (this.hits.size > 5000) {
      for (const [k, v] of this.hits.entries()) {
        if (v.every((ts) => ts <= cutoff)) this.hits.delete(k);
      }
    }
    return { allowed: true, remaining: this.maxAttempts - list.length };
  }
}
