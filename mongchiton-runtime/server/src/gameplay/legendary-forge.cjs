// Hệ thống Đoán Tạo & Thăng Bậc Vũ Khí Truyền Thuyết + Đúc Hồn Hồng Hoang (6 Môn Phái):
//   • Ghép 5 × Mảnh Thần Thiết (912101) -> 1 × Thần Thiết Tinh Luyện (912402) (100% thành công)
//   • Thu thập Tinh Hồn Thần Binh (912401), Thần Thiết Tinh Luyện (912402) & Hồng Hoang Đúc Hồn Thạch (912403)
//     từ Phó Bản Anh Hùng / Hồng Hoang (instances.cjs) và BOSS Đại Lục / Bí Cảnh Lv 160–500
//   • Đoán Tạo & Thăng Bậc Vũ Khí 6 Phái (Lv 60–120 / Phàm Binh -> Bậc 220 Thái Cổ -> Bậc 320 Tiên Thiên -> Bậc 450 Hồng Hoang Chí Tôn)
//     với cam kết BẢO TOÀN 100% sao cường hóa (stars/star11), ngọc khảm (gems/holes), thiên sinh (innate),
//     thăng cấp (ascend), đồ đằng (cvType/cvVal), dòng thuộc tính cực đại (opts) & tầng Đúc Hồn (forgeSoul)
//   • Tự động đồng bộ S1214 (equip-sets.cjs), S240/S1442, S241 (instanceFlags 0x10 hidden[]), S116 ngoại trang 3D & S117 kim quang
//   • Tương tác qua NPC Thợ Rèn Thần Binh Tương Dương — Lôi Đại Thiết (1708, 26:97) & Phạm Xảo Tượng (1709, 39:105)
//     qua S320 (func 1067/1068 -> C1246), nhấp đúp vật phẩm C260 trong túi, Ghép Tiến Bậc C713 và lệnh /renbinhkhi.

const sectBalance = require('../combat/sect-balance.cjs');

const ITEM_IDS = Object.freeze({
  DIVINE_IRON_SHARD: 912101,   // Mảnh Thần Thiết (đã có từ jianghu-treasure.cjs)
  WEAPON_SOUL: 912401,         // Tinh Hồn Thần Binh
  REFINED_DIVINE_IRON: 912402, // Thần Thiết Tinh Luyện
  PRIMORDIAL_SOUL_STONE: 912403, // Hồng Hoang Đúc Hồn Thạch
});

// 100% icon & iconBig đã xác minh tồn tại thật trên client/cdn-mct.tepaylink.vn/h5/res/data/{ico_jpg,ico_big} (0 lỗi 404).
const ITEMS = Object.freeze([
  {
    id: ITEM_IDS.WEAPON_SOUL,
    name: 'Tinh Hồn Thần Binh',
    desc: '<font color="#ffd700">【Nguyên Liệu Đoán Tạo Thần Binh】</font><br>Tinh hồn binh khí thượng cổ ngưng kết từ BOSS Phó Bản Anh Hùng/Hồng Hoang & Đại Lục.<br><font color="#08ff19">Công dụng:</font> Kết hợp cùng Thần Thiết tại NPC Lôi Đại Thiết (Tương Dương 26:97), nhấp đúp trực tiếp hoặc gõ <b>/renbinhkhi thangbac</b> để thăng bậc vũ khí lên Thái Cổ (220) · Tiên Thiên (320) · Hồng Hoang (450), bảo toàn 100% cường hóa, ngọc khảm & thiên sinh!',
    kind: 9,
    position: 0,
    limitGrade: 1,
    party: 0,
    stack: 999,
    icon: 73809,
    iconBig: 73808,
    buyPrice: 0,
    salePrice: 15000,
    flags: 3,
    quality: 5,
    grade: 320,
  },
  {
    id: ITEM_IDS.REFINED_DIVINE_IRON,
    name: 'Thần Thiết Tinh Luyện',
    desc: '<font color="#ffd700">【Thần Thiết Đúc Binh Khí Truyền Thuyết】</font><br>Khối huyền thiết tinh luyện từ <b>5 × Mảnh Thần Thiết</b> (912101) hoặc rơi từ BOSS Hồng Hoang.<br><font color="#08ff19">Công dụng:</font> Nguyên liệu cốt lõi để Đoán Tạo & Thăng Bậc Vũ Khí Truyền Thuyết 6 phái lên phẩm Hồng Hoang Chí Tôn mà không hao tổn sao cường hóa hay bảo thạch khảm nạm.',
    kind: 9,
    position: 0,
    limitGrade: 1,
    party: 0,
    stack: 999,
    icon: 5553,
    iconBig: 5548,
    buyPrice: 0,
    salePrice: 25000,
    flags: 3,
    quality: 5,
    grade: 320,
  },
  {
    id: ITEM_IDS.PRIMORDIAL_SOUL_STONE,
    name: 'Hồng Hoang Đúc Hồn Thạch',
    desc: '<font color="#ff5500">【Chí Bảo Đúc Hồn Thần Binh · Phẩm Hồng Hoang】</font><br>Thần thạch ẩn chứa kiếm ý hỗn độn rơi từ BOSS Hồng Hoang & Bí Cảnh cấp cao.<br><font color="#08ff19">Công dụng:</font> Nhấp đúp sử dụng, gặp Lôi Đại Thiết (26:97) hoặc gõ <b>/renbinhkhi duchon</b> để Đúc Hồn Thần Binh (tối đa 5 tầng, mỗi tầng tăng +12% toàn bộ chỉ số dòng ẩn Thần Binh, cộng tối đa +60%)!',
    kind: 9,
    position: 0,
    limitGrade: 1,
    party: 0,
    stack: 999,
    icon: 22422,
    iconBig: 22369,
    buyPrice: 0,
    salePrice: 50000,
    flags: 3,
    quality: 6,
    grade: 450,
  },
]);

const FORGE_NPCS = Object.freeze({
  LOI_DAI_THIET: 1708,   // Tương Dương (20002) x:26, y:97 — Ghép / Thợ Rèn Thần Binh
  PHAM_XAO_TUONG: 1709,  // Tương Dương (20002) x:39, y:105 — Cường Hóa / Đúc Hồn
});

const FORGE_NPC_SCENE = 20002;
const FORGE_NPC_POS = Object.freeze({ x: 26, y: 97, npcId: 1708, name: 'Lôi Đại Thiết' });

// Native client function IDs in main.js `Not = new Set([1067, 1068])` -> emit C1246(npcId, funcId)
const NPC_FUNCS = Object.freeze({
  ASCEND: 1067,
  SOUL_OR_REFINE: 1068,
});

const SHARDS_PER_REFINED_IRON = 5;
const REFINE_ZHENQI_COST = 2000;
const MAX_FORGE_SOUL = 5;
const FORGE_SOUL_PCT_PER_LEVEL = 0.12; // +12% hidden stats per soul rank -> +60% at 5★

// 3 bậc Thăng Bậc Vũ Khí Truyền Thuyết (0->1 Thái Cổ 220, 1->2 Tiên Thiên 320, 2->3 Hồng Hoang 450)
const ASCEND_STAGES = Object.freeze([
  {
    targetTier: 1,
    targetGrade: 220,
    title: 'Thái Cổ Trấn Phái (Bậc 220)',
    refinedIron: 1, // hoặc tự quy đổi 5 × Mảnh Thần Thiết (912101)
    soulCount: 3,
    copper: 200_000,
    zhenqi: 15_000,
    minLevel: 60,
    announce: false,
  },
  {
    targetTier: 2,
    targetGrade: 320,
    title: 'Tiên Thiên Thần Binh (Bậc 320)',
    refinedIron: 2, // hoặc 10 × Mảnh Thần Thiết
    soulCount: 6,
    copper: 500_000,
    zhenqi: 35_000,
    minLevel: 120,
    announce: true,
  },
  {
    targetTier: 3,
    targetGrade: 450,
    title: 'Hồng Hoang Chí Tôn (Bậc 450)',
    refinedIron: 4, // hoặc 20 × Mảnh Thần Thiết
    soulCount: 10,
    copper: 1_200_000,
    zhenqi: 80_000,
    minLevel: 120,
    announce: true,
  },
]);

function npcMenuRows(npcId) {
  const id = Number(npcId) || 0;
  if (id === FORGE_NPCS.LOI_DAI_THIET) {
    return [
      { id: NPC_FUNCS.ASCEND, name: 'Đoán Tạo & Thăng Bậc Thần Binh', kind: 0 },
      { id: NPC_FUNCS.SOUL_OR_REFINE, name: 'Đúc Hồn Hồng Hoang & Tinh Luyện Thần Thiết', kind: 0 },
    ];
  }
  if (id === FORGE_NPCS.PHAM_XAO_TUONG) {
    return [
      { id: NPC_FUNCS.ASCEND, name: 'Đoán Tạo & Thăng Bậc Thần Binh', kind: 0 },
      { id: NPC_FUNCS.SOUL_OR_REFINE, name: 'Đúc Hồn Thần Binh Hồng Hoang', kind: 0 },
    ];
  }
  return [];
}

function bagSlots(role) {
  return (role?.inventory?.slots || []).filter((it) => it && (it.slot || 0) >= 100 && (it.count || 0) > 0);
}

function bagCount(role, itemId) {
  let total = 0;
  for (const it of bagSlots(role)) {
    if (it.id === itemId) total += it.count || 0;
  }
  return total;
}

function spendBagItem(role, itemId, need) {
  if (need <= 0) return true;
  if (bagCount(role, itemId) < need) return false;
  let left = need;
  for (const it of role.inventory?.slots || []) {
    if (!it || (it.slot || 0) < 100 || it.id !== itemId || (it.count || 0) <= 0) continue;
    const take = Math.min(left, it.count);
    it.count -= take;
    left -= take;
    if (left <= 0) break;
  }
  if (role.inventory) {
    role.inventory.slots = role.inventory.slots.filter((it) => it && (it.count || 0) > 0);
  }
  return true;
}

function getZhenqi(role) {
  if (typeof role?.zhenqi?.now === 'number') return role.zhenqi.now;
  if (typeof role?.zhenqi === 'number') return role.zhenqi;
  return role?.meridian?.zhenqi || 0;
}

function spendZhenqi(role, cost) {
  if (cost <= 0) return true;
  const cur = getZhenqi(role);
  if (cur < cost) return false;
  if (typeof role?.zhenqi?.now === 'number') role.zhenqi.now = cur - cost;
  else if (typeof role?.zhenqi === 'number') role.zhenqi = cur - cost;
  else role.zhenqi = { now: cur - cost, max: 1_000_000 };
  return true;
}

// Scale dòng ẩn presetHidden theo tầng Đúc Hồn (forgeSoul 0..5 -> x1.00 .. x1.60).
function computeHiddenWithSoul(def, forgeSoul = 0) {
  const base = Array.isArray(def?.presetHidden) ? def.presetHidden : [];
  if (!base.length) return null;
  const rank = Math.max(0, Math.min(MAX_FORGE_SOUL, Number(forgeSoul) || 0));
  const mult = 1 + rank * FORGE_SOUL_PCT_PER_LEVEL;
  return base.map((h) => ({
    type: h.type | 0,
    val: Math.max(1, Math.round((Number(h.val) || 0) * mult)),
    on: h.on !== false,
  }));
}

// Bảo toàn 100% di sản rèn đúc trên vũ khí gốc khi thăng bậc lên Thần Binh kế tiếp:
// giữ nguyên 100% stars, star11, gems, holes, innate, ascend, cvType/cvVal, forgeSoul và các dòng opts đã tẩy/cực đại!
function preserveWeaponHeritage(it, nextDef) {
  if (!it || !nextDef) return it;
  const prevStars = Array.isArray(it.stars) ? it.stars.map((s) => s | 0) : null;
  const prevStar11 = it.star11;
  const prevGems = Array.isArray(it.gems) ? it.gems.map((g) => ({ id: g.id | 0, type: g.type | 0, val: g.val | 0 })) : null;
  const prevHoles = it.holes;
  const prevInnate = it.innate;
  const prevAscend = it.ascend;
  const prevCvType = it.cvType;
  const prevCvVal = it.cvVal;
  const prevForgeSoul = Math.max(0, Math.min(MAX_FORGE_SOUL, Number(it.forgeSoul) || 0));
  const prevOpts = Array.isArray(it.opts) ? it.opts.map((o) => ({ type: o.type | 0, val: o.val | 0 })) : null;

  it.id = nextDef.id;
  it.legendaryForged = true;
  if ((nextDef.quality || 0) > (it.quality || 0)) it.quality = nextDef.quality | 0;
  if (nextDef.durability) {
    it.dur = nextDef.durability;
    it.durMax = nextDef.durability;
  }

  if (prevStars && prevStars.length > 0) it.stars = prevStars;
  if (prevStar11) it.star11 = prevStar11;
  if (prevGems && prevGems.length > 0) it.gems = prevGems;
  if (typeof prevHoles === 'number' && prevHoles > 0) {
    it.holes = Math.max(prevHoles, prevGems ? prevGems.length : 0);
  } else if (prevGems && prevGems.length > 0) {
    it.holes = prevGems.length;
  }
  if (typeof prevInnate === 'number' && prevInnate > 0) it.innate = prevInnate;
  if (typeof prevAscend === 'number' && prevAscend > 0) it.ascend = prevAscend;
  if (typeof prevCvType === 'number' && prevCvType > 0) it.cvType = prevCvType;
  if (typeof prevCvVal === 'number' && prevCvVal > 0) it.cvVal = prevCvVal;
  if (prevForgeSoul > 0) it.forgeSoul = prevForgeSoul;

  // Hợp nhất thuộc tính phụ (opts): giữ nguyên 100% các dòng người chơi đã tẩy luyện / lên Cực Đại,
  // đồng thời nâng các dòng trùng loại lên tối thiểu bằng presetOpts bậc mới (không bao giờ làm giảm chỉ số!).
  const presetOpts = Array.isArray(nextDef.presetOpts) ? nextDef.presetOpts : [];
  if (prevOpts && prevOpts.length > 0) {
    const presetByType = new Map(presetOpts.map((o) => [o.type | 0, o.val | 0]));
    const merged = prevOpts.map((o) => ({
      type: o.type,
      val: Math.max(o.val, presetByType.get(o.type) || 0),
    }));
    for (const po of presetOpts) {
      if (merged.length >= 8) break;
      if (!merged.some((m) => m.type === (po.type | 0))) {
        merged.push({ type: po.type | 0, val: po.val | 0 });
      }
    }
    it.opts = merged;
  } else if (presetOpts.length > 0) {
    it.opts = presetOpts.map((o) => ({ type: o.type | 0, val: o.val | 0 }));
  }

  const nextHidden = computeHiddenWithSoul(nextDef, prevForgeSoul);
  if (nextHidden) {
    it.hidden = nextHidden;
  }
  return it;
}

// Rơi nguyên liệu Đoán Tạo Thần Binh từ BOSS Đại Lục / Bí Cảnh (Lv 160–500).
function rollMonsterDrops(_role, monster, sceneId = 0, random = Math.random) {
  const mLv = Number(monster?.level) || 1;
  const isBoss = !!(monster?.isBoss || monster?.boss || (monster?.maxHp || 0) >= 1_000_000);
  if (mLv < 160) return [];
  const isSecretRealm = sceneId === 20327 || sceneId === 20328;
  const out = [];

  if (isBoss) {
    const soulChance = mLv >= 320 ? 0.85 : 0.60;
    if (random() < soulChance) {
      const cnt = mLv >= 400 ? 2 + Math.floor(random() * 2) : 1 + Math.floor(random() * 2);
      out.push({ itemId: ITEM_IDS.WEAPON_SOUL, count: cnt, quality: 5, rare: true, category: 'material' });
    }
    if (mLv >= 260 && random() < (mLv >= 380 ? 0.50 : 0.30)) {
      out.push({ itemId: ITEM_IDS.REFINED_DIVINE_IRON, count: 1, quality: 5, rare: true, category: 'material' });
    }
    if ((mLv >= 320 || isSecretRealm) && random() < (mLv >= 420 || isSecretRealm ? 0.42 : 0.22)) {
      out.push({ itemId: ITEM_IDS.PRIMORDIAL_SOUL_STONE, count: 1, quality: 6, rare: true, category: 'material' });
    }
  } else if (mLv >= 260 && random() < (isSecretRealm ? 0.045 : 0.02)) {
    out.push({ itemId: ITEM_IDS.WEAPON_SOUL, count: 1, quality: 5, rare: true, category: 'material' });
  }

  return out;
}

function createLegendaryForge({
  send,
  save = () => {},
  defsById,
  inventory = null,
  equipSets = null,
  transfer = null,
  moveEntity = null,
  canTeleport = () => true,
  openNpcMenu = null,
  invalidateRoleCache = () => {},
  onForged = () => {},
  emitBreakthroughVfx = () => {},
  broadcast = () => {},
}) {
  const notice = (ws, text) => send(ws, 112, (w) => w.u8(1).str(text));
  const chatSys = (ws, tag, lines) => {
    const list = Array.isArray(lines) ? lines : [lines];
    for (const line of list) {
      if (!line) continue;
      send(ws, 904, (w) => w.u8(7).u32(0).str(tag).u8(0).str(String(line)));
    }
  };

  function resolveRoleParty(role, itemDef) {
    const rp = Number(role?.party) || 0;
    if (rp >= 1 && rp <= 6) return rp;
    const ip = Number(itemDef?.party) || 0;
    if (ip >= 1 && ip <= 6) return ip;
    return 1;
  }

  // Tìm vũ khí mục tiêu: ưu tiên slot chỉ định, mặc định ô Vũ Khí đang đeo (slot 1), nếu chưa đeo thì lấy vũ khí mạnh nhất trong túi.
  function findTargetWeapon(role, preferredSlot = null) {
    const slots = role?.inventory?.slots || [];
    const isWeaponItem = (it) => {
      if (!it || (it.count || 0) <= 0) return false;
      const d = defsById.get(it.id);
      return !!d && d.kind === 2 && d.position === 1;
    };

    if (preferredSlot !== null && preferredSlot !== undefined && preferredSlot !== '') {
      const sl = Number(preferredSlot);
      if (Number.isInteger(sl)) {
        const pick = slots.find((it) => it && it.slot === sl);
        if (isWeaponItem(pick)) return pick;
        return null;
      }
    }

    const worn = slots.find((it) => it && it.slot === 1);
    if (isWeaponItem(worn)) return worn;

    const candidates = slots
      .filter((it) => (it?.slot || 0) >= 100 && isWeaponItem(it))
      .filter((it) => {
        const d = defsById.get(it.id);
        return !d.party || !role.party || d.party === role.party;
      })
      .sort((a, b) => {
        const da = defsById.get(a.id), db = defsById.get(b.id);
        return ((db?.grade || db?.limitGrade || 0) - (da?.grade || da?.limitGrade || 0)) || ((db?.attack || 0) - (da?.attack || 0));
      });

    return candidates[0] || null;
  }

  function inspectWeaponStage(role, weaponIt) {
    if (!weaponIt) return null;
    const curDef = defsById.get(weaponIt.id);
    if (!curDef || curDef.kind !== 2 || curDef.position !== 1) return null;
    const divineSpec = sectBalance.DIVINE_WEAPONS.get(weaponIt.id) || null;
    const party = resolveRoleParty(role, curDef);
    const sectLadder = sectBalance.DIVINE_WEAPONS_BY_SECT.get(party) || [];
    const curTier = divineSpec ? divineSpec.tier : 0; // 0: Phàm/Môn Phái, 1: 220, 2: 320, 3: 450
    const stage = curTier < 3 ? ASCEND_STAGES[curTier] : null;
    const nextSpec = stage ? sectLadder.find((w) => w.tier === stage.targetTier) : null;
    const nextDef = nextSpec ? defsById.get(nextSpec.id) : null;
    return {
      weapon: weaponIt,
      curDef,
      divineSpec,
      party,
      curTier,
      stage,
      nextSpec,
      nextDef,
      forgeSoul: Math.max(0, Math.min(MAX_FORGE_SOUL, Number(weaponIt.forgeSoul) || 0)),
    };
  }

  function countAvailableIronUnits(role) {
    const refined = bagCount(role, ITEM_IDS.REFINED_DIVINE_IRON);
    const shards = bagCount(role, ITEM_IDS.DIVINE_IRON_SHARD);
    return {
      refined,
      shards,
      convertible: Math.floor(shards / SHARDS_PER_REFINED_IRON),
      totalUnits: refined + Math.floor(shards / SHARDS_PER_REFINED_IRON),
    };
  }

  function syncAfterForge(ws, weaponIt) {
    invalidateRoleCache(ws.role);
    if (weaponIt) inventory?.held?.(ws, [weaponIt]);
    onForged(ws, weaponIt);
    equipSets?.sync?.(ws);
    emitBreakthroughVfx(ws);
  }

  function refineDivineIron(ws, rawBatches = 1) {
    const r = ws.role;
    const shards = bagCount(r, ITEM_IDS.DIVINE_IRON_SHARD);
    const maxPossible = Math.floor(shards / SHARDS_PER_REFINED_IRON);
    if (maxPossible < 1) {
      const msg = `Cần tối thiểu ${SHARDS_PER_REFINED_IRON} × [Mảnh Thần Thiết] (hiện có ${shards}/${SHARDS_PER_REFINED_IRON}) để tinh luyện 1 × [Thần Thiết Tinh Luyện].`;
      notice(ws, msg);
      return { ok: false, message: msg };
    }
    const reqBatches = rawBatches === 'all' ? maxPossible : Math.max(1, Math.min(999, Math.floor(Number(rawBatches) || 1)));
    const batches = Math.min(reqBatches, maxPossible);
    const zqNeed = batches * REFINE_ZHENQI_COST;
    if (getZhenqi(r) < zqNeed) {
      const msg = `Không đủ Chân Khí để tinh luyện ${batches} khối Thần Thiết (cần ${zqNeed.toLocaleString('vi-VN')} Chân Khí).`;
      notice(ws, msg);
      return { ok: false, message: msg };
    }
    const refinedDef = defsById.get(ITEM_IDS.REFINED_DIVINE_IRON);
    inventory?.held?.(ws, [{ id: ITEM_IDS.REFINED_DIVINE_IRON }]);
    const snap = (r.inventory?.slots || []).map((x) => ({ ...x }));
    spendBagItem(r, ITEM_IDS.DIVINE_IRON_SHARD, batches * SHARDS_PER_REFINED_IRON);
    if (inventory?.grant && !inventory.grant(r, ITEM_IDS.REFINED_DIVINE_IRON, batches)) {
      r.inventory.slots = snap;
      const msg = 'Túi đồ đã đầy, hãy dọn trống ít nhất 1 ô trước khi tinh luyện Thần Thiết.';
      notice(ws, msg);
      return { ok: false, message: msg };
    }
    spendZhenqi(r, zqNeed);
    save();
    onForged(ws, null);
    const msg = `🔥 Tinh luyện thành công: tiêu hao ${batches * SHARDS_PER_REFINED_IRON} Mảnh Thần Thiết → nhận ${batches} × [${refinedDef?.name || 'Thần Thiết Tinh Luyện'}]!`;
    notice(ws, msg);
    return { ok: true, made: batches, message: msg };
  }

  function ascendWeapon(ws, { slot = null, silentChat = false } = {}) {
    const r = ws.role;
    if (!r.party || r.party < 1 || r.party > 6) {
      const msg = 'Đại hiệp cần gia nhập một trong 6 môn phái trước khi Đoán Tạo Thần Binh Trấn Phái.';
      notice(ws, msg);
      return { ok: false, message: msg };
    }
    const target = findTargetWeapon(r, slot);
    if (!target) {
      const msg = slot !== null && slot !== undefined
        ? `Không tìm thấy vũ khí hợp lệ tại ô #${slot}.`
        : 'Hãy trang bị vũ khí lên nhân vật (ô Vũ Khí) hoặc để vũ khí môn phái trong túi trước khi Đoán Tạo Thần Binh!';
      notice(ws, msg);
      return { ok: false, message: msg };
    }

    const info = inspectWeaponStage(r, target);
    if (!info || !info.stage || !info.nextDef) {
      const msg = `Vũ khí [${defsById.get(target.id)?.name || target.id}] đã đạt đỉnh phong 【Hồng Hoang Chí Tôn · Bậc 450】! Hãy dùng [Hồng Hoang Đúc Hồn Thạch] hoặc /renbinhkhi duchon để Đúc Hồn (+12%..+60% dòng ẩn).`;
      notice(ws, msg);
      return { ok: false, alreadyMax: true, message: msg };
    }

    const { curDef, stage, nextDef } = info;
    if (curDef.party && curDef.party !== r.party) {
      const msg = `Vũ khí [${curDef.name}] thuộc môn phái khác; hãy dùng /doiphai hoặc Chuyển Chức Huyền Thiết trước khi rèn Thần Binh bản môn.`;
      notice(ws, msg);
      return { ok: false, message: msg };
    }

    const effLv = Math.max(Number(r.level) || 1, (r.reincarnation || 0) > 0 || (r.ascension || 0) > 0 ? 200 : 0);
    if (effLv < stage.minLevel) {
      const msg = `Cần đạt cấp ${stage.minLevel} trở lên mới đủ nội lực Đoán Tạo lên ${stage.title}.`;
      notice(ws, msg);
      return { ok: false, message: msg };
    }

    const iron = countAvailableIronUnits(r);
    const souls = bagCount(r, ITEM_IDS.WEAPON_SOUL);
    if (iron.totalUnits < stage.refinedIron || souls < stage.soulCount) {
      const needShardsHint = Math.max(0, (stage.refinedIron - iron.refined) * SHARDS_PER_REFINED_IRON);
      const msg = `Chưa đủ nguyên liệu Đoán Tạo [${nextDef.name}] (${stage.title}): cần Thần Thiết Tinh Luyện ${iron.totalUnits}/${stage.refinedIron} (hoặc ${needShardsHint} Mảnh Thần Thiết) & Tinh Hồn Thần Binh ${souls}/${stage.soulCount}. Săn tại Phó Bản Anh Hùng/Hồng Hoang & BOSS Đại Lục!`;
      notice(ws, msg);
      if (!silentChat) chatSys(ws, '【Thợ Rèn Thần Binh】', msg);
      return { ok: false, message: msg };
    }

    if ((r.copper || 0) < stage.copper) {
      const msg = `Không đủ Đồng để khai lò Đoán Tạo (cần ${stage.copper.toLocaleString('vi-VN')} Đồng).`;
      notice(ws, msg);
      return { ok: false, message: msg };
    }

    if (getZhenqi(r) < stage.zhenqi) {
      const msg = `Không đủ Chân Khí dẫn hỏa đúc Thần Binh (cần ${stage.zhenqi.toLocaleString('vi-VN')} Chân Khí).`;
      notice(ws, msg);
      return { ok: false, message: msg };
    }

    // Tiêu hao Thần Thiết Tinh Luyện có sẵn trước, phần thiếu tự động tinh luyện từ Mảnh Thần Thiết (5:1)
    const useRefined = Math.min(iron.refined, stage.refinedIron);
    const autoConvertUnits = stage.refinedIron - useRefined;
    if (useRefined > 0) spendBagItem(r, ITEM_IDS.REFINED_DIVINE_IRON, useRefined);
    if (autoConvertUnits > 0) spendBagItem(r, ITEM_IDS.DIVINE_IRON_SHARD, autoConvertUnits * SHARDS_PER_REFINED_IRON);
    spendBagItem(r, ITEM_IDS.WEAPON_SOUL, stage.soulCount);
    r.copper = (r.copper || 0) - stage.copper;
    spendZhenqi(r, stage.zhenqi);

    const starCnt = Array.isArray(target.stars) ? target.stars.filter((s) => s > 0).length : 0;
    const gemCnt = Array.isArray(target.gems) ? target.gems.length : 0;
    const innateLv = target.innate || 0;

    preserveWeaponHeritage(target, nextDef);
    save();
    syncAfterForge(ws, target);

    const setCounts = equipSets?.counts ? equipSets.counts(r) : null;
    const setTag = setCounts ? ` · Tổ hợp S1214 [${setCounts.join('/')}/12]` : '';
    const heritageTag = `(Bảo toàn 100%: +${starCnt}★ Cường hóa · ${gemCnt} Ngọc · Thiên sinh ${innateLv}${target.forgeSoul ? ` · Đúc Hồn ${target.forgeSoul}★` : ''}${setTag})`;
    const msg = `⚒️ Đoán Tạo thành công [${curDef.name}] → 【${nextDef.name}】 (${stage.title})! ${heritageTag}`;
    notice(ws, msg);
    if (!silentChat) chatSys(ws, '【Thợ Rèn Thần Binh】', msg);

    if (stage.announce) {
      const sectName = sectBalance.SECT_BALANCE[r.party]?.name || 'Giang Hồ';
      broadcast(`【Thần Binh Xuất Thế】Đại hiệp [${r.name}] (${sectName}) tại Lò Rèn Tương Dương đã Đoán Tạo thành công 【${nextDef.name}】 (${stage.title}), kiếm khí chấn động cửu châu!`);
    }

    return {
      ok: true,
      fromId: curDef.id,
      toId: nextDef.id,
      tier: stage.targetTier,
      grade: stage.targetGrade,
      slot: target.slot,
      setCounts,
      message: msg,
    };
  }

  function temperSoul(ws, { slot = null, silentChat = false } = {}) {
    const r = ws.role;
    const target = findTargetWeapon(r, slot);
    if (!target) {
      const msg = 'Hãy trang bị Thần Binh (Bậc 220/320/450) lên ô Vũ Khí hoặc để trong túi trước khi Đúc Hồn!';
      notice(ws, msg);
      return { ok: false, message: msg };
    }
    const divineSpec = sectBalance.DIVINE_WEAPONS.get(target.id);
    const curDef = defsById.get(target.id);
    if (!divineSpec || !curDef) {
      const msg = `Vũ khí [${curDef?.name || target.id}] chưa phải Thần Binh Truyền Thuyết (Bậc 220+). Hãy thăng bậc vũ khí trước (/renbinhkhi thangbac)!`;
      notice(ws, msg);
      return { ok: false, message: msg };
    }
    const curSoul = Math.max(0, Math.min(MAX_FORGE_SOUL, Number(target.forgeSoul) || 0));
    if (curSoul >= MAX_FORGE_SOUL) {
      const msg = `Thần Binh 【${curDef.name}】 đã đạt Đúc Hồn viên mãn ${MAX_FORGE_SOUL}/${MAX_FORGE_SOUL}★ (+${Math.round(MAX_FORGE_SOUL * FORGE_SOUL_PCT_PER_LEVEL * 100)}% uy lực dòng ẩn)!`;
      notice(ws, msg);
      return { ok: false, alreadyMax: true, message: msg };
    }

    const nextRank = curSoul + 1;
    const needStones = nextRank;
    const needSouls = nextRank * 2;
    const needCopper = nextRank * 300_000;
    const needZhenqi = nextRank * 20_000;

    const haveStones = bagCount(r, ITEM_IDS.PRIMORDIAL_SOUL_STONE);
    const haveSouls = bagCount(r, ITEM_IDS.WEAPON_SOUL);
    if (haveStones < needStones || haveSouls < needSouls) {
      const msg = `Đúc Hồn Tầng ${nextRank}/${MAX_FORGE_SOUL}★ cho [${curDef.name}] cần: Hồng Hoang Đúc Hồn Thạch ${haveStones}/${needStones} & Tinh Hồn Thần Binh ${haveSouls}/${needSouls}.`;
      notice(ws, msg);
      if (!silentChat) chatSys(ws, '【Đúc Hồn Thần Binh】', msg);
      return { ok: false, message: msg };
    }
    if ((r.copper || 0) < needCopper) {
      const msg = `Không đủ Đồng để Đúc Hồn Tầng ${nextRank}★ (cần ${needCopper.toLocaleString('vi-VN')} Đồng).`;
      notice(ws, msg);
      return { ok: false, message: msg };
    }
    if (getZhenqi(r) < needZhenqi) {
      const msg = `Không đủ Chân Khí để Đúc Hồn Tầng ${nextRank}★ (cần ${needZhenqi.toLocaleString('vi-VN')} Chân Khí).`;
      notice(ws, msg);
      return { ok: false, message: msg };
    }

    spendBagItem(r, ITEM_IDS.PRIMORDIAL_SOUL_STONE, needStones);
    spendBagItem(r, ITEM_IDS.WEAPON_SOUL, needSouls);
    r.copper = (r.copper || 0) - needCopper;
    spendZhenqi(r, needZhenqi);

    target.forgeSoul = nextRank;
    target.legendaryForged = true;
    const nextHidden = computeHiddenWithSoul(curDef, nextRank);
    if (nextHidden) target.hidden = nextHidden;

    save();
    syncAfterForge(ws, target);

    const boostPct = Math.round(nextRank * FORGE_SOUL_PCT_PER_LEVEL * 100);
    const msg = `🌟 Đúc Hồn thành công! 【${curDef.name}】 đạt Đúc Hồn ${nextRank}/${MAX_FORGE_SOUL}★ — toàn bộ dòng ẩn Thần Binh tăng +${boostPct}% (bảo toàn 100% cường hóa & ngọc khảm)!`;
    notice(ws, msg);
    if (!silentChat) chatSys(ws, '【Đúc Hồn Thần Binh】', msg);
    if (nextRank >= 3) {
      broadcast(`【Đúc Hồn Hồng Hoang】Đại hiệp [${r.name}] đã tôi luyện 【${curDef.name}】 lên Đúc Hồn ${nextRank}★ (+${boostPct}% dòng ẩn Thần Binh)!`);
    }
    return { ok: true, forgeSoul: nextRank, boostPct, message: msg };
  }

  function statusLines(ws, preferredSlot = null) {
    const r = ws.role;
    const iron = countAvailableIronUnits(r);
    const souls = bagCount(r, ITEM_IDS.WEAPON_SOUL);
    const soulStones = bagCount(r, ITEM_IDS.PRIMORDIAL_SOUL_STONE);
    const setCounts = equipSets?.counts ? equipSets.counts(r) : [0, 0, 0, 0, 0];
    const target = findTargetWeapon(r, preferredSlot);
    const lines = [
      `⚒️ 【Lò Rèn Thần Binh Truyền Thuyết — Lôi Đại Thiết (Tương Dương 26:97)】`,
      `📦 Nguyên liệu: Mảnh Thần Thiết ×${iron.shards} · Thần Thiết Tinh Luyện ×${iron.refined} (tổng quy đổi ${iron.totalUnits} khối) · Tinh Hồn Thần Binh ×${souls} · Hồng Hoang Đúc Hồn Thạch ×${soulStones}`,
      `🛡️ Bộ Trang Bị Tổ Hợp (S1214): Cùng cấp ${setCounts[0]}/12 · Tím+ ${setCounts[1]}/12 · Đầy sao ${setCounts[2]}/12 · Khảm đầy ${setCounts[3]}/12 · Thiên sinh ${setCounts[4]}/12`,
    ];

    if (!target) {
      lines.push('⚔️ Vũ khí mục tiêu: Chưa đeo hoặc chưa có vũ khí môn phái trong túi.');
    } else {
      const info = inspectWeaponStage(r, target);
      const starCnt = Array.isArray(target.stars) ? target.stars.filter((s) => s > 0).length : 0;
      const gemCnt = Array.isArray(target.gems) ? target.gems.length : 0;
      const whereLabel = target.slot === 1 ? 'Đang trang bị (Slot 1)' : `Trong túi (Ô #${target.slot})`;
      lines.push(
        `⚔️ Vũ khí: 【${info.curDef.name}】 (${whereLabel}) — Cường hóa +${starCnt}★ · Khảm ${gemCnt} ngọc · Thiên sinh ${target.innate || 0} · Thăng cấp ${target.ascend || 0} · Đúc Hồn ${info.forgeSoul}/${MAX_FORGE_SOUL}★`,
      );
      if (info.stage && info.nextDef) {
        const ready = iron.totalUnits >= info.stage.refinedIron && souls >= info.stage.soulCount && (r.copper || 0) >= info.stage.copper && getZhenqi(r) >= info.stage.zhenqi;
        lines.push(
          `🔼 Bậc kế tiếp: 【${info.nextDef.name}】 (${info.stage.title}) — Cần Thần Thiết Tinh Luyện ${iron.totalUnits}/${info.stage.refinedIron}, Tinh Hồn ${souls}/${info.stage.soulCount}, ${info.stage.copper.toLocaleString('vi-VN')} Đồng, ${info.stage.zhenqi.toLocaleString('vi-VN')} Chân Khí ${ready ? '✅ (ĐỦ THĂNG BẬC!)' : ''}`,
        );
      } else {
        lines.push(`👑 Đã đạt phẩm cao nhất 【Hồng Hoang Chí Tôn · Bậc 450】!`);
      }
      if (info.divineSpec && info.forgeSoul < MAX_FORGE_SOUL) {
        const nextRank = info.forgeSoul + 1;
        lines.push(
          `🌟 Đúc Hồn Tầng ${nextRank}/${MAX_FORGE_SOUL}★ (+${Math.round(nextRank * FORGE_SOUL_PCT_PER_LEVEL * 100)}% dòng ẩn): Cần Hồng Hoang Đúc Hồn Thạch ${soulStones}/${nextRank}, Tinh Hồn ${souls}/${nextRank * 2}.`,
        );
      }
    }
    lines.push('👉 Lệnh nhanh: /renbinhkhi thangbac [ô] · /renbinhkhi duchon [ô] · /renbinhkhi ghep [sl] · /renbinhkhi bay');
    return lines;
  }

  function flyToBlacksmith(ws) {
    if (!canTeleport(ws)) return { ok: false };
    const r = ws.role;
    if (r.scene !== FORGE_NPC_SCENE) {
      if (!transfer || !transfer(ws, FORGE_NPC_SCENE)) {
        notice(ws, 'Không thể truyền tống về Tương Dương lúc này.');
        return { ok: false };
      }
    }
    r.x = FORGE_NPC_POS.x;
    r.y = FORGE_NPC_POS.y;
    if (ws.entity) moveEntity?.(ws.entity, r.x, r.y);
    send(ws, 102, (w) => w.u32(r.scene).u16(r.x).u16(r.y));
    openNpcMenu?.(ws, FORGE_NPC_POS.npcId);
    save();
    const msg = `Đã truyền tống tới Thợ Rèn Thần Binh [${FORGE_NPC_POS.name}] tại Tương Dương (${FORGE_NPC_POS.x}:${FORGE_NPC_POS.y})!`;
    notice(ws, msg);
    return { ok: true, message: msg };
  }

  // Xử lý C1246 NpcClaim(npcId, func) khi bấm dòng 1067 / 1068 tại NPC Lôi Đại Thiết (1708) & Phạm Xảo Tượng (1709)
  function handleNpcClaim(ws, npcId, func) {
    const id = Number(npcId) || 0;
    if (id !== FORGE_NPCS.LOI_DAI_THIET && id !== FORGE_NPCS.PHAM_XAO_TUONG) return false;
    const fn = Number(func) || 0;
    if (fn === NPC_FUNCS.ASCEND) {
      const res = ascendWeapon(ws);
      if (!res.ok && res.alreadyMax) {
        temperSoul(ws);
      }
      return true;
    }
    if (fn === NPC_FUNCS.SOUL_OR_REFINE) {
      const r = ws.role;
      const target = findTargetWeapon(r);
      const info = inspectWeaponStage(r, target);
      if (info?.divineSpec && info.forgeSoul < MAX_FORGE_SOUL && bagCount(r, ITEM_IDS.PRIMORDIAL_SOUL_STONE) >= info.forgeSoul + 1) {
        temperSoul(ws);
        return true;
      }
      if (id === FORGE_NPCS.LOI_DAI_THIET && bagCount(r, ITEM_IDS.DIVINE_IRON_SHARD) >= SHARDS_PER_REFINED_IRON) {
        refineDivineIron(ws, 1);
        return true;
      }
      temperSoul(ws);
      return true;
    }
    return false;
  }

  // Nhấp đúp sử dụng vật phẩm C260 trong túi:
  //   - 912403 (Hồng Hoang Đúc Hồn Thạch): kích hoạt Đúc Hồn Thần Binh ngay
  //   - 912401 (Tinh Hồn Thần Binh) / 912402 (Thần Thiết Tinh Luyện): nếu đủ nguyên liệu thăng bậc thì Đoán Tạo ngay,
  //     nếu chưa đủ thì hiển thị bảng tiến độ chi tiết mà không làm mất vật phẩm!
  function use(ws, item) {
    if (!ws?.ready || !item) return false;
    if (item.id === ITEM_IDS.PRIMORDIAL_SOUL_STONE) {
      temperSoul(ws);
      return true;
    }
    if (item.id === ITEM_IDS.WEAPON_SOUL || item.id === ITEM_IDS.REFINED_DIVINE_IRON) {
      const r = ws.role;
      const target = findTargetWeapon(r);
      const info = inspectWeaponStage(r, target);
      if (info && info.stage && info.nextDef) {
        const iron = countAvailableIronUnits(r);
        const souls = bagCount(r, ITEM_IDS.WEAPON_SOUL);
        if (
          iron.totalUnits >= info.stage.refinedIron &&
          souls >= info.stage.soulCount &&
          (r.copper || 0) >= info.stage.copper &&
          getZhenqi(r) >= info.stage.zhenqi &&
          (!info.curDef.party || info.curDef.party === r.party)
        ) {
          ascendWeapon(ws);
          return true;
        }
      }
      chatSys(ws, '【Thợ Rèn Thần Binh】', statusLines(ws));
      notice(ws, 'Đã kiểm tra tiến độ Đoán Tạo Thần Binh trên khung chat (gặp Lôi Đại Thiết 26:97 hoặc gõ /renbinhkhi).');
      return true;
    }
    return false;
  }

  return {
    use,
    refineDivineIron,
    ascendWeapon,
    temperSoul,
    statusLines,
    flyToBlacksmith,
    handleNpcClaim,
    findTargetWeapon,
    inspectWeaponStage,
  };
}

module.exports = createLegendaryForge;
module.exports.ITEM_IDS = ITEM_IDS;
module.exports.ITEMS = ITEMS;
module.exports.FORGE_NPCS = FORGE_NPCS;
module.exports.FORGE_NPC_SCENE = FORGE_NPC_SCENE;
module.exports.FORGE_NPC_POS = FORGE_NPC_POS;
module.exports.NPC_FUNCS = NPC_FUNCS;
module.exports.SHARDS_PER_REFINED_IRON = SHARDS_PER_REFINED_IRON;
module.exports.MAX_FORGE_SOUL = MAX_FORGE_SOUL;
module.exports.FORGE_SOUL_PCT_PER_LEVEL = FORGE_SOUL_PCT_PER_LEVEL;
module.exports.ASCEND_STAGES = ASCEND_STAGES;
module.exports.npcMenuRows = npcMenuRows;
module.exports.bagCount = bagCount;
module.exports.computeHiddenWithSoul = computeHiddenWithSoul;
module.exports.preserveWeaponHeritage = preserveWeaponHeritage;
module.exports.rollMonsterDrops = rollMonsterDrops;
