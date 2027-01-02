// Phase 26 Test Suite:
// [ITEM-EVENT] Sự kiện Thu Thập & Hợp Thành Bảo Vật Giang Hồ VNG:
//   - 6 vật phẩm sự kiện (912101..912106) có định nghĩa S240/S1442 hợp lệ & icon/iconBig xác minh trên đĩa (0 lỗi 404)
//   - Đánh quái thường, Tinh Anh & BOSS rơi Mảnh Thần Thiết (912101), Túi Gấm Giang Hồ (912102), Lệnh Bài Võ Lâm (912103)
//   - Nhấp đúp C260 trực tiếp trên nguyên liệu ghép ngay hoặc báo tiến độ X/Y; nhấp đúp mở Rương Thần Binh Lục Phái (912104),
//     Lễ Bao Chân Khí & TP Khóa (912105) và ấp nở Trứng Thần Thú Giang Hồ (912106) vào chuồng thú
//   - NPC Sứ Giả Hoạt Động Tương Dương (1727, 71:71) S320 mở đủ menu 1137 & 1067; C1246 NpcClaim phát Túi Lộc Bảo Vật Ngày;
//     S1260 npcEvents ánh xạ 1727 -> Event #28; C1241/C1242 đổi lặp lại & tự chọn Thần Binh 6 phái (view=9) + lệnh /hopthanh
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { Writer } = require('../src/network/codec.cjs');
const { World } = require('../src/world/world.cjs');
const wire = require('../src/data/item-def-wire.cjs');
const createInventory = require('../src/gameplay/inventory.cjs');
const createGameplay = require('../src/gameplay/gameplay.cjs');
const createChatCommands = require('../src/gameplay/chat-commands.cjs');
const jianghuTreasure = require('../src/gameplay/jianghu-treasure.cjs');

const ROOT = path.resolve(__dirname, '../..');
const H5 = path.join(ROOT, 'client/cdn-mct.tepaylink.vn/h5');
const defById = new Map(createInventory.itemDefinitions.map((d) => [d.id, d]));

class Reader {
  constructor(buf) { this.b = buf; this.o = 0; }
  u8() { return this.b.readUInt8(this.o++); }
  u16() { const v = this.b.readUInt16BE(this.o); this.o += 2; return v; }
  i32() { const v = this.b.readInt32BE(this.o); this.o += 4; return v; }
  str() { const n = this.u16(); const s = this.b.toString('utf8', this.o, this.o + n); this.o += n; return s; }
  get left() { return this.b.length - this.o; }
}

test('Phase 26: All 6 Jianghu Treasure Event items (912101..912106) have verified icons, S240/S1442 defs & tiered monster/boss drop rates', () => {
  for (const row of jianghuTreasure.ITEMS) {
    const d = defById.get(row.id);
    assert.ok(d, `catalog holds event item ${row.id} (${row.name})`);
    assert.equal(d.quality, row.quality);
    assert.equal(fs.existsSync(path.join(H5, `res/data/ico_jpg/icon_${d.icon}.jpg`)), true, `${row.id} small icon_${d.icon}.jpg`);
    assert.equal(fs.existsSync(path.join(H5, `res/data/ico_big/ico${d.iconBig}.png`)), true, `${row.id} big ico${d.iconBig}.png`);
  }

  // Verify C1663 DefAsk round-trip
  const packets = [];
  const send = (_ws, id, fn) => { const w = new Writer(); fn(w); packets.push({ id, b: w.bytes() }); };
  const inv = createInventory({ send, save() {}, self() {}, sheet() {} });
  const ws = { ready: true, role: { id: 1, level: 120, party: 5 } };
  inv.handle(ws, 1663, wire.defAsk(jianghuTreasure.ITEMS.map((x) => x.id)));
  const defs = wire.parseDefs(packets.find((p) => p.id === 240).b);
  const more = wire.parseDefMore(packets.find((p) => p.id === 1442).b);
  assert.equal(defs.length, 6);
  assert.equal(more.find((m) => m.id === 912106)?.quality, 6);

  // Verify BOSS drops all 3 collectibles (Mảnh Thần Thiết, Túi Gấm Giang Hồ, Lệnh Bài Võ Lâm)
  const bossDrops = jianghuTreasure.rollMonsterDrops(ws.role, { name: 'Hồng Hoang Ma Đế', level: 300, maxHp: 5_000_000, isBoss: true }, 20318, () => 0.2);
  assert.deepEqual(bossDrops.map((d) => d.itemId), [912101, 912102, 912103]);
  assert.ok(bossDrops.every((d) => d.count >= 1));

  // Verify Elite & Normal monster drops
  const eliteDrops = jianghuTreasure.rollMonsterDrops(ws.role, { name: '【Tinh Anh】Hộ Pháp', level: 160, maxHp: 45_000 }, 20303, () => 0.2);
  assert.equal(eliteDrops.length, 3);
  const normalDrops = jianghuTreasure.rollMonsterDrops(ws.role, { name: 'Sơn Tặc', level: 120, maxHp: 8000 }, 20301, () => 0.02);
  assert.ok(normalDrops.some((d) => d.itemId === 912101));
});

test('Phase 26: Bag double-click C260 crafts & opens Rương Thần Binh 6 Phái, Lễ Bao Chân Khí & TP Khóa, and Trứng Thần Thú Giang Hồ', () => {
  const packets = [];
  const world = new World({ enter() {}, leave() {} });
  const ws = {
    ready: true,
    role: {
      id: 601,
      name: 'BạchĐàTầmBảo',
      party: 5, // Bạch Đà -> should receive 101851 Vạn Độc Linh Xà Phiến (Bậc 220)!
      sex: 1,
      level: 160,
      scene: 20002,
      x: 71,
      y: 71,
      copper: 100_000,
      zhenqi: { now: 10_000, max: 1_000_000 },
      wallet: { gold: 0, locked: 0 },
    },
  };
  const send = (_peer, id, fn) => { const w = new Writer(); fn(w); packets.push({ id, b: w.bytes() }); };
  const game = createGameplay({
    send,
    save() {},
    world,
    enableSystemEvents: true,
    clients: new Set([ws]),
    roles: () => [ws.role],
  });

  try {
    game.init(ws.role);
    ws.entity = { id: ws.role.id, scene: 20002, x: 71, y: 71, peer: ws };
    world.add(ws.entity);
    game.inventory.handle(ws, 265, Buffer.alloc(0)); // expand to 2 pages so bag has plenty of room

    // 1. Clicking Mảnh Thần Thiết when short shows clear X/12 progress without losing materials
    assert.equal(game.inventory.grant(ws.role, 912101, 5), true);
    const ironSlot1 = ws.role.inventory.slots.find((it) => it.id === 912101);
    packets.length = 0;
    game.handle(ws, 260, new Writer().i32(912101).i16(ironSlot1.slot).i32(1).bytes());
    assert.equal(jianghuTreasure.bagCount(ws.role, 912101), 5, 'kept 5 Mảnh Thần Thiết when below recipe cost');
    const progressNotice = packets.filter((p) => p.id === 112).map((p) => p.b.toString('utf8')).join('\n');
    assert.match(progressNotice, /5\/12 Mảnh Thần Thiết/);

    // 2. Grant remaining materials and double-click C260 on all 3 collectibles to craft all 3 chests/eggs!
    assert.equal(game.inventory.grant(ws.role, 912101, 7), true);  // total 12 Mảnh Thần Thiết
    assert.equal(game.inventory.grant(ws.role, 912102, 14), true); // 8 for Lễ Bao + 6 for Trứng Thần Thú
    assert.equal(game.inventory.grant(ws.role, 912103, 10), true); // 4 for Rương Thần Binh + 6 for Trứng Thần Thú

    for (const matId of [912101, 912102, 912103]) {
      const sl = ws.role.inventory.slots.find((it) => it.slot >= 100 && it.id === matId);
      game.handle(ws, 260, new Writer().i32(matId).i16(sl.slot).i32(1).bytes());
    }
    assert.equal(jianghuTreasure.bagCount(ws.role, 912104), 1, 'crafted 1 Rương Thần Binh Lục Phái');
    assert.equal(jianghuTreasure.bagCount(ws.role, 912105), 1, 'crafted 1 Lễ Bao Chân Khí & TP Khóa');
    assert.equal(jianghuTreasure.bagCount(ws.role, 912106), 1, 'crafted 1 Trứng Thần Thú Giang Hồ');

    // 3. Double-click Rương Thần Binh Lục Phái (912104) -> grants Bạch Đà Bậc 220 Divine Weapon 101851 with active hidden[]!
    const chestSlot = ws.role.inventory.slots.find((it) => it.id === 912104).slot;
    game.handle(ws, 260, new Writer().i32(912104).i16(chestSlot).i32(1).bytes());
    const divineFan = ws.role.inventory.slots.find((it) => it.id === 101851);
    assert.ok(divineFan, 'opened Rương Thần Binh Lục Phái -> received Bạch Đà Vạn Độc Linh Xà Phiến (101851)');
    assert.ok(Array.isArray(divineFan.hidden) && divineFan.hidden[0].on === true, 'granted weapon carries active hidden attributes');

    // 4. Double-click Lễ Bao Chân Khí & TP Khóa (912105) -> +80k Chân Khí, +600 TP Khóa, +1.5M Đồng, +150 TPoint Nạp!
    const zqBefore = ws.role.zhenqi.now;
    const lockedBefore = ws.role.wallet.locked;
    const copperBefore = ws.role.copper;
    const giftSlot = ws.role.inventory.slots.find((it) => it.id === 912105).slot;
    game.handle(ws, 260, new Writer().i32(912105).i16(giftSlot).i32(1).bytes());
    assert.equal(ws.role.zhenqi.now - zqBefore, 80_000);
    assert.equal(ws.role.wallet.locked - lockedBefore, 600);
    assert.equal(ws.role.copper - copperBefore, 1_500_000);
    assert.ok((ws.role.vngEvents?.totalPaid || 0) >= 150, 'credited +150 VNG topup milestone points');

    // 5. Double-click Trứng Thần Thú Giang Hồ (912106) -> hatches a rare Peak Mount into role.mounts.list!
    const mountsBefore = ws.role.mounts?.list?.length || 0;
    const eggSlot = ws.role.inventory.slots.find((it) => it.id === 912106).slot;
    game.handle(ws, 260, new Writer().i32(912106).i16(eggSlot).i32(1).bytes());
    assert.equal((ws.role.mounts?.list?.length || 0), mountsBefore + 1, 'hatched rare Divine Beast into stable');
    assert.ok(jianghuTreasure.EGG_MOUNT_POOL.includes(ws.role.mounts.list.at(-1).horseId));
  } finally {
    game.effects.close();
    game.jump.close();
  }
});

test('Phase 26: NPC 1727 S320 menu (1137/1067), C1246 Daily Starter, VNG Event #28 S1260/S1261/S1265 & repeatable/choice C1242 exchange + /hopthanh', () => {
  const packets = [];
  const world = new World({ enter() {}, leave() {} });
  const scenes = new Map([
    [20002, { id: 20002, name: 'Tương Dương', w: 160, h: 160, npcs: [{ id: 1727, name: 'Sứ Giả Hoạt Động', icon: 1010, x: 71, y: 71 }], monsters: [], trans: [] }],
  ]);
  const ws = {
    ready: true,
    role: {
      id: 602,
      name: 'MinhGiáoThánhSứ',
      party: 6,
      sex: 0,
      level: 185,
      scene: 20002,
      x: 71,
      y: 71,
      copper: 200_000,
    },
  };
  const send = (_peer, id, fn) => { const w = new Writer(); fn(w); packets.push({ id, b: w.bytes() }); };
  const game = createGameplay({
    send,
    save() {},
    world,
    scenes,
    enableSystemEvents: true,
    clients: new Set([ws]),
    roles: () => [ws.role],
  });

  try {
    game.init(ws.role);
    ws.entity = { id: ws.role.id, scene: 20002, x: 71, y: 71, peer: ws };
    world.add(ws.entity);
    game.inventory.handle(ws, 265, Buffer.alloc(0));

    // 1. Talk to NPC 1727 (C300) -> verify S320 includes Func 1137 & Func 1067
    packets.length = 0;
    game.handle(ws, 300, new Writer().i32(1727).bytes());
    const s320 = packets.find((p) => p.id === 320);
    assert.ok(s320, 'NPC 1727 answered C300 with S320 menu');
    const r320 = new Reader(s320.b);
    assert.equal(r320.i32(), 1727);
    r320.i32(); r320.i32();
    const fnCount = r320.u8();
    const funcs = [];
    for (let i = 0; i < fnCount; i++) funcs.push({ id: r320.i32(), name: r320.str(), kind: r320.u8() });
    assert.ok(funcs.some((f) => f.id === 1137 && /Hợp Thành Bảo Vật/.test(f.name)), 'S320 exposes Oot func 1137');
    assert.ok(funcs.some((f) => f.id === 1067 && /Túi Lộc Bảo Vật/.test(f.name)), 'S320 exposes Not func 1067');

    // 2. Click Func 1067 -> C1246 NpcClaim(1727, 1067) grants free daily starter (4+3+2) & emits S1260 npcEvents(28, 1727) + S1261(28)!
    packets.length = 0;
    game.handle(ws, 1246, new Writer().i32(1727).i32(1067).bytes());
    assert.equal(jianghuTreasure.bagCount(ws.role, 912101), 4);
    assert.equal(jianghuTreasure.bagCount(ws.role, 912102), 3);
    assert.equal(jianghuTreasure.bagCount(ws.role, 912103), 2);

    const s1260 = packets.find((p) => p.id === 1260);
    assert.ok(s1260, 'emitted S1260 GiftList');
    const r1260 = new Reader(s1260.b);
    r1260.i32(); r1260.str();
    const evCount = r1260.u16();
    const listedIds = [];
    for (let i = 0; i < evCount; i++) { listedIds.push(r1260.i32()); r1260.str(); r1260.u8(); }
    assert.ok(listedIds.includes(28), 'Event #28 listed in S1260');
    const npcMapCount = r1260.u16();
    assert.equal(npcMapCount, 1);
    assert.equal(r1260.i32(), 28, 'S1260 npcEvents maps to Event #28');
    assert.equal(r1260.i32(), 1727, 'S1260 npcEvents maps from NPC 1727');

    // 3. Grant materials for repeatable Order 1 (twice!) and Order 4 (view=9 choose Minh Giáo 101861) via C1242 Claim!
    assert.equal(game.inventory.grant(ws.role, 912102, 13), true); // total 16 Túi Gấm -> enough for 2x Order 1!
    assert.equal(game.inventory.grant(ws.role, 912101, 16), true); // total 20 Mảnh Thần Thiết
    assert.equal(game.inventory.grant(ws.role, 912103, 6), true);  // total 8 Lệnh Bài Võ Lâm

    // Red dot S1265 should highlight Event 28
    packets.length = 0;
    game.vngEvents.sendGiftDots(ws);
    const s1265 = packets.find((p) => p.id === 1265);
    const r1265 = new Reader(s1265.b);
    const dotIds = [];
    for (let n = r1265.u16(); n > 0; n--) dotIds.push(r1265.i32());
    assert.ok(dotIds.includes(28), 'S1265 red dot highlights Event #28 when craftable');

    // Repeatable C1242 claim on Event 28, Order 1 twice in a row!
    game.handle(ws, 1242, new Writer().i32(28).i32(3).i32(1).bytes());
    game.handle(ws, 1242, new Writer().i32(28).i32(3).i32(1).bytes());
    assert.equal(jianghuTreasure.bagCount(ws.role, 912105), 2, 'repeatable Event #28 Order 1 crafted 2 Lễ Bao');
    assert.equal(jianghuTreasure.bagCount(ws.role, 912102), 0, 'deducted 16 Túi Gấm Giang Hồ cleanly');

    // View=9 Choice C1242 claim on Event 28, Order 4 choosing Minh Giáo Cửu Dương Liệt Diễm Đao (101861)!
    game.handle(ws, 1242, new Writer().i32(28).i32(101861).i32(4).bytes());
    assert.ok(ws.role.inventory.slots.some((it) => it.id === 101861), 'Event #28 Order 4 view=9 forged chosen Minh Giáo Divine Blade 101861');
    assert.equal(jianghuTreasure.bagCount(ws.role, 912101), 0);
    assert.equal(jianghuTreasure.bagCount(ws.role, 912103), 0);

    // 4. Verify /hopthanh chat command & /hopthanh 1 quick craft
    assert.equal(game.inventory.grant(ws.role, 912102, 8), true);
    const chat = createChatCommands({ send, save() {}, gameplay: game, scenes, collision: null, roles: () => [ws.role] });
    packets.length = 0;
    assert.equal(chat.handle(ws, '/hopthanh'), true);
    assert.match(packets.map((p) => p.b.toString('utf8')).join('\n'), /8\/8 Túi Gấm Giang Hồ/);
    assert.equal(chat.handle(ws, '/hopthanh 1'), true);
    assert.equal(jianghuTreasure.bagCount(ws.role, 912105), 3, '/hopthanh 1 synthesized Lễ Bao directly');
  } finally {
    game.effects.close();
    game.jump.close();
  }
});
