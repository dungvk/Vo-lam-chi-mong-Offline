// Phase 11 Comprehensive Test Suite:
// 8 Additional Open-World Maps (20311..20318 -> 18 Expansion Maps Total, 177 Server Scenes),
// 4 Colossal 320x320 Mega-Continents (4x Standard Area, 40x40=1600 Virtual .vres Zone Tiles Each),
// Lv 270–300 Four Mythic Guardians, Wide-Angle Camera Zoom, Enlarged Minimap & Giant 35-Node World Map (M).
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
const resenc = require('../src/assets/resenc.cjs');
const {
  MEGA_MAP_DEFS,
  resAssetFileName,
  createVirtualMapAssets,
} = require('../src/world/virtual-map-assets.cjs');
const createGameplay = require('../src/gameplay/gameplay.cjs');
const createChatCommands = require('../src/gameplay/chat-commands.cjs');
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

test('8 new maps (20311..20318) incl. 4 colossal 320x320 Mega-Continents: 100% tile coverage, cross-quadrant BFS walkability, 80+ mobs & Lv 300 Tứ Linh', () => {
  const { scenes } = loadScenes(path.join(ROOT, 'resolved-data/scene'), [
    path.join(ROOT, 'resolved-data/scene-29ee050459b0'),
    EXTRA_SCENES_DIR,
  ]);
  assert.equal(scenes.size, 185, '144 base + 15 layer-29ee + 26 expansion maps = 185 scenes');
  assert.equal(extraMaps.EXTRA_MAP_SPECS.length, 26);
  assert.equal(extraMaps.SANCTUARY_DESTINATIONS.length, 30);

  const collision = new CollisionMaps(scenes, path.join(ROOT, 'resolved-data/map'), [
    path.join(ROOT, 'resolved-data/map-29ee050459b0'),
  ]);
  const vAssets = createVirtualMapAssets({
    scenes,
    extraMapSpecs: extraMaps.EXTRA_MAP_SPECS,
  });

  const hasTile = (logical) => onDiskRese(logical) || vAssets.hasLogical(logical);
  let maxMobLevel = 0;

  for (const id of [20311, 20312, 20313, 20314, 20315, 20316, 20317, 20318]) {
    const sc = scenes.get(id);
    assert.ok(sc, `scene ${id} exists`);
    const grid = collision.maps.get(id);
    assert.ok(grid, `collision grid exists for ${id} (${sc.pathName})`);
    assert.equal(grid.w, sc.w);
    assert.equal(grid.h, sc.h);

    if (id >= 20315) {
      assert.equal(sc.w, 320, `Mega-Continent ${id} width is 320`);
      assert.equal(sc.h, 320, `Mega-Continent ${id} height is 320 (102,400 cells = 4x standard 160x160)`);
      assert.ok(MEGA_MAP_DEFS[sc.pathName], `${sc.pathName} registered in MEGA_MAP_DEFS`);
    }

    // Verify smallMap + EVERY 200x200 zone tile (up to 40x40 = 1600 tiles per Mega-Map)
    assert.equal(hasTile(`smallmap/${sc.pathName}.jpg`), true, `${id} smallMap covered`);
    const maxZx = Math.ceil((sc.w * 25) / 200) - 1;
    const maxZy = Math.ceil((sc.h * 25) / 200) - 1;
    for (let zy = 0; zy <= maxZy; zy++) {
      for (let zx = 0; zx <= maxZx; zx++) {
        assert.equal(
          hasTile(`data/map1/${sc.pathName}/${zx}_${zy}.jpg`),
          true,
          `${id} (${sc.pathName}) missing zone tile ${zx}_${zy}`,
        );
      }
    }

    // Verify NPCs & portals stand on walkable tiles
    assert.ok(sc.npcs.length >= (id >= 20315 ? 8 : 4), `${id} has full NPC roster`);
    for (const npc of sc.npcs) {
      assert.equal(grid.solid(npc.x, npc.y), false, `${id} NPC ${npc.name} (${npc.x},${npc.y}) walkable`);
    }
    assert.ok(sc.trans.length >= (id >= 20315 ? 5 : 3), `${id} has world portals`);
    for (const tr of sc.trans) {
      assert.equal(grid.solid(tr.x, tr.y), false, `${id} portal (${tr.x},${tr.y}) walkable`);
      assert.ok(collision.maps.has(tr.target), `${id} portal target ${tr.target} has collision grid`);
    }

    // On 320x320 Mega-Continents, prove single-component 4-directional walkability from primary NPC hub to all 4 quadrant hubs & every NPC/portal!
    if (id >= 20315) {
      const seedX = sc.npcs[0].x, seedY = sc.npcs[0].y;
      const vis = new Uint8Array(grid.w * grid.h);
      const queue = [seedY * grid.w + seedX];
      vis[seedY * grid.w + seedX] = 1;
      let reachable = 0;
      for (let qi = 0; qi < queue.length; qi++) {
        const cur = queue[qi];
        const x = cur % grid.w;
        const y = (cur / grid.w) | 0;
        reachable++;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < grid.w && ny < grid.h && !vis[ny * grid.w + nx] && !grid.solid(nx, ny)) {
            vis[ny * grid.w + nx] = 1;
            queue.push(ny * grid.w + nx);
          }
        }
      }
      assert.ok(reachable >= 70000, `Mega-Continent ${id} has >= 70,000 natural connected walkable tiles (got ${reachable})`);
      for (const anchor of [...sc.npcs, ...sc.trans]) {
        assert.equal(
          vis[anchor.y * grid.w + anchor.x],
          1,
          `Mega-Continent ${id} anchor (${anchor.x},${anchor.y}) is continuously reachable on foot from central plaza (160,160)`,
        );
      }
    }

    // Verify dense monster spawns & verified .vres models
    const mobs = extraMaps.spawns(id, grid, require('../src/gameplay/monsters.cjs').rewards);
    const minExpectedMobs = id >= 20315 ? 80 : 35;
    assert.ok(mobs.length >= minExpectedMobs, `scene ${id} spawns >= ${minExpectedMobs} mobs (got ${mobs.length})`);
    for (const m of mobs) {
      assert.equal(grid.solid(m.x, m.y), false, `mob ${m.name} walkable`);
      assert.equal(
        onDiskRese(`data/avatar/clothes/mid${m.model}.tse`) || onDiskRese(`data/avatar/body/mid${m.model}.tse`),
        true,
        `mob ${m.name} model mid${m.model} exists in .vres`,
      );
      if (m.level > maxMobLevel) maxMobLevel = m.level;
    }

    // Verify monumental landmarks (Golden Tree, Du Long Blade, Hero Statues, Banners)
    const decs = extraMaps.decorations(id, grid);
    assert.ok(decs.length >= (id >= 20315 ? 14 : 5), `scene ${id} spawns monumental landmarks`);
  }

  assert.equal(maxMobLevel, 300, 'Pinnacle monsters on Cửu Thiên Hồng Hoang Thánh Vực reach Level 300');
});

test('Gameplay E2E on 320x320 Mega-Continents: /bando 15..18, /lencap bay for CS 4..9, honghoang_continent X3.0 EXP Event & Lv 300 kill', () => {
  const { scenes } = loadScenes(path.join(ROOT, 'resolved-data/scene'), [
    path.join(ROOT, 'resolved-data/scene-29ee050459b0'),
    EXTRA_SCENES_DIR,
  ]);
  const collision = new CollisionMaps(scenes, path.join(ROOT, 'resolved-data/map'), [
    path.join(ROOT, 'resolved-data/map-29ee050459b0'),
  ]);
  const worldEntities = new Map();
  const world = new World({ radius: 3, enter() {}, leave() {} });
  const origAdd = world.add.bind(world);
  world.add = (ent) => {
    worldEntities.set(ent.id, ent);
    return origAdd(ent);
  };
  const send = () => {};
  const ws = {
    ready: true,
    role: {
      id: 511001,
      name: 'HồngHoangĐếTôn',
      party: 6,
      sex: 0,
      head: 12,
      level: 195,
      reincarnation: 6,
      exp: 0,
      scene: 20002,
      x: 70,
      y: 72,
      copper: 5_000_000,
      zhenqi: { now: 0, max: 5_000_000 },
      wallet: { gold: 500, locked: 500 },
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
    peer.role.x = sc.npcs?.[0]?.x ?? Math.floor(sc.w / 2);
    peer.role.y = (sc.npcs?.[0]?.y ?? Math.floor(sc.h / 2)) + 2;
    game.dummy(peer);
    peer.entity = { id: peer.role.id, scene: sc.id, x: peer.role.x, y: peer.role.y, peer };
    world.add(peer.entity);
    return true;
  };
  const chat = createChatCommands({ send, clients, scenes, collision, gameplay: game, transfer, save() {} });

  // 1. /bando tayvuc -> teleports to Tây Vực Đại Hoang Châu (20315, 320x320)
  chat.handle(ws, '/bando tayvuc');
  assert.equal(ws.role.scene, 20315);
  assert.ok(ws.entity.visible.size >= 20, `wide radius=3 AOI immediately sees >= 20 entities around central plaza (got ${ws.entity.visible.size})`);

  // 2. /lencap bay for Lv 195 CS 6 picks pinnacle 320x320 Mega-Continent 20318 (Cửu Thiên Hồng Hoang Thánh Vực)!
  chat.handle(ws, '/lencap bay');
  assert.equal(ws.role.scene, 20318);

  // 3. Start honghoang_continent World Event (+200% -> X3.0 EXP across all 4 Mega-Continents!)
  const evSt = game.worldEvents.startMapEvent('honghoang_continent', 15);
  assert.equal(evSt.activeEvent.key, 'honghoang_continent');
  assert.equal(game.worldEvents.expMultiplierForScene(20318), 3.0);

  // 4. Slay 1 Lv 300 【Thái Cổ Thần Vương】Hồng Hoang Sáng Thế Đế Tôn -> reaches Lv 200 immediately + +2100 Zhenqi + +38 Locked TP!
  const godMob = [...worldEntities.values()].find((e) => e.scene === 20318 && e.actor?.cfgId === 931805);
  assert.ok(godMob, 'Lv 300 Thái Cổ Thần Vương spawned on 20318');
  ws.role.x = godMob.x;
  ws.role.y = godMob.y;
  world.move(ws.entity, godMob.x, godMob.y);
  godMob.actor.hp = 1;
  game.handle(ws, 6, new Writer().u32(godMob.id).bytes());

  assert.equal(ws.role.level, 200, 'Lv 195 reaches Lv 200 pinnacle from Lv 300 god-beast kill during X3.0 event');
  assert.ok(ws.role.zhenqi.now >= 2100, 'gained >= 2100 Zhenqi');
  assert.ok(ws.role.wallet.locked >= 538, 'gained +38 Locked TPoint');

  // 5. Buy Bạch Đà Lv 120 weapon (101751) from Hồng Hoang Thần Chú Tôn (id 93182) at (154, 162)
  const smith = scenes.get(20318).npcs.find((n) => n.id === 93182);
  ws.role.x = smith.x;
  ws.role.y = smith.y;
  game.handle(ws, 266, new Writer().i32(93182).bytes());
  game.handle(ws, 267, new Writer().i32(93182).i32(101751).i32(1).bytes());
  assert.ok(ws.role.inventory.slots.some((it) => it.id === 101751), 'purchased Lv 120 weapon on 20318');

  game.worldEvents.stopMapEvent(true);
  game.effects.close();
  game.jump.close();
});

test('Client Zoom / Large World Map Patches & Live HTTP E2E (OFFLINE=1): encrypted world.json, 320x320 .vmap & 4-quadrant .vres tiles return 200 OK', async () => {
  const patcher = createPatcher({ enabled: true, warn: (m) => assert.fail(m) });

  const glOut = patcher.apply(
    'v/7c1bebf98598/src/chunk-ORW3IGBX.js',
    fs.readFileSync(path.join(READABLE, 'v/7c1bebf98598/src/chunk-ORW3IGBX.js'), 'utf8'),
    'readable',
  );
  assert.match(glOut.text, /q = 0\.35,/);
  assert.match(glOut.text, /W = 0\.35,/);

  const mainOut = patcher.apply(
    'v/7c1bebf98598/src/main.js',
    fs.readFileSync(path.join(READABLE, 'v/7c1bebf98598/src/main.js'), 'utf8'),
    'readable',
  );
  assert.match(mainOut.text, /p0 = 540,/);
  assert.match(mainOut.text, /hdt = 16,/);
  assert.match(mainOut.text, /CỬU CHÂU VÂN MỘNG TIÊN CẢNH/);
  assert.match(mainOut.text, /applyCamZoom/);

  const atlasOut = patcher.apply(
    'v/7c1bebf98598/src/chunk-NIOVY62M.js',
    fs.readFileSync(path.join(READABLE, 'v/7c1bebf98598/src/chunk-NIOVY62M.js'), 'utf8'),
    'readable',
  );
  for (const id of [20301, 20305, 20310, 20311, 20314, 20315, 20316, 20317, 20318]) {
    assert.match(atlasOut.text, new RegExp(`x\\(${id},`), `World Map Pt atlas includes scene ${id}`);
  }

  const wmCssOut = patcher.apply(
    'v/7c1bebf98598/css/worldmap.css',
    fs.readFileSync(path.join(H5, 'v/7c1bebf98598/css/worldmap.css'), 'utf8'),
  );
  assert.match(wmCssOut.text, /width:1080px/);
  assert.match(wmCssOut.text, /width:552px;height:550px/);
  assert.match(wmCssOut.text, /width:812px;height:550px/);

  // Boot live server with OFFLINE=1 and verify all virtual .vres & plain map endpoints + Clone AI on Mega-Continents!
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlcm-p11-'));
  const stateFile = path.join(tmpDir, 'state.json');
  const port = 41873;
  const child = spawn(process.execPath, ['server/index.cjs'], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      OFFLINE: '1',
      OPEN_LOGIN: '1',
      ADMIN_LOCAL: '1',
      MYSQL_URL: '',
      REDIS_URL: '',
      STATE_FILE: stateFile,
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
    const base = `http://127.0.0.1:${port}`;
    const key = resenc.loadKey(path.join(ROOT, 'server/config/resources.json'));

    // 1. Plain & encrypted @data/world.json contain all 18 expansion scenes (144 + 18 = 162 world graph scenes)
    const plainWorldRes = await fetch(`${base}/data/world.json`);
    assert.equal(plainWorldRes.status, 200);
    const plainWorld = await plainWorldRes.json();
    assert.equal(plainWorld.scenes.length, 170, '144 original + 26 expansion scenes in world.json');
    assert.ok(plainWorld.scenes.some((s) => s.id === 20318 && s.name === 'Cửu Châu Vân Mộng Tiên Cảnh'));

    const encWorldRel = `v/7c1bebf98598/${resenc.fileName(key, 'world.json')}`;
    const encWorldRes = await fetch(`${base}/cdn/${encWorldRel}`);
    assert.equal(encWorldRes.status, 200);
    const decWorld = JSON.parse(resenc.decrypt(key, Buffer.from(await encWorldRes.arrayBuffer())).plain.toString('utf8'));
    assert.equal(decWorld.scenes.length, 170);

    // 2. Encrypted @data/scene/20318.json .vres succeeds directly with 200 OK (zero fallback 404!)
    const encSceneRel = `v/7c1bebf98598/${resenc.fileName(key, 'scene/20318.json')}`;
    const encSceneRes = await fetch(`${base}/cdn/${encSceneRel}`);
    assert.equal(encSceneRes.status, 200);
    const decScene = JSON.parse(resenc.decrypt(key, Buffer.from(await encSceneRes.arrayBuffer())).plain.toString('utf8'));
    assert.equal(decScene.w, 320);
    assert.equal(decScene.h, 320);

    // 3. Plain & encrypted @data/map/custom_mega_honghoang.vmap return valid 320x320 VMAP
    const vmapRes = await fetch(`${base}/data/map/custom_mega_honghoang.vmap`);
    assert.equal(vmapRes.status, 200);
    const vmapBuf = Buffer.from(await vmapRes.arrayBuffer());
    assert.equal(vmapBuf.toString('ascii', 0, 4), 'VMAP');
    assert.equal(vmapBuf.readUInt16BE(6), 320);
    assert.equal(vmapBuf.readUInt16BE(8), 320);

    const encVmapRel = `v/7c1bebf98598/${resenc.fileName(key, 'map/custom_mega_honghoang.vmap')}`;
    const encVmapRes = await fetch(`${base}/cdn/${encVmapRel}`);
    assert.equal(encVmapRes.status, 200);
    const decVmap = resenc.decrypt(key, Buffer.from(await encVmapRes.arrayBuffer())).plain;
    assert.equal(decVmap.readUInt16BE(6), 320);

    // 4. Brand-new AI Wuxia .mappak smallMaps & zone tiles (both 160x160 and 320x320) return 200 OK encrypted JPEGs!
    for (const logical of [
      'smallmap/custom_viennguyet.jpg',
      'smallmap/custom_vannguyet.jpg',
      'smallmap/custom_vosong.jpg',
      'smallmap/custom_lientram.jpg',
      'smallmap/custom_mega_honghoang.jpg',
      'smallmap/custom_mega_tayvuc.jpg',
      'smallmap/custom_mega_conluan.jpg',
      'smallmap/custom_mega_chienquoc.jpg',
      'data/map1/custom_viennguyet/0_0.jpg',
      'data/map1/custom_vannguyet/19_19.jpg',
      'data/map1/custom_vosong/10_10.jpg',
      'data/map1/custom_lientram/15_8.jpg',
      'data/map1/custom_mega_honghoang/0_0.jpg',
      'data/map1/custom_mega_honghoang/25_8.jpg',
      'data/map1/custom_mega_honghoang/7_28.jpg',
      'data/map1/custom_mega_honghoang/39_39.jpg',
      'data/map1/custom_mega_tayvuc/31_33.jpg',
      'data/map1/custom_mega_conluan/22_24.jpg',
      'data/map1/custom_mega_chienquoc/35_19.jpg',
    ]) {
      const rel = resAssetFileName(key, logical);
      const r = await fetch(`${base}/cdn/${rel}`);
      assert.equal(r.status, 200, `HTTP 200 for ${logical}`);
      const dec = resenc.decrypt(key, Buffer.from(await r.arrayBuffer())).plain;
      assert.equal(dec[0], 0xff, `${logical} decrypts to JPEG 0xff`);
      assert.equal(dec[1], 0xd8, `${logical} decrypts to JPEG 0xd8`);
    }

    // 5. Verify Clone AI populates the new 320x320 Mega-Continents (20315..20318) cleanly
    const cloneRes = await (
      await fetch(`http://localhost:${port}/admin-api/clones`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-vlcm-admin': '1' },
        body: JSON.stringify({ action: 'add', count: 180, distribution: 'all_maps' }),
      })
    ).json();
    assert.equal(cloneRes.ok, true);
    const saved = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    assert.ok(
      (saved.roles || []).some((r) => r.isClone && r.scene >= 20315 && r.scene <= 20318),
      'Clone AI heroes populate the 4 colossal 320x320 Mega-Continents (20315..20318)',
    );
  } finally {
    if (child.exitCode === null) {
      const ex = once(child, 'exit');
      child.kill();
      await ex;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
