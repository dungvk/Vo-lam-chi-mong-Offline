// Phase 38 Test Suite:
// [ITEM-EVENT] Hệ thống Lò Luyện Đan & Linh Dược Chiến Đấu Đặc Chế (alchemy-furnace.cjs, item-buffs.cjs, inventory.cjs, npc-menus.cjs):
//   - 6 vật phẩm động (912501 Thiên Sơn Tuyết Liên, 912502 Cửu Diệp Linh Chi, 912503 Yêu Thú Nội Đan,
//     912504 Cửu Chuyển Kim Đan, 912505 Cuồng Bạo Chiến Phù, 912506 Bích Ngọc Hộ Tâm Đan)
//     có định nghĩa S240/S1442 chuẩn và icon ico_jpg/ico_big thật 100% trên đĩa (0 lỗi 404)
//   - Quái thường, Tinh Anh & BOSS trên 28 bản đồ mở rộng (20301..20328) rơi đủ 3 loại thảo dược/nội đan
//   - NPC Thần Y (1655, Tương Dương 81:36) mở menu S320 giữ nguyên dòng gốc #15 (Tẩy điểm) + thêm #1067 (Lò Luyện Đan) & #1068 (Túi Dược Thảo Ngày -> C1246),
//     kèm cơ chế trợ hỏa Đại Thành (+1 viên đan dược thưởng) khi luyện cạnh Đan Lô Thần Y, nhấp đúp thảo dược C260 và lệnh /luyendan
//   - Phục dụng 3 Linh Dược kích hoạt Buff HUD S611/S613 (flags=5):
//       * Cửu Chuyển Kim Đan (912504): +25.000 Chân Khí tức thì, +50% EXP đánh quái (nhân chồng X2 -> X3.0) & thưởng Chân Khí mỗi quái hạ gục
//       * Cuồng Bạo Chiến Phù (912505): +18% Công, +22% Bạo Kích trên S380 / stats()
//       * Bích Ngọc Hộ Tâm Đan (912506): +22% Máu, +18% Thủ, +12% Né & giảm 15% sát thương thực chiến (PVE & PVP)
//   - Cộng dồn thời hạn Linh Dược (tối đa 6 giờ) và BẢO LƯU THỜI HẠN THỰC QUA ĐĂNG NHẬP (serialize state.json -> khởi động lại / đăng nhập lại giữ đúng số phút còn lại trên S610 + S380, hết hạn tự gỡ sạch).

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { Writer } = require('../src/network/codec.cjs');
const { World } = require('../src/world/world.cjs');
const { CollisionMaps } = require('../src/map/collision.cjs');
const wire = require('../src/data/item-def-wire.cjs');
const createInventory = require('../src/gameplay/inventory.cjs');
const itemBuffRules = require('../src/gameplay/item-buffs.cjs');
const alchemyFurnace = require('../src/gameplay/alchemy-furnace.cjs');
const createGameplay = require('../src/gameplay/gameplay.cjs');
const createChatCommands = require('../src/gameplay/chat-commands.cjs');

const ROOT = path.resolve(__dirname, '../..');
const H5 = path.join(ROOT, 'client/cdn-mct.tepaylink.vn/h5');
const defById = new Map(createInventory.itemDefinitions.map((d) => [d.id, d]));

class Reader {
  constructor(buf) { this.b = buf; this.o = 0; }
  u8() { return this.b.readUInt8(this.o++); }
  u16() { const v = this.b.readUInt16BE(this.o); this.o += 2; return v; }
  u32() { const v = this.b.readUInt32BE(this.o); this.o += 4; return v; }
  i32() { const v = this.b.readInt32BE(this.o); this.o += 4; return v; }
  f64() { const v = this.b.readDoubleBE(this.o); this.o += 8; return v; }
  str() { const n = this.u16(); const s = this.b.toString('utf8', this.o, this.o + n); this.o += n; return s; }
}

test('Phase 38.1: All 6 alchemy items (912501..912506) verify S240/S1442 wire, 0-404 on-disk icons & expansion map drops', () => {
  const ids = alchemyFurnace.ITEMS.map((it) => it.id);
  assert.deepEqual(ids, [912501, 912502, 912503, 912504, 912505, 912506]);

  for (const row of alchemyFurnace.ITEMS) {
    const d = defById.get(row.id);
    assert.ok(d, `catalog holds #${row.id} (${row.name})`);
    assert.equal(d.quality, row.quality);
    assert.equal(fs.existsSync(path.join(H5, `res/data/ico_jpg/icon_${d.icon}.jpg`)), true, `#${row.id} icon_${d.icon}.jpg`);
    assert.equal(fs.existsSync(path.join(H5, `res/data/ico_big/ico${d.iconBig}.png`)), true, `#${row.id} ico${d.iconBig}.png`);
  }

  // Round-trip C1663 -> S240 + S1442
  const packets = [];
  const send = (targetWs, id, fn) => { const w = new Writer(); fn(w); packets.push({ ws: targetWs, id, b: w.bytes() }); };
  const inv = createInventory({ send, save() {}, self() {}, sheet() {} });
  inv.handle({ ready: true, role: { id: 1, level: 180, party: 2 } }, 1663, wire.defAsk(ids));

  const defs = wire.parseDefs(packets.find((p) => p.id === 240).b);
  const more = wire.parseDefMore(packets.find((p) => p.id === 1442).b);
  assert.equal(defs.length, 6);
  assert.equal(more.length, 6);
  assert.equal(more.find((x) => x.id === 912504).quality, 5);

  // Low-level classic map does not drop expansion herbs
  assert.deepEqual(alchemyFurnace.rollMonsterDrops({ level: 20 }, { level: 20 }, 20001, () => 0.01), []);

  // Expansion maps (20301..20328) drop Snow Lotus (912501), Nine-Leaf Ganoderma (912502) & Beast Inner Core (912503)
  const droppedIds = new Set();
  for (const seed of [0.05, 0.18, 0.27]) {
    for (const dr of alchemyFurnace.rollMonsterDrops({ level: 180 }, { level: 180 }, 20305, () => seed)) {
      droppedIds.add(dr.itemId);
    }
  }
  for (const dr of alchemyFurnace.rollMonsterDrops({ level: 350 }, { level: 350, isBoss: true, maxHp: 6_000_000 }, 20322, () => 0.2)) {
    droppedIds.add(dr.itemId);
  }
  assert.equal(droppedIds.has(912501), true, 'drops Thiên Sơn Tuyết Liên');
  assert.equal(droppedIds.has(912502), true, 'drops Cửu Diệp Linh Chi');
  assert.equal(droppedIds.has(912503), true, 'drops Yêu Thú Nội Đan');
});

test('Phase 38.2: NPC Thần Y (1655) S320/C1246 menu, daily herb pack, C260 herb click & /luyendan craft all 3 combat elixirs', () => {
  let clock = Date.parse('2027-01-02T12:00:00Z');
  const packets = [];
  const send = (targetWs, id, fn) => { const w = new Writer(); fn(w); packets.push({ ws: targetWs, id, b: w.bytes() }); };
  const world = new World({ enter() {}, leave() {} });
  const scene20002 = JSON.parse(fs.readFileSync(path.join(ROOT, 'resolved-data/scene/20002.json'), 'utf8'));
  const scenes = new Map([[20002, scene20002]]);

  const ws = {
    ready: true,
    role: {
      id: 3801,
      name: 'ĐanĐạoTôngSư',
      level: 180,
      party: 2,
      sex: 0,
      head: 10,
      scene: 20002,
      x: 50,
      y: 50,
      copper: 5_000_000,
      zhenqi: { now: 10_000, max: 1_000_000 },
      known: {},
      inventory: { pages: 2, slots: [], cooldown: 0, originalCatalogVersion: 2 },
    },
  };
  ws.entity = { id: ws.role.id, scene: 20002, x: 50, y: 50, peer: ws };
  world.add(ws.entity);

  const g = createGameplay({
    send,
    world,
    scenes,
    clients: new Set([ws]),
    save() {},
    now: () => clock,
    enableSystemEvents: true,
    transfer: (p, sc) => { p.role.scene = sc; return true; },
  });
  const chat = createChatCommands({ send, gameplay: g, save() {}, now: () => clock, transfer: (p, sc) => { p.role.scene = sc; return true; } });

  try {
    g.init(ws.role);

    // 1. /luyendan bay -> teleports to NPC Thần Y (1655) at (81:36) and opens S320 with funcs 15, 1067, 1068
    packets.length = 0;
    assert.equal(chat.handle(ws, '/luyendan bay'), true);
    assert.equal(ws.role.x, 81);
    assert.equal(ws.role.y, 36);
    const s320 = packets.find((p) => p.id === 320);
    assert.ok(s320, 'emitted S320 for NPC Thần Y (1655)');
    const r320 = new Reader(s320.b);
    assert.equal(r320.i32(), 1655);
    r320.i32(); r320.i32();
    const fnCount = r320.u8();
    const funcs = [];
    for (let i = 0; i < fnCount; i++) funcs.push({ id: r320.i32(), name: r320.str(), kind: r320.u8() });
    assert.ok(funcs.some((f) => f.id === 15), 'preserves native Tẩy điểm row (15)');
    assert.ok(funcs.some((f) => f.id === 1067 && /Lò Luyện Đan/i.test(f.name)), 'adds func 1067 Lò Luyện Đan');
    assert.ok(funcs.some((f) => f.id === 1068 && /Dược Thảo/i.test(f.name)), 'adds func 1068 Túi Dược Thảo Ngày');

    // 2. Claim daily herb pack via C1246(1655, 1068) -> grants 3×912501, 3×912502, 1×912503 once per day
    assert.equal(g.vngEvents.handle(ws, 1246, new Writer().i32(1655).i32(1068).bytes()), true);
    assert.equal(alchemyFurnace.bagCount(ws.role, 912501), 3);
    assert.equal(alchemyFurnace.bagCount(ws.role, 912502), 3);
    assert.equal(alchemyFurnace.bagCount(ws.role, 912503), 1);

    // Duplicate claim on the same day is refused cleanly
    assert.equal(g.vngEvents.handle(ws, 1246, new Writer().i32(1655).i32(1068).bytes()), true);
    assert.equal(alchemyFurnace.bagCount(ws.role, 912503), 1);

    // 3. Click func 1067 via C1246(1655, 1067) -> refines Cửu Chuyển Kim Đan (912504)
    assert.equal(g.vngEvents.handle(ws, 1246, new Writer().i32(1655).i32(1067).bytes()), true);
    assert.ok(alchemyFurnace.bagCount(ws.role, 912504) >= 1, 'crafted Cửu Chuyển Kim Đan via NPC Thần Y');

    // 4. Add more herbs & craft Cuồng Bạo Chiến Phù via C260 double-click on Cửu Diệp Linh Chi (912502),
    //    and Bích Ngọc Hộ Tâm Đan via /luyendan luyen hotam
    g.inventory.grant(ws.role, 912501, 5);
    g.inventory.grant(ws.role, 912502, 6);
    g.inventory.grant(ws.role, 912503, 2);
    const ganoSlot = ws.role.inventory.slots.find((it) => it.slot >= 100 && it.id === 912502).slot;
    // Activate Kim Đan first so auto-pick on C260 selects the next un-active elixir (Cuồng Bạo Chiến Phù 912505)!
    assert.equal(chat.handle(ws, '/luyendan dung kimdan'), true);
    assert.equal(itemBuffRules.active(ws.role, 912504, clock), true);

    assert.equal(g.inventory.handle(ws, 260, new Writer().i32(912502).i16(ganoSlot).i32(1).bytes()), true);
    assert.ok(alchemyFurnace.bagCount(ws.role, 912505) >= 1, 'C260 herb double-click crafted Cuồng Bạo Chiến Phù');

    assert.equal(chat.handle(ws, '/luyendan luyen hotam 1'), true);
    assert.ok(alchemyFurnace.bagCount(ws.role, 912506) >= 1, '/luyendan luyen hotam crafted Bích Ngọc Hộ Tâm Đan');
  } finally {
    g.worldEvents?.close?.();
    g.effects.close();
    g.jump.close();
  }
});

test('Phase 38.3: Combat elixirs apply real EXP/Chân Khí, ATK/CRIT, HP/DEF/15% Mitigation & persist exact remaining time across reconnect/restart', () => {
  let clock = Date.parse('2027-01-02T14:00:00Z');
  const packets = [];
  const send = (targetWs, id, fn) => { const w = new Writer(); fn(w); packets.push({ ws: targetWs, id, b: w.bytes() }); };
  const scene20001 = JSON.parse(fs.readFileSync(path.join(ROOT, 'resolved-data/scene/20001.json'), 'utf8'));
  const scenes = new Map([[20001, scene20001]]);
  const world = new World({ enter() {}, leave() {} });
  const collision = new CollisionMaps(scenes, path.join(ROOT, 'resolved-data/map'));

  const ws = {
    ready: true,
    role: {
      id: 3802,
      name: 'BấtHoạiKimĐan',
      level: 100,
      exp: 0,
      party: 1,
      sex: 0,
      head: 10,
      pkMode: 3,
      scene: 20001,
      x: 85,
      y: 92,
      points: [100, 100, 100, 100],
      copper: 1_000_000,
      zhenqi: { now: 10_000, max: 1_000_000 },
      known: {},
      inventory: {
        pages: 2,
        slots: [
          { slot: 100, id: 912504, count: 2 }, // Cửu Chuyển Kim Đan
          { slot: 101, id: 912505, count: 2 }, // Cuồng Bạo Chiến Phù
          { slot: 102, id: 912506, count: 2 }, // Bích Ngọc Hộ Tâm Đan
          { slot: 103, id: 1101, count: 1 },   // Kinh Nghiệm Đơn x2
        ],
        cooldown: 0,
        originalCatalogVersion: 2,
      },
    },
  };
  const rival = {
    ready: true,
    role: {
      id: 3803,
      name: 'ĐộcCôĐaoKhách',
      level: 100,
      party: 6,
      sex: 0,
      head: 10,
      pkMode: 3,
      scene: 20001,
      x: 86,
      y: 92,
      points: [100, 50, 50, 100],
      known: {},
      inventory: { pages: 1, slots: [], cooldown: 0, originalCatalogVersion: 2 },
    },
  };

  const g = createGameplay({
    send,
    world,
    collision,
    scenes,
    clients: new Set([ws, rival]),
    roles: () => [ws.role, rival.role],
    save() {},
    now: () => clock,
  });

  let savedRoleJson = '';
  try {
    g.init(ws.role);
    g.init(rival.role);
    g.dummy(ws);
    const mob = [...world.instance(20001).entities.values()].find((e) => e.actor?.exp > 0);
    ws.role.x = mob.x;
    ws.role.y = mob.y;
    rival.role.x = mob.x + 1;
    rival.role.y = mob.y;
    ws.entity = { id: ws.role.id, scene: 20001, x: ws.role.x, y: ws.role.y, peer: ws };
    rival.entity = { id: rival.role.id, scene: 20001, x: rival.role.x, y: rival.role.y, peer: rival };
    world.add(ws.entity);
    world.add(rival.entity);

    const baseStats = { ...g.stats(ws.role) };

    // Measure baseline pure PVP hit on ws BEFORE Bích Ngọc Hộ Tâm Đan
    ws.role.combat.hp = baseStats.hp;
    const dmgBeforePill = g.pvp.hit(rival, ws, 1000, 50000, { pure: true });
    assert.equal(dmgBeforePill, 1000);

    // Drink all 3 elixirs via C260
    packets.length = 0;
    g.handle(ws, 260, new Writer().i32(912504).i16(100).i32(1).bytes()); // Cửu Chuyển Kim Đan (60m)
    g.handle(ws, 260, new Writer().i32(912505).i16(101).i32(1).bytes()); // Cuồng Bạo Chiến Phù (45m)
    g.handle(ws, 260, new Writer().i32(912506).i16(102).i32(1).bytes()); // Bích Ngọc Hộ Tâm Đan (45m)

    // 1. Instant +25,000 Chân Khí from Cửu Chuyển Kim Đan
    assert.equal(ws.role.zhenqi.now, 35_000, '+25,000 instant Chân Khí granted');

    // 2. HUD Buff packets S613 (text) & S611 (personal buff bar flags=5) emitted for all 3 elixirs
    const s611s = packets.filter((p) => p.ws === ws && p.id === 611);
    assert.equal(s611s.length, 3);
    for (const p of s611s) assert.equal(p.b[16], 5, 'personal buff bar flag (5)');

    // 3. Stat boosts on character sheet: ATK +18%, CRIT +22%, HP +22%, DEF +18%, DODGE +12%
    const buffedStats = g.stats(ws.role);
    assert.equal(buffedStats.atk, Math.floor(baseStats.atk * 1.18));
    assert.equal(buffedStats.crit, Math.floor(baseStats.crit * 1.22));
    assert.equal(buffedStats.hp, Math.floor(baseStats.hp * 1.22));
    assert.equal(buffedStats.def, Math.floor(baseStats.def * 1.18));
    assert.equal(buffedStats.dodge, Math.floor(baseStats.dodge * 1.12));

    // 4. Bích Ngọc Hộ Tâm Đan reduces incoming PVP & PVE damage by 15% (1000 -> 850)!
    ws.role.combat.hp = buffedStats.hp;
    const dmgWithHoTam = g.pvp.hit(rival, ws, 1000, 50000, { pure: true });
    assert.equal(dmgWithHoTam, 850, '15% incoming damage resistance active');

    // 5. Cửu Chuyển Kim Đan (+50% EXP & bonus Chân Khí) stacks with Kinh Nghiệm Đơn X2 (1101) -> 3.0× EXP!
    ws.role.combat.pvpUntil = 0;
    g.handle(ws, 260, new Writer().i32(1101).i16(103).i32(1).bytes());
    assert.equal(itemBuffRules.expMultiplier(ws.role, clock), 3, 'X2 * 1.5 = X3.0 EXP');
    const zqBeforeKill = ws.role.zhenqi.now;
    const expBeforeKill = ws.role.exp;
    mob.actor.hp = 1;
    mob.actor.zhenqiBonus = 40;
    g.handle(ws, 6, new Writer().u32(mob.id).bytes());
    assert.equal(mob.actor.hp, 0);
    assert.equal(ws.role.exp - expBeforeKill, Math.floor(mob.actor.exp * 3), 'monster kill granted 3.0× EXP');
    assert.ok(ws.role.zhenqi.now > zqBeforeKill + 80, 'monster kill granted doubled + level bonus Chân Khí');

    // 6. Drinking a second Cuồng Bạo Chiến Phù extends duration (+45m -> 90m total)
    g.handle(ws, 260, new Writer().i32(912505).i16(101).i32(1).bytes());
    assert.equal(ws.role.combat.effects[912505].until, clock + 5_400_000, 'stacked 2 × 45m = 90m');

    // Serialize role to JSON (simulating state.json write before server shutdown / logout)
    savedRoleJson = JSON.stringify(ws.role);
  } finally {
    g.effects.close();
    g.jump.close();
  }

  // 7. Reconnect 20 minutes later on a brand-new server instance -> exact remaining time & stats restored!
  clock += 20 * 60 * 1000; // +20m
  const reconnectPackets = [];
  const world2 = new World({ enter() {}, leave() {} });
  const restoredRole = JSON.parse(savedRoleJson);
  const ws2 = { ready: false, role: restoredRole };
  const g2 = createGameplay({
    send: (_p, id, fn) => { const w = new Writer(); fn(w); reconnectPackets.push({ id, b: w.bytes() }); },
    world: world2,
    scenes: new Map(),
    clients: new Set([ws2]),
    save() {},
    now: () => clock,
  });

  try {
    // Mirrors app.cjs C1 login -> C2 scene-ready restore + snapshot
    g2.init(ws2.role);
    g2.sheet(ws2);
    ws2.ready = true;
    ws2.entity = { id: ws2.role.id, scene: ws2.role.scene, x: ws2.role.x, y: ws2.role.y, peer: ws2 };
    world2.add(ws2.entity);
    g2.effects.restore(ws2.entity, clock);
    g2.effects.snapshot(ws2, ws2.entity, clock);

    // Remaining times did NOT reset; they decayed by exactly 20 minutes:
    //   912504 (60m - 20m = 40m = 2,400,000 ms)
    //   912505 (90m - 20m = 70m = 4,200,000 ms)
    //   912506 (45m - 20m = 25m = 1,500,000 ms)
    assert.equal(itemBuffRules.remainingMs(ws2.role, 912504, clock), 2_400_000);
    assert.equal(itemBuffRules.remainingMs(ws2.role, 912505, clock), 4_200_000);
    assert.equal(itemBuffRules.remainingMs(ws2.role, 912506, clock), 1_500_000);

    const s610 = reconnectPackets.find((p) => p.id === 610);
    assert.ok(s610, 'reconnect pushed S610 HUD buff snapshot');
    const r610 = new Reader(s610.b);
    assert.equal(r610.u16(), 1);
    assert.equal(r610.u32(), ws2.role.id);
    assert.equal(r610.u8(), 4, 'all 4 active item buffs restored on HUD bar');

    // Verify S380 character sheet on login still carries the +18% ATK / +22% HP elixir bonuses
    const s380 = reconnectPackets.filter((p) => p.id === 380).at(-1).b;
    const atkRestored = s380.readInt32BE(34);
    const hpRestored = s380.readInt32BE(22);

    // Advance clock +80 minutes so all buffs expire, then verify stats return cleanly to baseline
    clock += 80 * 60 * 1000;
    g2.init(ws2.role);
    g2.effects.restore(ws2.entity, clock);
    const expiredStats = g2.stats(ws2.role);
    assert.equal(atkRestored, Math.floor(expiredStats.atk * 1.18));
    assert.equal(hpRestored, Math.floor(expiredStats.hp * 1.22));
    assert.equal(itemBuffRules.expMultiplier(ws2.role, clock), 1);
    assert.equal(itemBuffRules.damageTakenMultiplier(ws2.role, clock), 1);
  } finally {
    g2.effects.close();
    g2.jump.close();
  }
});
