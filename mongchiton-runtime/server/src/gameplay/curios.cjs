// Hệ thống Sưu Tầm Đồ Cổ (Curio Collection — shouji.json, NPC 1641 Trần Mặc tại Tương Dương func 17).
// Giao thức giải mã trực tiếp từ client build 7c1bebf98598 (main.js:35640-35763, m-do-co-UVPA52VF.js, chunk-LCWLR67Y.js):
//   C 1100:
//     u8 op = 1             -> Open: mở bảng Sưu Tầm Đồ Cổ (1 byte)
//     u8 op = 2, i32 setId  -> Submit: nộp toàn bộ đồ cổ đang có trong túi cho bộ `setId` (5 bytes)
//     u8 op = 3, i32 setId  -> Reward: nhận thưởng điểm tiềm năng khi tiến độ đạt 100% (5 bytes)
//   S 1101 ProgressList:
//     u8 setCount × { i32 setId, u8 state (1=đang thu thập, 3=đủ 100% chờ nhận, 2=đã hoàn thành), u8 gotCount × { i32 itemId, i32 count } }
//   S 1102 RewardClaimed:
//     i32 setId, i16 atkPts, i16 defPts, i16 dexPts, i16 vitPts
const shoujiData = require('../../../resolved-data/client-data/shouji.json');
const scene20002 = require('../../../resolved-data/scene/20002.json');

const C_SHOUJI = 1100;
const S_PROGRESS = 1101;
const S_REWARD = 1102;
const S_NOTICE = 112;

const STATE = Object.freeze({
  Collecting: 1,
  Completed: 2,
  Claimable: 3,
});

const SETS = shoujiData.sets || [];
const setById = new Map(SETS.map(s => [s.id, s]));
const tranMacNpc = (scene20002.npcs || []).find(n => n.id === 1641) || { id: 1641, x: 96, y: 82, name: 'Trần Mặc' };

// Map (sceneId:monsterName) and monsterName -> curio goods for live monster drops
const goodsBySceneMonster = new Map();
const goodsByMonster = new Map();
const allCurioIds = [];
for (const set of SETS) {
  const rewardMatch = /(\d+)\s*điểm tiềm năng/i.exec(set.rewardDesc || '');
  set.potentialReward = rewardMatch ? Number(rewardMatch[1]) : 10;
  for (const g of set.goods || []) {
    allCurioIds.push({ itemId: g.id, setId: set.id, grade: set.grade });
    const smKey = `${g.scene}:${g.monster}`;
    if (!goodsBySceneMonster.has(smKey)) goodsBySceneMonster.set(smKey, []);
    goodsBySceneMonster.get(smKey).push({ itemId: g.id, setId: set.id, need: g.count, grade: set.grade });
    if (!goodsByMonster.has(g.monster)) goodsByMonster.set(g.monster, []);
    goodsByMonster.get(g.monster).push({ itemId: g.id, setId: set.id, need: g.count, grade: set.grade });
  }
}

function init(r) {
  r.curios ||= {
    sets: {}, // setId -> { state: 1|2|3, got: { [itemId]: count } }
    totalPoints: 0,
  };
  r.curios.sets ||= {};
  if (typeof r.curios.totalPoints !== 'number') r.curios.totalPoints = 0;
  return r.curios;
}

function isSetFull(set, entry) {
  if (!set || !entry?.got) return false;
  return set.goods.every(g => (entry.got[g.id] || 0) >= g.count);
}

// Live monster curio drop hook called from gameplay/drops when a monster dies
function rollMonsterDrops(role, monster, sceneId, random = Math.random) {
  if (!role || !monster || !monster.name) return [];
  const cur = init(role);
  const pickIncomplete = candidates => {
    const needed = candidates.filter(c => {
      const st = cur.sets[c.setId];
      if (st && (st.state === STATE.Completed || st.state === STATE.Claimable)) return false;
      const haveSubmitted = st?.got?.[c.itemId] || 0;
      return haveSubmitted < c.need;
    });
    const pool = needed.length ? needed : candidates;
    return pool[Math.floor(random() * pool.length)];
  };

  const exact = goodsBySceneMonster.get(`${sceneId}:${monster.name}`);
  if (exact?.length && random() < 0.45) {
    const hit = pickIncomplete(exact);
    return [{ itemId: hit.itemId, count: 1, quality: 3, rare: false, category: 'other' }];
  }
  const byName = goodsByMonster.get(monster.name);
  if (byName?.length && random() < 0.22) {
    const hit = pickIncomplete(byName);
    return [{ itemId: hit.itemId, count: 1, quality: 3, rare: false, category: 'other' }];
  }
  const mobLv = monster.level || 1;
  if (mobLv >= 35 && random() < 0.08) {
    const eligible = allCurioIds.filter(c => mobLv + 10 >= c.grade && cur.sets[c.setId]?.state !== STATE.Completed);
    if (eligible.length) {
      const hit = eligible[Math.floor(random() * eligible.length)];
      return [{ itemId: hit.itemId, count: 1, quality: 3, rare: false, category: 'other' }];
    }
  }
  return [];
}

function distributePotential(total, random = Math.random) {
  const pts = [0, 0, 0, 0];
  const base = Math.floor(total / 4);
  let rem = total - base * 4;
  // Slightly randomized around balanced distribution so the client's "Phân phối ngẫu nhiên" popup looks authentic!
  for (let i = 0; i < 4; i++) pts[i] = base;
  for (let i = 0; i < rem; i++) pts[Math.floor(random() * 4)] += 1;
  // Perform 2 small random point shifts while keeping all >= 1
  for (let k = 0; k < 2; k++) {
    const a = Math.floor(random() * 4);
    const b = Math.floor(random() * 4);
    if (a !== b && pts[a] >= 3) {
      pts[a] -= 1;
      pts[b] += 1;
    }
  }
  return pts;
}

module.exports = function createCurios({
  send,
  save,
  inventory,
  transfer = null,
  onChange,
  random = Math.random,
}) {
  function notice(ws, text, type = 1) {
    send(ws, S_NOTICE, w => w.u8(type).str(text));
  }

  function sendProgress(ws) {
    const cur = init(ws.role);
    const entries = Object.entries(cur.sets)
      .map(([idStr, st]) => ({ id: Number(idStr), state: st.state || STATE.Collecting, got: st.got || {} }))
      .filter(e => setById.has(e.id))
      .slice(0, 255);
    send(ws, S_PROGRESS, w => {
      w.u8(entries.length);
      for (const e of entries) {
        const gotRows = Object.entries(e.got)
          .map(([itemId, count]) => [Number(itemId), count | 0])
          .filter(([, c]) => c > 0)
          .slice(0, 255);
        w.i32(e.id).u8(e.state).u8(gotRows.length);
        for (const [itemId, count] of gotRows) w.i32(itemId).i32(count);
      }
    });
  }

  function submitSet(ws, setId) {
    const r = ws.role;
    const set = setById.get(setId);
    if (!set) {
      notice(ws, 'Bộ đồ cổ không tồn tại.');
      return true;
    }
    const cur = init(r);
    const entry = (cur.sets[setId] ||= { state: STATE.Collecting, got: {} });
    if (entry.state === STATE.Completed) {
      notice(ws, `Bộ [${set.name}] đã hoàn thành và nhận thưởng rồi!`);
      sendProgress(ws);
      return true;
    }
    if (entry.state === STATE.Claimable || isSetFull(set, entry)) {
      entry.state = STATE.Claimable;
      save();
      sendProgress(ws);
      notice(ws, `Bộ [${set.name}] đã thu thập đủ 100%, hãy nhấn [Nhận thưởng]!`, 0);
      return true;
    }

    const slots = r.inventory?.slots || [];
    let submittedTotal = 0;
    for (const g of set.goods) {
      const already = entry.got[g.id] || 0;
      let need = g.count - already;
      if (need <= 0) continue;
      for (let i = slots.length - 1; i >= 0 && need > 0; i--) {
        const it = slots[i];
        if (it.slot < 100 || it.id !== g.id || it.count <= 0) continue;
        const take = Math.min(it.count, need);
        it.count -= take;
        need -= take;
        submittedTotal += take;
        entry.got[g.id] = (entry.got[g.id] || 0) + take;
        if (it.count <= 0) slots.splice(i, 1);
      }
    }

    if (submittedTotal === 0) {
      notice(ws, `Trong hành trang chưa có món đồ cổ nào thuộc [${set.name}]. Nhấp tên quái trên bảng để tự chạy tới bãi săn!`);
      sendProgress(ws);
      return true;
    }

    if (isSetFull(set, entry)) {
      entry.state = STATE.Claimable;
      notice(ws, `🎉 Đã nộp +${submittedTotal} cổ vật — Bộ [${set.name}] đạt 100%! Hãy bấm [Nhận thưởng] ngay!`, 0);
    } else {
      notice(ws, `Đã nộp +${submittedTotal} cổ vật vào [${set.name}]!`, 0);
    }
    save();
    inventory?.snapshot?.(ws);
    sendProgress(ws);
    return true;
  }

  function claimReward(ws, setId) {
    const r = ws.role;
    const set = setById.get(setId);
    if (!set) {
      notice(ws, 'Bộ đồ cổ không tồn tại.');
      return true;
    }
    const cur = init(r);
    const entry = cur.sets[setId];
    if (!entry || entry.state === STATE.Collecting) {
      if (entry && isSetFull(set, entry)) {
        entry.state = STATE.Claimable;
      } else {
        notice(ws, `Bộ [${set.name}] chưa thu thập đủ 100% để nhận thưởng.`);
        sendProgress(ws);
        return true;
      }
    }
    if (entry.state === STATE.Completed) {
      notice(ws, `Đại hiệp đã nhận thưởng bộ [${set.name}] rồi.`);
      sendProgress(ws);
      return true;
    }

    const totalPts = set.potentialReward || 10;
    const pts = distributePotential(totalPts, random);
    r.points ||= [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) r.points[i] = (r.points[i] || 0) + pts[i];
    entry.state = STATE.Completed;
    cur.totalPoints = (cur.totalPoints || 0) + totalPts;
    save();
    send(ws, S_REWARD, w => w.i32(setId).i16(pts[0]).i16(pts[1]).i16(pts[2]).i16(pts[3]));
    sendProgress(ws);
    onChange?.(ws);
    return true;
  }

  // Submit all matching curios currently in the player's bag across all 40 sets at once!
  function submitAllFromBag(ws) {
    const r = ws.role;
    const cur = init(r);
    const slots = r.inventory?.slots || [];
    let totalItems = 0;
    let newlyReady = 0;
    for (const set of SETS) {
      const entry = cur.sets[set.id];
      if (entry && (entry.state === STATE.Completed || entry.state === STATE.Claimable)) continue;
      let touched = false;
      for (const g of set.goods) {
        const already = entry?.got?.[g.id] || 0;
        let need = g.count - already;
        if (need <= 0) continue;
        for (let i = slots.length - 1; i >= 0 && need > 0; i--) {
          const it = slots[i];
          if (it.slot < 100 || it.id !== g.id || it.count <= 0) continue;
          const take = Math.min(it.count, need);
          it.count -= take;
          need -= take;
          totalItems += take;
          const target = (cur.sets[set.id] ||= { state: STATE.Collecting, got: {} });
          target.got[g.id] = (target.got[g.id] || 0) + take;
          touched = true;
          if (it.count <= 0) slots.splice(i, 1);
        }
      }
      if (touched && isSetFull(set, cur.sets[set.id])) {
        cur.sets[set.id].state = STATE.Claimable;
        newlyReady++;
      }
    }
    if (totalItems > 0) {
      save();
      inventory?.snapshot?.(ws);
      sendProgress(ws);
    }
    return { totalItems, newlyReady };
  }

  function handle(ws, id, b) {
    if (id !== C_SHOUJI) return false;
    if (!b.length) throw Error('curio length');
    const op = b[0];
    if (op === 1) {
      if (b.length !== 1) throw Error('curio open length');
      sendProgress(ws);
      return true;
    }
    if (op === 2) {
      if (b.length !== 5) throw Error('curio submit length');
      return submitSet(ws, b.readInt32BE(1));
    }
    if (op === 3) {
      if (b.length !== 5) throw Error('curio reward length');
      return claimReward(ws, b.readInt32BE(1));
    }
    throw Error('curio length');
  }

  function statusLines(r) {
    const cur = init(r);
    const states = Object.values(cur.sets);
    const completed = states.filter(s => s.state === STATE.Completed).length;
    const claimable = states.filter(s => s.state === STATE.Claimable).length;
    const inProg = states.filter(s => s.state === STATE.Collecting && Object.keys(s.got || {}).length > 0).length;
    return [
      `🏺 【Sưu Tầm Đồ Cổ】Đã hoàn thành: ${completed}/${SETS.length} bộ · Chờ nhận thưởng: ${claimable} bộ · Đang góp: ${inProg} bộ · Tổng Tiềm Năng đã nhận: +${cur.totalPoints || 0} điểm!`,
      ` • Cách mở bảng đồ họa: Gặp NPC [Trần Mặc] tại Tương Dương (${tranMacNpc.x}:${tranMacNpc.y}), bấm nút [Đồ Cổ] trên Thanh Lối Chơi góc phải, hoặc gõ /doco npc để bay tới ngay!`,
      ` • Nộp nhanh toàn bộ cổ vật trong túi: gõ /doco nop`,
    ];
  }

  function teleportToNpc(ws) {
    const r = ws.role;
    if (!transfer || !transfer(ws, 20002)) {
      return 'Không thể dịch chuyển về Tương Dương lúc này.';
    }
    r.x = Math.max(2, (tranMacNpc.x | 0) - 1);
    r.y = Math.max(2, (tranMacNpc.y | 0) + 1);
    send(ws, 102, w => w.i32(r.scene).i16(r.x).i16(r.y).u8(0));
    save();
    return `Đã đưa đại hiệp tới cạnh NPC [${tranMacNpc.name}] (${r.x}:${r.y}) tại Tương Dương — hãy nhấp NPC chọn [Thu thập đồ cổ]!`;
  }

  return {
    init,
    handle,
    sendProgress,
    submitSet,
    claimReward,
    submitAllFromBag,
    statusLines,
    teleportToNpc,
    login(ws) {
      init(ws.role);
      sendProgress(ws);
    },
  };
};

module.exports.init = init;
module.exports.SETS = SETS;
module.exports.STATE = STATE;
module.exports.rollMonsterDrops = rollMonsterDrops;
module.exports.packets = {
  C_SHOUJI,
  S_PROGRESS,
  S_REWARD,
  opSizes: { 1: 1, 2: 5, 3: 5 },
};
