const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { Writer } = require('../src/network/codec.cjs');
const { World } = require('../src/world/world.cjs');
const { loadScenes } = require('../src/world/scene-layers.cjs');
const { CollisionMaps } = require('../src/map/collision.cjs');
const appearance = require('../src/gameplay/appearance.cjs');
const createGameplay = require('../src/gameplay/gameplay.cjs');
const createTitles = require('../src/gameplay/titles.cjs');
const createCloneBots = require('../src/gameplay/clone-bots.cjs');

const ROOT = path.resolve(__dirname, '../..');
const { scenes } = loadScenes(path.join(ROOT, 'resolved-data/scene'), []);
const collision = new CollisionMaps(scenes, path.join(ROOT, 'resolved-data/map'), []);

function setupHarness() {
  let clock = 1_790_000_000_000;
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
    if (ws.isBot) ws.send(b);
    else humanPackets.push({ id, body: b.subarray(6) });
  }

  let gameplay;
  const world = new World({
    enter: (peer, entity) => {
      if (!peer.isBot) send(peer, 103, w => { w.u16(1); entity.write(w); });
    },
    leave: (peer, entity) => {
      if (!peer.isBot) send(peer, 104, w => w.u16(1).u32(entity.id));
    },
  });

  function createRole({ account, name, party, head, sex }) {
    const role = {
      id: db.next++,
      name: String(name || 'Thiếu Hiệp').slice(0, 24),
      party: party || 1,
      head: head || 10,
      sex: sex || 0,
      body: 158,
      level: 1,
      scene: 20002,
      x: 70,
      y: 70,
      account: account || 'local',
    };
    db.roles.push(role);
    return role;
  }
  function removeRole(role) {
    db.roles = db.roles.filter(r => r !== role);
  }

  gameplay = createGameplay({
    send,
    clients,
    save: () => {},
    world,
    collision,
    scenes,
    roles: () => db.roles,
    createRole,
    enableSystemEvents: true,
    now: () => clock,
  });

  const titles = createTitles({ send, roles: () => db.roles, clients, save: () => {} });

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
    save: () => {},
    now: () => clock,
  });

  // Connect one human observer in Tương Dương (20002, 70, 70)
  const humanRole = createRole({ account: 'admin', name: 'ĐạiHiệpChính', party: 1, head: 10, sex: 0 });
  humanRole.level = 150;
  gameplay.init(humanRole);
  const humanWs = {
    isBot: false,
    readyState: 1,
    ready: true,
    role: humanRole,
    entity: null,
  };
  humanWs.entity = { id: humanRole.id, scene: 20002, x: 70, y: 70, peer: humanWs, write: w => writeEntity(w, humanRole) };
  owners.set(humanRole.id, humanWs);
  clients.add(humanWs);
  world.add(humanWs.entity);

  return {
    db,
    clients,
    owners,
    world,
    gameplay,
    cloneBots,
    humanRole,
    humanWs,
    humanPackets,
    advance: ms => { clock += ms; },
  };
}

test('cloneBots spawns outfitted clones across sects, guilds, and maps and pushes AOI S103 to human players', () => {
  const h = setupHarness();
  const st = h.cloneBots.spawnCount(16, { distribution: 'balanced' });

  assert.equal(st.onlineClones, 16);
  assert.equal(st.totalClones, 16);
  assert.equal(h.db.roles.length, 17); // 1 human + 16 clones

  const clones = h.db.roles.filter(r => r.isClone);
  assert.equal(clones.length, 16);
  // Diverse sects 1..4 and equipped items + mounts
  const parties = new Set(clones.map(r => r.party));
  assert.equal(parties.size, 4);
  assert.ok(clones.every(r => r.mounts?.list?.length >= 1));
  assert.ok(clones.every(r => (r.inventory?.slots || []).some(it => it.slot < 100)));

  // Auto-join guilds created
  const guilds = clones.map(r => r.guildData).filter(Boolean);
  assert.ok(guilds.length >= 4);
  assert.ok(guilds.every(g => g.autoJoin === true));

  // Human standing in Tương Dương received S103 enter packets for nearby Tương Dương clones
  assert.ok(h.humanPackets.some(p => p.id === 103));
});

test('cloneBots gatherAll brings clones around the player and tick emits terrain-valid S105 walks and S108 chat', () => {
  const h = setupHarness();
  h.cloneBots.spawnCount(10, { distribution: 'tuongduong' });
  h.cloneBots.gatherAll(20002, 70, 70);
  h.humanPackets.length = 0;

  // Step time forward several ticks so bots think, walk, and chat
  for (let i = 0; i < 12; i++) {
    h.advance(3500);
    h.cloneBots.tick();
  }

  const walkPackets = h.humanPackets.filter(p => p.id === 105);
  assert.ok(walkPackets.length > 0, 'human observer should receive S105 walk packets from roaming clones');
  const chatPackets = h.humanPackets.filter(p => p.id === 108);
  assert.ok(chatPackets.length > 0, 'human observer should receive S108 Jianghu chat from clones');

  // Every clone in Tương Dương stands on a non-solid walkable tile
  const grid = collision.maps.get(20002);
  for (const r of h.db.roles.filter(x => x.isClone)) {
    assert.equal(r.scene, 20002);
    assert.equal(grid.solid(r.x, r.y), false, `clone ${r.name} at (${r.x},${r.y}) must not stand on a solid wall`);
  }
});

test('cloneBots disconnectAll and purgeAll clean up 100% of clones without touching human roles', () => {
  const h = setupHarness();
  h.cloneBots.spawnCount(12);
  assert.equal(h.clients.size, 13);

  const afterDisc = h.cloneBots.disconnectAll();
  assert.equal(afterDisc.onlineClones, 0);
  assert.equal(afterDisc.totalClones, 12);
  assert.equal(h.clients.size, 1); // only human remains connected

  const afterPurge = h.cloneBots.purgeAll();
  assert.equal(afterPurge.totalClones, 0);
  assert.equal(afterPurge.onlineClones, 0);
  assert.equal(h.db.roles.length, 1);
  assert.equal(h.db.roles[0].name, 'ĐạiHiệpChính');
});

test('cloneBots scales to 300+ clones evenly across 24 maps with all 10 activities (farm, meditate, songtu, qinggong, merchant stalls, duelist, boss_hunter, horse_tamer, npc_quester, patrol)', () => {
  const h = setupHarness();
  try {
    const st = h.cloneBots.spawnCount(300, { distribution: 'all_maps' });
    assert.equal(st.onlineClones, 300);
    assert.equal(st.totalClones, 300);
    assert.ok(st.mapCount >= 22, `expected >= 22 populated maps, got ${st.mapCount}`);

    // All 300 clone names are unique and all 10 activities are active!
    const clones = h.db.roles.filter(r => r.isClone);
    assert.equal(new Set(clones.map(r => r.name.toLowerCase())).size, 300, '300 unique clone names');
    assert.equal(st.activities.length, 10, 'all 10 clone personas represented');

    // 12 guilds populated
    const guilds = clones.map(r => r.guildData).filter(Boolean);
    assert.equal(guilds.length, 12, '12 auto-join guilds created for 300 clones');

    // Meditating & Song Tu clones actually sit in meditation (role.meditating === true)
    const meditatingCount = clones.filter(r => r.meditating).length;
    assert.ok(meditatingCount >= 30, `expected >= 30 meditating clones across maps, got ${meditatingCount}`);

    // Merchant clones opened real portable stalls queryable via C2125 -> S2142 Market!
    const merchants = clones.filter(r => r.stall?.rows?.length >= 4);
    assert.ok(merchants.length >= 10, `expected >= 10 live merchant stalls, got ${merchants.length}`);
    h.humanPackets.length = 0;
    h.gameplay.handle(h.humanWs, 2125, new Writer().i16(1).u8(10).str('').bytes());
    assert.ok(h.humanPackets.some(p => p.id === 2142), 'human player receives S2142 Market filled with clone stalls');

    // Advance several ticks to trigger qinggong leaps (S820), 1v1 duels, walks (S105) & tickBotScenes
    for (let i = 0; i < 16; i++) {
      h.advance(1200);
      h.cloneBots.tick();
      h.gameplay.tickBotScenes();
    }
    assert.ok(h.humanPackets.some(p => p.id === 105), 'S105 walks emitted');
    assert.ok(h.humanPackets.some(p => p.id === 820), 'S820 mid-air Qinggong Lăng Ba Vi Bộ flights emitted');

    // Every single clone stands on a valid walkable tile of its map
    for (const r of clones) {
      const grid = collision.maps.get(r.scene);
      if (grid) assert.equal(grid.solid(r.x, r.y), false, `${r.name} in scene ${r.scene} at (${r.x},${r.y}) must be walkable`);
    }
  } finally {
    h.gameplay.jump.close();
    h.gameplay.effects.close();
  }
});
