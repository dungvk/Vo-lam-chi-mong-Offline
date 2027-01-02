// Phase 33 — Kiểm định hệ thống Kỳ Ngộ Địa Hình · Kiếm Bia Trấn Phái, Linh Tuyền Cổ & Thử Thách Tâm Ma ([MAP-REALM]):
//   1. Toàn bộ 26 bản đồ mở rộng (20301..20326) + 2 bí cảnh (20327..20328) đều có đủ điểm tương tác Kiếm Bia & Linh Tuyền
//      nằm 100% ngoài ô vật cản (!solid(x,y)), dùng model .tse & icon buff có thật (0 lỗi 404), không can thiệp NPC thương nhân.
//   2. Luồng tương tác C300 -> S320 (hàm 1067 & 1068) -> C1246 NpcClaim tại Kiếm Bia & Linh Tuyền:
//      nhận Chân Khí Đột Phá (+35% Đồng Nguyên Thánh Địa môn phái), cộng dồn Buff Võ Học (90101 + 90102) trực tiếp vào stats(),
//      hồi đầy 100% HP/MP/Thể Lực tại Linh Tuyền, khóa hồi linh khí 5 phút/điểm và KHÔNG bật nhầm cửa sổ Nhận Quà S1260.
//   3. Khai mở Thử Thách Tâm Ma Tại Chỗ (C1246 func 1068 & /kyngo tamma): triệu hồi BOSS 【Tâm Ma Kiếp】 ngay cạnh bia trên ô đi được,
//      chống triệu hồi trùng, hạ gục nhận Chân Khí + chiến lợi phẩm đột phá và chứng đạo Buff 【Tâm Ma Đốn Ngộ】 (90103).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const { World } = require('../src/world/world.cjs');
const { Writer } = require('../src/network/codec.cjs');
const { CollisionMaps } = require('../src/map/collision.cjs');
const { parseMenu } = require('../src/data/npc-menu-wire.cjs');
const npcMenus = require('../src/data/npc-menus.cjs');
const extraMaps = require('../src/gameplay/extra-maps.cjs');
const createChatCommands = require('../src/gameplay/chat-commands.cjs');
const resenc = require('../src/assets/resenc.cjs');

const ROOT = path.resolve(__dirname, '../..');
const H5 = path.join(ROOT, 'client/cdn-mct.tepaylink.vn/h5');
const EXTRA_SCENES_DIR = path.resolve(__dirname, '../data/extra-scenes');

function resAssetFileName(key, logicalPath) {
  const name = String(logicalPath).replace(/\\/g, '/').toLowerCase();
  const h = crypto
    .createHash('sha256')
    .update(Buffer.concat([Buffer.from(key.raw), Buffer.from('n'), Buffer.from(name)]))
    .digest()
    .subarray(0, 16)
    .toString('hex');
  return `rese/${key.gen}/${h.slice(0, 2)}/${h.slice(2)}.vres`;
}

function loadExpansionScenes() {
  const scenes = new Map();
  scenes.set(20002, require('../../resolved-data/scene/20002.json'));
  for (let id = 20301; id <= 20328; id++) {
    const doc = JSON.parse(fs.readFileSync(path.join(EXTRA_SCENES_DIR, `${id}.json`), 'utf8'));
    scenes.set(id, doc);
  }
  return scenes;
}

const SHARED_SCENES = loadExpansionScenes();
const SHARED_COLLISION = new CollisionMaps(
  SHARED_SCENES,
  path.join(ROOT, 'resolved-data/map'),
  [path.join(ROOT, 'resolved-data/map-29ee050459b0')].filter((d) => fs.existsSync(d)),
);

function createHarness({ party = 5, scene = 20301 } = {}) {
  let clock = 1_780_000_000_000;
  const packets = [];
  const world = new World({ enter: () => {}, leave: () => {} });
  const sc0 = SHARED_SCENES.get(scene);
  const x0 = sc0?.npcs?.[0]?.x || 70;
  const y0 = sc0?.npcs?.[0]?.y || 72;
  const ws = {
    ready: true,
    isLocal: true,
    role: {
      id: 330001,
      name: 'KiếmĐạoKỳNhân',
      party,
      sex: party === 5 || party === 3 ? 2 : 1,
      head: 12,
      level: 240,
      reincarnation: 3,
      scene,
      x: x0,
      y: y0,
      copper: 8_000_000,
      wallet: { gold: 500, locked: 200 },
      zhenqi: { now: 50_000, max: 1_000_000 },
      known: {},
      inventory: { pages: 4, slots: [] },
    },
  };
  const clients = new Set([ws]);
  const send = (peer, id, fn) => {
    const w = new Writer();
    fn(w);
    packets.push({ peer, id, b: w.bytes() });
  };
  const transfer = (peer, targetScene, tx, ty) => {
    if (!SHARED_SCENES.has(targetScene)) return false;
    peer.role.scene = targetScene;
    if (Number.isFinite(tx) && Number.isFinite(ty)) {
      peer.role.x = tx;
      peer.role.y = ty;
    }
    if (peer.entity) {
      world.remove(peer.entity);
      peer.entity.scene = targetScene;
      peer.entity.place = targetScene;
      peer.entity.x = peer.role.x;
      peer.entity.y = peer.role.y;
      world.add(peer.entity);
    }
    return true;
  };
  const game = require('../src/gameplay/gameplay.cjs')({
    send,
    save: () => {},
    world,
    clients,
    scenes: SHARED_SCENES,
    collision: SHARED_COLLISION,
    transfer,
    enableSystemEvents: true,
    now: () => clock,
  });
  game.init(ws.role);
  ws.entity = { id: ws.role.id, scene, place: scene, x: x0, y: y0, peer: ws };
  world.add(ws.entity);
  const chat = createChatCommands({
    send,
    clients,
    scenes: SHARED_SCENES,
    collision: SHARED_COLLISION,
    gameplay: game,
    transfer,
    save: () => {},
    now: () => clock,
  });
  return {
    packets,
    world,
    ws,
    game,
    chat,
    advanceMs: (ms) => {
      clock += ms;
    },
  };
}

test('Phase 33.1: Toàn bộ 26 bản đồ mở rộng (20301..20326) & 2 bí cảnh (20327..20328) có đủ Kiếm Bia + Linh Tuyền trên ô đi được và 0 lỗi 404 model/icon', () => {
  const key = resenc.loadKey(path.resolve(__dirname, '../config/resources.json'));
  for (const buffIcon of Object.values(extraMaps.TERRAIN_BUFF_ICONS)) {
    assert.equal(
      fs.existsSync(path.join(H5, `res/data/ico_jpg/icon_${buffIcon}.jpg`)),
      true,
      `icon_${buffIcon}.jpg phải tồn tại trên đĩa`,
    );
  }

  for (let sceneId = 20301; sceneId <= 20328; sceneId++) {
    const sc = SHARED_SCENES.get(sceneId);
    const grid = SHARED_COLLISION.maps.get(sceneId);
    const encSpec = extraMaps.getTerrainEncounterSpec(sceneId);
    assert.ok(encSpec && encSpec.baseZhenqi >= 18_000, `spec kỳ ngộ cho map ${sceneId}`);

    const encounters = extraMaps.listSceneEncounterNpcs(sc);
    const hasKiemBia = encounters.some((e) => e.kind === 'kiembia');
    const hasLinhTuyen = encounters.some((e) => e.kind === 'linhtuyen');
    assert.equal(hasKiemBia, true, `map ${sceneId} (${sc.name}) phải có Kiếm Bia`);
    assert.equal(hasLinhTuyen, true, `map ${sceneId} (${sc.name}) phải có Linh Tuyền Cổ`);

    for (const e of encounters) {
      assert.equal(grid.solid(e.x, e.y), false, `map ${sceneId} kỳ ngộ ${e.name} (${e.x},${e.y}) không chạm vật cản`);
      const npcDoc = sc.npcs.find((n) => n.id === e.npcId);
      const rows = npcMenus.terrainEncounterRows(npcDoc, sceneId);
      assert.equal(rows.length, 2, `NPC kỳ ngộ ${e.npcId} có đủ 2 dòng S320`);
      assert.equal(rows[0].id, 1067);
      assert.equal(rows[1].id, 1068);
      const modelVres = resAssetFileName(key, `data/avatar/clothes/mid${npcDoc.model}.tse`);
      assert.equal(fs.existsSync(path.join(H5, modelVres)), true, `model mid${npcDoc.model}.tse tồn tại`);
    }

    // NPC thương nhân (Thợ Rèn / Gấm Vóc / Tạp Hóa) tuyệt đối không bị chèn dòng kỳ ngộ
    for (const shopNpc of sc.npcs.filter((n) => ['Thợ Rèn', 'Gấm Vóc', 'Tạp Hóa'].includes(n.nickname))) {
      assert.deepEqual(npcMenus.terrainEncounterRows(shopNpc, sceneId), []);
    }
  }
});

test('Phase 33.2: Tương tác C300 -> S320 & C1246(1067) tại Kiếm Bia và Linh Tuyền cộng dồn Buff Võ Học Đồng Nguyên Thánh Địa & Chân Khí Đột Phá', () => {
  const { packets, ws, game, advanceMs } = createHarness({ party: 5, scene: 20301 });
  const sc = SHARED_SCENES.get(20301);
  const kiemBia = sc.npcs.find((n) => n.id === 95001);
  const linhTuyen = sc.npcs.find((n) => n.id === 95101);
  assert.ok(kiemBia && linhTuyen, '20301 có đủ Kiếm Bia (95001) & Linh Tuyền (95101)');

  // 1. Đứng cạnh Kiếm Bia mở hội thoại C300 -> nhận S320 có hàm 1067 & 1068
  ws.role.x = kiemBia.x;
  ws.role.y = kiemBia.y;
  packets.length = 0;
  assert.equal(game.handle(ws, 300, new Writer().i32(kiemBia.id).bytes()), true);
  const s320 = packets.find((p) => p.id === 320);
  assert.ok(s320, 'phải trả về gói S320 Menu');
  const parsedMenu = parseMenu(s320.b);
  assert.ok(parsedMenu.funcs.some((f) => f.id === 1067 && f.name.includes('Kiếm Bia')));
  assert.ok(parsedMenu.funcs.some((f) => f.id === 1068 && f.name.includes('Tâm Ma')));

  // 2. Bấm dòng 1067 (C1246 NpcClaim) -> nhận Buff Kiếm Bia + Đồng Nguyên Bạch Đà (+35% Chân Khí, +19% Công), KHÔNG mở S1260
  const baseStats = { ...game.stats(ws.role) };
  const zqBefore = ws.role.zhenqi.now;
  const lockedBefore = ws.role.wallet.locked;
  packets.length = 0;
  assert.equal(game.handle(ws, 1246, new Writer().i32(kiemBia.id).i32(1067).bytes()), true);
  assert.equal(packets.some((p) => p.id === 1260), false, 'không được bật bảng Nhận Quà S1260 khi tương tác Kiếm Bia');
  assert.equal(packets.some((p) => p.id === 611), true, 'phải phát S611 hiển thị icon Buff trên HUD');
  assert.equal(packets.some((p) => p.id === 117), true, 'phải phát S117 hiệu ứng đột phá kim quang');

  const afterKiemBia = { ...game.stats(ws.role) };
  assert.ok(ws.role.zhenqi.now - zqBefore >= 24_000, 'Bạch Đà tại Thánh Địa 20301 nhận +35% Chân Khí Đột Phá');
  assert.ok(ws.role.wallet.locked > lockedBefore, 'nhận thêm TP Khóa');
  assert.ok(afterKiemBia.atk > baseStats.atk, 'Công kích tăng thực tế nhờ Kiếm Bia Võ Học');
  assert.ok(afterKiemBia.crit >= baseStats.crit + 400, 'Bạo kích tăng mạnh nhờ Đồng Nguyên Thánh Địa');

  // Bấm lại ngay lập tức bị chặn bởi thời gian ngưng tụ linh khí 5 phút
  const zqMid = ws.role.zhenqi.now;
  game.handle(ws, 1246, new Writer().i32(kiemBia.id).i32(1067).bytes());
  assert.equal(ws.role.zhenqi.now, zqMid, 'chặn nhận trùng trong thời gian hồi linh khí 5 phút');

  // 3. Bước sang Linh Tuyền Cổ (95101) trên cùng bản đồ -> cộng dồn thêm Buff Linh Tuyền Tẩy Tủy + hồi 100% HP/MP
  ws.role.combat.hp = 500;
  ws.role.combat.mp = 100;
  ws.role.x = linhTuyen.x;
  ws.role.y = linhTuyen.y;
  game.handle(ws, 1246, new Writer().i32(linhTuyen.id).i32(1067).bytes());
  const afterBoth = { ...game.stats(ws.role) };
  assert.ok(afterBoth.hp > afterKiemBia.hp && afterBoth.def > afterKiemBia.def, 'cộng dồn cả 2 Buff Kiếm Bia + Linh Tuyền');
  assert.equal(ws.role.combat.hp, afterBoth.hp, 'Linh Tuyền hồi đầy 100% Sinh Lực tối đa mới');
  assert.equal(ws.role.combat.mp, afterBoth.mp, 'Linh Tuyền hồi đầy 100% Nội Lực tối đa mới');

  // Sau 5 phút linh khí hồi phục -> tham ngộ lại thành công
  advanceMs(extraMaps.TERRAIN_COOLDOWN_MS + 1000);
  const zqBefore2 = ws.role.zhenqi.now;
  game.handle(ws, 1246, new Writer().i32(linhTuyen.id).i32(1067).bytes());
  assert.ok(ws.role.zhenqi.now > zqBefore2, 'sau 5 phút có thể tiếp tục tắm Linh Tuyền');
});

test('Phase 33.3: Khai mở Thử Thách Tâm Ma (C1246 func 1068) & bộ lệnh /kyngo bay · linhngo · tamma chứng đạo Tâm Ma Đốn Ngộ', () => {
  const { packets, ws, game, chat } = createHarness({ party: 1, scene: 20002 });

  // 1. Đứng ở Tương Dương gõ `/kyngo bay` -> tự động bay tới Kiếm Bia Thánh Địa Thiếu Lâm (20303)
  assert.equal(chat.handle(ws, '/kyngo bay'), true);
  assert.equal(ws.role.scene, 20303, 'đệ tử Thiếu Lâm được đưa thẳng tới Thánh Địa Đạt Ma Viện (20303)');
  const grid20303 = SHARED_COLLISION.maps.get(20303);
  assert.equal(grid20303.solid(ws.role.x, ws.role.y), false, 'điểm đáp cạnh Kiếm Bia 100% không chạm vật cản');

  // 2. Gõ `/kyngo bay 20326` -> bay tới Hỗn Độn Khai Thiên (20326) và lĩnh ngộ Chân Khí đỉnh phong
  assert.equal(chat.handle(ws, '/kyngo bay 20326'), true);
  assert.equal(ws.role.scene, 20326);
  const zqBefore = ws.role.zhenqi.now;
  assert.equal(chat.handle(ws, '/kyngo linhngo'), true);
  assert.ok(ws.role.zhenqi.now - zqBefore >= 120_000, 'map đỉnh phong 20326 ban thưởng >= 120.000 Chân Khí Đột Phá');

  const statsBeforeDemon = { ...game.stats(ws.role) };

  // 3. Mở Thử Thách Tâm Ma qua C1246(npcId, 1068) tại NPC đứng gần trên 20326
  const nearest = game.terrainEncounter.findNearestShrine(ws.role);
  assert.ok(nearest && nearest.dist <= 4);
  packets.length = 0;
  assert.equal(game.handle(ws, 1246, new Writer().i32(nearest.npcId).i32(1068).bytes()), true);
  assert.equal(packets.some((p) => p.id === 1260), false, 'không bật S1260 khi mở Thử Thách Tâm Ma');

  const bosses = game.worldEvents.status().goldenBosses;
  const demonInfo = bosses.find((b) => b.name.includes('【Tâm Ma Kiếp】'));
  assert.ok(demonInfo, 'BOSS 【Tâm Ma Kiếp】 xuất hiện trong danh sách BOSS thực chiến');
  const grid20326 = SHARED_COLLISION.maps.get(20326);
  assert.equal(grid20326.solid(demonInfo.x, demonInfo.y), false, 'BOSS Tâm Ma đứng trên ô đi được (!solid)');

  // Gọi trùng khi chưa diệt Tâm Ma sẽ trả về con đang sống chứ không nhân bản
  const dup = game.terrainEncounter.startHeartDemonTrial(ws);
  assert.equal(dup.alreadyActive, true);
  assert.equal(dup.actor.id, demonInfo.id);

  // 4. Kết liễu BOSS Tâm Ma -> nhận Chân Khí lớn, vật phẩm đột phá & kích hoạt Buff 【Tâm Ma Đốn Ngộ】 (90103)
  const zqPreKill = ws.role.zhenqi.now;
  dup.actor.hp = 0;
  assert.equal(game.worldEvents.killed(dup.actor, ws.role.id), true);

  const statsAfterDemon = { ...game.stats(ws.role) };
  assert.ok(ws.role.zhenqi.now - zqPreKill >= 180_000, 'trảm Tâm Ma tại 20326 nhận lượng lớn Chân Khí Đột Phá');
  assert.ok(ws.role.combat.buffs[extraMaps.TERRAIN_BUFF_IDS.TAM_MA_DON_NGO], 'kích hoạt Buff Tâm Ma Đốn Ngộ (90103)');
  assert.ok(statsAfterDemon.atk > statsBeforeDemon.atk && statsAfterDemon.crit > statsBeforeDemon.crit, 'chỉ số tăng vọt sau khi chứng đạo Tâm Ma');
  assert.equal(ws.role.terrainEncounters.heartDemonsSlain, 1);
  assert.ok(ws.role.inventory.slots.some((it) => it.id === 1231), 'rơi Hỗn Nguyên Đơn (1231) vào túi');

  // 5. Gõ `/kyngo` kiểm tra bảng trạng thái tổng hợp
  packets.length = 0;
  assert.equal(chat.handle(ws, '/kyngo'), true);
  assert.equal(packets.some((p) => p.id === 108), true);
});
