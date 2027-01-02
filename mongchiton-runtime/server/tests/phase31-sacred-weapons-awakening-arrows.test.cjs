// Phase 31 — Mở rộng chiều sâu Ám Khí (780), Cung Tiễn (784) & Ống Tiêu (788):
//   1. Thức Tỉnh Thần Khí 3 tầng: Khổng Tước Linh (Ám Khí cấp 7), Hậu Nghệ Thần Cung (Cung bậc 7–8),
//      Bích Ngọc Linh Tiêu (Ống Tiêu bậc 6–7) — cộng thẳng chỉ số vào stats(), khuếch đại sát thương proc
//      & kháng tiễn thuật.
//   2. Chế tạo & nạp Mũi Tên Đặc Chế (Băng Tiễn 31304 · Hỏa Tiễn 31305 · Độc Tiễn 31306) kèm thực chiến
//      bắn tiễn S793 + S109 + hiệu ứng làm chậm / thiêu đốt AoE / trúng độc.
//   3. Rớt Bí Kíp Tiễn Thuật (57001..57007), Đá Mở Khóa Ám Khí (9654), Long Thú Cân Thần (9393),
//      Thăng Đoạn Thạch (9142) từ BOSS cấp cao & lệnh tiện ích /binhkhi.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { World } = require('../src/world/world.cjs');
const { Writer } = require('../src/network/codec.cjs');
const { readAttack } = require('../src/combat/attack-packet.cjs');
const createWeapon = require('../src/gameplay/weapon.cjs');
const createInventory = require('../src/gameplay/inventory.cjs');
const createChatCommands = require('../src/gameplay/chat-commands.cjs');
const itemAssets = require('../src/data/items.cjs');

const ROOT = path.resolve(__dirname, '../..');
const H5 = path.join(ROOT, 'client/cdn-mct.tepaylink.vn/h5');

function createHarness() {
  const packets = [];
  const world = new World({ enter: () => {}, leave: () => {} });
  const ws = {
    ready: true,
    isLocal: true,
    role: {
      id: 310001,
      name: 'ThầnTiễnĐạiHiệp',
      party: 2,
      sex: 0,
      head: 10,
      level: 260,
      scene: 20001,
      x: 90,
      y: 94,
      copper: 50_000_000,
      zhenqi: { now: 800_000, max: 1_000_000 },
      known: { 88001: { level: 15, slot: 0 } },
      inventory: { pages: 3, slots: [] },
    },
  };
  const clients = new Set([ws]);
  const send = (peer, id, fn) => {
    const w = new Writer();
    fn(w);
    packets.push({ peer, id, b: w.bytes() });
  };
  const game = require('../src/gameplay/gameplay.cjs')({
    send,
    save: () => {},
    world,
    clients,
  });
  game.init(ws.role);
  ws.entity = { id: ws.role.id, scene: 20001, x: 90, y: 94, peer: ws };
  world.add(ws.entity);
  const chat = createChatCommands({
    send,
    clients,
    scenes: new Map([[20001, { id: 20001, name: 'Chung Nam Sơn 2', w: 160, h: 160 }]]),
    collision: { solid: () => false },
    gameplay: game,
    save: () => {},
  });
  return { packets, world, ws, game, chat };
}

test('Phase 31.1: Thức Tỉnh 3 tầng Khổng Tước Linh, Hậu Nghệ Thần Cung & Bích Ngọc Linh Tiêu cộng chỉ số thực vào stats() và tăng kháng tiễn', () => {
  const { ws, game, chat, packets } = createHarness();
  try {
    const r = ws.role;
    // Chưa đạt bậc cao: từ chối thức tỉnh an toàn
    game.weapon.grant(r, 'hidden', 12);
    game.weapon.grant(r, 'bow', 4);
    game.weapon.grant(r, 'xiao', 12);
    assert.equal(game.weapon.awaken(ws, 'amkhi').ok, false);
    assert.equal(game.weapon.awaken(ws, 'cung').ok, false);
    assert.equal(game.weapon.awaken(ws, 'tieu').ok, false);

    // Đạt Khổng Tước Linh (id 28, grade 7), Hậu Nghệ Thần Cung (id 8), Bạch Kim Trường Tiêu (id 28, grade 7)
    game.weapon.grant(r, 'hidden', 28);
    game.weapon.grant(r, 'bow', 8);
    game.weapon.grant(r, 'xiao', 28);
    r.weapon.hidden.use = true;
    r.weapon.bow.use = true;
    r.weapon.xiao.use = true;
    game.invalidateRoleCache?.(r);
    const baseStats = { ...game.stats(r) };

    // Cấp đủ nguyên liệu Thức Tỉnh cả 3 hệ lên Tầng 3
    game.inventory.grant(r, 9654, 10); // Đá Mở Khóa Ám Khí
    game.inventory.grant(r, 9107, 10); // Bia Thần Kỳ
    game.inventory.grant(r, 9393, 10); // Long Thú Cân (Thần)
    game.inventory.grant(r, 9298, 20); // Nguyên liệu cao cấp
    game.inventory.grant(r, 9142, 40); // Thăng Đoạn Thạch
    game.inventory.grant(r, 9141, 40); // Đá Tăng Tốc-Tiêu

    for (let tier = 1; tier <= 3; tier++) {
      assert.equal(chat.handle(ws, `/binhkhi thuctinh amkhi`, true), true);
      assert.equal(r.weapon.awakening.hidden, tier);
      assert.equal(chat.handle(ws, `/binhkhi thuctinh cung`, true), true);
      assert.equal(r.weapon.awakening.bow, tier);
      assert.equal(chat.handle(ws, `/binhkhi thuctinh tieu`, true), true);
      assert.equal(r.weapon.awakening.xiao, tier);
    }

    // Quá tầng 3: từ chối lịch sự
    assert.equal(game.weapon.awaken(ws, 'amkhi').ok, false);
    assert.equal(r.weapon.hidden.unsealed, true, 'Thức tỉnh Khổng Tước Linh tự động khai mở phong ấn');
    assert.equal(r.weapon.hidden.attr, true, 'Thức tỉnh Khổng Tước Linh tự kích hoạt +1000 công ẩn');

    const awStats = game.stats(r);
    assert.ok(awStats.atk >= baseStats.atk + 1400 + 5800 + 4000, `atk increased (${baseStats.atk} -> ${awStats.atk})`);
    assert.ok(awStats.hp >= baseStats.hp + 12000 + 42000 + 35000, `hp increased (${baseStats.hp} -> ${awStats.hp})`);
    assert.ok(awStats.crit >= baseStats.crit + 450 + 700 + 450, `crit increased (${baseStats.crit} -> ${awStats.crit})`);

    // Kháng tiễn thuật: Bạch Kim Trường Tiêu đoạn 28 (30%) + Bích Ngọc Linh Tiêu Thức Tỉnh III (+14%) = 44%
    const counterRate = game.weapon.counterArrowRate(r);
    assert.equal(Math.round(counterRate * 100), 44);
    r.weapon.bow.books.push(57007); // Bí Kíp Cung Hậu Nghệ (+18% -> 62%)
    assert.equal(Math.round(game.weapon.counterArrowRate(r) * 100), 62);

    // Kiểm tra tổng quan /binhkhi
    packets.length = 0;
    assert.equal(chat.handle(ws, '/binhkhi', true), true);
    const chatTexts = packets.filter((p) => p.id === 108).map((p) => p.b.toString('utf8')).join('\n');
    assert.match(chatTexts, /Khổng Tước Linh/);
    assert.match(chatTexts, /Hậu Nghệ Thần Cung/);
    assert.match(chatTexts, /Tầng 3\/3/);
  } finally {
    game.effects.close();
    game.jump.close();
  }
});

test('Phase 31.2: Chế tạo & nạp Mũi Tên Đặc Chế (Băng / Hỏa / Độc Tiễn) qua /binhkhi + thực chiến S793/S109 đa mục tiêu', () => {
  const { ws, game, chat, world, packets } = createHarness();
  try {
    const r = ws.role;
    game.weapon.grant(r, 'bow', 8); // Hậu Nghệ Thần Cung
    r.weapon.bow.books = [57004, 57005, 57006];

    // Cấp nguyên liệu chế tạo: 6 Liên Châu/Âm Phong thường (31104), 2 Liệt Hỏa Bạc (31205), 4 Nguyên liệu cao cấp (9298) + 10 Long Thú Cân (1227)
    game.inventory.grant(r, 31104, 6);
    game.inventory.grant(r, 31205, 2);
    game.inventory.grant(r, 9298, 4);
    game.inventory.grant(r, 1227, 10);

    assert.equal(chat.handle(ws, '/binhkhi cheten bang 2', true), true);
    assert.equal(chat.handle(ws, '/binhkhi cheten hoa 2', true), true);
    assert.equal(chat.handle(ws, '/binhkhi cheten doc 2', true), true);

    const bagCnt = (id) => r.inventory.slots.filter((it) => it.slot >= 100 && it.id === id).reduce((n, it) => n + it.count, 0);
    assert.equal(bagCnt(31304), 6, 'chế 2 mẻ Băng Tiễn Vàng = 6 mũi');
    assert.equal(bagCnt(31305), 6, 'chế 2 mẻ Hỏa Tiễn Vàng = 6 mũi');
    assert.equal(bagCnt(31306), 6, 'chế 2 mẻ Độc Tiễn Vàng = 6 mũi');

    // Lắp Hỏa Tiễn (31305, AoE 3 mục tiêu + đốt cháy 5005) vào ô 1
    assert.equal(chat.handle(ws, '/binhkhi napten hoa 1', true), true);
    assert.equal(r.weapon.bow.slots[0].item, 31305);
    assert.equal(r.weapon.bow.slots[0].count, 6);
    assert.equal(r.weapon.bow.use, true);

    // Tạo 2 Mộc Nhân / mục tiêu cạnh nhau và đánh chiêu 88001
    game.dummy(ws);
    const actor1 = world.instance(20001).entities.get(500001).actor;
    const actor2 = {
      id: 500002,
      cfgId: 1000,
      name: 'Sơn Tặc Tinh Anh',
      scene: 20001,
      x: 91,
      y: 94,
      hp: 500_000,
      maxHp: 500_000,
      level: 120,
    };
    actor2.entity = { id: actor2.id, scene: 20001, x: 91, y: 94, actor: actor2 };
    world.add(actor2.entity);

    packets.length = 0;
    game.runtime.random = () => 0.01; // đảm bảo kích hoạt cung tiễn
    r.combat.castUntil = 0;
    r.combat.cooldowns = {};
    const castBuf = Buffer.alloc(8);
    castBuf.writeInt32BE(88001, 0);
    castBuf.writeUInt32BE(actor1.id, 4);
    game.handle(ws, 200, castBuf);

    const s793 = packets.find((p) => p.id === 793);
    assert.ok(s793, 'phát gói hiệu ứng bắn cung S793');
    assert.equal(s793.b.readUInt8(0), 3);
    assert.equal(s793.b.readInt32BE(1), 57005, 'S793 mang mã kỹ năng Liệt Hỏa Tiễn 57005');

    const arrowHits = packets
      .filter((p) => p.id === 109)
      .map((p) => readAttack(p.b))
      .filter((a) => a.skill === 57005);
    assert.ok(arrowHits.length >= 1, 'gây sát thương S109 với skill 57005');
    assert.equal(r.weapon.bow.slots[0].count, 5, 'tiêu hao 1 mũi Hỏa Tiễn sau phát bắn');
  } finally {
    game.effects.close();
    game.jump.close();
  }
});

test('Phase 31.3: BOSS cấp cao rơi Bí Kíp Tiễn Thuật (57001..57007), Đá Mở Khóa (9654), Long Thú Cân Thần (9393) & 100% icon tồn tại', () => {
  const defById = new Map(createInventory.itemDefinitions.map((d) => [d.id, d]));
  const seen = new Set();

  for (let i = 0; i < 40; i++) {
    const seed = (i + 0.35) / 40;
    let step = 0;
    const seq = [0.01, seed, 0.5];
    const drops = createWeapon.rollWeaponMasterDrops(
      { id: 1, level: 300, party: 4 },
      { cfgId: 932709, level: 360, isBoss: true, maxHp: 12_000_000 },
      20327,
      () => seq[step++ % seq.length],
    );
    for (const dr of drops) {
      seen.add(dr.itemId);
      const d = defById.get(dr.itemId);
      assert.ok(d, `vật phẩm rơi #${dr.itemId} có định nghĩa S240`);
      const small = itemAssets.resolveIconSmall(d);
      const big = itemAssets.resolveIconBig(d);
      assert.equal(fs.existsSync(path.join(H5, `res/data/ico_jpg/icon_${small}.jpg`)), true, `icon_${small}.jpg`);
      assert.equal(fs.existsSync(path.join(H5, `res/data/ico_big/ico${big}.png`)), true, `ico${big}.png`);
    }
  }

  for (const expectedId of [9654, 9393, 9142, 57001, 57005, 57007, 31304, 31305, 31306]) {
    assert.equal(seen.has(expectedId), true, `BOSS cấp cao có thể rơi #${expectedId}`);
  }

  // Quái nhỏ dưới cấp 60 không rơi nguyên liệu binh khí bậc cao
  assert.deepEqual(
    createWeapon.rollWeaponMasterDrops({ level: 30 }, { level: 35, isBoss: false, maxHp: 2000 }, 20003, () => 0.0001),
    [],
  );
});
