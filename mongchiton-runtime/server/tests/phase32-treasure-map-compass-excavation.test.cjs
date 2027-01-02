// Phase 32 — Kiểm định hệ thống Tầm Bảo Đồ & La Bàn Khai Quật Kho Báu Cổ ([ITEM-EVENT]):
//   1. Định nghĩa động S240/S1442 & icon có thật 0 lỗi 404 cho 912201..912203.
//   2. Kiểm toán định vị tọa độ trên toàn bộ 26 bản đồ mở rộng (20301..20326) 100% đi được (!solid(x,y)).
//   3. Luồng C260 trong túi: mở Tầm Bảo Đồ định vị -> chỉ hướng La Bàn khi đứng xa -> dùng La Bàn bay thẳng
//      tới huyệt kho báu -> khai quật cả 3 kỳ ngộ (Rương Cổ Vật Hoàng Kim, Bảo Thạch Cấp 7–10, BOSS Thủ Bảo Nhân)
//      + mở Rương Cổ Vật nhận Đồ Cổ & lệnh /tambao.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { World } = require('../src/world/world.cjs');
const { Writer } = require('../src/network/codec.cjs');
const { CollisionMaps } = require('../src/map/collision.cjs');
const wire = require('../src/data/item-def-wire.cjs');
const itemAssets = require('../src/data/items.cjs');
const createInventory = require('../src/gameplay/inventory.cjs');
const createChatCommands = require('../src/gameplay/chat-commands.cjs');
const TreasureHunt = require('../src/gameplay/treasure-hunt.cjs');

const ROOT = path.resolve(__dirname, '../..');
const H5 = path.join(ROOT, 'client/cdn-mct.tepaylink.vn/h5');
const EXTRA_SCENES_DIR = path.resolve(__dirname, '../data/extra-scenes');

function loadAll26ExpansionScenes() {
  const scenes = new Map();
  const base20002 = require('../../resolved-data/scene/20002.json');
  scenes.set(20002, base20002);
  for (let id = 20301; id <= 20326; id++) {
    const doc = JSON.parse(fs.readFileSync(path.join(EXTRA_SCENES_DIR, `${id}.json`), 'utf8'));
    scenes.set(id, doc);
  }
  return scenes;
}

const SHARED_SCENES = loadAll26ExpansionScenes();
const SHARED_COLLISION = new CollisionMaps(
  SHARED_SCENES,
  path.join(ROOT, 'resolved-data/map'),
  [path.join(ROOT, 'resolved-data/map-29ee050459b0')].filter((d) => fs.existsSync(d)),
);

function createHarness() {
  const packets = [];
  const world = new World({ enter: () => {}, leave: () => {} });
  const ws = {
    ready: true,
    isLocal: true,
    role: {
      id: 320001,
      name: 'KhảoCổĐạiHiệp',
      party: 3,
      sex: 1,
      head: 11,
      level: 280,
      scene: 20002,
      x: 70,
      y: 72,
      copper: 10_000_000,
      wallet: { gold: 1000, locked: 500 },
      zhenqi: { now: 100_000, max: 1_000_000 },
      known: { 88001: { level: 15, slot: 0 } },
      inventory: { pages: 4, slots: [] },
    },
  };
  const clients = new Set([ws]);
  const send = (peer, id, fn) => {
    const w = new Writer();
    fn(w);
    packets.push({ peer, id, b: w.bytes() });
  };
  const transfer = (peer, targetScene) => {
    if (!SHARED_SCENES.has(targetScene)) return false;
    peer.role.scene = targetScene;
    if (peer.entity) {
      world.remove(peer.entity);
      peer.entity.scene = targetScene;
      peer.entity.place = targetScene;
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
  });
  game.init(ws.role);
  ws.entity = { id: ws.role.id, scene: 20002, place: 20002, x: 70, y: 72, peer: ws };
  world.add(ws.entity);
  const chat = createChatCommands({
    send,
    clients,
    scenes: SHARED_SCENES,
    collision: SHARED_COLLISION,
    gameplay: game,
    transfer,
    save: () => {},
  });
  return { packets, world, ws, game, chat };
}

test('Phase 32.1: Vật phẩm Tầm Bảo Đồ (912201), La Bàn Khai Quật (912202) & Rương Cổ Vật (912203) chuẩn S240/S1442 và 260 mẫu định vị trên 26 map 20301..20326 đạt 0 va chạm', () => {
  assert.equal(TreasureHunt.EXPANSION_MAP_IDS.length, 26, 'đúng 26 bản đồ mở rộng 20301..20326');
  assert.equal(TreasureHunt.EXPANSION_MAP_IDS[0], 20301);
  assert.equal(TreasureHunt.EXPANSION_MAP_IDS[25], 20326);

  const defById = new Map(createInventory.itemDefinitions.map((d) => [d.id, d]));
  for (const row of TreasureHunt.ITEMS) {
    const d = defById.get(row.id);
    assert.ok(d, `thiếu định nghĩa #${row.id}`);
    const sm = itemAssets.resolveIconSmall(d);
    const bg = itemAssets.resolveIconBig(d);
    assert.equal(fs.existsSync(path.join(H5, `res/data/ico_jpg/icon_${sm}.jpg`)), true, `icon_${sm}.jpg`);
    assert.equal(fs.existsSync(path.join(H5, `res/data/ico_big/ico${bg}.png`)), true, `ico${bg}.png`);
  }

  // Kiểm tra round-trip C1663 -> S240 + S1442
  const out = [];
  const inv = createInventory({
    send: (_, id, fn) => { const w = new Writer(); fn(w); out.push({ id, b: w.bytes() }); },
    save() {},
  });
  inv.handle({ role: {} }, 1663, wire.defAsk([912201, 912202, 912203]));
  const parsed = wire.parseDefs(out.find((p) => p.id === 240).b);
  assert.deepEqual(parsed.map((x) => x.id), [912201, 912202, 912203]);
  assert.ok(out.some((p) => p.id === 1442), 'phát kèm gói màu phẩm chất S1442');

  // Kiểm toán 10 mẫu tọa độ × 26 bản đồ = 260 tọa độ: 100% nằm trên ô đi được (!grid.solid(x, y))
  let seed = 17;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  for (const sceneId of TreasureHunt.EXPANSION_MAP_IDS) {
    const grid = SHARED_COLLISION.maps.get(sceneId);
    assert.ok(grid, `có lưới VMAP cho bản đồ ${sceneId}`);
    for (let k = 0; k < 10; k++) {
      const pt = TreasureHunt.pickWalkableSpotOnScene(sceneId, SHARED_SCENES, SHARED_COLLISION, rng);
      assert.equal(grid.solid(pt.x, pt.y), false, `tọa độ tầm bảo (${pt.x}:${pt.y}) trên map ${sceneId} không được chạm vật cản`);
    }
  }
});

test('Phase 32.2: Luồng C260 mở Tầm Bảo Đồ, chỉ hướng 8 phương, La Bàn bay thẳng & khai quật đủ 3 kỳ ngộ (Rương Cổ Vật · Bảo Thạch 7–10 · BOSS Thủ Bảo Nhân)', () => {
  const { ws, game, chat, packets } = createHarness();
  try {
    const r = ws.role;
    const bagCnt = (id) => r.inventory.slots.filter((it) => it.slot >= 100 && it.id === id).reduce((n, it) => n + it.count, 0);
    const useBagItemC260 = (itemId) => {
      const slotIt = r.inventory.slots.find((it) => it.slot >= 100 && it.id === itemId && it.count > 0);
      assert.ok(slotIt, `có vật phẩm #${itemId} trong túi`);
      const buf = new Writer().i32(itemId).i16(slotIt.slot).i32(1).bytes();
      game.handle(ws, 260, buf);
    };

    // 1. Nhận Hành Trang Tầm Bảo Ngày qua /tambao nhan (+3 Tầm Bảo Đồ 912201 + 1 La Bàn 912202)
    assert.equal(chat.handle(ws, '/tambao nhan', true), true);
    assert.equal(bagCnt(912201), 3);
    assert.equal(bagCnt(912202), 1);
    // Nhận lần 2 cùng ngày bị chặn
    assert.equal(game.treasureHunt.claimDailyExplorerPack(ws).already, true);
    game.inventory.grant(r, 912202, 2); // thêm 2 La Bàn để test trọn 3 lượt

    // 2. Nhấp đúp C260 mở Tầm Bảo Đồ lần 1 -> định vị tọa độ trên 20301..20326, KHÔNG mất bản đồ
    useBagItemC260(912201);
    assert.equal(bagCnt(912201), 3, 'mở định vị chưa tiêu hao Tầm Bảo Đồ');
    const t1 = r.treasureHunt.active;
    assert.ok(t1 && t1.scene >= 20301 && t1.scene <= 20326, `định vị trên 20301..20326 (got ${t1?.scene})`);
    assert.equal(SHARED_COLLISION.maps.get(t1.scene).solid(t1.x, t1.y), false);

    // 3. Mở lại Tầm Bảo Đồ khi đang ở Tương Dương (khác bản đồ) -> báo hướng dẫn, KHÔNG mất bản đồ
    packets.length = 0;
    useBagItemC260(912201);
    assert.equal(bagCnt(912201), 3);
    assert.ok(r.treasureHunt.active);

    // 4. Nhấp đúp C260 dùng La Bàn Khai Quật (912202) -> tiêu hao 1 La Bàn, bay thẳng S102 tới (t1.scene, t1.x, t1.y) + Long Mạch Cát Tường
    packets.length = 0;
    useBagItemC260(912202);
    assert.equal(bagCnt(912202), 2);
    assert.equal(r.scene, t1.scene);
    assert.equal(r.x, t1.x);
    assert.equal(r.y, t1.y);
    assert.equal(r.treasureHunt.active.lucky, true);
    assert.ok(packets.some((p) => p.id === 102), 'phát gói dịch chuyển S102');

    // 5. Kỳ ngộ A: Khai quật Rương Cổ Vật Hoàng Kim (912203) & nhấp đúp mở rương nhận Đồ Cổ + Bảo Thạch 7–10
    const mapSlot1 = r.inventory.slots.find((it) => it.slot >= 100 && it.id === 912201);
    const resChest = game.treasureHunt.excavate(ws, mapSlot1, { forcedOutcome: 'chest' });
    assert.equal(resChest.ok, true);
    assert.equal(resChest.outcome, 'chest');
    assert.equal(r.treasureHunt.active, null);
    assert.equal(bagCnt(912201), 2);
    assert.equal(bagCnt(912203), 2, 'Long Mạch Cát Tường nhân đôi Rương Cổ Vật');

    const zhenqiBefore = r.zhenqi.now;
    useBagItemC260(912203);
    assert.equal(bagCnt(912203), 1);
    assert.ok(r.zhenqi.now > zhenqiBefore, 'mở Rương Cổ Vật nhận Chân Khí');
    const hasCurio = r.inventory.slots.some((it) => it.slot >= 100 && it.id >= 20041 && it.id <= 20240);
    assert.equal(hasCurio, true, 'mở Rương Cổ Vật nhận Đồ Cổ thật (20041..20240)');

    // 6. Kỳ ngộ B: Mở Tầm Bảo Đồ thứ 2 -> test kim chỉ hướng 8 phương khi cách 15 ô -> bước lại gần khai quật Bảo Thạch Cấp 7–10
    useBagItemC260(912201);
    const t2 = r.treasureHunt.active;
    r.scene = t2.scene;
    r.x = Math.min(SHARED_SCENES.get(t2.scene).w - 8, t2.x + 15);
    r.y = t2.y;
    if ( Math.abs(r.x - t2.x) <= 6 ) r.x = Math.max(8, t2.x - 15);
    const guide = game.treasureHunt.excavate(ws, null);
    assert.equal(guide.ok, false);
    assert.equal(guide.action, 'guidance');

    r.x = t2.x + 2;
    r.y = t2.y - 1;
    const resGem = game.treasureHunt.excavate(ws, null, { forcedOutcome: 'gem' });
    assert.equal(resGem.ok, true);
    assert.equal(resGem.outcome, 'gem');
    assert.equal(TreasureHunt.TIER_7_10_GEMS.includes(resGem.gemId), true, `nhận Bảo Thạch Cấp 7–10 (#${resGem.gemId})`);
    assert.ok(bagCnt(resGem.gemId) >= 1);

    // 7. Kỳ ngộ C: Mở Tầm Bảo Đồ thứ 3 -> dùng /tambao bay -> khai quật đánh thức BOSS 【Thủ Bảo Nhân】 & hạ BOSS nhận quà!
    assert.equal(chat.handle(ws, '/tambao mo', true), true);
    assert.equal(chat.handle(ws, '/tambao bay', true), true);
    const resBoss = game.treasureHunt.excavate(ws, null, { forcedOutcome: 'boss' });
    assert.equal(resBoss.ok, true);
    assert.equal(resBoss.outcome, 'boss');
    assert.ok(resBoss.boss && resBoss.boss.isBoss, 'triệu hồi BOSS Thủ Bảo Nhân sống');
    assert.match(resBoss.boss.name, /Thủ Bảo Nhân/);
    assert.equal(
      SHARED_COLLISION.maps.get(resBoss.target.scene).solid(resBoss.boss.x, resBoss.boss.y),
      false,
      'BOSS Thủ Bảo Nhân đứng trên ô không vật cản',
    );
    assert.ok(
      game.worldEvents.status().goldenBosses.some((b) => b.id === resBoss.boss.id),
      'BOSS Thủ Bảo Nhân hiển thị trên radar goldenBosses',
    );

    const lockedBeforeKill = r.wallet.locked;
    assert.equal(game.worldEvents.killed(resBoss.boss, r.id), true);
    assert.ok(r.wallet.locked >= lockedBeforeKill + 600, 'hạ BOSS Thủ Bảo Nhân nhận thưởng TP Khóa & bảo vật');
  } finally {
    game.worldEvents.clearGoldenBosses();
    game.effects.close();
    game.jump.close();
  }
});
