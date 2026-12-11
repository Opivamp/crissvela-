# CrissVela Plumbing Website & Staff Dashboard

A complete, responsive residential and commercial plumbing website and protected staff operations dashboard for **CrissVela**, built with Node.js 24 (`node:http` + built-in `node:sqlite`), semantic HTML5, modern CSS, and vanilla JavaScript.

## Features

- **Public Homepage (`/`)**
  - Deep navy contact strip displaying verified service area, business hours, and contact links only when configured by staff
  - Sticky white header with CrissVela droplet brand mark, responsive popover mobile menu, keyboard navigation, and visible focus states
  - Full-width hero with right-positioned under-sink plumber photo, deep navy gradient, `"Plumbing help when you need it."`, gold `"Request Service"` CTA, and dynamic `"Explore Services"` / `"Call [phone number]"` secondary CTA
  - Quick-action row for `"Request a visit"`, `"Check your area"`, and `"Track a request"`
  - Filterable service cards (`All Services`, `Repairs`, `Installations`, `Maintenance`) that preselect the chosen service in the request form
  - City and postal-code coverage lookup backed by staff-managed service areas
  - Service request form with client & server validation, honeypot + HMAC-signed anti-spam token + rate limiting, and high-entropy unique reference codes with one-click copy
  - Privacy-preserving public request tracker exposing only status and confirmed appointment date
  - Accessible `<details>`/`<summary>` FAQ accordion
  - Dynamic SEO metadata, `/sitemap.xml`, `/robots.txt`, and `Plumber` JSON-LD populated strictly from verified database settings

- **Protected Staff Portal (`/admin` & `/admin/login`)**
  - Server-side credential verification (`scrypt` / timing-safe check), `HttpOnly` DB-backed session cookies, and CSRF token protection on all admin mutations
  - Live dashboard counts (`Total`, `New`, `Scheduled`, `Completed`)
  - Searchable & filterable request inbox (`New`, `In review`, `Scheduled`, `Completed`, `Closed`)
  - Appointment scheduling (`confirmedDate`) separate from customer `preferredDate` requests, plus private staff `internalNotes`
  - Filtered CSV export with spreadsheet formula-injection protection
  - Editable business phone, WhatsApp (country-code + prefilled message), email, operating hours, service area summary, service areas (cities & postal codes), and service catalog (names, descriptions, categories, icons)

## Prerequisites

- **Node.js `>= 24.0.0`** (uses built-in `node:sqlite` and `node:test`, so no external npm install or native compilation is required)

## Setup Instructions

1. **Configure environment variables:**
   Copy `.env.example` to `.env` and set strong server-side values:
   ```bash
   cp .env.example .env
   ```
   Edit `.env` to set `ADMIN_USERNAME`, `ADMIN_PASSWORD` (or `ADMIN_PASSWORD_HASH`), and `SESSION_SECRET`.

   To generate an `scrypt` password hash instead of storing plaintext in `.env`, run:
   ```bash
   node -e "import('./src/security.js').then(m => console.log(m.hashPassword('your-strong-password')))"
   ```
   and assign the printed `scrypt$...` string to `ADMIN_PASSWORD_HASH`.

2. **Start the server:**
   ```bash
   npm start
   ```
   The site runs at `http://localhost:3000` (or your configured `PORT`).
   The staff portal is available at `http://localhost:3000/admin`.

3. **Run the automated test suite:**
   ```bash
   npm test
   ```

## Environment Variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `ADMIN_USERNAME` | **Yes** | — | Staff login username (kept server-side). |
| `ADMIN_PASSWORD` | **Yes** (unless `ADMIN_PASSWORD_HASH` is set) | — | Staff login password (kept server-side). |
| `ADMIN_PASSWORD_HASH` | Recommended instead of `ADMIN_PASSWORD` | — | `scrypt$<salt>$<hash>` password hash generated via `hashPassword()`. |
| `SESSION_SECRET` | **Yes** (recommended 32+ random chars) | Ephemeral random hex in dev | HMAC secret used to sign staff session cookies, CSRF tokens, and anti-spam form tokens. |
| `PORT` | No | `3000` | HTTP server port. |
| `SITE_URL` | No | `http://localhost:3000` | Canonical base URL used in metadata and `/sitemap.xml`. |
| `DB_PATH` | No | `./data/crissvela.sqlite` (`/tmp/crissvela.sqlite` on Vercel) | Path to the local SQLite database file. |
| `TURSO_DATABASE_URL` | Recommended on Vercel | — | Turso (`libsql://...` or `https://...`) database URL for persistent serverless SQLite storage across cold starts. |
| `TURSO_AUTH_TOKEN` | Recommended on Vercel | — | Turso database authentication token. |
| `NODE_ENV` | No | `development` | Runtime environment (`development`, `production`, `test`). |
| `MIN_FORM_SUBMIT_MS` | No | `800` | Minimum elapsed milliseconds required between form render and submission as part of anti-bot spam protection. |

## Deploying to Vercel

1. Ensure your Vercel Project **Node.js Version** is set to `24.x` (`package.json` specifies `"node": "24.x"`).
2. Add the required Environment Variables in Vercel (**Settings → Environment Variables**):
   - `ADMIN_USERNAME`
   - `ADMIN_PASSWORD` or `ADMIN_PASSWORD_HASH`
   - `SESSION_SECRET`
   - *(Recommended for persistent storage across serverless instances)* `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` (works out of the box via built-in HTTP pipeline with zero extra npm dependencies). Without Turso configured, Vercel uses ephemeral `/tmp/crissvela.sqlite` storage.
