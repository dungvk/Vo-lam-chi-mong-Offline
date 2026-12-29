// Phase 10 Comprehensive Test Suite:
// Upgraded Map Graphics, 5 Additional High-Level Maps (20306..20310 -> 10 Expansion Maps Total),
// New Lv 150–260 Monsters (incl. Spirit EXP Beasts & Elites), and Fast High-Level Progression Verification.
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
const extraMaps = require('../src/gameplay/extra-maps.cjs');
const { requiredExp } = require('../src/gameplay/progression.cjs');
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

test('All 10 expansion maps (20301..20310): 100% local .vres tiles/smallMap/.vmap, verified Lv 95–260 monster models & decorative shrines', () => {
  const { scenes } = loadScenes(path.join(ROOT, 'resolved-data/scene'), [
    path.join(ROOT, 'resolved-data/scene-29ee050459b0'),
    EXTRA_SCENES_DIR,
  ]);
  assert.equal(scenes.size, 169, '144 base + 15 layer-29ee + 10 extra maps = 169 scenes');
  assert.equal(extraMaps.EXTRA_MAP_SPECS.length, 10);

  const collision = new CollisionMaps(scenes, path.join(ROOT, 'resolved-data/map'), [
    path.join(ROOT, 'resolved-data/map-29ee050459b0'),
  ]);

  let maxMonsterLevel = 0;
  for (const id of [20301, 20302, 20303, 20304, 20305, 20306, 20307, 20308, 20309, 20310]) {
    const sc = scenes.get(id);
    assert.ok(sc, `scene ${id} loaded`);
    const grid = collision.maps.get(id);
    assert.ok(grid, `collision grid loaded for ${id} (${sc.pathName})`);

    // Verify smallMap & every 200x200 tile exist locally in .vres
    assert.equal(onDiskRese(`smallmap/${sc.pathName}.jpg`), true, `${id} smallMap`);
    const maxZx = Math.ceil((sc.w * 25) / 200) - 1;
    const maxZy = Math.ceil((sc.h * 25) / 200) - 1;
    for (let zx = 0; zx <= maxZx; zx++) {
      for (let zy = 0; zy <= maxZy; zy++) {
        assert.equal(
          onDiskRese(`data/map1/${sc.pathName}/${zx}_${zy}.jpg`),
          true,
          `${id} (${sc.pathName}) tile ${zx}_${zy}.jpg`,
        );
      }
    }

    // Verify NPCs & portals stand on walkable tiles
    for (const npc of sc.npcs) {
      assert.equal(grid.solid(npc.x, npc.y), false, `${id} NPC ${npc.name} walkable`);
    }
    for (const tr of sc.trans) {
      assert.equal(grid.solid(tr.x, tr.y), false, `${id} portal (${tr.x},${tr.y}) walkable`);
      assert.ok(collision.maps.has(tr.target), `${id} portal target ${tr.target} exists`);
    }

    // Verify monsters: >= 30 per map, walkable, fast respawn 2.2s, verified .vres avatar model!
    const mobs = extraMaps.spawns(id, grid, require('../src/gameplay/monsters.cjs').rewards);
    assert.ok(mobs.length >= 30, `scene ${id} spawns >= 30 monsters (got ${mobs.length})`);
    for (const m of mobs) {
      assert.equal(grid.solid(m.x, m.y), false, `monster ${m.name} walkable`);
      assert.equal(m.respawnMs, 2200, 'fast 2.2s respawn on expansion maps');
      assert.equal(
        onDiskRese(`data/avatar/clothes/mid${m.model}.tse`) || onDiskRese(`data/avatar/body/mid${m.model}.tse`),
        true,
        `monster ${m.name} model mid${m.model} exists in .vres`,
      );
      if (m.level > maxMonsterLevel) maxMonsterLevel = m.level;
    }

    // Verify decorative shrine & portal banner landmarks exist and are walkable + non-combat
    const decs = extraMaps.decorations(id, grid);
    assert.ok(decs.length >= 5, `scene ${id} spawns >= 5 visual landmarks`);
    for (const d of decs) {
      assert.equal(grid.solid(d.x, d.y), false, `landmark on ${id} walkable`);
      assert.equal(d.actor, undefined, 'landmark is decorative non-combat entity');
    }
  }
  assert.equal(maxMonsterLevel, 260, 'new pinnacle monsters reach Level 260 on Thiên Đế Vạn Thần Điện');
});

test('Fast High-Level Progression Audit: 3–7 kills per level across Lv 90..195, Spirit Beast/Elite bonuses, Over-Level Surge & /lencap bay', () => {
  const { scenes } = loadScenes(path.join(ROOT, 'resolved-data/scene'), [
    path.join(ROOT, 'resolved-data/scene-29ee050459b0'),
    EXTRA_SCENES_DIR,
  ]);
  const collision = new CollisionMaps(scenes, path.join(ROOT, 'resolved-data/map'), [
    path.join(ROOT, 'resolved-data/map-29ee050459b0'),
  ]);

  // 1. Mathematical curve audit across every expansion tier: kills-per-level must be <= 8 even WITHOUT X2 events!
  for (const [lv, sceneId] of [
    [90, 20301],
    [110, 20302],
    [130, 20303],
    [145, 20304],
    [160, 20305],
    [170, 20306],
    [180, 20307],
    [188, 20308],
    [194, 20309],
    [199, 20310],
  ]) {
    const grid = collision.maps.get(sceneId);
    const mobs = extraMaps.spawns(sceneId, grid, require('../src/gameplay/monsters.cjs').rewards);
    const avgExp = mobs.reduce((s, m) => s + m.exp, 0) / mobs.length;
    const killsNeeded = Math.ceil(requiredExp(lv) / avgExp);
    assert.ok(
      killsNeeded <= 7,
      `At Lv ${lv} on map ${sceneId}, 1 level requires <= 7 kills without buffs (got ${killsNeeded}, avgExp=${Math.round(avgExp)})`,
    );
  }

  // 2. Real combat kill E2E: /lencap bay teleports to optimal map, killing 1 Elite/Spirit Beast on 20310 levels up Lv 195 -> 196+ & grants Zhenqi + Locked TPoint!
  const worldEntities = new Map();
  const world = new World({ enter() {}, leave() {} });
  const origAdd = world.add.bind(world);
  world.add = (ent) => {
    worldEntities.set(ent.id, ent);
    return origAdd(ent);
  };
  const packets = [];
  const send = (peer, id, fn) => {
    const w = new Writer();
    fn(w);
    packets.push({ peer, id, b: w.bytes() });
  };
  const ws = {
    ready: true,
    role: {
      id: 410001,
      name: 'KiếmThầnCàyCấp',
      party: 6,
      sex: 0,
      head: 12,
      level: 195,
      reincarnation: 3,
      exp: 0,
      scene: 20002,
      x: 70,
      y: 72,
      copper: 1_000_000,
      zhenqi: { now: 0, max: 1_000_000 },
      wallet: { gold: 0, locked: 0 },
      known: {},
    },
  };
  const clients = new Set([ws]);
  const game = createGameplay({ send, save() {}, world, collision, scenes, clients, enableSystemEvents: true });
  game.init(ws.role);
  ws.entity = { id: ws.role.id, scene: 20002, x: 70, y: 72, peer: ws };
  world.add(ws.entity);

  const transfer = (peer, targetSceneId) => {
    const sc = scenes.get(targetSceneId);
    if (!sc) return false;
    if (peer.entity) world.remove(peer.entity);
    peer.role.scene = sc.id;
    peer.role.x = Math.floor(sc.w / 2);
    peer.role.y = Math.floor(sc.h / 2);
    game.dummy(peer);
    peer.entity = { id: peer.role.id, scene: sc.id, x: peer.role.x, y: peer.role.y, peer };
    world.add(peer.entity);
    return true;
  };
  const chat = createChatCommands({ send, clients, scenes, collision, gameplay: game, transfer, save() {} });

  // /lencap bay sends Lv 195 CS 3 player straight to Thiên Đế Vạn Thần Điện (20310) monster ground!
  chat.handle(ws, '/lencap bay');
  assert.equal(ws.role.scene, 20310, '/lencap bay picks pinnacle map 20310');
  assert.equal(collision.maps.get(20310).solid(ws.role.x, ws.role.y), false, 'landed on walkable training spot');

  // Activate celestial_ascent (+150% EXP -> X2.5 EXP on 20306..20310)
  const evSt = game.worldEvents.startMapEvent('celestial_ascent', 15);
  assert.equal(evSt.activeEvent.key, 'celestial_ascent');
  assert.equal(game.worldEvents.expMultiplierForScene(20310), 2.5);

  // Slay 1 Lv 260 【Thần Phạt】Cửu Thiên Huyền Đế Chiến Hồn -> jumps multiple levels in a single kill + gains Zhenqi & Locked Gold!
  const eliteEnt = [...worldEntities.values()].find((e) => e.scene === 20310 && e.actor?.cfgId === 931005);
  assert.ok(eliteEnt, 'Lv 260 Elite spawned on 20310');
  ws.role.x = eliteEnt.x;
  ws.role.y = eliteEnt.y;
  world.move(ws.entity, eliteEnt.x, eliteEnt.y);
  eliteEnt.actor.hp = 1;
  game.handle(ws, 6, new Writer().u32(eliteEnt.id).bytes());

  assert.ok(ws.role.level >= 198, `Lv 195 jumped to Lv ${ws.role.level} from 1 pinnacle elite kill during Celestial Ascent`);
  assert.ok(ws.role.zhenqi.now >= 1050, `gained Zhenqi from monster kill (${ws.role.zhenqi.now})`);
  assert.ok(ws.role.wallet.locked >= 22, `gained TP Khóa from elite kill (${ws.role.wallet.locked})`);

  // Buy Lv 120 Minh Giáo weapon (101761) from Thiên Công Thần Tượng (id 93102) on 20310
  const blacksmith = scenes.get(20310).npcs.find((n) => n.id === 93102);
  ws.role.x = blacksmith.x;
  ws.role.y = blacksmith.y;
  game.handle(ws, 266, new Writer().i32(93102).bytes());
  game.handle(ws, 267, new Writer().i32(93102).i32(101761).i32(1).bytes());
  assert.ok(ws.role.inventory.slots.some((it) => it.id === 101761), 'bought Lv 120 weapon from NPC on 20310');

  game.worldEvents.stopMapEvent(true);
  game.effects.close();
  game.jump.close();
});

test('Client Map Graphics Patches & Live HTTP E2E (OFFLINE=1) for 20306..20310', async () => {
  const patcher = createPatcher({ enabled: true, warn: (m) => assert.fail(m) });
  const mainOut = patcher.apply(
    'v/7c1bebf98598/src/main.js',
    fs.readFileSync(path.join(READABLE, 'v/7c1bebf98598/src/main.js'), 'utf8'),
    'readable',
  );
  assert.match(mainOut.text, /THIÊN ĐẾ VẠN THẦN ĐIỆN/);
  assert.match(mainOut.text, /HOÀNG LĂNG ĐỊA CUNG/);
  assert.match(mainOut.text, /HOA SƠN TUYỆT ĐỈNH/);
  assert.match(mainOut.text, /TÀNG LONG BÍCH THỦY ĐÀM/);
  assert.match(mainOut.text, /THÁI CỰC LƯỠNG NGHI TRẬN/);
  assert.match(mainOut.text, /divine_thunder/);
  assert.match(mainOut.text, /sword_qi/);
  assert.match(mainOut.text, /dragon_mist/);
  assert.match(mainOut.text, /taiji_stars/);
  assert.match(mainOut.text, /\/lencap bay/);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlcm-phase10-'));
  const port = 41862;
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

    for (const id of [20306, 20307, 20308, 20309, 20310]) {
      const sRes = await fetch(`http://localhost:${port}/data/scene/${id}.json`);
      assert.equal(sRes.status, 200, `GET /data/scene/${id}.json 200 OK`);
      const sDoc = await sRes.json();
      const vRes = await fetch(`http://localhost:${port}/data/map/${sDoc.pathName}.vmap`);
      assert.equal(vRes.status, 200, `GET /data/map/${sDoc.pathName}.vmap 200 OK`);
    }

    const admH = { 'content-type': 'application/json', 'x-vlcm-admin': '1' };
    const cloneRes = await (
      await fetch(`http://localhost:${port}/admin-api/clones`, {
        method: 'POST',
        headers: admH,
        body: JSON.stringify({ action: 'add', count: 160, distribution: 'all_maps' }),
      })
    ).json();
    assert.equal(cloneRes.ok, true);
    const saved = JSON.parse(fs.readFileSync(path.join(dir, 'state.json'), 'utf8'));
    assert.ok(
      (saved.roles || []).some((r) => r.isClone && r.scene >= 20306 && r.scene <= 20310),
      'Clone AI disciples populate the 5 new pinnacle maps (20306..20310)',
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
