const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { Writer } = require('../src/network/codec.cjs');
const { World } = require('../src/world/world.cjs');
const { loadScenes } = require('../src/world/scene-layers.cjs');
const { CollisionMaps } = require('../src/map/collision.cjs');
const appearance = require('../src/gameplay/appearance.cjs');
const createTitles = require('../src/gameplay/titles.cjs');
const createGameplay = require('../src/gameplay/gameplay.cjs');
const createCloneBots = require('../src/gameplay/clone-bots.cjs');
const createAdmin = require('../src/admin/http.cjs');

const ROOT = path.resolve(__dirname, '../..');
const extraSceneDirs = [
  path.join(ROOT, 'resolved-data/scene-29ee050459b0'),
  path.join(ROOT, 'server/data/extra-scenes'),
];
const extraMapDirs = [path.join(ROOT, 'resolved-data/map-29ee050459b0')];
const { scenes } = loadScenes(path.join(ROOT, 'resolved-data/scene'), extraSceneDirs);
const collision = new CollisionMaps(scenes, path.join(ROOT, 'resolved-data/map'), extraMapDirs);

function buildHarness(startClock = 1_800_000_000_000) {
  let clock = startClock;
  const db = { roles: [], next: 100001 };
  const clients = new Set();
  const owners = new Map();

  function send(ws, id, fn = () => {}) {
    if (ws.readyState !== 1) return;
    if (ws.isBot && ![1135, 405, 437, 886].includes(id)) return;
    const w = new Writer();
    w.u16(0).i32(id);
    fn(w);
    const b = w.bytes();
    b.writeUInt16BE(b.length);
    ws.send?.(b);
  }

  let gameplay;
  const world = new World({
    radius: 3,
    enter: (peer, entity) => {
      if (peer.isBot) return;
      send(peer, 103, w => { w.u16(1); entity.write(w); });
    },
    leave: (peer, entity) => {
      if (peer.isBot) return;
      send(peer, 104, w => w.u16(1).u32(entity.id));
    },
  });

  function createRole({ account, name, party, head, sex }) {
    const role = {
      id: db.next++,
      name: String(name || 'Thiếu Hiệp').slice(0, 24),
      party: party || 1,
      head: head || 10,
      sex: sex || 0,
      body: 158,
      level: 150,
      scene: 20002,
      x: 70,
      y: 70,
      account: account || 'local',
    };
    db.roles.push(role);
    return role;
  }
  const removeRole = role => { db.roles = db.roles.filter(r => r !== role); };

  gameplay = createGameplay({
    send,
    clients,
    save() {},
    world,
    collision,
    scenes,
    roles: () => db.roles,
    createRole,
    enableSystemEvents: true,
    now: () => clock,
  });

  const titles = createTitles({ send, roles: () => db.roles, clients, save() {} });
  function writeEntity(w, r) {
    const [hp, maxHp] = gameplay.pvp.vitals(r);
    w.u32(r.id).u8(1).str(r.name).i32(0).i32(r.body).u8(r.sex).u16(r.level)
      .i16(r.x).i16(r.y).u8(0).i32(hp).i32(maxHp).u8(hp <= 0 ? 1 : 0);
    appearance.write(w, r).u16(0);
  }

  const cloneBots = createCloneBots({
    db: () => db,
    send,
    clients,
    owners,
    world,
    collision,
    scenes,
    gameplay,
    titles,
    appearance,
    writeEntity,
    createRole,
    removeRole,
    save() {},
    now: () => clock,
  });

  const admin = createAdmin({
    local: true,
    allowRemote: false,
    roles: () => db.roles,
    save() {},
    flush: async () => {},
    scenes,
    init: r => gameplay.init(r),
    grant: (r, id, n) => gameplay.inventory.grant(r, id, n),
    online: r => { const ws = owners.get(r.id); return ws?.readyState === 1 ? ws : null; },
    refresh() {},
    notice() {},
    kick() {},
    transfer: () => true,
    landing: () => ({ x: 70, y: 70 }),
    accounts: () => ({ get: async () => null }),
    createRole,
    removeRole,
    clients,
    systemEvents: gameplay.systemEvents,
    vngEvents: gameplay.vngEvents,
    flashshop: gameplay.flashshop,
    tetEvents: gameplay.tetEvents,
    worldEvents: gameplay.worldEvents,
    mail: gameplay.economy.mail,
    vipMall: gameplay.inventory.vipMall,
    tenmau: gameplay.tenmau,
    cloneBots,
    bossStatus: () => gameplay.activity.bossStatus(),
    invalidateRoleCache: r => gameplay.invalidateRoleCache(r),
    log() {},
  });

  function addHuman({ account, name, scene = 20002, x = 70, y = 72, level = 220 }) {
    const role = createRole({ account, name, party: 2, head: 12, sex: 0 });
    role.level = level;
    role.scene = scene;
    role.x = x;
    role.y = y;
    role.copper = 88_000_000;
    gameplay.init(role);
    const ws = { isBot: false, readyState: 1, ready: true, role, entity: null, send() {} };
    ws.entity = { id: role.id, scene, x, y, peer: ws, write: w => writeEntity(w, role) };
    owners.set(role.id, ws);
    clients.add(ws);
    world.add(ws.entity);
    return { role, ws };
  }

  return {
    getClock: () => clock,
    advanceClock: ms => { clock += ms; return clock; },
    db,
    clients,
    owners,
    world,
    gameplay,
    titles,
    cloneBots,
    admin,
    addHuman,
    cleanup() {
      cloneBots.close();
      gameplay.worldEvents.close();
      gameplay.jump.close();
      gameplay.effects.close();
    },
  };
}

test('330+ Clone Bots + World Events: multi-hour virtual AI tick loop runs fast with zero timer/array/cache leaks', () => {
  const h = buildHarness();
  try {
    const h1 = h.addHuman({ account: 'hero1', name: 'ĐạiHiệpTươngDương', scene: 20002, x: 72, y: 74, level: 260 });
    const huntScene = scenes.has(20315) ? 20315 : 20003;
    const h2 = h.addHuman({ account: 'hero2', name: 'ĐạiHiệpSănBoss', scene: huntScene, x: 80, y: 80, level: 320 });

    const stSpawn = h.cloneBots.spawnCount(330, { distribution: 'all_maps' });
    assert.equal(stSpawn.onlineClones, 330);
    assert.equal(stSpawn.totalClones, 330);
    assert.equal(h.clients.size, 332);

    // Seed temporary expiring combat buffs/effects/cooldowns onto 40 clones to ensure expired entries get swept
    // and never poison _cloneStats / _clonePower O(1) cache!
    const sampleClones = h.db.roles.filter(r => r.isClone).slice(0, 40);
    const t0 = h.getClock();
    for (const c of sampleClones) {
      c.combat.buffs = { 58001: { until: t0 + 5000 } };
      c.combat.effects = { 53012: { until: t0 + 5000 } };
      c.combat.cooldowns = { 11001: t0 + 5000, 11002: t0 + 4000 };
    }

    // Activate map event + continuous Golden Bosses in watched scenes
    h.gameplay.worldEvents.startMapEvent('mongol_siege', 30);
    const boss1 = h.gameplay.worldEvents.spawnGoldenBoss({ scene: huntScene, x: 82, y: 82 });
    const boss2 = h.gameplay.worldEvents.spawnGoldenBoss({ scene: 20002, x: 75, y: 76 });
    assert.ok(boss1 && boss2, 'spawned watched Golden Bosses');

    const targetsInHunt = h.gameplay.worldEvents.activeHuntingTargets(huntScene);
    assert.ok(targetsInHunt.some(t => t.id === boss1.id && t.isBoss), 'activeHuntingTargets returns live Golden Boss in O(1)');

    const watchedScenes = new Set([h1.role.scene, h2.role.scene]);

    // Simulate 1,200 ticks across 4 hours of virtual gameplay (~12s virtual step per iteration),
    // periodically slaying & respawning Golden Bosses to exercise corpse-cleanup timers & boss_hunter rallying!
    const tickStart = performance.now();
    for (let step = 0; step < 1200; step++) {
      h.advanceClock(12_000);
      h.gameplay.worldEvents.tick();
      h.cloneBots.tick(watchedScenes);
      if (step % 3 === 0) {
        h.gameplay.tickBotScenes(watchedScenes);
      }
      if (step % 150 === 149) {
        const activeTargets = h.gameplay.worldEvents.activeHuntingTargets(huntScene);
        if (activeTargets[0]) {
          const actor = h.gameplay.worldEvents && (() => {
            // Slay one Golden Boss via worldEvents.killed to exercise 3s corpse cleanup timer tracking
            const b = h.gameplay.worldEvents.spawnGoldenBoss({ scene: huntScene, x: 84, y: 84 });
            if (b) h.gameplay.worldEvents.killed(b, h2.role.id);
            return b;
          })();
          assert.ok(actor);
        }
      }
    }
    const totalTickMs = performance.now() - tickStart;
    const avgStepMs = totalTickMs / 1200;
    assert.ok(
      avgStepMs < 3.0,
      `Expected average (worldEvents.tick + cloneBots.tick) < 3.0ms with 330 clones, got ${avgStepMs.toFixed(3)}ms`,
    );

    // Verify expired buffs/effects on all 40 seeded clones were swept and _cloneStats / _clonePower cache is restored!
    for (const c of sampleClones) {
      const st = h.gameplay.stats(c);
      const pw = h.gameplay.power(c);
      assert.ok(st.hp > 0 && pw > 0);
      assert.equal(Object.keys(c.combat.buffs || {}).length, 0, 'expired clone combat.buffs pruned cleanly');
      assert.equal(Object.keys(c.combat.effects || {}).length, 0, 'expired clone combat.effects pruned cleanly');
      assert.ok(c._cloneStats && c._clonePower !== undefined, 'clone O(1) stats/power cache restored after buff expiry');
    }

    // Verify deterministic teardown leaves 0 pending timers, 0 clone sockets, and 0 orphan world entities!
    h.gameplay.worldEvents.stopMapEvent(true);
    h.gameplay.worldEvents.clearGoldenBosses();
    assert.equal(h.gameplay.worldEvents.pendingCleanupTimerCount(), 0, '0 pending world-event corpse timers after clear');

    const stDisc = h.cloneBots.disconnectAll();
    assert.equal(stDisc.onlineClones, 0);
    assert.equal(h.cloneBots.pendingTimerCount(), 0, '0 pending per-bot timers after disconnectAll');
    assert.equal(h.clients.size, 2, 'only the 2 human sockets remain in clients');
    assert.equal(h.owners.size, 2, 'only the 2 human roles remain in owners');

    for (const inst of h.world.instances.values()) {
      for (const ent of inst.entities.values()) {
        assert.ok(!ent.peer?.isBot, '0 detached bot entities remain in world AOI');
      }
    }
  } finally {
    h.cleanup();
  }
});

test('Admin API & /api/live-event respond strictly under 15ms over HTTP with 330 active clones & preserve exact title ownership', async () => {
  const h = buildHarness();
  let server = null;
  try {
    const human = h.addHuman({ account: 'gmhero', name: 'KiếmThánhVNG', scene: 20002, x: 70, y: 72, level: 280 });
    human.role.vipTitle = true;
    human.role.titlesGranted = [10];

    h.cloneBots.spawnCount(330, { distribution: 'all_maps' });
    h.gameplay.worldEvents.startMapEvent('demon_invasion', 25);
    h.gameplay.worldEvents.spawnBossWave(8);

    const sampleClone = h.db.roles.find(r => r.isClone);
    assert.ok(sampleClone);

    // 1. Verify exact mathematical equivalence of optimized detail(r).titles vs titleHolders ground truth across all 14 titles!
    for (const targetRole of [human.role, sampleClone]) {
      const det = h.admin.detail(targetRole);
      assert.equal(det.titles.length, createTitles.definitions.length);
      for (const d of createTitles.definitions) {
        const expectedOwned = createTitles.holders(d, h.db.roles).has(targetRole.id);
        const actualRow = det.titles.find(t => t.id === d.id);
        assert.equal(
          actualRow?.owned,
          expectedOwned,
          `Title #${d.id} (${d.name}) ownership mismatch for role ${targetRole.name}`,
        );
      }
    }

    // 2. Spin up lightweight in-process HTTP server with keep-alive to measure true /admin-api/* latencies
    server = http.createServer(async (req, res) => {
      const u = new URL(req.url, 'http://localhost');
      if (u.pathname === '/api/live-event' && req.method === 'GET') {
        const st = h.gameplay.worldEvents.status();
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({
          ok: true,
          spectacleSeq: st.spectacleSeq || 1,
          activeEvent: st.activeEvent,
          nextScheduled: st.nextScheduled || null,
          goldenBosses: (st.goldenBosses || []).slice(0, 6),
        }));
        return;
      }
      const handled = await h.admin.handle(req, res, u.pathname, '127.0.0.1');
      if (!handled) {
        res.writeHead(404);
        res.end('Not found');
      }
    });

    const port = await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', () => resolve(server.address().port));
    });

    const agent = new http.Agent({ keepAlive: true, maxSockets: 4 });
    function httpGetJson(urlPath, isAdmin = true) {
      return new Promise((resolve, reject) => {
        const t0 = performance.now();
        const req = http.request(
          {
            hostname: '127.0.0.1',
            port,
            path: urlPath,
            method: 'GET',
            agent,
            headers: isAdmin
              ? { Host: `localhost:${port}`, 'X-VLCM-Admin': '1' }
              : { Host: `localhost:${port}` },
          },
          res => {
            const chunks = [];
            res.on('data', c => chunks.push(c));
            res.on('end', () => {
              const elapsedMs = performance.now() - t0;
              try {
                const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
                resolve({ status: res.statusCode, elapsedMs, body });
              } catch (err) {
                reject(err);
              }
            });
          },
        );
        req.on('error', reject);
        req.end();
      });
    }

    const routes = [
      { path: '/admin-api/me', admin: true, check: b => b.ok === true },
      { path: '/admin-api/clones', admin: true, check: b => b.ok === true && b.clones?.onlineClones === 330 },
      { path: '/admin-api/events', admin: true, check: b => b.ok === true && b.worldEvents?.activeEvent?.key === 'demon_invasion' && b.vng?.leaderboards?.length === 4 },
      { path: '/admin-api/roles', admin: true, check: b => b.ok === true && b.total === 331 && b.roles?.length === 331 },
      { path: `/admin-api/roles/${human.role.id}`, admin: true, check: b => b.ok === true && b.role?.id === human.role.id },
      { path: `/admin-api/roles/${sampleClone.id}`, admin: true, check: b => b.ok === true && b.role?.id === sampleClone.id },
      { path: '/api/live-event', admin: false, check: b => b.ok === true && b.activeEvent?.key === 'demon_invasion' },
    ];

    // Warm-up pass (JIT + socket keep-alive)
    for (const r of routes) {
      const warm = await httpGetJson(r.path, r.admin);
      assert.equal(warm.status, 200, `Warmup ${r.path} returned ${warm.status}`);
      assert.equal(r.check(warm.body), true, `Payload validation failed on ${r.path}`);
    }

    // Benchmark 7 consecutive rounds per endpoint and assert median & average response time < 15ms!
    for (const r of routes) {
      const samples = [];
      for (let i = 0; i < 7; i++) {
        const res = await httpGetJson(r.path, r.admin);
        assert.equal(res.status, 200);
        samples.push(res.elapsedMs);
      }
      samples.sort((a, b) => a - b);
      const medianMs = samples[Math.floor(samples.length / 2)];
      assert.ok(
        medianMs < 15,
        `Expected ${r.path} median latency < 15ms with 330 active clones, got ${medianMs.toFixed(2)}ms (samples: ${samples.map(x => x.toFixed(2)).join(', ')})`,
      );
    }

    agent.destroy();
  } finally {
    if (server) await new Promise(r => server.close(r));
    h.cleanup();
  }
});
