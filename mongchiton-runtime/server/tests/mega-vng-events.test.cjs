const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Writer, validate } = require('../src/network/codec.cjs');
const Inventory = require('../src/gameplay/inventory.cjs');
const createTenMau = require('../src/gameplay/tenmau.cjs');
const createWorldEvents = require('../src/gameplay/world-events.cjs');
const createVngEvents = require('../src/gameplay/vng-events.cjs');
const createFlashShop = require('../src/gameplay/flashshop.cjs');
const { createPatcher } = require('../src/client-patches.cjs');

const vipMallCfg = require('../data/vip-mall.json');
const payCfg = require('../data/pay-packages.json');
const worldEventsCfg = require('../data/world-events.json');
const flashCfg = require('../data/flashshop.json');

class Reader {
  constructor(buf) { this.buf = buf; this.off = 0; this.bad = false; }
  get left() { return this.buf.length - this.off; }
  take(n) { if (this.off + n > this.buf.length) { this.bad = true; return false; } return true; }
  u8() { if (!this.take(1)) return 0; const v = this.buf.readUInt8(this.off); this.off += 1; return v; }
  u16() { if (!this.take(2)) return 0; const v = this.buf.readUInt16BE(this.off); this.off += 2; return v; }
  u32() { if (!this.take(4)) return 0; const v = this.buf.readUInt32BE(this.off); this.off += 4; return v; }
  i32() { if (!this.take(4)) return 0; const v = this.buf.readInt32BE(this.off); this.off += 4; return v; }
  str() {
    const len = this.u16();
    if (!this.take(len)) return '';
    const s = this.buf.toString('utf8', this.off, this.off + len);
    this.off += len;
    return s;
  }
}

test('all items in vip-mall.json, pay-packages.json, world-events.json & flashshop.json exist in catalog', () => {
  const catalog = new Set(Inventory.itemDefinitions.map(d => d.id));
  for (const row of vipMallCfg.items) {
    assert.equal(catalog.has(row.itemId), true, `vip-mall missing item ${row.itemId}`);
  }
  for (const pkg of payCfg.packages) {
    for (const it of pkg.items || []) {
      assert.equal(catalog.has(it.id), true, `pay-package ${pkg.id} missing item ${it.id}`);
    }
  }
  for (const ev of worldEventsCfg.events) {
    for (const sp of ev.spawns || []) {
      for (const it of sp.items || []) {
        assert.equal(catalog.has(it.id), true, `world-event ${ev.key} missing item ${it.id}`);
      }
    }
  }
  for (const boss of worldEventsCfg.continuousBossPool) {
    for (const it of boss.items || []) {
      assert.equal(catalog.has(it.id), true, `continuousBoss ${boss.name} missing item ${it.id}`);
    }
  }
  assert.equal(flashCfg.rows.length, 24);
  for (const row of flashCfg.rows) {
    assert.equal(catalog.has(row.item), true, `flashshop missing item ${row.item}`);
  }
});

test('Thẻ Sắc Danh VIP (tenmau.cjs): C2771 codec validation, bag card activation, color switching & grantDays', () => {
  validate(2771, Buffer.alloc(2));
  assert.throws(() => validate(2771, Buffer.alloc(1)), /length/);

  let clock = 1_700_000_000_000;
  const sent = [];
  const send = (_ws, id, fn) => { const w = new Writer(); fn(w); sent.push({ id, b: w.bytes() }); };
  const inv = Inventory({ send() {}, save() {}, self() {}, sheet() {} });
  const role = { id: 1, name: 'ChíTônVNG' };
  inv.init(role);
  const ws = { ready: true, role };

  const tenmau = createTenMau({ send, save() {}, inventory: inv, now: () => clock });
  inv.grant(role, 991402, 2);

  // Double-clicking Thẻ Sắc Danh (991402) opens S2770 with open=1 and cards=2
  const slotItem = role.inventory.slots.find(it => it.id === 991402);
  assert.equal(tenmau.use(ws, slotItem), true);
  let pkt = new Reader(sent.filter(p => p.id === 2770).at(-1).b);
  assert.equal(pkt.u8(), 1);       // open = 1
  assert.equal(pkt.u8(), 1);       // default color 1
  assert.equal(pkt.u32(), 0);      // 0 secs left before activation
  assert.equal(pkt.i32(), 5591);   // icon
  assert.equal(pkt.u32(), 2);      // 2 cards in bag

  // C2771(color=8 Cầu Vồng, useCard=1) consumes 1 card and adds 7 days
  sent.length = 0;
  tenmau.handle(ws, 2771, Buffer.from([8, 1]));
  pkt = new Reader(sent.filter(p => p.id === 2770).at(-1).b);
  assert.equal(pkt.u8(), 0);
  assert.equal(pkt.u8(), 8);
  assert.equal(pkt.u32(), 7 * 86400);
  assert.equal(pkt.i32(), 5591);
  assert.equal(pkt.u32(), 1);

  // Switching color without using another card (useCard=0) while active succeeds
  sent.length = 0;
  tenmau.handle(ws, 2771, Buffer.from([5, 0]));
  pkt = new Reader(sent.filter(p => p.id === 2770).at(-1).b);
  assert.equal(pkt.u8(), 0);
  assert.equal(pkt.u8(), 5);

  // grantDays adds extra VIP days directly
  tenmau.grantDays(ws, 30, 8);
  pkt = new Reader(sent.filter(p => p.id === 2770).at(-1).b);
  assert.equal(pkt.u8(), 0);
  assert.equal(pkt.u8(), 8);
  assert.equal(pkt.u32(), 37 * 86400);
});

test('Kỳ Trân Các VIP (vip-mall.json in inventory.cjs) & Flash Shop runtime GM add/remove APIs', () => {
  const sent = [];
  let spentGold = 0;
  const send = (_ws, id, fn) => { const w = new Writer(); fn(w); sent.push({ id, b: w.bytes() }); };
  const inv = Inventory({
    send,
    save() {},
    self() {},
    sheet() {},
    vipMall: vipMallCfg,
    onSpend: (_ws, amt) => { spentGold += amt; },
  });
  const role = { id: 1, name: 'ĐạiGiaVNG', level: 150 };
  inv.init(role);
  role.inventory.pages = 6;
  role.wallet = { gold: 20000, locked: 5000 };
  const ws = { ready: true, role };

  // Query Tab 1 & Tab 5 via C840 -> VIP rows appear at top
  inv.handle(ws, 840, new Writer().u8(1).u32(0).bytes());
  const s851Tab1 = new Reader(sent.filter(p => p.id === 851).at(-1).b);
  assert.equal(s851Tab1.u8(), 1);
  const hashBefore = s851Tab1.u32();
  assert.equal(s851Tab1.u8(), 1);
  const countTab1 = s851Tab1.u16();
  assert.ok(countTab1 > 30, 'VIP items merged into Tab 1');

  // Buy a Tab 5 VIP item with TPoint Khóa (880513: Túi Như Ý Lớn 7012, price 160 locked)
  inv.handle(ws, 841, new Writer().i32(880513).i32(3).bytes());
  assert.equal(role.wallet.locked, 5000 - 480);
  assert.equal(spentGold, 0, 'Tab 5 uses locked TPoint');
  assert.ok(role.inventory.slots.some(it => it.id === 7012 && it.count === 3));

  // Buy a Tab 1 VIP item with TPoint (880105: Hậu Nghệ Thần Cung 114801, price 3800 gold)
  inv.handle(ws, 841, new Writer().i32(880105).i32(1).bytes());
  assert.equal(role.wallet.gold, 20000 - 3800);
  assert.equal(spentGold, 3800, 'Tab 1 purchase feeds Tích Tiêu');
  assert.ok(role.inventory.slots.some(it => it.id === 114801));

  // Runtime GM add & remove on Kỳ Trân Các VIP
  const added = inv.vipMall.add({ itemId: 1213, tab: 1, price: 25, origin: 80, effect: 'VIP GM Test' });
  assert.ok(added && added.id >= 890001);
  sent.length = 0;
  inv.handle(ws, 840, new Writer().u8(1).u32(0).bytes());
  const s851After = new Reader(sent.filter(p => p.id === 851).at(-1).b);
  s851After.u8();
  assert.notEqual(s851After.u32(), hashBefore, 'tab hash bumped so client refreshes cache');
  assert.equal(inv.vipMall.remove(added.id), true);

  // Runtime GM add & remove on Flash Shop
  const fsShop = createFlashShop({ send() {}, grant: () => true });
  const beforeLen = fsShop.status().items.length;
  const fsRow = fsShop.addItem({ itemId: 3015, money: 1, price: 99, origin: 500, total: 10, perRole: 2 });
  assert.equal(fsShop.status().items.length, beforeLen + 1);
  assert.equal(fsShop.removeItem(fsRow.id), true);
  assert.equal(fsShop.status().items.length, beforeLen);
});

test('VNG Gift Hub Events 22..26: VIP 1-12 Peak Mount unlock, Daily Rebate, Cây Rung Tiền, Server Lộc & Tiệm Đồ Chí Tôn', () => {
  const clock = new Date(2026, 11, 20, 15, 0, 0).getTime();
  const sent = [];
  const send = (_ws, id, fn) => { const w = new Writer(); fn(w); sent.push({ id, b: w.bytes() }); };
  const inv = Inventory({ send() {}, save() {}, self() {}, sheet() {} });

  const role1 = {
    id: 1, name: 'ĐộcCôCầuBại', level: 180, copper: 1000000,
    wallet: { gold: 20000, locked: 5000 },
    mounts: { maxSlot: 4, rideId: 0, fightId: 0, nextId: 1, list: [] },
  };
  const role2 = {
    id: 2, name: 'QuáchTương', level: 100, copper: 100000,
    wallet: { gold: 500, locked: 500 },
    mounts: { maxSlot: 2, rideId: 0, fightId: 0, nextId: 1, list: [] },
  };
  inv.init(role1); role1.inventory.pages = 8;
  inv.init(role2); role2.inventory.pages = 5;
  const ws1 = { ready: true, role: role1 };
  const ws2 = { ready: true, role: role2 };

  const vng = createVngEvents({
    send,
    save() {},
    clients: new Set([ws1, ws2]),
    roles: () => [role1, role2],
    grant: (r, id, n) => inv.grant(r, id, n),
    now: () => clock,
  });

  // Recharge 6000 TPoint on role1 -> unlocks VIP 1..6 (including VIP 2 mount 20102 & VIP 4 mount 20107 & VIP 6 mount 20110),
  // Daily Rebate (Event 23), and Server-Wide Prosperity (Event 25) for role2 as well!
  vng.recordTopup(ws1, 6000, { creditWallet: true, source: 'VNG Pay Test' });

  // Event 22: Claim VIP 3 (order 3) -> unlocks Legendary Mount (horseId 12662) directly into role1.mounts.list!
  vng.handle(ws1, 1242, new Writer().i32(22).i32(0).i32(3).bytes());
  assert.equal(role1.mounts.list.length, 1, 'VIP 3 Legendary Mount unlocked directly into role.mounts');
  assert.equal(role1.mounts.list[0].horseId, 12662);

  // Event 23: Claim Daily Rebate tier 1 (order 1, need 300 TP) -> adds bonus locked TPoint + items
  const lockedBefore23 = role1.wallet.locked;
  vng.handle(ws1, 1242, new Writer().i32(23).i32(0).i32(1).bytes());
  assert.ok(role1.wallet.locked > lockedBefore23, 'Daily Rebate credited bonus locked TPoint');

  // Event 24: Cây Rung Tiền & Tụ Bảo Bồn — shake tier 1 (free daily login fortune)
  const copperBefore24 = role1.copper;
  vng.handle(ws1, 1242, new Writer().i32(24).i32(0).i32(1).bytes());
  assert.ok(role1.copper > copperBefore24, 'Cây Rung Tiền granted fortune copper & locked TPoint');

  // Event 25: Server-Wide Prosperity — role2 (who recharged 0!) can claim tier 1 (server total >= 5000 TP)!
  const role2LockedBefore = role2.wallet.locked;
  vng.handle(ws2, 1242, new Writer().i32(25).i32(0).i32(1).bytes());
  assert.ok(role2.wallet.locked > role2LockedBefore, 'role2 claimed server-wide prosperity chest');

  // Event 26: Tiệm Đồ Chí Tôn — buy Chí Tôn Thần Kiếm (101999, TPoint) & Túi Như Ý Lớn (7012, TPoint Khóa)
  sent.length = 0;
  vng.handle(ws1, 1243, new Writer().i32(26).i32(101999).bytes());
  assert.ok(sent.some(p => p.id === 1262), 'Event 26 S1262 quote');

  const goldBefore26 = role1.wallet.gold;
  vng.handle(ws1, 1244, new Writer().i32(26).i32(101999).i32(1).bytes());
  assert.ok(role1.wallet.gold < goldBefore26, 'bought 101999 with TPoint');
  assert.ok(role1.inventory.slots.some(it => it.id === 101999));

  const lockedBeforeBuy = role1.wallet.locked;
  vng.handle(ws1, 1244, new Writer().i32(26).i32(7012).i32(2).bytes());
  assert.ok(role1.wallet.locked < lockedBeforeBuy, 'bought 7012 with TPoint Khóa in Event 26');
  assert.ok(role1.inventory.slots.some(it => it.id === 7012 && it.count >= 2));
});

test('Map-Transforming World Events, Guard Kneel (S2680), Bonfire Feast, Continuous Golden Bosses & Mail Overflow', () => {
  let clock = 1_700_000_000_000;
  const sent = [];
  const mails = [];
  let topupBonus = 0;
  let bossKills = 0;

  const send = (ws, id, fn) => { const w = new Writer(); fn(w); sent.push({ ws, id, b: w.bytes() }); };
  const scenes = new Map([
    [20002, { id: 20002, name: 'Tương Dương', w: 160, h: 160 }],
    [20015, { id: 20015, name: 'Hoa Sơn', w: 160, h: 160 }],
    [20012, { id: 20012, name: 'Chung Nam', w: 160, h: 160 }],
  ]);
  const dummyMaps = new Map([
    [20002, new Map([[501, { id: 501, cfgId: 2456, name: 'Cấm Vệ Quân', direction: 3, respawning: false }]])],
    [20015, new Map()],
    [20012, new Map()],
  ]);
  const worldAdded = [];
  const world = {
    add: e => worldAdded.push(e),
    remove: e => { const i = worldAdded.indexOf(e); if (i >= 0) worldAdded.splice(i, 1); },
    observers: () => [ws],
  };

  const role = {
    id: 101, name: 'ươngQuá', level: 120, scene: 20002, x: 70, y: 73,
    copper: 0, wallet: { gold: 0, locked: 0 }, zhenqi: { now: 0, max: 50000 },
  };
  const ws = { ready: true, role };
  const clients = new Set([ws]);

  let bagFull = false;
  const granted = [];
  const we = createWorldEvents({
    enabled: true,
    send,
    clients,
    world,
    collision: null,
    scenes,
    actorsOf: sc => dummyMaps.get(sc),
    rewardExp: (r, exp, cop) => { r.exp = (r.exp || 0) + exp; r.copper += cop; return 0; },
    grant: (_r, id, count) => {
      if (bagFull) return false;
      granted.push({ id, count });
      return true;
    },
    deliverMail: (r, mail) => mails.push({ to: r.id, ...mail }),
    onTopupBonus: (_ws, pts) => { topupBonus += pts; },
    onBossRecord: () => { bossKills += 1; },
    now: () => clock,
  });

  // 1. Start Mongol Siege -> spawns 4 war banners + Mongol bosses/troops + S2680 Guard Kneel + 1.5x EXP in Tương Dương
  const st1 = we.startMapEvent('mongol_siege', 15);
  assert.equal(st1.activeEvent.key, 'mongol_siege');
  assert.ok(st1.activeEvent.aliveCount >= 15);
  assert.equal(we.expMultiplierForScene(20002), 1.5);
  assert.ok(sent.some(p => p.id === 2680), 'S2680 TdGuardKneel sent to Tương Dương player');

  // 2. Spawn custom Golden Boss with full bag -> killing it credits locked TPoint, VNG topup & sends items via Phi Cáp Truyền Thư!
  bagFull = true;
  const boss = we.spawnGoldenBoss({
    scene: 20002, x: 71, y: 74, name: '【BOSS Hoàng Kim】Hoàng Kim Long Vương',
    level: 180, hp: 5000000, topup: 200, locked: 888, copper: 9000000,
    items: [{ id: 114801, count: 1 }, { id: 9222, count: 3 }],
  });
  assert.ok(boss && we.status().goldenBosses.length === 1);
  assert.equal(we.killed(boss, role.id), true);
  assert.equal(role.wallet.locked, 888);
  assert.equal(role.copper, 9000000);
  assert.equal(topupBonus, 200);
  assert.equal(bossKills, 1);
  assert.equal(mails.length, 1, 'overflow boss loot delivered to Phi Cáp Truyền Thư');
  assert.equal(mails[0].items.length, 2);

  // 3. Bonfire Feast -> tick grants EXP, copper, locked TPoint & Chân Khí to players standing in Tương Dương square
  we.startMapEvent('bonfire_feast', 10);
  clock += 7000;
  const lockedBeforeFeast = role.wallet.locked;
  we.tick();
  assert.ok(role.wallet.locked > lockedBeforeFeast, 'bonfire feast granted locked TPoint');
  assert.ok((role.exp || 0) > 0, 'bonfire feast granted EXP');
  assert.ok(role.zhenqi.now > 0, 'bonfire feast granted Chân Khí');

  we.stopMapEvent(true);
  assert.equal(we.status().activeEvent, null);
});

test('client-patches topup-portal rewrites chunk-PDHAXXNK.js to local /nap-tien/ and /admin/', () => {
  const chunkFile = path.resolve(__dirname, '../../client-readable/v/7c1bebf98598/src/chunk-PDHAXXNK.js');
  if (!fs.existsSync(chunkFile)) return;
  const raw = fs.readFileSync(chunkFile, 'utf8');
  const patcher = createPatcher({ enabled: true });
  const res = patcher.apply('v/7c1bebf98598/src/chunk-PDHAXXNK.js', raw, 'readable');
  assert.deepEqual(res.applied, ['topup-portal']);
  assert.ok(res.text.includes('url: "/nap-tien/"'));
  assert.ok(res.text.includes('url: "/admin/"'));
  assert.ok(!res.text.includes('https://pay.tpl.vn/'));
});

test('HTTP E2E: VNG Pay (/nap-tien/, /api/pay/*) & GM Studio (/admin-api/world-events, shops, server-mail, role-create autoRegister)', async () => {
  const { spawn } = require('node:child_process');
  const { once } = require('node:events');
  const os = require('node:os');

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mct-mega-'));
  const port = 32388;
  const adminToken = 'mega-admin-token-0123456789';
  const child = spawn(process.execPath, ['server/index.cjs'], {
    env: {
      ...process.env,
      PORT: String(port),
      ADMIN_TOKEN: adminToken,
      ADMIN_LOCAL: '0',
      MYSQL_URL: '',
      REDIS_URL: '',
      SAVE_INTERVAL_MS: '50',
      STATE_FILE: path.join(dir, 'state.json'),
      ACCOUNTS_FILE: path.join(dir, 'accounts.json'),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    await once(child.stdout, 'data');
    const base = `http://127.0.0.1:${port}`;
    const adminHeaders = {
      'content-type': 'application/json',
      authorization: `Bearer ${adminToken}`,
      'x-vlcm-admin': '1',
    };

    // 1. /nap-tien/ & /admin/ HTML pages serve 200
    const payHtml = await fetch(`${base}/nap-tien/`);
    assert.equal(payHtml.status, 200);
    const adminHtml = await fetch(`${base}/admin/`);
    assert.equal(adminHtml.status, 200);

    // 2. 1-Click Account + Character creation via GM Studio (autoRegister + preset)
    const createRes = await (await fetch(`${base}/admin-api/role-create`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        account: 'vnghero',
        password: 'password123',
        autoRegister: true,
        name: 'ChíTônKiềuPhong',
        party: 4,
        preset: 'vip',
      }),
    })).json();
    assert.ok(createRes.role && createRes.role.level === 200, 'vip preset created level 200 role');
    const roleId = createRes.role.id;

    // Verify the autoRegister account can immediately log in via /lapi/login -> /lapi/ticket!
    const portalLogin = await (await fetch(`${base}/lapi/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ account: 'vnghero', password: 'password123' }),
    })).json();
    assert.equal(portalLogin.ok, true, 'autoRegister account logs into portal cleanly');
    const portalTicket = await (await fetch(`${base}/lapi/ticket`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${portalLogin.session}` },
      body: JSON.stringify({ server: 1000 }),
    })).json();
    assert.equal(portalTicket.ok, true, 'portal issues game login ticket cleanly');

    // 3. VNG Pay packages & checkout -> X3 first-time bonus, Legendary Mount, VIP colored name & System Mail!
    const pkgRes = await (await fetch(`${base}/api/pay/packages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    })).json();
    assert.ok(pkgRes.packages.length >= 10);
    assert.ok(pkgRes.roles.some(r => r.id === roleId));

    const firstPkgId = pkgRes.packages[0].id;
    const checkout = await (await fetch(`${base}/api/pay/checkout`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ roleId, packageId: firstPkgId }),
    })).json();
    assert.equal(checkout.ok, true);
    assert.equal(checkout.creditedGold, 600, 'X3 first-time topup bonus applied');

    // 4. GM Studio World Events & Boss Summoning
    const weRes = await (await fetch(`${base}/admin-api/world-events`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ action: 'start-event', key: 'bonfire_feast', minutes: 10 }),
    })).json();
    assert.equal(weRes.worldEvents.activeEvent.key, 'bonfire_feast');

    const waveRes = await (await fetch(`${base}/admin-api/world-events`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ action: 'boss-wave', count: 3 }),
    })).json();
    assert.ok(waveRes.worldEvents.goldenBosses.length >= 3);

    // 5. GM Studio Live Shop Item Publisher & Server-Wide Mail Broadcaster
    const shopAdd = await (await fetch(`${base}/admin-api/shops`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ action: 'mall-add', itemId: 114801, tab: 1, price: 2999, origin: 6800, effect: 'GM Sale' }),
    })).json();
    assert.equal(shopAdd.ok, true);

    const mailRes = await (await fetch(`${base}/admin-api/server-mail`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        title: 'Quà Tri Ân Máy Chủ VNG',
        body: 'Chúc chư vị đại hiệp hành tẩu vui vẻ!',
        copper: 1000000,
        items: [{ id: 9222, count: 2 }],
      }),
    })).json();
    assert.equal(mailRes.ok, true);
    assert.equal(mailRes.sent, 1);
  } finally {
    child.kill();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
