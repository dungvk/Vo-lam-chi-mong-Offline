// Phase 25 Test Suite:
// [WEAPON-EQUIP] Bộ Thần Binh Hồng Hoang Trấn Phái (Bậc 220 · 320 · 450) cho đủ 6 môn phái:
//   - 18 vũ khí thần thoại có icon/iconBig & .vres clothes model xác minh trên đĩa (không chạm Hoa Sơn carrier)
//   - Gói định nghĩa động S240/S1442 (parseDefs & parseDefMore) mã hóa chuẩn grade 220/320/450, quality 5/6 & presetHidden
//   - Gói S241 (instanceFlags & writeInstanceTail) kích hoạt dòng ẩn (on: true) và cộng thẳng vào equipUpgrade.bonuses
//   - Ghép Tiến Bậc C713 (120 -> 220 -> 320 -> 450) & Đổi Môn Phái C3025 / /doiphai đồng bộ dòng ẩn theo phái mới
//   - Nội tại Kiếm Khí Trấn Phái trong sect-balance.cjs + gameplay.cjs (chém thêm đòn S109 Kiếm Khí, hồi máu Phật Nộ, tất trung Độc, Thánh Hỏa 2 đòn)
//   - Rơi theo bậc quái/BOSS Lv 220..500 và lệnh /thanbinh tra cứu trực tiếp
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const { Writer } = require('../src/network/codec.cjs');
const { World } = require('../src/world/world.cjs');
const wire = require('../src/data/item-def-wire.cjs');
const createInventory = require('../src/gameplay/inventory.cjs');
const createEquipUpgrade = require('../src/gameplay/equip-upgrade.cjs');
const createDoiPhai = require('../src/gameplay/doi-phai.cjs');
const createGameplay = require('../src/gameplay/gameplay.cjs');
const createChatCommands = require('../src/gameplay/chat-commands.cjs');
const wardrobe = require('../src/gameplay/wardrobe.cjs');
const sectBalance = require('../src/combat/sect-balance.cjs');
const RES = require('../config/resources.json');

const ROOT = path.resolve(__dirname, '../..');
const H5 = path.join(ROOT, 'client/cdn-mct.tepaylink.vn/h5');
const defById = new Map(createInventory.itemDefinitions.map((d) => [d.id, d]));

function onDiskRese(logical) {
  const h = crypto
    .createHash('sha256')
    .update(Buffer.from(RES.k, 'hex'))
    .update('n')
    .update(logical.toLowerCase())
    .digest()
    .subarray(0, 16)
    .toString('hex');
  return fs.existsSync(path.join(H5, `rese/${RES.g}/${h.slice(0, 2)}/${h.slice(2)}.vres`));
}

test('Phase 25: All 18 Hong Hoang Divine Weapons (Grades 220/320/450 x 6 sects) have verified icons, .vres models & S240/S1442 presetHidden wire layout', () => {
  assert.equal(sectBalance.DIVINE_WEAPON_LIST.length, 18);

  for (const party of [1, 2, 3, 4, 5, 6]) {
    const ladder = sectBalance.DIVINE_WEAPONS_BY_SECT.get(party);
    assert.equal(ladder.length, 3, `party ${party} has 3 divine tiers`);
    assert.deepEqual(ladder.map((w) => w.grade), [220, 320, 450]);

    for (const spec of ladder) {
      const d = defById.get(spec.id);
      assert.ok(d, `catalog holds ${spec.id} (${spec.name})`);
      assert.equal(d.party, party);
      assert.equal(d.kind, 2);
      assert.equal(d.position, 1);
      assert.equal(d.grade, spec.grade);
      assert.ok(d.limitGrade <= 200, `limitGrade ${d.limitGrade} <= MAX_LEVEL 200 so client Ut() never locks Lv 200 players`);
      assert.equal(d.quality, spec.quality);
      assert.ok(Array.isArray(d.presetHidden) && d.presetHidden.length >= 2, `${spec.id} carries presetHidden`);

      // Verify small icon, big icon, and avatar .vres clothes model exist on disk (0 404s)
      assert.equal(fs.existsSync(path.join(H5, `res/data/ico_jpg/icon_${d.icon}.jpg`)), true, `${spec.id} icon_${d.icon}.jpg`);
      assert.equal(fs.existsSync(path.join(H5, `res/data/ico_big/ico${d.iconBig}.png`)), true, `${spec.id} ico${d.iconBig}.png`);
      assert.equal(onDiskRese(`data/avatar/clothes/mid${d.model}.tse`), true, `${spec.id} mid${d.model}.tse`);
      assert.equal(wardrobe.HOA_SON_CARRIER_MODELS.has(d.model), false, `${spec.id} avoids Hoa Sơn carrier ID`);
    }
  }

  // Test C1663 DefAsk -> S240 + S1442 wire round-trip using strict item-def-wire parsers
  const packets = [];
  const send = (_ws, id, fn) => { const w = new Writer(); fn(w); packets.push({ id, b: w.bytes() }); };
  const inv = createInventory({ send, save() {}, self() {}, sheet() {} });
  const ws = { ready: true, role: { id: 1, level: 200, party: 6 } };
  const askIds = sectBalance.DIVINE_WEAPON_LIST.map((w) => w.id);
  inv.handle(ws, 1663, wire.defAsk(askIds));

  const s240 = packets.find((p) => p.id === 240);
  const s1442 = packets.find((p) => p.id === 1442);
  assert.ok(s240 && s1442, 'C1663 DefAsk emitted S240 and S1442');

  const parsedDefs = wire.parseDefs(s240.b);
  const parsedMore = wire.parseDefMore(s1442.b);
  assert.equal(parsedDefs.length, 18);
  assert.equal(parsedMore.length, 18);

  const mg450 = parsedMore.find((r) => r.id === 101976);
  assert.equal(mg450.grade, 450);
  assert.equal(mg450.quality, 6);
  assert.equal(mg450.presetStars.length, 10);
  assert.ok(mg450.presetOpts.length >= 3);
  assert.deepEqual(mg450.presetHidden, [
    { type: 1, val: 9600 },
    { type: 3, val: 1550 },
    { type: 5, val: 115000 },
  ]);
});

test('Phase 25: S241 instance hidden activation, stat bonuses, C713 synthesis (120->220->320->450) & sect conversion', () => {
  const packets = [];
  let lookRefreshes = 0;
  const send = (_ws, id, fn) => { const w = new Writer(); fn(w); packets.push({ id, b: w.bytes() }); };
  const inv = createInventory({ send, save() {}, self() {}, sheet() {}, look() { lookRefreshes++; } });
  const upg = createEquipUpgrade({ send, save() {}, inventory: inv, self() {}, sheet() {}, resources() {} });
  const dp = createDoiPhai({ send, save() {}, onChange() {} });

  const role = {
    id: 501,
    name: 'ThầnKiếmTôngSư',
    level: 200,
    reincarnation: 5,
    party: 2, // Toàn Chân
    sex: 0,
    copper: 50_000_000,
    zhenqi: { now: 500_000, max: 1_000_000 },
    inventory: {
      pages: 2,
      slots: [
        { slot: 100, id: 101721, count: 1, stars: [1, 1, 1, 1, 1, 1, 1], gems: [{ id: 6601, type: 1, val: 65 }] }, // Lv 120 Bạch Hồng
        { slot: 101, id: 1004, count: 200 },  // Đá Thăng Cấp
        { slot: 102, id: 1005, count: 10 },   // Tinh Phù
        { slot: 103, id: 1006, count: 10 },   // Hồn Phù
        { slot: 104, id: 740860, count: 2 },  // Bùa Đổi Môn Phái
      ],
      cooldown: 0,
      originalCatalogVersion: 2,
    },
  };
  const ws = { ready: true, role };

  // Step 1: C713 synthesize 101721 (Lv 120) -> 101821 (Bậc 220) -> 101921 (Bậc 320) -> 101972 (Bậc 450 Hồng Hoang)
  for (const [fromId, expectedNext] of [
    [101721, 101821],
    [101821, 101921],
    [101921, 101972],
  ]) {
    assert.equal(upg.handle(ws, 713, new Writer().i16(100).i32(fromId).u8(1).u8(1).bytes()), true);
    const cur = role.inventory.slots.find((it) => it.slot === 100);
    assert.equal(cur.id, expectedNext, `synthesized ${fromId} -> ${expectedNext}`);
    assert.ok(Array.isArray(cur.hidden) && cur.hidden.every((h) => h.on === true), `${expectedNext} awakened active hidden lines`);
    assert.equal(cur.gems[0].id, 6601, 'Tinh Phù preserved inlaid gem across divine tier advance');
  }

  // Step 2: Equip 101972 via C261 -> verify live S116 look refresh, S241 flag 0x10 (hidden), and equipUpgrade.bonuses
  packets.length = 0;
  inv.handle(ws, 261, new Writer().i16(100).u8(1).i16(0).bytes());
  const worn = role.inventory.slots.find((it) => it.slot === 1);
  assert.equal(worn?.id, 101972);
  assert.ok(lookRefreshes > 0, 'equipping sprite Divine Weapon triggers S116 look refresh');

  const bodyPkt = packets.find((p) => p.id === 241 && p.b[0] === 1);
  assert.ok(bodyPkt, 'emitted body S241');
  // S241 header: u8 kind(1), u8 pages(1), u16 len(1), i16 slot(1), i32 id, i32 count, u8 quality, u8 flags -> offset 15
  assert.equal(bodyPkt.b[14], 6, 'quality 6 mythic gold on wire');
  assert.equal(bodyPkt.b[15] & 16, 16, 'S241 flag bit 0x10 (hidden[]) set on wire');

  const bonusWithHidden = createEquipUpgrade.bonuses(role);
  const savedHidden = worn.hidden;
  delete worn.hidden;
  const bonusWithoutHidden = createEquipUpgrade.bonuses(role);
  worn.hidden = savedHidden;
  assert.equal(bonusWithHidden.atk - bonusWithoutHidden.atk, 9200, 'active hidden attack (+9200) adds to character stats');
  assert.equal(bonusWithHidden.crit - bonusWithoutHidden.crit, 1500, 'active hidden crit (+1500) adds to character stats');

  // Step 3: Change sect Toàn Chân (2) -> Bạch Đà (5) -> Minh Giáo (6) and verify worn Divine Weapon & hidden lines convert 1:1
  const resBd = dp.changeByCommand(ws, 'bachda');
  assert.equal(resBd.ok, true);
  assert.equal(role.inventory.slots.find((it) => it.slot === 1)?.id, 101975, 'converted 450 sword -> 450 Bạch Đà Tổ Xà Thần Phiến');
  assert.equal(role.inventory.slots.find((it) => it.slot === 1)?.hidden?.[0]?.val, 9400, 'synced Bạch Đà hidden attack +9400');

  const resMg = dp.changeByCommand(ws, 'minhgiao');
  assert.equal(resMg.ok, true);
  assert.equal(role.inventory.slots.find((it) => it.slot === 1)?.id, 101976, 'converted 450 fan -> 450 Minh Giáo Thánh Hỏa Thần Đao');
  assert.equal(role.inventory.slots.find((it) => it.slot === 1)?.hidden?.[0]?.val, 9600, 'synced Minh Giáo hidden attack +9600');
});

test('Phase 25: Live combat Kiếm Khí S109 bursts, Thiếu Lâm Phật Nộ heal, Bạch Đà guaranteed poison, Minh Giáo 2-hit Thánh Hỏa, drops & /thanbinh', () => {
  const packets = [];
  const world = new World({ enter() {}, leave() {} });
  const scenes = new Map([[20001, { id: 20001, name: 'Tương Dương', w: 120, h: 120, monsters: [], npcs: [], trans: [] }]]);
  const ws = {
    ready: true,
    role: {
      id: 901,
      name: 'PhậtHoàngHồngHoang',
      party: 1, // Thiếu Lâm
      sex: 0,
      level: 200,
      reincarnation: 6,
      scene: 20001,
      x: 90,
      y: 94,
      known: { 51011: { level: 10, slot: 1 } },
      combat: { hp: 5000, mp: 5000 },
      inventory: {
        pages: 2,
        slots: [{ slot: 1, id: 101971, count: 1 }], // Bậc 450 Hồng Hoang Hỗn Độn Phật Hoàng Trượng (cadence 2, heal 4%)
        cooldown: 0,
        originalCatalogVersion: 2,
      },
    },
  };

  const send = (_peer, id, fn) => { const w = new Writer(); fn(w); packets.push({ id, b: w.bytes() }); };
  const game = createGameplay({
    send,
    save() {},
    world,
    clients: new Set([ws]),
    roles: () => [ws.role],
  });

  try {
    game.init(ws.role);
    ws.entity = { id: ws.role.id, scene: 20001, x: 90, y: 94, peer: ws };
    world.add(ws.entity);
    game.dummy(ws);
    const dummyEnt = world.instance(20001).entities.get(500001);
    assert.ok(dummyEnt, 'training dummy 500001 spawned');
    if (dummyEnt.dummy) {
      dummyEnt.dummy.hp = 50_000_000;
      dummyEnt.dummy.maxHp = 50_000_000;
    }

    const maxHp = game.stats(ws.role).hp;
    ws.role.combat.hp = Math.floor(maxHp * 0.5);
    const hpBefore = ws.role.combat.hp;

    // Cast 1 (combo count 1) & Cast 2 (combo count 2 -> cadence 2 triggers Vạn Phật Kiếm Khí S109 extra hit + 4% heal!)
    const castBuf = Buffer.alloc(8);
    castBuf.writeInt32BE(51011, 0);
    castBuf.writeUInt32BE(500001, 4);
    ws.role.combat.castUntil = 0;
    (ws.role.combat.cooldowns ||= {})[51011] = 0;
    game.handle(ws, 200, castBuf);

    ws.role.combat.castUntil = 0;
    (ws.role.combat.cooldowns ||= {})[51011] = 0;
    packets.length = 0;
    game.handle(ws, 200, castBuf);

    const s109Hits = packets.filter((p) => p.id === 109);
    assert.ok(s109Hits.length >= 2, `2nd cast emitted primary hit + Kiếm Khí S109 strike (got ${s109Hits.length})`);
    assert.ok(ws.role.combat.hp > hpBefore, 'Vạn Phật Triều Tông healed caster by 4% max HP on burst');

    // Verify Bạch Đà Bậc 450 forces poison on cadence 2 & Minh Giáo Bậc 450 triggers Thánh Hỏa on cast #2
    const bdCaster = { party: 5, level: 200, inventory: { slots: [{ slot: 1, id: 101975, count: 1 }] }, combat: {} };
    sectBalance.evaluateHit({ caster: bdCaster, target: { maxHp: 2_000_000, isBoss: true }, skill: { id: 51051, party: 5, showOrder: 1 }, skillLevel: 80, now: 1000 });
    const bdHit2 = sectBalance.evaluateHit({ caster: bdCaster, target: { maxHp: 2_000_000, isBoss: true }, skill: { id: 51051, party: 5, showOrder: 1 }, skillLevel: 80, now: 2000 });
    assert.equal(bdHit2.applyPoison, true, 'Bạch Đà Bậc 450 guarantees poison even on single-target showOrder 1');
    assert.equal(bdHit2.weaponProc?.passiveKey, 'to_xa_phe_thien');

    const mgCaster = { party: 6, level: 200, inventory: { slots: [{ slot: 1, id: 101976, count: 1 }] }, combat: {} };
    sectBalance.evaluateHit({ caster: mgCaster, target: { maxHp: 2_000_000, isBoss: true }, skill: { id: 51061, party: 6, showOrder: 1 }, skillLevel: 80, now: 1000 });
    const mgHit2 = sectBalance.evaluateHit({ caster: mgCaster, target: { maxHp: 2_000_000, isBoss: true }, skill: { id: 51061, party: 6, showOrder: 1 }, skillLevel: 80, now: 2000 });
    assert.equal(mgHit2.comboTag, 'thanh_hoa_boc_phat', 'Minh Giáo Bậc 450 accelerates Thánh Hỏa Bộc Phát to every 2nd cast');
    assert.equal(mgHit2.weaponProc?.swordQiShare, 0.50);

    // Verify tiered boss drops at Lv 260 (Bậc 220), Lv 360 (Bậc 320), and Lv 480 (Bậc 450)
    const alwaysDropRand = () => 0.1;
    const drop220 = sectBalance.rollHighTierGearDrops({ party: 5 }, { level: 260, isBoss: true }, 20312, alwaysDropRand);
    const drop320 = sectBalance.rollHighTierGearDrops({ party: 5 }, { level: 360, isBoss: true }, 20318, alwaysDropRand);
    const drop450 = sectBalance.rollHighTierGearDrops({ party: 5 }, { level: 480, isBoss: true }, 20326, alwaysDropRand);
    assert.equal(drop220[0]?.itemId, 101851, 'Lv 260 boss drops Bậc 220 Bạch Đà Divine Weapon');
    assert.equal(drop320[0]?.itemId, 101951, 'Lv 360 boss drops Bậc 320 Bạch Đà Divine Weapon');
    assert.equal(drop450[0]?.itemId, 101975, 'Lv 480 boss drops Bậc 450 Bạch Đà Hồng Hoang Divine Weapon');

    // Verify /thanbinh chat command outputs equipped weapon & 3-tier roadmap
    const chat = createChatCommands({ send, save() {}, gameplay: game, scenes, collision: null, roles: () => [ws.role] });
    packets.length = 0;
    assert.equal(chat.handle(ws, '/thanbinh'), true);
    const chatText = packets.map((p) => p.b.toString('utf8')).join('\n');
    assert.match(chatText, /Hồng Hoang Hỗn Độn Phật Hoàng Trượng/);
    assert.match(chatText, /Bậc 220.*Bậc 320.*Bậc 450/s);
  } finally {
    game.effects.close();
    game.jump.close();
  }
});
