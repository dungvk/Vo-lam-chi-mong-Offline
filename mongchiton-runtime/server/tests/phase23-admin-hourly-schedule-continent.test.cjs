'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const fsp = require('node:fs/promises');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const createWorldEvents = require('../src/gameplay/world-events.cjs');

const ROOT = path.resolve(__dirname, '../..');
const TOKEN = 'phase23-admin-schedule-token-0123456789';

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

test('Phase 23: world-events exposes full 10h..23h continent schedule, accurate next-wave countdown, and protects manual GM triggers', () => {
  const scenes = new Map();
  scenes.set(20002, { id: 20002, name: 'Tương Dương', w: 160, h: 160 });
  for (let id = 20315; id <= 20326; id++) {
    scenes.set(id, { id, name: `Đại Lục ${id}`, w: 320, h: 320 });
  }
  const actorsByScene = new Map([...scenes.keys()].map((id) => [id, new Map()]));

  let fakeNow = new Date(2027, 0, 2, 9, 40, 0, 0).getTime(); // 09:40:00 -> 20m before 10:00
  const we = createWorldEvents({
    enabled: true,
    send() {},
    clients: new Set(),
    world: { add() {}, remove() {}, observers: () => [] },
    collision: { maps: new Map() },
    scenes,
    actorsOf: (id) => actorsByScene.get(id),
    broadcast() {},
    now: () => fakeNow,
  });

  const st0940 = we.status();
  assert.equal(st0940.serverNow, fakeNow);
  assert.equal(st0940.scheduleSlots.length, 14, 'covers all 14 hourly slots 10h..23h');
  assert.deepEqual(
    st0940.scheduleSlots.map((s) => s.hour),
    [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23],
  );
  assert.ok(st0940.scheduleSlots.every((s) => s.isContinent), 'every 10h..23h slot targets 20315..20326 continents');

  // Verify all 12 continent maps 20315..20326 are covered by continentEvents
  const coveredScenes = new Set();
  for (const ce of st0940.continentEvents) {
    for (const sc of ce.scenes) coveredScenes.add(sc.id);
  }
  for (let id = 20315; id <= 20326; id++) {
    assert.ok(coveredScenes.has(id), `continentEvents covers map ${id}`);
  }

  // Countdown at 09:40:00 -> 10:00 thien_kiep_ruong (1200s)
  assert.equal(st0940.nextScheduled.hour, 10);
  assert.equal(st0940.nextScheduled.timeLabel, '10:00');
  assert.equal(st0940.nextScheduled.key, 'thien_kiep_ruong');
  assert.equal(st0940.nextScheduled.dayOffset, 0);
  assert.equal(st0940.nextScheduled.secondsUntil, 1200);

  // Countdown at 10:45:30 -> 11:00 honghoang_continent (870s)
  fakeNow = new Date(2027, 0, 2, 10, 45, 30, 0).getTime();
  const st1045 = we.status();
  assert.equal(st1045.nextScheduled.hour, 11);
  assert.equal(st1045.nextScheduled.key, 'honghoang_continent');
  assert.equal(st1045.nextScheduled.secondsUntil, 870);

  // Manual GM trigger at 11:02:00 is protected from immediate hourly scheduler override
  fakeNow = new Date(2027, 0, 2, 11, 2, 0, 0).getTime();
  we.startMapEvent('bonfire_feast', 10);
  we.tick();
  assert.equal(we.status().activeEvent.key, 'bonfire_feast', 'manual GM event is not overwritten mid-run');

  // Once manual event stops, tick() launches the 11h scheduled continent event
  we.stopMapEvent(true);
  we.tick();
  assert.equal(we.status().activeEvent.key, 'honghoang_continent');

  // Countdown at 23:20:00 wraps cleanly to tomorrow 10:00 (10h 40m = 38400s)
  fakeNow = new Date(2027, 0, 2, 23, 20, 0, 0).getTime();
  const st2320 = we.status();
  assert.equal(st2320.nextScheduled.hour, 10);
  assert.equal(st2320.nextScheduled.dayOffset, 1);
  assert.equal(st2320.nextScheduled.secondsUntil, 38400);
});

test('Phase 23: GM Admin HTML & HTTP APIs deliver 10h..23h schedule table, countdown metadata, and 1-click 20315..20326 continent triggers', { timeout: 30000 }, async () => {
  const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'vlcm-phase23-'));
  const port = await freePort();
  const child = spawn(process.execPath, ['server/index.cjs'], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      STATE_FILE: path.join(tmpDir, 'state.json'),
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
  const base = `http://127.0.0.1:${port}`;
  const adminApi = async (route, body) => {
    const res = await fetch(`${base}/admin-api/${route}`, {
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

  try {
    for (let i = 0; i < 80; i++) {
      try {
        const r = await fetch(`${base}/healthz`);
        if (r.ok) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 100));
    }

    const htmlRes = await fetch(`${base}/admin/`, { headers: { Host: `localhost:${port}` } });
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.match(html, /renderContinentSchedulePanel/);
    assert.match(html, /hourly-schedule-table/);
    assert.match(html, /next-schedule-countdown/);
    assert.match(html, /continent-quick-grid/);
    assert.match(html, /data-continent-launch/);
    assert.match(html, /10h\.\.23h/);
    assert.match(html, /20315\.\.20326/);

    const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
    assert.ok(scriptMatch, 'admin.html inline script present');
    assert.doesNotThrow(() => new Function(scriptMatch[1]), 'admin.html inline JS parses without syntax error');

    const evRes = await adminApi('events');
    assert.equal(evRes.status, 200);
    const we = evRes.body.worldEvents;
    assert.equal(we.scheduleSlots.length, 14);
    assert.equal(we.continentEvents.length, 5);
    assert.ok(we.nextScheduled && we.nextScheduled.targetAt > 0);
    assert.ok(Number.isFinite(we.serverNow) && we.serverNow > 0);

    // Quick-launch each continent tier (20315..20318, 20319..20322, 20323..20326)
    for (const [key, expectedMinScene, expectedMaxScene] of [
      ['honghoang_continent', 20315, 20318],
      ['tamgioi_chuthien', 20319, 20322],
      ['vutru_khaitien', 20323, 20326],
    ]) {
      const startRes = await adminApi('world-events', { action: 'start-event', key, minutes: 12 });
      assert.equal(startRes.status, 200, startRes.body?.error);
      const act = startRes.body.worldEvents.activeEvent;
      assert.equal(act.key, key);
      assert.ok(
        act.primaryScene >= expectedMinScene && act.primaryScene <= expectedMaxScene,
        `${key} primaryScene ${act.primaryScene} within ${expectedMinScene}..${expectedMaxScene}`,
      );
      assert.ok(act.aliveCount > 0, `${key} spawns live continent bosses`);
    }

    const live = await (await fetch(`${base}/api/live-event`)).json();
    assert.equal(live.ok, true);
    assert.equal(live.activeEvent.key, 'vutru_khaitien');
    assert.ok(live.nextScheduled && live.nextScheduled.timeLabel);
  } finally {
    const exited = once(child, 'exit');
    child.kill('SIGTERM');
    await exited;
    await fsp.rm(tmpDir, { recursive: true, force: true });
  }
});
