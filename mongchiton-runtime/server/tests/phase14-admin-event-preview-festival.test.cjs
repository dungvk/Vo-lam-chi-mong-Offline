const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs/promises');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const createWorldEvents = require('../src/gameplay/world-events.cjs');
const { PATCHES, createPatcher } = require('../src/client-patches.cjs');
const worldEventsCfg = require('../data/world-events.json');

const ROOT = path.resolve(__dirname, '../..');
const TOKEN = 'phase14-admin-festival-token-0123456789';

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

async function bootServer(stateFile) {
  const port = await freePort();
  const child = spawn(process.execPath, ['server/index.cjs'], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      STATE_FILE: stateFile,
      ADMIN_TOKEN: TOKEN,
      ADMIN_LOCAL: '',
      ADMIN_REMOTE: '',
      OPEN_LOGIN: '1',
      MYSQL_URL: '',
      REDIS_URL: '',
      OFFLINE: '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/healthz`);
      if (r.ok) break;
    } catch {}
    await new Promise(r => setTimeout(r, 120));
  }
  const adminApi = async (route, body) => {
    const res = await fetch(`http://127.0.0.1:${port}/admin-api/${route}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        Authorization: 'Bearer ' + TOKEN,
        'X-VLCM-Admin': '1',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: await res.json() };
  };
  const stop = async () => {
    if (child.exitCode === null) {
      const exited = once(child, 'exit');
      child.kill();
      await exited;
    }
  };
  return { port, adminApi, stop };
}

test('world-events exposes complete reward previews and triggers festival spectacles accurately', () => {
  const sent = [];
  const broadcasts = [];
  const humanA = { ready: true, isBot: false, role: { id: 101, scene: 20002 } };
  const humanB = { ready: true, isBot: false, role: { id: 102, scene: 20305 } };
  const botC = { ready: true, isBot: true, role: { id: 901, scene: 20002 } };
  const loadingD = { ready: false, isBot: false, role: { id: 103, scene: 20002 } };
  const scenes = new Map([
    [20002, { id: 20002, name: 'Tương Dương', w: 140, h: 140 }],
    [20305, { id: 20305, name: 'Hoàng Thành Lễ Hội Đài', w: 200, h: 160 }],
  ]);

  let fakeNow = 1_700_000_000_000;
  const we = createWorldEvents({
    enabled: true,
    send: (peer, opcode) => sent.push({ roleId: peer.role.id, opcode }),
    clients: new Set([humanA, humanB, botC, loadingD]),
    world: { add() {}, remove() {}, observers: () => [] },
    collision: { maps: new Map() },
    scenes,
    actorsOf: () => new Map(),
    broadcast: (msg) => broadcasts.push(msg),
    now: () => fakeNow,
  });

  const st0 = we.status();
  assert.equal(st0.onlineHumanCount, 2, 'counts only ready non-bot players');
  assert.equal(st0.catalog.length, worldEventsCfg.events.length);

  for (const ev of st0.catalog) {
    assert.ok(ev.rewards && typeof ev.rewards === 'object', `${ev.key} missing rewards preview`);
    assert.ok(ev.rewards.bossCount + ev.rewards.mobCount > 0, `${ev.key} must declare spawn targets`);
    assert.ok(Array.isArray(ev.rewards.items) && ev.rewards.items.length > 0, `${ev.key} must include drop items`);
    assert.ok(Array.isArray(ev.rewards.wavePreview) && ev.rewards.wavePreview.length > 0);
  }
  const feast = st0.catalog.find(e => e.key === 'bonfire_feast');
  assert.ok(feast.rewards.bonfire, 'bonfire_feast exposes bonfire reward preview');
  assert.equal(feast.rewards.bonfire.intervalSec, 6);

  // Trigger rose_rain with custom announcement
  const fx1 = we.triggerFestival('rose_rain', { durationMs: 20000, text: 'Mừng lễ hội hoa hồng!', announce: true });
  assert.equal(fx1.kind, 'rose_rain');
  assert.equal(fx1.durationMs, 20000);
  assert.equal(fx1.recipients, 2);
  assert.equal(fx1.seq, 2);
  assert.deepEqual(sent.map(s => s.roleId).sort(), [101, 102]);
  assert.ok(sent.every(s => s.opcode === 117));
  assert.deepEqual(broadcasts, ['Mừng lễ hội hoa hồng!']);

  // Trigger combined festival without announcement & verify duration clamping
  fakeNow += 5000;
  sent.length = 0;
  const fx2 = we.triggerFestival('festival', { durationMs: 999999, announce: false });
  assert.equal(fx2.kind, 'festival');
  assert.equal(fx2.durationMs, 60000, 'duration clamped to 60s max');
  assert.equal(fx2.seq, 3);
  assert.equal(fx2.at, fakeNow);
  assert.equal(broadcasts.length, 1, 'announce=false skips marquee broadcast');

  const st1 = we.status();
  assert.equal(st1.lastSpectacleKind, 'festival');
  assert.equal(st1.lastSpectacleDurationMs, 60000);
  assert.equal(st1.lastSpectacleRecipients, 2);
  assert.equal(st1.lastSpectacleAt, fakeNow);
});

test('client-patches STUDIO_JS handles fireworks, rose_rain and combined festival spectacles cleanly', async () => {
  const warnings = [];
  const patcher = createPatcher({ warn: m => warnings.push(m) });
  const mainRel = PATCHES.find(p => p.id === 'hd-graphics-studio').file;
  const mainPath = path.join(ROOT, 'client-readable', mainRel);
  const mainSrc = await fs.readFile(mainPath, 'utf8');
  const res = patcher.apply(mainRel, mainSrc, 'readable');
  assert.equal(warnings.length, 0, warnings.join('\n'));
  const expected = PATCHES.filter(p => p.file === mainRel && (!p.variant || p.variant === 'readable')).length;
  assert.equal(res.applied.length, expected);
  assert.match(res.text, /fxKind === "rose_rain"/);
  assert.match(res.text, /fxKind === "festival"/);
  assert.match(res.text, /d\.spectacleDurationMs/);
  assert.match(res.text, /nowMs < fireworkBurstUntil && nowMs < roseBurstUntil/);
});

test('Admin HTML & HTTP APIs deliver reward preview, festival trigger, and live-event sync', { timeout: 30000 }, async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'vlcm-phase14-'));
  const stateFile = path.join(tmpDir, 'state.json');
  const srv = await bootServer(stateFile);
  try {
    const htmlRes = await fetch(`http://127.0.0.1:${srv.port}/admin/`, {
      headers: { Host: `localhost:${srv.port}` },
    });
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.match(html, /id="event-reward-modal"/);
    assert.match(html, /openEventRewardModal/);
    assert.match(html, /triggerFestival/);
    assert.match(html, /Bắn Pháo Hoa/);
    assert.match(html, /Thả Mưa Hoa Hồng/);
    assert.match(html, /Xem quà/);

    // Verify inline JS in admin.html parses cleanly without syntax errors
    const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
    assert.ok(scriptMatch, 'admin.html inline script present');
    assert.doesNotThrow(() => new Function(scriptMatch[1]));

    const evRes = await srv.adminApi('events');
    assert.equal(evRes.status, 200);
    assert.ok(evRes.body.worldEvents.catalog.length >= 10);
    assert.ok(evRes.body.worldEvents.catalog.every(e => e.rewards && Array.isArray(e.rewards.items)));

    const festRes = await srv.adminApi('world-events', {
      action: 'festival',
      kind: 'festival',
      durationSec: 25,
      announce: true,
      text: 'Đại lễ kiểm thử toàn máy chủ!',
    });
    assert.equal(festRes.status, 200, festRes.body?.error);
    assert.equal(festRes.body.festival.kind, 'festival');
    assert.equal(festRes.body.festival.durationMs, 25000);
    assert.ok(festRes.body.festival.seq >= 2);
    assert.equal(festRes.body.worldEvents.lastSpectacleKind, 'festival');

    const liveRes = await fetch(`http://127.0.0.1:${srv.port}/api/live-event`);
    assert.equal(liveRes.status, 200);
    const live = await liveRes.json();
    assert.equal(live.ok, true);
    assert.equal(live.spectacleSeq, festRes.body.festival.seq);
    assert.equal(live.spectacleKind, 'festival');
    assert.equal(live.spectacleDurationMs, 25000);
    assert.ok(live.spectacleAt > 0);
  } finally {
    await srv.stop();
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
