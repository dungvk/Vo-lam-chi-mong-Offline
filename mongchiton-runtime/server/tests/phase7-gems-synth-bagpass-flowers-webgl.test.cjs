const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Writer, validate } = require('../src/network/codec.cjs');
const createEquip = require('../src/gameplay/equip-upgrade.cjs');
const createBagpass = require('../src/gameplay/bagpass.cjs');
const createSocial = require('../src/gameplay/social.cjs');
const createGameplay = require('../src/gameplay/gameplay.cjs');
const { createPatcher } = require('../src/client-patches.cjs');
const { ACTIONS } = require('../src/admin/actions.cjs');

const READABLE_ROOT = path.join(__dirname, '../../client-readable');

function equipHarness(slots, opts = {}) {
  const packets = [];
  const role = {
    id: 101,
    name: 'ĐạiHiệp',
    level: 120,
    party: 1,
    copper: 50_000_000,
    zhenqi: { now: 100_000, max: 1_000_000 },
    inventory: { pages: 2, slots, cooldown: 0 },
    ...(opts.role || {}),
  };
  const ws = { ready: true, role };
  const grant = (r, id, n) => {
    const s = r.inventory.slots;
    const maxSlots = (r.inventory.pages || 1) * 30;
    const stack = s.find((it) => it.id === id && it.slot >= 100);
    if (stack) { stack.count += n; return true; }
    const bagUsed = s.filter((it) => it.slot >= 100).length;
    if (bagUsed >= maxSlots) return false;
    let slot = 100;
    while (s.some((it) => it.slot === slot)) slot++;
    s.push({ slot, id, count: n });
    return true;
  };
  let expAwarded = 0;
  const m = createEquip({
    send: (_w, id, fn) => { const w = new Writer(); fn(w); packets.push({ id, b: w.bytes() }); },
    save: () => {},
    inventory: { snapshot: () => {}, body: () => {}, grant },
    self: () => {},
    sheet: () => {},
    resources: () => {},
    onZhenqi: () => {},
    rewardExp: (_ws, gain) => { expAwarded += gain; role.exp = (role.exp || 0) + gain; },
    random: opts.random || (() => 0),
  });
  return {
    m, ws, role, packets,
    expAwarded: () => expAwarded,
    item: (slot) => role.inventory.slots.find((it) => it.slot === slot),
    count: (id) => role.inventory.slots.filter((it) => it.id === id && it.slot >= 100).reduce((n, it) => n + it.count, 0),
    last: (id) => packets.filter((p) => p.id === id).at(-1),
  };
}

test('GemMerge (C700 op 8/16, C709 -> S724), TopGem (9119 -> S1370, C712 -> S722), and Tier 7/10 Inlay (C710)', () => {
  const h = equipHarness([
    { slot: 1, id: 900101, count: 1 },
    { slot: 100, id: 6101, count: 4 },
    { slot: 101, id: 6101, count: 3, bind: true },
    { slot: 102, id: 6601, count: 1 },
    { slot: 103, id: 9119, count: 1 },
    { slot: 104, id: 6801, count: 1 },
  ]);

  // C700 op=16 (GemMergeAll) MUST reply S720 with op=8 so client main.js:38162 accepts it!
  const ask16 = new Writer().u8(16).i16(100).i32(6101).bytes();
  validate(700, ask16);
  assert.equal(h.m.handle(h.ws, 700, ask16), true);
  const info = h.last(720).b;
  assert.equal(info[0], 8, 'GemMergeAll S720 replies op 8');
  assert.equal(info.readInt32BE(23), 6201, 'reward is Loại 2 gem 6201');

  // C709 with useAll=1 merges 7 gems (2 batches of 3 -> 2 × 6201, 1 remainder)
  const mergeBody = new Writer().i16(100).i32(6101).u8(1).bytes();
  validate(709, mergeBody);
  h.m.handle(h.ws, 709, mergeBody);
  const s724 = h.last(724).b;
  assert.equal(s724[0], 1);
  assert.equal(s724.readInt32BE(1), 6201);
  assert.equal(s724.readInt16BE(5), 2, 'made 2 × Loại 2 gems');
  assert.equal(s724.readInt16BE(11), 0, '0 failed back');
  assert.equal(s724.readInt16BE(13), 1, '1 remainder');
  assert.equal(h.count(6201), 2);
  assert.equal(h.count(6101), 1);

  // Using Ngọc Tỉ Thuần (9119) opens TopGem panel via S1370 without consuming 9119
  assert.equal(h.m.use(h.ws, h.item(103), 1), true);
  assert.equal(h.last(1370).b.readInt32BE(0), 9119);
  assert.equal(h.count(9119), 1);

  // C712 upgrades Loại 6 (6601) + 9119 -> Loại 7 (6701)
  const advBody = new Writer().i16(102).bytes();
  validate(712, advBody);
  h.m.handle(h.ws, 712, advBody);
  assert.equal(h.last(722).b[0], 18);
  assert.equal(h.last(722).b[1], 1);
  assert.equal(h.count(6701), 1);
  assert.equal(h.count(9119), 0);

  // Inlay Cấp 10 Hồng Ngọc (6801, +5000 ATK) into weapon slot 1
  const inlay10 = new Writer().i16(1).i32(900101).i16(104).i32(6801).bytes();
  validate(710, inlay10);
  h.m.handle(h.ws, 710, inlay10);
  assert.equal(createEquip.bonuses(h.role).atk, 5000);
});

test('EquipSynth (C713 with Tinh Phù), Material/Arrow Merge (C2202/2203), ExpBox (C2204 + use), and MaxCard (1228 C2205/2206)', () => {
  const h = equipHarness([
    {
      slot: 1, id: 900101, count: 1, quality: 4,
      stars: [1, 1, 1, 1, 1], innate: 3,
      opts: [{ type: 1, val: 25 }, { type: 5, val: 120 }],
      gems: [{ id: 6201, type: 1, val: 75 }],
    },
    { slot: 100, id: 1004, count: 50 },   // Đá Thăng Cấp
    { slot: 101, id: 1005, count: 2 },    // Tinh Phù
    { slot: 102, id: 1006, count: 2 },    // Hồn Phù
    { slot: 103, id: 52101, count: 5 },   // Mảnh Hấp Tinh Đại Pháp -> 52001
    { slot: 104, id: 31101, count: 3 },   // Liên Châu Tiễn (Thường) -> 31201
    { slot: 105, id: 2035, count: 7 },    // Hộp Kinh Nghiệm Loại 1 -> 2 × 2036 + 1 dư
    { slot: 106, id: 1228, count: 1 },    // Thẻ Thuộc Tính Cực Đại
  ]);

  // 1. EquipSynth C713 with Tinh Phù + Hồn Phù preserves stars, innate, opts & gems!
  const syInfo = new Writer().u8(5).i16(1).i32(900101).bytes();
  h.m.handle(h.ws, 700, syInfo);
  const nextEquipId = h.last(720).b.readInt32BE(23);
  assert.equal(nextEquipId, 2011, '900101 upgrades to 2011 Kiếm Tinh Luyện');

  const syStart = new Writer().i16(1).i32(900101).u8(1).u8(1).bytes();
  validate(713, syStart);
  h.m.handle(h.ws, 713, syStart);
  assert.equal(h.item(1).id, 2011);
  assert.equal(createEquip.starLevel(h.item(1)), 5, 'Tinh Phù preserved +5 stars');
  assert.equal(h.item(1).innate, 3, 'Tinh Phù preserved innate');
  assert.equal(h.item(1).gems.length, 1, 'Tinh Phù preserved socketed gem');

  // 2. Skill Book Fragment Merge (C2202 op=6, C2203): 5 × 52101 -> 1 × 52001
  const mInfo = new Writer().u8(6).i16(103).i32(52101).bytes();
  validate(2202, mInfo);
  h.m.handle(h.ws, 2202, mInfo);
  assert.equal(h.last(2213).b.readInt32BE(17), 52001);
  const mStart = new Writer().i16(103).i32(52101).u8(0).bytes();
  validate(2203, mStart);
  h.m.handle(h.ws, 2203, mStart);
  assert.equal(h.count(52001), 1, 'crafted full Hấp Tinh Đại Pháp skill book');

  // 3. Arrow Merge (C2203): 3 × 31101 -> 1 × 31201
  h.m.handle(h.ws, 2203, new Writer().i16(104).i32(31101).u8(0).bytes());
  assert.equal(h.count(31201), 1, 'crafted Silver Arrow 31201');

  // 4. ExpBox Merge (C2204 -> S2214) & opening Hộp Kinh Nghiệm Loại 2 (2036 -> +500,000 EXP)
  const xbBody = new Writer().i16(105).bytes();
  validate(2204, xbBody);
  h.m.handle(h.ws, 2204, xbBody);
  const s2214 = h.last(2214).b;
  assert.equal(s2214[0], 1);
  assert.equal(s2214.readInt32BE(1), 2036);
  assert.equal(s2214.readInt16BE(5), 2, 'made 2 × Loại 2 ExpBoxes');
  assert.equal(h.count(2036), 2);
  const box2Slot = h.role.inventory.slots.find((it) => it.id === 2036);
  assert.equal(h.m.use(h.ws, box2Slot, 2), true);
  assert.equal(h.expAwarded(), 1_000_000, '2 × Loại 2 ExpBox awarded 1,000,000 EXP');

  // 5. Max-Option Card (1228): use -> S2210, C2205 -> S2215 (HP type 5 -> wireType 7), C2206 -> maxes HP line!
  assert.equal(h.m.use(h.ws, h.item(106), 1), true);
  assert.equal(h.last(2210).b.readInt32BE(0), 1228);

  const ciBody = new Writer().i16(1).i32(2011).bytes();
  validate(2205, ciBody);
  h.m.handle(h.ws, 2205, ciBody);
  const s2215 = h.last(2215).b;
  assert.equal(s2215[0], 1);
  assert.equal(s2215[3], 2, '2 opt rows');
  assert.equal(s2215[4], 1, 'row 1 wireType 1 (atk)');
  const row2Offset = 4 + 9;
  assert.equal(s2215[row2Offset], 7, 'row 2 type 5 (hp) mapped to wireType 7 for gm-card');
  const hpMax = s2215.readInt32BE(row2Offset + 5);
  assert.ok(hpMax > 120);

  const cardApply = new Writer().i16(1).u8(2).bytes();
  validate(2206, cardApply);
  h.m.handle(h.ws, 2206, cardApply);
  assert.equal(h.item(1).opts[1].val, hpMax, 'HP line maxed to [Cực đại]');
  assert.equal(h.count(1228), 0, 'consumed 1 Thẻ Thuộc Tính');
});

test('Bagpass PIN Lock (C2240..2244 -> S2260/2261) and Live Character Rename (C2245 -> S2262 AOI broadcast)', () => {
  const packets = [];
  const observerPackets = [];
  const roleA = {
    id: 501, name: 'VôDanh', level: 80, copper: 500_000,
    wallet: { gold: 100, locked: 0 },
    inventory: { pages: 1, slots: [{ slot: 100, id: 722151, count: 1 }] },
  };
  const roleB = { id: 502, name: 'ĐộcCô', level: 90 };
  const observerWs = { ready: true, role: roleB };
  const ws = { ready: true, role: roleA, entity: { id: 501 } };
  let broadcastMsg = '';

  const bp = createBagpass({
    send: (target, id, fn) => {
      const w = new Writer(); fn(w);
      (target === observerWs ? observerPackets : packets).push({ id, b: w.bytes() });
    },
    save: () => {},
    roles: () => [roleA, roleB],
    world: { observers: () => [ws, observerWs] },
    inventory: { snapshot: () => {}, wallet: () => {} },
    self: () => {},
    sheet: () => {},
    broadcast: (msg) => { broadcastMsg = msg; },
  });

  // Set PIN (C2240)
  const setBody = new Writer().str('123456').str('123456').bytes();
  validate(2240, setBody);
  bp.handle(ws, 2240, setBody);
  assert.equal(bp.isLocked(ws), true);
  const stSet = packets.filter((p) => p.id === 2260).at(-1).b;
  assert.deepEqual([stSet[0], stSet[1], stSet[2]], [1, 0, 1]);

  // Rename blocked while locked
  const renBlocked = new Writer().str('KiếmThánh').u8(1).bytes();
  validate(2245, renBlocked);
  bp.handle(ws, 2245, renBlocked);
  assert.equal(roleA.name, 'VôDanh');

  // Open PIN (C2242 -> done=4)
  const openBody = new Writer().str('123456').bytes();
  validate(2242, openBody);
  bp.handle(ws, 2242, openBody);
  assert.equal(bp.isLocked(ws), false);
  const stOpen = packets.filter((p) => p.id === 2260).at(-1).b;
  assert.deepEqual([stOpen[0], stOpen[1], stOpen[2]], [1, 1, 4]);

  // Forget countdown start & cancel (C2244 -> S2261)
  validate(2244, Buffer.from([1]));
  bp.handle(ws, 2244, Buffer.from([1]));
  assert.ok(packets.filter((p) => p.id === 2261).at(-1).b.readInt32BE(0) > 250_000);
  bp.handle(ws, 2244, Buffer.from([2]));
  assert.equal(packets.filter((p) => p.id === 2261).at(-1).b.readInt32BE(0), -1);

  // Live Rename (C2245 -> consumes 722151 Thẻ Đổi Tên, broadcasts S2262 to self AND observer!)
  bp.handle(ws, 2245, renBlocked);
  assert.equal(roleA.name, 'KiếmThánh');
  assert.equal(roleA.formerName, 'VôDanh');
  assert.equal(roleA.inventory.slots.length, 0, 'consumed Thẻ Đổi Tên 722151');
  const s2262Self = packets.filter((p) => p.id === 2262).at(-1).b;
  const s2262Obs = observerPackets.filter((p) => p.id === 2262).at(-1).b;
  assert.equal(s2262Self.readUInt32BE(0), 501);
  assert.equal(s2262Obs.readUInt32BE(0), 501);
  assert.match(s2262Obs.toString('utf8', 6), /KiếmThánh/);
  assert.match(broadcastMsg, /KiếmThánh/);
});

test('Flower Gifting & Rose Rain (C399 -> S413 + S410 Favor + Clone AI thank-you whisper)', () => {
  const sent = [];
  let worldBanner = '';
  const senderRole = {
    id: 1, name: 'DươngQuá', level: 100, scene: 20002, x: 80, y: 80,
    inventory: { pages: 1, slots: [{ slot: 100, id: 1201, count: 99 }] },
  };
  const cloneRole = { id: 2, name: 'TiểuLongNữ', level: 100, scene: 20002, x: 82, y: 80, isClone: true };
  const senderWs = { ready: true, role: senderRole };
  const cloneWs = { ready: true, isClone: true, isBot: true, role: cloneRole };
  const clients = new Set([senderWs, cloneWs]);

  const social = createSocial({
    send: (target, id, fn) => { const w = new Writer(); fn(w); sent.push({ to: target.role.id, id, b: w.bytes() }); },
    clients,
    roles: () => [senderRole, cloneRole],
    save: () => {},
    scenes: new Map([[20002, { id: 20002, name: 'Tương Dương' }]]),
    stats: () => ({ hp: 1000 }),
    inventory: { snapshot: () => {} },
    broadcast: (msg) => { worldBanner = msg; },
  });

  const flowerPacket = new Writer().u32(2).u8(1).u16(100).bytes();
  validate(399, flowerPacket);
  assert.equal(social.handle(senderWs, 399, flowerPacket), true);

  assert.equal(senderRole.favor[2], 990, '99 × Hoa Hồng Đỏ = +990 Thân Mật');
  assert.equal(cloneRole.favor[1], 990);
  assert.ok(sent.some((p) => p.to === 1 && p.id === 413 && p.b[0] === 0), 'sender received S413 dir=0');
  assert.ok(sent.some((p) => p.to === 2 && p.id === 413 && p.b[0] === 1), 'recipient received S413 dir=1');
  assert.ok(sent.some((p) => p.to === 1 && p.id === 410), 'sender received S410 favor update');
  assert.ok(sent.some((p) => p.to === 1 && p.id === 107), 'Clone AI replied with thank-you whisper');
  assert.match(worldBanner, /Mưa Hoa Hồng Ngập Trời/);
});

test('Level-up / Breakthrough Golden Sky Pillar (S117 ShakeScene), WebGL2 GLSL Shader & Admin Actions', () => {
  // 1. Verify WebGL2 GLSL ES 3.00 shader & Visual Wardrobe Modal patches apply cleanly
  const patcher = createPatcher({ enabled: true, warn: (m) => assert.fail(m) });
  const glChunk = fs.readFileSync(path.join(READABLE_ROOT, 'v/7c1bebf98598/src/chunk-ORW3IGBX.js'), 'utf8');
  const glOut = patcher.apply('v/7c1bebf98598/src/chunk-ORW3IGBX.js', glChunk, 'readable');
  assert.match(glOut.text, /uniform vec4 u_grade;/);
  assert.match(glOut.text, /\["setGrade"\]\(c, d, f, g\)/);
  assert.match(glOut.text, /window\.__vlcmGlRenderer = this/);

  const mainChunk = fs.readFileSync(path.join(READABLE_ROOT, 'v/7c1bebf98598/src/main.js'), 'utf8');
  const mainOut = patcher.apply('v/7c1bebf98598/src/main.js', mainChunk, 'readable');
  assert.match(mainOut.text, /vl-wardrobe-modal/);
  assert.match(mainOut.text, /social:flower/);

  // 2. Verify S117 ShakeScene fires on level-up / breakthrough after login, never during C1 login
  const packets = [];
  const clients = new Set();
  const role = { id: 777, name: 'LongThần', party: 1, level: 10, scene: 20002, x: 50, y: 50 };
  const gp = createGameplay({
    send: (_ws, id, fn) => { const w = new Writer(); fn(w); packets.push({ id, b: w.bytes() }); },
    clients,
    world: { observers: () => [ws], add: () => {}, remove: () => {}, move: () => {} },
    scenes: new Map([[20002, { id: 20002, name: 'Tương Dương', npcs: [] }]]),
    roles: () => [role],
    save: () => {},
    enableSystemEvents: false,
  });
  const ws = { ready: false, role };
  clients.add(ws);
  gp.init(role);
  gp.self(ws); // C1 pre-ready call
  assert.equal(packets.some((p) => p.id === 117), false, 'no S117 during C1 login');

  ws.ready = true;
  ws.entity = { id: 777 };
  role.level = 11;
  gp.self(ws);
  const s117 = packets.find((p) => p.id === 117);
  assert.ok(s117, 'S117 ShakeScene emitted on level-up');
  assert.equal(s117.b.readUInt32BE(0), 777);

  // 3. Verify Admin Studio Phase 6/7 actions (reincarnation, lianti, curios, wardrobe)
  const msgReinc = ACTIONS.reincarnation.run(role, { tier: 5 });
  assert.equal(role.reincarnation, 5);
  assert.match(msgReinc, /Tầng 5\/9/);

  const msgLt = ACTIONS.lianti.run(role, { realm: 8, maxFood: true });
  assert.equal(role.lianti.realm, 8);
  assert.ok(role.lianti.used > 0);
  assert.match(msgLt, /Cảnh giới 8\/8/);

  const freeBefore = role.free;
  const msgCu = ACTIONS.curios.run(role, { completeAll: true });
  assert.equal(Object.values(role.curios.sets).filter((s) => s.state === 2).length, 40);
  assert.ok(role.free > freeBefore, 'completed 40 curio sets credited potential points');
  assert.match(msgCu, /40 bộ/);

  const msgWd = ACTIONS.wardrobe.run(role, { costume: 8, weapon: 5, back: 5, orbs: 4, unlockAll: true });
  assert.equal(role.wardrobe.costume, 8);
  assert.equal(role.wardrobe.orbs, 4);
  assert.match(msgWd, /Cửu Thiên Đế Vương Bào/);
});
