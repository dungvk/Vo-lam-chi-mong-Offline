// Rèn Luyện Nhục Thân (Lianti) — system 5 của cửa sổ nhân vật ("Mạch / Rèn luyện / Cảnh Giới / Đan điền").
// Giao thức giải mã trực tiếp từ client build 7c1bebf98598 (chunk-R36NKMCD.js D/B, m-ren-luyen-D4O5S5ZC.js):
//   C 740 Open   (u8 system=5, u32 version)
//   C 745 Lianti (u8 op, i32 val) — op: 1 = Feed (ăn dược liệu rèn thể), 2 = Upgrade (Bồ Đề Đơn), 3 = UpgradeMagic (Bồ Đề Đơn thần kỳ)
//   S 750 Config (u8 system=5, u32 version, ...D(l))
//   S 757 State  (u8 realm, i32 used, i32 lucky, 10 × i32 values)
//   S 758 Result (u8 system=5, u8 act, u8 status, i32 a, i32 b)
const cfg = require('../../data/lianti.json');

const SYSTEM = 5;
const C_OPEN = 740;
const C_ACT = 745;
const S_CONFIG = 750;
const S_STATE = 757;
const S_RESULT = 758;
const S_NOTICE = 112;

const ACT = Object.freeze({ Feed: 1, Upgrade: 2, UpgradeMagic: 3 });
const STATUS = Object.freeze({ Fail: 0, OK: 1, Refused: 2 });

const foodToRealm = new Map(cfg.levels.map(row => [row.foodId, row]));
const monsterNameToFood = new Map(cfg.levels.map(row => [row.foodMonster, row.foodId]));
const monsterCfgToFood = new Map(cfg.levels.filter(r => r.monsterCfgId > 0).map(r => [r.monsterCfgId, r.foodId]));

function computeCurrentValues(realm, used) {
  const row = cfg.levels[realm - 1];
  if (!row) return Array(10).fill(0);
  const cap = Math.max(1, row.foodCount);
  const u = Math.max(0, Math.min(cap, used | 0));
  if (u <= 0) return Array(10).fill(0);
  if (u >= cap) return row.values.slice();
  return row.values.map(v => Math.floor((v * u) / cap));
}

function init(r) {
  r.lianti ||= {
    realm: 1,
    used: 0,
    lucky: 0,
    nextActionAt: 0,
  };
  const lt = r.lianti;
  lt.realm = Math.max(1, Math.min(cfg.top, lt.realm | 0 || 1));
  const row = cfg.levels[lt.realm - 1];
  lt.used = Math.max(0, Math.min(row ? row.foodCount : 0, lt.used | 0));
  lt.lucky = Math.max(0, Math.min(cfg.luckyGoal, lt.lucky | 0));
  return lt;
}

// 10 chỉ số của Lianti (chunk-3LTENEVM.js B):
// [0 Sinh lực, 1 Nội lực, 2 Thể lực, 3 Công, 4 Phòng, 5 Tốc đánh, 6 Chạy, 7 Phản đòn%, 8 Giảm đòn%, 9 Tỷ lệ ám khí]
function totalTenValues(r) {
  if (!r?.lianti) return Array(10).fill(0);
  const lt = init(r);
  const sum = Array(10).fill(0);
  for (let i = 0; i < lt.realm - 1; i++) {
    const row = cfg.levels[i];
    if (row) for (let k = 0; k < 10; k++) sum[k] += row.values[k] || 0;
  }
  const cur = computeCurrentValues(lt.realm, lt.used);
  for (let k = 0; k < 10; k++) sum[k] += cur[k] || 0;
  return sum;
}

// Vector [atk, def, crit, dodge, hp, mp, pp] để cộng trực tiếp vào gameplay.stats(r)
function add(r) {
  if (!r?.lianti) return [0, 0, 0, 0, 0, 0, 0];
  const ten = totalTenValues(r);
  return [
    ten[3], // atk
    ten[4], // def
    0,      // crit
    0,      // dodge
    ten[0], // hp
    ten[1], // mp
    ten[2], // pp
  ];
}

function moveBonus(r) {
  if (!r?.lianti) return 0;
  return totalTenValues(r)[6] || 0;
}

function rollMonsterDrops(role, monster, random = Math.random) {
  if (!role || !monster) return [];
  const out = [];
  const matchedFood =
    (monster.cfgId && monsterCfgToFood.get(monster.cfgId)) ||
    monsterNameToFood.get(monster.name) ||
    0;
  if (matchedFood && random() < 0.45) {
    out.push({ itemId: matchedFood, count: 1, quality: 2, rare: false, category: 'material' });
  } else {
    const lt = init(role);
    const curRow = cfg.levels[lt.realm - 1];
    if (curRow && lt.used < curRow.foodCount && random() < 0.08) {
      out.push({ itemId: curRow.foodId, count: 1, quality: 2, rare: false, category: 'material' });
    }
  }
  if ((monster.level || 1) >= 25 && random() < 0.06) {
    out.push({ itemId: 1222, count: 1, quality: 3, rare: false, category: 'material' });
  }
  return out;
}

module.exports = function createLianti({
  send,
  save,
  onChange,
  random = Math.random,
  now = Date.now,
}) {
  function config(ws) {
    send(ws, S_CONFIG, w => {
      w.u8(SYSTEM).u32(cfg.version).u8(cfg.top);
      for (const row of cfg.levels) {
        w.u8(row.id).str(row.name).str(row.desc).str(row.descTupo);
        for (let i = 0; i < 10; i++) w.i32(row.values[i] || 0);
        w.i32(row.itemId)
          .i32(row.itemCount)
          .i32(row.luckyMin)
          .i32(row.foodId)
          .str(row.foodName)
          .i32(row.foodCount)
          .str(row.foodMap)
          .str(row.foodMonster)
          .str(row.location)
          .i32(row.prob);
      }
      w.i32(cfg.luckyGoal)
        .i32(cfg.itemMagic)
        .u8(cfg.magicMinRealm)
        .i32(cfg.itemAdvanced)
        .u8(cfg.items.length);
      for (const it of cfg.items) w.i32(it.id).str(it.name).i32(it.icon);
    });
  }

  function state(ws) {
    const lt = init(ws.role);
    const vals = computeCurrentValues(lt.realm, lt.used);
    send(ws, S_STATE, w => {
      w.u8(lt.realm).i32(lt.used).i32(lt.lucky);
      for (let i = 0; i < 10; i++) w.i32(vals[i] || 0);
    });
  }

  function result(ws, act, status, a = 0, b = 0) {
    send(ws, S_RESULT, w => w.u8(SYSTEM).u8(act).u8(status).i32(a).i32(b));
  }

  function notice(ws, text, type = 1) {
    send(ws, S_NOTICE, w => w.u8(type).str(text));
  }

  function refuse(ws, act, text) {
    if (text) notice(ws, text, 1);
    result(ws, act, STATUS.Refused);
    state(ws);
    return true;
  }

  function countInBag(r, itemId) {
    return (r.inventory?.slots || [])
      .filter(it => it.slot >= 100 && it.id === itemId)
      .reduce((n, it) => n + (it.count || 0), 0);
  }

  function spendFromBag(r, itemId, need) {
    const slots = r.inventory?.slots || [];
    let left = need;
    for (let i = slots.length - 1; i >= 0 && left > 0; i--) {
      const it = slots[i];
      if (it.slot < 100 || it.id !== itemId) continue;
      const take = Math.min(it.count, left);
      it.count -= take;
      left -= take;
      if (it.count <= 0) slots.splice(i, 1);
    }
    return left === 0;
  }

  // Consumes primary item, allowing Bồ Đề Tinh Túy (9112) or Nguyên liệu cao cấp (9298) to substitute for Bồ Đề Đơn (1222).
  function consumeUpgradeCost(r, itemId, count) {
    const ids = itemId === 1222 ? [1222, 9112, cfg.itemAdvanced] : [itemId];
    const total = ids.reduce((sum, id) => sum + countInBag(r, id), 0);
    if (total < count) {
      const name = cfg.items.find(i => i.id === itemId)?.name || 'đạo cụ';
      return `Không đủ [${name}] (cần ${count}, hiện có ${total}).`;
    }
    let left = count;
    for (const id of ids) {
      if (left <= 0) break;
      const have = countInBag(r, id);
      if (have <= 0) continue;
      const take = Math.min(have, left);
      spendFromBag(r, id, take);
      left -= take;
    }
    return null;
  }

  function feedOne(ws, { count = 1, fromBagUse = false, bagItem = null } = {}) {
    const r = ws.role;
    const lt = init(r);
    const row = cfg.levels[lt.realm - 1];
    if (!row) return refuse(ws, ACT.Feed, 'Dữ liệu cảnh giới rèn luyện không hợp lệ.');
    if (bagItem && bagItem.id !== row.foodId) {
      const targetRealm = foodToRealm.get(bagItem.id);
      if (targetRealm) {
        notice(ws, `[${targetRealm.foodName}] dùng cho cảnh giới [${targetRealm.name}] (cảnh giới hiện tại: [${row.name}]).`, 1);
        return true;
      }
      return false;
    }
    if (lt.used >= row.foodCount) {
      return refuse(
        ws,
        ACT.Feed,
        lt.realm >= cfg.top
          ? 'Nhục thân đã đạt cảnh giới đỉnh phong Bất Hoại Kim Thân (100% thuộc tính)!'
          : `Thuộc tính cảnh giới [${row.name}] đã đạt tối đa, hãy bấm [Nâng cảnh giới]!`,
      );
    }
    const have = countInBag(r, row.foodId);
    if (have <= 0) {
      return refuse(ws, ACT.Feed, `Trong túi không có [${row.foodName}]. Đánh [${row.foodMonster}] tại [${row.foodMap}] để thu thập!`);
    }
    const take = Math.max(1, Math.min(count | 0 || 1, have, row.foodCount - lt.used));
    spendFromBag(r, row.foodId, take);
    lt.used += take;
    save();
    state(ws);
    result(ws, ACT.Feed, STATUS.OK, lt.used, row.foodCount);
    onChange?.(ws);
    if (fromBagUse) {
      notice(ws, `Đã dùng ${take} [${row.foodName}] rèn luyện [${row.name}] (${lt.used}/${row.foodCount})!`, 0);
    }
    return true;
  }

  // Hỗ trợ nhấp đôi trực tiếp vào dược liệu 30501..30508 trong túi đồ
  function use(ws, item) {
    if (!item || !foodToRealm.has(item.id)) return false;
    return feedOne(ws, { count: 1, fromBagUse: true, bagItem: item });
  }

  function handle(ws, id, b) {
    const r = ws.role;
    if (id === C_OPEN) {
      if (b.length !== 5) throw Error('lianti open length');
      if (b[0] !== SYSTEM) return false;
      if (b.readUInt32BE(1) !== cfg.version) config(ws);
      state(ws);
      return true;
    }
    if (id !== C_ACT) return false;
    if (b.length !== 5) throw Error('lianti action length');
    const act = b[0];
    const val = b.readInt32BE(1);
    const lt = init(r);
    const t = now();
    if (t < (lt.nextActionAt || 0)) return true;
    lt.nextActionAt = t + 80;

    if (act === ACT.Feed) {
      return feedOne(ws, { count: Math.max(1, val || 1) });
    }

    if (act === ACT.Upgrade || act === ACT.UpgradeMagic) {
      const row = cfg.levels[lt.realm - 1];
      if (!row || lt.realm >= cfg.top) {
        return refuse(ws, act, 'Nhục thân đã đạt cảnh giới tối thượng Bất Hoại Kim Thân!');
      }
      if (lt.used < row.foodCount) {
        return refuse(ws, act, `Cần dùng đủ ${row.foodCount} [${row.foodName}] (${lt.used}/${row.foodCount}) trước khi đột phá cảnh giới!`);
      }
      if (act === ACT.UpgradeMagic) {
        if (lt.realm < cfg.magicMinRealm) {
          return refuse(ws, act, `Cảnh giới rèn luyện đạt cấp ${cfg.magicMinRealm} trở lên mới dùng được Bồ Đề Đơn thần kỳ.`);
        }
        const err = consumeUpgradeCost(r, cfg.itemMagic, 1);
        if (err) return refuse(ws, act, err);
      } else {
        const err = consumeUpgradeCost(r, row.itemId, row.itemCount);
        if (err) return refuse(ws, act, err);
      }

      const bonusChance = lt.lucky >= row.luckyMin
        ? ((lt.lucky - row.luckyMin) / Math.max(1, cfg.luckyGoal - row.luckyMin)) * 0.45
        : 0;
      const chance = Math.min(1, row.prob / 10000 + bonusChance);
      const nextLucky = Math.min(cfg.luckyGoal, lt.lucky + 35 + Math.floor(random() * 26));
      const ok = nextLucky >= cfg.luckyGoal || random() < chance;
      if (ok) {
        lt.realm += 1;
        lt.used = 0;
        lt.lucky = 0;
        save();
        state(ws);
        result(ws, act, STATUS.OK, lt.realm, 0);
        onChange?.(ws);
      } else {
        lt.lucky = nextLucky;
        save();
        state(ws);
        result(ws, act, STATUS.Fail, lt.lucky, cfg.luckyGoal);
        onChange?.(ws);
      }
      return true;
    }

    return refuse(ws, act, 'Thao tác rèn luyện không hợp lệ.');
  }

  function statusLines(r) {
    const lt = init(r);
    const row = cfg.levels[lt.realm - 1];
    const ten = totalTenValues(r);
    const nextRow = cfg.levels[lt.realm];
    return [
      `🐉 【Rèn Luyện Nhục Thân】Cảnh giới ${lt.realm}/${cfg.top}: 【${row.name}】 — Dược liệu: ${lt.used}/${row.foodCount} [${row.foodName}] (${row.foodMap} - ${row.foodMonster}) · Chúc phúc: ${lt.lucky}/${cfg.luckyGoal}`,
      ` • Tổng chỉ số cộng thêm: Công +${ten[3]} · Phòng +${ten[4]} · SL +${ten[0]} · NL +${ten[1]} · TL +${ten[2]} · Chạy +${ten[6]} · Giảm đòn +${ten[8]}%`,
      nextRow
        ? ` • Mở cửa sổ Nhân Vật (phím C) → thẻ [Rèn luyện] để dùng [${row.foodName}] & đột phá lên [${nextRow.name}]!`
        : ` • Đã viên mãn cảnh giới đỉnh phong Bất Hoại Kim Thân!`,
    ];
  }

  return {
    init,
    add,
    moveBonus,
    totalTenValues,
    config,
    state,
    use,
    handle,
    statusLines,
    login(ws) {
      init(ws.role);
      state(ws);
    },
  };
};

module.exports.init = init;
module.exports.add = add;
module.exports.moveBonus = moveBonus;
module.exports.totalTenValues = totalTenValues;
module.exports.rollMonsterDrops = rollMonsterDrops;
module.exports.SYSTEM = SYSTEM;
module.exports.cfg = cfg;
module.exports.packets = {
  C_OPEN,
  C_ACT,
  S_CONFIG,
  S_STATE,
  S_RESULT,
  sizes: { [C_OPEN]: 5, [C_ACT]: 5 },
};
