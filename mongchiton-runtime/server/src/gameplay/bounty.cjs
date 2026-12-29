// Hệ thống Truy Nã Ác Tặc / Săn Thưởng Giang Hồ Liên Hoàn 10 Vòng/Ngày (build 7c1bebf98598).
// Chọn quái thực từ dữ liệu bản đồ gốc (original-monster-spots.json) khớp cấp độ người chơi,
// tự động tính tiến độ trong killed() (kể cả khi Clone AI tổ đội đánh phụ), thưởng EXP + Đồng + Chân Khí
// + Đĩnh Bạc (9319) + TP Khóa, mốc Vòng 5 & Vòng 10 thưởng thêm Rương Tử Kim / Rương Kim Cương + TPoint Nạp VNG!

let cachedSpotsData = null;
function getSpotsData() {
  return cachedSpotsData || (cachedSpotsData = require('../../../resolved-data/original-monster-spots.json').spots || []);
}
const GUARDS = new Set([2456, 2457]);
const MAX_ROUNDS = 10;
const SILVER_ITEM_ID = 9319; // Đĩnh Bạc

const pad2 = n => String(n).padStart(2, '0');
function dayKey(t) {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

module.exports = function createBounty({
  send,
  scenes = new Map(),
  transfer = null,
  save = () => {},
  rewardExp = () => 0,
  grant = () => false,
  deliverMail = null,
  onTopupBonus = () => {},
  broadcast = () => {},
  onChange = () => {},
  now = () => Date.now(),
  random = Math.random,
} = {}) {
  let validSpots = null;
  function getValidSpots() {
    if (!validSpots) {
      validSpots = scenes.size
        ? getSpotsData().filter(s => s && s.monsterID && !GUARDS.has(s.monsterID) && s.count >= 3 && s.level >= 1 && scenes.has(s.sceneID))
        : [];
    }
    return validSpots;
  }

  function ensureState(r, t = now()) {
    const dk = dayKey(t);
    const b = (r.bounty ||= {
      day: dk,
      done: 0, // số vòng đã hoàn thành trong ngày (0..10)
      rerolls: 0,
      active: null, // { round, cfgId, name, level, sceneId, mapName, need, kills }
    });
    if (b.day !== dk) {
      b.day = dk;
      b.done = 0;
      b.rerolls = 0;
      b.active = null;
    }
    return b;
  }

  function pickSpotForRole(r, excludeCfgId = 0) {
    const lv = Math.max(1, r.level || 1);
    const vSpots = getValidSpots();
    const pool = vSpots.length
      ? vSpots
      : [{ sceneID: 20001, monsterID: 1000, monsterName: 'Ác Tặc Sơn Trại', level: 10, count: 10 }];
    let candidates = pool.filter(s => s.monsterID !== excludeCfgId && Math.abs((s.level || 1) - lv) <= 20);
    if (!candidates.length) {
      candidates = pool.filter(s => s.monsterID !== excludeCfgId && Math.abs((s.level || 1) - lv) <= 45);
    }
    if (!candidates.length) {
      candidates = [...pool].sort((a, b) => Math.abs((a.level || 1) - lv) - Math.abs((b.level || 1) - lv)).slice(0, 8);
    }
    const chosen = candidates[Math.floor(random() * candidates.length)] || pool[0];
    return chosen;
  }

  function assignNext(r, { excludeCfgId = 0, t = now() } = {}) {
    const st = ensureState(r, t);
    if (st.done >= MAX_ROUNDS) {
      st.active = null;
      return null;
    }
    const round = st.done + 1;
    const spot = pickSpotForRole(r, excludeCfgId);
    const need = Math.min(25, 8 + round * 2);
    const mapName = scenes.get(spot.sceneID)?.name || `Bản đồ #${spot.sceneID}`;
    st.active = {
      round,
      cfgId: spot.monsterID,
      name: spot.monsterName || `Ác Tặc #${spot.monsterID}`,
      level: spot.level || r.level || 10,
      sceneId: spot.sceneID,
      mapName,
      need,
      kills: 0,
    };
    return st.active;
  }

  function statusLines(ws, { autoAccept = true } = {}) {
    const r = ws.role;
    const t = now();
    const st = ensureState(r, t);
    if (st.done >= MAX_ROUNDS) {
      return [
        `🎯 【Truy Nã Ác Tặc】Hôm nay đại hiệp đã hoàn thành xuất sắc trọn vẹn ${MAX_ROUNDS}/${MAX_ROUNDS} vòng Truy Nã Giang Hồ! Hãy quay lại vào ngày mai.`,
      ];
    }
    if (!st.active && autoAccept) {
      assignNext(r, { t });
      save();
    }
    const a = st.active;
    if (!a) {
      return [`🎯 【Truy Nã Ác Tặc】Tiến độ hôm nay: ${st.done}/${MAX_ROUNDS} vòng. Gõ /truyna để nhận lệnh truy nã!`];
    }
    return [
      `🎯 【Truy Nã Vòng ${a.round}/${MAX_ROUNDS}】Mục tiêu: Tiêu diệt [${a.name}] (Cấp ${a.level}) tại [${a.mapName}] — Tiến độ: ${a.kills}/${a.need}.`,
      `⚡ Mẹo nhanh: Gõ /truyna tp để dịch chuyển miễn phí tới [${a.mapName}] · Gõ /truyna doi để đổi mục tiêu khác!`,
    ];
  }

  function rerollTarget(ws) {
    const r = ws.role;
    const t = now();
    const st = ensureState(r, t);
    if (st.done >= MAX_ROUNDS) return statusLines(ws);
    const prevCfg = st.active?.cfgId || 0;
    st.rerolls = (st.rerolls || 0) + 1;
    const a = assignNext(r, { excludeCfgId: prevCfg, t });
    save();
    return [
      `🔄 Đã đổi mục tiêu Truy Nã Vòng ${a.round}/${MAX_ROUNDS}: Tiêu diệt ${a.need} [${a.name}] (Cấp ${a.level}) tại [${a.mapName}]! Gõ /truyna tp để bay tới ngay.`,
    ];
  }

  function teleportToTarget(ws) {
    const r = ws.role;
    const t = now();
    const st = ensureState(r, t);
    if (st.done >= MAX_ROUNDS) return statusLines(ws);
    if (!st.active) assignNext(r, { t });
    const a = st.active;
    if (!a) return ['Hiện không có mục tiêu Truy Nã hợp lệ.'];
    if ((r.combat?.hp ?? 1) <= 0) return ['Nhân vật đang tử vong, không thể truyền tống Truy Nã.'];
    if (r.scene === a.sceneId && !ws.entity?.place) {
      return [`Đại hiệp đang đứng ngay tại [${a.mapName}] rồi! Hãy tiêu diệt [${a.name}] (${a.kills}/${a.need}).`];
    }
    if (!transfer || !transfer(ws, a.sceneId)) {
      return [`Hiện không thể truyền tống tới [${a.mapName}], hãy rời phó bản hoặc trạng thái khống chế trước.`];
    }
    save();
    return [`🚀 Đã truyền tống miễn phí tới [${a.mapName}]! Mau truy sát [${a.name}] (${a.kills}/${a.need})!`];
  }

  // Tự động gọi từ gameplay.cjs killed() khi người chơi (hoặc Clone đồng đội) hạ quái
  function onKill(ws, mob) {
    if (!ws || ws.isBot || !ws.role || !mob) return false;
    const r = ws.role;
    const t = now();
    const st = ensureState(r, t);
    const a = st.active;
    if (!a || st.done >= MAX_ROUNDS) return false;

    // Khớp theo đúng cfgId mục tiêu, hoặc cùng bản đồ nhiệm vụ nếu quái tương đương cấp
    const exactMatch = mob.cfgId === a.cfgId;
    const sameSceneFallback = mob.entity?.scene === a.sceneId && mob.exp > 0 && !GUARDS.has(mob.cfgId) && mob.cfgId === a.cfgId;
    if (!exactMatch && !sameSceneFallback) return false;

    a.kills = Math.min(a.need, (a.kills || 0) + 1);
    if (a.kills < a.need) {
      if (a.kills === 1 || a.kills === Math.ceil(a.need / 2) || a.need - a.kills === 2) {
        send(ws, 112, w => w.u8(0).str(`【Truy Nã Vòng ${a.round}/${MAX_ROUNDS}】${a.name}: ${a.kills}/${a.need}`));
      }
      return true;
    }

    // Hoàn thành vòng Truy Nã!
    const finishedRound = a.round;
    const finishedName = a.name;
    st.done = Math.min(MAX_ROUNDS, st.done + 1);
    st.active = null;

    const lv = Math.max(1, r.level || 1);
    const expGain = Math.floor((12000 + lv * 2200) * (1 + finishedRound * 0.25));
    const copperGain = Math.floor((120000 + lv * 4000) * (1 + finishedRound * 0.2));
    const zhenqiGain = 2500 + finishedRound * 1000;
    const lockedGain = 80 + finishedRound * 30 + (finishedRound === 5 ? 300 : finishedRound === 10 ? 800 : 0);
    const silverGain = 2 + Math.floor(finishedRound / 2);

    rewardExp(r, expGain, copperGain);
    r.zhenqi ||= { now: 0, max: 1_000_000 };
    r.zhenqi.now = Math.min(r.zhenqi.max || 1_000_000, (r.zhenqi.now || 0) + zhenqiGain);
    r.wallet ||= { gold: 0, locked: 0 };
    r.wallet.locked = (r.wallet.locked || 0) + lockedGain;

    const rewardItems = [{ id: SILVER_ITEM_ID, count: silverGain }];
    let topupBonus = 0;
    if (finishedRound === 5) {
      rewardItems.push({ id: 9221, count: 1 }, { id: 1213, count: 5 }); // Rương Tử Kim + Long Châu
      topupBonus = 100;
    } else if (finishedRound === 10) {
      rewardItems.push({ id: 9222, count: 1 }, { id: 9221, count: 2 }, { id: 1213, count: 12 }); // Rương Kim Cương + Rương Tử Kim
      topupBonus = 300;
    }
    if (topupBonus > 0) onTopupBonus(ws, topupBonus, `Hoàn thành Truy Nã Vòng ${finishedRound}`);

    const overflow = [];
    for (const it of rewardItems) {
      if (!grant(r, it.id, it.count)) overflow.push({ id: it.id, count: it.count, bind: true });
    }
    if (overflow.length && deliverMail) {
      deliverMail(r, {
        from: 'Lục Phiến Môn',
        title: `Thưởng Truy Nã Vòng ${finishedRound}/${MAX_ROUNDS}`,
        body: `Đại hiệp ${r.name} đã trừ khử ${finishedName}, hoàn thành Vòng ${finishedRound}! Túi đồ đầy nên phần thưởng được chuyển qua Thư.`,
        items: overflow,
      });
    }

    const next = st.done < MAX_ROUNDS ? assignNext(r, { excludeCfgId: mob.cfgId, t }) : null;
    onChange(ws);
    save();

    const msg =
      `【Truy Nã Vòng ${finishedRound}/${MAX_ROUNDS} Hoàn Tất】+${expGain.toLocaleString('vi-VN')} EXP, +${copperGain.toLocaleString('vi-VN')} Đồng, +${zhenqiGain.toLocaleString('vi-VN')} Chân Khí, +${lockedGain} TP Khóa, +${silverGain} Đĩnh Bạc` +
      (topupBonus ? `, +${topupBonus} TPoint Mốc Nạp VNG!` : '!');
    send(ws, 112, w => w.u8(1).str(msg));
    send(ws, 108, w => w.u8(0).u32(0).str('【Lục Phiến Môn】').str(msg));

    if (next) {
      send(ws, 108, w =>
        w.u8(0).u32(0).str('【Lục Phiến Môn】').str(
          `➡ Đã tự mở Vòng ${next.round}/${MAX_ROUNDS}: Tiêu diệt ${next.need} [${next.name}] tại [${next.mapName}] (gõ /truyna tp để bay tới)!`,
        ),
      );
    } else {
      broadcast(`【Thần Bổ Giang Hồ】Đại hiệp [${r.name}] đã hoàn thành trọn vẹn 10/10 Vòng Truy Nã Ác Tặc hôm nay, nhận Đại Lễ Bao Kim Cương!`);
    }
    return true;
  }

  return {
    MAX_ROUNDS,
    ensureState,
    assignNext,
    statusLines,
    rerollTarget,
    teleportToTarget,
    onKill,
  };
};
