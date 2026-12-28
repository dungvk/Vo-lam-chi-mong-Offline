const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Writer, validate } = require('../src/network/codec.cjs');
const createVngEvents = require('../src/gameplay/vng-events.cjs');
const vngConfig = require('../data/vng-events.json');
const Inventory = require('../src/gameplay/inventory.cjs');

// Binary reader matching the original client's PacketReader (`u8`, `u16`, `u32`, `i32`, `f64`, `str`, `left`, `bad`).
class Reader {
  constructor(buf) {
    this.buf = buf;
    this.off = 0;
    this.bad = false;
  }
  get left() {
    return this.buf.length - this.off;
  }
  take(n) {
    if (this.off + n > this.buf.length) { this.bad = true; return false; }
    return true;
  }
  u8() { if (!this.take(1)) return 0; const v = this.buf.readUInt8(this.off); this.off += 1; return v; }
  u16() { if (!this.take(2)) return 0; const v = this.buf.readUInt16BE(this.off); this.off += 2; return v; }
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

// Client reader `Cq` for S2643 (main.js `naptichluy`).
function readTopupPart(buf) {
  const r = new Reader(buf);
  const part = r.u8();
  const has = r.u8() !== 0;
  if (!has) return { part, has, bad: r.bad };
  const out = {
    part,
    has,
    line: r.i32(),
    name: r.str(),
    span: r.str(),
    state: r.u8(),
    left: r.i32(),
    toMidnight: r.i32(),
    paid: r.i32(),
    cur: 0,
    days: [],
    mocs: [],
    desc: '',
  };
  const readMoc = () => {
    const m = { order: r.i32(), need: r.i32(), status: r.u8(), items: [] };
    for (let n = r.u16(); n > 0; n--) m.items.push({ id: r.i32(), count: r.i32(), bind: r.u8() !== 0 });
    if (part === 3) { m.thr = r.i32(); m.got = r.u16(); }
    return m;
  };
  if (part === 1 || part === 4) {
    const numDays = r.u16();
    out.cur = r.u16();
    for (let i = 0; i < numDays; i++) {
      const d = { day: r.u16(), status: r.u8(), mocs: [] };
      for (let m = r.u16(); m > 0; m--) d.mocs.push(readMoc());
      out.days.push(d);
    }
  } else {
    for (let m = r.u16(); m > 0; m--) out.mocs.push(readMoc());
  }
  if (r.left > 0) out.desc = r.str();
  out.bad = r.bad;
  out.remaining = r.left;
  return out;
}

// Client reader `Mq` for S2646 (main.js `tieuphi`).
function readSpendTabs(buf) {
  const r = new Reader(buf);
  const readMocs = () => {
    const list = [];
    for (let n = r.u16(); n > 0; n--) {
      const m = { order: r.i32(), need: r.i32(), status: r.u8(), items: [] };
      for (let k = r.u16(); k > 0; k--) m.items.push({ id: r.i32(), count: r.i32(), bind: r.u8() !== 0 });
      list.push(m);
    }
    return list;
  };
  const tabs = [];
  for (let n = r.u8(); n > 0; n--) {
    const t = {
      id: r.i32(),
      name: r.str(),
      span: r.str(),
      left: r.i32(),
      spent: r.i32(),
      day: r.u8() !== 0,
      mocs: readMocs(),
      cur: 0,
      days: [],
    };
    if (t.day) {
      t.cur = r.i32();
      for (let d = r.u16(); d > 0; d--) {
        t.days.push({ day: r.i32(), spent: r.i32(), mocs: readMocs() });
      }
    }
    tabs.push(t);
  }
  assert.equal(r.bad, false, 'S2646 cleanly decoded');
  assert.equal(r.left, 0, 'S2646 exact length');
  return tabs;
}

// Client reader `Qt` for S1261 (chunk-HGOYDMSI.js `gift`).
function readGiftInfo(buf) {
  const r = new Reader(buf);
  const out = { id: r.i32(), contents: [] };
  const readAwards = () => {
    const a = [];
    for (let n = r.u8(); n > 0; n--) a.push({ id: r.i32(), count: r.i32(), name: r.str(), icon: r.i32(), bind: r.u8() === 1 });
    return a;
  };
  for (let n = r.u16(); n > 0; n--) {
    const c = { eventId: r.i32(), view: r.u8(), text: r.str(), awards: [], order: 0, btn: '', iconBig: 0 };
    if (c.view === 3 || c.view === 9) { c.awards = readAwards(); c.order = r.i32(); c.btn = r.str(); }
    else if (c.view === 10) { c.awards = [{ id: r.i32(), name: r.str() }]; c.iconBig = r.i32(); c.btn = r.str(); }
    else if (c.view === 51) { /* text only */ }
    else if (c.view === 60) {
      c.race = { state: r.u8(), start: r.u32(), end: r.u32(), now: r.u32(), column: r.str(), rank: r.u16(), has: r.u8() === 1, value: r.f64(), note: r.str() };
    } else if (c.view === 61) {
      const tb = { column: r.str(), rows: [], footer: '' };
      for (let k = r.u8(); k > 0; k--) tb.rows.push({ rank: r.u16(), name: r.str(), value: r.f64() });
      tb.footer = r.str();
      c.table = tb;
    } else if (c.view === 62) {
      c.awards = readAwards();
    } else if (c.view === 64) {
      c.code = { id: r.i32(), desc: r.str(), howTo: r.str(), timeText: r.str(), start: r.u32(), end: r.u32(), now: r.u32(), claimed: r.u8() === 1, hourText: r.str(), showCode: '' };
      c.awards = readAwards();
    } else assert.fail('unexpected view ' + c.view);
    out.contents.push(c);
  }
  if (r.left > 0 && r.u8() === 1) out.span = { start: r.u32(), end: r.u32(), now: r.u32() };
  if (r.left > 0) for (let n = r.u16(); n > 0; n--) { r.u16(); r.u8(); r.i32(); }
  if (r.left > 0) {
    for (let n = r.u16(); n > 0; n--) {
      const idx = r.u16();
      out.contents[idx].npc = { func: r.i32(), state: r.u8(), cur: r.i32(), need: r.i32() };
    }
  }
  if (r.left > 0) for (let n = r.u16(); n > 0; n--) { r.u16(); r.i32(); }
  if (r.left > 0) for (let n = r.u16(); n > 0; n--) { const idx = r.u16(); out.contents[idx].code.showCode = r.str(); }
  if (r.left > 0) for (let n = r.u16(); n > 0; n--) { const idx = r.u16(); out.contents[idx].code.claimedAt = r.u32(); }
  assert.equal(r.bad, false, 'S1261 cleanly decoded');
  assert.equal(r.left, 0, 'S1261 exact length');
  return out;
}

test('every positive item id in vng-events.json exists in inventory coreDefinitions', () => {
  const coreIds = new Set(Inventory.coreDefinitions.map(d => d.id));
  const checkItems = (items, ctx) => {
    for (const it of items) {
      if (it.id > 0) assert.equal(coreIds.has(it.id), true, `missing item ${it.id} in ${ctx}`);
    }
  };
  for (const [k, part] of Object.entries(vngConfig.topup)) {
    for (const t of part.tiers) checkItems(t.items, `topup.${k}`);
  }
  for (const [k, tab] of Object.entries(vngConfig.spend)) {
    for (const t of tab.tiers) checkItems(t.items, `spend.${k}`);
  }
  for (const row of vngConfig.shop) {
    assert.equal(coreIds.has(row.itemId), true, `missing shop item ${row.itemId}`);
  }
  for (const [k, list] of Object.entries(vngConfig.raceRewards)) {
    checkItems(list, `raceRewards.${k}`);
  }
});

test('codec validates all VNG event inbound packet lengths', () => {
  validate(2642, Buffer.alloc(0));
  validate(2645, Buffer.alloc(0));
  validate(1240, Buffer.alloc(4));
  validate(1241, Buffer.alloc(4));
  validate(1242, Buffer.alloc(12));
  validate(1243, Buffer.alloc(8));
  validate(1244, Buffer.alloc(12));
  validate(2700, Buffer.alloc(3));
  assert.throws(() => validate(1242, Buffer.alloc(8)), /length/);
  assert.throws(() => validate(2700, Buffer.alloc(4)), /length/);
});

test('topup, spend, seasonal gift hub, multi-choice skill books, event shop, giftcodes and dua top work end-to-end', () => {
  let clock = new Date(2026, 11, 16, 14, 0, 0, 0).getTime(); // Wednesday 16/12/2026 (Q4)
  const sent = [];
  const send = (_ws, id, fn) => { const w = new Writer(); fn(w); sent.push({ id, b: w.bytes() }); };
  const inv = Inventory({ send() {}, save() {}, stats: () => ({ hp: 1000, mp: 500 }), mana: () => 500, self() {}, sheet() {} });

  const role1 = { id: 1, account: 'acc1', name: 'KiềuPhong', level: 92, copper: 50000, wallet: { gold: 500, locked: 0 }, jingjie: { level: 6 } };
  const role2 = { id: 2, account: 'acc2', name: 'ĐoànDự', level: 65, copper: 10000, wallet: { gold: 100, locked: 0 }, jingjie: { level: 3 } };
  inv.init(role1);
  role1.inventory.pages = 5;
  inv.init(role2);

  const ws1 = { ready: true, readyState: 1, role: role1 };
  const clients = new Set([ws1]);

  const vng = createVngEvents({
    send,
    save() {},
    clients,
    roles: () => [role1, role2],
    grant: (r, id, n) => inv.grant(r, id, n),
    power: r => r.level * 1200,
    now: () => clock,
    pushFeatures: true,
  });

  // 1. Login pushes S1190 (with 1 and 2099), S2644, S2647, S1265
  vng.login(ws1);
  assert.ok(sent.some(p => p.id === 1190), 'S1190 pushed');
  assert.ok(sent.some(p => p.id === 2644), 'S2644 pushed');
  assert.ok(sent.some(p => p.id === 2647), 'S2647 pushed');
  assert.ok(sent.some(p => p.id === 1265), 'S1265 pushed');

  // 2. Simulate VNG topup (+1200 TPoint) and verify all 4 Nạp Tích Lũy parts decode cleanly
  vng.recordTopup(ws1, 1200, { creditWallet: true, source: 'Test' });
  assert.equal(role1.wallet.gold, 1700);
  sent.length = 0;
  vng.handle(ws1, 2642, Buffer.alloc(0));
  const parts = sent.filter(p => p.id === 2643).map(p => readTopupPart(p.b));
  assert.equal(parts.length, 4);
  for (const p of parts) {
    assert.equal(p.bad, false, `part ${p.part} decoded`);
    assert.equal(p.remaining, 0, `part ${p.part} exact bytes`);
  }
  // Part 1 (Nạp Ngày): Wednesday is curDay = 3, milestone 1 (50 TP) at order 301 is status 1 (claimable)
  const p1 = parts.find(p => p.part === 1);
  assert.equal(p1.paid, 1200);
  const wedDay = p1.days.find(d => d.day === p1.cur);
  assert.equal(wedDay.mocs[0].status, 1);

  // Claim Nạp Ngày order = p1.cur * 100 + 1 via C1242(101, 0, order)
  const claimBuf = Buffer.alloc(12);
  claimBuf.writeInt32BE(101, 0);
  claimBuf.writeInt32BE(0, 4);
  claimBuf.writeInt32BE(wedDay.mocs[0].order, 8);
  sent.length = 0;
  vng.handle(ws1, 1242, claimBuf);
  const p1After = sent.filter(p => p.id === 2643).map(p => readTopupPart(p.b)).find(p => p.part === 1);
  assert.equal(p1After.days.find(d => d.day === p1.cur).mocs[0].status, 2, 'marked claimed');

  // 3. Buy from Event 16 (Shop Ưu Đãi Quý) -> tests C1243 Quote, C1244 Buy, AND auto-records Tích Tiêu!
  sent.length = 0;
  const quoteReq = Buffer.alloc(8);
  quoteReq.writeInt32BE(16, 0);
  quoteReq.writeInt32BE(1213, 4); // Long Châu (60 TPoint)
  vng.handle(ws1, 1243, quoteReq);
  assert.ok(sent.some(p => p.id === 1262), 'S1262 Quote returned');

  sent.length = 0;
  const buyReq = Buffer.alloc(12);
  buyReq.writeInt32BE(16, 0);
  buyReq.writeInt32BE(1213, 4);
  buyReq.writeInt32BE(6, 8); // 6 * 60 = 360 TPoint spent!
  vng.handle(ws1, 1244, buyReq);
  assert.ok(sent.some(p => p.id === 1263), 'S1263 Buy returned');
  assert.equal(role1.wallet.gold, 1700 - 360);

  // Verify Tích Tiêu (C2645 -> S2646) tracked the 360 TPoint across Daily, Monthly, Quarterly, Yearly!
  sent.length = 0;
  vng.handle(ws1, 2645, Buffer.alloc(0));
  const spendPkt = sent.find(p => p.id === 2646);
  const tabs = readSpendTabs(spendPkt.b);
  assert.equal(tabs.length, 4);
  assert.equal(tabs[0].spent, 360);
  assert.equal(tabs[1].spent, 360); // Tích Tiêu Tháng milestone 300 TP should be claimable!
  assert.equal(tabs[1].mocs[0].status, 1);

  // Claim Tích Tiêu Tháng (id 202, order 1)
  const claimSpend = Buffer.alloc(12);
  claimSpend.writeInt32BE(202, 0);
  claimSpend.writeInt32BE(0, 4);
  claimSpend.writeInt32BE(1, 8);
  sent.length = 0;
  vng.handle(ws1, 1242, claimSpend);
  const tabsAfter = readSpendTabs(sent.find(p => p.id === 2646).b);
  assert.equal(tabsAfter[1].mocs[0].status, 2);

  // 4. Multi-choice Quarterly Skill Book (Event 14, view 9) — choose Bí Kíp Giáng Long (2042)
  sent.length = 0;
  const infoReq = Buffer.alloc(4);
  infoReq.writeInt32BE(14, 0);
  vng.handle(ws1, 1241, infoReq);
  const ev14 = readGiftInfo(sent.find(p => p.id === 1261).b);
  assert.equal(ev14.contents[1].view, 9);

  const chooseBook = Buffer.alloc(12);
  chooseBook.writeInt32BE(14, 0);
  chooseBook.writeInt32BE(2042, 4); // chosen itemId
  chooseBook.writeInt32BE(1, 8);    // order 1 (1000 TPoint Quý)
  vng.handle(ws1, 1242, chooseBook);
  assert.ok(role1.inventory.slots.some(it => it.id === 2042 && it.count >= 10), 'chosen Bí Kíp Giáng Long granted');

  // 5. Giftcode tab (9100000) & Race tab (880001) & DuaTop (C2700 -> S2705)
  sent.length = 0;
  infoReq.writeInt32BE(9100000, 0);
  vng.handle(ws1, 1241, infoReq);
  const gcInfo = readGiftInfo(sent.find(p => p.id === 1261).b);
  assert.ok(gcInfo.contents.length >= 4);
  assert.ok(gcInfo.contents.some(c => c.code?.showCode === 'VLCMVNG2026'));

  sent.length = 0;
  infoReq.writeInt32BE(880001, 0);
  vng.handle(ws1, 1241, infoReq);
  const raceInfo = readGiftInfo(sent.find(p => p.id === 1261).b);
  assert.equal(raceInfo.contents[0].view, 60);
  assert.equal(raceInfo.contents[0].race.rank, 1);
  assert.equal(raceInfo.contents[1].view, 61);
  assert.equal(raceInfo.contents[1].table.rows[0].name, 'KiềuPhong');

  sent.length = 0;
  const dtReq = Buffer.alloc(3);
  dtReq.writeUInt8(1, 0);
  dtReq.writeUInt16BE(1, 1);
  vng.handle(ws1, 2700, dtReq);
  const dtBuf = sent.find(p => p.id === 2705).b;
  const r = new Reader(dtBuf);
  assert.equal(r.u8(), 1); // board 1
  assert.equal(r.u8(), 1); // state
  assert.ok(r.u16() >= 1); // days
  r.u32(); r.u32();
  assert.equal(r.u16(), 1); // page 1
  assert.equal(r.u16(), 1); // pages 1
  assert.equal(r.u8(), 2);  // 2 characters
  assert.equal(r.u16(), 1);
  assert.equal(r.u32(), 1);
  assert.equal(r.str(), 'KiềuPhong');
  assert.equal(r.f64(), 92 * 1200);

  // 6. Quarter theme switching works dynamically
  assert.equal(vng.setSeasonMode('Q1'), true);
  assert.equal(vng.status().activeQuarter.festival, 'Tân Xuân Khai Hội');
});
