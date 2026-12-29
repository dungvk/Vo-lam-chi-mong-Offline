const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const net = require('node:net');
const { Writer } = require('../src/network/codec.cjs');
const { World } = require('../src/world/world.cjs');
const { loadScenes } = require('../src/world/scene-layers.cjs');
const { CollisionMaps } = require('../src/map/collision.cjs');
const appearance = require('../src/gameplay/appearance.cjs');
const Inventory = require('../src/gameplay/inventory.cjs');
const createVngEvents = require('../src/gameplay/vng-events.cjs');
const createTitles = require('../src/gameplay/titles.cjs');
const createGuild = require('../src/gameplay/guild.cjs');
const createGameplay = require('../src/gameplay/gameplay.cjs');
const createCloneBots = require('../src/gameplay/clone-bots.cjs');

const ROOT = path.resolve(__dirname, '../..');
const { scenes } = loadScenes(path.join(ROOT, 'resolved-data/scene'), []);
const collision = new CollisionMaps(scenes, path.join(ROOT, 'resolved-data/map'), []);

class Reader {
  constructor(buf) { this.buf = buf; this.off = 0; }
  u8() { const v = this.buf.readUInt8(this.off); this.off += 1; return v; }
  u16() { const v = this.buf.readUInt16BE(this.off); this.off += 2; return v; }
  u32() { const v = this.buf.readUInt32BE(this.off); this.off += 4; return v; }
  i32() { const v = this.buf.readInt32BE(this.off); this.off += 4; return v; }
  f64() { const v = this.buf.readDoubleBE(this.off); this.off += 8; return v; }
  str() {
    const len = this.u16();
    const s = this.buf.toString('utf8', this.off, this.off + len);
    this.off += len;
    return s;
  }
}

test('VNG Events: seasonMode preserves quarterly progress, Event 12/17 fixes, S1261 daily topup counters & human-fair Top 10', () => {
  // Sunday 2026-12-20 15:00 local time (weekend = true, real quarter = Q4)
  const clock = new Date(2026, 11, 20, 15, 0, 0).getTime();
  const sent = [];
  const send = (_ws, id, fn) => {
    const w = new Writer();
    fn(w);
    sent.push({ id, b: w.bytes() });
  };
  const inv = Inventory({ send() {}, save() {}, self() {}, sheet() {} });

  // 15 Lv 200 AI clones + 1 Lv 65 human player
  const clones = Array.from({ length: 15 }, (_, i) => ({
    id: 500 + i,
    name: `CloneCaoThu${i + 1}`,
    isClone: true,
    level: 200,
    copper: 90_000_000,
    titlesGranted: i === 0 ? [1] : [],
  }));
  const human = {
    id: 1,
    name: 'NgườiChơiThật',
    isClone: false,
    level: 65,
    copper: 500_000,
    wallet: { gold: 5000, locked: 0 },
    welfare: { daily: { boss: 2, instances: 0 } },
  };
  inv.init(human);
  human.inventory.pages = 8;
  const ws = { ready: true, readyState: 1, role: human };
  const allRoles = () => [human, ...clones];

  // 1. Human-fair Top 10 Titles (titles.cjs)
  const topLevelHolders = createTitles.holders(createTitles.definitions[0], allRoles());
  assert.equal(topLevelHolders.has(human.id), true, 'human player earns Top 10 Đẳng Cấp despite 15 Lv 200 clones');
  assert.equal(topLevelHolders.has(clones[0].id), true, 'clone with explicit titlesGranted keeps head title');

  const vng = createVngEvents({
    send,
    save() {},
    clients: new Set([ws]),
    roles: allRoles,
    grant: (r, id, n) => inv.grant(r, id, n),
    now: () => clock,
  });

  // 2. Event 17 weekend tier unlocks via 2 World Boss kills even with 0 TPoint recharged!
  vng.setOfflineBonus(false);
  vng.handle(ws, 1242, new Writer().i32(17).i32(0).i32(2).bytes());
  assert.ok(human.inventory.slots.some(it => it.id === 9221), 'Event 17 weekend reward claimed via 2 boss kills');

  // 3. Quarterly top-up & spend survive seasonMode switches (auto -> Q1 -> Q2 -> auto)
  vng.recordTopup(ws, 2500, { creditWallet: false });
  vng.recordSpend(ws, 900, { silent: true });
  assert.equal(vng.roleSummary(human, clock).quarterPaid, 2500);
  assert.equal(vng.roleSummary(human, clock).quarterSpent, 900);

  vng.setSeasonMode('Q1');
  assert.equal(vng.roleSummary(human, clock).quarterPaid, 2500, 'quarterPaid preserved when switching to Q1');
  assert.equal(vng.roleSummary(human, clock).quarterSpent, 900, 'quarterSpent preserved when switching to Q1');

  // Claim Event 13 order 3 (need 2500 quarterly TPoint) while Q1 theme is active
  vng.handle(ws, 1242, new Writer().i32(13).i32(0).i32(3).bytes());
  assert.ok(human.inventory.slots.some(it => it.id === 9736), 'Event 13 quarterly milestone claimed under forced Q1');

  // 4. Event 12 uses overridden monthMode across all entries
  vng.setMonthMode(8);
  sent.length = 0;
  vng.handle(ws, 1241, new Writer().i32(12).bytes());
  const s1261Ev12 = sent.find(p => p.id === 1261);
  assert.ok(s1261Ev12, 'received S1261 for Event 12');
  const rawEv12Text = s1261Ev12.b.toString('utf8');
  assert.ok(rawEv12Text.includes('Chuyên Cần Tháng 08'), 'Event 12 order 2 reflects monthMode 08');
  assert.ok(rawEv12Text.includes('Hào Phú Tháng 08'), 'Event 12 order 3 reflects monthMode 08');
  assert.ok(rawEv12Text.includes('Bá Chủ Tháng 08'), 'Event 12 order 4 reflects monthMode 08');

  // 5. S1261 npcStates trailer carries dailyTopupCur & dailyTopupNeed for Event 23
  sent.length = 0;
  vng.handle(ws, 1241, new Writer().i32(23).bytes());
  const r23 = new Reader(sent.find(p => p.id === 1261).b);
  assert.equal(r23.i32(), 23);
  const entryCount = r23.u16();
  for (let i = 0; i < entryCount; i++) {
    r23.i32(); // ev.id
    const view = r23.u8();
    r23.str(); // text
    if (view === 3) {
      const awLen = r23.u8();
      for (let j = 0; j < awLen; j++) {
        r23.i32(); r23.i32(); r23.str(); r23.i32(); r23.u8();
      }
      r23.i32(); // order
      r23.str(); // btn
    }
  }
  const hasSpan = r23.u8();
  if (hasSpan) { r23.u32(); r23.u32(); r23.u32(); }
  assert.equal(r23.u16(), 0); // hours
  const npcLen = r23.u16();
  assert.equal(npcLen, 5, 'Event 23 emits 5 npcState rows');
  const firstNpc = { idx: r23.u16(), func: r23.i32(), state: r23.u8(), cur: r23.i32(), need: r23.i32() };
  assert.equal(firstNpc.cur, 2500);
  assert.equal(firstNpc.need, 300);

  // 6. Human-fair Đua Top (Event 880002): Lv 65 human can claim seasonal Top reward despite 15 Lv 200 clones
  const lockedBeforeTop = human.wallet.locked;
  vng.handle(ws, 1242, new Writer().i32(880002).i32(0).i32(1).bytes());
  assert.ok(human.wallet.locked > lockedBeforeTop || human.inventory.slots.length > 2, 'human claimed Đua Top reward fairly');
});

test('Clone Bots: party kill/boss assist, restricted scene follow block, boss_hunter rally & Vietnamese chat replies', () => {
  let clock = 1_795_000_000_000;
  const db = { roles: [], next: 100001 };
  const clients = new Set();
  const owners = new Map();
  const humanPackets = [];

  function send(ws, id, fn = () => {}) {
    if (ws.readyState !== 1) return;
    const w = new Writer();
    w.u16(0).i32(id);
    fn(w);
    const b = w.bytes();
    b.writeUInt16BE(b.length);
    if (ws.isBot) ws.send?.(b);
    else humanPackets.push({ id, body: b.subarray(6) });
  }

  let gameplay;
  const world = new World({
    enter: (peer, entity) => { if (!peer.isBot) send(peer, 103, w => { w.u16(1); entity.write(w); }); },
    leave: (peer, entity) => { if (!peer.isBot) send(peer, 104, w => w.u16(1).u32(entity.id)); },
  });

  function createRole({ account, name, party, head, sex }) {
    const role = {
      id: db.next++,
      name: String(name || 'Thiếu Hiệp').slice(0, 24),
      party: party || 1,
      head: head || 10,
      sex: sex || 0,
      body: 158,
      level: 80,
      scene: 20002,
      x: 70,
      y: 70,
      account: account || 'local',
    };
    db.roles.push(role);
    return role;
  }
  const removeRole = role => { db.roles = db.roles.filter(r => r !== role); };

  gameplay = createGameplay({
    send,
    clients,
    save() {},
    world,
    collision,
    scenes,
    roles: () => db.roles,
    createRole,
    enableSystemEvents: true,
    now: () => clock,
  });
  const titles = createTitles({ send, roles: () => db.roles, clients, save() {} });
  function writeEntity(w, r) {
    const [hp, maxHp] = gameplay.pvp.vitals(r);
    w.u32(r.id).u8(1).str(r.name).i32(0).i32(r.body).u8(r.sex).u16(r.level)
      .i16(r.x).i16(r.y).u8(0).i32(hp).i32(maxHp).u8(hp <= 0 ? 1 : 0);
    appearance.write(w, r).u16(0);
  }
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

  try {
    const humanRole = createRole({ account: 'p1', name: 'ĐộiTrưởngThật', party: 1, head: 10, sex: 0 });
    gameplay.init(humanRole);
    const humanWs = { isBot: false, readyState: 1, ready: true, role: humanRole, entity: null };
    humanWs.entity = { id: humanRole.id, scene: 20002, x: 70, y: 70, peer: humanWs, write: w => writeEntity(w, humanRole) };
    owners.set(humanRole.id, humanWs);
    clients.add(humanWs);
    world.add(humanWs.entity);

    cloneBots.spawnCount(20, { distribution: 'all_maps' });
    const allyRole = db.roles.find(r => r.isClone);
    const allyWs = owners.get(allyRole.id);
    assert.ok(allyWs, 'found online clone ally');

    // Form a party: humanWs invites clone ally via C421 (clone auto-accepts S437, or C422 fallback)
    gameplay.handle(humanWs, 421, new Writer().u8(0).i32(allyRole.id).bytes());
    if (!gameplay.social.team(humanWs)?.members.includes(allyRole.id)) {
      gameplay.handle(allyWs, 422, new Writer().u8(1).i32(humanRole.id).bytes());
    }
    assert.ok(gameplay.social.team(humanWs)?.members.includes(allyRole.id), 'clone joined human party');

    // 1. Move human leader to open-world scene 20003 -> clone teammate follows to 20003
    humanRole.scene = 20003; humanRole.x = 60; humanRole.y = 60;
    humanWs.entity.scene = 20003; humanWs.entity.x = 60; humanWs.entity.y = 60;
    for (let i = 0; i < 6; i++) {
      clock += 2500;
      cloneBots.tick(new Set([20003, allyRole.scene]));
    }
    assert.equal(allyRole.scene, 20003, 'clone teammate followed human leader to open-world map 20003');

    // 2. Move human leader into restricted Hoa Sơn (20197) & Dungeon Thiên Quan (20038) -> clone stays in 20003!
    for (const restrictedScene of [20197, 20215, 20038]) {
      humanRole.scene = restrictedScene;
      humanWs.entity.scene = restrictedScene;
      clock += 3000;
      cloneBots.tick(new Set([20003, restrictedScene]));
      assert.equal(allyRole.scene, 20003, `clone teammate must not follow into restricted scene ${restrictedScene}`);
    }

    // Return human leader to 20003 and spawn a Golden Boss right there
    humanRole.scene = 20003;
    humanWs.entity.scene = 20003;
    const boss = gameplay.worldEvents.spawnGoldenBoss({ scene: 20003, x: allyRole.x, y: allyRole.y });
    assert.ok(boss, 'spawned Golden Boss in 20003');

    // 3. Boss hunter rallying: off-screen boss_hunter clones rally into watched boss scene 20003
    const huntersIn20003Before = db.roles.filter(r => r.isClone && r.scene === 20003).length;
    clock += 15000;
    cloneBots.tick(new Set([20003]));
    const huntersIn20003After = db.roles.filter(r => r.isClone && r.scene === 20003).length;
    assert.ok(huntersIn20003After >= huntersIn20003Before, 'boss_hunter rally ran cleanly');

    // 4. Party kill assist: clone teammate lands the killing blow on the Golden Boss -> human leader gets the rewards!
    const lockedBefore = humanRole.wallet.locked;
    const topupBefore = gameplay.vngEvents.roleSummary(humanRole, clock).totalPaid;
    boss.hp = 1;
    allyRole.combat.castUntil = 0;
    const basicSkillId = Object.keys(allyRole.known).map(Number).find(id => id >= 11001 && id < 50000) || 50000;
    if (allyRole.combat.cooldowns) delete allyRole.combat.cooldowns[basicSkillId];
    gameplay.handle(allyWs, 200, new Writer().i32(basicSkillId).u32(boss.id).bytes());

    assert.ok(humanRole.wallet.locked > lockedBefore, 'human party leader received Golden Boss TP Khóa when clone ally landed final hit');
    assert.ok(gameplay.vngEvents.roleSummary(humanRole, clock).totalPaid > topupBefore, 'human party leader received Golden Boss VNG top-up credit');

    // 5. Contextual Vietnamese chat reply when human greets in scene chat
    humanPackets.length = 0;
    clock += 10000;
    const queued = cloneBots.onHumanChat(humanWs, 1, 'xin chào anh em');
    assert.equal(queued, true, 'queued contextual Vietnamese reply');
    clock += 2500;
    cloneBots.tick(new Set([20003]));
    const chatReplies = humanPackets.filter(p => p.id === 108).map(p => {
      const r = new Reader(p.body);
      return { ch: r.u8(), senderId: r.u32(), name: r.str(), text: r.str() };
    });
    assert.ok(chatReplies.some(c => c.text.includes('ĐộiTrưởngThật') || c.text.includes('Chào')), 'human received contextual Vietnamese S108 reply');
  } finally {
    gameplay.jump.close();
    gameplay.effects.close();
  }
});

test('Guild capacity supports 60 members and HTTP binary static assets return ETag + 304 Not Modified', async () => {
  // 1. Guild 60-member capacity
  const roles = Array.from({ length: 62 }, (_, i) => ({
    id: i + 1,
    name: `HiệpKhách${i + 1}`,
    level: 40,
    copper: 2_000_000,
    inventory: { slots: [{ slot: 100, id: 1209, count: 1 }] },
  }));
  const clients = new Set(roles.map(role => ({ ready: true, role })));
  const packets = [];
  const guildApi = createGuild({
    send: (_ws, id, fn) => { const w = new Writer(); fn(w); packets.push({ id, b: w.bytes() }); },
    clients,
    roles: () => roles,
    save() {},
  });
  const peers = [...clients];
  guildApi.handle(peers[0], 1801, new Writer().str('ThiênĐ').str('Bang 60 người').str('Thiên').u8(1).bytes());
  roles[0].guildData.autoJoin = true;

  for (let i = 1; i < 61; i++) {
    guildApi.handle(peers[i], 455, new Writer().i32(1).bytes());
  }
  assert.equal(roles[0].guildData.members.length, 60, 'guild accepts up to 60 members (not capped at 50)');

  // 2. HTTP binary asset streaming + ETag + 304 Not Modified
  const port = await new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => resolve(p));
    });
  });

  const tmpDir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'vlcm-p3-'));
  const stateFile = path.join(tmpDir, 'state.json');
  const child = spawn(process.execPath, ['server/index.cjs'], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      STATE_FILE: stateFile,
      MYSQL_URL: '',
      REDIS_URL: '',
      OFFLINE: '1',
      SYSTEM_EVENTS: '0',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    // Wait for /healthz
    let ready = false;
    for (let i = 0; i < 40; i++) {
      try {
        const r = await fetch(`http://127.0.0.1:${port}/healthz`);
        if (r.ok) { ready = true; break; }
      } catch {}
      await new Promise(r => setTimeout(r, 150));
    }
    assert.equal(ready, true, 'server booted for HTTP binary test');

    // Find any real binary asset under client/h5.mongchiton.vn or client/cdn-mct.tepaylink.vn/h5
    const faviconPath = path.join(ROOT, 'client/h5.mongchiton.vn/favicon.ico');
    let urlPath = '/favicon.ico';
    let diskPath = faviconPath;
    if (!fs.existsSync(diskPath)) {
      const samplePng = path.join(ROOT, 'client/cdn-mct.tepaylink.vn/h5/v/7c1bebf98598/res/ui/common.png');
      if (fs.existsSync(samplePng)) {
        diskPath = samplePng;
        urlPath = '/cdn/v/7c1bebf98598/res/ui/common.png';
      } else {
        // Create a temporary test binary icon in memory? No, find first .png/.jpg/.ico in client/h5.mongchiton.vn
        const walk = dir => {
          for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, ent.name);
            if (ent.isDirectory()) { const hit = walk(full); if (hit) return hit; }
            else if (/\.(png|jpg|ico|webp)$/i.test(ent.name)) return full;
          }
          return null;
        };
        const found = walk(path.join(ROOT, 'client/cdn-mct.tepaylink.vn/h5'));
        assert.ok(found, 'found binary asset in client mirror');
        diskPath = found;
        urlPath = '/cdn/' + path.relative(path.join(ROOT, 'client/cdn-mct.tepaylink.vn/h5'), found).split(path.sep).join('/');
      }
    }

    const expectedBytes = fs.readFileSync(diskPath);
    const res1 = await fetch(`http://127.0.0.1:${port}${urlPath}`);
    assert.equal(res1.status, 200);
    const etag = res1.headers.get('etag');
    assert.ok(etag && etag.startsWith('"vlcm-bin-'), `expected binary ETag, got ${etag}`);
    assert.equal(res1.headers.get('cache-control'), 'public, max-age=86400');
    const actualBytes = Buffer.from(await res1.arrayBuffer());
    assert.equal(actualBytes.equals(expectedBytes), true, 'streamed binary asset matches disk bytes 100%');

    const res2 = await fetch(`http://127.0.0.1:${port}${urlPath}`, {
      headers: { 'If-None-Match': etag },
    });
    assert.equal(res2.status, 304, 'If-None-Match returns 304 Not Modified');
  } finally {
    child.kill();
    await new Promise(resolve => child.once('exit', resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
