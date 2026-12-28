const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Writer, validate } = require('../src/network/codec.cjs');
const Inventory = require('../src/gameplay/inventory.cjs');
const createFlashShop = require('../src/gameplay/flashshop.cjs');
const createTwitchGift = require('../src/gameplay/twitchgift.cjs');
const createTuiNhuY = require('../src/gameplay/tuinhuy.cjs');
const createCisha = require('../src/gameplay/cisha.cjs');
const createTetEvents = require('../src/gameplay/tet-events.cjs');
const createVngEvents = require('../src/gameplay/vng-events.cjs');
const createSystemEvents = require('../src/gameplay/system-events.cjs');
const flashCfg = require('../data/flashshop.json');
const tgCfg = require('../data/twitchgift.json');

class Reader {
  constructor(buf) { this.buf = buf; this.off = 0; this.bad = false; }
  get left() { return this.buf.length - this.off; }
  take(n) { if (this.off + n > this.buf.length) { this.bad = true; return false; } return true; }
  u8() { if (!this.take(1)) return 0; const v = this.buf.readUInt8(this.off); this.off += 1; return v; }
  u16() { if (!this.take(2)) return 0; const v = this.buf.readUInt16BE(this.off); this.off += 2; return v; }
  i16() { if (!this.take(2)) return 0; const v = this.buf.readInt16BE(this.off); this.off += 2; return v; }
  u32() { if (!this.take(4)) return 0; const v = this.buf.readUInt32BE(this.off); this.off += 4; return v; }
  i32() { if (!this.take(4)) return 0; const v = this.buf.readInt32BE(this.off); this.off += 4; return v; }
  f64() { if (!this.take(8)) return 0; const v = this.buf.readDoubleBE(this.off); this.off += 8; return v; }
  str() {
    const len = this.u16();
    if (!this.take(len)) return '';
    const s = this.buf.toString('utf8', this.off, this.off + len);
    this.off += len;
    return s;
  }
}

test('all new event configs reference real itemDefinitions and codec validates all new opcodes', () => {
  const allIds = new Set(Inventory.itemDefinitions.map(d => d.id));
  for (const row of flashCfg.rows) assert.equal(allIds.has(row.item), true, `flashshop item ${row.item}`);
  for (const [poolKey, list] of Object.entries(tgCfg.pools)) {
    for (const e of list) assert.equal(allIds.has(e.id), true, `twitchgift pool ${poolKey} item ${e.id}`);
  }
  for (const row of tgCfg.goldThresholds) assert.equal(allIds.has(row.item), true, `gold pinecone ${row.item}`);
  for (const [boxId, choices] of Object.entries(tgCfg.choiceBoxes)) {
    assert.equal(allIds.has(Number(boxId)), true, `choice box ${boxId}`);
    for (const c of choices) assert.equal(allIds.has(c.id), true, `choice item ${c.id}`);
  }

  // Validate new fixed & variable opcodes in codec.cjs
  validate(2840, Buffer.alloc(0));
  validate(2841, Buffer.alloc(6));
  validate(1108, Buffer.alloc(4));
  validate(1110, Buffer.alloc(5));
  validate(1115, Buffer.alloc(6));
  validate(1117, Buffer.alloc(11));
  validate(1119, Buffer.alloc(7));
  validate(1143, Buffer.alloc(6));
  validate(1145, Buffer.alloc(5));
  validate(1944, Buffer.alloc(1));
  validate(1949, Buffer.alloc(6));
  validate(2880, Buffer.from([1, 0, 0, 7, 222]));
  validate(2880, Buffer.from([2, 0, 0, 7, 222, 0, 0, 5]));
  validate(2920, Buffer.from([1, 0, 0, 6, 191]));
  const wishBody = new Writer().u8(3).i32(1727).str('Chúc mừng năm mới!').bytes();
  validate(2920, wishBody);
  assert.throws(() => validate(2880, Buffer.from([2, 0, 0])), /length/);
  assert.throws(() => validate(2920, Buffer.from([3, 0, 0, 6, 191, 0, 10])), /length/);
});

test('Flash Shop (Trân Phẩm Giờ Vàng) S2850 wire layout, stock limits, and TPoint spend tracking', () => {
  const sent = [];
  let spentTracked = 0;
  const send = (_ws, id, fn) => { const w = new Writer(); fn(w); sent.push({ id, b: w.bytes() }); };
  const inv = Inventory({ send() {}, save() {}, stats: () => ({ hp: 1000, mp: 500 }), mana: () => 500, self() {}, sheet() {} });
  const role = { id: 1, name: 'HưTrúc', wallet: { gold: 500, locked: 300 } };
  inv.init(role);
  role.inventory.pages = 4;
  const ws = { ready: true, readyState: 1, role };

  const fsShop = createFlashShop({
    send,
    grant: (r, id, n) => inv.grant(r, id, n),
    onSpend: (_ws, cost) => { spentTracked += cost; },
  });

  fsShop.login(ws);
  assert.equal(sent.find(p => p.id === 2851).b[0], 1, 'S2851 On = 1');

  sent.length = 0;
  fsShop.handle(ws, 2840, Buffer.alloc(0));
  const r = new Reader(sent.find(p => p.id === 2850).b);
  assert.ok(r.u32() > 0, 'resetIn > 0');
  const nRows = r.u16();
  assert.equal(nRows, flashCfg.rows.length);
  for (let i = 0; i < nRows; i++) {
    r.i32(); r.i32(); r.str(); r.i32(); r.u8(); r.i32(); r.i32(); r.i32(); r.i32(); r.i32(); r.i32(); r.u8(); r.i32(); r.i32(); r.i32();
  }
  assert.equal(r.u16(), 0);
  assert.equal(r.bad, false);
  assert.equal(r.left, 0, 'S2850 exact byte match');

  // Buy row 1 (Thông Tím 3300, money=2 locked gold, price=60) x2
  const buyLocked = new Writer().i32(1).u16(2).bytes();
  fsShop.handle(ws, 2841, buyLocked);
  assert.equal(role.wallet.locked, 300 - 120);
  assert.equal(spentTracked, 0, 'locked TPoint does not count as real TPoint spend');
  assert.ok(role.inventory.slots.some(it => it.id === 3300 && it.count === 2));

  // Buy row 5 (Rương Tử Kim 9221, money=1 TPoint, price=88) x2
  const buyGold = new Writer().i32(5).u16(2).bytes();
  fsShop.handle(ws, 2841, buyGold);
  assert.equal(role.wallet.gold, 500 - 176);
  assert.equal(spentTracked, 176, 'TPoint purchase feeds Tích Tiêu!');
});

test('TwitchGift: Tầm Bảo Sóc Báu, Thông Vàng, Rương Tử Kim, Túi Quà Cấp Độ, Hòm Tự Chọn & Thiên Chùy', () => {
  const sent = [];
  const send = (_ws, id, fn) => { const w = new Writer(); fn(w); sent.push({ id, b: w.bytes() }); };
  const inv = Inventory({ send() {}, save() {}, stats: () => ({ hp: 1000, mp: 500 }), mana: () => 500, self() {}, sheet() {} });
  const role = { id: 1, name: 'LệnhHồXung', level: 10, copper: 1000, wallet: { gold: 100, locked: 0 } };
  inv.init(role);
  role.inventory.pages = 6;
  const ws = { ready: true, readyState: 1, role };

  let topupBonus = 0;
  const tg = createTwitchGift({
    send,
    inventory: inv,
    onTopupBonus: (_ws, pts) => { topupBonus += pts; },
    random: () => 0.1,
  });

  // 1. Pinecone 3300 x2 -> reaches 150 friend points -> claims Thông Vàng 3011!
  inv.grant(role, 3300, 2);
  const pineSlot = role.inventory.slots.find(x => x.id === 3300);
  assert.equal(tg.use(ws, pineSlot), true);
  assert.ok(sent.some(p => p.id === 1308));

  for (let round = 0; round < 2; round++) {
    sent.length = 0;
    tg.handle(ws, 1108, new Writer().i32(3300).bytes());
    assert.ok(sent.some(p => p.id === 1300), 'S1300 16-slot board');
    tg.handle(ws, 1110, new Writer().i32(3300).u8(0).bytes());
    assert.ok(sent.some(p => p.id === 1302), 'S1302 clear');
    assert.ok(sent.some(p => p.id === 1303), 'S1303 next');
  }
  tg.handle(ws, 1114, Buffer.alloc(0));
  assert.ok(role.inventory.slots.some(x => x.id === 3011), 'Thông Vàng-Kinh Nghiệm 3011 granted!');

  // 2. Rương Tử Kim (9221): use -> S1300 -> C1109 Roll -> S1301 -> C1110 Receive
  inv.grant(role, 9221, 1);
  sent.length = 0;
  tg.use(ws, role.inventory.slots.find(x => x.id === 9221));
  assert.ok(sent.some(p => p.id === 1300));
  sent.length = 0;
  tg.handle(ws, 1109, new Writer().i32(9221).bytes());
  assert.ok(sent.some(p => p.id === 1301), 'S1301 wheel spin');
  tg.handle(ws, 1110, new Writer().i32(9221).u8(0).bytes());

  // 3. Túi Quà Cấp 5 (7100) -> chains into Túi Quà Cấp 10 (7101)!
  inv.grant(role, 7100, 1);
  const packItem = role.inventory.slots.find(x => x.id === 7100);
  sent.length = 0;
  tg.use(ws, packItem);
  assert.ok(sent.some(p => p.id === 1307), 'S1307 level pack popup');
  tg.handle(ws, 1115, new Writer().i32(7100).i16(packItem.slot).bytes());
  assert.ok(role.inventory.slots.some(x => x.id === 7101), 'chained into Túi Quà Cấp 10 (7101)');

  // 4. Hòm Tự Chọn (7822) -> choose index 3 (57007 Bí Kíp Cung Hậu Nghệ)
  inv.grant(role, 7822, 1);
  const choiceItem = role.inventory.slots.find(x => x.id === 7822);
  sent.length = 0;
  tg.use(ws, choiceItem);
  assert.ok(sent.some(p => p.id === 1313), 'S1313 choice box popup');
  tg.handle(ws, 1119, new Writer().i32(7822).i16(choiceItem.slot).u8(3).bytes());
  assert.ok(role.inventory.slots.some(x => x.id === 57007), 'chosen Bí Kíp Cung Hậu Nghệ granted');

  // 5. Thiên Chùy Bách Luyện (3006 Chùy tím) on Kiếm Tân Thủ (900101) -> +3 stars!
  inv.grant(role, 900101, 1);
  inv.grant(role, 3006, 1);
  const sword = role.inventory.slots.find(x => x.id === 900101 && x.slot >= 100);
  sent.length = 0;
  tg.handle(ws, 1117, new Writer().i16(sword.slot).i32(900101).u8(0).i32(3006).bytes());
  const prevReader = new Reader(sent.find(p => p.id === 1311).b);
  assert.equal(prevReader.i16(), 100);
  sent.length = 0;
  tg.handle(ws, 1118, new Writer().i16(sword.slot).i32(900101).u8(0).i32(3006).bytes());
  assert.equal(sword.stars.length, 3, 'sword forged to 3 stars');

  // 6. Đại Hồng Bao (7006) grants copper, locked TPoint, and +100 VNG topup credit!
  inv.grant(role, 7006, 1);
  tg.use(ws, role.inventory.slots.find(x => x.id === 7006));
  assert.equal(topupBonus, 100);
});

test('Túi Như Ý Bát Quái (tuinhuy.cjs): Càn Khôn Nhất Trịch 4 flips, 100% Hỗn Độn Khí & 24-card draw', () => {
  const sent = [];
  const send = (_ws, id, fn) => { const w = new Writer(); fn(w); sent.push({ id, b: w.bytes() }); };
  const inv = Inventory({ send() {}, save() {}, stats: () => ({ hp: 1000, mp: 500 }), mana: () => 500, self() {}, sheet() {} });
  const role = { id: 1, name: 'DươngQuá', wallet: { gold: 0, locked: 0 } };
  inv.init(role);
  role.inventory.pages = 5;
  const ws = { ready: true, readyState: 1, role };

  const tny = createTuiNhuY({ send, inventory: inv, random: () => 0.2 });
  inv.grant(role, 7012, 1);
  inv.grant(role, 9150, 15); // 15 Đá Huyền Hoàng for mode 4 (Càn Khôn Nhất Trịch)

  assert.equal(tny.use(ws, role.inventory.slots.find(x => x.id === 7012)), true);
  assert.ok(sent.some(p => p.id === 1314));

  sent.length = 0;
  tny.handle(ws, 1143, new Writer().i32(7012).u8(4).u8(0).bytes());
  assert.ok(sent.some(p => p.id === 1315), 'S1315 8-card board');

  for (let card = 0; card < 4; card++) {
    sent.length = 0;
    tny.handle(ws, 1144, new Writer().i32(7012).u8(4).u8(card).bytes());
    assert.ok(sent.some(p => p.id === 1316), `flip ${card + 1}`);
  }
  // 4 flips * 25 = 100% Hỗn Độn Khí -> super draw triggered!
  sent.length = 0;
  tny.handle(ws, 1145, new Writer().i32(7012).u8(4).bytes());
  assert.ok(sent.some(p => p.id === 1317), 'S1317 rest 4 cards');

  sent.length = 0;
  tny.handle(ws, 1147, new Writer().i32(7012).u8(4).u8(0).bytes());
  assert.ok(sent.some(p => p.id === 1319), 'S1319 claimed');

  sent.length = 0;
  tny.handle(ws, 1146, new Writer().i32(7012).u8(3).bytes());
  const drawBuf = sent.find(p => p.id === 1318).b;
  const rd = new Reader(drawBuf);
  assert.equal(rd.i32(), 7012);
  assert.equal(rd.u8(), 3);
  assert.equal(rd.u8(), 23, '23 unpicked cards + 1 won card = 24 cards on DrawPanel');
});

test('Thích Khách Mật Lệnh & Tiền Trang Ngầm + Lễ Hội Bánh Chưng Tết & Chúc Phúc + Weekend X2 EXP', () => {
  const sent = [];
  const broadcasts = [];
  const send = (_ws, id, fn) => { const w = new Writer(); fn(w); sent.push({ id, b: w.bytes() }); };
  const inv = Inventory({ send() {}, save() {}, stats: () => ({ hp: 1000, mp: 500 }), mana: () => 500, self() {}, sheet() {} });
  const role = { id: 1, name: 'QuáchTĩnh', level: 60, copper: 50000, wallet: { gold: 100, locked: 0 } };
  inv.init(role);
  role.inventory.pages = 5;
  const ws = { ready: true, readyState: 1, role };

  // 1. Cisha solo contract -> BOSS kill completes immediately -> claim Đĩnh Bạc (9319) -> exchange at Tiền Trang Ngầm
  const cisha = createCisha({
    send,
    clients: new Set([ws]),
    roles: () => [role],
    inventory: inv,
    broadcast: t => broadcasts.push(t),
  });
  // Player ID < 9001 on C1947 passes through (`false`) so pvp.cjs handles revenge!
  assert.equal(cisha.handle(ws, 1947, new Writer().i32(2).bytes()), false);

  cisha.handle(ws, 1950, new Writer().i32(1681).u8(1).bytes()); // accept at Lục Tiểu Phụng
  assert.equal(role.cisha.status, 1);
  cisha.onKill(ws, { isBoss: true });
  assert.ok(role.cisha.rewardAmount >= 20, 'reward ready');
  cisha.handle(ws, 1946, Buffer.alloc(0)); // Claim Đĩnh Bạc
  assert.ok(role.inventory.slots.some(x => x.id === 9319 && x.count >= 20));
  cisha.handle(ws, 1949, new Writer().i32(2).i16(2).bytes()); // Exchange 2x Thông Tím (16 Đĩnh Bạc)
  assert.ok(role.inventory.slots.some(x => x.id === 3300 && x.count === 2));

  // 2. Nồi Bánh Chưng Tết (C2880) & Chúc Phúc Năm Mới (C2920)
  let wishTopup = 0;
  const tet = createTetEvents({
    send,
    inventory: inv,
    onTopupBonus: (_ws, pts) => { wishTopup += pts; },
    broadcast: t => broadcasts.push(t),
  });
  inv.grant(role, 9298, 5);
  inv.grant(role, 9318, 5);
  sent.length = 0;
  tet.handle(ws, 2880, new Writer().u8(1).i32(2014).bytes());
  assert.ok(sent.some(p => p.id === 2890));
  tet.handle(ws, 2880, new Writer().u8(2).i32(2014).u8(0).i16(1).bytes());
  tet.handle(ws, 2880, new Writer().u8(3).i32(2014).bytes());
  assert.ok(role.inventory.slots.some(x => x.id === 7006), 'cooked Đại Hồng Bao (Event)');

  tet.handle(ws, 2920, new Writer().u8(1).i32(1727).bytes());
  assert.ok(sent.some(p => p.id === 2925));
  tet.handle(ws, 2920, new Writer().u8(3).i32(1727).str('Vạn sự như ý, tỷ võ thành danh!').bytes());
  assert.equal(wishTopup, 50, 'New Year Wish granted +50 topup bonus');
  assert.ok(broadcasts.some(t => t.includes('Vạn sự như ý')));

  // 3. Expanded VNG Event Hub (11 main events 11..21 + 4 race boards + 12-month theme switching)
  const vng = createVngEvents({
    send,
    clients: new Set([ws]),
    roles: () => [role],
    grant: (r, id, n) => inv.grant(r, id, n),
  });
  assert.equal(vng.setMonthMode(9), true);
  assert.match(vng.status().activeMonthTheme.title, /Trung Thu/);
  sent.length = 0;
  vng.handle(ws, 1240, new Writer().i32(1).bytes());
  const listReader = new Reader(sent.find(p => p.id === 1260).b);
  listReader.i32(); listReader.str();
  assert.equal(listReader.u16(), 20, '16 main events (11..26) + 4 Đua Top boards (880001..880004)');

  // Claim Event 21 ([Mới] Hội Tầm Bảo starter bundle)
  vng.handle(ws, 1242, new Writer().i32(21).i32(0).i32(1).bytes());
  assert.ok(role.inventory.slots.some(x => x.id === 7100), 'received Túi Quà Cấp 5 from Event 21');

  // 4. Weekend X2 EXP (Saturday 14:30 is open!)
  const sat1430 = new Date(2026, 11, 26, 14, 30, 0).getTime(); // Saturday 26/12/2026 14:30
  const sysEv = createSystemEvents({ send() {}, clients: new Set(), now: () => sat1430 });
  assert.equal(sysEv.expMultiplier(), 2, 'Saturday 14:30 is inside Weekend X2 EXP window');
});
