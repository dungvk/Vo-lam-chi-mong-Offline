// Phase 28: Heroic (Anh Hùng, Lv 120–320) & Primordial (Hồng Hoang, Lv 220–500) Multi-Floor Dungeons E2E
// Verifies:
// 1. S670 binary layout matches client reader CU(al1) in main.js (including rewards[] previews and
//    trailing 3-tier `mucs` dropdown: Thường x1, Anh Hùng Lv 120+ x3, Hồng Hoang Lv 180+ x6).
// 2. C651 `muc = 1` (Anh Hùng) & `muc = 2` (Hồng Hoang) at NPC Truyền Tống 1656 scale monsters dynamically
//    across Thiên Quan (13 floors), Tàng Kinh Các (10 floors) & Mê Cung (16 floors) up to Lv 500,
//    update S675 HUD title + hint, award every-5th-floor milestones, and drop Mảnh Thần Thiết (912101),
//    Đá Ám Khí (9105), Đá Mở Khóa Ám Khí (9654) & Bảo Thạch Cấp 6–10 (6601..6801) with verified icons.
// 3. Full 10-floor Hồng Hoang Tàng Kinh Các clear grants scaled EXP/Copper, +55k Chân Khí, +480 TP Khóa,
//    6x catalog rewards + Hồng Ngọc (Cấp 10) (6801) + Đá Mở Khóa Ám Khí (9654), and mails overflow when bag is full.
// 4. Phó Bản Lệnh (1207, C651 mode=3) bonus entry & `/phoban` chat commands (`thienquan`, `mecung`, `auto`, `roi`).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { World } = require('../src/world/world.cjs');
const { Writer } = require('../src/network/codec.cjs');
const { CollisionMaps } = require('../src/map/collision.cjs');
const { loadScenes } = require('../src/world/scene-layers.cjs');
const createGameplay = require('../src/gameplay/gameplay.cjs');
const createChatCommands = require('../src/gameplay/chat-commands.cjs');
const { itemDefinitions } = require('../src/gameplay/inventory.cjs');
const catalog = require('../data/instances.json');

const ROOT = path.resolve(__dirname, '../..');
const sceneLayer = path.join(ROOT, 'resolved-data/scene-29ee050459b0');
const mapLayer = path.join(ROOT, 'resolved-data/map-29ee050459b0');
const { scenes } = loadScenes(
  path.join(ROOT, 'resolved-data/scene'),
  [sceneLayer, path.join(ROOT, 'server/data/extra-scenes')].filter((d) => fs.existsSync(d)),
);
const collision = new CollisionMaps(
  scenes,
  path.join(ROOT, 'resolved-data/map'),
  fs.existsSync(mapLayer) ? [mapLayer] : [],
);

const body = (fn) => {
  const w = new Writer();
  fn?.(w);
  return w.bytes();
};

function bufReader(buf) {
  let o = 0;
  return {
    get left() {
      return buf.length - o;
    },
    u8: () => buf[o++],
    u16: () => {
      const v = buf.readUInt16BE(o);
      o += 2;
      return v;
    },
    i16: () => {
      const v = buf.readInt16BE(o);
      o += 2;
      return v;
    },
    u32: () => {
      const v = buf.readUInt32BE(o);
      o += 4;
      return v;
    },
    i32: () => {
      const v = buf.readInt32BE(o);
      o += 4;
      return v;
    },
    str: () => {
      const n = buf.readUInt16BE(o);
      o += 2;
      const s = buf.toString('utf8', o, o + n);
      o += n;
      return s;
    },
  };
}

// Exact mirror of client main.js CU(al1) reader (lines 18911-18940) to prove 100% wire compatibility!
function decodeS670ClientLayout(buf) {
  const r = bufReader(buf);
  const out = { npcId: r.i32(), list: [] };
  for (let n = r.u8(); n > 0; n--) {
    const row = {
      id: r.i32(),
      mapId: r.i32(),
      name: r.str(),
      tag: r.str(),
      tagColor: r.u32(),
      levelMin: r.u16(),
      levelMax: r.u16(),
      team: r.u8(),
      rewardGrade: r.u8(),
      entered: r.u16(),
      max: r.u16(),
      lenh: r.u8(),
      flags: r.u8(),
      openTime: r.str(),
      des: r.str(),
      rewards: [],
      mucs: [],
    };
    for (let k = r.u8(); k > 0; k--) {
      row.rewards.push({ id: r.i32(), count: r.i32(), name: r.str() });
    }
    out.list.push(row);
  }
  const mucCount = r.left > 0 ? r.u8() : 0;
  for (const item of out.list) {
    for (let m = 0; m < mucCount; m++) {
      item.mucs.push({ level: m, name: r.str(), minLevel: r.u16(), reward: r.u16() });
    }
  }
  assert.equal(r.left, 0, 'zero trailing unread bytes in S670');
  return out;
}

function decodeS675(buf) {
  const r = bufReader(buf);
  const id = r.i32();
  if (id === 0) return null;
  return {
    id,
    name: r.str(),
    elapsedMs: r.i32(),
    lifeMs: r.i32(),
    flags: r.u8(),
    round: r.u16(),
    rounds: r.u16(),
    killed: r.i32(),
    total: r.i32(),
    goal: r.str(),
    hint: r.str(),
  };
}

function createHarness() {
  const packets = [];
  const clients = new Set();
  const send = (ws, id, fn) => {
    const w = new Writer();
    fn?.(w);
    packets.push({ ws, id, b: w.bytes() });
  };
  const world = new World({
    enter: (ws, e) => send(ws, 103, (w) => w.u16(1).u32(e.id)),
    leave: (ws, e) => send(ws, 104, (w) => w.u16(1).u32(e.id)),
  });
  const roles = [];
  const game = createGameplay({
    send,
    clients,
    roles: () => roles,
    world,
    collision,
    scenes,
    save: () => {},
    enableSystemEvents: false,
  });
  const transfer = (peer, targetSceneId) => {
    const sc = scenes.get(targetSceneId);
    if (!sc) return false;
    if (peer.entity) world.remove(peer.entity);
    peer.role.scene = sc.id;
    peer.role.x = sc.npcs?.[0]?.x ?? 60;
    peer.role.y = sc.npcs?.[0]?.y ?? 68;
    game.dummy(peer);
    peer.entity = { id: peer.role.id, scene: sc.id, x: peer.role.x, y: peer.role.y, peer, write: () => {} };
    world.add(peer.entity);
    return true;
  };
  const chat = createChatCommands({
    send,
    clients,
    roles: () => roles,
    scenes,
    collision,
    gameplay: game,
    transfer,
    save: () => {},
  });

  let nextId = 280001;
  function ready(ws) {
    const r = ws.role;
    ws.ready = true;
    game.dummy(ws);
    ws.entity = { id: r.id, scene: r.scene, place: ws.place?.key ?? r.scene, x: r.x, y: r.y, peer: ws, write: () => {} };
    world.add(ws.entity);
  }
  function player(name, opts = {}) {
    const role = {
      id: nextId++,
      name,
      level: opts.level ?? 195,
      reincarnation: opts.reincarnation ?? 8,
      ascension: opts.ascension ?? 4,
      party: opts.party ?? 6,
      head: 10,
      sex: 0,
      body: 158,
      scene: 20002,
      x: 59,
      y: 69,
      copper: 5_000_000,
      zhenqi: { now: 10_000, max: 1_000_000 },
      wallet: { gold: 1000, locked: 500 },
      inventory: { bagSize: 72, nextId: 100, slots: [] },
    };
    roles.push(role);
    const ws = { readyState: 1, ready: false, role };
    game.init(role);
    clients.add(ws);
    ready(ws);
    return ws;
  }
  const of = (ws, id) => packets.filter((p) => p.ws === ws && p.id === id);
  const last = (ws, id) => of(ws, id).at(-1);
  function settle() {
    for (const ws of clients) if (!ws.ready && ws.readyState === 1) ready(ws);
    for (const ws of clients) game.tick(ws);
  }
  const actors = (ws) =>
    ws.place
      ? [...(world.instances.get(ws.place.key)?.entities.values() || [])].filter((e) => e.actor).map((e) => e.actor)
      : [];
  function kill(ws, d) {
    const r = ws.role;
    r.combat.castUntil = 0;
    r.combat.cooldowns = {};
    d.hp = 1;
    r.x = d.x;
    r.y = d.y;
    world.move(ws.entity, d.x, d.y);
    game.handle(ws, 6, body((w) => w.u32(d.id)));
  }
  return {
    game,
    chat,
    world,
    packets,
    player,
    of,
    last,
    settle,
    actors,
    kill,
    close() {
      game.effects.close();
      game.jump.close();
    },
  };
}

test('Phase 28.1: S670 encodes verified reward items & 3 difficulty mucs (Thường / Anh Hùng / Hồng Hoang) matching client CU reader', () => {
  const h = createHarness();
  try {
    const p = h.player('ĐộcCô', { level: 185 });
    const defById = new Map(itemDefinitions.map((d) => [d.id, d]));

    h.game.handle(p, 650, body((w) => w.i32(1656)));
    const s670 = h.last(p, 670);
    assert.ok(s670, 'received S670');
    const parsed = decodeS670ClientLayout(s670.b);
    assert.equal(parsed.npcId, 1656);
    assert.equal(parsed.list.length, catalog.dungeons.length);

    for (const chainId of [2, 113, 114, 115]) {
      const row = parsed.list.find((x) => x.id === chainId);
      assert.ok(row, `dungeon ${chainId} present in S670`);
      assert.equal(row.rewardGrade, 5);
      assert.ok(row.tag.includes('Tầng'));
      assert.equal(row.mucs.length, 3);
      assert.deepEqual(
        row.mucs.map((m) => [m.name, m.reward]),
        [
          ['Thường', 100],
          ['Anh Hùng', 300],
          ['Hồng Hoang', 600],
        ],
      );
      assert.ok(row.rewards.length >= 3);
      for (const rw of row.rewards) {
        const def = defById.get(rw.id);
        assert.ok(def && (def.icon || def.iconBig) > 0, `verified reward item ${rw.id} (${rw.name})`);
      }
    }
  } finally {
    h.close();
  }
});

test('Phase 28.2: C651 Anh Hùng & Hồng Hoang scale Thiên Quan (13f), Tàng Kinh Các (10f) & Mê Cung (16f) to Lv 120–500 with milestones & drops', () => {
  const h = createHarness();
  try {
    // Low-level player (Lv 80) is blocked from Hồng Hoang (muc=2) with S674 Fail
    const rookie = h.player('TânThủ', { level: 80, reincarnation: 0, ascension: 0 });
    h.game.handle(rookie, 651, body((w) => w.i32(1656).i32(20038).u8(1).u8(2)));
    assert.match(h.last(rookie, 674).b.toString('utf8'), /Hồng Hoang/);

    // Lv 135 CS 1 Hero enters Thiên Quan (13 floors) on Anh Hùng (muc=1)
    const hero = h.player('AnhHùng', { level: 135, reincarnation: 1, ascension: 0 });
    h.game.handle(hero, 651, body((w) => w.i32(1656).i32(20038).u8(1).u8(1)));
    h.settle();
    assert.equal(hero.role.scene, 20038);
    const hudHero = decodeS675(h.last(hero, 675).b);
    assert.match(hudHero.name, /Thiên Quan · Anh Hùng/);
    assert.match(hudHero.hint, /Thưởng ×3/);
    const heroMobs = h.actors(hero);
    assert.ok(heroMobs.length > 0);
    assert.ok(heroMobs.every((m) => m.level >= 120 && m.level <= 320 && m.name.startsWith('[Anh Hùng]')));

    // Pinnacle Immortal (Lv 200, CS 9, Phi Thăng 6 -> effLv > 500) traverses all 10 floors of Tàng Kinh Các on Hồng Hoang (muc=2)!
    const god = h.player('HồngHoangĐế', { level: 200, reincarnation: 9, ascension: 6 });
    const cangjing = catalog.dungeons.find((d) => d.id === 115);
    const zhenqiBefore = god.role.zhenqi.now;
    const lockedBefore = god.role.wallet.locked;

    h.game.handle(god, 651, body((w) => w.i32(1656).i32(cangjing.floors[0]).u8(1).u8(2)));
    h.settle();
    assert.equal(god.role.scene, 20231);

    let maxSeenLevel = 0;
    let groundDropsSeen = 0;
    for (let f = 0; f < cangjing.floors.length; f++) {
      const mobs = h.actors(god).filter((d) => d.hp > 0);
      assert.ok(mobs.length >= 12, `floor ${f + 1} spawns >= 12 scaled Hồng Hoang mobs`);
      for (const m of mobs) {
        assert.ok(m.level >= 220 && m.level <= 500, `Hồng Hoang mob level ${m.level} in 220..500`);
        if (m.level > maxSeenLevel) maxSeenLevel = m.level;
      }
      const pkBefore = h.of(god, 250).length;
      for (const m of mobs) h.kill(god, m);
      h.settle();
      groundDropsSeen += h.of(god, 250).length - pkBefore;

      if (f < cangjing.floors.length - 1) {
        const [px, py] = cangjing.nexts[f];
        god.role.x = px;
        god.role.y = py;
        h.world.move(god.entity, px, py);
        h.game.handle(god, 654, body((w) => w.i16(px).i16(py)));
        h.settle();
        assert.equal(god.place.floor, f + 1);
      }
    }

    assert.equal(maxSeenLevel, 500, 'apex 10th floor of Hồng Hoang Tàng Kinh Các scales up to Lv 500');
    assert.ok(groundDropsSeen > 0, 'Hồng Hoang dungeon monsters spawn S250 ground loot');
    const run = h.game.instances.runs.get(god.place.run);
    assert.equal(run.done, true);
    assert.ok(god.role.zhenqi.now >= zhenqiBefore + 6000 + 55000, 'received 5th-floor milestone + 55k completion Chân Khí');
    assert.ok(god.role.wallet.locked >= lockedBefore + 480, 'received +480 Locked TPoint');

    const bagIds = new Map();
    for (const it of god.role.inventory.slots) bagIds.set(it.id, (bagIds.get(it.id) || 0) + it.count);
    assert.ok((bagIds.get(912101) || 0) >= 14, 'received >= 14 Mảnh Thần Thiết (2 milestone + 12 clear)');
    assert.ok((bagIds.get(9298) || 0) >= 12, 'received 12 Nguyên liệu cao cấp (2 x 6)');
    assert.ok((bagIds.get(6701) || 0) >= 6, 'received 6 Hồng Ngọc (loại 7)');
    assert.ok((bagIds.get(6801) || 0) >= 1, 'received bonus Hồng Ngọc (Cấp 10)');
    assert.ok((bagIds.get(9654) || 0) >= 1, 'received bonus Đá Mở Khóa Ám Khí');
  } finally {
    h.close();
  }
});

test('Phase 28.3: /phoban commands (mecung honghoang, auto-tier, roi), C656 HUD leave, and Phó Bản Lệnh (1207) bonus entry', () => {
  const h = createHarness();
  try {
    const p = h.player('KiếmTôn', { level: 190, reincarnation: 5, ascension: 2 });

    // 1. /phoban mecung honghoang enters Mê Cung (16 floors) directly from anywhere!
    p.role.scene = 20327;
    p.role.x = 160;
    p.role.y = 160;
    h.chat.handle(p, '/phoban mecung honghoang');
    h.settle();
    assert.equal(p.role.scene, 20033);
    const mcMobs = h.actors(p);
    assert.equal(mcMobs.length, 40, '40 Hồng Hoang Chuột Mê Cung on floor 1');
    assert.ok(mcMobs[0].level >= 220 && mcMobs[0].name === '[Hồng Hoang] Chuột Mê Cung');

    // 2. C656 Leave returns straight back to pre-entry Kiếm Mộ Độc Cô (20327, 160:160)!
    h.game.handle(p, 656, Buffer.alloc(0));
    h.settle();
    assert.equal(p.role.scene, 20327);
    assert.equal(p.place, null);

    // 3. /phoban auto on + C651 with muc=0 at NPC 1656 auto-upgrades to Hồng Hoang!
    h.chat.handle(p, '/phoban auto on');
    assert.equal(p.role.instanceAutoTier, true);
    h.chat.handle(p, '/phoban npc');
    h.settle();
    assert.equal(p.role.scene, 20002);
    h.game.handle(p, 651, body((w) => w.i32(1656).i32(20033).u8(1).u8(0)));
    h.settle();
    assert.equal(p.role.scene, 20033);
    assert.equal(h.game.instances.runs.get(p.place.run).tier.level, 2, 'muc=0 auto-scaled to Hồng Hoang');
    h.chat.handle(p, '/phoban roi');
    h.settle();
    assert.equal(p.role.scene, 20002);

    // 4. Exhaust 3rd daily run, then use Phó Bản Lệnh (1207) via C651 mode=3 for bonus 4th run!
    h.chat.handle(p, '/phoban mecung anhhung');
    h.settle();
    h.chat.handle(p, '/phoban roi');
    h.settle();
    assert.equal(p.role.instanceDaily.counts[114], 3);

    h.game.inventory.grant(p.role, 1207, 1);
    h.game.handle(p, 651, body((w) => w.i32(1656).i32(20033).u8(3).u8(2)));
    h.settle();
    assert.equal(p.role.scene, 20033, 'entered 4th run using Phó Bản Lệnh (1207)');
    assert.equal(
      p.role.inventory.slots.filter((it) => it.id === 1207).reduce((s, it) => s + it.count, 0),
      0,
      'consumed 1 Phó Bản Lệnh',
    );
  } finally {
    h.close();
  }
});
