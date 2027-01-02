// Phase 37 Test Suite:
// [WEAPON-EQUIP] Hệ thống Đoán Tạo & Thăng Bậc Vũ Khí Truyền Thuyết + Đúc Hồn Hồng Hoang:
//   - 3 vật phẩm động mới (912401 Tinh Hồn Thần Binh, 912402 Thần Thiết Tinh Luyện, 912403 Hồng Hoang Đúc Hồn Thạch)
//     có định nghĩa S240/S1442 chuẩn và icon ico_jpg/ico_big thật 100% trên đĩa (0 lỗi 404)
//   - Rơi từ BOSS Phó Bản Anh Hùng / Hồng Hoang (instances.cjs) và BOSS Đại Lục / Bí Cảnh Lv 160–500
//   - Ghép 5 × Mảnh Thần Thiết (912101) -> 1 × Thần Thiết Tinh Luyện (912402) qua C2202/C2203 (100%) và /renbinhkhi ghep
//   - Thăng bậc vũ khí 6 phái (Lv 120 -> Bậc 220 Thái Cổ -> Bậc 320 Tiên Thiên -> Bậc 450 Hồng Hoang Chí Tôn)
//     qua NPC Lôi Đại Thiết (1708, S320 -> C1246), nhấp đúp vật phẩm C260, Ghép Tiến Bậc C713 & lệnh /renbinhkhi
//   - Bảo toàn 100% sao cường hóa (15★), 5 ngọc khảm (cả loại 7 & Cấp 10), chỉ số thiên sinh (10), thăng cấp (5),
//     đồ đằng (cvType/cvVal) và thuộc tính phụ cực đại (opts)
//   - Tự động đồng bộ S1214 (equip-sets.cjs): giữ trọn 12/12 "Hiệu quả trang bị cùng cấp" khi thăng bậc lên 220/320/450
//     và phát gói S1214 ngay khi vũ khí thăng lên phẩm Cam/Hồng Hoang kích hoạt mốc 12/12 Tím+
//   - Đúc Hồn Hồng Hoang 1..5★ (+12%..+60% dòng ẩn) bảo toàn xuyên suốt Thăng Bậc và Đổi Phái 6 môn phái (/doiphai).

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { Writer } = require('../src/network/codec.cjs');
const { World } = require('../src/world/world.cjs');
const wire = require('../src/data/item-def-wire.cjs');
const createInventory = require('../src/gameplay/inventory.cjs');
const createEquipUpgrade = require('../src/gameplay/equip-upgrade.cjs');
const equipSets = require('../src/gameplay/equip-sets.cjs');
const createInstances = require('../src/gameplay/instances.cjs');
const createGameplay = require('../src/gameplay/gameplay.cjs');
const createChatCommands = require('../src/gameplay/chat-commands.cjs');
const legendaryForge = require('../src/gameplay/legendary-forge.cjs');
const sectBalance = require('../src/combat/sect-balance.cjs');

const ROOT = path.resolve(__dirname, '../..');
const H5 = path.join(ROOT, 'client/cdn-mct.tepaylink.vn/h5');
const defById = new Map(createInventory.itemDefinitions.map((d) => [d.id, d]));

class Reader {
  constructor(buf) { this.b = buf; this.o = 0; }
  u8() { return this.b.readUInt8(this.o++); }
  u16() { const v = this.b.readUInt16BE(this.o); this.o += 2; return v; }
  i32() { const v = this.b.readInt32BE(this.o); this.o += 4; return v; }
  str() { const n = this.u16(); const s = this.b.toString('utf8', this.o, this.o + n); this.o += n; return s; }
}

function loadScene20002() {
  const candidates = [
    path.join(ROOT, 'resolved-data/client-data/scenes/20002.json'),
    path.join(ROOT, 'server/data/scenes/20002.json'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8'));
  }
  return {
    id: 20002,
    name: 'Tương Dương',
    w: 160,
    h: 160,
    npcs: [
      { id: 1708, name: 'Lôi Đại Thiết', nickname: 'Ghép', icon: 1005, type: 1, x: 26, y: 97 },
      { id: 1709, name: 'Phạm Xảo Tượng', nickname: 'Cường Hóa', icon: 1006, type: 1, x: 39, y: 105 },
    ],
    monsters: [],
    trans: [],
  };
}

function findLv120Piece(party, position) {
  return (
    createInventory.itemDefinitions.find(
      (d) => d.kind === 2 && d.position === position && d.limitGrade === 120 && d.party === party,
    ) ||
    createInventory.itemDefinitions.find(
      (d) => d.kind === 2 && d.position === position && d.limitGrade === 120 && !d.party,
    )
  );
}

test('Phase 37.1: Dynamic forging items (912401..912403) verify S240/S1442 wire, 0-404 icons, C2203 merge & dungeon/boss drops', () => {
  const ids = [
    legendaryForge.ITEM_IDS.WEAPON_SOUL,
    legendaryForge.ITEM_IDS.REFINED_DIVINE_IRON,
    legendaryForge.ITEM_IDS.PRIMORDIAL_SOUL_STONE,
  ];

  for (const id of ids) {
    const d = defById.get(id);
    assert.ok(d, `missing item definition #${id}`);
    assert.equal(fs.existsSync(path.join(H5, `res/data/ico_jpg/icon_${d.icon}.jpg`)), true, `#${id} icon_${d.icon}.jpg exists`);
    assert.equal(fs.existsSync(path.join(H5, `res/data/ico_big/ico${d.iconBig}.png`)), true, `#${id} ico${d.iconBig}.png exists`);
  }

  // Round-trip C1663 -> S240 + S1442
  const packets = [];
  const send = (_ws, id, fn) => { const w = new Writer(); fn(w); packets.push({ id, b: w.bytes() }); };
  const inv = createInventory({ send, save() {}, self() {}, sheet() {} });
  inv.handle({ ready: true, role: { id: 1, level: 200, party: 1 } }, 1663, wire.defAsk(ids));

  const parsed240 = wire.parseDefs(packets.find((p) => p.id === 240).b);
  const parsed1442 = wire.parseDefMore(packets.find((p) => p.id === 1442).b);
  assert.equal(parsed240.length, 3);
  assert.equal(parsed1442.length, 3);
  assert.equal(parsed1442.find((x) => x.id === 912403).quality, 6);

  // Native C2202/C2203 material merge: 5 × Mảnh Thần Thiết (912101) -> 1 × Thần Thiết Tinh Luyện (912402) at 100% rate
  const role = {
    id: 11,
    level: 200,
    party: 1,
    copper: 1_000_000,
    zhenqi: { now: 50_000, max: 1_000_000 },
    inventory: { pages: 2, slots: [{ slot: 100, id: 912101, count: 6 }], cooldown: 0, originalCatalogVersion: 2 },
  };
  const ws = { ready: true, role };
  const upg = createEquipUpgrade({ send, save() {}, inventory: inv, self() {}, sheet() {}, resources() {}, random: () => 0.99 });
  packets.length = 0;
  assert.equal(upg.handle(ws, 2202, new Writer().u8(6).i16(100).i32(912101).bytes()), true);
  const s2213 = packets.find((p) => p.id === 2213);
  assert.ok(s2213, 'emitted S2213 merge quote');
  assert.equal(s2213.b.readInt32BE(11), 100, '100% merge rate for Thần Thiết Tinh Luyện');
  assert.equal(s2213.b.readInt32BE(17), 912402, 'reward is 912402');

  assert.equal(upg.handle(ws, 2203, new Writer().i16(100).i32(912101).u8(0).bytes()), true);
  assert.equal(legendaryForge.bagCount(role, 912101), 1);
  assert.equal(legendaryForge.bagCount(role, 912402), 1);

  // Dungeon & BOSS drop verification
  const heroBossDrops = createInstances.rollMonsterDrops({ party: 1, level: 200 }, { dungeonTier: 1, isBoss: true }, 20101, () => 0.1);
  assert.ok(heroBossDrops.some((d) => d.itemId === 912401), 'Anh Hùng dungeon boss drops Tinh Hồn Thần Binh');

  const hhBossDrops = createInstances.rollMonsterDrops({ party: 1, level: 350 }, { dungeonTier: 2, isBoss: true }, 20101, () => 0.1);
  assert.ok(hhBossDrops.some((d) => d.itemId === 912401), 'Hồng Hoang dungeon boss drops Tinh Hồn Thần Binh');
  assert.ok(hhBossDrops.some((d) => d.itemId === 912402), 'Hồng Hoang dungeon boss drops Thần Thiết Tinh Luyện');
  assert.ok(hhBossDrops.some((d) => d.itemId === 912403), 'Hồng Hoang dungeon boss drops Hồng Hoang Đúc Hồn Thạch');

  const worldBossDrops = legendaryForge.rollMonsterDrops({ party: 6, level: 450 }, { level: 450, isBoss: true, maxHp: 9_000_000 }, 20327, () => 0.1);
  assert.ok(worldBossDrops.some((d) => d.itemId === 912401));
  assert.ok(worldBossDrops.some((d) => d.itemId === 912402));
  assert.ok(worldBossDrops.some((d) => d.itemId === 912403));
});

test('Phase 37.2: End-to-end 120->220->320->450 weapon ascension via NPC Lôi Đại Thiết (1708), C260 & /renbinhkhi preserves 100% heritage and syncs S1214', () => {
  const packets = [];
  const send = (targetWs, id, fn) => { const w = new Writer(); fn(w); packets.push({ ws: targetWs, id, b: w.bytes() }); };
  const world = new World({ enter() {}, leave() {} });
  const scenes = new Map([[20002, loadScene20002()]]);

  const maxStars = Array(createEquipUpgrade.cfg.strengthen.maxLevel).fill(1); // 15★
  const maxInnate = createEquipUpgrade.cfg.innate.maxLevel; // 10
  const maxAscend = createEquipUpgrade.cfg.ascend.maxLevel; // 5
  const fiveHighGems = [
    { id: 6801, type: 1, val: 5000 },  // Hồng Ngọc (Cấp 10) — verifies Cấp 10 gemTier recognition in equip-sets!
    { id: 6701, type: 1, val: 2600 },  // Hồng Ngọc (loại 7)
    { id: 6702, type: 5, val: 18000 }, // Mã Não (loại 7)
    { id: 6704, type: 2, val: 2250 },  // Phỉ Thúy (loại 7)
    { id: 6706, type: 3, val: 1500 },  // Hắc Noãn (loại 7)
  ];
  const customMaxOpts = [
    { type: 1, val: 9999 }, // custom maxed ATK line that exceeds presetOpts -> MUST NOT be lowered!
    { type: 4, val: 888 },  // custom DODGE line -> MUST be kept alongside presetOpts!
  ];

  // Build full 12-piece Lv 120 Minh Giáo (party 6) worn set:
  // slots 2..12 are quality 4 (purple), while slot 1 weapon starts at quality 3 (blue) so purple count starts at 11/12!
  const wornSlots = [];
  for (let pos = 1; pos <= 12; pos++) {
    const piece = findLv120Piece(6, pos);
    assert.ok(piece, `found Lv 120 piece for party 6 slot ${pos}`);
    wornSlots.push({
      slot: pos,
      id: piece.id,
      count: 1,
      quality: pos === 1 ? 3 : 4,
      stars: maxStars.slice(),
      innate: maxInnate,
      ascend: maxAscend,
      gems: fiveHighGems.map((g) => ({ ...g })),
      holes: 5,
      cvType: 3,
      cvVal: 12,
      opts: pos === 1 ? customMaxOpts.map((o) => ({ ...o })) : [{ type: 5, val: 1200 }],
    });
  }

  const ws = {
    ready: true,
    role: {
      id: 3701,
      name: 'QuangMinhThầnTượng',
      level: 120,
      reincarnation: 0, // Lv 120 with 0 reincarnation -> also verifies legendaryForged unequip/re-equip!
      party: 6, // Minh Giáo
      sex: 0,
      head: 10,
      scene: 20002,
      x: 70,
      y: 70,
      copper: 20_000_000,
      zhenqi: { now: 500_000, max: 1_000_000 },
      known: {},
      inventory: {
        pages: 3,
        slots: [
          ...wornSlots,
          { slot: 100, id: 912101, count: 35 }, // Mảnh Thần Thiết (auto-converts 5:1 when refined iron is short)
          { slot: 101, id: 912402, count: 2 },  // Thần Thiết Tinh Luyện
          { slot: 102, id: 912401, count: 55 }, // Tinh Hồn Thần Binh (3+6+10 thăng bậc + 2+4+6+8+10 đúc hồn = 49)
          { slot: 103, id: 912403, count: 20 }, // Hồng Hoang Đúc Hồn Thạch
          { slot: 104, id: 740860, count: 6 },  // Bùa Đổi Môn Phái
        ],
        cooldown: 0,
        originalCatalogVersion: 2,
      },
    },
  };
  ws.entity = { id: ws.role.id, scene: 20002, x: 70, y: 70, peer: ws };
  world.add(ws.entity);

  const g = createGameplay({
    send,
    world,
    scenes,
    clients: new Set([ws]),
    save() {},
    enableSystemEvents: true,
    transfer: (p, sc) => { p.role.scene = sc; return true; },
  });
  const chat = createChatCommands({ send, gameplay: g, save() {}, transfer: (p, sc) => { p.role.scene = sc; return true; } });

  try {
    g.init(ws.role);
    g.sheet(ws);

    // Initial S1214 check: 12 same-level (Lv 120), 11 purple (slot 1 is blue), 12 full-star, 12 full-inlay (with 6801 Cấp 10!), 12 full-innate
    assert.deepEqual(equipSets.counts(ws.role), [12, 11, 12, 12, 12]);
    const s1214Init = packets.filter((p) => p.id === 1214).at(-1);
    assert.ok(s1214Init, 'initial S1214 sent');
    assert.deepEqual([...s1214Init.b], [5, 12, 11, 12, 12, 12]);

    const atk0 = g.stats(ws.role).atk;

    // 1. /renbinhkhi bay -> teleports to NPC Lôi Đại Thiết (1708) at (26:97) and opens S320 menu with 1067 & 1068
    packets.length = 0;
    assert.equal(chat.handle(ws, '/renbinhkhi bay'), true);
    assert.equal(ws.role.x, 26);
    assert.equal(ws.role.y, 97);
    const s320 = packets.find((p) => p.id === 320);
    assert.ok(s320, 'opened S320 menu for Lôi Đại Thiết (1708)');
    const r320 = new Reader(s320.b);
    assert.equal(r320.i32(), 1708);
    r320.i32(); r320.i32();
    const fnCount = r320.u8();
    const funcs = [];
    for (let i = 0; i < fnCount; i++) funcs.push({ id: r320.i32(), name: r320.str(), kind: r320.u8() });
    assert.ok(funcs.some((f) => f.id === 5), 'preserves native Ghép row (id 5)');
    assert.ok(funcs.some((f) => f.id === 1067 && /Đoán Tạo/i.test(f.name)), 'adds func 1067 Đoán Tạo & Thăng Bậc');
    assert.ok(funcs.some((f) => f.id === 1068 && /Đúc Hồn/i.test(f.name)), 'adds func 1068 Đúc Hồn & Tinh Luyện');

    // 2. Click func 1067 via C1246(1708, 1067) -> ascends Lv 120 (101761) -> Bậc 220 Thái Cổ (101861, quality 5)
    packets.length = 0;
    assert.equal(g.vngEvents.handle(ws, 1246, new Writer().i32(1708).i32(1067).bytes()), true);
    const w220 = ws.role.inventory.slots.find((it) => it.slot === 1);
    assert.equal(w220.id, 101861, 'ascended to Minh Giáo Bậc 220 Cửu Dương Liệt Diễm Đao');
    assert.equal(w220.quality, 5);

    // S1214 AUTOMATICALLY SYNCED: sameTier stays 12/12 AND purple jumps 11 -> 12!
    assert.deepEqual(equipSets.counts(ws.role), [12, 12, 12, 12, 12]);
    const s1214After220 = packets.filter((p) => p.id === 1214).at(-1);
    assert.ok(s1214After220, 'S1214 automatically pushed when weapon upgrade completed 12/12 purple set');
    assert.deepEqual([...s1214After220.b], [5, 12, 12, 12, 12, 12]);
    assert.ok(packets.some((p) => p.id === 116), 'S116 3D weapon appearance refreshed live');

    const atk220 = g.stats(ws.role).atk;
    assert.ok(atk220 > atk0 + 10000, `ATK rose sharply ${atk0} -> ${atk220}`);

    // 3. Double-click Tinh Hồn Thần Binh (912401) in bag via C260 -> ascends Bậc 220 (101861) -> Bậc 320 Tiên Thiên (101961)
    const soulSlot = ws.role.inventory.slots.find((it) => it.slot >= 100 && it.id === 912401).slot;
    packets.length = 0;
    assert.equal(g.inventory.handle(ws, 260, new Writer().i32(912401).i16(soulSlot).i32(1).bytes()), true);
    const w320 = ws.role.inventory.slots.find((it) => it.slot === 1);
    assert.equal(w320.id, 101961, 'C260 item use ascended weapon to Bậc 320 Quang Minh Càn Khôn Thần Đao');
    assert.deepEqual(equipSets.counts(ws.role), [12, 12, 12, 12, 12], '12/12 S1214 sameTier unbroken at Bậc 320 (limitGrade 160)');
    const atk320 = g.stats(ws.role).atk;
    assert.ok(atk320 > atk220 + 10000, `ATK rose ${atk220} -> ${atk320}`);

    // 4. /renbinhkhi thangbac -> ascends Bậc 320 (101961) -> Bậc 450 Hồng Hoang Chí Tôn (101976, quality 6)
    //    (uses remaining Mảnh Thần Thiết 912101 auto-converted 5:1!)
    packets.length = 0;
    assert.equal(chat.handle(ws, '/renbinhkhi thangbac'), true);
    const w450 = ws.role.inventory.slots.find((it) => it.slot === 1);
    assert.equal(w450.id, 101976, 'ascended to Bậc 450 Hồng Hoang Bất Diệt Thánh Hỏa Thần Đao');
    assert.equal(w450.quality, 6, 'upgraded to Hồng Hoang quality 6');

    // Verify 100% HERITAGE PRESERVATION across all 3 ascensions:
    assert.equal(createEquipUpgrade.starLevel(w450), 15, '100% preserved 15★ Cường Hóa');
    assert.deepEqual(w450.gems, fiveHighGems, '100% preserved all 5 inlaid Tier 7/10 gems');
    assert.equal(w450.holes, 5, '100% preserved 5 gem sockets');
    assert.equal(w450.innate, maxInnate, '100% preserved max Thiên Sinh');
    assert.equal(w450.ascend, maxAscend, '100% preserved max Thăng Cấp');
    assert.equal(w450.cvType, 3, '100% preserved Đồ Đằng cvType');
    assert.equal(w450.cvVal, 12, '100% preserved Đồ Đằng cvVal');
    assert.equal(w450.opts.find((o) => o.type === 1)?.val, 9999, 'custom maxed ATK opt 9999 was never downgraded');
    assert.equal(w450.opts.find((o) => o.type === 4)?.val, 888, 'custom DODGE opt 888 was preserved');
    assert.ok(w450.opts.some((o) => o.type === 3 && o.val >= 1380), 'merged Hồng Hoang CRIT presetOpt');
    assert.ok(w450.opts.some((o) => o.type === 5 && o.val >= 25000), 'merged Hồng Hoang HP presetOpt');
    assert.ok(Array.isArray(w450.hidden) && w450.hidden.length === 3 && w450.hidden.every((h) => h.on === true));
    assert.deepEqual(equipSets.counts(ws.role), [12, 12, 12, 12, 12], '12/12 S1214 sameTier unbroken at Bậc 450 (limitGrade 200)');

    const atk450 = g.stats(ws.role).atk;
    assert.ok(atk450 > atk320 + 15000, `ATK rose ${atk320} -> ${atk450}`);

    // 5. Đúc Hồn Hồng Hoang 1..5★ (via C260 item 912403, NPC C1246 func 1068, and /renbinhkhi duchon)
    const stoneSlot = ws.role.inventory.slots.find((it) => it.slot >= 100 && it.id === 912403).slot;
    assert.equal(g.inventory.handle(ws, 260, new Writer().i32(912403).i16(stoneSlot).i32(1).bytes()), true);
    assert.equal(w450.forgeSoul, 1);
    assert.equal(g.vngEvents.handle(ws, 1246, new Writer().i32(1708).i32(1068).bytes()), true);
    assert.equal(w450.forgeSoul, 2);
    for (const expectedRank of [3, 4, 5]) {
      assert.equal(chat.handle(ws, '/renbinhkhi duchon'), true);
      assert.equal(w450.forgeSoul, expectedRank);
    }
    // At 5★ Đúc Hồn (+60%), 101976 presetHidden ATK 9600 -> round(9600 * 1.6) = 15360
    assert.equal(w450.hidden[0].val, Math.round(9600 * 1.6));
    const atkSoul5 = g.stats(ws.role).atk;
    assert.ok(atkSoul5 > atk450 + 5000, `5★ Đúc Hồn immediately raised live stats(role).atk ${atk450} -> ${atkSoul5}`);

    // 6. Unequip & re-equip at Lv 120 (reincarnation 0) works seamlessly thanks to legendaryForged flag
    g.inventory.handle(ws, 261, new Writer().i16(1).u8(2).i16(0).bytes());
    const bagWeapon = ws.role.inventory.slots.find((it) => it.id === 101976);
    assert.ok(bagWeapon.slot >= 100, 'unequipped to bag');
    g.inventory.handle(ws, 261, new Writer().i16(bagWeapon.slot).u8(1).i16(0).bytes());
    assert.equal(ws.role.inventory.slots.find((it) => it.slot === 1)?.id, 101976, 're-equipped Bậc 450 forged weapon at Lv 120');

    // 7. Cross-sect conversion across all 6 sects preserves 100% 15★, 5 gems, innate 10, AND 5★ Đúc Hồn (+60% hidden[])!
    for (const [nextParty, expectedId] of [
      [1, 101971],
      [2, 101972],
      [3, 101973],
      [4, 101974],
      [5, 101975],
      [6, 101976],
    ]) {
      assert.equal(g.doiPhai.change(ws, nextParty), true);
      const curWorn = ws.role.inventory.slots.find((it) => it.slot === 1);
      assert.equal(curWorn.id, expectedId, `converted to sect ${nextParty} Hồng Hoang weapon #${expectedId}`);
      assert.equal(createEquipUpgrade.starLevel(curWorn), 15);
      assert.equal(curWorn.gems.length, 5);
      assert.equal(curWorn.innate, maxInnate);
      assert.equal(curWorn.forgeSoul, 5);
      const baseHid0 = defById.get(expectedId).presetHidden[0].val;
      assert.equal(curWorn.hidden[0].val, Math.round(baseHid0 * 1.6), `sect ${nextParty} kept +60% 5★ Đúc Hồn hidden scaling`);
      assert.deepEqual(equipSets.counts(ws.role), [12, 12, 12, 12, 12], `sect ${nextParty} kept 12/12 S1214 set`);
    }
  } finally {
    g.worldEvents?.close?.();
    g.effects.close();
    g.jump.close();
  }
});

test('Phase 37.3: Native C713 EquipSynth auto-activates 100% heritage-preserving Legendary Forge path when holding Thần Thiết & Tinh Hồn', () => {
  const packets = [];
  const send = (_ws, id, fn) => { const w = new Writer(); fn(w); packets.push({ id, b: w.bytes() }); };
  const inv = createInventory({ send, save() {}, self() {}, sheet() {} });
  let lookCalls = 0;
  const upg = createEquipUpgrade({
    send,
    save() {},
    inventory: inv,
    self() {},
    sheet() {},
    resources() {},
    onLook() { lookCalls++; },
    random: () => 0.99, // worst roll -> still 100% succeeds on Legendary Forge path WITHOUT Hồn Phù / Tinh Phù!
  });

  const role = {
    id: 3702,
    level: 200,
    party: 5, // Bạch Đà
    copper: 10_000_000,
    zhenqi: { now: 200_000, max: 1_000_000 },
    inventory: {
      pages: 2,
      slots: [
        {
          slot: 1,
          id: 101751, // Lv 120 Bạch Đà weapon
          count: 1,
          stars: Array(12).fill(1),
          innate: 9,
          ascend: 4,
          gems: [{ id: 6806, type: 3, val: 3000 }],
        },
        { slot: 100, id: 912401, count: 3 }, // Tinh Hồn Thần Binh
        { slot: 101, id: 912402, count: 1 }, // Thần Thiết Tinh Luyện
      ],
      cooldown: 0,
      originalCatalogVersion: 2,
    },
  };
  const ws = { ready: true, role };

  // C700 op=5 quotes 100% rate with Tinh Hồn Thần Binh (912401) -> reward 101851
  assert.equal(upg.handle(ws, 700, new Writer().u8(5).i16(1).i32(101751).bytes()), true);
  const s720 = packets.find((p) => p.id === 720).b;
  assert.equal(s720.readInt32BE(7), 100, '100% rate on S720');
  assert.equal(s720.readInt32BE(15), 912401, 'quotes Tinh Hồn Thần Binh material');
  assert.equal(s720.readInt32BE(23), 101851, 'quotes Vạn Độc Linh Xà Phiến (101851)');

  // C713 with starCharm=0, soulCharm=0 STILL preserves 100% 12★, gems, innate 9 & ascend 4!
  assert.equal(upg.handle(ws, 713, new Writer().i16(1).i32(101751).u8(0).u8(0).bytes()), true);
  const worn = role.inventory.slots.find((it) => it.slot === 1);
  assert.equal(worn.id, 101851);
  assert.equal(createEquipUpgrade.starLevel(worn), 12);
  assert.equal(worn.innate, 9);
  assert.equal(worn.ascend, 4);
  assert.equal(worn.gems[0].id, 6806);
  assert.equal(lookCalls, 1, 'C713 on worn slot 1 triggered live S116 look refresh');
});
