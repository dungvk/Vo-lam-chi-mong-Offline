// Phase 40 Test Suite:
// [ACTIVITY-DEPTH] Truy Nã Giang Hồ & Săn Ác Bá Đại Lục 5 Sao + Bảo Khố Hiệp Nghĩa (bounty.cjs):
//   - Bảng điểm nóng truy nã phủ kín toàn bộ 26+ bản đồ cấp cao 20301..20326 (và 20327..20328) cho nhân vật Lv 100–500
//   - 3 vật phẩm động 912701..912703 (Truy Nã Lệnh Hoàng Kim, Hiệp Nghĩa Lệnh Bài, Rương Thần Vật Hiệp Nghĩa)
//     đạt chuẩn S240/S1442 với icon thật trên đĩa (0 lỗi 404)
//   - Cấp độ nhiệm vụ 1★ – 5★, thăng 5★ qua lượt miễn phí / Truy Nã Lệnh Hoàng Kim (C260) / lệnh /truyna 5sao / NPC Đao Khách (1673, S320 -> C1246)
//   - Nhiệm vụ 5★ triệu hồi 【Ác Bá 5★】 Tinh Anh trên ô đi được (!solid) kèm thoại S825+S108, triệu tập Tổ Đội Clone AI
//     gia nhập S435 cùng vây đánh bằng kỹ năng môn phái (kể cả khi Clone AI kết liễu vẫn tính trọn thưởng & Hiệp Nghĩa cho chủ nhân!)
//   - Điểm Hiệp Nghĩa bảo lưu qua ngày, dùng Hiệp Nghĩa Lệnh Bài (C260) +50 điểm/lệnh và đổi Thần Vật / Thần Binh Hồng Hoang đúng môn phái tại Bảo Khố Hiệp Nghĩa.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { Writer } = require('../src/network/codec.cjs');
const { World } = require('../src/world/world.cjs');
const { CollisionMaps } = require('../src/map/collision.cjs');
const { loadScenes } = require('../src/world/scene-layers.cjs');
const wire = require('../src/data/item-def-wire.cjs');
const { createMobtalk } = require('../src/mobtalk.cjs');
const createInventory = require('../src/gameplay/inventory.cjs');
const createBounty = require('../src/gameplay/bounty.cjs');
const createGameplay = require('../src/gameplay/gameplay.cjs');
const createCloneBots = require('../src/gameplay/clone-bots.cjs');
const createChatCommands = require('../src/gameplay/chat-commands.cjs');
const appearance = require('../src/gameplay/appearance.cjs');
const sectBalance = require('../src/combat/sect-balance.cjs');

const ROOT = path.resolve(__dirname, '../..');
const H5 = path.join(ROOT, 'client/cdn-mct.tepaylink.vn/h5');
const EXTRA_SCENES_DIR = path.join(ROOT, 'server/data/extra-scenes');
const defById = new Map(createInventory.itemDefinitions.map((d) => [d.id, d]));

class Reader {
  constructor(buf) { this.b = buf; this.o = 0; }
  u8() { return this.b.readUInt8(this.o++); }
  u16() { const v = this.b.readUInt16BE(this.o); this.o += 2; return v; }
  u32() { const v = this.b.readUInt32BE(this.o); this.o += 4; return v; }
  i16() { const v = this.b.readInt16BE(this.o); this.o += 2; return v; }
  i32() { const v = this.b.readInt32BE(this.o); this.o += 4; return v; }
  str() { const n = this.u16(); const s = this.b.toString('utf8', this.o, this.o + n); this.o += n; return s; }
}

const { scenes } = loadScenes(path.join(ROOT, 'resolved-data/scene'), [
  path.join(ROOT, 'resolved-data/scene-29ee050459b0'),
  EXTRA_SCENES_DIR,
]);
const collision = new CollisionMaps(scenes, path.join(ROOT, 'resolved-data/map'), [
  path.join(ROOT, 'resolved-data/map-29ee050459b0'),
]);
const mobtalk = createMobtalk({ enabled: true, warn() {} });

test('Phase 40.1: Dynamic Bounty items (912701..912703) verify S240/S1442 zero-404 icons & hotspot pool covers all 26+ high-level maps (20301..20326+) for Lv 100–500', () => {
  // 1. Verify 912701..912703 item defs & physical icons on disk
  const ids = [
    createBounty.ITEM_IDS.GOLDEN_WARRANT,
    createBounty.ITEM_IDS.CHIVALRY_TOKEN,
    createBounty.ITEM_IDS.CHIVALRY_CHEST,
  ];
  for (const id of ids) {
    const d = defById.get(id);
    assert.ok(d, `catalog contains bounty item ${id}`);
    assert.equal(fs.existsSync(path.join(H5, `res/data/ico_jpg/icon_${d.icon}.jpg`)), true, `small icon_${d.icon}.jpg exists for ${id}`);
    assert.equal(fs.existsSync(path.join(H5, `res/data/ico_big/ico${d.iconBig}.png`)), true, `big ico${d.iconBig}.png exists for ${id}`);
  }

  const packets = [];
  const inv = createInventory({
    send: (_ws, id, fn) => { const w = new Writer(); fn(w); packets.push({ id, b: w.bytes() }); },
    save() {}, self() {}, sheet() {},
  });
  inv.handle({ ready: true, role: { id: 1, level: 260, party: 5 } }, 1663, wire.defAsk(ids));
  assert.equal(wire.parseDefs(packets.find((p) => p.id === 240).b).length, 3);
  const more = wire.parseDefMore(packets.find((p) => p.id === 1442).b);
  assert.equal(more.length, 3);
  assert.ok(more.every((m) => m.quality >= 5));

  // 2. Verify hotspot pool spans all 26 core high-level maps 20301..20326 (plus 20327..20328 = 28 maps)
  const bounty = createBounty({ send() {}, scenes });
  const hotspots = bounty.listContinentHotspots();
  const hotspotSceneIds = new Set(hotspots.map((h) => h.sceneId));
  for (let sc = 20301; sc <= 20326; sc++) {
    assert.equal(hotspotSceneIds.has(sc), true, `bounty hotspot pool covers continent ${sc}`);
  }
  assert.ok(hotspots.length >= 26, `at least 26 high-level continent hotspots indexed (${hotspots.length})`);

  // 3. Verify Lv 100–500 roles & reincarnated/ascended roles receive matching continent targets & 1★..5★ star ranks
  for (const lv of [105, 160, 220, 310, 420, 500]) {
    const role = { id: 100 + lv, name: `HiệpKhách${lv}`, level: lv };
    const assigned = bounty.assignNext(role);
    assert.ok(assigned, `assigned bounty for Lv ${lv}`);
    assert.equal(assigned.isContinent, true, `Lv ${lv} assigned to expansion continent (${assigned.sceneId})`);
    assert.ok(assigned.sceneId >= 20301 && assigned.sceneId <= 20328, `scene ${assigned.sceneId} in 20301..20328`);
    assert.ok(assigned.stars >= 1 && assigned.stars <= 5);
  }

  // Round 5 guarantees >= 4★ and Round 10 guarantees 5★
  const r5Role = { id: 901, name: 'CaoThủV5', level: 280 };
  bounty.ensureState(r5Role).done = 4;
  const a5 = bounty.assignNext(r5Role);
  assert.equal(a5.round, 5);
  assert.ok(a5.stars >= 4, 'Round 5 guarantees >= 4★');

  bounty.ensureState(r5Role).done = 9;
  const a10 = bounty.assignNext(r5Role);
  assert.equal(a10.round, 10);
  assert.equal(a10.stars, 5, 'Round 10 guarantees 5★ Continent Warlord');
  assert.ok(a10.warlord && a10.warlord.name.includes('【Ác Bá 5★】'));
  bounty.close();
});

test('Phase 40.2: 5★ Continent Warlord summon, NPC Đao Khách (1673 S320/C1246), Clone AI team besiege & Clone kill-credit E2E', () => {
  const packets = [];
  const db = { next: 5000, roles: [] };
  const clients = new Set();
  const owners = new Map();

  const send = (targetWs, id, fn) => {
    const w = new Writer();
    fn(w);
    const payload = w.bytes();
    if (!targetWs?.isBot) {
      packets.push({ ws: targetWs, id, b: payload });
    } else if (targetWs.onServerPacket) {
      const frame = Buffer.alloc(6 + payload.length);
      frame.writeInt16BE(4 + payload.length, 0);
      frame.writeInt32BE(id, 2);
      payload.copy(frame, 6);
      targetWs.onServerPacket(frame);
    }
  };

  const world = new World({
    radius: 3,
    enter: (peer, entity) => {
      if (peer.isBot) return;
      if (entity.show) entity.show(peer);
      else if (entity.write) send(peer, 103, (w) => { w.u16(1); entity.write(w); });
    },
    leave: (peer, entity) => {
      if (peer.isBot) return;
      if (entity.hide) entity.hide(peer);
      else send(peer, 104, (w) => w.u16(1).u32(entity.id));
    },
  });

  const writeEntity = (w, r) => {
    w.u32(r.id).u8(1).str(r.name).i32(0).i32(r.body || 158).u8(r.sex || 0).u16(r.level || 1)
      .i16(r.x).i16(r.y).u8(0).i32(r.combat?.hp || 1000).i32(1000).u8(0);
    appearance.write(w, r).u16(0);
  };

  const createRole = ({ account, name, party, head, sex }) => {
    const role = {
      id: db.next++,
      account,
      name,
      party,
      head,
      sex,
      body: 158,
      level: 1,
      exp: 0,
      scene: 20002,
      x: 70,
      y: 70,
      points: [10, 10, 10, 10],
      free: 0,
      copper: 100_000,
      wallet: { gold: 0, locked: 0 },
      zhenqi: { now: 0, max: 1_000_000 },
      known: { 50000: { level: 1, slot: 0 } },
      inventory: { pages: 3, slots: [], cooldown: 0, originalCatalogVersion: 2 },
    };
    db.roles.push(role);
    return role;
  };

  const playerRole = createRole({ account: 'hero', name: 'BạchĐàThầnBổ', party: 5, head: 31, sex: 1 });
  playerRole.level = 240;
  playerRole.x = 115;
  playerRole.y = 70;
  playerRole.points = [300, 220, 180, 300];
  playerRole.copper = 1_000_000;
  playerRole.zhenqi = { now: 20_000, max: 1_000_000 };

  const ws = { ready: true, role: playerRole };
  ws.entity = { id: playerRole.id, scene: 20002, place: 20002, x: 115, y: 70, peer: ws, write: (w) => writeEntity(w, playerRole) };
  clients.add(ws);
  owners.set(playerRole.id, ws);
  world.add(ws.entity);

  const findLanding = (sceneId) => {
    const sc = scenes.get(sceneId);
    const grid = collision.maps.get(sceneId);
    const cx = Math.floor((sc?.w || 140) / 2);
    const cy = Math.floor((sc?.h || 140) / 2);
    for (let r = 0; r <= 25; r++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dy = -r; dy <= r; dy++) {
          const nx = cx + dx, ny = cy + dy;
          if (nx > 2 && ny > 2 && (!grid || !grid.solid(nx, ny))) return { x: nx, y: ny };
        }
      }
    }
    return { x: cx, y: cy };
  };

  let g;
  const transfer = (peer, targetScene) => {
    const pt = findLanding(targetScene);
    world.remove(peer.entity);
    peer.role.scene = targetScene;
    peer.role.x = pt.x;
    peer.role.y = pt.y;
    peer.entity.scene = targetScene;
    peer.entity.place = targetScene;
    peer.entity.x = pt.x;
    peer.entity.y = pt.y;
    g.dummy(peer);
    world.add(peer.entity);
    return true;
  };

  g = createGameplay({
    send,
    world,
    collision,
    scenes,
    clients,
    roles: () => db.roles,
    save() {},
    mobtalkTable: mobtalk.table,
    transfer,
  });

  const cloneBots = createCloneBots({
    db: () => db,
    send,
    clients,
    owners,
    world,
    collision,
    scenes,
    gameplay: g,
    titles: null,
    appearance,
    writeEntity,
    createRole,
    removeRole: (r) => { db.roles = db.roles.filter((x) => x.id !== r.id); },
    save() {},
  });
  g.bounty.setCloneBots(cloneBots);
  const chat = createChatCommands({ send, clients, scenes, collision, gameplay: g, cloneBots, save() {}, transfer });

  try {
    g.init(ws.role);
    ws.role.combat.hp = g.stats(ws.role).hp;

    // Spawn 8 Clone AI heroes across the world
    cloneBots.spawnCount(8, { distribution: 'all_maps', autoRun: true });
    assert.equal(cloneBots.status().onlineClones, 8);

    // 1. Open S320 dialog on NPC Đao Khách (1673, 115:70) via C300 -> verify both Lục Phiến Môn function rows (1067 & 1068)
    packets.length = 0;
    assert.equal(g.handle(ws, 300, new Writer().i32(1673).bytes()), true);
    const s320 = packets.find((p) => p.ws === ws && p.id === 320);
    assert.ok(s320, 'NPC 1673 emitted S320 dialog');
    const r320 = new Reader(s320.b);
    assert.equal(r320.i32(), 1673);
    r320.i32(); // bigIcon
    r320.i32(); // shopType
    const fnCount = r320.u8();
    const funcs = [];
    for (let i = 0; i < fnCount; i++) funcs.push({ id: r320.i32(), name: r320.str(), kind: r320.u8() });
    assert.ok(funcs.some((f) => f.id === 1067 && f.name.includes('5★')), 'NPC 1673 offers 1067 5★ Continent Bounty');
    assert.ok(funcs.some((f) => f.id === 1068 && f.name.includes('Hiệp Nghĩa')), 'NPC 1673 offers 1068 Chivalry Vault');

    // 2. Click C1246(1673, 1068) -> claims daily free Truy Nã Lệnh Hoàng Kim (912701 × 2) + Hiệp Nghĩa Lệnh Bài (912702 × 1)
    assert.equal(g.handle(ws, 1246, new Writer().i32(1673).i32(1068).bytes()), true);
    assert.ok(ws.role.inventory.slots.some((it) => it.id === 912701 && it.count === 2), 'granted 2 × Truy Nã Lệnh Hoàng Kim');
    assert.ok(ws.role.inventory.slots.some((it) => it.id === 912702 && it.count === 1), 'granted 1 × Hiệp Nghĩa Lệnh Bài');

    // 3. Click C1246(1673, 1067) -> accepts/elevates mission to 5★ on a high-level continent (20301..20328),
    //    teleports player there, summons walkable 【Ác Bá 5★】 AND rallies 3 Clone AI teammates to surround & besiege!
    packets.length = 0;
    assert.equal(g.handle(ws, 1246, new Writer().i32(1673).i32(1067).bytes()), true);
    const active = ws.role.bounty?.active;
    assert.ok(active, 'active 5★ bounty created');
    assert.equal(active.stars, 5, 'elevated to 5★ Thiên Sát Ác Bá');
    assert.equal(active.isContinent, true, 'Lv 240 player routed to high-level continent');
    assert.ok(ws.role.scene >= 20301 && ws.role.scene <= 20328);
    assert.equal(ws.role.scene, active.sceneId);

    const warlord = g.bounty.activeWarlordInScene(active.sceneId);
    assert.ok(warlord && warlord.bountyWarlord, '【Ác Bá 5★】 spawned live in target continent');
    const grid = collision.maps.get(active.sceneId);
    assert.equal(grid.solid(warlord.x, warlord.y), false, '5★ Warlord stands on walkable tile');
    assert.ok(Array.isArray(mobtalk.table.get(warlord.cfgId)) && mobtalk.table.get(warlord.cfgId).length > 0, 'Warlord cfgId covered by mobtalk');

    // Verify S825 + S108 Wuxia taunt bubble & S435 Clone AI Team sync!
    assert.ok(packets.some((p) => p.ws === ws && p.id === 825), 'Warlord emitted S825 MonsterSay');
    assert.ok(packets.some((p) => p.ws === ws && p.id === 108), 'Warlord & Clone AI squad emitted S108 Wuxia battle cries');
    assert.ok(packets.some((p) => p.ws === ws && p.id === 435), 'Clone AI heroes joined S435 team panel');

    const team = g.social.team(ws);
    assert.ok(team && team.members.length >= 4, `player + 3 Clone AI heroes teamed up (size=${team?.members?.length})`);
    const cloneTeammateIds = team.members.filter((id) => id !== ws.role.id);
    const clonePeers = [...clients].filter((c) => c.isBot && cloneTeammateIds.includes(c.role.id));
    assert.equal(clonePeers.length, 3, '3 online Clone AI teammates present');
    for (const cp of clonePeers) {
      assert.equal(cp.role.scene, active.sceneId, 'Clone AI teammate deployed onto target continent');
      assert.equal(grid.solid(cp.role.x, cp.role.y), false, 'Clone AI teammate stands on walkable tile');
      assert.ok(Math.max(Math.abs(cp.role.x - warlord.x), Math.abs(cp.role.y - warlord.y)) <= 5, 'Clone AI surrounds 5★ Warlord');
    }

    // 4. Let a Clone AI teammate cast sect skills on the 5★ Warlord AND land the killing blow!
    const hpBeforeCloneHit = warlord.hp;
    // Move first Clone AI teammate adjacent so any melee/ranged sect skill hits guaranteed
    const walkNear = { x: warlord.x, y: warlord.y };
    clonePeers[0].role.x = walkNear.x;
    clonePeers[0].role.y = walkNear.y;
    world.move(clonePeers[0].entity, walkNear.x, walkNear.y);
    assert.equal(cloneBots.castSectSkillAtActor(clonePeers[0], warlord), true, 'Clone AI teammate attacked 5★ Warlord with sect skill');
    assert.ok(warlord.hp < hpBeforeCloneHit, 'Clone AI teammate dealt real damage to 5★ Warlord');

    // Now set warlord HP to 1 and let the Clone AI teammate land the final killing blow!
    const chivBefore = ws.role.bounty.chivalry || 0;
    const copperBefore = ws.role.copper;
    if (warlord.hp > 0) {
      warlord.hp = 1;
      assert.equal(cloneBots.castSectSkillAtActor(clonePeers[0], warlord), true, 'Clone AI teammate landed killing blow on 5★ Warlord');
    }

    assert.equal(warlord.hp, 0, '5★ Warlord slain');
    assert.equal(ws.role.bounty.done, 1, 'Clone AI teammate kill credited 100% to human team leader');
    assert.equal(ws.role.bounty.warlordsSlain, 1, 'warlordsSlain incremented');
    assert.equal(ws.role.bounty.fiveStarDone, 1, 'fiveStarDone incremented');
    assert.ok(ws.role.bounty.chivalry >= chivBefore + 155, `awarded 120 + 35 = 155+ Điểm Hiệp Nghĩa (got ${ws.role.bounty.chivalry})`);
    assert.ok(ws.role.copper > copperBefore + 500_000, '5★ 3.2x copper payout granted');
    assert.ok(ws.role.inventory.slots.some((it) => it.id === 912702 && it.count >= 4), 'awarded +3 Hiệp Nghĩa Lệnh Bài (total >= 4)');
    assert.ok(ws.role.inventory.slots.some((it) => it.id === 912101 && it.count >= 2), 'awarded +2 Mảnh Thần Thiết warlord bonus');

    // Cleanup timers verify zero leaks
    g.bounty.close();
    assert.equal(g.bounty.pendingTimerCount(), 0, 'zero pending timers after bounty.close()');
  } finally {
    g.bounty.close();
    cloneBots.close();
    g.domainBosses?.close?.();
    g.worldEvents?.close?.();
    g.effects?.close?.();
    g.jump?.close?.();
  }
});

test('Phase 40.3: Chivalry Token C260 conversion, cross-day persistence & Bảo Khố Hiệp Nghĩa Divine Weapon / Relic exchange', () => {
  const packets = [];
  let clock = new Date(2027, 0, 2, 12, 0, 0).getTime();
  const send = (targetWs, id, fn) => { const w = new Writer(); fn(w); packets.push({ ws: targetWs, id, b: w.bytes() }); };
  const world = new World({ enter() {}, leave() {} });

  const ws = {
    ready: true,
    role: {
      id: 4003,
      name: 'MinhGiáoThầnBổ',
      level: 340,
      party: 6, // Minh Giáo
      sex: 0,
      head: 12,
      scene: 20002,
      x: 115,
      y: 70,
      points: [300, 200, 200, 300],
      copper: 800_000,
      zhenqi: { now: 10_000, max: 1_000_000 },
      wallet: { gold: 500, locked: 200 },
      known: {},
      inventory: { pages: 3, slots: [], cooldown: 0, originalCatalogVersion: 2 },
    },
  };
  ws.entity = { id: ws.role.id, scene: 20002, x: 115, y: 70, peer: ws, write: (w) => w.u32(ws.role.id) };
  world.add(ws.entity);

  const g = createGameplay({
    send,
    world,
    collision,
    scenes,
    clients: new Set([ws]),
    roles: () => [ws.role],
    save() {},
    now: () => clock,
  });
  const chat = createChatCommands({ send, gameplay: g, save() {}, now: () => clock });

  try {
    g.init(ws.role);

    // 1. Grant 15 × Hiệp Nghĩa Lệnh Bài (912702) & 1 × Truy Nã Lệnh Hoàng Kim (912701)
    assert.equal(g.inventory.grant(ws.role, 912702, 15), true);
    assert.equal(g.inventory.grant(ws.role, 912701, 1), true);

    // Double-click C260 (10 bytes: i32 itemId, i16 slot, i32 count) on Truy Nã Lệnh Hoàng Kim (912701) -> creates & elevates mission to 5★ on a Lv 340 continent!
    const warrantItem = ws.role.inventory.slots.find((it) => it.id === 912701);
    assert.equal(g.handle(ws, 260, new Writer().i32(912701).i16(warrantItem.slot).i32(1).bytes()), true);
    assert.equal(ws.role.bounty.active?.stars, 5, 'C260 on 912701 elevated mission to 5★');
    assert.equal(ws.role.bounty.active?.isContinent, true);

    // Double-click C260 on 15 × Hiệp Nghĩa Lệnh Bài (912702) -> +750 Điểm Hiệp Nghĩa & +75,000 Chân Khí!
    const tokenItem = ws.role.inventory.slots.find((it) => it.id === 912702);
    assert.equal(g.handle(ws, 260, new Writer().i32(912702).i16(tokenItem.slot).i32(15).bytes()), true);
    assert.equal(ws.role.bounty.chivalry, 750, '15 × Hiệp Nghĩa Lệnh Bài yielded +750 Điểm Hiệp Nghĩa');
    assert.equal(ws.role.zhenqi.now, 85_000);

    // 2. Advance clock to next day -> daily round count resets, while Điểm Hiệp Nghĩa persists 100%!
    ws.role.bounty.done = 7;
    ws.role.bounty.warlordsSlain = 4;
    clock += 25 * 3600 * 1000;
    assert.equal(chat.handle(ws, '/truyna shop'), true);
    assert.equal(ws.role.bounty.done, 0, 'daily round counter reset on new day');
    assert.equal(ws.role.bounty.chivalry, 750, 'Điểm Hiệp Nghĩa persisted across days');
    assert.equal(ws.role.bounty.warlordsSlain, 4, 'warlordsSlain persisted across days');

    // 3. Exchange Offer #1 (120 Hiệp Nghĩa -> Rương Thần Vật Hiệp Nghĩa 912703) & open via /truyna moruong
    assert.equal(chat.handle(ws, '/truyna doiqua 1'), true);
    assert.equal(ws.role.bounty.chivalry, 630);
    assert.ok(ws.role.inventory.slots.some((it) => it.id === 912703 && it.count === 1), 'received Rương Thần Vật Hiệp Nghĩa');

    const copperBeforeChest = ws.role.copper;
    assert.equal(chat.handle(ws, '/truyna moruong'), true);
    assert.equal(ws.role.inventory.slots.some((it) => it.id === 912703), false, 'chest consumed on open');
    assert.ok(ws.role.copper > copperBeforeChest, 'chest awarded copper');
    assert.equal(ws.role.bounty.chivalry, 660, 'chest awarded +30 Điểm Hiệp Nghĩa');

    // 4. Exchange Offer #6 (600 Hiệp Nghĩa -> Thần Binh Hồng Hoang Trấn Phái đúng môn phái Minh Giáo party=6, Bậc 450 vì Lv 340 >= 320!)
    assert.equal(chat.handle(ws, '/truyna doiqua thanbinh'), true);
    assert.equal(ws.role.bounty.chivalry, 60);
    const mgLadder = sectBalance.DIVINE_WEAPONS_BY_SECT.get(6);
    const expectedDivine450 = mgLadder[2]; // Bậc 450 Hồng Hoang Chí Tôn Minh Giáo
    const grantedWeapon = ws.role.inventory.slots.find((it) => it.id === expectedDivine450.id);
    assert.ok(grantedWeapon, `received Minh Giáo 450 Divine Weapon ${expectedDivine450.name} (${expectedDivine450.id})`);
    assert.ok(Array.isArray(grantedWeapon.hidden) && grantedWeapon.hidden.length > 0, 'Divine Weapon initialized with presetHidden stats');
    assert.ok(ws.role.inventory.slots.some((it) => it.id === 912403), 'also received Hồng Hoang Đúc Hồn Thạch (912403)');
  } finally {
    g.bounty.close();
    g.domainBosses?.close?.();
    g.worldEvents?.close?.();
    g.effects?.close?.();
    g.jump?.close?.();
  }
});
