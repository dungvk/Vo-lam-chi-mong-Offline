const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const { Writer, validate } = require('../src/network/codec.cjs');
const { World } = require('../src/world/world.cjs');
const appearance = require('../src/gameplay/appearance.cjs');
const wardrobe = require('../src/gameplay/wardrobe.cjs');
const createLianti = require('../src/gameplay/lianti.cjs');
const createCurios = require('../src/gameplay/curios.cjs');
const createGameplay = require('../src/gameplay/gameplay.cjs');
const createChatCommands = require('../src/gameplay/chat-commands.cjs');
const createDrops = require('../src/gameplay/drops.cjs');
const { createPatcher, PATCHES } = require('../src/client-patches.cjs');
const RES = require('../config/resources.json');

const ROOT = path.resolve(__dirname, '../..');
const H5 = path.join(ROOT, 'client/cdn-mct.tepaylink.vn/h5');
const READABLE = path.join(ROOT, 'client-readable');

function reseName(logical) {
  const h = crypto
    .createHash('sha256')
    .update(Buffer.from(RES.k, 'hex'))
    .update('n')
    .update(logical.toLowerCase())
    .digest()
    .subarray(0, 16)
    .toString('hex');
  return `rese/${RES.g}/${h.slice(0, 2)}/${h.slice(2)}.vres`;
}

function onDiskRese(logical) {
  return fs.existsSync(path.join(H5, reseName(logical)));
}

test('all VIP gear models and Wardrobe costumes, weapons, backs, and 360° orb effects exist on disk and avoid Hoa Sơn carrier IDs', () => {
  const vipGear = require('../data/vip-gear.json').items;
  for (const it of vipGear.filter(x => x.model)) {
    assert.equal(onDiskRese(`data/avatar/clothes/mid${it.model}.tse`), true, `VIP ${it.id} mid${it.model}`);
    assert.equal(wardrobe.HOA_SON_CARRIER_MODELS.has(it.model), false);
  }
  for (const c of wardrobe.COSTUMES.filter(x => x.model > 0)) {
    assert.equal(onDiskRese(`data/avatar/clothes/mid${c.model}.tse`), true, `costume ${c.key} mid${c.model}`);
  }
  for (const w of wardrobe.WEAPONS.filter(x => x.model > 0)) {
    assert.equal(onDiskRese(`data/avatar/clothes/mid${w.model}.tse`), true, `weapon ${w.key} mid${w.model}`);
    assert.equal(wardrobe.HOA_SON_CARRIER_MODELS.has(w.model), false, `weapon ${w.key} not Hoa Sơn carrier`);
  }
  for (const b of wardrobe.BACKS.filter(x => x.model > 0)) {
    assert.equal(onDiskRese(`data/avatar/clothes/mid${b.model}.tse`), true, `back ${b.key} mid${b.model}`);
    assert.equal(onDiskRese(`data/avatar/clothes/midm${b.model}.tse`), true, `back ${b.key} midm${b.model}`);
  }
  for (const o of wardrobe.ORB_PRESETS) {
    for (const eid of o.orbs) {
      assert.equal(onDiskRese(`data/avatar/effect/eid${eid}.tse`), true, `orb eid${eid}`);
    }
    if (o.aura > 0) {
      assert.equal(onDiskRese(`data/avatar/effect/eid${o.aura}.tse`), true, `aura eid${o.aura}`);
    }
  }
});

test('VIP Chí Tôn gear resolves sect-specific weapon & armor models, and Wardrobe / Reincarnation adds 360° orbiting Linh Châu orbs', () => {
  const mkRole = party => ({
    id: party,
    party,
    level: 200,
    known: {},
    look: [],
    inventory: {
      pages: 2,
      slots: [
        { slot: 1, id: 101999, count: 1 },
        { slot: 2, id: 102999, count: 1 },
        { slot: 3, id: 103999, count: 1 },
      ],
    },
  });
  const lookMap = r => new Map(appearance.entries(r).map(e => [e.kind, e.avatar]));
  assert.equal(lookMap(mkRole(1)).get(1), 219);
  assert.equal(lookMap(mkRole(1)).get(8), 154);
  assert.equal(lookMap(mkRole(2)).get(1), 206);
  assert.equal(lookMap(mkRole(2)).get(8), 146);
  assert.equal(lookMap(mkRole(3)).get(1), 208);
  assert.equal(lookMap(mkRole(3)).get(8), 149);
  assert.equal(lookMap(mkRole(4)).get(1), 223);
  assert.equal(lookMap(mkRole(4)).get(8), 155);
  assert.equal(lookMap(mkRole(1)).get(9), 281);

  // Reincarnation tier 6 automatically grants 3 orbiting Linh Châu orbs (41, 42, 43) + Dragon aura (6)
  const reincRole = { ...mkRole(2), reincarnation: 6 };
  const reincLooks = lookMap(reincRole);
  assert.equal(reincLooks.get(41), 10610);
  assert.equal(reincLooks.get(42), 2880);
  assert.equal(reincLooks.get(43), 10610);
  assert.equal(reincLooks.get(6), 2882);

  // Wardrobe transmog overrides armor/weapon/back without unequipping gear, and never overrides Hoa Sơn carried sword
  wardrobe.selectOption(reincRole, 'costume', '1');
  wardrobe.selectOption(reincRole, 'weapon', '1');
  wardrobe.selectOption(reincRole, 'back', '1');
  const wLooks = lookMap(reincRole);
  assert.equal(wLooks.get(8), 777804);
  assert.equal(wLooks.get(1), 10063);
  assert.equal(wLooks.get(11), 10063);
  assert.equal(wLooks.get(5), 10105);

  const carrier = { ...reincRole, huashan: { sword: 1 } };
  assert.equal(lookMap(carrier).get(1), 10131, 'Hoa Sơn sword carrier wins kind 1 over wardrobe');
});

test('rare ground drops emit gleaming treasure eid2830 while normal items stay label-only', () => {
  const packets = [];
  const send = (ws, id, fn) => {
    const w = new Writer();
    fn(w);
    packets.push({ id, b: w.bytes() });
  };
  const world = new World({ enter: () => {}, leave: () => {} });
  // queue: miss drug (0.99), hit material 1001 (0, 0, 0), miss other (0.99), hit rare equip 102301 (0, 0, 0), miss money (0.99)
  const queue = [0.99, 0, 0, 0, 0.99, 0, 0, 0, 0.99];
  const drops = createDrops({
    send,
    world,
    save: () => {},
    notice: () => {},
    random: () => (queue.length ? queue.shift() : 0.99),
    grant: () => true,
  });
  const ws = { ready: true, role: { id: 1, party: 1, level: 50, scene: 20001, x: 50, y: 50 } };
  ws.entity = { id: 1, scene: 20001, x: 50, y: 50, peer: ws };
  world.add(ws.entity);

  drops.killed(ws, { id: 9, cfgId: 1000, name: 'Quái', level: 45, exp: 100, x: 50, y: 50, entity: { scene: 20001 } });

  const s250 = packets.filter(p => p.id === 250).map(p => ({
    item: p.b.readInt32BE(11),
    avatar: p.b.readInt32BE(20),
  }));
  assert.equal(s250.find(x => x.item === 102301)?.avatar, 2830);
  assert.equal(s250.find(x => x.item === 1001)?.avatar, 0);
});

test('Rèn Luyện Nhục Thân (Lianti C740/C745 -> S750/S757/S758) feeds food, breaks through realms, and boosts combat stats & speed', () => {
  validate(740, Buffer.from([5, 0, 0, 0, 0]));
  validate(745, Buffer.from([1, 0, 0, 0, 1]));

  const sent = [];
  const send = (ws, id, fn) => {
    const w = new Writer();
    fn(w);
    sent.push({ id, b: w.bytes() });
  };
  const world = new World({ enter: () => {}, leave: () => {} });
  const clients = new Set();
  const gp = createGameplay({ send, clients, save: () => {}, world });
  const role = {
    id: 10,
    name: 'LuyệnThểGiả',
    party: 1,
    level: 80,
    scene: 20002,
    x: 70,
    y: 70,
    inventory: {
      pages: 3,
      slots: [
        { slot: 100, id: 30501, count: 10 }, // Nhung Hươu (Realm 1 foodCount = 10)
        { slot: 101, id: 1222, count: 50 },  // Bồ Đề Đơn
      ],
    },
  };
  const ws = { ready: true, role };
  clients.add(ws);
  gp.init(role);

  const baseStats = gp.stats(role);
  const baseSpeed = gp.movementSpeed(ws);

  // Open Lianti tab (C740 system=5, version=0) -> receives S750 Config + S757 State
  const openBuf = Buffer.alloc(5);
  openBuf[0] = 5;
  assert.equal(gp.handle(ws, 740, openBuf), true);
  const cfgPkt = sent.find(p => p.id === 750 && p.b[0] === 5);
  const stPkt0 = sent.filter(p => p.id === 757).at(-1);
  assert.ok(cfgPkt, 'S750 config for system 5 sent');
  assert.equal(stPkt0.b[0], 1, 'starts at realm 1 Nhục Thể Phàm Thai');

  // Feed all 10 Nhung Hươu via C745 op=1 (Feed)
  role.lianti.nextActionAt = 0;
  const feedBuf = Buffer.alloc(5);
  feedBuf[0] = 1;
  feedBuf.writeInt32BE(10, 1);
  assert.equal(gp.handle(ws, 745, feedBuf), true);
  assert.equal(role.lianti.used, 10);

  const fedStats = gp.stats(role);
  assert.equal(fedStats.hp - baseStats.hp, 1200);
  assert.equal(fedStats.atk - baseStats.atk, 180);
  assert.equal(fedStats.def - baseStats.def, 120);
  assert.equal(gp.movementSpeed(ws) - baseSpeed, 2);

  // Breakthrough to Realm 2 (force lucky near goal so upgrade is deterministic)
  role.lianti.lucky = 890;
  role.lianti.nextActionAt = 0;
  const upBuf = Buffer.alloc(5);
  upBuf[0] = 2;
  assert.equal(gp.handle(ws, 745, upBuf), true);
  assert.equal(role.lianti.realm, 2, 'upgraded to Realm 2 Thân Khinh Thể Kiện');
  assert.equal(role.lianti.used, 0);
  const resPkt = sent.filter(p => p.id === 758).at(-1);
  assert.equal(resPkt.b[0], 5);
  assert.equal(resPkt.b[2], 1, 'STATUS.OK');
  // Realm 1 bonuses remain permanently active at Realm 2
  assert.equal(gp.stats(role).atk - baseStats.atk, 180);
});

test('Sưu Tầm Đồ Cổ (Curios C1100 -> S1101/S1102) submits bag curios, claims potential reward, and increases stats', () => {
  validate(1100, Buffer.from([1]));
  validate(1100, Buffer.from([2, 0, 0, 0, 1]));
  validate(1100, Buffer.from([3, 0, 0, 0, 1]));
  assert.throws(() => validate(1100, Buffer.from([2, 1])), /curio length/);

  const sent = [];
  const send = (ws, id, fn) => {
    const w = new Writer();
    fn(w);
    sent.push({ id, b: w.bytes() });
  };
  const world = new World({ enter: () => {}, leave: () => {} });
  const clients = new Set();
  const gp = createGameplay({ send, clients, save: () => {}, world });

  const set1 = createCurios.SETS.find(s => s.id === 1);
  const role = {
    id: 11,
    name: 'SưuTầmGia',
    party: 2,
    level: 70,
    scene: 20002,
    x: 80,
    y: 80,
    inventory: {
      pages: 3,
      slots: set1.goods.map((g, idx) => ({ slot: 100 + idx, id: g.id, count: g.count })),
    },
  };
  const ws = { ready: true, role };
  clients.add(ws);
  gp.init(role);

  const ptsBefore = role.points.reduce((a, b) => a + b, 0);

  // Open C1100 op 1 -> S1101
  assert.equal(gp.handle(ws, 1100, Buffer.from([1])), true);
  assert.ok(sent.some(p => p.id === 1101));

  // Submit set 1 (C1100 op 2, setId=1) -> consumes all 5 curio stacks, state becomes 3 (Claimable)
  const subBuf = Buffer.alloc(5);
  subBuf[0] = 2;
  subBuf.writeInt32BE(1, 1);
  assert.equal(gp.handle(ws, 1100, subBuf), true);
  assert.equal(role.curios.sets[1].state, 3, 'state 3 enables Nhận thưởng button');
  assert.equal(role.inventory.slots.filter(s => s.slot >= 100).length, 0, 'curios consumed from bag');

  // Claim reward (C1100 op 3, setId=1) -> S1102 +10 potential points distributed across role.points[0..3]
  const rewBuf = Buffer.alloc(5);
  rewBuf[0] = 3;
  rewBuf.writeInt32BE(1, 1);
  assert.equal(gp.handle(ws, 1100, rewBuf), true);
  assert.equal(role.curios.sets[1].state, 2, 'state 2 Completed');

  const s1102 = sent.find(p => p.id === 1102);
  assert.ok(s1102, 'S1102 completion alert packet sent');
  assert.equal(s1102.b.readInt32BE(0), 1);
  const gained =
    s1102.b.readInt16BE(4) +
    s1102.b.readInt16BE(6) +
    s1102.b.readInt16BE(8) +
    s1102.b.readInt16BE(10);
  assert.equal(gained, 10);
  assert.equal(role.points.reduce((a, b) => a + b, 0) - ptsBefore, 10);

  // Monster curio & Lianti drop hooks roll authentic item IDs
  const curioDrops = createCurios.rollMonsterDrops(role, { name: 'Thanh Xà', level: 45 }, 20009, () => 0.01);
  assert.equal(curioDrops.length, 1);
  assert.equal(curioDrops[0].itemId, 20042);

  const liantiDrops = createLianti.rollMonsterDrops(role, { name: 'Hươu', cfgId: 1030, level: 30 }, () => 0.01);
  assert.ok(liantiDrops.some(d => d.itemId === 30501));
});

test('chat commands /ngoaitrang, /luyenthe, /doco work and HD WebGL2 + Weather serve-time patches apply cleanly', () => {
  const sent = [];
  const send = (ws, id, fn) => {
    const w = new Writer();
    fn(w);
    sent.push({ id, b: w.bytes() });
  };
  const world = new World({ enter: () => {}, leave: () => {} });
  const clients = new Set();
  const gp = createGameplay({ send, clients, save: () => {}, world });
  const cmds = createChatCommands({ send, clients, scenes: new Map(), gameplay: gp });
  const ws = {
    ready: true,
    role: { id: 99, name: 'ĐạiHiệp', party: 3, level: 120, scene: 20002, x: 70, y: 70, wallet: { gold: 0, locked: 1000 } },
  };
  clients.add(ws);
  gp.init(ws.role);

  assert.equal(cmds.handle(ws, '/ngoaitrang chau 2'), true);
  assert.equal(ws.role.wardrobe.orbs, 2);
  assert.ok(sent.some(p => p.id === 116), 'broadcasts live S116 look update');

  assert.equal(cmds.handle(ws, '/luyenthe'), true);
  assert.equal(cmds.handle(ws, '/doco'), true);

  // Verify serve-time HD patches apply cleanly without touching disk files and turn off with enabled:false
  const patcherOn = createPatcher({ enabled: true, warn: m => assert.fail(m) });
  const orwRaw = fs.readFileSync(path.join(READABLE, 'v/7c1bebf98598/src/chunk-ORW3IGBX.js'), 'utf8');
  const orwOut = patcherOn.apply('v/7c1bebf98598/src/chunk-ORW3IGBX.js', orwRaw, 'readable');
  assert.ok(orwOut.applied.includes('webgl2-ultra-hd'));
  assert.match(orwOut.text, /\(this\.maxDpr = 3\),/);

  const cssRaw = fs.readFileSync(path.join(H5, 'v/7c1bebf98598/css/game.css'), 'utf8');
  const cssOut = patcherOn.apply('v/7c1bebf98598/css/game.css', cssRaw);
  assert.ok(cssOut.applied.includes('hud-hd-css'));
  assert.match(cssOut.text, /#vl-weather-canvas/);

  const mainRaw = fs.readFileSync(path.join(READABLE, 'v/7c1bebf98598/src/main.js'), 'utf8');
  const mainOut = patcherOn.apply('v/7c1bebf98598/src/main.js', mainRaw, 'readable');
  assert.ok(mainOut.applied.includes('hd-graphics-studio'));
  assert.match(mainOut.text, /initVlcmHdStudio/);

  const patcherOff = createPatcher({ enabled: false });
  assert.equal(patcherOff.apply('v/7c1bebf98598/src/chunk-ORW3IGBX.js', orwRaw, 'readable').etag, null);
  assert.ok(PATCHES.length >= 10);
});
