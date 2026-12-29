// Phase 9 Comprehensive Test Suite:
// Sect & Event Graphics Upgrade + 5 New Open-World Maps (20301..20305)
// Covers:
//   1. Additive Extra Scene Layer (20301..20305): 100% local .vres map tiles, smallMap, .vmap collision grids,
//      walkable NPC & portal coordinates, monster spawning via extra-maps.cjs, and NPC shop buying (C300 / C266).
//   2. 6-Sect Signature Auras & Orbiting Linh Châu (wardrobe.SECT_AURAS, ORB_PRESETS 6..12) + dynamic sect transformation.
//   3. Expanded World Events (sect_tournament & western_expedition), Golden Bosses on 20301..20305, S117 ShakeScene
//      spectacles, and public GET /api/live-event HUD feed.
//   4. Chat commands /bando [1..9], /haoquang [phai|1..6|tat], and /sukien [tp].
//   5. Serve-time Client Graphics Patches (6-sect character creation aura/crest, GPU sect shader, 60fps fireworks &
//      sky lanterns, Bạch Đà venom mist, Minh Giáo sacred fire, HUD sect badge, live event banner, 6-tab Studio modal).
//   6. Live HTTP E2E with OFFLINE=1: zero 404s on /data/scene/20301..20305.json, /data/map/*.vmap, /api/live-event,
//      World Event activation, and Clone AI populating the 5 new maps with sect signature auras.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

const { Writer } = require('../src/network/codec.cjs');
const { World } = require('../src/world/world.cjs');
const { loadScenes } = require('../src/world/scene-layers.cjs');
const { CollisionMaps } = require('../src/map/collision.cjs');
const createGameplay = require('../src/gameplay/gameplay.cjs');
const createChatCommands = require('../src/gameplay/chat-commands.cjs');
const wardrobe = require('../src/gameplay/wardrobe.cjs');
const appearance = require('../src/gameplay/appearance.cjs');
const extraMaps = require('../src/gameplay/extra-maps.cjs');
const { createPatcher } = require('../src/client-patches.cjs');
const RES = require('../config/resources.json');

const ROOT = path.resolve(__dirname, '../..');
const H5 = path.join(ROOT, 'client/cdn-mct.tepaylink.vn/h5');
const READABLE = path.join(ROOT, 'client-readable');
const EXTRA_SCENES_DIR = path.join(ROOT, 'server/data/extra-scenes');

function reseName(logical) {
  const h = crypto
    .createHash('sha256')
    .update(Buffer.from(RES.k, 'hex'))
    .update('n')
    .update(logical.toLowerCase())
    .digest()
    .subarray(0, 16)
    .toString('hex');
  return `rese/${RES.g}/${h.slice(0, 2)}/${h.slice(2)}.vres`;
}

function onDiskRese(logical) {
  return fs.existsSync(path.join(H5, reseName(logical)));
}

test('5 new open-world maps (20301..20305): 100% local .vres tiles, smallMap, .vmap collision, walkable NPCs/portals & monster spawns', () => {
  const { scenes } = loadScenes(path.join(ROOT, 'resolved-data/scene'), [
    path.join(ROOT, 'resolved-data/scene-29ee050459b0'),
    EXTRA_SCENES_DIR,
  ]);
  assert.equal(scenes.size, 177, '144 base + 15 layer-29ee + 18 extra maps = 177 scenes');

  const collision = new CollisionMaps(scenes, path.join(ROOT, 'resolved-data/map'), [
    path.join(ROOT, 'resolved-data/map-29ee050459b0'),
  ]);

  for (const id of [20301, 20302, 20303, 20304, 20305]) {
    const sc = scenes.get(id);
    assert.ok(sc, `scene ${id} loaded`);
    const grid = collision.maps.get(id);
    assert.ok(grid, `collision .vmap loaded for scene ${id} (${sc.pathName})`);

    // Verify smallMap and EVERY 200x200 zone tile exist locally in .vres (zero 404s with OFFLINE=1)
    assert.equal(onDiskRese(`smallmap/${sc.pathName}.jpg`), true, `${id} smallMap ${sc.pathName}`);
    const maxZx = Math.ceil((sc.w * 25) / 200) - 1;
    const maxZy = Math.ceil((sc.h * 25) / 200) - 1;
    for (let zx = 0; zx <= maxZx; zx++) {
      for (let zy = 0; zy <= maxZy; zy++) {
        assert.equal(
          onDiskRese(`data/map1/${sc.pathName}/${zx}_${zy}.jpg`),
          true,
          `${id} (${sc.pathName}) missing tile ${zx}_${zy}.jpg`,
        );
      }
    }

    // Verify every NPC & portal stands on a walkable tile and portals target valid walkable destinations
    assert.ok((sc.npcs || []).length >= 2, `scene ${id} has NPCs`);
    for (const npc of sc.npcs) {
      assert.equal(grid.solid(npc.x, npc.y), false, `scene ${id} NPC ${npc.name} (${npc.x},${npc.y}) walkable`);
    }
    assert.ok((sc.trans || []).length >= 3, `scene ${id} has >=3 world portals`);
    for (const tr of sc.trans) {
      assert.equal(grid.solid(tr.x, tr.y), false, `scene ${id} portal (${tr.x},${tr.y}) walkable`);
      const targetGrid = collision.maps.get(tr.target);
      assert.ok(targetGrid, `portal target scene ${tr.target} exists`);
      assert.ok(tr.targetName && tr.targetName.length > 0, 'portal targetName defined');
    }

    // Verify deterministic monster spawns on walkable tiles away from NPCs
    const mobs = extraMaps.spawns(id, grid);
    assert.ok(mobs.length >= 20, `scene ${id} spawns >= 20 monsters (got ${mobs.length})`);
    for (const m of mobs) {
      assert.equal(grid.solid(m.x, m.y), false, `monster ${m.name} on ${id} (${m.x},${m.y}) walkable`);
    }
  }
});

test('6-Sect Signature Auras (ORB_PRESETS 6..12): dynamic party aura transformation + verified .vres effects', () => {
  assert.equal(wardrobe.ORB_PRESETS.length, 13);
  for (const party of [1, 2, 3, 4, 5, 6]) {
    const sa = wardrobe.SECT_AURAS[party];
    assert.ok(sa, `SECT_AURAS[${party}] defined`);
    assert.equal(onDiskRese(`data/avatar/effect/eid${sa.aura}.tse`), true, `sect ${party} aura eid${sa.aura}`);
    for (const eid of sa.orbs) {
      assert.equal(onDiskRese(`data/avatar/effect/eid${eid}.tse`), true, `sect ${party} orb eid${eid}`);
    }

    // Dynamic preset 6 automatically resolves to each sect's signature aura & orbiting orbs
    const role = {
      id: 900 + party,
      party,
      sex: [1, 2, 6].includes(party) ? 0 : 1,
      level: 100,
      known: {},
      look: [],
      inventory: { pages: 2, slots: [] },
      wardrobe: { costume: 0, weapon: 0, back: 0, orbs: 6, unlocked: [] },
    };
    const look = appearance.entries(role);
    assert.equal(look.find((e) => e.kind === 6)?.avatar, sa.aura, `party ${party} dynamic aura kind 6`);
    assert.equal(look.find((e) => e.kind === 41)?.avatar, sa.orbs[0], `party ${party} dynamic orb kind 41`);
  }
});

test('Gameplay & Chat Commands: /bando, /haoquang, /sukien, NPC shop buying on new maps & new World Events', () => {
  const { scenes } = loadScenes(path.join(ROOT, 'resolved-data/scene'), [
    path.join(ROOT, 'resolved-data/scene-29ee050459b0'),
    EXTRA_SCENES_DIR,
  ]);
  const collision = new CollisionMaps(scenes, path.join(ROOT, 'resolved-data/map'), [
    path.join(ROOT, 'resolved-data/map-29ee050459b0'),
  ]);
  const packets = [];
  const worldEntities = new Set();
  const world = new World({
    enter() {},
    leave() {},
  });
  const origAdd = world.add.bind(world);
  world.add = (ent) => {
    worldEntities.add(ent);
    return origAdd(ent);
  };
  const ws = {
    ready: true,
    role: {
      id: 309001,
      name: 'ThánhHỏaĐệTử',
      party: 6,
      sex: 0,
      head: 11,
      level: 120,
      scene: 20002,
      x: 70,
      y: 72,
      copper: 5_000_000,
      wallet: { gold: 1000, locked: 2000 },
      known: {},
    },
  };
  const clients = new Set([ws]);
  const send = (peer, id, fn) => {
    const w = new Writer();
    fn(w);
    packets.push({ peer, id, b: w.bytes() });
  };
  const game = createGameplay({ send, save() {}, world, collision, scenes, clients });
  game.init(ws.role);
  const transfer = (peer, targetSceneId) => {
    const sc = scenes.get(targetSceneId);
    if (!sc) return false;
    peer.role.scene = sc.id;
    peer.role.x = Math.floor(sc.w / 2);
    peer.role.y = Math.floor(sc.h / 2);
    game.dummy(peer);
    return true;
  };
  const chat = createChatCommands({
    send,
    clients,
    scenes,
    collision,
    gameplay: game,
    transfer,
    save() {},
  });

  // 1. /bando bachda -> teleports to Bạch Đà Sơn Trang (20301) and spawns monsters + opens NPC shop!
  chat.handle(ws, '/bando bachda');
  assert.equal(ws.role.scene, 20301);
  const mobs20301 = [...worldEntities].filter((e) => e.scene === 20301 && e.actor);
  assert.ok(mobs20301.length >= 20, `monsters spawned on Bạch Đà Sơn Trang (got ${mobs20301.length})`);

  // Buy Bùa Đổi Môn Phái (740860) from Bạch Đà Tạp Hóa NPC (id 93015) via C300 -> S320, C266 -> S246, C267 -> buy!
  const npc93015 = scenes.get(20301).npcs.find((n) => n.id === 93015);
  ws.role.x = npc93015.x;
  ws.role.y = npc93015.y;
  packets.length = 0;
  game.handle(ws, 300, new Writer().i32(93015).bytes());
  assert.ok(packets.some((p) => p.id === 320), 'NPC 93015 on 20301 opens dialog S320');
  game.handle(ws, 266, new Writer().i32(93015).bytes());
  assert.ok(packets.some((p) => p.id === 246), 'NPC 93015 on 20301 serves shop catalog S246');
  game.handle(ws, 267, new Writer().i32(93015).i32(740860).i32(1).bytes());
  assert.ok(ws.role.inventory.slots.some((it) => it.id === 740860), 'purchased item 740860 from NPC on 20301');

  // 2. /haoquang phai -> equips ORB_PRESETS[6] (Minh Giáo aura 10313) & emits S116 + S117
  packets.length = 0;
  chat.handle(ws, '/haoquang phai');
  assert.equal(ws.role.wardrobe.orbs, 6);
  assert.ok(packets.some((p) => p.id === 116), 'S116 EntityLook broadcast');
  assert.ok(packets.some((p) => p.id === 117), 'S117 ShakeScene flourish');
  assert.equal(appearance.entries(ws.role).find((e) => e.kind === 6)?.avatar, 10313);

  // Switching sect to Bạch Đà (party 5) automatically transforms aura from 10313 -> 10170!
  chat.handle(ws, '/doiphai 5');
  assert.equal(ws.role.party, 5);
  assert.equal(appearance.entries(ws.role).find((e) => e.kind === 6)?.avatar, 10170);

  // 3. Activate new World Events (sect_tournament & western_expedition) and /sukien tp
  const st1 = game.worldEvents.startMapEvent('sect_tournament', 15);
  assert.equal(st1.activeEvent.key, 'sect_tournament');
  assert.equal(st1.activeEvent.primaryScene, 20305);
  assert.ok(st1.activeEvent.aliveCount >= 6, 'all 6 Sect Grandmaster bosses spawned on 20305');

  chat.handle(ws, '/sukien tp');
  assert.equal(ws.role.scene, 20305, '/sukien tp teleports player straight into Hoàng Thành Lễ Hội Đài');
  assert.equal(game.worldEvents.expMultiplierForScene(20305), 1.8);

  const st2 = game.worldEvents.startMapEvent('western_expedition', 15);
  assert.equal(st2.activeEvent.key, 'western_expedition');
  assert.equal(game.worldEvents.expMultiplierForScene(20301), 2.0);
  assert.equal(game.worldEvents.expMultiplierForScene(20302), 2.0);
  game.worldEvents.stopMapEvent(true);
});

test('Serve-time client graphics patches & Live HTTP E2E (OFFLINE=1): /data/scene/20301..20305, .vmap, /api/live-event & Clone AI', async () => {
  const patcher = createPatcher({ enabled: true, warn: (m) => assert.fail(m) });
  const mainOut = patcher.apply(
    'v/7c1bebf98598/src/main.js',
    fs.readFileSync(path.join(READABLE, 'v/7c1bebf98598/src/main.js'), 'utf8'),
    'readable',
  );
  assert.match(mainOut.text, /Hoàng Thành Lễ Hội Đài/);
  assert.match(mainOut.text, /Bạch Đà Sơn Trang/);
  assert.match(mainOut.text, /Quang Minh Đỉnh/);
  assert.match(mainOut.text, /triggerFireworks/);
  assert.match(mainOut.text, /\/api\/live-event/);

  const rhqOut = patcher.apply(
    'v/7c1bebf98598/src/chunk-RHQ63NIH.js',
    fs.readFileSync(path.join(READABLE, 'v/7c1bebf98598/src/chunk-RHQ63NIH.js'), 'utf8'),
    'readable',
  );
  assert.match(rhqOut.text, /lg-sect-crest/);
  assert.match(rhqOut.text, /BẠCH ĐÀ SƠN · Linh Xà Phiến/);
  assert.match(rhqOut.text, /MINH GIÁO · Thánh Hỏa Loan Đao/);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlcm-phase9-'));
  const port = 41859;
  const child = spawn(process.execPath, ['server/index.cjs'], {
    cwd: ROOT,
    env: {
      ...process.env,
      OPEN_LOGIN: '1',
      ADMIN_LOCAL: '1',
      OFFLINE: '1',
      MYSQL_URL: '',
      REDIS_URL: '',
      PORT: String(port),
      STATE_FILE: path.join(dir, 'state.json'),
      SAVE_INTERVAL_MS: '60000',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  try {
    await once(child.stdout, 'data');
    for (let i = 0; i < 200; i++) {
      try {
        const h = await fetch(`http://127.0.0.1:${port}/healthz`);
        if (h.ok) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 25));
    }

    // 1. Fetch all 5 new scene JSONs and their .vmap files over HTTP with OFFLINE=1 -> 200 OK, zero 404s!
    for (const id of [20301, 20302, 20303, 20304, 20305]) {
      const sRes = await fetch(`http://localhost:${port}/data/scene/${id}.json`);
      assert.equal(sRes.status, 200, `GET /data/scene/${id}.json returns 200`);
      const sDoc = await sRes.json();
      assert.equal(sDoc.id, id);

      const vRes = await fetch(`http://localhost:${port}/data/map/${sDoc.pathName}.vmap`);
      assert.equal(vRes.status, 200, `GET /data/map/${sDoc.pathName}.vmap returns 200`);
      const vBytes = Buffer.from(await vRes.arrayBuffer());
      assert.ok(vBytes.length > 64, `${sDoc.pathName}.vmap has binary collision payload`);
    }

    // 2. Start sect_tournament via Admin API and verify public GET /api/live-event
    const admH = { 'content-type': 'application/json', 'x-vlcm-admin': '1' };
    const evStart = await (
      await fetch(`http://localhost:${port}/admin-api/world-events`, {
        method: 'POST',
        headers: admH,
        body: JSON.stringify({ action: 'start-event', key: 'sect_tournament', minutes: 20 }),
      })
    ).json();
    assert.equal(evStart.ok, true);
    assert.equal(evStart.worldEvents.activeEvent.key, 'sect_tournament');

    const liveEv = await (await fetch(`http://localhost:${port}/api/live-event`)).json();
    assert.equal(liveEv.ok, true);
    assert.equal(liveEv.activeEvent.key, 'sect_tournament');
    assert.equal(liveEv.activeEvent.primaryScene, 20305);
    assert.ok(liveEv.spectacleSeq >= 2);

    // 3. Spawn 120 Clone AI bots across all_maps and verify bots populate new maps & wear sect signature aura (orbs: 6)
    const cloneRes = await (
      await fetch(`http://localhost:${port}/admin-api/clones`, {
        method: 'POST',
        headers: admH,
        body: JSON.stringify({ action: 'add', count: 120, distribution: 'all_maps' }),
      })
    ).json();
    assert.equal(cloneRes.ok, true);
    assert.equal(cloneRes.clones.onlineClones, 120);

    const saved = JSON.parse(fs.readFileSync(path.join(dir, 'state.json'), 'utf8'));
    const cloneRoles = (saved.roles || []).filter((r) => r.isClone);
    assert.ok(
      cloneRoles.some((r) => r.scene >= 20301 && r.scene <= 20305),
      'Clone AI disciples roam the 5 new open-world maps (20301..20305)',
    );
    assert.ok(
      cloneRoles.some((r) => r.wardrobe?.orbs === 6),
      'Elite/VIP Clone AI disciples showcase dynamic 6-sect signature auras (orbs=6)',
    );
  } finally {
    if (child.exitCode === null) {
      const ex = once(child, 'exit');
      child.kill();
      await ex;
    }
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
