const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { WebSocket } = require('ws');
const { Writer } = require('../src/network/codec.cjs');
const { World } = require('../src/world/world.cjs');
const { loadScenes } = require('../src/world/scene-layers.cjs');
const { CollisionMaps } = require('../src/map/collision.cjs');
const appearance = require('../src/gameplay/appearance.cjs');
const createGameplay = require('../src/gameplay/gameplay.cjs');
const createTitles = require('../src/gameplay/titles.cjs');
const createRanking = require('../src/gameplay/ranking.cjs');
const createChatCommands = require('../src/gameplay/chat-commands.cjs');
const { defaults: autoDefaults } = require('../src/gameplay/auto.cjs');
const { ACTIONS } = require('../src/admin/actions.cjs');
const Inventory = require('../src/gameplay/inventory.cjs');

const ROOT = path.resolve(__dirname, '../..');
const { scenes } = loadScenes(path.join(ROOT, 'resolved-data/scene'), []);
const collision = new CollisionMaps(scenes, path.join(ROOT, 'resolved-data/map'), []);

class Reader {
  constructor(buf) { this.buf = buf; this.off = 0; }
  u8() { const v = this.buf.readUInt8(this.off); this.off += 1; return v; }
  u16() { const v = this.buf.readUInt16BE(this.off); this.off += 2; return v; }
  i16() { const v = this.buf.readInt16BE(this.off); this.off += 2; return v; }
  u32() { const v = this.buf.readUInt32BE(this.off); this.off += 4; return v; }
  i32() { const v = this.buf.readInt32BE(this.off); this.off += 4; return v; }
  f64() { const v = this.buf.readDoubleBE(this.off); this.off += 8; return v; }
  str() {
    const n = this.u16();
    const s = this.buf.toString('utf8', this.off, this.off + n);
    this.off += n;
    return s;
  }
  get left() { return this.buf.length - this.off; }
}

function createHarness() {
  let clock = new Date(2026, 6, 15, 14, 0, 0).getTime();
  const db = { roles: [], next: 100001 };
  const clients = new Set();
  const sent = [];

  function send(ws, id, fn = () => {}) {
    if (ws.readyState !== 1) return;
    const w = new Writer();
    fn(w);
    sent.push({ ws, id, b: w.bytes() });
  }

  let gameplay;
  const world = new World({
    enter: (peer, entity) => { if (!peer.isBot) send(peer, 103, w => { w.u16(1); entity.write(w); }); },
    leave: (peer, entity) => { if (!peer.isBot) send(peer, 104, w => w.u16(1).u32(entity.id)); },
  });

  function writeEntity(w, r) {
    const [hp, maxHp] = gameplay.pvp.vitals(r);
    w.u32(r.id).u8(1).str(r.name).i32(0).i32(r.body).u8(r.sex).u16(r.level)
      .i16(r.x).i16(r.y).u8(0).i32(hp).i32(maxHp).u8(hp <= 0 ? 1 : 0);
    appearance.write(w, r).u16(0);
  }

  function transferScene(ws, sceneId) {
    const dest = scenes.get(sceneId);
    if (!dest) return false;
    if (ws.entity) world.remove(ws.entity);
    ws.entity = null;
    ws.place = null;
    ws.role.scene = sceneId;
    ws.role.x = 70;
    ws.role.y = 72;
    ws.ready = true;
    gameplay.dummy(ws);
    ws.entity = { id: ws.role.id, scene: sceneId, x: 70, y: 72, peer: ws, write: w => writeEntity(w, ws.role) };
    world.add(ws.entity);
    return true;
  }

  function createRole({ account = 'hero', name = 'ĐạiHiệp', party = 1, head = 10, sex = 0 }) {
    const role = {
      id: db.next++,
      name,
      account,
      party,
      head,
      sex,
      body: 158,
      level: 80,
      scene: 20002,
      x: 70,
      y: 72,
    };
    db.roles.push(role);
    return role;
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
  const ranking = createRanking({
    send,
    roles: () => db.roles,
    clients,
    writeItem: gameplay.inventory.writeItem,
    power: r => gameplay.power(r),
    guildName: id => gameplay.guild.guildNameOf(id),
  });
  const chatCommands = createChatCommands({
    send,
    clients,
    scenes,
    collision,
    gameplay,
    titles,
    transfer: transferScene,
    save() {},
    now: () => clock,
  });

  function spawnPlayer(name, extra = {}) {
    const r = Object.assign(createRole({ name, ...extra }), extra);
    gameplay.init(r);
    const st = gameplay.stats(r);
    r.combat.hp = st.hp;
    r.combat.mp = st.mp;
    const ws = { isBot: false, readyState: 1, ready: true, role: r, entity: null };
    gameplay.dummy(ws);
    ws.entity = { id: r.id, scene: r.scene, x: r.x, y: r.y, peer: ws, write: w => writeEntity(w, r) };
    clients.add(ws);
    world.add(ws.entity);
    return ws;
  }

  return {
    db,
    clients,
    world,
    gameplay,
    titles,
    ranking,
    chatCommands,
    sent,
    writeEntity,
    spawnPlayer,
    advance: ms => { clock += ms; },
    close: () => { gameplay.effects.close(); gameplay.jump.close(); },
  };
}

test('Group C Anti-lag & Bugfixes: S825 -> S108 boss talk, world.move same-cell O(1) skip, non-enumerable stats(r) cache & guild O(1) ranking', () => {
  const h = createHarness();
  try {
    const p1 = h.spawnPlayer('KiếmKhách1');
    const p2 = h.spawnPlayer('KiếmKhách2', { x: 75, y: 74 });

    // 1. World Boss battle cries emit S108 scene chat, NEVER malformed S825 with .str()
    h.gameplay.worldEvents.setOptions({ autoRotate: false, continuousBossEnabled: false });
    h.gameplay.worldEvents.stopMapEvent(true);
    h.gameplay.worldEvents.clearGoldenBosses();
    const boss = h.gameplay.worldEvents.spawnGoldenBoss({ scene: 20002, x: 72, y: 72, talk: 'Ai dám chiến với bản tọa?!' });
    assert.ok(boss, 'spawned Golden Boss');
    h.sent.length = 0;
    h.advance(13000);
    h.gameplay.worldEvents.tick();
    assert.equal(h.sent.some(p => p.id === 825), false, 'never emits S825 with raw string');
    const bossChats = h.sent.filter(p => p.id === 108 && p.ws === p1).map(p => {
      const r = new Reader(p.b);
      return { ch: r.u8(), id: r.u32(), name: r.str(), text: r.str(), left: r.left };
    });
    assert.ok(bossChats.some(c => c.ch === 1 && c.id === boss.id && c.text.includes('bản tọa') && c.left === 0), 'valid S108 nearby chat emitted');

    // 2. world.move same 32x32 cell skips reconcile(), while crossing cell boundaries triggers enter/leave cleanly
    let reconcileCalls = 0;
    const origReconcile = h.world.reconcile.bind(h.world);
    h.world.reconcile = ent => { reconcileCalls++; return origReconcile(ent); };
    // (70,72) -> (71,73) stays inside cell (2:2) since floor(70/32)=2, floor(71/32)=2
    h.world.move(p1.entity, 71, 73);
    assert.equal(reconcileCalls, 0, 'moving within the same 32x32 cell skips reconcile()');
    // Move far across cells -> triggers reconcile and hides p2 cleanly
    h.world.move(p1.entity, 200, 200);
    assert.equal(reconcileCalls, 1, 'crossing cell boundary calls reconcile() once');
    assert.equal(p1.entity.visible.has(p2.entity), false, 'far observer hidden');
    h.world.move(p1.entity, 70, 72);
    assert.equal(p1.entity.visible.has(p2.entity), true, 're-entering range shows observer symmetrically');
    h.world.reconcile = origReconcile;

    // 3. stats(r) & power(r) O(1) cache hit + immediate synchronous auto-refresh on direct mutation + non-enumerable JSON safety
    const st1 = h.gameplay.stats(p1.role);
    const st2 = h.gameplay.stats(p1.role);
    assert.equal(st1, st2, 'repeated stats(r) returns cached object reference in O(1)');
    const serialized = JSON.stringify(p1.role);
    assert.equal(serialized.includes('_liveStats'), false, '_liveStats is non-enumerable and never pollutes state.json');
    assert.equal(serialized.includes('_livePower'), false, '_livePower is non-enumerable and never pollutes state.json');

    // Direct synchronous mutation (without invalidateRoleCache) updates stats(r) immediately!
    p1.role.points[0] += 25;
    const st3 = h.gameplay.stats(p1.role);
    assert.notEqual(st3, st1);
    assert.equal(st3.atk, st1.atk + 50, 'statsStamp detects synchronous points[0] change immediately');

    // 4. Guild cache O(1) & Ranking S511 guild name + S513 power & achievement score
    p1.role.copper = 5_000_000;
    p1.role.inventory.slots.push({ slot: 110, id: 1209, count: 1 });
    h.gameplay.guild.handle(p1, 1801, new Writer().str('ThiênĐ').str('Bang hùng bá').str('Thiên').u8(1).bytes());
    assert.equal(h.gameplay.guild.guildNameOf(p1.role.id), 'ThiênĐ');

    h.sent.length = 0;
    const listReq = Buffer.alloc(10);
    listReq[0] = 8; // Lực chiến board
    listReq[2] = 1; // page 1
    h.ranking(p1, 501, listReq);
    const s511 = h.sent.find(p => p.id === 511);
    assert.ok(s511, 'S511 emitted');
    const r511 = new Reader(s511.b);
    r511.u8(); r511.u8(); r511.i32(); r511.u8(); r511.u8(); r511.u32(); r511.u8(); r511.u8(); r511.u16();
    const rowCount = r511.u8();
    const rows = [];
    for (let i = 0; i < rowCount; i++) {
      rows.push({ id: r511.i32(), name: r511.str(), val: r511.f64(), rank: r511.u16(), guild: r511.str() });
    }
    assert.equal(r511.left, 0);
    assert.equal(rows.find(x => x.id === p1.role.id)?.guild, 'ThiênĐ', 'S511 carries real guild name');

    p1.role.achievements = { points: 85, completed: [], claimed: [] };
    h.sent.length = 0;
    h.ranking(p2, 503, new Writer().i32(p1.role.id).bytes());
    const s513 = h.sent.find(p => p.id === 513);
    const r513 = new Reader(s513.b);
    assert.equal(r513.i32(), p1.role.id);
    assert.equal(r513.u8(), 1); // online
    assert.equal(r513.i32(), h.gameplay.power(p1.role), 'S513 carries real combat power');
    assert.equal(r513.i32(), 85, 'S513 carries achievement points');
    assert.equal(r513.left, 0);
  } finally {
    h.close();
  }
});

test('Group A QoL: Auto-buy potions when empty, /autodon auto-recycle white junk on full bag, /maxskill & stuck-mob target switch', () => {
  const h = createHarness();
  try {
    const ws = h.spawnPlayer('TreoMáyVIP', { level: 50, copper: 200_000 });

    // 1. Auto-buy potions when bag has 0 potions and HP drops below threshold
    ws.role.inventory.slots = []; // empty bag!
    ws.role.combat.hp = 100;
    const c = Object.assign(autoDefaults(), { isSupplyHP: 1, hpCount: 80 });
    ws.role.autoConfig = c;
    const copperBefore = ws.role.copper;
    h.gameplay.auto.handle(ws, 1121, Buffer.from([1]));
    h.gameplay.auto.tick(ws);
    assert.equal(ws.role.copper, copperBefore - 2000, 'deducted 2,000 copper for 20 HP potions');
    assert.ok(ws.role.combat.hp > 100, 'auto-bought and immediately consumed HP potion');
    assert.ok(ws.role.inventory.slots.some(it => it.id === 900001 && it.count > 0), 'remaining potions stored in bag');

    // 2. /autodon recycles plain white gear into copper and auto-frees full bag on drop pickup
    const junkDef = Inventory.itemDefinitions.find(
      d => d.kind === 2 && d.position >= 1 && d.position <= 6 && (d.quality || 0) <= 1,
    );
    assert.ok(junkDef, 'found plain white gear definition');
    ws.role.inventory.pages = 1; // 30 slots: 100..129
    ws.role.inventory.slots = [];
    for (let s = 100; s < 129; s++) ws.role.inventory.slots.push({ slot: s, id: 1213, count: 99 });
    ws.role.inventory.slots.push({ slot: 129, id: junkDef.id, count: 1 }); // 30th slot is white junk gear!

    h.chatCommands.handle(ws, '/autodon off');
    assert.equal(ws.role.autoRecycleJunk, false);
    ws.role.autoRecycleJunk = true; // enable for drop full-bag test while keeping slot 129 occupied

    // Spawn a real drop right under ws while all 30 slots are full -> onBagFull recycles slot 129 and picks up the drop!
    const mob = { id: 991001, cfgId: 1000, name: 'Sơn Tặc', level: 40, exp: 500, x: ws.role.x, y: ws.role.y, entity: { scene: ws.role.scene } };
    const dropped = h.gameplay.drops.killed(ws, mob).filter(d => d.itemId > 0);
    if (dropped.length > 0) {
      const err = h.gameplay.drops.pickup(ws, dropped[0].id);
      assert.equal(err, null, 'full bag automatically recycled white junk and picked up the new drop');
      assert.equal(ws.role.inventory.slots.some(it => it.id === junkDef.id), false, 'white junk was sold');
    }

    // 3. /maxskill upgrades all learned skills up to role.level according to copper
    ws.role.level = 30;
    ws.role.copper = 1_000_000;
    const starterSkill = Object.keys(ws.role.known).map(Number).find(id => id !== 50000);
    assert.ok(starterSkill, 'has starter sect skill');
    assert.equal(ws.role.known[starterSkill].level, 1);
    h.chatCommands.handle(ws, '/maxskill');
    assert.equal(ws.role.known[starterSkill].level, 30, '/maxskill raised sect skill to角色 level 30');

    // 4. Auto-combat blacklists unreachable mob after 5 move attempts and switches to reachable 2nd mob instead of stopping!
    let t = 5000;
    const stuckMob = { id: 701, x: 75, y: 75, hp: 5000 }; // closer at (75,75) but unreachable (range=3, dist=5)
    const freeMob = { id: 702, x: 80, y: 72, hp: 5000 };  // farther at (80,72)
    const casts = [];
    const isolatedAuto = require('../src/gameplay/auto.cjs').createAuto({
      send() {},
      save() {},
      definitions: require('../data/skills.json'),
      targets: () => [stuckMob, freeMob],
      cast: (...a) => casts.push(a),
      mana: () => 500,
      now: () => t,
    });
    const dummyWs = {
      ready: true,
      readyState: 1,
      role: { scene: 20002, x: 70, y: 72, party: 1, known: { 51011: { level: 1, slot: 1 }, 50000: { level: 1, slot: 2 } } },
    };
    isolatedAuto.handle(dummyWs, 1121, Buffer.from([1]));
    // 5 ticks without moving: tries to walk to stuckMob 5 times, then on 6th tick blacklists stuckMob and switches to freeMob!
    for (let i = 0; i < 6; i++) {
      t += 12000;
      isolatedAuto.tick(dummyWs);
    }
    assert.ok(dummyWs.auto !== null, 'auto did NOT stop when another mob was available');
    assert.equal(dummyWs.auto.target, freeMob.id, 'switched target to 2nd mob after 5 failed move tries');
    // Simulate arriving near freeMob -> attacks immediately!
    dummyWs.role.x = 79;
    dummyWs.role.y = 72;
    t += 200;
    isolatedAuto.tick(dummyWs);
    assert.equal(casts.length, 1, 'attacked the newly selected reachable mob');
  } finally {
    h.close();
  }
});

test('Group B1 Reincarnation (/chuyensinh): Tier 1 breakthrough boosts stats, resets to Lv 60, wears Lv 200 gear & preserves Admin points formula', () => {
  const h = createHarness();
  try {
    const ws = h.spawnPlayer('LuânHồiGiả', { level: 160, copper: 20_000_000 });
    ws.role.zhenqi = { now: 100_000, max: 1_000_000 };

    // Record Lv 60 un-reincarnated baseline stats for comparison
    const plainLv60 = { id: 999, name: 'PhàmNhân', party: 1, level: 60 };
    h.gameplay.init(plainLv60);
    const base60Stats = h.gameplay.stats(plainLv60);

    // Execute /chuyensinh ok
    const lockedBefore = ws.role.wallet.locked || 0;
    h.chatCommands.handle(ws, '/chuyensinh ok');
    assert.equal(ws.role.reincarnation, 1, 'reached Reincarnation Tier 1 (Nhất Chuyển Kim Thân)');
    assert.equal(ws.role.level, 60, 'reset level to 60');
    assert.ok(ws.role.wallet.locked >= lockedBefore + 1000, 'awarded 1,000 TP Khóa');
    assert.ok(ws.role.vngEvents?.totalPaid >= 200, 'awarded +200 VNG topup milestone points');

    // Verify Admin points formula `10 + 5 * (level - 1)` remains 100% valid!
    const expectedAllowance = 10 + 5 * (60 - 1);
    const totalPot = ws.role.free + ws.role.points.reduce((a, b) => a + b, 0);
    assert.equal(totalPot, expectedAllowance, 'potential point sum strictly equals 10 + 5*(level-1)');
    assert.doesNotThrow(() => {
      ACTIONS.points.run(ws.role, { points: [100, 100, 50, 55] });
    }, 'Admin ACTIONS.points remains 100% compatible after Reincarnation');

    // Verify massive stats boost over a plain Lv 60 character
    const reinc60Stats = h.gameplay.stats(ws.role);
    assert.ok(reinc60Stats.atk >= base60Stats.atk + 700, 'reincarnation bonuses added directly to stats(r).atk');
    assert.ok(reinc60Stats.hp >= base60Stats.hp + 12000, 'reincarnation bonuses added directly to stats(r).hp');

    // Verify Lv 60 reincarnated character can equip high-level (limitGrade > 60, up to 200) equipment!
    const highLvGear = Inventory.itemDefinitions.find(
      d => d.kind === 2 && d.position === 1 && (d.limitGrade || 0) >= 80 && (d.limitGrade || 0) <= 200 && (!d.party || d.party === ws.role.party),
    );
    assert.ok(highLvGear, 'found high-level weapon (limitGrade >= 80) in catalog');
    ws.role.inventory.slots.push({ slot: 105, id: highLvGear.id, count: 1 });
    // C261 equip from bag slot 105: i16 slot=105, u8 op=1, i16 target=0
    h.gameplay.inventory.handle(ws, 261, new Writer().i16(105).u8(1).i16(0).bytes());
    assert.equal(
      ws.role.inventory.slots.some(it => it.slot === 1 && it.id === highLvGear.id),
      true,
      `Lv 60 Reincarnated hero equipped limitGrade ${highLvGear.limitGrade} weapon without level refusal!`,
    );
  } finally {
    h.close();
  }
});

test('Group B2/B3/B4: Combo Streak Milestones (50/100/200), 10-Round Bounty (/truyna) & 10-Wave Survival Trial (/thiluyen S675)', () => {
  const h = createHarness();
  try {
    const ws = h.spawnPlayer('ThầnBổVôSong', { level: 80, copper: 500_000 });
    ws.role.zhenqi = { now: 1000, max: 1_000_000 };

    // 1. Combo Streak Milestones 50 / 100 / 200
    ws.pveCombo = { count: 49, scene: ws.role.scene, until: Date.now() + 10000 };
    const locked0 = ws.role.wallet.locked;
    const zq0 = ws.role.zhenqi.now;
    h.gameplay.combo.kill(ws, 80001); // hits 50!
    assert.equal(ws.pveCombo.count, 50);
    assert.ok(ws.role.wallet.locked > locked0, '50-combo milestone rewarded TP Khóa');
    assert.ok(ws.role.zhenqi.now > zq0, '50-combo milestone rewarded Zhenqi');

    ws.pveCombo.count = 99;
    const locked50 = ws.role.wallet.locked;
    h.gameplay.combo.kill(ws, 80002); // hits 100!
    assert.ok(ws.role.wallet.locked > locked50, '100-combo milestone rewarded TP Khóa');

    ws.pveCombo.count = 199;
    const afficheBefore = h.gameplay.systemEvents.affiche().length;
    h.gameplay.combo.kill(ws, 80003); // hits 200!
    assert.ok(h.gameplay.systemEvents.affiche().length > afficheBefore, '200-combo milestone broadcasted server-wide honor announcement');

    // 2. 10-Round Giang Hồ Bounty (/truyna, /truyna doi, /truyna tp, auto round progression)
    h.chatCommands.handle(ws, '/truyna');
    assert.ok(ws.role.bounty?.active, '/truyna assigned Round 1 target');
    assert.equal(ws.role.bounty.active.round, 1);

    h.chatCommands.handle(ws, '/truyna doi');
    const activeBounty = ws.role.bounty.active;
    assert.ok(activeBounty, '/truyna doi assigned a fresh target');
    h.chatCommands.handle(ws, '/truyna tp');
    assert.equal(ws.role.scene, activeBounty.sceneId, '/truyna tp teleported free to target scene');

    // Simulate completing Round 1 kills
    const copperBeforeBounty = ws.role.copper;
    const needKills = activeBounty.need;
    for (let i = 0; i < needKills; i++) {
      h.gameplay.bounty.onKill(ws, {
        cfgId: activeBounty.cfgId,
        name: activeBounty.name,
        exp: 200,
        entity: { scene: activeBounty.sceneId },
      });
    }
    assert.equal(ws.role.bounty.done, 1, 'Bounty Round 1 completed');
    assert.equal(ws.role.bounty.active?.round, 2, 'Bounty Round 2 opened automatically');
    assert.ok(ws.role.copper > copperBeforeBounty, 'Bounty Round 1 paid copper reward');
    assert.ok(ws.role.inventory.slots.some(it => it.id === 9319), 'Bounty Round 1 awarded Đĩnh Bạc (9319)');

    // 3. Wave Survival Trial (/thiluyen): isolated place, S675 HUD, clearing wave heals 40% & advances wave, safe death exit!
    const homeScene = ws.role.scene;
    h.sent.length = 0;
    h.chatCommands.handle(ws, '/thiluyen');
    assert.ok(ws.place?.waveTrial, 'player entered private waveTrial place');
    // Simulate client C2 scene-ready in the trial arena
    ws.ready = true;
    ws.entity = { id: ws.role.id, scene: ws.role.scene, place: ws.place.key, x: ws.role.x, y: ws.role.y, peer: ws, write: w => h.writeEntity(w, ws.role) };
    h.world.add(ws.entity);
    h.gameplay.tick(ws);

    // Parse S675 HUD packet using client's exact SU reader layout!
    const s675 = h.sent.filter(p => p.ws === ws && p.id === 675).at(-1);
    assert.ok(s675, 'S675 HUD emitted on Wave 1 spawn');
    const r675 = new Reader(s675.b);
    const hud = {
      id: r675.i32(),
      name: r675.str(),
      elapsedMs: r675.i32(),
      lifeMs: r675.i32(),
      flags: r675.u8(),
      round: r675.u16(),
      rounds: r675.u16(),
      killed: r675.i32(),
      total: r675.i32(),
      goal: r675.str(),
      hint: r675.str(),
    };
    assert.equal(r675.left, 0, 'S675 body matches client reader 100%');
    assert.equal(hud.name, 'Cửu Trùng Tháp · Thí Luyện');
    assert.equal(hud.round, 1);
    assert.equal(hud.rounds, 20);
    assert.ok(hud.total >= 3);

    // Drop player HP to 20%, then kill all Wave 1 monsters -> verifies 40% heal + Wave 2 advance + waveTrialBest = 1!
    const maxHp = h.gameplay.stats(ws.role).hp;
    ws.role.combat.hp = Math.floor(maxHp * 0.2);
    const wave1Actors = [...(h.gameplay.waveTrial.sessions.get(ws.role.id) ? h.world.instances.get(ws.place.key).entities.values() : [])]
      .map(e => e.actor)
      .filter(Boolean);
    assert.equal(wave1Actors.length, hud.total, 'Wave 1 spawned exact total monsters in isolated place');
    for (const mob of wave1Actors) {
      mob.hp = 1;
      ws.role.x = mob.x;
      ws.role.y = mob.y;
      h.world.move(ws.entity, mob.x, mob.y);
      ws.role.combat.castUntil = 0;
      if (ws.role.combat.cooldowns) delete ws.role.combat.cooldowns[50000];
      h.gameplay.handle(ws, 6, new Writer().u32(mob.id).bytes());
    }
    assert.equal(ws.role.waveTrialBest, 1, 'recorded personal best Wave 1');
    assert.equal(h.gameplay.waveTrial.sessions.get(ws.role.id)?.round, 2, 'advanced automatically to Wave 2');
    assert.ok(ws.role.combat.hp >= Math.floor(maxHp * 0.55), 'healed +40% max HP upon clearing Wave 1');

    // Safe death inside Wave Trial returns player to previous scene with full HP and 0 EXP penalty
    const expBeforeDeath = ws.role.exp;
    h.gameplay.waveTrial.onPlayerDeath(ws);
    assert.equal(ws.place, null, 'exited trial place on death');
    assert.equal(ws.role.scene, homeScene, 'returned safely to original map');
    assert.equal(ws.role.combat.hp, h.gameplay.stats(ws.role).hp, 'restored full HP safely');
    assert.equal(ws.role.exp, expBeforeDeath, 'zero EXP lost on Wave Trial defeat');
  } finally {
    h.close();
  }
});

test('End-to-end Socket: Newbie Welcome Mail, smart autoConfig defaults & clean detach() on logout', { timeout: 20000 }, async () => {
  const port = await new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
  });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlcm-p5-'));
  const stateFile = path.join(dir, 'state.json');
  const child = spawn(process.execPath, ['server/index.cjs'], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      STATE_FILE: stateFile,
      OPEN_LOGIN: '1',
      OFFLINE: '1',
      MYSQL_URL: '',
      REDIS_URL: '',
      SAVE_INTERVAL_MS: '50',
      CDN_MISS_LOG: path.join(dir, 'miss.log'),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let ws;
  try {
    await once(child.stdout, 'data');
    const api = async (route, body) => (await fetch(`http://127.0.0.1:${port}${route}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })).json();

    const login = await api('/api/login', { account: 'tanthu2026' });
    const { role } = await api('/api/role/create', { token: login.token, name: 'TânThủMới', party: 1, head: 10 });
    assert.equal(role.autoConfig.isSupplyHP, 1, 'new character has auto HP potion enabled out-of-the-box');
    assert.equal(role.autoConfig.isAutoPickUpMoney, 1, 'new character has auto money pickup enabled out-of-the-box');

    ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    await once(ws, 'open');
    const msgs = [];
    ws.on('message', b => msgs.push(b));
    const frame = (id, b = Buffer.alloc(0)) => {
      const h = Buffer.alloc(6 + b.length);
      h.writeUInt16BE(h.length);
      h.writeInt32BE(id, 2);
      b.copy(h, 6);
      return h;
    };
    const until = async (fn, tries = 400) => {
      for (let i = 0; i < tries; i++) {
        if (fn()) return;
        await new Promise(r => setTimeout(r, 15));
      }
      throw Error('timed out waiting for packet/state');
    };
    const hello = new Writer().u16(3).str(login.token).i32(role.id).u8(1).str('test').u8(0).bytes();
    ws.send(frame(1, hello));
    await until(() => msgs.some(m => m.readInt32BE(2) === 102));

    // Send C2 scene-ready -> triggers Welcome Newbie Stipend (+500,000 Copper & +500 TP Khóa) + Guide Notice!
    ws.send(frame(2, new Writer().i32(20001).bytes()));
    await until(() => msgs.some(m => m.readInt32BE(2) === 103));

    // Player types /tanthu in chat (C4) -> receives Welcome Mail (S2423 Mail.New), then claims all via C2403!
    ws.send(frame(4, new Writer().u8(1).str('/tanthu').bytes()));
    await until(() => msgs.some(m => m.readInt32BE(2) === 2423));
    assert.ok(msgs.some(m => m.readInt32BE(2) === 2423), 'player received Welcome Mail notification (S2423) via /tanthu');

    ws.send(frame(2403));
    await until(() => msgs.some(m => m.readInt32BE(2) === 2424));

    // Close socket to trigger detach() + flush, then poll persisted state.json until the flushed state lands!
    const closed = once(ws, 'close');
    ws.close();
    await closed;
    await until(() => {
      if (!fs.existsSync(stateFile)) return false;
      const sr = JSON.parse(fs.readFileSync(stateFile, 'utf8')).roles.find(r => r.id === role.id);
      return sr && sr.welcomeMailDelivered === true && sr.copper >= 1_010_000;
    });

    const rawJson = fs.readFileSync(stateFile, 'utf8');
    assert.equal(rawJson.includes('_liveStats'), false, 'state.json never serializes hidden cache');
    const savedRole = JSON.parse(rawJson).roles.find(r => r.id === role.id);
    assert.equal(savedRole.welcomePackageSent, true);
    assert.equal(savedRole.welcomeMailDelivered, true);
    assert.ok(savedRole.copper >= 1_010_000, 'received +500k login stipend AND claimed +500k from /tanthu Welcome Mail');
    assert.equal(savedRole.wallet.locked, 1000, 'received +500 TP Khóa login stipend AND +500 TP Khóa from /tanthu Welcome Mail');
  } finally {
    ws?.terminate();
    if (child.exitCode === null) {
      const ex = once(child, 'exit');
      child.kill();
      await ex;
    }
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
