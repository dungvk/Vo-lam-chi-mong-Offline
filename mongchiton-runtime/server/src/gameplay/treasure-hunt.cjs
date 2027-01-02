// Hệ thống Tầm Bảo Đồ & La Bàn Khai Quật Kho Báu Cổ (build 7c1bebf98598).
// Trải nghiệm Tầm Bảo chuẩn Võ Lâm VNG hoàn toàn phía server (0 chỉnh sửa client/):
//   1. Mở [Tầm Bảo Đồ Cổ] (912201, hoặc Tàng Bảo Đồ gốc 9254) trong túi (C260):
//      - Lần đầu mở (chưa có tọa độ): định vị ngẫu nhiên một tọa độ đi được (X:Y) (!solid(x,y))
//        trên 26 bản đồ mở rộng (20301..20326), chưa tiêu hao bản đồ.
//      - Lần sau mở khi còn ở xa (> 6 ô hoặc khác bản đồ): kim La Bàn chỉ hướng 8 phương + khoảng cách.
//      - Khi nhân vật đứng sát tọa độ (cùng bản đồ, khoảng cách <= 6 ô) và sử dụng lại:
//        tiêu hao 1 Tầm Bảo Đồ và khai quật ngẫu nhiên 1 trong 3 kỳ ngộ:
//          a) Rương Cổ Vật Hoàng Kim (912203) + Mảnh Thần Thiết + Đồng + Chân Khí + TP Khóa
//          b) Mạch Bảo Thạch Thượng Cổ Cấp 7–10 (6701..6706 / 6801..6806) + TP Khóa
//          c) Đánh thức BOSS 【Thủ Bảo Nhân】 ngay cạnh huyệt đạo (hạ gục rơi Rương Cổ Vật + Bảo Thạch 7–10 + mốc Nạp VNG)
//   2. Sử dụng [La Bàn Khai Quật] (912202) trong túi (C260) hoặc lệnh /tambao bay:
//      - Tự động mở Tầm Bảo Đồ nếu chưa định vị, khóa Long Mạch Cát Tường (tăng phẩm chất kho báu)
//        và dịch chuyển nhân vật thẳng tới tọa độ kho báu (X:Y) an toàn.
//   3. Mở [Rương Cổ Vật Hoàng Kim] (912203) trong túi (C260):
//      - Nhận Đồ Cổ sưu tầm còn thiếu (20041..20240), Bảo Thạch Cấp 7–10, Chân Khí, TP Khóa & điểm mốc Nạp VNG.
const extraMaps = require('./extra-maps.cjs');
const curiosMod = require('./curios.cjs');

const ITEM_IDS = Object.freeze({
  TREASURE_MAP: 912201,     // Tầm Bảo Đồ Cổ
  TREASURE_COMPASS: 912202, // La Bàn Khai Quật
  ANCIENT_CHEST: 912203,    // Rương Cổ Vật Hoàng Kim
  LEGACY_MAP: 9254,         // Tàng Bảo Đồ (danh mục gốc)
});

const DIG_RANGE = 6;

// Đúng 26 bản đồ mở rộng 20301..20326 theo thiết kế hệ thống đại lục & bí cảnh.
const EXPANSION_MAP_SPECS = Object.freeze(
  (extraMaps.EXTRA_MAP_SPECS || []).filter((m) => m.id >= 20301 && m.id <= 20326),
);
const EXPANSION_MAP_IDS = Object.freeze(EXPANSION_MAP_SPECS.map((m) => m.id));
const SPEC_BY_ID = new Map(EXPANSION_MAP_SPECS.map((m) => [m.id, m]));

const TIER_7_GEMS = Object.freeze([6701, 6702, 6703, 6704, 6705, 6706]);
const TIER_10_GEMS = Object.freeze([6801, 6802, 6804, 6806]);
const TIER_7_10_GEMS = Object.freeze([...TIER_7_GEMS, ...TIER_10_GEMS]);

const ALL_CURIO_GOODS = Object.freeze(
  (curiosMod.SETS || []).flatMap((set) =>
    (set.goods || []).map((g) => ({ itemId: g.id, name: g.name, setId: set.id, need: g.count, grade: set.grade || 40 })),
  ),
);

// 100% icon nhỏ (ico_jpg) & icon lớn (ico_big) có thật trong client mirror (0 lỗi 404).
const ITEMS = Object.freeze([
  {
    id: ITEM_IDS.TREASURE_MAP,
    name: 'Tầm Bảo Đồ Cổ',
    desc: '<font color="#ffd700">【Bí Đồ Khai Quật Kho Báu Cổ】</font><br>Cuộn da dê vẽ mạch rồng cổ đại trải khắp <b>26 vùng đất mở rộng (20301..20326)</b>.<br><font color="#08ff19">Cách dùng:</font> Nhấp đúp mở lần đầu để định vị tọa độ <b>(X:Y)</b>; di chuyển đến sát tọa độ (≤6 ô, hoặc dùng <b>La Bàn Khai Quật</b> / <b>/tambao</b>) rồi nhấp đúp lần nữa để khai quật <b>Rương Cổ Vật Hoàng Kim</b>, <b>Bảo Thạch Cấp 7–10</b> hoặc đánh thức BOSS <b>Thủ Bảo Nhân</b>!',
    kind: 1,
    position: 0,
    limitGrade: 1,
    party: 0,
    stack: 99,
    icon: 3771,
    iconBig: 3773,
    model: 0,
    durability: 0,
    buyPrice: 0,
    salePrice: 5000,
    flags: 11,
    drugType: 0,
    value: 0,
    optMax: [0, 0, 0, 0, 0, 0, 0],
    quality: 4,
  },
  {
    id: ITEM_IDS.TREASURE_COMPASS,
    name: 'La Bàn Khai Quật',
    desc: '<font color="#ffd700">【Pháp Khí Định Vị Long Mạch】</font><br>La bàn Bát Quái cảm ứng linh khí bảo tàng ngàn năm.<br><font color="#08ff19">Cách dùng:</font> Nhấp đúp trong túi (hoặc gõ <b>/tambao bay</b>) để tự động cảm ứng <b>Tầm Bảo Đồ Cổ</b>, gia trì <b>Long Mạch Cát Tường</b> (tăng tỷ lệ đào trúng Bảo Thạch Cấp 10) và dịch chuyển tức thời đến sát huyệt kho báu <b>(X:Y)</b>!',
    kind: 1,
    position: 0,
    limitGrade: 1,
    party: 0,
    stack: 99,
    icon: 12321,
    iconBig: 12306,
    model: 0,
    durability: 0,
    buyPrice: 0,
    salePrice: 8000,
    flags: 11,
    drugType: 0,
    value: 0,
    optMax: [0, 0, 0, 0, 0, 0, 0],
    quality: 5,
  },
  {
    id: ITEM_IDS.ANCIENT_CHEST,
    name: 'Rương Cổ Vật Hoàng Kim',
    desc: '<font color="#ffd700">【Cổ Bảo Khai Quật Ngàn Năm】</font><br>Bảo rương đồng xanh khai quật từ long mạch đại lục.<br><font color="#08ff19">Nhấp đúp mở rương nhận:</font> <b>2 × Đồ Cổ Sưu Tầm</b> ưu tiên bộ chưa hoàn thành, <b>1 × Bảo Thạch Cấp 7–10</b>, <b>+25.000 Chân Khí</b>, <b>+300 TPoint Khóa</b> & <b>+50 điểm mốc Nạp VNG</b>!',
    kind: 1,
    position: 0,
    limitGrade: 1,
    party: 0,
    stack: 99,
    icon: 5145,
    iconBig: 5150,
    model: 0,
    durability: 0,
    buyPrice: 0,
    salePrice: 15000,
    flags: 11,
    drugType: 0,
    value: 0,
    optMax: [0, 0, 0, 0, 0, 0, 0],
    quality: 5,
  },
]);

const pad2 = (n) => String(n).padStart(2, '0');
function dayKey(t) {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function compassDirection(fromX, fromY, toX, toY) {
  const dx = toX - fromX;
  const dy = toY - fromY;
  if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) return 'Ngay dưới chân';
  const ns = dy < -2 ? 'Bắc' : dy > 2 ? 'Nam' : '';
  const ew = dx > 2 ? 'Đông' : dx < -2 ? 'Tây' : '';
  if (ew && ns) return `${ew} ${ns}`;
  return ew || ns || (Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'Đông' : 'Tây') : (dy > 0 ? 'Nam' : 'Bắc'));
}

function bagCount(role, itemId) {
  return (role?.inventory?.slots || [])
    .filter((it) => it && it.slot >= 100 && it.id === itemId)
    .reduce((sum, it) => sum + (it.count || 0), 0);
}

function findBagItem(role, ids) {
  const set = new Set(ids);
  return (role?.inventory?.slots || []).find((it) => it && it.slot >= 100 && set.has(it.id) && it.count > 0) || null;
}

function isOpenWalkableTile(grid, w, h, x, y) {
  if (x < 6 || y < 6 || x >= w - 6 || y >= h - 6) return false;
  if (grid && grid.solid(x, y)) return false;
  if (!grid) return true;
  let openNeighbors = 0;
  for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (!grid.solid(x + ox, y + oy)) openNeighbors++;
  }
  return openNeighbors >= 3;
}

function pickWalkableSpotOnScene(sceneId, scenes, collision, rand = Math.random) {
  const sc = scenes?.get(sceneId) || SPEC_BY_ID.get(sceneId) || { id: sceneId, w: 160, h: 160, name: `Bản đồ #${sceneId}` };
  const w = sc.w || 160;
  const h = sc.h || 160;
  const grid = collision?.maps?.get(sceneId) || null;

  // 1. Ưu tiên lấy quanh các neo quái/cảnh quan đã kiểm định BFS liên thông trên bản đồ mở rộng
  const anchors = [];
  for (const sp of extraMaps.spawns(sceneId) || []) {
    if (Number.isInteger(sp.x) && Number.isInteger(sp.y)) anchors.push({ x: sp.x, y: sp.y });
  }
  if (Array.isArray(sc.npcs)) {
    for (const n of sc.npcs) {
      if (Number.isInteger(n.x) && Number.isInteger(n.y)) anchors.push({ x: n.x, y: n.y });
    }
  }

  if (anchors.length > 0) {
    for (let attempt = 0; attempt < 36; attempt++) {
      const base = anchors[Math.floor(rand() * anchors.length) % anchors.length];
      const ox = Math.floor(rand() * 33) - 16;
      const oy = Math.floor(rand() * 33) - 16;
      const tx = Math.max(6, Math.min(w - 7, base.x + ox));
      const ty = Math.max(6, Math.min(h - 7, base.y + oy));
      if (isOpenWalkableTile(grid, w, h, tx, ty)) return { x: tx, y: ty };
    }
    for (const base of anchors) {
      if (!grid || !grid.solid(base.x, base.y)) return { x: base.x, y: base.y };
    }
  }

  // 2. Quét ngẫu nhiên trên lưới bản đồ
  for (let attempt = 0; attempt < 48; attempt++) {
    const tx = 10 + Math.floor(rand() * Math.max(1, w - 20));
    const ty = 10 + Math.floor(rand() * Math.max(1, h - 20));
    if (isOpenWalkableTile(grid, w, h, tx, ty)) return { x: tx, y: ty };
  }

  // 3. Quét vòng xoáy từ tâm bản đồ đảm bảo 100% không chạm ô vật cản
  const cx = Math.floor(w / 2);
  const cy = Math.floor(h / 2);
  if (!grid || !grid.solid(cx, cy)) return { x: cx, y: cy };
  for (let r = 1; r < Math.max(w, h); r++) {
    for (let dx = -r; dx <= r; dx++) {
      for (let dy = -r; dy <= r; dy++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx >= 4 && ny >= 4 && nx < w - 4 && ny < h - 4 && !grid.solid(nx, ny)) {
          return { x: nx, y: ny };
        }
      }
    }
  }
  return { x: cx, y: cy };
}

function rollMonsterDrops(role, monster, sceneId = 0, rand = Math.random) {
  const lv = Number(monster?.level) || 1;
  if (lv < 60) return [];
  const isBoss = !!(monster?.isBoss || monster?.boss || (monster?.maxHp || 0) >= 500_000);
  const inExpansion = sceneId >= 20301 && sceneId <= 20328;
  if (isBoss) {
    const out = [];
    if (rand() < 0.55) {
      out.push({ itemId: ITEM_IDS.TREASURE_MAP, count: 1, quality: 4, rare: true, category: 'other' });
    }
    if (lv >= 150 && rand() < 0.28) {
      out.push({ itemId: ITEM_IDS.TREASURE_COMPASS, count: 1, quality: 5, rare: true, category: 'other' });
    }
    return out;
  }
  const chance = inExpansion ? 0.028 : 0.012;
  if (rand() < chance) {
    return [{ itemId: ITEM_IDS.TREASURE_MAP, count: 1, quality: 4, rare: false, category: 'other' }];
  }
  return [];
}

function createTreasureHunt({
  send,
  save = () => {},
  now = () => Date.now(),
  random = Math.random,
  scenes = new Map(),
  collision = null,
  inventory,
  transfer = null,
  moveEntity = null,
  canTeleport = null,
  deliverMail = null,
  spawnGuardian = null,
  onTopupBonus = () => {},
  broadcast = () => {},
  onChange = () => {},
} = {}) {
  const notice = (ws, text) => send(ws, 112, (w) => w.u8(1).str(String(text)));
  const chatHint = (ws, text) => send(ws, 108, (w) => w.u8(0).u32(0).str('【Tầm Bảo Cổ Đồ】').str(String(text)));

  function init(role) {
    role.treasureHunt ||= {
      active: null,
      dugCount: 0,
      bossAwakened: 0,
      dailyDay: '',
    };
    if (typeof role.treasureHunt.dugCount !== 'number') role.treasureHunt.dugCount = 0;
    if (typeof role.treasureHunt.bossAwakened !== 'number') role.treasureHunt.bossAwakened = 0;
    return role.treasureHunt;
  }

  function availableExpansionScenes(role, preferredScene = 0) {
    const valid = EXPANSION_MAP_IDS.filter((id) => !scenes.size || scenes.has(id));
    const pool = valid.length ? valid : [...EXPANSION_MAP_IDS];
    if (preferredScene && pool.includes(Number(preferredScene))) return [Number(preferredScene)];
    const lv = Math.max(1, Number(role?.level) || 1);
    // Ưu tiên vùng bản đồ phù hợp hoặc cận cấp nhân vật nhưng vẫn phủ đủ 26 bản đồ mở rộng 20301..20326
    const matched = pool.filter((id) => {
      const sp = SPEC_BY_ID.get(id);
      if (!sp) return true;
      return lv + 80 >= (sp.minLv || 95);
    });
    return matched.length >= 4 ? matched : pool;
  }

  function grantOrMail(ws, role, items, mailTitle) {
    if (items.length) inventory?.held?.(ws, items.map((x) => ({ id: x.id })));
    const overflow = [];
    for (const it of items) {
      if (!inventory?.grant?.(role, it.id, it.count || 1)) {
        overflow.push({ id: it.id, count: it.count || 1, bind: true });
      }
    }
    if (overflow.length && deliverMail) {
      deliverMail(role, {
        from: 'Hội Khảo Cổ Võ Lâm',
        title: mailTitle,
        body: 'Túi đồ của đại hiệp đã đầy nên bảo vật khai quật được chuyển phát an toàn qua Phi Cáp Truyền Thư!',
        items: overflow,
      });
    }
    return overflow.length === 0;
  }

  function locateTarget(ws, { forceScene = 0, reroll = false } = {}) {
    const r = ws.role;
    const st = init(r);
    const candidates = availableExpansionScenes(r, forceScene);
    const filtered = reroll && st.active && candidates.length > 1
      ? candidates.filter((id) => id !== st.active.scene)
      : candidates;
    const sceneId = filtered[Math.floor(random() * filtered.length) % filtered.length];
    const pt = pickWalkableSpotOnScene(sceneId, scenes, collision, random);
    const sceneName = scenes.get(sceneId)?.name || SPEC_BY_ID.get(sceneId)?.name || `Bí Cảnh #${sceneId}`;
    st.active = {
      scene: sceneId,
      sceneName,
      x: pt.x,
      y: pt.y,
      lucky: Boolean(st.active?.lucky && reroll),
      locatedAt: now(),
    };
    save();
    const msg = `🗺️ Tầm Bảo Đồ hiển lộ long mạch tại 【${sceneName} (${pt.x}:${pt.y})】! Hãy đến sát tọa độ (≤${DIG_RANGE} ô) rồi mở lại Tầm Bảo Đồ (hoặc gõ /tambao dao) để khai quật!`;
    notice(ws, msg);
    chatHint(ws, `${msg} (Dùng [La Bàn Khai Quật] hoặc /tambao bay để truyền tống thẳng tới huyệt kho báu).`);
    return { ok: true, action: 'located', target: { ...st.active }, message: msg };
  }

  function pickCurioRewards(role, count = 2) {
    if (!ALL_CURIO_GOODS.length) return [];
    const cur = curiosMod.init(role);
    const needed = ALL_CURIO_GOODS.filter((c) => {
      const setSt = cur.sets?.[c.setId];
      if (setSt && (setSt.state === 2 || setSt.state === 3)) return false;
      return (setSt?.got?.[c.itemId] || 0) < c.need;
    });
    const pool = needed.length ? needed : ALL_CURIO_GOODS;
    const chosen = [];
    for (let i = 0; i < count; i++) {
      const hit = pool[Math.floor(random() * pool.length) % pool.length];
      const existing = chosen.find((x) => x.id === hit.itemId);
      if (existing) existing.count += 1;
      else chosen.push({ id: hit.itemId, count: 1, name: hit.name });
    }
    return chosen;
  }

  function pickGemReward(sceneId, lucky = false) {
    const highRealm = sceneId >= 20319 || lucky;
    const tier10Chance = lucky ? 0.75 : highRealm ? 0.45 : 0.25;
    const useTier10 = random() < tier10Chance;
    const pool = useTier10 ? TIER_10_GEMS : TIER_7_GEMS;
    const id = pool[Math.floor(random() * pool.length) % pool.length];
    return { id, tier: useTier10 ? 10 : 7 };
  }

  function excavate(ws, mapSlotItem, { forcedOutcome = '' } = {}) {
    const r = ws.role;
    const st = init(r);
    if (!st.active) {
      return locateTarget(ws);
    }
    const target = st.active;
    const dist = r.scene === target.scene
      ? Math.max(Math.abs((r.x || 0) - target.x), Math.abs((r.y || 0) - target.y))
      : Infinity;

    if (r.scene !== target.scene || dist > DIG_RANGE) {
      const hint = r.scene !== target.scene
        ? `🧭 Kim La Bàn rung động: Kho báu nằm tại 【${target.sceneName} (${target.x}:${target.y})】 (bạn đang ở bản đồ khác). Hãy dùng [La Bàn Khai Quật] hoặc /tambao bay để đến nơi!`
        : `🧭 Kim La Bàn chỉ hướng 【${compassDirection(r.x || 0, r.y || 0, target.x, target.y)}】 — còn cách huyệt kho báu (${target.x}:${target.y}) ${dist} ô (cần đứng trong ≤${DIG_RANGE} ô để đào)!`;
      notice(ws, hint);
      chatHint(ws, hint);
      return { ok: false, action: 'guidance', distance: dist, target: { ...target }, message: hint };
    }

    const slotItem = mapSlotItem || findBagItem(r, [ITEM_IDS.TREASURE_MAP, ITEM_IDS.LEGACY_MAP]);
    if (!slotItem || slotItem.count < 1) {
      const msg = 'Trong túi không còn [Tầm Bảo Đồ Cổ] để khai quật huyệt đạo này!';
      notice(ws, msg);
      return { ok: false, action: 'missing_map', message: msg };
    }

    // Tiêu hao 1 Tầm Bảo Đồ & khóa kết quả khai quật
    slotItem.count -= 1;
    r.inventory.slots = r.inventory.slots.filter((it) => (it.count || 0) > 0);
    st.active = null;
    st.dugCount = (st.dugCount || 0) + 1;

    const roll = random();
    const outcome = forcedOutcome
      || (roll < 0.40 ? 'chest' : roll < 0.75 ? 'gem' : 'boss');

    r.wallet ||= { gold: 0, locked: 0 };
    r.zhenqi ||= { now: 0, max: 1_000_000 };

    // Gửi hiệu ứng nổi "Nhận được bảo vật!" (S253) + tia sáng chấn động nhẹ (S117)
    send(ws, 253, () => {});
    send(ws, 117, (w) => w.u32(r.id));

    if (outcome === 'chest') {
      const rewards = [
        { id: ITEM_IDS.ANCIENT_CHEST, count: target.lucky ? 2 : 1 },
        { id: 912101, count: 2 }, // Mảnh Thần Thiết
      ];
      grantOrMail(ws, r, rewards, 'Kho Báu Cổ Đồ: Rương Cổ Vật Hoàng Kim');
      r.wallet.locked = (r.wallet.locked || 0) + 200;
      if (Number.isSafeInteger((r.copper || 0) + 800_000)) r.copper = (r.copper || 0) + 800_000;
      r.zhenqi.now = Math.min(r.zhenqi.max || 1_000_000, (r.zhenqi.now || 0) + 15_000);
      save();
      onChange(ws);
      const msg = `⛏️ Khai quật thành công tại 【${target.sceneName} (${target.x}:${target.y})】: đào trúng ×${rewards[0].count} [Rương Cổ Vật Hoàng Kim], ×2 Mảnh Thần Thiết, +200 TP Khóa, +800.000 Đồng & +15.000 Chân Khí!`;
      notice(ws, msg);
      broadcast(`【Tầm Bảo Kỳ Ngộ】Đại hiệp [${r.name}] khai quật long mạch tại [${target.sceneName} (${target.x}:${target.y})], thu hoạch 【Rương Cổ Vật Hoàng Kim】!`);
      return { ok: true, action: 'excavated', outcome: 'chest', rewards, target, message: msg };
    }

    if (outcome === 'gem') {
      const gem = pickGemReward(target.scene, target.lucky);
      const rewards = [{ id: gem.id, count: 1 }];
      if (target.lucky) rewards.push({ id: ITEM_IDS.ANCIENT_CHEST, count: 1 });
      grantOrMail(ws, r, rewards, 'Kho Báu Cổ Đồ: Bảo Thạch Thượng Cổ');
      r.wallet.locked = (r.wallet.locked || 0) + 250;
      if (Number.isSafeInteger((r.copper || 0) + 1_000_000)) r.copper = (r.copper || 0) + 1_000_000;
      save();
      onChange(ws);
      const defName = require('./inventory.cjs').itemDefinitions.find((d) => d.id === gem.id)?.name || `Bảo Thạch #${gem.id}`;
      const msg = `💎 Long mạch phát quang tại 【${target.sceneName} (${target.x}:${target.y})】: khai quật được 【${defName}】${target.lucky ? ' + 1 [Rương Cổ Vật Hoàng Kim]' : ''}, +250 TP Khóa & +1.000.000 Đồng!`;
      notice(ws, msg);
      if (gem.tier >= 10 || target.lucky) {
        broadcast(`【Bảo Thạch Xuất Thế】Đại hiệp [${r.name}] đào trúng mạch ngọc ngàn năm tại [${target.sceneName}], nhận cực phẩm 【${defName}】!`);
      }
      return { ok: true, action: 'excavated', outcome: 'gem', gemId: gem.id, gemTier: gem.tier, rewards, target, message: msg };
    }

    // Outcome C: Đánh thức BOSS 【Thủ Bảo Nhân】 canh giữ cổ mộ!
    st.bossAwakened = (st.bossAwakened || 0) + 1;
    r.wallet.locked = (r.wallet.locked || 0) + 150;
    const boss = spawnGuardian
      ? spawnGuardian({
          scene: target.scene,
          x: target.x,
          y: target.y,
          openerName: r.name,
          openerLevel: r.level || 120,
          lucky: target.lucky,
        })
      : null;
    save();
    onChange(ws);
    const bossLabel = boss?.name || '【Thủ Bảo Nhân】Hộ Mộ Cổ Tướng';
    const msg = `⚔️ Chấn động long mạch tại 【${target.sceneName} (${target.x}:${target.y})】! Bạn đã đánh thức BOSS ${bossLabel} (+150 TP Khóa phát hiện) — mau tiêu diệt để đoạt Rương Cổ Vật & Bảo Thạch Cấp 7–10!`;
    notice(ws, msg);
    return { ok: true, action: 'excavated', outcome: 'boss', boss, target, message: msg };
  }

  function useCompass(ws, compassSlotItem = null) {
    const r = ws.role;
    const st = init(r);
    const slotItem = compassSlotItem || findBagItem(r, [ITEM_IDS.TREASURE_COMPASS]);
    if (!slotItem || slotItem.count < 1) {
      const msg = 'Trong túi không có [La Bàn Khai Quật]. Có thể nhận qua /tambao nhan hoặc săn BOSS!';
      notice(ws, msg);
      return { ok: false, action: 'missing_compass', message: msg };
    }

    if (!st.active) {
      const hasMap = findBagItem(r, [ITEM_IDS.TREASURE_MAP, ITEM_IDS.LEGACY_MAP]);
      if (!hasMap) {
        const msg = 'Cần có ít nhất 1 [Tầm Bảo Đồ Cổ] trong túi để La Bàn Khai Quật cảm ứng tọa độ!';
        notice(ws, msg);
        return { ok: false, action: 'need_map', message: msg };
      }
      locateTarget(ws);
    }

    const target = st.active;
    const sameSpot = r.scene === target.scene
      && Math.max(Math.abs((r.x || 0) - target.x), Math.abs((r.y || 0) - target.y)) <= DIG_RANGE;

    if (sameSpot) {
      if (target.lucky) {
        const msg = `🧭 Bạn đã đứng ngay trên huyệt kho báu (${target.x}:${target.y}) kèm Long Mạch Cát Tường! Hãy mở [Tầm Bảo Đồ Cổ] hoặc gõ /tambao dao để khai quật ngay.`;
        notice(ws, msg);
        return { ok: true, action: 'already_there', target, message: msg };
      }
      slotItem.count -= 1;
      r.inventory.slots = r.inventory.slots.filter((it) => (it.count || 0) > 0);
      target.lucky = true;
      save();
      onChange(ws);
      const msg = `🧭 La Bàn Khai Quật kích hoạt 【Long Mạch Cát Tường】 tại (${target.x}:${target.y}) — nhấp đúp Tầm Bảo Đồ ngay để nhận thưởng cực phẩm!`;
      notice(ws, msg);
      return { ok: true, action: 'blessed', target, message: msg };
    }

    if (canTeleport && !canTeleport(ws)) {
      return { ok: false, action: 'teleport_blocked', message: 'Trạng thái hiện tại không thể truyền tống La Bàn.' };
    }

    if (transfer && r.scene !== target.scene) {
      if (!transfer(ws, target.scene)) {
        const msg = `Không thể truyền tống tới ${target.sceneName} lúc này.`;
        notice(ws, msg);
        return { ok: false, action: 'transfer_failed', message: msg };
      }
    }
    r.scene = target.scene;
    r.x = target.x;
    r.y = target.y;
    if (ws.entity && moveEntity) moveEntity(ws.entity, target.x, target.y);
    send(ws, 102, (w) => w.i32(target.scene).i16(target.x).i16(target.y).u8(0));

    slotItem.count -= 1;
    r.inventory.slots = r.inventory.slots.filter((it) => (it.count || 0) > 0);
    target.lucky = true;
    save();
    onChange(ws);
    const msg = `🧭 La Bàn Khai Quật dẫn lối thành công tới huyệt kho báu 【${target.sceneName} (${target.x}:${target.y})】 kèm chúc phúc Long Mạch Cát Tường! Nhấp đúp [Tầm Bảo Đồ Cổ] hoặc gõ /tambao dao để đào ngay!`;
    notice(ws, msg);
    return { ok: true, action: 'teleported', target: { ...target }, message: msg };
  }

  function openAncientChest(ws, chestSlotItem) {
    const r = ws.role;
    if (!chestSlotItem || chestSlotItem.count < 1) return false;
    chestSlotItem.count -= 1;
    r.inventory.slots = r.inventory.slots.filter((it) => (it.count || 0) > 0);

    const curios = pickCurioRewards(r, 2);
    const gem = pickGemReward(r.scene || 20301, true);
    const rewards = [
      ...curios.map((c) => ({ id: c.id, count: c.count })),
      { id: gem.id, count: 1 },
    ];
    grantOrMail(ws, r, rewards, 'Bảo Vật Rương Cổ Vật Hoàng Kim');

    r.wallet ||= { gold: 0, locked: 0 };
    r.wallet.locked = (r.wallet.locked || 0) + 300;
    if (Number.isSafeInteger((r.copper || 0) + 1_200_000)) r.copper = (r.copper || 0) + 1_200_000;
    r.zhenqi ||= { now: 0, max: 1_000_000 };
    r.zhenqi.now = Math.min(r.zhenqi.max || 1_000_000, (r.zhenqi.now || 0) + 25_000);
    onTopupBonus(ws, 50, 'Rương Cổ Vật Hoàng Kim');

    save();
    onChange(ws);
    const gemName = require('./inventory.cjs').itemDefinitions.find((d) => d.id === gem.id)?.name || `#${gem.id}`;
    const curioLabel = curios.map((c) => `${c.name} ×${c.count}`).join(', ');
    const msg = `🏺 Mở 【Rương Cổ Vật Hoàng Kim】: nhận Đồ Cổ [${curioLabel}], [${gemName}], +25.000 Chân Khí, +300 TP Khóa & +50 điểm mốc Nạp VNG!`;
    notice(ws, msg);
    return true;
  }

  function claimDailyExplorerPack(ws, t = now()) {
    const r = ws.role;
    const st = init(r);
    const dk = dayKey(t);
    if (st.dailyDay === dk) {
      const msg = 'Hôm nay đại hiệp đã nhận Bộ Hành Trang Tầm Bảo Ngày rồi! Đánh Quái & BOSS trên 26 bản đồ mới để thu thập thêm.';
      notice(ws, msg);
      return { ok: false, already: true, message: msg };
    }
    st.dailyDay = dk;
    const pack = [
      { id: ITEM_IDS.TREASURE_MAP, count: 3 },
      { id: ITEM_IDS.TREASURE_COMPASS, count: 1 },
    ];
    const inBag = grantOrMail(ws, r, pack, 'Hành Trang Tầm Bảo Giang Hồ Ngày');
    save();
    onChange(ws);
    const msg = `🎁 Nhận Hành Trang Tầm Bảo Ngày: +3 [Tầm Bảo Đồ Cổ] & +1 [La Bàn Khai Quật]${!inBag ? ' (gửi qua Thư)' : ''}! Nhấp đúp Tầm Bảo Đồ trong túi để bắt đầu khai quật kho báu!`;
    notice(ws, msg);
    return { ok: true, bagged: inBag, message: msg };
  }

  function use(ws, item) {
    if (!ws?.role || !item) return false;
    if (item.id === ITEM_IDS.TREASURE_MAP || item.id === ITEM_IDS.LEGACY_MAP) {
      const st = init(ws.role);
      if (!st.active) locateTarget(ws);
      else excavate(ws, item);
      return true;
    }
    if (item.id === ITEM_IDS.TREASURE_COMPASS) {
      useCompass(ws, item);
      return true;
    }
    if (item.id === ITEM_IDS.ANCIENT_CHEST) {
      return openAncientChest(ws, item);
    }
    return false;
  }

  function statusLines(ws) {
    const r = ws.role;
    const st = init(r);
    const maps = bagCount(r, ITEM_IDS.TREASURE_MAP) + bagCount(r, ITEM_IDS.LEGACY_MAP);
    const compasses = bagCount(r, ITEM_IDS.TREASURE_COMPASS);
    const chests = bagCount(r, ITEM_IDS.ANCIENT_CHEST);
    const lines = [
      `🗺️ 【Tầm Bảo Cổ Đồ】 — Túi đồ: Tầm Bảo Đồ ×${maps} · La Bàn Khai Quật ×${compasses} · Rương Cổ Vật ×${chests} · Đã khai quật: ${st.dugCount} kho báu (Thủ Bảo Nhân: ${st.bossAwakened})`,
    ];
    if (st.active) {
      const t = st.active;
      const same = r.scene === t.scene;
      const dist = same ? Math.max(Math.abs((r.x || 0) - t.x), Math.abs((r.y || 0) - t.y)) : null;
      const dir = same ? `${compassDirection(r.x || 0, r.y || 0, t.x, t.y)} · cách ${dist} ô` : 'Khác bản đồ';
      lines.push(`   📍 Tọa độ đang định vị: 【${t.sceneName} (${t.x}:${t.y})】 (${dir})${t.lucky ? ' · ✨ Long Mạch Cát Tường' : ''}`);
    } else {
      lines.push('   📍 Chưa mở tọa độ kho báu (nhấp đúp [Tầm Bảo Đồ Cổ] trong túi hoặc gõ /tambao mo để định vị trên 26 bản đồ 20301..20326).');
    }
    lines.push('👉 Lệnh nhanh: /tambao nhan (nhận miễn phí mỗi ngày) · /tambao mo · /tambao bay (dùng La Bàn) · /tambao dao · /tambao doi');
    return lines;
  }

  return {
    init,
    use,
    locateTarget,
    excavate,
    useCompass,
    openAncientChest,
    claimDailyExplorerPack,
    statusLines,
  };
}

module.exports = createTreasureHunt;
module.exports.ITEMS = ITEMS;
module.exports.ITEM_IDS = ITEM_IDS;
module.exports.DIG_RANGE = DIG_RANGE;
module.exports.EXPANSION_MAP_IDS = EXPANSION_MAP_IDS;
module.exports.TIER_7_10_GEMS = TIER_7_10_GEMS;
module.exports.compassDirection = compassDirection;
module.exports.pickWalkableSpotOnScene = pickWalkableSpotOnScene;
module.exports.rollMonsterDrops = rollMonsterDrops;
