const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { Writer } = require('../src/network/codec.cjs');
const { World } = require('../src/world/world.cjs');
const { loadScenes } = require('../src/world/scene-layers.cjs');
const { CollisionMaps } = require('../src/map/collision.cjs');
const appearance = require('../src/gameplay/appearance.cjs');
const createGameplay = require('../src/gameplay/gameplay.cjs');
const createTitles = require('../src/gameplay/titles.cjs');
const createCloneBots = require('../src/gameplay/clone-bots.cjs');
const createChatCommands = require('../src/gameplay/chat-commands.cjs');

const ROOT = path.resolve(__dirname, '../..');
const { scenes } = loadScenes(path.join(ROOT, 'resolved-data/scene'), []);
const collision = new CollisionMaps(scenes, path.join(ROOT, 'resolved-data/map'), []);

function createWorldHarness() {
  let clock = new Date(2026, 5, 10, 14, 0, 0).getTime();
  const db = { roles: [], next: 100001 };
  const clients = new Set();
  const owners = new Map();
  const sent = [];

  function send(ws, id, fn = () => {}) {
    if (ws.readyState !== 1) return;
    const w = new Writer();
    w.u16(0).i32(id);
    fn(w);
    const b = w.bytes();
    b.writeUInt16BE(b.length);
    if (ws.isBot) ws.send(b);
    else sent.push({ ws, id, body: b.subarray(6) });
  }

  let gameplay;
  const world = new World({
    enter: (peer, entity) => { if (!peer.isBot) send(peer, 103, w => { w.u16(1); entity.write(w); }); },
    leave: (peer, entity) => { if (!peer.isBot) send(peer, 104, w => w.u16(1).u32(entity.id)); },
  });

  function createRole({ account, name, party, head, sex }) {
    const role = {
      id: db.next++,
      name: String(name || 'ThiếuHiệp').slice(0, 24),
      party: party || 1,
      head: head || 10,
      sex: sex || 0,
      body: 158,
      level: 80,
      scene: 20002,
      x: 70,
      y: 72,
      account: account || 'hero',
    };
    db.roles.push(role);
    return role;
  }
  function removeRole(role) {
    db.roles = db.roles.filter(r => r !== role);
  }
  function transferScene(ws, sceneId) {
    const dest = scenes.get(sceneId);
    if (!dest) return false;
    if (ws.entity) world.remove(ws.entity);
    ws.role.scene = sceneId;
    ws.role.x = 70;
    ws.role.y = 72;
    ws.entity = { id: ws.role.id, scene: sceneId, x: 70, y: 72, peer: ws, write: w => writeEntity(w, ws.role) };
    world.add(ws.entity);
    return true;
  }
  function writeEntity(w, r) {
    const [hp, maxHp] = gameplay.pvp.vitals(r);
    w.u32(r.id).u8(1).str(r.name).i32(0).i32(r.body).u8(r.sex).u16(r.level)
      .i16(r.x).i16(r.y).u8(0).i32(hp).i32(maxHp).u8(hp <= 0 ? 1 : 0);
    appearance.write(w, r).u16(0);
  }

  gameplay = createGameplay({
    send,
    clients,
    save() {},
    world,
    collision,
    scenes,
    roles: () => db.roles,
    transfer: transferScene,
    createRole,
    enableSystemEvents: true,
    now: () => clock,
  });
  const titles = createTitles({ send, roles: () => db.roles, clients, save() {} });
  const cloneBots = createCloneBots({
    db: () => db,
    send,
    clients,
    owners,
    world,
    collision,
    scenes,
    gameplay,
    titles,
    appearance,
    writeEntity,
    createRole,
    removeRole,
    save() {},
    now: () => clock,
  });
  const chatCommands = createChatCommands({
    send,
    clients,
    scenes,
    collision,
    gameplay,
    cloneBots,
    titles,
    transfer: transferScene,
    save() {},
    now: () => clock,
  });

  function spawnHuman(name, account = 'hero') {
    const r = createRole({ account, name, party: 1, head: 10, sex: 0 });
    gameplay.init(r);
    const st = gameplay.stats(r);
    r.combat.hp = st.hp;
    r.combat.mp = st.mp;
    const ws = { isBot: false, readyState: 1, ready: true, role: r, entity: null };
    ws.entity = { id: r.id, scene: r.scene, x: r.x, y: r.y, peer: ws, write: w => writeEntity(w, r) };
    owners.set(r.id, ws);
    clients.add(ws);
    world.add(ws.entity);
    return ws;
  }

  return { db, clients, owners, gameplay, cloneBots, chatCommands, sent, spawnHuman, advance: ms => { clock += ms; } };
}

test('Chat commands: /help, /boss, /vip, /code, /donetui, /unstuck and GM commands (/nap, /item, /level, /tp, /x2, /summonboss)', () => {
  const h = createWorldHarness();
  const ws = h.spawnHuman('LệnhHồXung');

  // Non-slash message is NOT intercepted
  assert.equal(h.chatCommands.handle(ws, 'Xin chào giang hồ', { isGm: true }), false);

  // /help
  assert.equal(h.chatCommands.handle(ws, '/help', { isGm: true }), true);
  assert.ok(h.sent.some(p => p.id === 108), 'S108 private command reply emitted');

  // Non-GM cannot execute /nap
  const goldBefore = ws.role.wallet.gold;
  h.chatCommands.handle(ws, '/nap 5000', { isGm: false });
  assert.equal(ws.role.wallet.gold, goldBefore, 'GM command blocked when isGm is false');

  // GM /nap, /level, /item by Vietnamese name, /summonboss, /boss, /vip
  h.chatCommands.handle(ws, '/nap 5000', { isGm: true });
  assert.equal(ws.role.wallet.gold, goldBefore + 5000);
  assert.equal(ws.role.vngEvents.totalPaid, 5000);

  h.chatCommands.handle(ws, '/level 135', { isGm: true });
  assert.equal(ws.role.level, 135);

  h.chatCommands.handle(ws, '/item Long Châu 12', { isGm: true });
  assert.ok(ws.role.inventory.slots.some(it => it.id === 1213 && it.count >= 12), 'granted Long Châu by Vietnamese name');

  h.chatCommands.handle(ws, '/summonboss 2', { isGm: true });
  assert.equal(h.gameplay.worldEvents.status().goldenBosses.length, 2);
  h.chatCommands.handle(ws, '/boss', { isGm: false });
  h.chatCommands.handle(ws, '/vip', { isGm: false });

  // /donetui cleans white unupgraded gear while keeping forged/rare items untouched
  const junkDef = require('../src/gameplay/inventory.cjs').itemDefinitions.find(
    d => d.kind === 2 && d.position >= 1 && d.position <= 6 && (d.quality || 0) <= 1,
  );
  assert.ok(junkDef, 'found white gear in catalog');
  ws.role.inventory.pages = 4;
  ws.role.inventory.slots.push(
    { slot: 115, id: junkDef.id, count: 1 },
    { slot: 116, id: junkDef.id, count: 1, stars: [1, 1, 1] }, // upgraded -> MUST NOT be deleted!
  );
  h.chatCommands.handle(ws, '/donetui', { isGm: false });
  assert.equal(ws.role.inventory.slots.some(it => it.slot === 115 && it.id === junkDef.id && !it.stars), false, 'plain junk removed');
  assert.equal(ws.role.inventory.slots.some(it => it.id === junkDef.id && it.stars?.length === 3), true, 'starred item preserved');

  // /tp by map name & /unstuck back to Tương Dương (20002)
  h.chatCommands.handle(ws, '/tp 20001', { isGm: true });
  assert.equal(ws.role.scene, 20001);
  h.chatCommands.handle(ws, '/unstuck', { isGm: false });
  assert.equal(ws.role.scene, 20002);
});

test('1v1 Tỷ Võ via /tyvo works between two humans AND against AI Clone Bots (who auto-accept and fight back)', async () => {
  const h = createWorldHarness();
  const p1 = h.spawnHuman('KiềuPhong', 'acc1');
  const p2 = h.spawnHuman('MộDungPhục', 'acc2');

  // Human vs Human: /tyvo -> /chapnhan
  h.chatCommands.handle(p1, '/tyvo MộDungPhục', { isGm: false });
  assert.equal(h.gameplay.duel.inDuel(p1), false, 'waiting for p2 consent');
  h.chatCommands.handle(p2, '/chapnhan', { isGm: false });
  assert.equal(h.gameplay.duel.inDuel(p1), true);
  assert.equal(h.gameplay.duel.inDuel(p2), true);
  h.gameplay.duel.logout(p1);

  // Human vs AI Clone Bot: move p2 away, spawn 4 clones gathered right around p1, then /tyvo (nearest clone)
  p2.role.x = 120; p2.role.y = 120;
  h.cloneBots.spawnCount(4, { distribution: 'tuongduong' });
  h.cloneBots.gatherAll(20002, p1.role.x + 2, p1.role.y + 1);
  h.chatCommands.handle(p1, '/tyvo', { isGm: false });

  await new Promise(r => setTimeout(r, 450));
  assert.equal(h.gameplay.duel.inDuel(p1), true, 'Clone AI accepted human 1v1 duel challenge');
  const cloneOppId = p1.duel.oppId;
  const cloneWs = h.owners.get(cloneOppId);
  assert.ok(cloneWs?.isBot, 'opponent is an AI Clone Bot');

  // Tick cloneBots so the clone AI walks into range & casts sect skills at the human challenger!
  // (A Lv 200 VIP clone may even one-shot Lv 80 p1, winning the duel and triggering duel.cjs revive-to-full!)
  const attacksBefore = h.sent.filter(pkt => pkt.id === 109).length;
  const hpBefore = p1.role.combat.hp;
  for (let i = 0; i < 8; i++) {
    h.advance(2500);
    h.cloneBots.tick(new Set([20002]));
  }
  const attacksAfter = h.sent.filter(pkt => pkt.id === 109).length;
  assert.ok(
    attacksAfter > attacksBefore || p1.role.combat.hp < hpBefore,
    'Clone AI casts sect skills and lands S109 combat hits on human opponent during 1v1 Tỷ Võ',
  );
});

test('Weekly Pass (7d) & Monthly Pass (30d) deliver daily mail stipends + Zhenqi once per calendar day', () => {
  const h = createWorldHarness();
  const ws = h.spawnHuman('ĐạiGiaThẻTháng');
  ws.role.zhenqi = { now: 1000, max: 1_000_000 };

  // Activate both Weekly Pass & Monthly Pass on Day 1
  const ps1 = h.gameplay.vngEvents.activatePass(ws, 'weekly', 7);
  const ps2 = h.gameplay.vngEvents.activatePass(ws, 'monthly', 30);
  assert.equal(ps1.weeklyDaysLeft, 7);
  assert.equal(ps2.monthlyDaysLeft, 30);

  const box = h.gameplay.economy.mail.box(ws.role);
  assert.equal(box.list.length, 2, 'Day 1 stipends for Weekly + Monthly passes delivered to mailbox');
  assert.equal(ws.role.zhenqi.now, 1000 + 20000 + 50000);

  // Logging in again on the same day delivers 0 duplicate pass mails
  h.gameplay.vngEvents.login(ws);
  assert.equal(box.list.length, 2);

  // Advance 24 hours to Day 2 -> login delivers 2 fresh daily pass mails!
  h.advance(24 * 3600 * 1000);
  h.gameplay.vngEvents.login(ws);
  assert.equal(box.list.length, 4, 'Day 2 stipends automatically delivered on next-day login');
  assert.equal(h.gameplay.vngEvents.passSummary(ws.role).weeklyDaysLeft, 6);
  assert.equal(h.gameplay.vngEvents.passSummary(ws.role).monthlyDaysLeft, 29);
});

test('ADMIN_REMOTE=1 enforces authentication on /api/pay/*, scoping players to their own characters while allowing ADMIN_TOKEN full access', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mct-payauth-'));
  const port = 32412;
  const adminToken = 'remote-admin-secret-token-987654';
  const child = spawn(process.execPath, ['server/index.cjs'], {
    env: {
      ...process.env,
      PORT: String(port),
      ADMIN_REMOTE: '1',
      ADMIN_TOKEN: adminToken,
      ADMIN_LOCAL: '0',
      MYSQL_URL: '',
      REDIS_URL: '',
      SAVE_INTERVAL_MS: '50',
      STATE_FILE: path.join(dir, 'state.json'),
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

    // Create two player accounts & characters
    const c1 = await (await fetch(`${base}/admin-api/role-create`, {
      method: 'POST', headers: adminHeaders,
      body: JSON.stringify({ account: 'player_one', password: 'password123', autoRegister: true, name: 'NhấtKiếm', party: 1 }),
    })).json();
    const c2 = await (await fetch(`${base}/admin-api/role-create`, {
      method: 'POST', headers: adminHeaders,
      body: JSON.stringify({ account: 'player_two', password: 'password123', autoRegister: true, name: 'NhịĐao', party: 2 }),
    })).json();

    // 1. Unauthenticated caller on ADMIN_REMOTE=1 is rejected with 401 authRequired
    const unauthPkg = await fetch(`${base}/api/pay/packages`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
    });
    assert.equal(unauthPkg.status, 401);
    const unauthData = await unauthPkg.json();
    assert.equal(unauthData.authRequired, true);

    const unauthPay = await fetch(`${base}/api/pay/checkout`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ roleId: c1.role.id, packageId: 'custom', customAmount: 5000 }),
    });
    assert.equal(unauthPay.status, 401);

    // 2. Player 1 logs in via /lapi/login -> sees ONLY their own character and CANNOT top up Player 2!
    const login1 = await (await fetch(`${base}/lapi/login`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ account: 'player_one', password: 'password123' }),
    })).json();
    assert.equal(login1.ok, true);

    const p1Headers = { 'content-type': 'application/json', authorization: `Bearer ${login1.session}` };
    const p1Pkgs = await (await fetch(`${base}/api/pay/packages`, {
      method: 'POST', headers: p1Headers, body: '{}',
    })).json();
    assert.equal(p1Pkgs.ok, true);
    assert.equal(p1Pkgs.roles.length, 1);
    assert.equal(p1Pkgs.roles[0].id, c1.role.id);
    assert.deepEqual(p1Pkgs.vipThresholds, [100, 500, 1000, 2500, 5000, 10000, 18000, 30000, 50000, 75000, 100000, 150000]);

    // Player 1 tries to top up Player 2 -> 404 denied!
    const crossPay = await fetch(`${base}/api/pay/checkout`, {
      method: 'POST', headers: p1Headers,
      body: JSON.stringify({ roleId: c2.role.id, packageId: 'weekly_pass' }),
    });
    assert.equal(crossPay.status, 404);

    // Player 1 activates Weekly Pass on their own character -> 200 OK & pass active!
    const selfPay = await (await fetch(`${base}/api/pay/checkout`, {
      method: 'POST', headers: p1Headers,
      body: JSON.stringify({ roleId: c1.role.id, packageId: 'weekly_pass' }),
    })).json();
    assert.equal(selfPay.ok, true);
    assert.match(selfPay.message, /Thẻ Tuần/);

    // 3. Admin with ADMIN_TOKEN sees all characters and can top up anyone
    const adminPkgs = await (await fetch(`${base}/api/pay/packages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${adminToken}` },
      body: '{}',
    })).json();
    assert.equal(adminPkgs.ok, true);
    assert.equal(adminPkgs.roles.length, 2);
  } finally {
    child.kill();
    await once(child, 'exit').catch(() => {});
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
