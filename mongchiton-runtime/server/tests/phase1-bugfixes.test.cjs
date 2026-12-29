const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { Writer, isProtocolError } = require('../src/network/codec.cjs');
const Inventory = require('../src/gameplay/inventory.cjs');
const createTwitchGift = require('../src/gameplay/twitchgift.cjs');
const createEquipUpgrade = require('../src/gameplay/equip-upgrade.cjs');
const createWedding = require('../src/gameplay/wedding.cjs');
const createMentor = require('../src/gameplay/mentor.cjs');
const createGuild = require('../src/gameplay/guild.cjs');
const createSocial = require('../src/gameplay/social.cjs');
const createDrops = require('../src/gameplay/drops.cjs');
const createTitles = require('../src/gameplay/titles.cjs');
const createAchievements = require('../src/gameplay/achievements.cjs');
const createVngEvents = require('../src/gameplay/vng-events.cjs');
const createGameplay = require('../src/gameplay/gameplay.cjs');
const { World } = require('../src/world/world.cjs');
const { loadScenes } = require('../src/world/scene-layers.cjs');
const { CollisionMaps } = require('../src/map/collision.cjs');

const ROOT = path.resolve(__dirname, '../..');
const { scenes } = loadScenes(path.join(ROOT, 'resolved-data/scene'), []);
const collision = new CollisionMaps(scenes, path.join(ROOT, 'resolved-data/map'), []);

const body = fn => { const w = new Writer(); fn?.(w); return w.bytes(); };

test('Writer overflow never triggers isProtocolError and writeInstanceTail clamps extreme values safely', () => {
  let caught = null;
  try {
    new Writer().i32(5_000_000_000);
  } catch (e) {
    caught = e;
  }
  assert.ok(caught, 'Writer.i32 rejects out-of-range int32');
  assert.equal(isProtocolError(caught), false, 'outgoing Writer error is never misclassified as client protocol error');

  // Even a previously-corrupted item in state.json serializes without throwing!
  const w = new Writer();
  Inventory.writeInstanceTail(w, {
    dur: 9_999_999_999,
    stars: [1, 1, 1],
    opts: [{ type: 1, val: 99_999_999_999 }],
    gems: [{ id: 1, type: 1, val: -99_999_999_999 }],
  });
  assert.ok(w.bytes().length > 10);
});

test('Thiên Chùy (twitchgift.cjs) caps option values, uses HP type 5, and refuses non-wearable gear', () => {
  const sent = [];
  const send = (_ws, id, fn) => { const w = new Writer(); fn(w); sent.push({ id, b: w.bytes() }); };
  const inv = Inventory({ send, save() {}, self() {}, sheet() {} });
  const role = { id: 1, name: 'ThợRèn', level: 120 };
  inv.init(role);
  role.inventory.pages = 3;
  // Slot 105: Chí Tôn Thần Kiếm (wearable weapon 101999); Slot 106: mount gear 121999 (position 21, non-character gear)
  role.inventory.slots.push(
    { slot: 105, id: 101999, count: 1 },
    { slot: 106, id: 121999, count: 1 },
    { slot: 107, id: 3006, count: 99 },
  );
  const ws = { ready: true, role };
  const tg = createTwitchGift({ send, save() {}, inventory: inv, random: () => 0 });

  // Mount gear (position >= 21) is rejected without consuming hammer
  tg.handle(ws, 1118, body(w => w.i16(106).i32(121999).u8(1).i32(3006)));
  assert.equal(role.inventory.slots.find(x => x.id === 3006).count, 99);

  // First forge on character weapon creates type 1 (atk) + type 5 (hp), NOT type 4 (dodge)
  tg.handle(ws, 1118, body(w => w.i16(105).i32(101999).u8(1).i32(3006)));
  const sword = role.inventory.slots.find(x => x.slot === 105);
  assert.deepEqual(sword.opts.map(o => o.type), [1, 5]);

  // 80 repeated hammer boosts cap cleanly at 50,000 and snapshot serialization never throws
  for (let i = 0; i < 80; i++) {
    tg.handle(ws, 1118, body(w => w.i16(105).i32(101999).u8(1).i32(3006)));
  }
  assert.ok(sword.opts.every(o => o.val <= 50000), 'opts are capped safely below int32');
  assert.doesNotThrow(() => inv.snapshot(ws));
});

test('Hoa Sơn Luận Kiếm cannon fire damages victims instead of corrupting shooter HP to NaN', () => {
  let clock = new Date(2026, 0, 5, 21, 15, 0).getTime(); // Monday 21:15 (Hoa Sơn open window)
  const sent = [];
  const clients = new Set();
  const roles = [];
  const send = (ws, id, fn) => { const w = new Writer(); fn(w); sent.push({ ws, id, b: w.bytes() }); };
  const world = new World({ enter() {}, leave() {} });
  const gp = createGameplay({
    send,
    clients,
    save() {},
    world,
    collision,
    scenes,
    roles: () => roles,
    transfer: (ws, sc) => { ws.role.scene = sc; ws.role.x = 40; ws.role.y = 40; return true; },
    now: () => clock,
  });

  const r1 = { id: 101, name: 'XạThủ', level: 100, party: 1, scene: 20002, x: 70, y: 70, copper: 10_000_000 };
  const r2 = { id: 102, name: 'MụcTiêu', level: 100, party: 2, scene: 20002, x: 70, y: 70, copper: 10_000_000 };
  roles.push(r1, r2);
  gp.init(r1); gp.init(r2);
  const max1 = gp.stats(r1).hp, max2 = gp.stats(r2).hp;
  r1.combat.hp = max1; r2.combat.hp = max2;

  const ws1 = { ready: true, role: r1, entity: { id: 101, scene: 20197, x: 40, y: 40 } };
  const ws2 = { ready: true, role: r2, entity: { id: 102, scene: 20197, x: 40, y: 40 } };
  ws1.entity.peer = ws1; ws2.entity.peer = ws2;
  clients.add(ws1); clients.add(ws2);

  // Enter Hoa Sơn battlefield (C2601 -> C2602)
  gp.handle(ws1, 2601, Buffer.from([1]));
  gp.handle(ws1, 2602, Buffer.from([1]));
  gp.handle(ws2, 2601, Buffer.from([1]));
  gp.handle(ws2, 2602, Buffer.from([1]));

  const cannon = gp.huashan.data ? gp.huashan.data.cannons[0] : require('../src/gameplay/huashan.cjs').data.cannons[0];
  r1.x = cannon.x; r1.y = cannon.y;
  r2.x = cannon.x + 2; r2.y = cannon.y + 2;
  world.add(ws1.entity); world.add(ws2.entity);

  // Buy 1 cannon round at a time (respecting cannonMaxBuy / ammoCap) and fire until a shot hits r2!
  const precisionCannon = require('../src/gameplay/huashan.cjs').data.cannons[1] || cannon;
  r1.x = precisionCannon.x; r1.y = precisionCannon.y;
  r2.x = precisionCannon.x + 1; r2.y = precisionCannon.y + 1;
  for (let shot = 0; shot < 25 && r2.combat.hp === max2; shot++) {
    clock += 60000;
    gp.handle(ws1, 2605, body(w => w.i32(precisionCannon.npc).i32(1)));
    gp.handle(ws1, 2606, body(w => w.i32(precisionCannon.npc).i16(r2.x).i16(r2.y)));
  }

  assert.equal(Number.isFinite(r1.combat.hp), true, 'shooter HP remains finite');
  assert.equal(r1.combat.hp, max1, 'shooter took 0 self-damage');
  assert.ok(r2.combat.hp < max2, 'victim took real cannon damage');
});

test('Bag sort (C264) & move (C261) keep bound and unbound stacks separate, and full bag never destroys socketed gems', () => {
  const sent = [];
  const send = (_ws, id, fn) => { const w = new Writer(); fn(w); sent.push({ id, b: w.bytes() }); };
  const inv = Inventory({ send, save() {}, self() {}, sheet() {} });
  const role = { id: 1, name: 'TúiĐồ', level: 100 };
  inv.init(role);
  role.inventory.pages = 1; // 30 bag slots (100..129)
  role.inventory.slots = [
    { slot: 1, id: 101999, count: 1, gems: [{ id: 8011, type: 1, val: 25 }] },
    { slot: 100, id: 1213, count: 5, bind: true },
    { slot: 101, id: 1213, count: 7 },
    { slot: 102, id: 1213, count: 3, bind: true },
  ];
  const ws = { ready: true, role };

  // Sort bag (C264): bound 5 + bound 3 merge into 8 (bind: true), while unbound 7 stays separate!
  inv.handle(ws, 264, Buffer.alloc(0));
  const stacks1213 = role.inventory.slots.filter(x => x.slot >= 100 && x.id === 1213);
  assert.equal(stacks1213.length, 2);
  assert.equal(stacks1213.find(x => x.bind)?.count, 8);
  assert.equal(stacks1213.find(x => !x.bind)?.count, 7);

  // Fill all 30 bag slots (100..129), then try to remove gem from equipped sword (slot 1)
  role.inventory.slots = [{ slot: 1, id: 101999, count: 1, gems: [{ id: 8011, type: 1, val: 25 }] }];
  for (let s = 100; s < 130; s++) role.inventory.slots.push({ slot: s, id: 900001, count: 99 });
  const eu = createEquipUpgrade({ send, save() {}, inventory: inv, self() {}, sheet() {}, resources() {} });
  // C_GEM_REMOVE = 706 (i16 slot, i32 itemId, u8 socket)
  eu.handle(ws, 706, body(w => w.i16(1).i32(101999).u8(0)));
  assert.equal(role.inventory.slots.find(x => x.slot === 1).gems.length, 1, 'gem preserved on weapon when bag is full');
});

test('Guild, Social, Mentor & Wedding survive deleted/purged characters without crashing or trapping disciples', () => {
  const packets = [];
  const send = (_ws, id, fn) => { const w = new Writer(); fn(w); packets.push({ id, b: w.bytes() }); };
  const r1 = { id: 1, name: 'BangChủ', level: 80, sex: 0, party: 1, scene: 20002, x: 70, y: 70, copper: 5_000_000, inventory: { pages: 2, slots: [] } };
  const r2 = { id: 2, name: 'ĐệTửClone', level: 50, sex: 1, party: 3, scene: 20002, x: 71, y: 70, copper: 1_000_000, inventory: { pages: 2, slots: [] } };
  let roster = [r1, r2];
  const ws1 = { ready: true, role: r1 }, ws2 = { ready: true, role: r2 };
  const clients = new Set([ws1, ws2]);

  r1.guildData = {
    id: 1, name: 'ThiênLong', notice: '', flagName: 'Long', flagImg: 1, at: Date.now(),
    autoJoin: false, copper: 0,
    applies: [{ id: 2, at: Date.now() }],
    members: [{ id: 1, rank: 1, title: '', gong: 0, copper: 0, at: Date.now() }],
  };

  const guild = createGuild({ send, clients, roles: () => roster, save() {} });
  const social = createSocial({ send, clients, roles: () => roster, save() {}, scenes, stats: () => ({ hp: 1000 }) });
  const mentor = createMentor({ send, clients, roles: () => roster, save() {}, stats: () => ({ hp: 1000 }), grant: () => true });
  const wedding = createWedding({ send, clients, roles: () => roster, save() {}, scenes, stats: () => ({ hp: 1000 }), grant: () => false });

  // Same-sex marriage is rejected; opposite-sex with full bag preserves half-jade in reclaim
  const rSame = { id: 3, name: 'ĐồngGiới', level: 60, sex: 0, party: 2, scene: 20002, inventory: { pages: 1, slots: [] } };
  roster.push(rSame);
  wedding.handle(ws1, 880, body(w => w.i32(3)));
  assert.equal(packets.some(p => p.id === 881), false, 'same-sex propose blocked');
  wedding.marry(r1, r2, 60100);
  assert.equal(wedding.state(r1).reclaim, 60101, 'full bag stores half-jade in reclaim instead of losing it');

  // Bind r2 as master of r1, then delete r2 from roster!
  mentor.bind(r2, r1);
  assert.equal(mentor.state(r1).master, 2);

  clients.delete(ws2);
  roster = [r1]; // r2 deleted!

  // Guild list & applications do not throw even before explicit removeRole
  assert.doesNotThrow(() => guild.handle(ws1, 1800, body(w => w.u8(0).u16(10).u16(1))));
  assert.doesNotThrow(() => guild.handle(ws1, 453, Buffer.alloc(0)));

  // Disciple r1 can still leave deleted master r2 via C878 op=5 (Leave)
  mentor.handle(ws1, 878, body(w => w.u8(5)));
  assert.equal(mentor.state(r1).master, 0, 'disciple is no longer soft-locked when master is deleted');

  // Wedding removeRole cleans orphaned spouse cleanly
  wedding.removeRole(2);
  assert.equal(wedding.state(r1).spouse, 0);
  assert.ok(social && guild);
});

test('Place-key isolation in drops, Độc Cô Cầu Bại title (#9), +10 Star Achievements, and VNG Đua Top Thành Tựu', () => {
  // 1. Drops sweep isolates private dungeon copies sharing scene 20050
  const world = new World({ enter() {}, leave() {} });
  const drops = createDrops({
    send() {}, world, save() {}, collision, notice() {},
    members: ws => [ws.role.id], grant: () => true, random: () => 0,
  });
  const wsA = { ready: true, role: { id: 1, scene: 20050 }, entity: { id: 1, scene: 20050, place: '20050#1', x: 20, y: 20 } };
  const wsB = { ready: true, role: { id: 2, scene: 20050 }, entity: { id: 2, scene: 20050, place: '20050#2', x: 20, y: 20 } };
  const mobA = { id: 9001, cfgId: 2001, level: 50, exp: 500, x: 20, y: 20, entity: { id: 9001, scene: 20050, place: '20050#1' } };
  const mobB = { id: 9002, cfgId: 2001, level: 50, exp: 500, x: 20, y: 20, entity: { id: 9002, scene: 20050, place: '20050#2' } };
  const bLoot = drops.killed(wsB, mobB);
  assert.ok(bLoot.length > 0, 'instance #2 spawned deterministic drop');
  for (let i = 0; i < 65; i++) drops.killed(wsA, mobA);
  assert.equal(drops.items.has(bLoot[0].id), true, 'instance #1 drop flood does not wipe instance #2 loot');

  // 2. Title #9 Độc Cô Cầu Bại unlocks when r.dugu.grade >= 9
  const hero = {
    id: 77, name: 'KiếmMa', level: 160, scene: 20002,
    dugu: { grade: 9 },
    inventory: { slots: [{ slot: 1, id: 101999, count: 1, stars: Array(10).fill(1) }] },
  };
  const duguTitle = createTitles.definitions.find(d => d.id === 9);
  assert.equal(createTitles.holders(duguTitle, [hero]).has(77), true, 'Độc Cô Cầu Bại unlocked via dugu.grade >= 9');

  // 3. +10 star gear forged as Array(10).fill(1) unlocks +10 star achievements, and VNG Đua Top Thành Tựu reads real points!
  const achPackets = [];
  const ach = createAchievements({
    send: (_ws, id, fn) => { const w = new Writer(); fn(w); achPackets.push({ id, b: w.bytes() }); },
    roles: () => [hero],
    clients: new Set(),
    save() {},
    grant: () => true,
    notice() {},
    catalog: [{ id: 501, kind: 3, childKind: 33, count: 10, point: 25, name: 'Thập Tinh Thần Binh' }],
  });
  ach.login({ ready: true, role: hero });
  assert.equal(hero.achievements.points, 25, 'Array(10).fill(1) unlocks 10-star achievement');

  const vngSent = [];
  const vng = createVngEvents({
    send: (_ws, id, fn) => { const w = new Writer(); fn(w); vngSent.push({ id, b: w.bytes() }); },
    roles: () => [hero],
    clients: new Set(),
  });
  const wsHero = { ready: true, role: hero };
  // Query Đua Top Board 3 (Thành Tựu): C2700(type=3, page=1) -> S2705
  vng.handle(wsHero, 2700, body(w => w.u8(3).u16(1)));
  const s2705 = vngSent.find(p => p.id === 2705);
  assert.ok(s2705, 'S2705 Đua Top Thành Tựu emitted');
  // Parse S2705: u8 board, u8 open, u16 openDays, u32 startSec, u32 endSec, u16 page, u16 pages, u8 count, then row 1: u16 rank, u32 id, str name, f64 value
  let off = 1 + 1 + 2 + 4 + 4 + 2 + 2 + 1 + 2 + 4;
  const nLen = s2705.b.readUInt16BE(off); off += 2 + nLen;
  const val = s2705.b.readDoubleBE(off);
  assert.equal(val, 25, 'Đua Top Thành Tựu reports real achievement score 25 instead of 0');
});
