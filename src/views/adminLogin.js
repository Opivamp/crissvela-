import { escapeHtml } from '../security.js';
import { brandDropletSvg } from '../icons.js';

export function renderAdminLogin({ error = '', authConfigured = true, username = '' } = {}) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Staff Sign In | CrissVela Plumbing</title>
  <meta name="robots" content="noindex, nofollow">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/css/styles.css">
</head>
<body class="admin-auth-body">
  <header class="admin-auth-header">
    <div class="container admin-auth-header-inner">
      <a class="site-logo site-logo-light" href="/">
        ${brandDropletSvg('brand-mark')}
        <span class="brand-wordmark brand-wordmark-light">CrissVela</span>
      </a>
      <a class="btn btn-outline-light" href="/">Back to Public Site</a>
    </div>
  </header>

  <main class="admin-auth-main">
    <div class="card admin-auth-card">
      <p class="section-eyebrow">Staff Portal</p>
      <h1 class="admin-auth-title">Sign in to CrissVela</h1>
      <p class="admin-auth-subtitle">
        Manage customer plumbing requests, appointment schedules, service areas, and business contact settings.
      </p>

      ${
        !authConfigured
          ? `<div class="alert alert-error" role="alert">
              Staff authentication is not configured. Set <code>ADMIN_USERNAME</code> and
              <code>ADMIN_PASSWORD</code> (or <code>ADMIN_PASSWORD_HASH</code>) in your server environment.
            </div>`
          : ''
      }

      ${
        error
          ? `<div class="alert alert-error" role="alert">${escapeHtml(error)}</div>`
          : ''
      }

      <form action="/admin/login" method="POST" class="admin-login-form" novalidate>
        <div class="form-field">
          <label for="login-username">Username</label>
          <input
            type="text"
            id="login-username"
            name="username"
            value="${escapeHtml(username)}"
            autocomplete="username"
            autocorrect="off"
            autocapitalize="none"
            spellcheck="false"
            required
          >
        </div>

        <div class="form-field">
          <label for="login-password">Password</label>
          <input
            type="password"
            id="login-password"
            name="password"
            autocomplete="current-password"
            required
          >
        </div>

        <button type="submit" class="btn btn-gold btn-full" ${!authConfigured ? 'disabled' : ''}>
          Sign In
        </button>
      </form>
    </div>
  </main>
</body>
</html>`;
}
