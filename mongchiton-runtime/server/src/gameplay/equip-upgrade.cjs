// Rèn trang bị, Hợp thành đá quý & Ghép đồ — the equipment-upgrade & synthesis systems the mirrored
// client (build 7c1bebf98598) drives:
//   • Cường hóa  (strengthen,  op 1,  C701)  → the instance `stars` array
//   • Tẩy luyện  (reroll opts, op 3,  C703 + Agree C708)
//   • Ghép trang bị tiến bậc (synth, op 5, C713) → upgrades gear to next tier, optional Tinh Phù (1005) / Hồn Phù (1006)
//   • Hợp thành đá quý (gem merge, op 8/16, C709 → S724) → 3× Loại T → 1× Loại T+1 (6101..6706)
//   • Khảm ngọc  (gem inlay/remove, C710/C711) → the instance `gems` array (all tiers 6101..6806)
//   • Đá quý đỉnh cấp (top gem advance, op 18, C712 + Ngọc Tỉ Thuần 9119 → S1370) → Loại 6 → Loại 7
//   • Thiên sinh (innate,      op 15, C704)  → the instance `innate` byte
//   • Thăng cấp  (ascend,      op 17, C717)  → the instance `ascend` byte
//   • Đục lỗ thần khí / Thần Long Phù (C2200/C2201 → S2211/S2212)
//   • Ghép NL, Mảnh Bí Kíp & Tiễn (C2202/C2203 → S2213/S722)
//   • Ghép Hộp Kinh Nghiệm Loại 1–5 (C2202/C2204 → S2213/S2214) & mở Hộp Kinh Nghiệm (2035..2039)
//   • Thẻ Thuộc Tính Cực Đại (1228 → S2210, C2205/C2206 → S2215/S722 op 24)
const cfg = require("../../data/equip-upgrade.json");
const legendaryForge = require("./legendary-forge.cjs");
const defsList = require("./inventory.cjs").itemDefinitions;
const defsById = new Map(defsList.map((d) => [d.id, d]));

// Equip packet family (chunk-XO7GRDPU `e`), shared with tuteng.cjs (engrave op 14).
const C_INFO = 700;         // u8 op · i16 slot · i32 extra
const C_STRENGTHEN = 701;   // i16 slot · i32 material · u8 extra(lucky count)
const C_REROLL = 703;       // i16 slot · i32 material · u8 extra
const C_INNATE = 704;       // i16 slot · i32 itemId (main.js innate(): 6 B)
const C_AGREE = 708;        // u8 op · i16 slot · u8 yes
const C_GEM_MERGE = 709;    // i16 slot · i32 itemId · u8 useAll (7 B)
const C_GEM_INLAY = 710;    // i16 slot · i32 equipId · i16 gem bag slot · i32 gem item id (12 B)
const C_GEM_REMOVE = 711;   // i16 slot · i32 equipId · u8 socket (7 B)
const C_GEM_ADVANCE = 712;  // i16 slot (2 B)
const C_SYNTH = 713;        // i16 slot · i32 itemId · u8 starCharm · u8 soulCharm (8 B)
const C_ASCEND = 717;       // i32 itemId · i16 slot · i32 material (10 B)
const C_ORANGE_MAKE = 1360; // i16 slot (2 B)
const C_ORANGE_RESET = 1361;// i16 slot (2 B)

const S_INFO = 720;         // u8 op · i16 slot · i32 itemId · i32 rate · i32 cost · i32 material · i32 count · i32 reward · i32 extra
const S_RESULT = 722;       // u8 op · u8 ok · i16 slot
const S_CONFIRM = 723;      // u8 op · i16 slot · old · fresh (each: u8 n · n×(u8 type, i32 val, i32 max))
const S_GEM_MERGE = 724;    // u8 ok · i32 reward · i16 made · i32 itemId · i16 back · i16 remain · i16 slot
const S_EQUIP_PANEL = 1370; // i32 itemId

// Gems / Synth / MaxCard packet family (chunk-72SAHSJT `t` & `e`).
const C_HOLE_INFO = 2200;   // i16 slot · i32 stone (6 B)
const C_HOLE_DRILL = 2201;  // i16 slot · i32 stone (6 B)
const C_MERGE_INFO = 2202;  // u8 op · i16 slot · i32 itemId (7 B)
const C_MERGE = 2203;       // i16 slot · i32 itemId · u8 luckyCount (7 B)
const C_EXP_BOX = 2204;     // i16 slot (2 B)
const C_CARD_INFO = 2205;   // i16 slot · i32 itemId (6 B)
const C_CARD = 2206;        // i16 slot · u8 pick (3 B)

const S_GEMS_PANEL = 2210;  // i32 itemId
const S_HOLE_INFO = 2211;   // i16 slot · u8 ok · u8 holes · i32 stone
const S_HOLE_RESULT = 2212; // i16 slot · u8 status · i32 stone
const S_MERGE_INFO = 2213;  // u8 op · i16 slot · i32 itemId · i32 price · i32 rate · u8 merge · u8 failed · i32 reward
const S_EXP_BOX = 2214;     // u8 ok · 3×(i32 id · i16 count) · i16 slot
const S_CARD_INFO = 2215;   // u8 ok · i16 slot · u8 n · n×(u8 wireType · i32 val · i32 max)

// op numbers (chunk-XO7GRDPU `r` + chunk-72SAHSJT `g`).
const OP_STRENGTHEN = cfg.strengthen.op;   // 1
const OP_REROLL = cfg.reroll.op;           // 3
const OP_SYNTH = 5;                        // r.Synth
const OP_MERGE_BOOK = 6;                   // g.MergeBook
const OP_GEM_MERGE = 8;                    // r.GemMerge
const OP_GEM_INLAY = 11;                   // r.GemInlay
const OP_INNATE = cfg.innate.op;           // 15
const OP_GEM_MERGE_ALL = 16;               // r.GemMergeAll
const OP_ASCEND = cfg.ascend.op;           // 17 (r.Ascend; note g.MergeArrow is also 17 on S2213/S722)
const OP_MERGE_ARROW = 17;                 // g.MergeArrow
const OP_GEM_ADVANCE = 18;                 // r.GemAdvance
const OP_MERGE_EXP_BOX = 19;               // g.MergeExpBox
const OP_MAX_OPTION = 24;                  // g.MaxOption
const OP_ORANGE_MAKE = 27;                 // r.OrangeMake
const OP_ORANGE_RESET = 28;                // r.OrangeReset

const DRILL_STONES = new Set([9231, 9604, 9742, 9743, 9781, 40187]);
const EXP_BOX_IDS = cfg.materialMerge?.expBoxIds || [2035, 2036, 2037, 2038, 2039];
const VIP_GEAR_IDS = new Set([101999, 102999, 103999, 104999, 109999, 114999]);

const SIZES = {
  [C_STRENGTHEN]: 7, [C_REROLL]: 7, [C_INNATE]: 6,
  [C_GEM_MERGE]: 7, [C_GEM_INLAY]: 12, [C_GEM_REMOVE]: 7,
  [C_GEM_ADVANCE]: 2, [C_SYNTH]: 8, [C_ASCEND]: 10,
  [C_ORANGE_MAKE]: 2, [C_ORANGE_RESET]: 2,
  [C_HOLE_INFO]: 6, [C_HOLE_DRILL]: 6, [C_MERGE_INFO]: 7,
  [C_MERGE]: 7, [C_EXP_BOX]: 2, [C_CARD_INFO]: 6, [C_CARD]: 3,
};

// opt / gem attribute type (1-7) -> the stat key this server adds in combat.
const TYPE_STAT = { 1: "atk", 2: "def", 3: "crit", 4: "dodge", 5: "hp", 6: "mp", 7: "pp" };
// hidden attribute type (`gt` in chunk-JDZN5XQZ: 1 atk, 2 def, 3 crit, 4 dodge, 5 hp, 6 pp, 7 mp).
const HIDDEN_TYPE_STAT = { 1: "atk", 2: "def", 3: "crit", 4: "dodge", 5: "hp", 6: "pp", 7: "mp" };

const clampInt = (n, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(Number(n) || 0)));
const cum = (arr, n) => { let s = 0; for (let i = 0; i < n && i < arr.length; i++) s += arr[i] || 0; return s; };
const starLevel = (it) => (Array.isArray(it?.stars) ? it.stars.filter((s) => s > 0).length : 0);
const setStarLevel = (it, level) => { if (level > 0) it.stars = Array(level).fill(1); else delete it.stars; };
const gradeOf = (d) => d?.limitGrade || d?.grade || 1;

const weaponTable = require("../../../resolved-data/client-data/weapon.json");
const WEAPON_PANEL_ITEMS = new Set([...weaponTable.bow, ...weaponTable.dongxiao].map((row) => row.itemId));
function wearable(it) {
  const d = defsById.get(it?.id);
  return !!d && d.kind === 2 && d.position > 0 && d.position < 21 && !WEAPON_PANEL_ITEMS.has(d.id);
}
function isGemItem(it) {
  const d = defsById.get(it?.id);
  return !!d && (d.kind === 6 || Boolean(cfg.gems.catalog[it.id]));
}

// Precompute equipment synthesis ladder by (position, party) sorted by limitGrade then stat power.
const BASE_KEYS = [["attack", "atk"], ["defence", "def"], ["crit", "crit"], ["dodge", "dodge"], ["hp", "hp"], ["mp", "mp"], ["sp", "pp"]];
const statPower = (d) => (d.attack || 0) * 4 + (d.defence || 0) * 4 + (d.hp || 0) + (d.mp || 0) + (d.crit || 0) * 8 + (d.dodge || 0) * 8;
const synthLadderCache = new Map();
function nextSynthDef(itemId) {
  if (itemId === 900101 && defsById.has(2011)) return defsById.get(2011);
  if (itemId === 900102 && defsById.has(2012)) return defsById.get(2012);
  const cur = defsById.get(itemId);
  if (!cur || cur.kind !== 2 || cur.position <= 0 || cur.position >= 21 || WEAPON_PANEL_ITEMS.has(cur.id)) return null;
  const key = `${cur.position}:${cur.party || 0}`;
  let ladder = synthLadderCache.get(key);
  if (!ladder) {
    const byGrade = new Map();
    for (const d of defsList) {
      if (d.kind !== 2 || d.position !== cur.position || (d.party || 0) !== (cur.party || 0)) continue;
      if (WEAPON_PANEL_ITEMS.has(d.id) || VIP_GEAR_IDS.has(d.id) || d.id >= 900000) continue;
      const g = gradeOf(d);
      const prev = byGrade.get(g);
      if (!prev || statPower(d) > statPower(prev) || (statPower(d) === statPower(prev) && d.id < prev.id)) {
        byGrade.set(g, d);
      }
    }
    ladder = [...byGrade.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]);
    synthLadderCache.set(key, ladder);
  }
  const curGrade = gradeOf(cur);
  return ladder.find((d) => gradeOf(d) > curGrade && d.id !== cur.id) || null;
}

// Material / Fragment / Arrow merge mapping for C2202 / C2203.
const MATERIAL_MERGE_OVERRIDES = {
  2001: { reward: 2002, need: 3 },
  2002: { reward: 2003, need: 3 },
  1002: { reward: 1003, need: 3 },
  1013: { reward: 9249, need: 3 },
  // 5 × Mảnh Thần Thiết (912101) -> 1 × Thần Thiết Tinh Luyện (912402), 100% thành công
  912101: { reward: 912402, need: 5, rate: 100, price: 2000 },
};
function materialMergeRecipe(itemId) {
  const d = defsById.get(itemId);
  if (!d) return null;
  const mm = cfg.materialMerge;
  // Explicit material merge overrides (e.g. 912101 Mảnh Thần Thiết -> 912402 Thần Thiết Tinh Luyện, 2001/2002, 1013)
  if (MATERIAL_MERGE_OVERRIDES[itemId]) {
    const ov = MATERIAL_MERGE_OVERRIDES[itemId];
    if (defsById.has(ov.reward)) {
      return { op: OP_MERGE_BOOK, reward: ov.reward, need: ov.need, price: ov.price ?? (mm.bookZhenqi || 500), rate: ov.rate ?? (mm.bookRate || 85) };
    }
  }
  // Arrows (kind 28): 31101..31106 -> 31201..31206 -> 31301..31306
  if (d.kind === 28) {
    const next = defsById.get(itemId + 100);
    if (!next || next.kind !== 28) return null;
    return { op: OP_MERGE_ARROW, reward: next.id, need: mm.arrowNeed || 3, price: mm.arrowZhenqi || 300, rate: mm.arrowRate || 90 };
  }
  // Skill book fragments & materials (kind 9): e.g. 52101 Mảnh Hấp Tinh Đại Pháp -> 52001 Hấp Tinh Đại Pháp
  if (d.kind === 9) {
    if (itemId >= 52100 && itemId < 55000 && defsById.has(itemId - 100)) {
      return { op: OP_MERGE_BOOK, reward: itemId - 100, need: mm.bookNeed || 5, price: mm.bookZhenqi || 800, rate: mm.bookRate || 85 };
    }
    if (/^Mảnh\s+/i.test(d.name || "")) {
      const targetName = d.name.replace(/^Mảnh\s+/i, "").trim();
      const full = defsList.find((x) => x.id !== d.id && x.name === targetName);
      if (full) {
        return { op: OP_MERGE_BOOK, reward: full.id, need: mm.bookNeed || 5, price: mm.bookZhenqi || 800, rate: mm.bookRate || 85 };
      }
    }
  }
  return null;
}

// ---- Stat bonuses that reach combat (gameplay.cjs stats() folds these into gear/passive) --------
const STAR_FACTOR = 0.291;
const hasBase = (d) => BASE_KEYS.some(([k]) => (d?.[k] || 0) > 0);
function starBonus(d, level) {
  const s = cfg.strengthen, out = { atk: 0, def: 0, hp: 0, crit: 0, dodge: 0, mp: 0, pp: 0 };
  if (level <= 0) return out;
  if (hasBase(d)) {
    for (const [k, stat] of BASE_KEYS) if ((d[k] || 0) > 0) out[stat] = Math.trunc(d[k] * level * STAR_FACTOR);
    return out;
  }
  out.hp = cum(s.hpInc, level);
  if (d.position === 1 || d.position === 2) out.atk = cum(s.atkInc, level);
  else if (d.position >= 3 && d.position <= 6) out.def = cum(s.defInc, level);
  return out;
}
function innateBonus(d, level) {
  const out = { atk: 0, def: 0, crit: 0, dodge: 0, hp: 0, mp: 0, pp: 0 };
  if (level <= 0) return out;
  if (hasBase(d)) {
    for (const [k, stat] of BASE_KEYS) if ((d[k] || 0) > 0) out[stat] = Math.ceil((d[k] * level) / 100);
    return out;
  }
  const n = cfg.innate;
  (out.crit = cum(n.critInc, level)), (out.dodge = cum(n.dodgeInc, level)), (out.hp = cum(n.hpInc, level));
  return out;
}
function ascendBonus(level) {
  const a = cfg.ascend;
  return { atk: cum(a.atkInc, level), def: cum(a.defInc, level), hp: cum(a.hpInc, level) };
}
function bonuses(role) {
  const out = { atk: 0, def: 0, hp: 0, crit: 0, dodge: 0, mp: 0, pp: 0 };
  const add = (type, val) => { const k = TYPE_STAT[type]; if (k) out[k] += Math.max(0, val || 0); };
  for (const it of role?.inventory?.slots || []) {
    if (it.slot >= 100) continue; // worn gear only
    const d = defsById.get(it.id);
    if (!d || d.kind !== 2) continue;
    const lv = Math.min(starLevel(it), cfg.strengthen.maxLevel) + (it.star11 ? 1 : 0);
    if (lv > 0) { const g = starBonus(d, lv); for (const k of Object.keys(g)) out[k] += g[k]; }
    for (const o of it.opts || []) add(o.type, o.val);
    for (const g of it.gems || []) add(g.type, g.val);
    const inn = Math.min(it.innate || 0, cfg.innate.maxLevel);
    if (inn > 0) { const g = innateBonus(d, inn); for (const k of Object.keys(g)) out[k] += g[k]; }
    const asc = Math.min(it.ascend || 0, cfg.ascend.maxLevel);
    if (asc > 0) { const g = ascendBonus(asc); out.atk += g.atk; out.def += g.def; out.hp += g.hp; }
    for (const h of it.hidden || []) {
      if (h && h.on !== false) {
        const hk = HIDDEN_TYPE_STAT[h.type];
        if (hk) out[hk] += Math.max(0, h.val || 0);
      }
    }
  }
  return out;
}

// ---- Pure helpers an admin edit (and these flows) write through ---------------------------------
function setStars(it, level) {
  if (!wearable(it)) return "Vật phẩm không phải trang bị nhân vật.";
  setStarLevel(it, clampInt(level, 0, cfg.strengthen.maxLevel));
  return null;
}
function setInnate(it, level) {
  if (!wearable(it)) return "Vật phẩm không phải trang bị nhân vật.";
  const v = clampInt(level, 0, cfg.innate.maxLevel);
  if (v > 0) it.innate = v; else delete it.innate;
  return null;
}
function setAscend(it, level) {
  if (!wearable(it)) return "Vật phẩm không phải trang bị nhân vật.";
  const v = clampInt(level, 0, cfg.ascend.maxLevel);
  if (v > 0) it.ascend = v; else delete it.ascend;
  return null;
}
function setOpts(it, lines) {
  if (!wearable(it)) return "Vật phẩm không phải trang bị nhân vật.";
  if (!Array.isArray(lines)) return "Danh sách thuộc tính không hợp lệ.";
  if (lines.length > 8) return "Tối đa 8 dòng thuộc tính.";
  const out = [];
  for (const l of lines) {
    const type = clampInt(l?.type, 1, 7);
    if (!TYPE_STAT[type]) return "Loại thuộc tính không hợp lệ (1-7).";
    out.push({ type, val: clampInt(l?.val, 0, 1_000_000) });
  }
  if (out.length) it.opts = out; else delete it.opts;
  return null;
}
function setGems(it, gems) {
  if (!wearable(it)) return "Vật phẩm không phải trang bị nhân vật.";
  if (!Array.isArray(gems)) return "Danh sách đá quý không hợp lệ.";
  if (gems.length > cfg.gems.maxSockets) return `Tối đa ${cfg.gems.maxSockets} đá quý.`;
  const out = [];
  for (const g of gems) {
    const id = clampInt(g?.id ?? g, 1, 2 ** 31 - 1);
    const info = cfg.gems.catalog[id];
    if (!info) return `Không phải đá quý khảm được (ví dụ 6101-6806).`;
    out.push({ id, type: info.type, val: info.val });
  }
  if (out.length) it.gems = out; else delete it.gems;
  return null;
}

module.exports = function createEquipUpgrade({
  send, save, inventory, self, sheet, resources, onZhenqi, onLook, invalidateRoleCache, rewardExp, random = Math.random,
}) {
  const notice = (ws, s) => send(ws, 112, (w) => w.u8(1).str(s));
  const bag = (r) => r.inventory?.slots || [];
  const itemAt = (r, slot) => bag(r).find((it) => it.slot === slot);
  const bagCount = (r, id) => bag(r).filter((it) => it.slot >= 100 && it.id === id).reduce((n, it) => n + (it.count || 0), 0);
  function getZhenqi(r) {
    if (typeof r?.zhenqi?.now === "number") return r.zhenqi.now;
    if (typeof r?.zhenqi === "number") return r.zhenqi;
    return r?.meridian?.zhenqi || 0;
  }
  function spendZhenqi(r, cost) {
    if (cost <= 0) return true;
    const cur = getZhenqi(r);
    if (cur < cost) return false;
    if (typeof r?.zhenqi?.now === "number") r.zhenqi.now = cur - cost;
    else if (typeof r?.zhenqi === "number") r.zhenqi = cur - cost;
    else r.zhenqi = { now: cur - cost, max: 1000000 };
    return true;
  }
  function spend(r, id, count) {
    let left = count;
    for (const it of bag(r)) { if (it.slot < 100 || it.id !== id || left <= 0) continue; const n = Math.min(it.count, left); it.count -= n; left -= n; }
    r.inventory.slots = bag(r).filter((it) => it.count > 0);
    return left === 0;
  }
  const refresh = (ws) => {
    invalidateRoleCache?.(ws.role);
    inventory?.snapshot?.(ws);
    inventory?.body?.(ws);
    self?.(ws);
    sheet?.(ws);
    resources?.(ws);
    onZhenqi?.(ws);
  };
  const result = (ws, op, ok, slot) => send(ws, S_RESULT, (w) => w.u8(op).u8(ok ? 1 : 0).i16(slot));

  // ---- S720 Info: what the panel shows for the loaded item -------------------------------------
  function gemTier(id) {
    if (id < 6101 || id > 6706) return 0;
    const tier = Math.floor((id - 6000) / 100), kind = id % 100;
    return tier >= 1 && tier <= 7 && kind >= 1 && kind <= 6 ? tier : 0;
  }
  function infoFor(it, op, role = null) {
    const d = it && defsById.get(it.id);
    if (op === OP_STRENGTHEN) {
      const s = cfg.strengthen, lv = Math.min(starLevel(it), s.maxLevel);
      const max = lv >= s.maxLevel;
      return { rate: max ? 0 : s.rate[lv], cost: max ? 0 : s.copper[lv], material: s.material, count: max ? 0 : s.materialCount[lv], reward: 0, extra: lv };
    }
    if (op === OP_REROLL) {
      return { rate: 10000, cost: cfg.reroll.copper, material: cfg.reroll.material, count: cfg.reroll.materialCount, reward: 0, extra: (it?.opts || []).length };
    }
    if (op === OP_INNATE) {
      const n = cfg.innate, lv = Math.min(it?.innate || 0, n.maxLevel), max = lv >= n.maxLevel;
      return { rate: max ? 0 : n.rate[lv], cost: max ? 0 : n.copper[lv], material: n.material, count: max ? 0 : n.materialCount[lv], reward: 0, extra: lv };
    }
    if (op === OP_ASCEND) {
      const a = cfg.ascend, lv = Math.min(it?.ascend || 0, a.maxLevel), max = lv >= a.maxLevel;
      return { rate: max ? 0 : a.rate[lv], cost: max ? 0 : a.copper[lv], material: a.material, count: max ? 0 : a.materialCount[lv], reward: 0, extra: lv };
    }
    if (op === OP_GEM_INLAY) {
      return { rate: 10000, cost: 0, material: 0, count: 0, reward: 0, extra: (it?.gems || []).length };
    }
    if (op === OP_GEM_MERGE || op === OP_GEM_MERGE_ALL) {
      const gm = cfg.gemMerge, tier = it ? gemTier(it.id) : 0;
      const nextId = tier >= 1 && tier <= 6 && defsById.has(it.id + 100) ? it.id + 100 : 0;
      if (!nextId) return { rate: 0, cost: 0, material: it?.id || 0, count: gm.batchSize || 3, reward: 0, extra: 0 };
      const held = op === OP_GEM_MERGE_ALL && role ? bagCount(role, it.id) : (it?.count || 0);
      const batches = Math.max(1, Math.floor(held / (gm.batchSize || 3)));
      return {
        rate: gm.rate[tier - 1] ?? 80,
        cost: (gm.zhenqi[tier - 1] ?? 500) * batches,
        material: it.id,
        count: gm.batchSize || 3,
        reward: nextId,
        extra: 0,
      };
    }
    if (op === OP_GEM_ADVANCE) {
      const ga = cfg.gemAdvance, tier = it ? gemTier(it.id) : 0;
      const nextId = tier === 6 && defsById.has(it.id + 100) ? it.id + 100 : 0;
      return nextId
        ? { rate: ga.rate || 100, cost: ga.zhenqi || 5000, material: ga.jadeItem || 9119, count: 1, reward: nextId, extra: 0 }
        : { rate: 0, cost: 0, material: ga.jadeItem || 9119, count: 1, reward: 0, extra: 0 };
    }
    if (op === OP_SYNTH) {
      const sy = cfg.synth, nextDef = it && wearable(it) ? nextSynthDef(it.id) : null;
      if (!nextDef) return { rate: 0, cost: 0, material: sy.material || 1004, count: 0, reward: 0, extra: 0 };
      const divGrade = nextDef.grade || 0;
      const forgeStage = divGrade >= 220 ? legendaryForge.ASCEND_STAGES.find((st) => st.targetGrade === divGrade) : null;
      if (role && forgeStage) {
        const haveSoul = bagCount(role, legendaryForge.ITEM_IDS.WEAPON_SOUL);
        const haveIron = bagCount(role, legendaryForge.ITEM_IDS.REFINED_DIVINE_IRON) +
          Math.floor(bagCount(role, legendaryForge.ITEM_IDS.DIVINE_IRON_SHARD) / legendaryForge.SHARDS_PER_REFINED_IRON);
        if (haveSoul >= forgeStage.soulCount && haveIron >= forgeStage.refinedIron) {
          return {
            rate: 100,
            cost: forgeStage.copper,
            material: legendaryForge.ITEM_IDS.WEAPON_SOUL,
            count: forgeStage.soulCount,
            reward: nextDef.id,
            extra: divGrade,
            legendaryStage: forgeStage,
          };
        }
      }
      const g = gradeOf(nextDef);
      return {
        rate: sy.rate || 80,
        cost: (sy.baseCopper || 20000) + g * (sy.copperPerGrade || 1500),
        material: sy.material || 1004,
        count: Math.max(2, Math.min(20, Math.ceil(g / 15))),
        reward: nextDef.id,
        extra: g,
      };
    }
    void d; return null;
  }
  function sendInfo(ws, slot, op) {
    const it = itemAt(ws.role, slot), info = infoFor(it, op, ws.role);
    if (!info) return;
    // Client quirk (main.js:38162): GemMerge panel checks al2.op === 8 even when allCheck sent op 16!
    const wireOp = op === OP_GEM_MERGE_ALL ? OP_GEM_MERGE : op;
    const validItem = op === OP_GEM_MERGE || op === OP_GEM_MERGE_ALL || op === OP_GEM_ADVANCE
      ? isGemItem(it)
      : wearable(it);
    send(ws, S_INFO, (w) => w.u8(wireOp).i16(slot).i32(it && validItem ? it.id : 0)
      .i32(info.rate).i32(info.cost).i32(info.material).i32(info.count).i32(info.reward || 0).i32(info.extra || 0));
  }

  // ---- A levelled upgrade (strengthen / innate / ascend) --------------------------------------
  function levelled(ws, slot, op, spec, luckyCount) {
    const r = ws.role, it = itemAt(r, slot);
    if (!it || !wearable(it)) { notice(ws, cfg._putText || "Hãy bỏ trang bị vào ô."); return false; }
    const cur = op === OP_STRENGTHEN ? starLevel(it) : op === OP_INNATE ? (it.innate || 0) : (it.ascend || 0);
    if (cur >= spec.maxLevel) { notice(ws, "Trang bị đã đạt cấp tối đa."); return false; }
    const need = spec.materialCount[cur], copper = spec.copper[cur];
    if (bagCount(r, spec.material) < need) { notice(ws, `Không đủ ${spec.materialName} (cần ${need}).`); return false; }
    if ((r.copper || 0) < copper) { notice(ws, `Không đủ đồng (cần ${copper.toLocaleString("vi-VN")}).`); return false; }
    let lucky = 0, rate = spec.rate[cur];
    if (op === OP_STRENGTHEN && luckyCount > 0) {
      lucky = Math.min(luckyCount, cfg.strengthen.luckyMax, bagCount(r, cfg.strengthen.luckyItem));
      rate = Math.min(10000, rate + lucky * cfg.strengthen.luckyBoost);
    }
    r.copper -= copper;
    spend(r, spec.material, need);
    if (lucky > 0) spend(r, cfg.strengthen.luckyItem, lucky);
    const ok = Math.floor(random() * 10000) < rate;
    if (ok) {
      if (op === OP_STRENGTHEN) setStarLevel(it, cur + 1);
      else if (op === OP_INNATE) it.innate = cur + 1;
      else it.ascend = cur + 1;
      notice(ws, upgradeName(op) + " thành công: " + (cur + 1) + ".");
    } else if (op === OP_STRENGTHEN && cur >= cfg.strengthen.safeLevel) {
      if (bagCount(r, cfg.strengthen.protectItem) > 0) { spend(r, cfg.strengthen.protectItem, 1); notice(ws, `${upgradeName(op)} thất bại; ${cfg.strengthen.protectName} giữ nguyên cấp ${cur}.`); }
      else { setStarLevel(it, cur - 1); notice(ws, `${upgradeName(op)} thất bại, tụt xuống cấp ${cur - 1}.`); }
    } else {
      notice(ws, upgradeName(op) + " thất bại, giữ nguyên cấp.");
    }
    save();
    refresh(ws);
    result(ws, op, ok, slot);
    sendInfo(ws, slot, op);
    return true;
  }
  const upgradeName = (op) => op === OP_STRENGTHEN ? "Cường hóa" : op === OP_INNATE ? "Thiên sinh" : op === OP_ASCEND ? "Thăng cấp" : "Nâng cấp";

  // ---- Tẩy luyện (reroll opts): roll -> S723 Confirm -> C708 Agree ------------------------------
  function rollOpts(d) {
    const rr = cfg.reroll, grade = gradeOf(d), scale = 1 + grade * rr.gradeScale;
    const n = rr.lines.min + Math.floor(random() * (rr.lines.max - rr.lines.min + 1));
    const types = rr.types.slice(), out = [];
    for (let i = 0; i < n && types.length; i++) {
      const type = types.splice(Math.floor(random() * types.length), 1)[0];
      const [lo, hi] = rr.valueByType[type] || [1, 1];
      out.push({ type, val: Math.max(1, Math.round((lo + random() * (hi - lo)) * scale)) });
    }
    return out;
  }
  function optMax(type, d = null) {
    const rr = cfg.reroll, [, hi] = rr.valueByType[type] || [1, 1];
    const grade = d ? gradeOf(d) : 1;
    const scaled = Math.round(hi * (1 + grade * rr.gradeScale));
    const defMax = d?.optMax?.[type - 1] || 0;
    return Math.max(scaled, defMax);
  }
  function confirm(ws, slot, oldOpts, newOpts, d = null) {
    const list = (w, opts) => { w.u8(opts.length); for (const o of opts) w.u8(o.type).i32(o.val).i32(Math.max(o.val, optMax(o.type, d))); };
    send(ws, S_CONFIRM, (w) => { w.u8(OP_REROLL).i16(slot); list(w, oldOpts); list(w, newOpts); });
  }
  function reroll(ws, slot) {
    const r = ws.role, it = itemAt(r, slot);
    ws.equipReroll = null;
    if (!it || !wearable(it)) { notice(ws, "Hãy bỏ trang bị vào ô."); result(ws, OP_REROLL, 0, slot); return; }
    const rr = cfg.reroll;
    if (bagCount(r, rr.material) < rr.materialCount) { notice(ws, `Không đủ ${rr.materialName} (cần ${rr.materialCount}).`); result(ws, OP_REROLL, 0, slot); return; }
    if ((r.copper || 0) < rr.copper) { notice(ws, `Không đủ đồng (cần ${rr.copper.toLocaleString("vi-VN")}).`); result(ws, OP_REROLL, 0, slot); return; }
    r.copper -= rr.copper;
    spend(r, rr.material, rr.materialCount);
    const d = defsById.get(it.id);
    const fresh = rollOpts(d);
    ws.equipReroll = { slot, id: it.id, opts: fresh };
    save();
    confirm(ws, slot, it.opts || [], fresh, d);
  }
  function agree(ws, slot, yes) {
    const p = ws.equipReroll;
    ws.equipReroll = null;
    const it = itemAt(ws.role, slot);
    let applied = false;
    if (p && p.slot === slot && it && it.id === p.id && wearable(it)) {
      if (yes) { it.opts = p.opts; applied = true; notice(ws, "Tẩy luyện thành công, đã đổi thuộc tính mới."); }
      else notice(ws, "Giữ lại thuộc tính cũ.");
      save();
      refresh(ws);
    }
    result(ws, OP_REROLL, applied ? 1 : 0, slot);
    sendInfo(ws, slot, OP_REROLL);
  }

  // ---- Khảm ngọc (gem inlay / remove) ----------------------------------------------------------
  function gemInlay(ws, slot, gemId, gemSlot) {
    const r = ws.role, it = itemAt(r, slot);
    if (!it || !wearable(it)) { notice(ws, "Hãy bỏ trang bị vào ô."); result(ws, OP_GEM_INLAY, 0, slot); return; }
    const info = cfg.gems.catalog[gemId];
    if (!info) { notice(ws, "Vật phẩm này không phải đá quý khảm được."); result(ws, OP_GEM_INLAY, 0, slot); return; }
    it.gems ||= [];
    if (it.gems.length >= cfg.gems.maxSockets) { notice(ws, `Trang bị đã khảm đủ ${cfg.gems.maxSockets} ô.`); result(ws, OP_GEM_INLAY, 0, slot); return; }
    if (!spend(r, gemId, 1)) { notice(ws, "Không có đá quý này trong túi."); result(ws, OP_GEM_INLAY, 0, slot); return; }
    void gemSlot;
    it.gems.push({ id: gemId, type: info.type, val: info.val });
    save();
    refresh(ws);
    result(ws, OP_GEM_INLAY, 1, slot);
    notice(ws, `Đã khảm ${info.name}.`);
  }
  function gemRemove(ws, slot, socket) {
    const r = ws.role, it = itemAt(r, slot);
    if (!it || !wearable(it) || !Array.isArray(it.gems) || socket < 0 || socket >= it.gems.length) { result(ws, OP_GEM_INLAY, 0, slot); return; }
    const gem = it.gems[socket];
    if (inventory?.grant && !inventory.grant(r, gem.id, 1)) {
      notice(ws, "Túi đồ đã đầy, không thể tháo đá quý.");
      result(ws, OP_GEM_INLAY, 0, slot);
      return;
    }
    it.gems.splice(socket, 1);
    if (!it.gems.length) delete it.gems;
    save();
    refresh(ws);
    result(ws, OP_GEM_INLAY, 1, slot);
    notice(ws, "Đã tháo đá quý về túi.");
  }

  // ---- Hợp thành đá quý (C709 -> S724) & Đá quý đỉnh cấp (C712 -> S722) -------------------------
  function gemMerge(ws, slot, itemId, useAll) {
    const r = ws.role, it = itemAt(r, slot);
    const sendMerge = (ok, reward = 0, made = 0, back = 0, remain = 0) =>
      send(ws, S_GEM_MERGE, (w) => w.u8(ok ? 1 : 0).i32(reward).i16(made).i32(itemId).i16(back).i16(remain).i16(slot));
    if (!it || slot < 100 || it.id !== itemId || !isGemItem(it)) {
      notice(ws, "Hãy đặt đá quý hợp lệ trong túi vào ô hợp thành.");
      sendMerge(false);
      return;
    }
    const gm = cfg.gemMerge, batchSize = gm.batchSize || 3, tier = gemTier(itemId);
    const reward = tier >= 1 && tier <= 6 && defsById.has(itemId + 100) ? itemId + 100 : 0;
    if (!reward) {
      notice(ws, "Đá quý này đã đạt phẩm cấp tối đa.");
      sendMerge(false);
      return;
    }
    const pool = useAll ? bagCount(r, itemId) : it.count;
    const batches = Math.floor(pool / batchSize);
    if (batches < 1) {
      notice(ws, `Không đủ ${batchSize} viên đá quý cùng loại để hợp thành.`);
      sendMerge(false);
      return;
    }
    const zqCost = (gm.zhenqi[tier - 1] ?? 500) * batches;
    if (getZhenqi(r) < zqCost) {
      notice(ws, `Chân khí không đủ (cần ${zqCost.toLocaleString("vi-VN")}).`);
      sendMerge(false);
      return;
    }
    const rate = gm.rate[tier - 1] ?? 80;
    let made = 0, back = 0;
    for (let i = 0; i < batches; i++) {
      if (Math.floor(random() * 100) < rate) made++;
      else back++; // thất bại: tốn 2 viên, hoàn trả 1 viên
    }
    const remain = pool - batches * batchSize;
    const netConsumed = batches * batchSize - back;

    // Stage bag mutation first so full bag never loses gems!
    const snapshotSlots = bag(r).map((x) => ({ ...x }));
    if (useAll) spend(r, itemId, netConsumed);
    else {
      it.count -= netConsumed;
      r.inventory.slots = bag(r).filter((x) => x.count > 0);
    }
    if (made > 0 && inventory?.grant && !inventory.grant(r, reward, made)) {
      r.inventory.slots = snapshotSlots;
      notice(ws, "Túi đồ đã đầy, không thể nhận đá quý hợp thành.");
      sendMerge(false);
      return;
    }
    spendZhenqi(r, zqCost);
    save();
    refresh(ws);
    sendMerge(true, reward, made, back, remain);
    const rewardName = defsById.get(reward)?.name || "Đá quý mới";
    notice(ws, made > 0
      ? `Hợp thành đá quý hoàn tất: nhận ${made} × ${rewardName}${back > 0 ? ` (hoàn trả ${back} viên)` : ""}!`
      : `Hợp thành thất bại, đã hoàn trả ${back} viên đá quý.`);
  }

  function gemAdvance(ws, slot) {
    const r = ws.role, it = itemAt(r, slot), ga = cfg.gemAdvance;
    if (!it || slot < 100 || gemTier(it.id) !== 6 || !defsById.has(it.id + 100)) {
      notice(ws, "Hãy đặt đá quý Loại 6 (6601–6606) vào ô hợp thành đỉnh cấp.");
      result(ws, OP_GEM_ADVANCE, 0, slot);
      return;
    }
    const jadeId = ga.jadeItem || 9119;
    if (bagCount(r, jadeId) < 1) {
      notice(ws, `Không có ${ga.jadeName || "Ngọc Tỉ Thuần"} trong túi.`);
      result(ws, OP_GEM_ADVANCE, 0, slot);
      return;
    }
    const zqCost = ga.zhenqi || 5000;
    if (getZhenqi(r) < zqCost) {
      notice(ws, `Chân khí không đủ (cần ${zqCost.toLocaleString("vi-VN")}).`);
      result(ws, OP_GEM_ADVANCE, 0, slot);
      return;
    }
    const reward = it.id + 100;
    const snapshotSlots = bag(r).map((x) => ({ ...x }));
    it.count -= 1;
    r.inventory.slots = bag(r).filter((x) => x.count > 0);
    spend(r, jadeId, 1);
    if (inventory?.grant && !inventory.grant(r, reward, 1)) {
      r.inventory.slots = snapshotSlots;
      notice(ws, "Túi đồ đã đầy, không thể nhận đá quý Loại 7.");
      result(ws, OP_GEM_ADVANCE, 0, slot);
      return;
    }
    spendZhenqi(r, zqCost);
    save();
    refresh(ws);
    result(ws, OP_GEM_ADVANCE, 1, slot);
    notice(ws, `Chúc mừng! Đã luyện thành công ${defsById.get(reward)?.name || "Đá Quý Loại 7"}!`);
  }

  // ---- Ghép trang bị tiến bậc (C713 -> S722 op 5) -----------------------------------------------
  function equipSynth(ws, slot, itemId, useStarCharm, useSoulCharm) {
    const r = ws.role, it = itemAt(r, slot), sy = cfg.synth;
    if (!it || it.id !== itemId || !wearable(it)) {
      notice(ws, "Hãy đặt trang bị hợp lệ vào ô ghép tiến bậc.");
      result(ws, OP_SYNTH, 0, slot);
      return;
    }
    const info = infoFor(it, OP_SYNTH, r);
    if (!info || !info.reward) {
      notice(ws, "Trang bị này đã đạt bậc cao nhất, không thể ghép tiến bậc thêm.");
      result(ws, OP_SYNTH, 0, slot);
      return;
    }
    if ((r.copper || 0) < info.cost) {
      notice(ws, `Không đủ đồng (cần ${info.cost.toLocaleString("vi-VN")}).`);
      result(ws, OP_SYNTH, 0, slot);
      return;
    }
    if (bagCount(r, info.material) < info.count) {
      const matLabel = defsById.get(info.material)?.name || sy.materialName || "Đá Thăng Cấp";
      notice(ws, `Không đủ ${matLabel} (cần ${info.count}).`);
      result(ws, OP_SYNTH, 0, slot);
      return;
    }
    const isLegendaryPath = Boolean(info.legendaryStage);
    const hasStar = isLegendaryPath || (useStarCharm && bagCount(r, sy.starCharm) > 0);
    const hasSoul = isLegendaryPath || (useSoulCharm && bagCount(r, sy.soulCharm) > 0);
    r.copper -= info.cost;
    spend(r, info.material, info.count);
    if (isLegendaryPath) {
      const needIron = info.legendaryStage.refinedIron;
      const useRefined = Math.min(bagCount(r, legendaryForge.ITEM_IDS.REFINED_DIVINE_IRON), needIron);
      const useShards = (needIron - useRefined) * legendaryForge.SHARDS_PER_REFINED_IRON;
      if (useRefined > 0) spend(r, legendaryForge.ITEM_IDS.REFINED_DIVINE_IRON, useRefined);
      if (useShards > 0) spend(r, legendaryForge.ITEM_IDS.DIVINE_IRON_SHARD, useShards);
    } else {
      if (hasStar) spend(r, sy.starCharm, 1);
      if (hasSoul) spend(r, sy.soulCharm, 1);
    }

    const rate = hasSoul ? (sy.soulRate || 100) : info.rate;
    const ok = Math.floor(random() * 100) < rate;
    if (ok) {
      const nextDef = defsById.get(info.reward);
      if (hasStar && ((nextDef?.grade || 0) >= 220 || it.legendaryForged)) {
        legendaryForge.preserveWeaponHeritage(it, nextDef);
      } else {
        it.id = info.reward;
        if (nextDef?.quality > (it.quality || 0)) it.quality = nextDef.quality;
        if (nextDef?.durability) { it.dur = nextDef.durability; it.durMax = nextDef.durability; }
        if (!hasStar) {
          delete it.stars;
          delete it.innate;
          delete it.ascend;
          delete it.opts;
          delete it.gems;
        }
        if (Array.isArray(nextDef?.presetHidden) && nextDef.presetHidden.length) {
          it.hidden = legendaryForge.computeHiddenWithSoul(nextDef, it.forgeSoul || 0);
        }
      }
      inventory?.held?.(ws, [it]);
      if (slot < 100 && (nextDef?.model || nextDef?.look)) onLook?.(ws);
      notice(ws, `Ghép tiến bậc thành công: [${nextDef?.name || info.reward}]${hasStar ? " (bảo toàn 100% sao cường hóa, ngọc khảm & thiên sinh)" : ""}!`);
    } else {
      notice(ws, "Ghép tiến bậc thất bại, trang bị gốc được giữ nguyên.");
    }
    save();
    refresh(ws);
    result(ws, OP_SYNTH, ok ? 1 : 0, slot);
  }

  // ---- Luyện trang bị Cam (C1360/C1361 -> S722 op 27/28) ----------------------------------------
  function orangeForge(ws, slot, isReset) {
    const r = ws.role, it = itemAt(r, slot);
    const op = isReset ? OP_ORANGE_RESET : OP_ORANGE_MAKE;
    const matId = isReset ? 9169 : 9168;
    if (!it || !wearable(it)) {
      notice(ws, "Hãy đặt trang bị vào ô luyện chế.");
      result(ws, op, 0, slot);
      return;
    }
    if (bagCount(r, matId) < 1) {
      notice(ws, `Không có ${defsById.get(matId)?.name || "đá luyện trang bị Cam"} trong túi.`);
      result(ws, op, 0, slot);
      return;
    }
    spend(r, matId, 1);
    it.quality = 5; // Cam truyền thuyết
    const d = defsById.get(it.id);
    const legendTypes = [1, 2, 3, 4, 5];
    const pickType = legendTypes[Math.floor(random() * legendTypes.length)];
    const maxVal = Math.round(optMax(pickType, d) * 1.35);
    it.opts = Array.isArray(it.opts) && it.opts.length ? it.opts.slice(0, 5) : rollOpts(d).slice(0, 4);
    it.opts[0] = { type: pickType, val: maxVal };
    save();
    refresh(ws);
    result(ws, op, 1, slot);
    notice(ws, isReset ? "Đã tái tạo dòng truyền thuyết trang bị Cam!" : "Chúc mừng! Đã đúc thành công Trang Bị Cam Truyền Thuyết!");
  }

  // ---- Đục lỗ Thần Long Phù / Thần Khí (C2200/C2201 -> S2211/S2212) -----------------------------
  function holeInfo(ws, slot, stone) {
    const it = itemAt(ws.role, slot);
    if (!it || !DRILL_STONES.has(stone)) return;
    const holes = clampInt(it.holes ?? (it.gems?.length || 0), 0, cfg.gems.maxSockets);
    send(ws, S_HOLE_INFO, (w) => w.i16(slot).u8(1).u8(holes).i32(stone));
  }
  function holeDrill(ws, slot, stone) {
    const r = ws.role, it = itemAt(r, slot);
    if (!it || !DRILL_STONES.has(stone)) {
      send(ws, S_HOLE_RESULT, (w) => w.i16(slot).u8(0).i32(stone));
      return;
    }
    const cur = clampInt(it.holes ?? (it.gems?.length || 0), 0, cfg.gems.maxSockets);
    if (cur >= cfg.gems.maxSockets) {
      notice(ws, `Vật phẩm đã đục tối đa ${cfg.gems.maxSockets} lỗ.`);
      send(ws, S_HOLE_RESULT, (w) => w.i16(slot).u8(0).i32(stone));
      return;
    }
    if (!spend(r, stone, 1)) {
      notice(ws, "Không có đá đục lỗ trong túi.");
      send(ws, S_HOLE_RESULT, (w) => w.i16(slot).u8(0).i32(stone));
      return;
    }
    it.holes = cur + 1;
    save();
    refresh(ws);
    send(ws, S_HOLE_RESULT, (w) => w.i16(slot).u8(1).i32(stone));
    notice(ws, `Đục lỗ thành công (${it.holes}/${cfg.gems.maxSockets} lỗ)!`);
  }

  // ---- Ghép NL, Mảnh Bí Kíp, Tiễn & Hộp Kinh Nghiệm (C2202..2204 -> S2213/S2214) ----------------
  function sendMergeInfo(ws, op, slot, itemId) {
    const r = ws.role, it = itemAt(r, slot), mm = cfg.materialMerge;
    if (!it || slot < 100 || it.id !== itemId) return;
    if (op === OP_MERGE_EXP_BOX) {
      const idx = EXP_BOX_IDS.indexOf(itemId);
      const reward = idx >= 0 && idx < EXP_BOX_IDS.length - 1 ? EXP_BOX_IDS[idx + 1] : 0;
      if (!reward) {
        notice(ws, "Hộp Kinh Nghiệm Loại 5 đã là cấp cao nhất, hãy nhấp đúp để nhận 60.000.000 EXP!");
        return;
      }
      const batches = Math.max(1, Math.floor(it.count / 3));
      const price = (mm.expBoxCopper[idx] ?? 20000) * batches;
      const rate = mm.expBoxRate[idx] ?? 85;
      send(ws, S_MERGE_INFO, (w) => w.u8(op).i16(slot).i32(itemId).i32(price).i32(rate).u8(1).u8(2).i32(reward));
      return;
    }
    const recipe = materialMergeRecipe(itemId);
    if (!recipe || recipe.op !== op) {
      notice(ws, "Vật phẩm này chưa có công thức ghép lên cấp cao hơn.");
      return;
    }
    send(ws, S_MERGE_INFO, (w) => w.u8(op).i16(slot).i32(itemId).i32(recipe.price).i32(recipe.rate).u8(1).u8(recipe.need - 1).i32(recipe.reward));
  }

  function materialMerge(ws, slot, itemId, luckyCount) {
    const r = ws.role, it = itemAt(r, slot), mm = cfg.materialMerge;
    const recipe = materialMergeRecipe(itemId);
    const op = recipe?.op || OP_MERGE_BOOK;
    if (!it || slot < 100 || it.id !== itemId || !recipe) {
      notice(ws, "Nguyên liệu đặt vào không hợp lệ.");
      result(ws, op, 0, slot);
      return;
    }
    if (bagCount(r, itemId) < recipe.need) {
      notice(ws, `Không đủ ${recipe.need} × ${defsById.get(itemId)?.name || "nguyên liệu"} để ghép.`);
      result(ws, op, 0, slot);
      return;
    }
    if (getZhenqi(r) < recipe.price) {
      notice(ws, `Chân khí không đủ (cần ${recipe.price.toLocaleString("vi-VN")}).`);
      result(ws, op, 0, slot);
      return;
    }
    const luckyId = mm.luckyItem || 1011;
    const usedLucky = luckyCount > 0 ? Math.min(luckyCount, mm.luckyMax || 9, bagCount(r, luckyId)) : 0;
    const rate = Math.min(100, recipe.rate + usedLucky * (mm.luckyBoost || 10));
    const ok = Math.floor(random() * 100) < rate;

    const snapshotSlots = bag(r).map((x) => ({ ...x }));
    // Thành công tốn đủ `need`; thất bại chỉ mất 1 nguyên liệu chính, hoàn trả `need - 1` phụ liệu (đúng mô tả bảng client!)
    spend(r, itemId, ok ? recipe.need : 1);
    if (usedLucky > 0) spend(r, luckyId, usedLucky);
    if (ok && inventory?.grant && !inventory.grant(r, recipe.reward, 1)) {
      r.inventory.slots = snapshotSlots;
      notice(ws, "Túi đồ đã đầy, không thể nhận thành phẩm.");
      result(ws, op, 0, slot);
      return;
    }
    spendZhenqi(r, recipe.price);
    save();
    refresh(ws);
    result(ws, op, ok ? 1 : 0, slot);
    notice(ws, ok
      ? `Ghép thành công: nhận 1 × ${defsById.get(recipe.reward)?.name || "thành phẩm"}!`
      : "Ghép thất bại, đã hoàn trả nguyên liệu phụ.");
  }

  function expBoxMerge(ws, slot) {
    const r = ws.role, it = itemAt(r, slot), mm = cfg.materialMerge;
    const fail = (msg) => {
      if (msg) notice(ws, msg);
      result(ws, OP_MERGE_EXP_BOX, 0, slot);
      send(ws, S_EXP_BOX, (w) => w.u8(0));
    };
    if (!it || slot < 100) return fail("Hãy đặt Hộp Kinh Nghiệm vào ô ghép.");
    const itemId = it.id, idx = EXP_BOX_IDS.indexOf(itemId);
    const reward = idx >= 0 && idx < EXP_BOX_IDS.length - 1 ? EXP_BOX_IDS[idx + 1] : 0;
    if (!reward) return fail("Hộp Kinh Nghiệm Loại 5 đã đạt phẩm cao nhất.");
    const batches = Math.floor(it.count / 3);
    if (batches < 1) return fail("Cần tối thiểu 3 Hộp Kinh Nghiệm cùng ô để ghép.");
    const cost = (mm.expBoxCopper[idx] ?? 20000) * batches;
    if ((r.copper || 0) < cost) return fail(`Không đủ đồng (cần ${cost.toLocaleString("vi-VN")}).`);

    const rate = mm.expBoxRate[idx] ?? 85;
    let made = 0, back = 0;
    for (let i = 0; i < batches; i++) {
      if (Math.floor(random() * 100) < rate) made++;
      else back++;
    }
    const remain = it.count - batches * 3;
    const netConsumed = batches * 3 - back;

    const snapshotSlots = bag(r).map((x) => ({ ...x }));
    it.count -= netConsumed;
    r.inventory.slots = bag(r).filter((x) => x.count > 0);
    if (made > 0 && inventory?.grant && !inventory.grant(r, reward, made)) {
      r.inventory.slots = snapshotSlots;
      return fail("Túi đồ đã đầy, không thể nhận Hộp Kinh Nghiệm mới.");
    }
    r.copper -= cost;
    save();
    refresh(ws);
    result(ws, OP_MERGE_EXP_BOX, 1, slot);
    send(ws, S_EXP_BOX, (w) => w.u8(1)
      .i32(reward).i16(made)
      .i32(itemId).i16(back)
      .i32(itemId).i16(remain)
      .i16(slot));
    notice(ws, `Ghép Hộp Kinh Nghiệm: nhận ${made} × ${defsById.get(reward)?.name || "Hộp KN mới"}${back > 0 ? `, trả về ${back}` : ""}.`);
  }

  // ---- Thẻ Thuộc Tính Cực Đại (1228, C2205/C2206 -> S2215/S722 op 24) ---------------------------
  // Client gm-card maps wire attribute types via chunk-72SAHSJT `m`: 1..4 = atk/def/crit/dodge, 7=hp, 8=mp, 9=pp.
  const toCardWireType = (t) => (t >= 5 ? t + 2 : t);
  function sendCardInfo(ws, slot, itemId) {
    const r = ws.role, it = itemAt(r, slot);
    if (!it || it.id !== itemId || !wearable(it)) {
      notice(ws, "Hãy đặt trang bị nhân vật hợp lệ vào ô.");
      send(ws, S_CARD_INFO, (w) => w.u8(0).i16(slot).u8(0));
      return;
    }
    const d = defsById.get(it.id);
    if (!Array.isArray(it.opts) || it.opts.length === 0) {
      it.opts = rollOpts(d);
      save();
      refresh(ws);
    }
    const rows = it.opts.slice(0, 9).map((o) => {
      const m = Math.max(o.val, optMax(o.type, d));
      return { wireType: toCardWireType(o.type), val: o.val, max: m };
    });
    send(ws, S_CARD_INFO, (w) => {
      w.u8(1).i16(slot).u8(rows.length);
      for (const row of rows) w.u8(row.wireType).i32(row.val).i32(row.max);
    });
  }

  function applyMaxCard(ws, slot, pick) {
    const r = ws.role, it = itemAt(r, slot), cardId = cfg.maxCard?.cardItem || 1228;
    if (!it || !wearable(it) || !Array.isArray(it.opts) || pick < 1 || pick > it.opts.length) {
      notice(ws, "Hãy chọn dòng thuộc tính hợp lệ để nâng lên Cực Đại.");
      result(ws, OP_MAX_OPTION, 0, slot);
      return;
    }
    if (bagCount(r, cardId) < 1) {
      notice(ws, "Không có Thẻ Thuộc Tính (1228) trong túi.");
      result(ws, OP_MAX_OPTION, 0, slot);
      return;
    }
    const d = defsById.get(it.id), line = it.opts[pick - 1];
    const targetMax = Math.max(line.val, optMax(line.type, d));
    if (line.val >= targetMax) {
      notice(ws, "Dòng thuộc tính này đã đạt giá trị [Cực Đại].");
      result(ws, OP_MAX_OPTION, 0, slot);
      return;
    }
    spend(r, cardId, 1);
    line.val = targetMax;
    save();
    refresh(ws);
    result(ws, OP_MAX_OPTION, 1, slot);
    sendCardInfo(ws, slot, it.id);
    notice(ws, `Đã nâng thuộc tính dòng #${pick} của [${d?.name || "trang bị"}] lên [Cực Đại +${targetMax}]!`);
  }

  // ---- Bag item activation hook (Ngọc Tỉ Thuần 9119, Thẻ Thuộc Tính 1228, Đá Đục Lỗ, Hộp KN) ----
  function use(ws, item, count = 1) {
    if (!ws?.ready || !item) return false;
    if (item.id === (cfg.gemAdvance?.jadeItem || 9119)) {
      send(ws, S_EQUIP_PANEL, (w) => w.i32(item.id));
      return true;
    }
    if (item.id === (cfg.maxCard?.cardItem || 1228) || DRILL_STONES.has(item.id)) {
      send(ws, S_GEMS_PANEL, (w) => w.i32(item.id));
      return true;
    }
    const expPerBox = cfg.materialMerge?.expBoxValues?.[item.id];
    if (expPerBox && EXP_BOX_IDS.includes(item.id)) {
      const n = clampInt(count, 1, item.count || 1);
      const gain = expPerBox * n;
      item.count -= n;
      if (rewardExp) rewardExp(ws, gain);
      else ws.role.exp = (ws.role.exp || 0) + gain;
      save();
      refresh(ws);
      notice(ws, `Đã mở ${n} × ${defsById.get(item.id)?.name || "Hộp Kinh Nghiệm"}, nhận +${gain.toLocaleString("vi-VN")} Kinh Nghiệm!`);
      return true;
    }
    return false;
  }

  function handle(ws, id, b) {
    if (id === C_INFO) {
      if (b.length !== 7) throw Error("equip info length");
      const op = b[0];
      if (![OP_STRENGTHEN, OP_REROLL, OP_INNATE, OP_ASCEND, OP_GEM_INLAY, OP_GEM_MERGE, OP_GEM_MERGE_ALL, OP_GEM_ADVANCE, OP_SYNTH].includes(op)) return false;
      if (ws.ready) sendInfo(ws, b.readInt16BE(1), op);
      return true;
    }
    if (id === C_AGREE) {
      if (b.length !== 4) throw Error("equip agree length");
      if (b[0] !== OP_REROLL) return false;
      if (ws.ready) agree(ws, b.readInt16BE(1), b[3] !== 0);
      return true;
    }
    if (SIZES[id] === undefined) return false;
    if (b.length !== SIZES[id]) throw Error("equip packet length");
    if (!ws.ready) return true;
    if (id === C_ASCEND) { levelled(ws, b.readInt16BE(4), OP_ASCEND, cfg.ascend, 0); return true; }
    if (id === C_MERGE_INFO) { sendMergeInfo(ws, b[0], b.readInt16BE(1), b.readInt32BE(3)); return true; }
    const slot = b.readInt16BE(0);
    if (id === C_STRENGTHEN) levelled(ws, slot, OP_STRENGTHEN, cfg.strengthen, b[6]);
    else if (id === C_INNATE) levelled(ws, slot, OP_INNATE, cfg.innate, 0);
    else if (id === C_REROLL) reroll(ws, slot);
    else if (id === C_GEM_INLAY) gemInlay(ws, slot, b.readInt32BE(8), b.readInt16BE(6));
    else if (id === C_GEM_REMOVE) gemRemove(ws, slot, b[6]);
    else if (id === C_GEM_MERGE) gemMerge(ws, slot, b.readInt32BE(2), b[6] !== 0);
    else if (id === C_GEM_ADVANCE) gemAdvance(ws, slot);
    else if (id === C_SYNTH) equipSynth(ws, slot, b.readInt32BE(2), b[6] !== 0, b[7] !== 0);
    else if (id === C_ORANGE_MAKE) orangeForge(ws, slot, false);
    else if (id === C_ORANGE_RESET) orangeForge(ws, slot, true);
    else if (id === C_HOLE_INFO) holeInfo(ws, slot, b.readInt32BE(2));
    else if (id === C_HOLE_DRILL) holeDrill(ws, slot, b.readInt32BE(2));
    else if (id === C_MERGE) materialMerge(ws, slot, b.readInt32BE(2), b[6]);
    else if (id === C_EXP_BOX) expBoxMerge(ws, slot);
    else if (id === C_CARD_INFO) sendCardInfo(ws, slot, b.readInt32BE(2));
    else if (id === C_CARD) applyMaxCard(ws, slot, b[2]);
    return true;
  }

  return {
    handle,
    use,
    bonuses,
    login(ws) { void ws; },
    setStars, setInnate, setAscend, setOpts, setGems, starLevel,
    costOf: (op, level) => infoFor({ stars: Array(level || 0).fill(1), innate: level || 0, ascend: level || 0 }, op),
  };
};

// Pure exports (admin, tests, codec, docs read the same numbers).
module.exports.bonuses = bonuses;
module.exports.setStars = setStars;
module.exports.setInnate = setInnate;
module.exports.setAscend = setAscend;
module.exports.setOpts = setOpts;
module.exports.setGems = setGems;
module.exports.starLevel = starLevel;
module.exports.starBonus = starBonus;
module.exports.innateBonus = innateBonus;
module.exports.ascendBonus = ascendBonus;
module.exports.nextSynthDef = nextSynthDef;
module.exports.materialMergeRecipe = materialMergeRecipe;
module.exports.TYPE_STAT = TYPE_STAT;
module.exports.wearable = wearable;
module.exports.cfg = cfg;
module.exports.packets = {
  C_INFO, C_STRENGTHEN, C_REROLL, C_INNATE, C_AGREE,
  C_GEM_MERGE, C_GEM_INLAY, C_GEM_REMOVE, C_GEM_ADVANCE, C_SYNTH, C_ASCEND,
  C_ORANGE_MAKE, C_ORANGE_RESET,
  C_HOLE_INFO, C_HOLE_DRILL, C_MERGE_INFO, C_MERGE, C_EXP_BOX, C_CARD_INFO, C_CARD,
  S_INFO, S_RESULT, S_CONFIRM, S_GEM_MERGE, S_EQUIP_PANEL,
  S_GEMS_PANEL, S_HOLE_INFO, S_HOLE_RESULT, S_MERGE_INFO, S_EXP_BOX, S_CARD_INFO,
  OP_STRENGTHEN, OP_REROLL, OP_SYNTH, OP_GEM_MERGE, OP_GEM_MERGE_ALL, OP_GEM_INLAY,
  OP_INNATE, OP_ASCEND, OP_GEM_ADVANCE, OP_MERGE_BOOK, OP_MERGE_ARROW, OP_MERGE_EXP_BOX, OP_MAX_OPTION,
  sizes: SIZES,
};
