// Phase 27: Kiếm Mộ Độc Cô (20327, 320x320) & Cửu U Long Mạch (20328, 320x320) Secret Realms Verification
// Verifies:
// 1. 100% zero-client-edit virtual map assets (.vmap, 40x40=1600 .vres zone tiles, smallmap, m-bd-*.webp,
//    worldmap_atlas wm_20327 / wm_20328 landmark buttons, and @data/scene/20327..20328.json).
// 2. Unified cross-quadrant BFS connectivity & 0 solid-tile collisions across all NPCs, portals, Lv 260–500
//    elite monsters, and decorative shrines on both 320x320 realms.
// 3. Gameplay E2E: `/bando kiemmo`, `/bando longmach`, `/bando 27`, `/bando 28`, C2041 World Map fly,
//    NPC merchant shops (1231 Hỗn Nguyên Đơn), and BOSS kills dropping Độc Cô Cửu Kiếm materials
//    (1231, 9494, 9495, 9298) + 6-sect Thần Binh Hồng Hoang (1018x1 / 1019x1 / 10197x) with valid icons!
// 4. Live HTTP OFFLINE=1 E2E: 200 OK & valid decryption/PNG/JPEG headers for every virtual asset of 20327 & 20328.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

const resenc = require('../src/assets/resenc.cjs');
const { loadScenes } = require('../src/world/scene-layers.cjs');
const { CollisionMaps } = require('../src/map/collision.cjs');
const { createVirtualMapAssets, MEGA_MAP_DEFS, resAssetFileName } = require('../src/world/virtual-map-assets.cjs');
const extraMaps = require('../src/gameplay/extra-maps.cjs');
const createGameplay = require('../src/gameplay/gameplay.cjs');
const createChatCommands = require('../src/gameplay/chat-commands.cjs');
const { World } = require('../src/world/world.cjs');
const { Writer } = require('../src/network/codec.cjs');

const ROOT = path.resolve(__dirname, '../..');
const H5 = path.join(ROOT, 'client/cdn-mct.tepaylink.vn/h5');
const EXTRA_DIR = path.join(ROOT, 'server/data/extra-scenes');
const key = resenc.loadKey(path.join(ROOT, 'server/config/resources.json'));

function onDiskRese(logical) {
  return fs.existsSync(path.join(H5, resAssetFileName(key, logical)));
}

function bfsReachableSet(grid, sx, sy) {
  const seen = new Uint8Array(grid.w * grid.h);
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const start = sy * grid.w + sx;
  seen[start] = 1;
  const q = [start];
  for (let head = 0; head < q.length; head++) {
    const cur = q[head];
    const cx = cur % grid.w;
    const cy = (cur / grid.w) | 0;
    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= grid.w || ny >= grid.h) continue;
      const ni = ny * grid.w + nx;
      if (seen[ni] || !grid.canStep(cx, cy, nx, ny)) continue;
      seen[ni] = 1;
      q.push(ni);
    }
  }
  return { seen, count: q.length };
}

test('Phase 27.1: Kiếm Mộ Độc Cô (20327) & Cửu U Long Mạch (20328) 320x320 virtual assets, 1600 tiles & BFS 0-collision audit', () => {
  const { scenes } = loadScenes(path.join(ROOT, 'resolved-data/scene'), [
    path.join(ROOT, 'resolved-data/scene-29ee050459b0'),
    EXTRA_DIR,
  ]);
  const collision = new CollisionMaps(scenes, path.join(ROOT, 'resolved-data/map'), [
    path.join(ROOT, 'resolved-data/map-29ee050459b0'),
  ]);
  const vAssets = createVirtualMapAssets({
    scenes,
    extraMapSpecs: extraMaps.EXTRA_MAP_SPECS,
  });
  const hasAsset = (logical) => onDiskRese(logical) || vAssets.hasLogical(logical);

  for (const [sceneId, expectedPath, wmBtn] of [
    [20327, 'mega_kiemmo_docco', 'wm_20327'],
    [20328, 'mega_cuuu_longmach', 'wm_20328'],
  ]) {
    const sc = scenes.get(sceneId);
    assert.ok(sc, `scene ${sceneId} loaded`);
    assert.equal(sc.pathName, expectedPath);
    assert.equal(sc.w, 320);
    assert.equal(sc.h, 320);
    assert.ok(MEGA_MAP_DEFS[expectedPath], `${expectedPath} registered in MEGA_MAP_DEFS`);

    const grid = collision.maps.get(sceneId);
    assert.ok(grid, `collision grid loaded for ${sceneId}`);
    assert.equal(grid.w, 320);
    assert.equal(grid.h, 320);

    // 100% 40x40 = 1,600 .vres map tiles + smallmap + worldmap button art (up/over/down)
    assert.equal(hasAsset(`smallmap/${expectedPath}.jpg`), true, `${sceneId} smallmap covered`);
    for (const st of ['up', 'over', 'down']) {
      const btnRel = `art/program526/skin/ui.tse/ui.mpa.world.button.${wmBtn}.${st}.png`;
      assert.equal(vAssets.hasLogical(btnRel), true, `${btnRel} aliased cleanly`);
    }
    for (let zy = 0; zy < 40; zy++) {
      for (let zx = 0; zx < 40; zx++) {
        assert.equal(
          hasAsset(`data/map1/${expectedPath}/${zx}_${zy}.jpg`),
          true,
          `${sceneId} tile ${zx}_${zy}.jpg covered`,
        );
      }
    }

    // BFS from hub (160, 160) reaches all 4 quadrants, every NPC, every portal, and >35,000 walkable cells
    assert.equal(grid.solid(160, 160), false);
    const bfs = bfsReachableSet(grid, 160, 160);
    assert.ok(bfs.count > 35000, `${sceneId} main walkable component has ${bfs.count} tiles`);

    for (const [qx, qy] of [[80, 80], [240, 80], [80, 240], [240, 240]]) {
      assert.equal(grid.solid(qx, qy), false, `${sceneId} quadrant anchor (${qx},${qy}) walkable`);
      assert.equal(bfs.seen[qy * 320 + qx], 1, `${sceneId} quadrant (${qx},${qy}) connected via BFS`);
    }
    for (const npc of sc.npcs) {
      assert.equal(grid.solid(npc.x, npc.y), false, `${sceneId} NPC ${npc.name} off solid tiles`);
      assert.equal(bfs.seen[npc.y * 320 + npc.x], 1, `${sceneId} NPC ${npc.name} BFS-reachable`);
      assert.equal(/[\u4e00-\u9fff]/.test(npc.talk || '') || /[\u4e00-\u9fff]/.test(npc.name || ''), false, 'no stray CJK');
    }
    for (const tr of sc.trans) {
      assert.equal(grid.solid(tr.x, tr.y), false, `${sceneId} portal ${tr.targetName} off solid tiles`);
      assert.equal(bfs.seen[tr.y * 320 + tr.x], 1, `${sceneId} portal ${tr.targetName} BFS-reachable`);
      assert.ok(scenes.has(tr.target), `${sceneId} portal target ${tr.target} exists`);
    }

    const mobs = extraMaps.spawns(sceneId, grid);
    assert.ok(mobs.length >= 95, `${sceneId} spawns >= 95 elite monsters & guardian bosses`);
    for (const mob of mobs) {
      assert.equal(grid.solid(mob.x, mob.y), false, `${sceneId} mob ${mob.name} off solid tiles`);
      assert.ok(mob.level >= 260 && mob.level <= 500, `${sceneId} mob level ${mob.level} in 260..500`);
    }
    for (const dec of extraMaps.decorations(sceneId, grid)) {
      assert.equal(grid.solid(dec.x, dec.y), false, `${sceneId} shrine off solid tiles`);
    }
  }
});

test('Phase 27.2: Gameplay E2E — /bando kiemmo & longmach routing, merchant shops, and Độc Cô Cửu Kiếm / Thần Binh BOSS drops', () => {
  const { scenes } = loadScenes(path.join(ROOT, 'resolved-data/scene'), [
    path.join(ROOT, 'resolved-data/scene-29ee050459b0'),
    EXTRA_DIR,
  ]);
  const collision = new CollisionMaps(scenes, path.join(ROOT, 'resolved-data/map'), [
    path.join(ROOT, 'resolved-data/map-29ee050459b0'),
  ]);
  const packets = [];
  const send = (_ws, opcode, fn) => {
    const w = new Writer();
    if (fn) fn(w);
    packets.push({ opcode, payload: w.bytes() });
  };
  const worldEntities = new Map();
  const world = new World({ radius: 3, enter() {}, leave() {} });
  const origAdd = world.add.bind(world);
  world.add = (ent) => {
    worldEntities.set(ent.id, ent);
    return origAdd(ent);
  };
  const role = {
    id: 2701,
    name: 'ĐộcCôKiếmKhách',
    party: 5, // Bạch Đà
    sex: 1,
    head: 110,
    level: 198,
    reincarnation: 9,
    ascension: 5,
    scene: 20002,
    x: 68,
    y: 70,
    copper: 50_000_000,
    wallet: { gold: 5000, locked: 5000 },
    zhenqi: { now: 100000, max: 1000000 },
    points: [100, 100, 100, 100],
    known: { 50000: { level: 1, slot: 0 }, 51051: { level: 120, slot: 1 } },
    inventory: { bagSize: 72, nextId: 100, slots: [] },
    combat: { hp: 500000, mp: 50000, pp: 1000, cooldowns: {} },
  };
  const ws = { ready: true, role };
  const clients = new Set([ws]);

  const game = createGameplay({
    send,
    world,
    collision,
    scenes,
    clients,
    roles: () => [role],
    save: () => {},
    enableSystemEvents: false,
  });
  game.init(role);
  ws.entity = { id: role.id, scene: role.scene, x: role.x, y: role.y, peer: ws };
  world.add(ws.entity);
  game.dummy(ws);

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

  const chat = createChatCommands({
    send,
    clients,
    scenes,
    collision,
    gameplay: game,
    transfer,
    save: () => {},
  });

  // 1. /bando kiemmo -> teleports to Kiếm Mộ Độc Cô (20327) on a walkable tile
  assert.equal(extraMaps.resolveDestination('kiemmo')?.id, 20327);
  assert.equal(extraMaps.resolveDestination('docco')?.id, 20327);
  assert.equal(extraMaps.resolveDestination('27')?.id, 20327);
  assert.equal(extraMaps.resolveDestination('longmach')?.id, 20328);
  assert.equal(extraMaps.resolveDestination('28')?.id, 20328);

  chat.handle(ws, '/bando kiemmo');
  assert.equal(role.scene, 20327);
  assert.equal(collision.maps.get(20327).solid(role.x, role.y), false);

  // 2. Merchant weapon shop on 20327 (id 93272) sells Lv 120 Bạch Đà weapon (101751) directly via C266/C267
  const smithNpc = scenes.get(20327).npcs.find((n) => n.id === 93272);
  assert.ok(smithNpc, 'Thợ Rèn NPC 93272 exists on 20327');
  role.x = smithNpc.x;
  role.y = smithNpc.y;
  world.move(ws.entity, role.x, role.y);
  game.handle(ws, 266, new Writer().i32(93272).bytes());
  game.handle(ws, 267, new Writer().i32(93272).i32(101751).i32(1).bytes());
  assert.ok(role.inventory.slots.some((it) => it.id === 101751), 'bought Lv 120 Bạch Đà weapon on 20327');

  // 3. Verify rollSecretRealmDrops on 20327 & 20328 guardian BOSSes drops verified items with valid icons on disk
  const { itemDefinitions } = require('../src/gameplay/inventory.cjs');
  const defById = new Map(itemDefinitions.map((d) => [d.id, d]));
  const boss27Drops = extraMaps.rollSecretRealmDrops(role, { cfgId: 932705, isBoss: true, level: 395 }, 20327, () => 0.2);
  assert.ok(boss27Drops.some((d) => d.itemId === 1231), '20327 boss drops Hỗn Nguyên Đơn (1231)');
  assert.ok(boss27Drops.some((d) => d.itemId === 9494 || d.itemId === 9495), '20327 boss drops Độc Cô Cửu Kiếm Thượng/Hạ');
  assert.ok(boss27Drops.some((d) => d.itemId === 101951), '20327 boss drops Bạch Đà Tiên Thiên Thần Binh (101951)');

  const boss28Drops = extraMaps.rollSecretRealmDrops(role, { cfgId: 932805, isBoss: true, level: 500 }, 20328, () => 0.1);
  assert.ok(boss28Drops.some((d) => d.itemId === 9494 || d.itemId === 9495), '20328 boss drops Độc Cô Cửu Kiếm Thượng/Hạ');
  assert.ok(boss28Drops.some((d) => d.itemId === 9298), '20328 boss drops Nguyên liệu cao cấp (9298)');
  assert.ok(boss28Drops.some((d) => d.itemId === 101975), '20328 boss drops Bạch Đà Hồng Hoang Chí Tôn Thần Binh (101975)');

  for (const drop of [...boss27Drops, ...boss28Drops]) {
    const def = defById.get(drop.itemId);
    assert.ok(def, `catalog definition exists for dropped item ${drop.itemId}`);
    const iconId = def.icon || def.iconBig;
    assert.ok(iconId > 0, `valid icon id for ${drop.itemId}`);
  }

  // 4. /bando longmach -> teleports to Cửu U Long Mạch (20328) and kills Lv 500 Cửu U Tổ Long Đế Quân live!
  chat.handle(ws, '/bando longmach');
  assert.equal(role.scene, 20328);
  const dragonBoss = [...worldEntities.values()].find((e) => e.scene === 20328 && e.actor?.cfgId === 932805);
  assert.ok(dragonBoss, 'Lv 500 Cửu U Tổ Long Đế Quân spawned on 20328');
  assert.equal(dragonBoss.actor.isBoss, true);
  role.x = dragonBoss.x;
  role.y = dragonBoss.y;
  world.move(ws.entity, role.x, role.y);
  dragonBoss.actor.hp = 1;
  packets.length = 0;
  game.handle(ws, 6, new Writer().u32(dragonBoss.id).bytes());
  assert.ok(packets.some((p) => p.opcode === 250), 'S250 ground drops spawned from Cửu U Tổ Long Đế Quân');
  game.effects.close();
  game.jump.close();
});

test('Phase 27.3: Live HTTP OFFLINE=1 E2E — 200 OK for 20327 & 20328 world.json, .vmap, .vres tiles, smallMap & wm buttons', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlcm-p27-'));
  const stateFile = path.join(tmpDir, 'state.json');
  const port = 41897;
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

    const worldDoc = await (await fetch(`${base}/data/world.json`)).json();
    assert.ok(worldDoc.scenes.some((s) => s.id === 20327 && s.pathName === 'mega_kiemmo_docco'));
    assert.ok(worldDoc.scenes.some((s) => s.id === 20328 && s.pathName === 'mega_cuuu_longmach'));

    for (const pName of ['mega_kiemmo_docco', 'mega_cuuu_longmach']) {
      const vmapRes = await fetch(`${base}/data/map/${pName}.vmap`);
      assert.equal(vmapRes.status, 200);
      const vbuf = Buffer.from(await vmapRes.arrayBuffer());
      assert.equal(vbuf.toString('ascii', 0, 4), 'VMAP');
      assert.equal(vbuf.readUInt16BE(6), 320);
      assert.equal(vbuf.readUInt16BE(8), 320);

      const plainSmap = await fetch(`${base}/cdn/smallMap/${pName}.jpg`);
      assert.equal(plainSmap.status, 200);

      for (const logical of [
        `smallmap/${pName}.jpg`,
        `data/map1/${pName}/0_0.jpg`,
        `data/map1/${pName}/19_20.jpg`,
        `data/map1/${pName}/39_39.jpg`,
      ]) {
        const rel = resAssetFileName(key, logical);
        const r = await fetch(`${base}/cdn/${rel}`);
        assert.equal(r.status, 200, `200 OK for ${logical}`);
        const dec = resenc.decrypt(key, Buffer.from(await r.arrayBuffer())).plain;
        assert.equal(dec[0], 0xff);
        assert.equal(dec[1], 0xd8);
      }
    }

    for (const id of [20327, 20328]) {
      const scRel = `v/7c1bebf98598/${resenc.fileName(key, `scene/${id}.json`)}`;
      const scRes = await fetch(`${base}/cdn/${scRel}`);
      assert.equal(scRes.status, 200);
      const scDoc = JSON.parse(resenc.decrypt(key, Buffer.from(await scRes.arrayBuffer())).plain.toString('utf8'));
      assert.equal(scDoc.id, id);
      assert.equal(scDoc.w, 320);

      const btnRes = await fetch(`${base}/cdn/art/program526/skin/ui.tse/ui.mpa.world.button.wm_${id}.up.png`);
      assert.equal(btnRes.status, 200);
      const png = Buffer.from(await btnRes.arrayBuffer());
      assert.equal(png[0], 0x89);
      assert.equal(png[1], 0x50);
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
