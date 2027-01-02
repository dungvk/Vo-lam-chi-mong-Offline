'use strict';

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

function extractInlineScript(html, label) {
  const m = html.match(/<script>([\s\S]*?)<\/script>/i);
  assert.ok(m && m[1], `${label}: inline <script> block present`);
  return m[1];
}

test('Phase 21: /dang-ky/ and /nap-tien/ share Jade-Gold VNG tokens, tabular-nums, CSP-clean assets, and 390px responsive rules', () => {
  const regHtml = fs.readFileSync(DANG_KY_PATH, 'utf8');
  const payHtml = fs.readFileSync(NAP_TIEN_PATH, 'utf8');

  const sharedTokens = [
    '--jade-abyss:',
    '--jade-surface:',
    '--jade-elevated:',
    '--jade-bright:',
    '--gold:',
    '--gold-bright:',
    '--ivory:',
    '--sage-muted:',
    '--text-lg:',
    '--text-md:',
    '--text-sm:',
  ];

  for (const [label, html] of [['dang-ky.html', regHtml], ['nap-tien.html', payHtml]]) {
    for (const token of sharedTokens) {
      assert.ok(html.includes(token), `${label} defines shared Jade-Gold token ${token}`);
    }
    assert.match(html, /font-variant-numeric:\s*tabular-nums/, `${label} enforces tabular-nums`);
    assert.match(html, /font-feature-settings:\s*"tnum"\s*1/, `${label} enables OpenType tnum`);
    assert.match(html, /@media\s*\(prefers-reduced-motion:\s*reduce\)/, `${label} honors prefers-reduced-motion`);
    assert.doesNotMatch(html, /transition\s*:\s*all\b/i, `${label} avoids transition: all`);
    assert.doesNotMatch(html, /https?:\/\//i, `${label} loads zero external URLs under strict CSP`);
    assert.doesNotMatch(html, /[\u2013\u2014]/, `${label} contains zero en/em-dashes in HTML/JS source`);

    const scriptBody = extractInlineScript(html, label);
    assert.doesNotThrow(() => new Function(scriptBody), `${label} inline JS parses cleanly`);
  }

  // Required IDs & responsive 390px mobile constraints on dang-ky.html
  assert.match(regHtml, /Đăng ký tài khoản/);
  assert.match(regHtml, /@media\s*\(max-width:\s*480px\)/, 'dang-ky.html includes <=480px (390px) mobile breakpoint');
  for (const id of [
    'register', 'title', 'form', 'account', 'account-count', 'account-hint',
    'password', 'password-count', 'password-hint', 'meter', 'confirm',
    'error', 'submit', 'done', 'done-name',
  ]) {
    assert.ok(regHtml.includes(`id="${id}"`), `dang-ky.html preserves id="${id}"`);
  }

  // Required IDs & responsive 390px mobile constraints on nap-tien.html
  assert.match(payHtml, /Cổng Nạp TPoint & Đặc Quyền VIP/);
  assert.match(payHtml, /minmax\(min\(100%,\s*280px\),\s*1fr\)/, 'nap-tien.html grid prevents <280px/390px overflow');
  assert.match(payHtml, /@media\s*\(max-width:\s*600px\)/, 'nap-tien.html includes <=600px (390px) mobile breakpoint');
  assert.doesNotMatch(payHtml, /min-width:\s*280px/, 'nap-tien.html removes rigid select min-width: 280px');
  assert.doesNotMatch(payHtml, /style="width:\s*2[24]0px"/, 'nap-tien.html removes rigid inline auth input widths');
  for (const id of [
    'role-select', 'refresh-btn', 'w-gold', 'w-locked', 'w-vip', 'w-vip-bar', 'w-vip-next', 'w-passes',
    'auth-box', 'auth-acc', 'auth-pw', 'auth-btn', 'auth-out', 'auth-status',
    'pkg-grid', 'custom-tp', 'custom-btn', 'custom-preview', 'toast',
    'tp-p1', 'tp-p2', 'tp-p3', 'tp-p4', 'tp-p5',
  ]) {
    assert.ok(payHtml.includes(`id="${id}"`), `nap-tien.html preserves id="${id}"`);
  }
});

test('Phase 21: Live HTTP E2E serves Jade-Gold /dang-ky/ and /nap-tien/ with CSP and completes register + topup VIP flow', { timeout: 30000 }, async () => {
  const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'vlcm-phase21-'));
  const port = await freePort();
  const child = spawn(process.execPath, ['server/index.cjs'], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      STATE_FILE: path.join(tmpDir, 'state.json'),
      ACCOUNTS_FILE: path.join(tmpDir, 'accounts.json'),
      ADMIN_LOCAL: '1',
      OPEN_LOGIN: '0',
      MYSQL_URL: '',
      REDIS_URL: '',
      OFFLINE: '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const base = `http://127.0.0.1:${port}`;

  try {
    for (let i = 0; i < 80; i++) {
      try {
        const r = await fetch(`${base}/healthz`);
        if (r.ok) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 100));
    }

    // Redirect & CSP headers on both portals
    const regRedir = await fetch(`${base}/dang-ky`, { redirect: 'manual' });
    assert.equal(regRedir.status, 301);
    const payRedir = await fetch(`${base}/nap-tien`, { redirect: 'manual' });
    assert.equal(payRedir.status, 301);

    const regRes = await fetch(`${base}/dang-ky/`);
    assert.equal(regRes.status, 200);
    assert.match(regRes.headers.get('content-security-policy') || '', /default-src 'self'/);
    const regBody = await regRes.text();
    assert.match(regBody, /--jade-abyss:/);
    assert.match(regBody, /tabular-nums/);

    const payRes = await fetch(`${base}/nap-tien/`);
    assert.equal(payRes.status, 200);
    assert.match(payRes.headers.get('content-security-policy') || '', /default-src 'self'/);
    const payBody = await payRes.text();
    assert.match(payBody, /--jade-abyss:/);
    assert.match(payBody, /tabular-nums/);

    // Register via /lapi/register
    const regApi = await (await fetch(`${base}/lapi/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ account: 'jade_hero01', password: 'JadeGold#2027' }),
    })).json();
    assert.equal(regApi.ok, true);

    // Create a character bound to jade_hero01 via local GM API
    const createRole = await (await fetch(`${base}/admin-api/role-create`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-vlcm-admin': '1' },
      body: JSON.stringify({
        account: 'jade_hero01',
        name: 'NgọcBíchKiếm',
        party: 5,
      }),
    })).json();
    assert.ok(createRole.role && createRole.role.id > 0, 'created Bạch Đà character for top-up verification');
    const roleId = createRole.role.id;

    // Fetch /api/pay/packages and execute custom 5000 TP checkout
    const pkgBefore = await (await fetch(`${base}/api/pay/packages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    })).json();
    assert.equal(pkgBefore.ok, true);
    assert.ok(Array.isArray(pkgBefore.vipThresholds) && pkgBefore.vipThresholds.length >= 10);
    const foundRole = pkgBefore.roles.find((r) => r.id === roleId);
    assert.ok(foundRole, 'newly created character appears in /api/pay/packages');

    const checkout = await (await fetch(`${base}/api/pay/checkout`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ roleId, packageId: 'custom', customAmount: 5000 }),
    })).json();
    assert.equal(checkout.ok, true);

    const pkgAfter = await (await fetch(`${base}/api/pay/packages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    })).json();
    const updatedRole = pkgAfter.roles.find((r) => r.id === roleId);
    assert.ok(updatedRole.gold >= 5000, 'TPoint balance credited >= 5000');
    assert.ok(updatedRole.totalTopup >= 5000, 'VIP cumulative topup credited >= 5000');
  } finally {
    const exited = once(child, 'exit');
    child.kill('SIGTERM');
    await exited;
    await fsp.rm(tmpDir, { recursive: true, force: true });
  }
});
