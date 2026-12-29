// Phase 12 Comprehensive Test Suite:
// 1. 8 Brand-New Cosmic, Mythological & Primordial Open-World Maps (20319..20326 -> 26 Expansion Maps, 185 Server Scenes):
//    - Tam Giới: U Minh Địa Phủ (20319, 240x240), Nam Thiên Môn Linh Tiêu Thiên Đình (20320, 240x240), Tu La Huyết Hải Ma Giới (20321, 320x320)
//    - Chư Thiên & Vũ Trụ: Tam Thập Tam Thiên Đâu Suất Tử Tiêu (20322, 320x320), Cửu Thiên Tinh Hà Vũ Trụ Tinh Đấu (20323, 320x320)
//    - Hồng Hoang & Thiên Địa Khai Thiên: Thái Cổ Hồng Hoang Bất Chu Sơn (20324, 360x360 = 45x45 = 2,025 tiles!),
//      Thiên Địa Huyền Hoàng Càn Khôn Giới (20325, 320x320), Hỗn Độn Khai Thiên Bàn Cổ Thánh Vực (20326, 360x360, Lv 500 Gods, X20.0 EXP!)
// 2. Lục Trùng Phi Thăng Tam Giới & Hồng Hoang (ascension.cjs, /phithang [ok|xem|bay], Admin ACTIONS.ascension) + 2 Cosmic World Events (X3.5 & X4.0 EXP).
// 3. Map Engine Bug Fixes:
//    - Zone tile GPU texture keepalive (!alz.tex guard prevents thrashing loaded tiles outside 2-zone margin)
//    - Removed phantom (70,72) portals from 20002 in world.json; native C2040/C2041 free fly (gold=0, status=1) for >= 20301
//    - Octile A* heuristic + wide nearestWalkable(f=44) & findPath(420000) for 360x360 worlds
//    - 43-node 5-Realm World Map Atlas with zero bounding-box overlaps + gate canvas click fix + auto-close World Map on teleport.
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
const ascensionModule = require('../src/gameplay/ascension.cjs');
const { ACTIONS } = require('../src/admin/actions.cjs');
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

test('8 new Tam Giới · 33 Thiên · Vũ Trụ · Hồng Hoang · Thiên Địa maps (20319..20326, up to 360x360 = 2025 tiles): 100% tile coverage, unified BFS walkability & Lv 500 Gods', () => {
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

  const expectedDims = {
    20319: 240,
    20320: 240,
    20321: 320,
    20322: 320,
    20323: 320,
    20324: 360,
    20325: 320,
    20326: 360,
  };
  let maxMobLevel = 0;

  for (const [idStr, dim] of Object.entries(expectedDims)) {
    const id = Number(idStr);
    const sc = scenes.get(id);
    assert.ok(sc, `scene ${id} exists`);
    assert.equal(sc.w, dim, `scene ${id} width=${dim}`);
    assert.equal(sc.h, dim, `scene ${id} height=${dim}`);
    assert.ok(MEGA_MAP_DEFS[sc.pathName], `${sc.pathName} registered in MEGA_MAP_DEFS`);

    const grid = collision.maps.get(id);
    assert.ok(grid, `collision grid loaded for ${id}`);
    assert.equal(grid.w, dim);
    assert.equal(grid.h, dim);

    // 100% smallMap + every 200x200 zone tile (up to 45x45 = 2,025 tiles on 360x360!)
    assert.equal(hasTile(`smallmap/${sc.pathName}.jpg`), true, `${id} smallMap covered`);
    const maxZ = Math.ceil((dim * 25) / 200) - 1;
    for (let zy = 0; zy <= maxZ; zy++) {
      for (let zx = 0; zx <= maxZ; zx++) {
        assert.equal(
          hasTile(`data/map1/${sc.pathName}/${zx}_${zy}.jpg`),
          true,
          `${id} (${sc.pathName}) missing zone tile ${zx}_${zy}`,
        );
      }
    }

    // Walkable NPCs & portals + single unified 4-directional connected component across floating sky-bridges/starlight roads!
    assert.equal(sc.npcs.length, 8, `${id} has 8 realm NPCs`);
    assert.equal(sc.trans.length, 5, `${id} has 5 realm portals`);

    const seedX = sc.npcs[0].x, seedY = sc.npcs[0].y;
    assert.equal(grid.solid(seedX, seedY), false, `${id} primary hub walkable`);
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
    const minOpen = dim >= 360 ? 72000 : dim >= 320 ? 45000 : 28000;
    assert.ok(reachable >= minOpen, `scene ${id} (${dim}x${dim}) has >= ${minOpen} connected walkable cells (got ${reachable})`);
    for (const anchor of [...sc.npcs, ...sc.trans]) {
      assert.equal(grid.solid(anchor.x, anchor.y), false, `${id} anchor (${anchor.x},${anchor.y}) walkable`);
      assert.equal(vis[anchor.y * grid.w + anchor.x], 1, `${id} anchor (${anchor.x},${anchor.y}) reachable on foot from hub`);
    }

    // Monster spawns & verified .vres avatar models
    const mobs = extraMaps.spawns(id, grid, require('../src/gameplay/monsters.cjs').rewards);
    const minMobs = dim >= 360 ? 110 : dim >= 320 ? 95 : 50;
    assert.ok(mobs.length >= minMobs, `scene ${id} spawns >= ${minMobs} mobs (got ${mobs.length})`);
    for (const m of mobs) {
      assert.equal(grid.solid(m.x, m.y), false);
      assert.equal(
        onDiskRese(`data/avatar/clothes/mid${m.model}.tse`) || onDiskRese(`data/avatar/body/mid${m.model}.tse`),
        true,
        `mob ${m.name} model mid${m.model} exists in .vres`,
      );
      if (m.level > maxMobLevel) maxMobLevel = m.level;
    }

    // Monumental landmarks scale cleanly across 240x240, 320x320, and 360x360
    const decs = extraMaps.decorations(id, grid);
    assert.ok(decs.length >= 14, `scene ${id} spawns >= 14 landmarks`);
  }

  assert.equal(maxMobLevel, 500, 'Pinnacle primordial monsters on Hỗn Độn Khai Thiên reach Level 500');
});

test('Phi Thăng Tam Giới & Hồng Hoang (/phithang 1..6), Cosmic World Events (X3.5 & X4.0 EXP), /lencap bay scaling & Lv 500 Bàn Cổ kill E2E', () => {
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
      id: 612001,
      name: 'BànCổĐạoTổ',
      party: 2,
      sex: 0,
      head: 11,
      level: 196,
      reincarnation: 9,
      ascension: 0,
      exp: 0,
      scene: 20002,
      x: 70,
      y: 72,
      copper: 900_000_000,
      zhenqi: { now: 950_000, max: 1_000_000 },
      wallet: { gold: 500, locked: 1000 },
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
    peer.role.y = sc.npcs?.[0]?.y ?? Math.floor(sc.h / 2);
    game.dummy(peer);
    peer.entity = { id: peer.role.id, scene: sc.id, x: peer.role.x, y: peer.role.y, peer };
    world.add(peer.entity);
    return true;
  };
  const chat = createChatCommands({ send, clients, scenes, collision, gameplay: game, transfer, save() {} });

  // 1. /phithang ok -> ascends to Tier 1 (Địa Tiên Minh Giới) WITHOUT resetting character level!
  const beforeStats = game.stats(ws.role);
  chat.handle(ws, '/phithang ok');
  assert.equal(ws.role.ascension, 1, 'ascended to Tier 1');
  assert.equal(ws.role.level, 196, 'Phi Thăng preserves character level (no reset to 60)');
  const afterStats = game.stats(ws.role);
  assert.equal(afterStats.atk, beforeStats.atk + 8000, '+8,000 ATK added directly to stats(r)');
  assert.equal(afterStats.hp, beforeStats.hp + 150000, '+150,000 HP added directly to stats(r)');
  assert.equal(ascensionModule.expMultiplier(ws.role), 1.15);

  // 2. /phithang bay -> teleports directly to Tier 1 home realm U Minh Địa Phủ (20319)
  chat.handle(ws, '/phithang bay');
  assert.equal(ws.role.scene, 20319);

  // 3. Admin action sets Phi Thăng Tier 6 (Hỗn Độn Khai Thiên Đạo Tổ) -> /lencap bay picks 20326 (360x360 Hỗn Độn Khai Thiên)!
  const adminMsg = ACTIONS.ascension.run(ws.role, { tier: 6 });
  assert.match(adminMsg, /Tầng 6\/6/);
  assert.equal(ascensionModule.expMultiplier(ws.role), 2.5);
  chat.handle(ws, '/lencap bay');
  assert.equal(ws.role.scene, 20326, '/lencap bay routes Tier 6 Immortal straight to 20326 Hỗn Độn Khai Thiên');

  // 4. Start Cosmic World Event vutru_khaitien (+300% -> X4.0 EXP on 20323..20326) & slay Lv 500 Bàn Cổ Khai Thiên Đạo Tổ!
  const evSt = game.worldEvents.startMapEvent('vutru_khaitien', 15);
  assert.equal(evSt.activeEvent.key, 'vutru_khaitien');
  assert.equal(game.worldEvents.expMultiplierForScene(20326), 4.0);

  const panguMob = [...worldEntities.values()].find((e) => e.scene === 20326 && e.actor?.cfgId === 932605);
  assert.ok(panguMob, 'Lv 500 Bàn Cổ Khai Thiên Đạo Tổ spawned on 20326');
  assert.equal(panguMob.actor.level, 500);
  ws.role.x = panguMob.x;
  ws.role.y = panguMob.y;
  world.move(ws.entity, panguMob.x, panguMob.y);
  panguMob.actor.hp = 1;
  game.handle(ws, 6, new Writer().u32(panguMob.id).bytes());

  assert.equal(ws.role.level, 200, 'reaches Lv 200 immediately from Lv 500 Creation God kill');
  assert.ok(ws.role.wallet.locked >= 1000 + 4000 + 145, 'received +145 Locked TPoint from Lv 500 kill');

  // 5. Verify NPC weapon shop on 20326 (id 93262) works cleanly
  const smith = scenes.get(20326).npcs.find((n) => n.id === 93262);
  ws.role.x = smith.x;
  ws.role.y = smith.y;
  game.handle(ws, 266, new Writer().i32(93262).bytes());
  game.handle(ws, 267, new Writer().i32(93262).i32(101761).i32(1).bytes());
  assert.ok(ws.role.inventory.slots.some((it) => it.id === 101761), 'bought Lv 120 Minh Giáo blade on 20326');

  game.worldEvents.stopMapEvent(true);
  game.effects.close();
  game.jump.close();
});

test('Map Engine Bug Fixes Audit: 43 non-overlapping World Map nodes, Octile A*, zone texture keepalive, no phantom 20002 portals & OFFLINE=1 360x360 HTTP/Fly E2E', async () => {
  const patcher = createPatcher({ enabled: true, warn: (m) => assert.fail(m) });

  // 1. Verify chunk-JCWZ3BKM.js pathfinding patches (f=44, v=44, x=420000, admissible Octile heuristic)
  const jcwOut = patcher.apply(
    'v/7c1bebf98598/src/chunk-JCWZ3BKM.js',
    fs.readFileSync(path.join(READABLE, 'v/7c1bebf98598/src/chunk-JCWZ3BKM.js'), 'utf8'),
    'readable',
  );
  assert.match(jcwOut.text, /\["nearestWalkable"\]\(c, d, f = 44\)/);
  assert.match(jcwOut.text, /\["reachableNear"\]\(j, p, q, u, v = 44\)/);
  assert.match(jcwOut.text, /\["findPath"\]\(j, p, q, v, x = 420000\)/);
  assert.match(jcwOut.text, /ax > ay \? ax \* 10 \+ ay \* 4 : ay \* 10 \+ ax \* 4/);

  // 2. Verify main.js zone cache keepalive (!alz.tex), 5-realm switcher, gate canvas click & autoclose hook
  const mainOut = patcher.apply(
    'v/7c1bebf98598/src/main.js',
    fs.readFileSync(path.join(READABLE, 'v/7c1bebf98598/src/main.js'), 'utf8'),
    'readable',
  );
  assert.match(mainOut.text, /GW = 640,/);
  assert.match(mainOut.text, /!alz\.tex &&/);
  assert.match(mainOut.text, /wm-realm-bar/);
  assert.match(mainOut.text, /__vlcmCloseWorldMap/);
  assert.match(mainOut.text, /am6\.kind === "gate"\) al2\.travelTo\(\{ sceneId: am6\.gate\.target \}\)/);

  // 3. Verify all 43 nodes in chunk-NIOVY62M.js Pt atlas fit inside 812x550 and expansion nodes have ZERO pairwise overlap!
  const atlasOut = patcher.apply(
    'v/7c1bebf98598/src/chunk-NIOVY62M.js',
    fs.readFileSync(path.join(READABLE, 'v/7c1bebf98598/src/chunk-NIOVY62M.js'), 'utf8'),
    'readable',
  );
  const nodeRe = /x\((\d+),\s*"[^"]*",\s*"[^"]*",\s*(\d+),\s*(\d+),\s*(\d+),\s*(\d+),/g;
  const boxes = [];
  let m;
  while ((m = nodeRe.exec(atlasOut.text)) !== null) {
    boxes.push({ id: +m[1], x: +m[2], y: +m[3], w: +m[4], h: +m[5] });
  }
  assert.equal(boxes.length, 43, 'World Map Pt atlas has all 43 nodes (17 classic + 26 expansion/cosmic)');
  for (const b of boxes) {
    assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= 812 && b.y + b.h <= 550, `node ${b.id} fits inside 812x550`);
  }
  const expBoxes = boxes.filter((b) => b.id >= 20301);
  assert.equal(expBoxes.length, 26);
  for (let i = 0; i < expBoxes.length; i++) {
    for (let j = i + 1; j < expBoxes.length; j++) {
      const a = expBoxes[i], b = expBoxes[j];
      const overlap = a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
      assert.equal(overlap, false, `expansion nodes ${a.id} and ${b.id} do not overlap on World Map`);
    }
  }

  // 4. Live HTTP E2E with OFFLINE=1: verify zero phantom portals on 20002 in world.json & 360x360 .vres tiles (44_44.jpg)!
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlcm-p12-'));
  const stateFile = path.join(tmpDir, 'state.json');
  const port = 41874;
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

    const worldDoc = await (await fetch(`${base}/data/world.json`)).json();
    assert.equal(worldDoc.scenes.length, 170, '144 base + 26 expansion/cosmic scenes in world.json');
    const td = worldDoc.scenes.find((s) => s.id === 20002);
    assert.equal(
      td.trans.some((t) => t.target >= 20301),
      false,
      'Bug Fix Verified: 20002 in world.json has ZERO phantom (70,72) portals missing on server',
    );

    // 360x360 VMAP & far corner tile 44_44.jpg (45x45 grid!) decrypt cleanly under OFFLINE=1
    const vmapBuf = Buffer.from(await (await fetch(`${base}/data/map/custom_khaitien_honduon.vmap`)).arrayBuffer());
    assert.equal(vmapBuf.toString('ascii', 0, 4), 'VMAP');
    assert.equal(vmapBuf.readUInt16BE(6), 360);
    assert.equal(vmapBuf.readUInt16BE(8), 360);

    for (const logical of [
      'smallmap/custom_tamgioi_diaphu.jpg',
      'smallmap/custom_tamgioi_thiendinh.jpg',
      'smallmap/custom_tamgioi_tulagioi.jpg',
      'smallmap/custom_vutru_tamthaptamthien.jpg',
      'smallmap/custom_vutru_tinhha.jpg',
      'smallmap/custom_honghoang_batchuson.jpg',
      'smallmap/custom_thiendia_huyenhoang.jpg',
      'smallmap/custom_khaitien_honduon.jpg',
      'data/map1/custom_tamgioi_diaphu/29_29.jpg',
      'data/map1/custom_vutru_tinhha/39_39.jpg',
      'data/map1/custom_honghoang_batchuson/44_44.jpg',
      'data/map1/custom_khaitien_honduon/44_44.jpg',
    ]) {
      const rel = resAssetFileName(key, logical);
      const r = await fetch(`${base}/cdn/${rel}`);
      assert.equal(r.status, 200, `HTTP 200 for ${logical}`);
      const dec = resenc.decrypt(key, Buffer.from(await r.arrayBuffer())).plain;
      assert.equal(dec[0], 0xff);
      assert.equal(dec[1], 0xd8);
    }
  } finally {
    if (child.exitCode === null) {
      const ex = once(child, 'exit');
      child.kill();
      await ex;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
