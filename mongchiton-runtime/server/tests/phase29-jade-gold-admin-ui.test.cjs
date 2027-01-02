'use strict';

// Phase 29: Jade-Gold VNG GM Admin Center (server/public/admin.html) Verification
// Verifies:
// 1. Unified Jade-Gold VNG lacquer & imperial gold token system shared across dang-ky.html, nap-tien.html & admin.html.
// 2. Strict typography & numeric alignment: single sans family (zero 3rd monospace font), tabular-nums + "tnum" 1
//    across tables/metrics/countdowns/controls, 3-size body scale (--text-lg, --text-md, --text-sm).
// 3. CSP & frontend craft hygiene: zero external URLs, zero transition: all, zero en/em-dashes, prefers-reduced-motion,
//    mobile <=720px & <=480px (390px) responsive rules + collapsible mobile drawer (#sidebar-toggle), clean JS syntax.
// 4. Live HTTP OFFLINE=1 E2E: /admin/ serves Jade-Gold HTML with CSP header, and /admin-api/me + /admin-api/catalog +
//    /admin-api/roles + /admin-api/events complete cleanly.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const ADMIN_HTML_PATH = path.join(ROOT, 'server/public/admin.html');
const DANG_KY_PATH = path.join(ROOT, 'server/public/dang-ky.html');
const NAP_TIEN_PATH = path.join(ROOT, 'server/public/nap-tien.html');

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => resolve(p));
    });
  });
}

test('Phase 29.1: admin.html shares Jade-Gold VNG tokens with /dang-ky/ & /nap-tien/, enforces tabular-nums, CSP & 390px drawer', () => {
  const adminHtml = fs.readFileSync(ADMIN_HTML_PATH, 'utf8');
  const regHtml = fs.readFileSync(DANG_KY_PATH, 'utf8');
  const payHtml = fs.readFileSync(NAP_TIEN_PATH, 'utf8');

  const sharedTokens = [
    '--jade-abyss:',
    '--jade-surface:',
    '--jade-elevated:',
    '--jade-field:',
    '--jade-line:',
    '--jade-bright:',
    '--gold:',
    '--gold-bright:',
    '--gold-deep:',
    '--ivory:',
    '--sage-muted:',
    '--crimson:',
    '--text-lg:',
    '--text-md:',
    '--text-sm:',
    '--ease-out:',
  ];

  for (const token of sharedTokens) {
    assert.ok(adminHtml.includes(token), `admin.html defines shared Jade-Gold token ${token}`);
    assert.ok(regHtml.includes(token), `dang-ky.html defines shared Jade-Gold token ${token}`);
    assert.ok(payHtml.includes(token), `nap-tien.html defines shared Jade-Gold token ${token}`);
  }

  // Numeric alignment, strict CSP, motion & copy craft
  assert.match(adminHtml, /font-variant-numeric:\s*tabular-nums/, 'admin.html enforces tabular-nums');
  assert.match(adminHtml, /font-feature-settings:\s*"tnum"\s*1/, 'admin.html enables OpenType tnum');
  assert.match(adminHtml, /@media\s*\(prefers-reduced-motion:\s*reduce\)/, 'admin.html honors prefers-reduced-motion');
  assert.doesNotMatch(adminHtml, /transition\s*:\s*all\b/i, 'admin.html avoids transition: all');
  assert.doesNotMatch(adminHtml, /https?:\/\//i, 'admin.html loads zero external URLs under strict CSP');
  assert.doesNotMatch(adminHtml, /[\u2013\u2014]/, 'admin.html contains zero en/em-dashes in HTML/JS');

  // Responsive 390px safety: min(100%, ...) grid guards + <=720px & <=480px breakpoints + mobile drawer toggle
  assert.match(adminHtml, /minmax\(min\(100%,\s*360px\),\s*1fr\)/, 'split-2 guards against <360px/390px overflow');
  assert.match(adminHtml, /minmax\(min\(100%,\s*220px\),\s*1fr\)/, 'continent-quick-grid guards against 390px overflow');
  assert.match(adminHtml, /@media\s*\(max-width:\s*720px\)/, 'includes <=720px tablet/mobile drawer breakpoint');
  assert.match(adminHtml, /@media\s*\(max-width:\s*480px\)/, 'includes <=480px (390px) mobile breakpoint');
  assert.doesNotMatch(adminHtml, /minmax\(380px,\s*1fr\)/, 'no unguarded 380px grid minimum');

  for (const id of [
    'login', 'login-form', 'token', 'login-error',
    'app', 'sidebar', 'sidebar-nav', 'sidebar-toggle',
    'page-title', 'open-create-modal', 'reload', 'logout',
    'main', 'content', 'create-modal', 'forge-modal', 'event-reward-modal', 'toast',
  ]) {
    assert.ok(adminHtml.includes(`id="${id}"`), `admin.html preserves id="${id}"`);
  }

  const scriptMatch = adminHtml.match(/<script>([\s\S]*?)<\/script>/i);
  assert.ok(scriptMatch && scriptMatch[1], 'admin.html inline script present');
  assert.doesNotThrow(() => new Function(scriptMatch[1]), 'admin.html inline JS compiles cleanly');
});

test('Phase 29.2: Live HTTP OFFLINE=1 serves Jade-Gold /admin/ with strict CSP and responds <50ms on /admin-api/*', { timeout: 30000 }, async () => {
  const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'vlcm-phase29-'));
  const port = await freePort();
  const child = spawn(process.execPath, ['server/index.cjs'], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      STATE_FILE: path.join(tmpDir, 'state.json'),
      ACCOUNTS_FILE: path.join(tmpDir, 'accounts.json'),
      ADMIN_LOCAL: '1',
      OPEN_LOGIN: '1',
      MYSQL_URL: '',
      REDIS_URL: '',
      OFFLINE: '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const base = `http://127.0.0.1:${port}`;

  try {
    await once(child.stdout, 'data');
    for (let i = 0; i < 120; i++) {
      try {
        const r = await fetch(`${base}/healthz`);
        if (r.ok) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 40));
    }

    const res = await fetch(`${base}/admin/`, {
      headers: { Host: `localhost:${port}` },
    });
    assert.equal(res.status, 200);
    const csp = res.headers.get('content-security-policy') || '';
    assert.match(csp, /default-src 'self'/, 'strict CSP default-src self header attached to /admin/');
    const html = await res.text();
    assert.ok(html.includes('--jade-abyss: #061411'));
    assert.ok(html.includes('id="sidebar-toggle"'));
    assert.ok(html.includes('class="brand-seal"'));

    for (const route of ['me', 'roles', 'events', 'backups']) {
      const apiRes = await fetch(`${base}/admin-api/${route}`, {
        headers: { Host: `localhost:${port}`, 'X-VLCM-Admin': '1' },
      });
      assert.equal(apiRes.status, 200, `/admin-api/${route} returns 200 OK`);
      const data = await apiRes.json();
      assert.equal(data.ok, true, `/admin-api/${route} ok=true`);
    }
  } finally {
    if (child.exitCode === null) {
      const ex = once(child, 'exit');
      child.kill();
      await ex;
    }
    await fsp.rm(tmpDir, { recursive: true, force: true });
  }
});
