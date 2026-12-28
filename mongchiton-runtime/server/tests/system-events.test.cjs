const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Writer } = require('../src/network/codec.cjs');
const createSystemEvents = require('../src/gameplay/system-events.cjs');
const createActivity = require('../src/gameplay/activity.cjs');
const createWelfare = require('../src/gameplay/welfare.cjs');
const { itemDefinitions } = require('../src/gameplay/inventory.cjs');

// Exact client readers (chunk-R7R6YKHH, chunk-ZGNVUAGO, chunk-ZLY6HURM)
function reader(b) {
  let o = 0;
  const r = { bad: false, get left() { return b.length - o; } };
  const num = (m, n) => () => {
    if (o + n > b.length) { r.bad = true; return 0; }
    const v = b[m](o); o += n; return v;
  };
  Object.assign(r, {
    u8: num('readUInt8', 1),
    u16: num('readUInt16BE', 2),
    i16: num('readInt16BE', 2),
    i32: num('readInt32BE', 4),
    u32: num('readUInt32BE', 4),
    f64: num('readDoubleBE', 8),
    str() { const n = r.u16(); const s = b.toString('utf8', o, o + n); o += n; return s; },
  });
  return r;
}

function parseS971(b) {
  const h = reader(b);
  const out = { tab: h.u8(), page: h.u16(), pages: h.u16(), rows: [] };
  for (let k = h.u8(); k > 0 && !h.bad; k--) {
    const m = {
      id: h.i32(), activeId: h.u8(), name: h.str(), time: h.str(), type: h.str(), cond: h.str(), text: h.str(),
      counted: h.u8() !== 0, done: 0, max: 0, awards: [], btn: false, btnType: 0, target: 0, sceneId: 0, x: 0, y: 0,
      hot: false, open: false, isNew: false, countdown: 0,
    };
    if (m.counted) { m.done = h.i32(); m.max = h.i32(); }
    for (let q = h.u8(); q > 0 && !h.bad; q--) m.awards.push(h.u8());
    m.btn = h.u8() !== 0;
    if (m.btn) {
      m.btnType = h.u8();
      m.target = h.i32();
      m.sceneId = h.i32();
      m.x = h.i16();
      m.y = h.i16();
    }
    m.hot = h.u8() !== 0;
    m.open = h.u8() !== 0;
    m.isNew = h.u8() !== 0;
    m.countdown = h.i32();
    out.rows.push(m);
  }
  assert.equal(h.bad, false);
  assert.equal(h.left, 0);
  return out;
}

function parseS974(b) {
  const e = reader(b);
  const out = { state: e.u8(), secs: e.i32(), from: e.u8(), to: e.u8() };
  assert.equal(e.bad, false);
  assert.equal(e.left, 0);
  return out;
}

function parseS553(b) {
  const D = reader(b);
  const reward = () => ({ id: D.i32(), count: D.i32(), name: D.str(), icon: D.i32() });
  const out = {
    score: D.i32(), max: D.i32(), vip: D.u8() === 1, checked: D.u8() === 1, week: D.u8(), tasks: [], chests: [],
  };
  for (let n = D.u16(); n > 0 && !D.bad; n--)
    out.tasks.push({ name: D.str(), tip: D.str(), done: D.u16(), max: D.u16(), score: D.u16() });
  for (let n = D.u8(); n > 0 && !D.bad; n--)
    out.chests.push({ reward: reward(), need: D.i32(), state: D.u8() });
  assert.equal(D.bad, false);
  assert.equal(D.left, 0);
  return out;
}

test('X2 EXP schedule, pre-notice, admin overrides and S974 banner wire format', () => {
  const sent = [];
  let clock = new Date(2026, 5, 10, 11, 50, 0).getTime(); // 11:50 -> 10m before 12:00 X2
  const peer = { ready: true, readyState: 1, role: { id: 1, name: 'HiepKhach' } };
  const clients = new Set([peer]);
  const ev = createSystemEvents({
    send: (ws, id, fn) => { const w = new Writer(); fn(w); sent.push({ ws, id, b: w.bytes() }); },
    clients,
    now: () => clock,
  });

  // 11:50 is inside the 15-minute pre-notice window -> state = 2, mult = 1
  assert.equal(ev.expMultiplier(), 1);
  ev.login(peer);
  let x2 = parseS974(sent.filter(p => p.id === 974).at(-1).b);
  assert.equal(x2.state, 2);
  assert.equal(x2.from, 12);
  assert.equal(x2.secs, 600);

  // 12:05 -> active X2 window -> state = 1, mult = 2, broadcasts world notice (112 kind=4)
  ev.tick();
  clock = new Date(2026, 5, 10, 12, 5, 0).getTime();
  ev.tick();
  assert.equal(ev.expMultiplier(), 2);
  x2 = parseS974(sent.filter(p => p.id === 974).at(-1).b);
  assert.equal(x2.state, 1);
  assert.equal(x2.from, 12);
  assert.equal(x2.to, 13);
  const worldNotice = sent.filter(p => p.id === 112).at(-1);
  assert.ok(worldNotice, 'system broadcast sent on X2 start');
  assert.equal(worldNotice.b.readUInt8(0), 4, 'uses golden server-wide notice kind=4');

  // Admin force-close during scheduled window turns X2 off immediately
  ev.setOverride('x2Exp', 'closed');
  assert.equal(ev.expMultiplier(), 1);
  x2 = parseS974(sent.filter(p => p.id === 974).at(-1).b);
  assert.equal(x2.state, 0);

  // Outside scheduled hours (15:30), admin force-open for 60m turns X2 on immediately
  clock = new Date(2026, 5, 10, 15, 30, 0).getTime();
  ev.setOverride('x2Exp', 'open', 60);
  assert.equal(ev.expMultiplier(), 2);
  assert.ok(ev.cardCountdown('x2Exp') < 0, 'negative countdown marks card as Đang thực hiện');
});

test('Activity S971 populates all 3 tabs (daily, instance, pk) and every activeId SWF exists in mirror', () => {
  const sent = [];
  const clock = new Date(2026, 5, 10, 12, 15, 0).getTime();
  const peer = { ready: true, readyState: 1, role: { id: 1, name: 'DaiHiep', level: 80 } };
  const clients = new Set([peer]);
  const ev = createSystemEvents({
    send: (ws, id, fn) => { const w = new Writer(); fn(w); sent.push({ id, b: w.bytes() }); },
    clients,
    now: () => clock,
  });
  const act = createActivity({
    send: (ws, id, fn) => { const w = new Writer(); fn(w); sent.push({ id, b: w.bytes() }); },
    clients,
    events: ev,
    now: () => clock,
  });

  const huodongDir = path.resolve(__dirname, '../../client/cdn-mct.tepaylink.vn/h5/art/res/ui/huodong');
  for (const tab of [1, 2, 3]) {
    const req = Buffer.alloc(3);
    req.writeUInt8(tab, 0);
    req.writeUInt16BE(1, 1);
    assert.equal(act.handle(peer, 951, req), true);
    const parsed = parseS971(sent.filter(p => p.id === 971).at(-1).b);
    assert.equal(parsed.tab, tab);
    assert.ok(parsed.rows.length > 0, `tab ${tab} returns non-empty cards`);
    for (const row of parsed.rows) {
      const artFolder = path.join(huodongDir, `${row.activeId === 27 ? 6 : row.activeId}.swf`);
      assert.ok(fs.existsSync(artFolder), `card art huodong/${row.activeId}.swf exists in mirror`);
      for (const aw of row.awards) {
        assert.ok(fs.existsSync(path.join(huodongDir, 'jiangli', `${aw}.swf`)), `award badge ${aw}.swf exists`);
      }
    }
  }
});

test('BOSS wave respawns slain bosses and BOSS kill broadcasts world notice', () => {
  const sent = [], worldOps = [];
  const clock = new Date(2026, 5, 10, 12, 30, 2).getTime(); // 12:30 scheduled boss wave
  const peer = { ready: true, readyState: 1, role: { id: 7, name: 'KiemThanh' } };
  const clients = new Set([peer]);
  let act;
  const ev = createSystemEvents({
    send: (ws, id, fn) => { const w = new Writer(); fn(w); sent.push({ id, b: w.bytes() }); },
    clients,
    now: () => clock,
    onBossWave: () => act.respawnBosses(),
  });
  const sampleBoss = createActivity({ send: () => {}, clients }).rows[0];
  assert.ok(sampleBoss, 'verified world boss catalog non-empty');

  const bossActor = {
    id: 100001, cfgId: sampleBoss.id, hp: 0, maxHp: 50000, respawning: true,
    x: 1, y: 1, spawnX: sampleBoss.x, spawnY: sampleBoss.y,
    entity: { id: 100001, scene: sampleBoss.sceneId, x: 1, y: 1 },
  };
  const sceneMap = new Map([[bossActor.id, bossActor]]);
  act = createActivity({
    send: (ws, id, fn) => { const w = new Writer(); fn(w); sent.push({ id, b: w.bytes() }); },
    clients,
    world: { remove: e => worldOps.push(['rm', e.id]), add: e => worldOps.push(['add', e.id]) },
    actors: sceneId => (sceneId === sampleBoss.sceneId ? sceneMap : null),
    events: ev,
    onBossKilled: (ws, row) => ev.broadcast(`【Hệ Thống】Đại hiệp [${ws.role.name}] tại [${row.map}] đã tiêu diệt BOSS Thế Giới [${row.name}], uy chấn giang hồ!`),
    now: () => clock,
  });

  // Triggering the 12:30 tick respawns the dead boss and sends S972 Open banner (kind=6)
  ev.tick();
  assert.equal(bossActor.hp, 50000);
  assert.equal(bossActor.respawning, false);
  assert.deepEqual(worldOps, [['rm', 100001], ['add', 100001]]);
  assert.ok(sent.some(p => p.id === 972), 'S972 Hoạt động đã mở banner sent');

  // Killing the boss broadcasts player & boss name to the whole server
  sent.length = 0;
  act.killed(bossActor, peer.role.id);
  const announce = sent.find(p => p.id === 112);
  assert.ok(announce, 'boss kill world notice sent');
  const r = reader(announce.b);
  assert.equal(r.u8(), 4);
  assert.ok(r.str().includes('KiemThanh'));
});

test('Daily Activity (S553 Active), 4 chests, Online Box (S552), Benefit (S554) and Affiche (S559)', () => {
  const catalog = new Set(itemDefinitions.map(d => d.id));
  const sent = [], granted = [];
  let clock = new Date(2026, 5, 15, 10, 0, 0).getTime(); // Monday
  const role = { id: 1, account: 'acc', copper: 0, wallet: { gold: 0, locked: 0 }, inventory: { pages: 5, slots: [] } };
  const ws = { ready: true, role };
  const w = createWelfare({
    send: (_ws, id, fn) => { const wr = new Writer(); fn(wr); sent.push({ id, b: wr.bytes() }); },
    save: () => {},
    grant: (r, id, n) => {
      assert.ok(catalog.has(id), `real catalog item ${id}`);
      r.inventory.slots.push({ id, slot: 100 + r.inventory.slots.length, count: n });
      granted.push({ id, n });
      return true;
    },
    affiche: () => [{ at: clock, text: 'Thông báo sự kiện thử nghiệm' }],
    now: () => clock,
  });

  const welfareCfg = require('../data/welfare.json');
  w.login(ws);
  // Daily Active check-in grants TPoint khóa and marks Monday bit (bit 0)
  w.handle(ws, w.C.ActiveCheck, Buffer.alloc(0));
  assert.equal(role.wallet.locked, welfareCfg.active.checkLockedGold);
  let active = parseS553(sent.filter(p => p.id === w.S.Active).at(-1).b);
  assert.equal(active.checked, true);
  assert.equal(active.week & 1, 1);
  const loginTaskScore = welfareCfg.active.tasks.find(t => t.key === 'login').score;
  assert.equal(active.score, loginTaskScore, 'login task grants initial score');

  // Gameplay milestones raise score and unlock all 4 chests
  w.record(ws, { monsters: 50, tasks: 3, instances: 1, boss: 1, pvp: 1, exp: 50000 });
  w.handle(ws, w.C.ActiveInfo, Buffer.alloc(0));
  active = parseS553(sent.filter(p => p.id === w.S.Active).at(-1).b);
  assert.ok(active.score >= 100);
  assert.equal(active.chests.length, 4);
  for (let i = 1; i <= 4; i++) {
    assert.equal(active.chests[i - 1].state, 1, `chest ${i} is claimable`);
    w.handle(ws, w.C.ChestClaim, Buffer.from([i]));
  }
  active = parseS553(sent.filter(p => p.id === w.S.Active).at(-1).b);
  for (let i = 0; i < 4; i++) assert.equal(active.chests[i].state, 2, `chest ${i + 1} marked claimed`);
  assert.equal(granted.length, 4);

  // Online Box (S552) grants copper + item and enters cooldown
  w.handle(ws, w.C.BoxClaim, Buffer.alloc(0));
  assert.equal(role.copper, welfareCfg.box.copper);
  assert.equal(granted.length, 5);
  const box = reader(sent.filter(p => p.id === w.S.Box).at(-1).b);
  assert.equal(box.u8(), 1);
  assert.ok(box.i32() > 0, 'cooldown active after claim');

  // Benefit (S554) and Affiche (S559) parse cleanly
  w.handle(ws, w.C.BenefitInfo, Buffer.alloc(0));
  const ben = reader(sent.filter(p => p.id === w.S.Benefit).at(-1).b);
  assert.equal(ben.f64(), 50000);
  assert.equal(ben.i32(), 50); // monsters
  assert.equal(ben.i32(), 1);  // instances
  ben.i32();                   // chanKhi
  assert.equal(ben.i32(), 1);  // boss
  assert.equal(ben.i32(), 3);  // tasks
  ben.u8();                    // advice
  assert.equal(ben.left, 0);

  w.handle(ws, w.C.Affiche, Buffer.alloc(0));
  const aff = reader(sent.filter(p => p.id === w.S.Affiche).at(-1).b);
  assert.equal(aff.u8(), 1);
  assert.equal(aff.f64(), clock);
  assert.equal(aff.str(), 'Thông báo sự kiện thử nghiệm');
  assert.equal(aff.left, 0);
});

test('gameplay doubles monster kill EXP during Giờ Nhân Đôi EXP when enableSystemEvents is on', () => {
  const { World } = require('../src/world/world.cjs');
  const world = new World({ enter: () => {}, leave: () => {} });
  const clock = new Date(2026, 5, 10, 19, 30, 0).getTime(); // 19:30 -> inside 19:00-20:00 X2 EXP
  const ws = { ready: true, readyState: 1, role: { id: 100001, level: 10, exp: 0, party: 1, head: 10, scene: 20001, x: 90, y: 94 } };
  const game = require('../src/gameplay/gameplay.cjs')({
    send: () => {}, clients: new Set([ws]), world, save: () => {}, enableSystemEvents: true, now: () => clock,
  });
  try {
    game.init(ws.role);
    ws.entity = { id: ws.role.id, scene: 20001, x: 90, y: 94, peer: ws };
    world.add(ws.entity);
    game.dummy(ws);
    const monster = world.instance(20001).entities.get(500001), d = monster.actor;
    d.maxHp = d.hp = 1; d.exp = 50; d.copper = 10;
    const atk = Buffer.alloc(4); atk.writeUInt32BE(d.id);
    game.handle(ws, 6, atk);
    assert.equal(ws.role.exp, 100, 'EXP doubled during 19:00-20:00 X2 window');
  } finally {
    game.effects.close();
    game.jump.close();
  }
});

