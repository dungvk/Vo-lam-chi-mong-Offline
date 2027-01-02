// Hệ thống Sự kiện Nạp Tích Lũy, Tích Tiêu, Sự Kiện Theo Tháng / Quý / Năm & Đua Top Máy Chủ
// chuẩn Võ Lâm Chí Mộng VNG cho client gốc (build 7c1bebf98598).
//
// Giao thức nhị phân khớp 100% với client-readable:
//   - Nạp Tích Lũy (main.js `naptichluy` / m-nap-tich-luy): C 2642 -> S 2643 (part 1..4), S 2644 (HUD icon + dot), C 1242 claim
//   - Tích Tiêu (main.js `tieuphi` / m-tieu-phi):           C 2645 -> S 2646 (multi-tab), S 2647 (HUD icon + dot), C 1242 claim
//   - Nhận Quà Giới Hạn & Đua TOP (chunk-HGOYDMSI `gift`):  C 1240..1246 -> S 1260..1265 + S 1190 (id=1, id=2099)
//   - Bảng Đua Top (chunk-3VV4ULGO `duatop` / m-dua-top):   C 2700 -> S 2705 (4 bảng: Lực chiến, Cấp, Thành Tựu, Cảnh Giới)
const fs = require('node:fs');
const path = require('node:path');
const defaultConfig = require('../../data/vng-events.json');
const Unlocks = require('./unlocks.cjs');
const { loadCatalog: loadAchievementCatalog } = require('./achievements.cjs');
const jianghuTreasure = require('./jianghu-treasure.cjs');
const itemAssets = require('../data/items.cjs');

const codesFile = path.join(__dirname, '../../data/giftcodes.json');
const defaultCodes = (() => {
  try { return JSON.parse(fs.readFileSync(codesFile, 'utf8')).codes || {}; }
  catch { return {}; }
})();

const C = Object.freeze({
  GiftList: 1240,
  GiftInfo: 1241,
  Claim: 1242,
  GiftQuote: 1243,
  GiftBuy: 1244,
  SkillPill: 1245,
  NpcClaim: 1246,
  TopupInfo: 2642,
  SpendInfo: 2645,
  DuaTop: 2700,
});

const S = Object.freeze({
  Features: 1190,
  GiftList: 1260,
  GiftInfo: 1261,
  GiftQuote: 1262,
  GiftBuy: 1263,
  SkillPill: 1264,
  GiftDots: 1265,
  TopupPart: 2643,
  TopupHud: 2644,
  SpendTabs: 2646,
  SpendHud: 2647,
  DuaTopPage: 2705,
});

const GIFTCODE_EVENT_ID = 9100000;
const RACE_IDS = [880001, 880002, 880003, 880004];

const pad2 = n => String(n).padStart(2, '0');
function fmtDateKey(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
function fmtMonthKey(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}
function fmtSpan(startMs, endMs) {
  const a = new Date(startMs), b = new Date(endMs);
  return `${pad2(a.getHours())}:${pad2(a.getMinutes())} ${pad2(a.getDate())}/${pad2(a.getMonth() + 1)}/${a.getFullYear()} - ` +
    `${pad2(b.getHours())}:${pad2(b.getMinutes())} ${pad2(b.getDate())}/${pad2(b.getMonth() + 1)}/${b.getFullYear()}`;
}
function fmtNum(n) {
  return Math.max(0, Math.floor(Number(n) || 0)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
function htmlLine(text, color = '#9ef802') {
  return `<P ALIGN="left"><FONT FACE="Arial" SIZE="12" COLOR="${color}">${text}</FONT></P>`;
}
function htmlBlock(...lines) {
  return `<HTML><BODY>${lines.join('')}</BODY></HTML>`;
}

// Monday-based week start (00:00:00.000) and 7-day array of Date objects.
function weekWindow(t) {
  const d = new Date(t);
  const monOffset = (d.getDay() + 6) % 7; // Mon=0 .. Sun=6
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate() - monOffset, 0, 0, 0, 0);
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6, 23, 59, 59, 999);
  const days = [];
  for (let i = 0; i < 7; i++) {
    const cur = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i, 0, 0, 0, 0);
    days.push({ index: i + 1, key: fmtDateKey(cur), date: cur });
  }
  return {
    key: `W-${fmtDateKey(start)}`,
    startMs: start.getTime(),
    endMs: end.getTime(),
    curDay: monOffset + 1,
    days,
  };
}

function monthWindow(t) {
  const d = new Date(t);
  const y = d.getFullYear(), m = d.getMonth();
  const start = new Date(y, m, 1, 0, 0, 0, 0);
  const lastDay = new Date(y, m + 1, 0).getDate();
  const end = new Date(y, m, lastDay, 23, 59, 59, 999);
  const dom = d.getDate();
  const curWeek = dom <= 7 ? 1 : dom <= 14 ? 2 : dom <= 21 ? 3 : 4;
  // Next week boundary inside the month (day 8, 15, 22, or next month day 1)
  const nextBoundaryDay = curWeek === 1 ? 8 : curWeek === 2 ? 15 : curWeek === 3 ? 22 : lastDay + 1;
  const nextWeekStart = new Date(y, m, nextBoundaryDay, 0, 0, 0, 0);
  return {
    key: fmtMonthKey(d),
    year: y,
    month: m + 1,
    lastDay,
    curWeek,
    startMs: start.getTime(),
    endMs: end.getTime(),
    toNextWeekSec: Math.max(1, Math.ceil((nextWeekStart.getTime() - t) / 1000)),
  };
}

function quarterWindow(t, forcedQuarter = 0) {
  const d = new Date(t);
  const y = d.getFullYear();
  const realQ = Math.floor(d.getMonth() / 3) + 1;
  const q = forcedQuarter >= 1 && forcedQuarter <= 4 ? forcedQuarter : realQ;
  // Keep start/end spanning the active calendar quarter so countdowns are always live & positive.
  const startMonth = (realQ - 1) * 3;
  const start = new Date(y, startMonth, 1, 0, 0, 0, 0);
  const endLastDay = new Date(y, startMonth + 3, 0).getDate();
  const end = new Date(y, startMonth + 2, endLastDay, 23, 59, 59, 999);
  return {
    quarter: q,
    realQuarter: realQ,
    year: y,
    key: `${y}-Q${q}`,
    progressKey: `${y}-Q${realQ}`,
    startMs: start.getTime(),
    endMs: end.getTime(),
  };
}

function yearWindow(t) {
  const d = new Date(t);
  const y = d.getFullYear();
  const start = new Date(y, 0, 1, 0, 0, 0, 0);
  const end = new Date(y, 11, 31, 23, 59, 59, 999);
  return {
    year: y,
    key: String(y),
    startMs: start.getTime(),
    endMs: end.getTime(),
  };
}

function toMidnightSec(t) {
  const d = new Date(t);
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 0, 0, 0);
  return Math.max(1, Math.ceil((next.getTime() - t) / 1000));
}

module.exports = function createVngEvents({
  send,
  save = () => {},
  clients = new Set(),
  roles = () => [],
  grant = () => false,
  deliverMail = null,
  rewardExp = () => 0,
  power = () => 0,
  onChange = () => {},
  broadcast = () => {},
  heldDefs = null,
  onNpcDailyStarter = null,
  onNpcClaim = null,
  itemDefs = require('./inventory.cjs').itemDefinitions,
  codes = defaultCodes,
  config = defaultConfig,
  now = () => Date.now(),
  pushFeatures = true,
} = {}) {
  const defs = new Map(itemDefs.map(d => [d.id, d]));
  const { growMount } = require('../admin/vip.cjs');
  const mountModels = require('../../data/mount-models.json');

  // Directly unlocks a maxed Legendary / Peak Mount into role.mounts if not already owned!
  function grantDirectMount(role, horseId) {
    if (!role || !horseId || !mountModels[horseId]) return false;
    role.mounts ||= { maxSlot: 6, rideId: 0, fightId: 0, nextId: 1, list: [] };
    if (role.mounts.list.some(m => m.horseId === horseId)) return false;
    const nextId = Math.max(1, role.mounts.nextId || 1, ...role.mounts.list.map(m => (m.id || 0) + 1));
    const m = growMount({ id: nextId, horseId, grade: 1 });
    role.mounts.list.push(m);
    role.mounts.nextId = nextId + 1;
    role.mounts.maxSlot = Math.max(role.mounts.maxSlot || 6, role.mounts.list.length + 1);
    role.mounts.skins ||= {};
    role.mounts.skins[horseId] = true;
    if (!role.mounts.rideId) role.mounts.rideId = m.id;
    return true;
  }

  const VIP_TIERS = [
    { lv: 1, need: 100, locked: 300, items: [{ id: 1213, count: 15, bind: 1 }, { id: 3300, count: 4, bind: 1 }, { id: 991402, count: 1, bind: 1 }] },
    { lv: 2, need: 500, locked: 800, items: [{ id: 7012, count: 4, bind: 1 }, { id: 9150, count: 20, bind: 1 }, { id: 3006, count: 2, bind: 1 }] },
    { lv: 3, need: 1000, locked: 1500, mountId: 12662, mountName: 'Long Lân (Truyền Thuyết)', items: [{ id: 113701, count: 1, bind: 1 }, { id: 9221, count: 4, bind: 1 }] },
    { lv: 4, need: 2500, locked: 3000, items: [{ id: 101999, count: 1, bind: 1 }, { id: 2042, count: 12, bind: 1 }, { id: 3015, count: 3, bind: 1 }] },
    { lv: 5, need: 5000, locked: 6000, mountId: 20041, mountName: 'Thanh Long (Hiên Viên)', titleId: 3, items: [{ id: 114999, count: 1, bind: 1 }, { id: 9736, count: 1, bind: 1 }] },
    { lv: 6, need: 10000, locked: 12000, items: [{ id: 103999, count: 1, bind: 1 }, { id: 112999, count: 1, bind: 1 }, { id: 9222, count: 6, bind: 1 }] },
    { lv: 7, need: 18000, locked: 20000, mountId: 20076, mountName: 'Bạch Trạch (Đỉnh Phong Thú)', items: [{ id: 118701, count: 1, bind: 1 }, { id: 60800, count: 1, bind: 1 }, { id: 1213, count: 100, bind: 1 }] },
    { lv: 8, need: 30000, locked: 35000, items: [{ id: 102999, count: 1, bind: 1 }, { id: 108999, count: 1, bind: 1 }, { id: 109999, count: 1, bind: 1 }, { id: 10001, count: 3, bind: 1 }] },
    { lv: 9, need: 50000, locked: 55000, mountId: 20067, mountName: 'Hỗn Độn (Đỉnh Phong Thú)', titleId: 10, items: [{ id: 114801, count: 1, bind: 1 }, { id: 111999, count: 1, bind: 1 }, { id: 113999, count: 1, bind: 1 }] },
    { lv: 10, need: 75000, locked: 80000, items: [{ id: 121999, count: 1, bind: 1 }, { id: 122999, count: 1, bind: 1 }, { id: 123999, count: 1, bind: 1 }, { id: 124999, count: 1, bind: 1 }] },
    { lv: 11, need: 100000, locked: 120000, mountId: 20071, mountName: 'Tất Phương Điểu (Đỉnh Phong Thú)', titleId: 14, items: [{ id: 104999, count: 1, bind: 1 }, { id: 105999, count: 1, bind: 1 }, { id: 106999, count: 1, bind: 1 }, { id: 107999, count: 1, bind: 1 }] },
    { lv: 12, need: 150000, locked: 200000, mountId: 30006, mountName: 'Nghịch Thuỷ Thần (Đỉnh Phong Thú)', titleId: 11, items: [{ id: 110999, count: 1, bind: 1 }, { id: 57007, count: 2, bind: 1 }, { id: 2042, count: 50, bind: 1 }, { id: 1213, count: 500, bind: 1 }] },
  ];

  const VIP_DIRECT_SHOP = [
    { itemId: 101999, price: 1600, money: 1, effect: '【Chí Tôn Vũ Khí】Chí Tôn Thần Kiếm (+3.000 Công)!' },
    { itemId: 102999, price: 1400, money: 1, effect: '【Chí Tôn Kỳ Binh】Chí Tôn Kỳ Binh (+1.500 Công)!' },
    { itemId: 114999, price: 2000, money: 1, effect: '【Chí Tôn Thần Khí】Chí Tôn Thần Khí (+2.500 Công, +10.000 Sinh Lực)!' },
    { itemId: 103999, price: 1400, money: 1, effect: '【Chí Tôn Bảo Y】Giáp trụ Chí Tôn (+8.000 Sinh Lực)!' },
    { itemId: 112999, price: 1100, money: 1, effect: '【Chí Tôn Phi Phong】Áo choàng Chí Tôn (+6.000 Sinh Lực)!' },
    { itemId: 111999, price: 1200, money: 1, effect: '【Chí Tôn Ngọc Bội】Ngọc Bội Chí Tôn (+10.000 Sinh Lực)!' },
    { itemId: 113999, price: 1200, money: 1, effect: '【Chí Tôn Bảo Phù】Bảo Phù Chí Tôn (+1.000 Công)!' },
    { itemId: 108999, price: 1500, money: 2, effect: '【Mua Bằng TPoint Khóa】Chí Tôn Hạng Liên (+800 Công)!' },
    { itemId: 109999, price: 1500, money: 2, effect: '【Mua Bằng TPoint Khóa】Chí Tôn Giới (+800 Công, +4.000 Sinh Lực)!' },
    { itemId: 110999, price: 1500, money: 2, effect: '【Mua Bằng TPoint Khóa】Chí Tôn Trạc (+800 Công)!' },
    { itemId: 104999, price: 1300, money: 2, effect: '【Mua Bằng TPoint Khóa】Chí Tôn Hộ Thủ (+600 Công)!' },
    { itemId: 105999, price: 1300, money: 2, effect: '【Mua Bằng TPoint Khóa】Chí Tôn Yêu Đới (+5.000 Sinh Lực)!' },
    { itemId: 106999, price: 1300, money: 2, effect: '【Mua Bằng TPoint Khóa】Chí Tôn Hài!' },
    { itemId: 107999, price: 1300, money: 2, effect: '【Mua Bằng TPoint Khóa】Chí Tôn Quán (+6.000 Sinh Lực)!' },
    { itemId: 121999, price: 1100, money: 1, effect: '【Trang Bị Thú VIP】Chí Tôn Yên (+800 Công cho Thú cưỡi)!' },
    { itemId: 124999, price: 1100, money: 1, effect: '【Trang Bị Thú VIP】Chí Tôn Đề (+8.000 Sinh Lực cho Thú cưỡi)!' },
    { itemId: 991402, price: 250, money: 1, effect: '【Đặc Quyền VIP】Thẻ Sắc Danh đổi 8 màu tên Cầu Vồng lấp lánh (+7 ngày)!' },
    { itemId: 3015, price: 280, money: 1, effect: '【Sóc Báu Cực Phẩm】Thông Vàng-Đầy Sao cực hiếm!' },
    { itemId: 9222, price: 320, money: 1, effect: '【Bảo Rương VIP】Rương Kim Cương mở vòng quay thần bảo!' },
    { itemId: 7012, price: 180, money: 2, effect: '【Mua Bằng TPoint Khóa】Túi Như Ý (Lớn) mở Bát Quái Càn Khôn!' },
  ];
  const achCatalog = (() => {
    try { return loadAchievementCatalog().rows || []; }
    catch { return []; }
  })();
  const achPointsById = new Map(achCatalog.map(r => [r.id, r.point || 0]));

  // Runtime operator settings (controlled via /admin/):
  //   seasonMode: 'auto' | 'Q1' | 'Q2' | 'Q3' | 'Q4'
  //   serverOpenedAt: timestamp used for "Ngày mở Máy Chủ" in Đua Top
  //   offlineBonusEnabled: whether Boss/Dungeon/Active100 grant VNG top-up TPoint
  const runtime = {
    seasonMode: 'auto',
    monthMode: 'auto',
    serverOpenedAt: (() => {
      const d = new Date(now());
      return new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0).getTime();
    })(),
    offlineBonusEnabled: true,
    humanPriorityTop: true,
  };

  const notice = (ws, text) => send(ws, 112, w => w.u8(1).str(text));

  function forcedQuarterNum() {
    if (runtime.seasonMode === 'Q1') return 1;
    if (runtime.seasonMode === 'Q2') return 2;
    if (runtime.seasonMode === 'Q3') return 3;
    if (runtime.seasonMode === 'Q4') return 4;
    return 0;
  }

  function quarterTheme(q) {
    return config.quarters?.[String(q)] || {
      code: `Q${q}`,
      label: `Quý ${q}`,
      festival: `Đại Lễ Quý ${q}`,
      subtitle: 'Sự kiện ưu đãi theo Quý chuẩn VNG',
      color: '#ffcc00',
    };
  }

  function activeMonthTheme(realMonth) {
    const m = runtime.monthMode !== 'auto' && Number(runtime.monthMode) >= 1 && Number(runtime.monthMode) <= 12
      ? Number(runtime.monthMode)
      : realMonth;
    const spec = config.months?.[String(m)] || {
      title: `Lễ Hội Tháng ${pad2(m)}`,
      subtitle: 'Sự kiện phúc lợi tháng mới chuẩn VNG',
      bonusItem: 1213,
      bonusCount: 4,
    };
    return { month: m, ...spec };
  }

  function init(r) {
    if (!r) return null;
    const s = (r.vngEvents ||= {});
    s.totalPaid = Math.max(0, Number(s.totalPaid) || 0);
    s.totalSpent = Math.max(0, Number(s.totalSpent) || 0);
    s.dailyPaid ||= {};
    s.dailySpent ||= {};
    s.monthlyPaid ||= {};
    s.monthlySpent ||= {};
    s.monthWeekPaid ||= {};
    s.quarterlyPaid ||= {};
    s.quarterlySpent ||= {};
    s.yearlyPaid ||= {};
    s.yearlySpent ||= {};
    s.claimed ||= {};
    s.seenEvents ||= {};
    return s;
  }

  function pruneHistory(map, keep = 45) {
    const keys = Object.keys(map).sort();
    while (keys.length > keep) delete map[keys.shift()];
  }

  function quarterPaidOf(s, qWin) {
    return Math.max(s.quarterlyPaid[qWin.progressKey] || 0, s.quarterlyPaid[qWin.key] || 0);
  }

  function quarterSpentOf(s, qWin) {
    return Math.max(s.quarterlySpent[qWin.progressKey] || 0, s.quarterlySpent[qWin.key] || 0);
  }

  function monthPaidDaysCount(s, mWin, thr) {
    const prefix = mWin.key + '-';
    let count = 0;
    for (const [k, val] of Object.entries(s.dailyPaid)) {
      if (k.startsWith(prefix) && (val || 0) >= thr) count++;
    }
    return count;
  }

  function monthLoginDaysCount(r, mWin) {
    const mask = r.welfare?.sign?.month === `${mWin.year}-${mWin.month}` ? (r.welfare.sign.mask >>> 0) : 0;
    let bits = 0;
    for (let i = 1; i <= 31; i++) if (mask & (1 << i)) bits++;
    return Math.max(1, bits, Math.min(mWin.lastDay, r.welfare?.online?.loginTotal ? 1 : 0));
  }

  function achievementScore(r) {
    const ach = r.achievements;
    if (!ach || typeof ach !== 'object') return 0;
    if (Number(ach.points) > 0) return Math.floor(Number(ach.points));
    if (Array.isArray(ach.completed) && ach.completed.length > 0) {
      return ach.completed.reduce((sum, id) => sum + (achPointsById.get(Number(id)) || 10), 0);
    }
    const done = ach.done;
    if (!done || typeof done !== 'object') return 0;
    let sum = 0;
    for (const id of Object.keys(done)) sum += achPointsById.get(Number(id)) || 10;
    return sum;
  }

  function jingjieLevel(r) {
    return Math.max(0, Number(r.jingjie?.level) || 0);
  }

  function stageBag(r) {
    return {
      ...r,
      inventory: r.inventory
        ? { ...r.inventory, slots: (r.inventory.slots || []).map(it => ({ ...it })) }
        : undefined,
    };
  }

  // Stage & grant item + currency rewards atomically.
  // Supports negative virtual IDs used by chunk-KBIIUWAQ:
  //   -1: Đồng (copper), -2: TPoint (wallet.gold), -3: TPoint khóa (wallet.locked), -4: EXP
  function grantRewards(wsOrRole, items) {
    const ws = wsOrRole?.role ? wsOrRole : null;
    const r = ws ? ws.role : wsOrRole;
    if (!r) return false;
    const realItems = items.filter(it => it.id > 0);
    if (realItems.length > 0) {
      const staged = stageBag(r);
      for (const it of realItems) {
        if (!grant(staged, it.id, it.count)) return false;
      }
      if (staged.inventory) r.inventory = staged.inventory;
    }
    r.wallet ||= { gold: 0, locked: 0 };
    for (const it of items) {
      if (it.id === -1 && it.count > 0 && Number.isSafeInteger((r.copper || 0) + it.count)) {
        r.copper = (r.copper || 0) + it.count;
      } else if (it.id === -2 && it.count > 0) {
        r.wallet.gold = (r.wallet.gold || 0) + it.count;
      } else if (it.id === -3 && it.count > 0) {
        r.wallet.locked = (r.wallet.locked || 0) + it.count;
      } else if (it.id === -4 && it.count > 0) {
        rewardExp(r, it.count, 0);
      }
    }
    if (ws) onChange(ws);
    return true;
  }

  function awardDisplay(it) {
    if (it.id === -1) return { id: -1, count: it.count, name: `${fmtNum(it.count)} Đồng`, icon: 0, bind: 1 };
    if (it.id === -2) return { id: -2, count: it.count, name: `${fmtNum(it.count)} TPoint`, icon: 0, bind: 0 };
    if (it.id === -3) return { id: -3, count: it.count, name: `${fmtNum(it.count)} TPoint khóa`, icon: 0, bind: 1 };
    if (it.id === -4) return { id: -4, count: it.count, name: `${fmtNum(it.count)} EXP`, icon: 0, bind: 1 };
    const d = defs.get(it.id);
    return {
      id: it.id,
      count: it.count,
      name: d?.name || `#${it.id}`,
      icon: itemAssets.resolveIconSmall(d),
      iconBig: itemAssets.resolveIconBig(d),
      bind: it.bind !== undefined ? (it.bind ? 1 : 0) : 1,
    };
  }

  // =========================================================================
  // 1. NẠP TÍCH LŨY (C2642 -> S2643 x 4, S2644 HUD)
  // =========================================================================
  function buildTopupParts(r, t = now()) {
    const s = init(r);
    const wWin = weekWindow(t);
    const mWin = monthWindow(t);
    const qWin = quarterWindow(t, forcedQuarterNum());
    const qTheme = quarterTheme(qWin.quarter);
    const todayKey = fmtDateKey(new Date(t));
    const midSec = toMidnightSec(t);

    // Part 1: Nạp Ngày (7-day Monday..Sunday rolling cycle with make-up claims)
    const dailyCfg = config.topup?.daily || { line: 101, tiers: [] };
    const p1Days = wWin.days.map(d => {
      const status = d.index < wWin.curDay ? 0 : d.index === wWin.curDay ? 1 : 2;
      const paidThatDay = s.dailyPaid[d.key] || 0;
      const mocs = dailyCfg.tiers.map((tier, idx) => {
        const order = d.index * 100 + (idx + 1);
        const claimKey = `ntl:101:${wWin.key}:${order}`;
        const st = s.claimed[claimKey]
          ? 2
          : status === 2
            ? 0
            : paidThatDay >= tier.need
              ? 1
              : 0;
        return { order, need: tier.need, status: st, items: tier.items };
      });
      return { day: d.index, status, mocs };
    });

    // Part 2: Dài Hạn — Đại Lễ Tích Nạp Quý (auto-themed by Quarter)
    const longCfg = config.topup?.longTerm || { line: 102, tiers: [] };
    const qPaid = quarterPaidOf(s, qWin);
    const p2Mocs = longCfg.tiers.map((tier, idx) => {
      const order = idx + 1;
      const claimKey = `ntl:102:${qWin.key}:${order}`;
      const st = s.claimed[claimKey] ? 2 : qPaid >= tier.need ? 1 : 0;
      return { order, need: tier.need, status: st, items: tier.items };
    });

    // Part 3: Nạp Liên Tục Tháng
    const streakCfg = config.topup?.streak || { line: 103, dailyThreshold: 100, tiers: [] };
    const thr = streakCfg.dailyThreshold || 100;
    const gotDays = monthPaidDaysCount(s, mWin, thr);
    const p3Mocs = streakCfg.tiers.map((tier, idx) => {
      const order = idx + 1;
      const claimKey = `ntl:103:${mWin.key}:${order}`;
      const st = s.claimed[claimKey] ? 2 : gotDays >= tier.days ? 1 : 0;
      return { order, need: tier.days, status: st, items: tier.items, thr, got: gotDays };
    });

    // Part 4: Nạp Tuần Trong Tháng (Tuần 1..4)
    const weeklyCfg = config.topup?.weekly || { line: 104, tiers: [] };
    const p4Days = [1, 2, 3, 4].map(wk => {
      const status = wk < mWin.curWeek ? 0 : wk === mWin.curWeek ? 1 : 2;
      const wkPaid = s.monthWeekPaid[`${mWin.key}#W${wk}`] || 0;
      const mocs = weeklyCfg.tiers.map((tier, idx) => {
        const order = wk * 100 + (idx + 1);
        const claimKey = `ntl:104:${mWin.key}:${order}`;
        const st = s.claimed[claimKey]
          ? 2
          : status === 2
            ? 0
            : wkPaid >= tier.need
              ? 1
              : 0;
        return { order, need: tier.need, status: st, items: tier.items };
      });
      return { day: wk, status, mocs };
    });

    return [
      {
        part: 1,
        has: 1,
        line: 101,
        name: 'Nạp Ngày Võ Lâm',
        span: fmtSpan(wWin.startMs, wWin.endMs),
        state: 1,
        left: Math.max(1, Math.ceil((wWin.endMs - t) / 1000)),
        toMidnight: midSec,
        paid: s.dailyPaid[todayKey] || 0,
        cur: wWin.curDay,
        days: p1Days,
        mocs: [],
        desc: dailyCfg.desc || '',
      },
      {
        part: 2,
        has: 1,
        line: 102,
        name: `Tích Nạp ${qTheme.label}: ${qTheme.festival}`,
        span: fmtSpan(qWin.startMs, qWin.endMs),
        state: 1,
        left: Math.max(1, Math.ceil((qWin.endMs - t) / 1000)),
        toMidnight: midSec,
        paid: qPaid,
        cur: 0,
        days: [],
        mocs: p2Mocs,
        desc: `【${qTheme.label}/${qWin.year} · ${qTheme.festival}】${longCfg.desc || ''}`,
      },
      {
        part: 3,
        has: 1,
        line: 103,
        name: `Nạp Liên Tục Tháng ${pad2(mWin.month)}/${mWin.year}`,
        span: fmtSpan(mWin.startMs, mWin.endMs),
        state: 1,
        left: Math.max(1, Math.ceil((mWin.endMs - t) / 1000)),
        toMidnight: midSec,
        paid: s.dailyPaid[todayKey] || 0,
        cur: 0,
        days: [],
        mocs: p3Mocs,
        desc: streakCfg.desc || '',
      },
      {
        part: 4,
        has: 1,
        line: 104,
        name: `Nạp Tuần Tháng ${pad2(mWin.month)}/${mWin.year}`,
        span: fmtSpan(mWin.startMs, mWin.endMs),
        state: 1,
        left: Math.max(1, Math.ceil((mWin.endMs - t) / 1000)),
        toMidnight: mWin.toNextWeekSec,
        paid: s.monthWeekPaid[`${mWin.key}#W${mWin.curWeek}`] || 0,
        cur: mWin.curWeek,
        days: p4Days,
        mocs: [],
        desc: weeklyCfg.desc || '',
      },
    ];
  }

  function hasTopupDot(r, t = now()) {
    return buildTopupParts(r, t).some(p =>
      (p.part === 1 || p.part === 4)
        ? p.days.some(d => d.mocs.some(m => m.status === 1))
        : p.mocs.some(m => m.status === 1),
    );
  }

  function writeMoc(w, moc, part) {
    w.i32(moc.order).i32(moc.need).u8(moc.status).u16(moc.items.length);
    for (const it of moc.items) w.i32(it.id).i32(it.count).u8(it.bind ? 1 : 0);
    if (part === 3) w.i32(moc.thr || 100).u16(moc.got || 0);
  }

  function sendTopupHud(ws, t = now()) {
    if (!ws?.role) return;
    send(ws, S.TopupHud, w => w.u8(1).u8(hasTopupDot(ws.role, t) ? 1 : 0));
  }

  function sendTopupInfo(ws, t = now()) {
    if (!ws?.role) return;
    const parts = buildTopupParts(ws.role, t);
    for (const p of parts) {
      send(ws, S.TopupPart, w => {
        w.u8(p.part).u8(p.has ? 1 : 0);
        if (!p.has) return;
        w.i32(p.line).str(p.name).str(p.span).u8(p.state).i32(p.left).i32(p.toMidnight).i32(p.paid);
        if (p.part === 1 || p.part === 4) {
          w.u16(p.days.length).u16(p.cur);
          for (const d of p.days) {
            w.u16(d.day).u8(d.status).u16(d.mocs.length);
            for (const moc of d.mocs) writeMoc(w, moc, p.part);
          }
        } else {
          w.u16(p.mocs.length);
          for (const moc of p.mocs) writeMoc(w, moc, p.part);
        }
        w.str(p.desc || '');
      });
    }
    sendTopupHud(ws, t);
  }

  function claimTopup(ws, line, order) {
    const r = ws.role, s = init(r), t = now();
    const parts = buildTopupParts(r, t);
    const p = parts.find(x => x.line === line);
    if (!p) return;
    let found = null;
    if (p.part === 1 || p.part === 4) {
      for (const d of p.days) {
        const m = d.mocs.find(x => x.order === order);
        if (m) { found = m; break; }
      }
    } else {
      found = p.mocs.find(x => x.order === order) || null;
    }
    if (!found) return;
    if (found.status === 2) { notice(ws, 'Mốc thưởng nạp này đại hiệp đã nhận rồi.'); sendTopupInfo(ws, t); return; }
    if (found.status !== 1) { notice(ws, 'Chưa đạt đủ điều kiện tích nạp cho mốc này.'); sendTopupInfo(ws, t); return; }
    if (!grantRewards(ws, found.items)) {
      notice(ws, 'Túi đồ không đủ chỗ trống, hãy dọn túi trước khi nhận quà nạp!');
      sendTopupInfo(ws, t);
      return;
    }
    const wWin = weekWindow(t), mWin = monthWindow(t), qWin = quarterWindow(t, forcedQuarterNum());
    const periodKey = line === 101 ? wWin.key : line === 102 ? qWin.key : mWin.key;
    s.claimed[`ntl:${line}:${periodKey}:${order}`] = t;
    save();
    notice(ws, `Nhận thưởng thành công sự kiện 【${p.name}】!`);
    sendTopupInfo(ws, t);
    sendGiftDots(ws, t);
  }

  // =========================================================================
  // 2. TÍCH TIÊU (C2645 -> S2646, S2647 HUD)
  // =========================================================================
  function buildSpendTabs(r, t = now()) {
    const s = init(r);
    const wWin = weekWindow(t);
    const mWin = monthWindow(t);
    const qWin = quarterWindow(t, forcedQuarterNum());
    const yWin = yearWindow(t);
    const qTheme = quarterTheme(qWin.quarter);
    const todayKey = fmtDateKey(new Date(t));

    // Tab 1 (id 201): Tích Tiêu Ngày (7-day strip with make-up claims)
    const dCfg = config.spend?.daily || { id: 201, tiers: [] };
    const dDays = wWin.days.map(d => {
      const sp = s.dailySpent[d.key] || 0;
      const isFuture = d.index > wWin.curDay;
      const mocs = dCfg.tiers.map((tier, idx) => {
        const order = d.index * 100 + (idx + 1);
        const ck = `tp:201:${wWin.key}:${order}`;
        const st = s.claimed[ck] ? 2 : (!isFuture && sp >= tier.need) ? 1 : 0;
        return { order, need: tier.need, status: st, items: tier.items };
      });
      return { day: d.index, spent: sp, mocs };
    });
    const todayEntry = dDays.find(d => d.day === wWin.curDay) || dDays[0];

    // Tab 2 (id 202): Tích Tiêu Tháng
    const mCfg = config.spend?.monthly || { id: 202, tiers: [] };
    const mSpent = s.monthlySpent[mWin.key] || 0;
    const mMocs = mCfg.tiers.map((tier, idx) => {
      const order = idx + 1;
      const ck = `tp:202:${mWin.key}:${order}`;
      return { order, need: tier.need, status: s.claimed[ck] ? 2 : mSpent >= tier.need ? 1 : 0, items: tier.items };
    });

    // Tab 3 (id 203): Tích Tiêu Quý
    const qCfg = config.spend?.quarterly || { id: 203, tiers: [] };
    const qSpent = quarterSpentOf(s, qWin);
    const qMocs = qCfg.tiers.map((tier, idx) => {
      const order = idx + 1;
      const ck = `tp:203:${qWin.key}:${order}`;
      return { order, need: tier.need, status: s.claimed[ck] ? 2 : qSpent >= tier.need ? 1 : 0, items: tier.items };
    });

    // Tab 4 (id 204): Tích Tiêu Năm
    const yCfg = config.spend?.yearly || { id: 204, tiers: [] };
    const ySpent = s.yearlySpent[yWin.key] || 0;
    const yMocs = yCfg.tiers.map((tier, idx) => {
      const order = idx + 1;
      const ck = `tp:204:${yWin.key}:${order}`;
      return { order, need: tier.need, status: s.claimed[ck] ? 2 : ySpent >= tier.need ? 1 : 0, items: tier.items };
    });

    return [
      {
        id: 201,
        name: 'Tiêu Phí Ngày',
        span: fmtSpan(wWin.startMs, wWin.endMs),
        left: toMidnightSec(t),
        spent: s.dailySpent[todayKey] || 0,
        day: 1,
        mocs: todayEntry ? todayEntry.mocs : [],
        cur: wWin.curDay,
        days: dDays,
        periodKey: wWin.key,
      },
      {
        id: 202,
        name: `Tích Tiêu Tháng ${pad2(mWin.month)}`,
        span: fmtSpan(mWin.startMs, mWin.endMs),
        left: Math.max(1, Math.ceil((mWin.endMs - t) / 1000)),
        spent: mSpent,
        day: 0,
        mocs: mMocs,
        cur: 0,
        days: [],
        periodKey: mWin.key,
      },
      {
        id: 203,
        name: `Tích Tiêu ${qTheme.label}`,
        span: fmtSpan(qWin.startMs, qWin.endMs),
        left: Math.max(1, Math.ceil((qWin.endMs - t) / 1000)),
        spent: qSpent,
        day: 0,
        mocs: qMocs,
        cur: 0,
        days: [],
        periodKey: qWin.key,
      },
      {
        id: 204,
        name: `Tích Tiêu Năm ${yWin.year}`,
        span: fmtSpan(yWin.startMs, yWin.endMs),
        left: Math.max(1, Math.ceil((yWin.endMs - t) / 1000)),
        spent: ySpent,
        day: 0,
        mocs: yMocs,
        cur: 0,
        days: [],
        periodKey: yWin.key,
      },
    ];
  }

  function hasSpendDot(r, t = now()) {
    return buildSpendTabs(r, t).some(tab =>
      tab.mocs.some(m => m.status === 1) || tab.days.some(d => d.mocs.some(m => m.status === 1)),
    );
  }

  function writeSpendMocs(w, mocs) {
    w.u16(mocs.length);
    for (const m of mocs) {
      w.i32(m.order).i32(m.need).u8(m.status).u16(m.items.length);
      for (const it of m.items) w.i32(it.id).i32(it.count).u8(it.bind ? 1 : 0);
    }
  }

  function sendSpendHud(ws, t = now()) {
    if (!ws?.role) return;
    send(ws, S.SpendHud, w => w.u8(1).u8(hasSpendDot(ws.role, t) ? 1 : 0));
  }

  function sendSpendInfo(ws, t = now()) {
    if (!ws?.role) return;
    const tabs = buildSpendTabs(ws.role, t);
    send(ws, S.SpendTabs, w => {
      w.u8(tabs.length);
      for (const tab of tabs) {
        w.i32(tab.id).str(tab.name).str(tab.span).i32(tab.left).i32(tab.spent).u8(tab.day ? 1 : 0);
        writeSpendMocs(w, tab.mocs);
        if (tab.day) {
          w.i32(tab.cur).u16(tab.days.length);
          for (const d of tab.days) {
            w.i32(d.day).i32(d.spent);
            writeSpendMocs(w, d.mocs);
          }
        }
      }
    });
    sendSpendHud(ws, t);
  }

  function claimSpend(ws, tabId, order) {
    const r = ws.role, s = init(r), t = now();
    const tabs = buildSpendTabs(r, t);
    const tab = tabs.find(x => x.id === tabId);
    if (!tab) return;
    let found = tab.mocs.find(m => m.order === order) || null;
    if (!found && tab.day) {
      for (const d of tab.days) {
        const m = d.mocs.find(x => x.order === order);
        if (m) { found = m; break; }
      }
    }
    if (!found) return;
    if (found.status === 2) { notice(ws, 'Mốc thưởng Tích Tiêu này đã nhận rồi.'); sendSpendInfo(ws, t); return; }
    if (found.status !== 1) { notice(ws, 'Chưa tiêu đủ TPoint để nhận mốc này.'); sendSpendInfo(ws, t); return; }
    if (!grantRewards(ws, found.items)) {
      notice(ws, 'Túi đồ không đủ chỗ trống, hãy dọn bớt trước khi nhận thưởng Tích Tiêu!');
      sendSpendInfo(ws, t);
      return;
    }
    s.claimed[`tp:${tabId}:${tab.periodKey}:${order}`] = t;
    save();
    notice(ws, `Nhận thưởng thành công 【${tab.name}】!`);
    sendSpendInfo(ws, t);
  }

  // =========================================================================
  // 3. ĐUA TOP MÁY CHỦ & THEO QUÝ (C2700 -> S2705 + Gift Race Tabs 880001..880004)
  // =========================================================================
  const RACE_BOARDS = [
    { board: 1, eventId: 880001, title: 'Đua Top Lực Chiến', column: 'Lực chiến', value: r => Math.floor(power(r) || 0) },
    { board: 2, eventId: 880002, title: 'Đua Top Đẳng Cấp', column: 'Đẳng cấp', value: r => r.level || 1 },
    { board: 3, eventId: 880003, title: 'Đua Top Thành Tựu', column: 'Thành tựu', value: r => achievementScore(r) },
    { board: 4, eventId: 880004, title: 'Đua Top Cảnh Giới', column: 'Cảnh Giới', value: r => jingjieLevel(r) },
  ];

  function rankedBoard(boardNo, { excludeClones = false } = {}) {
    const spec = RACE_BOARDS.find(b => b.board === boardNo) || RACE_BOARDS[0];
    return roles()
      .filter(r => r && (!excludeClones || !r.isClone))
      .map(r => ({ id: r.id, name: r.name, value: spec.value(r), isClone: !!r.isClone }))
      .sort((a, b) => b.value - a.value || a.id - b.id)
      .map((row, i) => ({ ...row, rank: i + 1 }));
  }

  // O(N) top-K selector for /admin-api/events leaderboards (avoids 4 × full-roster O(N log N) sorts over 320+ clones!)
  function topKBoard(boardNo, k = 5) {
    const spec = RACE_BOARDS.find(b => b.board === boardNo) || RACE_BOARDS[0];
    const top = [];
    const list = roles();
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      if (!r) continue;
      const val = spec.value(r);
      const id = r.id;
      if (top.length === k) {
        const last = top[k - 1];
        if (val < last.value || (val === last.value && id >= last.id)) continue;
      }
      const entry = { id, name: r.name, value: val, isClone: !!r.isClone, rank: 0 };
      let pos = top.length;
      while (pos > 0) {
        const prev = top[pos - 1];
        if (val > prev.value || (val === prev.value && id < prev.id)) pos--;
        else break;
      }
      top.splice(pos, 0, entry);
      if (top.length > k) top.pop();
    }
    for (let i = 0; i < top.length; i++) top[i].rank = i + 1;
    return top;
  }
  function serverOpenDays(t = now()) {
    return Math.max(1, Math.floor((t - runtime.serverOpenedAt) / 86400000) + 1);
  }

  function sendDuaTop(ws, boardNo, reqPage, t = now()) {
    if (!ws?.role) return;
    const board = boardNo >= 1 && boardNo <= 4 ? boardNo : 1;
    const qWin = quarterWindow(t, forcedQuarterNum());
    const all = rankedBoard(board);
    const selfRow = all.find(row => row.id === ws.role.id);
    const pages = Math.max(1, Math.ceil(all.length / 10));
    const page = Math.max(1, Math.min(reqPage || 1, pages));
    const slice = all.slice((page - 1) * 10, page * 10);
    send(ws, S.DuaTopPage, w => {
      w.u8(board)
        .u8(1)
        .u16(Math.min(65535, serverOpenDays(t)))
        .u32(Math.floor(qWin.startMs / 1000))
        .u32(Math.floor(qWin.endMs / 1000))
        .u16(page)
        .u16(pages)
        .u8(slice.length);
      for (const row of slice) w.u16(row.rank).u32(row.id).str(row.name).f64(row.value);
      w.u16(selfRow ? selfRow.rank : 0);
    });
  }

  // =========================================================================
  // 4. TRUNG TÂM SỰ KIỆN "NHẬN QUÀ" (C1240..1246 -> S1260..1265)
  //    Gồm: Quà Nạp Đầu, Sự Kiện Tháng, Lễ Hội Quý, Tự Chọn Tuyệt Học Quý,
  //         Đại Lễ Kỷ Niệm Năm, Cửa Hàng Ưu Đãi Quý, Giftcode & 4 Bảng Đua TOP!
  // =========================================================================
  function buildGiftCatalog(r, t = now(), { includeRaces = true, onlyRaceEventId = 0 } = {}) {
    const s = init(r);
    const mWin = monthWindow(t);
    const qWin = quarterWindow(t, forcedQuarterNum());
    const yWin = yearWindow(t);
    const qTheme = quarterTheme(qWin.quarter);
    const nowSec = Math.floor(t / 1000);

    const mPaid = s.monthlyPaid[mWin.key] || 0;
    const qPaid = quarterPaidOf(s, qWin);
    const yPaid = s.yearlyPaid[yWin.key] || 0;
    const mLogins = monthLoginDaysCount(r, mWin);
    const bossToday = r.welfare?.daily?.boss || 0;
    const instToday = r.welfare?.daily?.instances || 0;

    const events = [
      // Event 11: Đại Lễ Nạp Đầu Chí Tôn (4 mốc quà khủng vĩnh viễn 1 lần)
      {
        id: 11,
        name: '[Hot] Đại Lễ Nạp Đầu',
        span: null,
        entries: [
          {
            view: 51,
            text: htmlBlock(
              htmlLine('◆ ĐẠI LỄ NẠP ĐẦU CHÍ TÔN — TẶNG THẦN BINH & THẦN THÚ ◆', '#ff9900'),
              htmlLine(`Tổng TPoint tích nạp của đại hiệp: ${fmtNum(s.totalPaid)} TPoint  ·  Bấm nút "Nạp" trên màn hình để mở Cổng Nạp VNG Pay!`, '#00ff99'),
              htmlLine('Đặc quyền Offline: Săn BOSS (+100 TPoint nạp), vượt Phó Bản (+40 TPoint nạp) & mở rương 100 Năng Động (+60 TPoint nạp) đều tính mốc nạp!', '#ffcc00'),
            ),
          },
          {
            view: 3,
            order: 1,
            claimKey: 'gf:11:1',
            ready: s.totalPaid >= 50,
            btn: 'Nhận quà khủng',
            text: htmlBlock(
              htmlLine('【Mốc 1 — Nạp Đầu 50 TPoint】Tặng ngay Chí Tôn Thần Kiếm + Ấn Lăng Ba + Thẻ Sắc Danh VIP!', '#ffcc00'),
              htmlLine(`Tiến độ: ${fmtNum(Math.min(s.totalPaid, 50))} / 50 TPoint`, '#9ef802'),
            ),
            awards: [
              { id: -1, count: 5000000 },
              { id: -3, count: 1000 },
              { id: 101999, count: 1, bind: 1 },
              { id: 991402, count: 1, bind: 1 },
              { id: 990403, count: 1, bind: 1 },
            ],
          },
          {
            view: 3,
            order: 2,
            claimKey: 'gf:11:2',
            ready: s.totalPaid >= 500,
            btn: 'Nhận thần giáp',
            text: htmlBlock(
              htmlLine('【Mốc 2 — Tích Nạp Đầu 500 TPoint】Tặng Chí Tôn Bảo Y + Truyền Thuyết Thần Long Phù + Bí Kíp Giáng Long!', '#ff6600'),
              htmlLine(`Tiến độ: ${fmtNum(Math.min(s.totalPaid, 500))} / 500 TPoint`, '#9ef802'),
            ),
            awards: [
              { id: -1, count: 15000000 },
              { id: 103999, count: 1, bind: 1 },
              { id: 113701, count: 1, bind: 1 },
              { id: 2042, count: 10, bind: 1 },
              { id: 9221, count: 5, bind: 1 },
            ],
          },
          {
            view: 3,
            order: 3,
            claimKey: 'gf:11:3',
            ready: s.totalPaid >= 1500,
            mountBonus: 20041,
            btn: 'Nhận Thần Khí & Long',
            text: htmlBlock(
              htmlLine('【Mốc 3 — Tích Nạp Đầu 1.500 TPoint】Tặng Chí Tôn Thần Khí + Mở Khóa Thẳng Thần Thú Thanh Long (Hiên Viên) Vào Chuồng!', '#ff33cc'),
              htmlLine(`Tiến độ: ${fmtNum(Math.min(s.totalPaid, 1500))} / 1.500 TPoint`, '#9ef802'),
            ),
            awards: [
              { id: 114999, count: 1, bind: 1 },
              { id: 9736, count: 2, bind: 1 },
              { id: 1213, count: 50, bind: 1 },
              { id: 3015, count: 3, bind: 1 },
            ],
          },
        ],
      },

      // Event 12: Sự Kiện Theo 12 Tháng Lễ Hội Việt Nam & VNG
      (() => {
        const mTheme = activeMonthTheme(mWin.month);
        return {
          id: 12,
          name: `Lễ Hội Tháng ${pad2(mTheme.month)}`,
          span: { start: Math.floor(mWin.startMs / 1000), end: Math.floor(mWin.endMs / 1000), now: nowSec },
          entries: [
            {
              view: 51,
              text: htmlBlock(
                htmlLine(`◆ THÁNG ${pad2(mTheme.month)}/${mWin.year}: ${mTheme.title.toUpperCase()} ◆`, '#00e5ff'),
                htmlLine(mTheme.subtitle, '#ffcc00'),
                htmlLine(`Điểm danh trong tháng: ${mLogins} ngày  ·  Tích nạp tháng này: ${fmtNum(mPaid)} TPoint`, '#9ef802'),
              ),
            },
            {
              view: 3,
              order: 1,
              claimKey: `gf:12:${mWin.key}:m${mTheme.month}:1`,
              ready: true,
              btn: 'Nhận lộc',
              text: htmlBlock(htmlLine(`【Lễ Bao ${mTheme.title}】Quà miễn phí mừng chủ đề Tháng ${pad2(mTheme.month)} cho mọi đại hiệp!`, '#00ff99')),
              awards: [
                { id: -1, count: 150000 },
                { id: -3, count: 250 },
                { id: mTheme.bonusItem || 1213, count: mTheme.bonusCount || 4, bind: 1 },
                { id: 3200, count: 2, bind: 1 },
              ],
            },
            {
              view: 3,
              order: 2,
              claimKey: `gf:12:${mWin.key}:2`,
              ready: mLogins >= 7,
              btn: 'Nhận thưởng',
              text: htmlBlock(htmlLine(`【Chuyên Cần Tháng ${pad2(mTheme.month)}】Điểm danh Phúc Lợi đủ 7 ngày trong tháng (${Math.min(mLogins, 7)}/7)`, '#ffcc00')),
              awards: [
                { id: -3, count: 400 },
                { id: 1213, count: 5, bind: 1 },
                { id: 7012, count: 2, bind: 1 },
                { id: 9150, count: 6, bind: 1 },
              ],
            },
            {
              view: 3,
              order: 3,
              claimKey: `gf:12:${mWin.key}:3`,
              ready: mPaid >= 1000,
              btn: 'Nhận thưởng',
              text: htmlBlock(htmlLine(`【Hào Phú Tháng ${pad2(mTheme.month)}】Tích nạp trong tháng đạt 1.000 TPoint (${fmtNum(Math.min(mPaid, 1000))}/1.000)`, '#ff9900')),
              awards: [
                { id: 1215, count: 4, bind: 1 },
                { id: 9221, count: 2, bind: 1 },
                { id: 3006, count: 3, bind: 1 },
                { id: 900031, count: 5, bind: 1 },
              ],
            },
            {
              view: 3,
              order: 4,
              claimKey: `gf:12:${mWin.key}:4`,
              ready: mPaid >= 3000,
              btn: 'Nhận thưởng',
              text: htmlBlock(htmlLine(`【Bá Chủ Tháng ${pad2(mTheme.month)}】Tích nạp trong tháng đạt 3.000 TPoint (${fmtNum(Math.min(mPaid, 3000))}/3.000)`, '#ff66cc')),
              awards: [
                { id: 2042, count: 8, bind: 1 },
                { id: 9408, count: 8, bind: 1 },
                { id: 9222, count: 2, bind: 1 },
                { id: 1318, count: 8, bind: 1 },
              ],
            },
          ],
        };
      })(),

      // Event 13: Lễ Hội Theo Quý (Tân Xuân / Hạ Nhiệt / Trung Thu / Đông Chí)
      {
        id: 13,
        name: `Lễ Hội ${qTheme.label}`,
        span: { start: Math.floor(qWin.startMs / 1000), end: Math.floor(qWin.endMs / 1000), now: nowSec },
        entries: [
          {
            view: 51,
            text: htmlBlock(
              htmlLine(`◆ ${qTheme.label.toUpperCase()}/${qWin.year}: ${qTheme.festival.toUpperCase()} ◆`, qTheme.color),
              htmlLine(qTheme.subtitle, '#ffcc00'),
              htmlLine(`Tích nạp ${qTheme.label}: ${fmtNum(qPaid)} TPoint  ·  Hạ BOSS hôm nay: ${bossToday}  ·  Phó bản hôm nay: ${instToday}`, '#9ef802'),
            ),
          },
          {
            view: 3,
            order: 1,
            claimKey: `gf:13:${qWin.key}:1`,
            ready: true,
            btn: 'Khai hội',
            text: htmlBlock(htmlLine(`【Lễ Bao ${qTheme.festival}】Quà mừng ${qTheme.label} dành tặng toàn thể nhân sĩ võ lâm!`, '#00ff99')),
            awards: [
              { id: -1, count: 300000 },
              { id: -3, count: 500 },
              { id: 1213, count: 5, bind: 1 },
              { id: 1101, count: 5, bind: 1 },
            ],
          },
          {
            view: 3,
            order: 2,
            claimKey: `gf:13:${fmtDateKey(new Date(t))}:2`,
            ready: bossToday >= 1 || instToday >= 1,
            btn: 'Nhận thưởng',
            text: htmlBlock(htmlLine(`【Chinh Phạt Giang Hồ ${qTheme.label}】(Mỗi ngày 1 lần) Tiêu diệt 1 BOSS Thế Giới hoặc vượt 1 Phó Bản hôm nay`, '#ffcc00')),
            awards: [
              { id: -3, count: 200 },
              { id: 1011, count: 6, bind: 1 },
              { id: 9298, count: 6, bind: 1 },
              { id: 9102, count: 2, bind: 1 },
            ],
          },
          {
            view: 3,
            order: 3,
            claimKey: `gf:13:${qWin.key}:3`,
            ready: qPaid >= 2500,
            btn: 'Nhận thưởng',
            text: htmlBlock(htmlLine(`【Đại Lễ ${qTheme.festival}】Tích nạp ${qTheme.label} đạt 2.500 TPoint (${fmtNum(Math.min(qPaid, 2500))}/2.500)`, '#ff9900')),
            awards: [
              { id: 1215, count: 6, bind: 1 },
              { id: 9494, count: 4, bind: 1 },
              { id: 9495, count: 4, bind: 1 },
              { id: 9736, count: 1, bind: 1 },
            ],
          },
        ],
      },

      // Event 14: Tự Chọn Bí Kíp Tuyệt Học Quý (view 9 multi-choice!)
      {
        id: 14,
        name: `Tuyệt Học ${qTheme.label}`,
        span: { start: Math.floor(qWin.startMs / 1000), end: Math.floor(qWin.endMs / 1000), now: nowSec },
        entries: [
          {
            view: 51,
            text: htmlBlock(
              htmlLine(`◆ TỰ CHỌN BÍ KÍP TUYỆT HỌC ${qTheme.label.toUpperCase()} ◆`, '#ff9900'),
              htmlLine(`Khi tích nạp ${qTheme.label} đạt mốc, đại hiệp được TỰ CHỌN 1 trong 4 bộ Bí Kíp Tuyệt Học trấn phái!`, '#ffcc00'),
              htmlLine(`Tích nạp ${qTheme.label} hiện tại: ${fmtNum(qPaid)} TPoint.`, '#00ff99'),
            ),
          },
          {
            view: 9,
            order: 1,
            claimKey: `gf:14:${qWin.key}:1`,
            ready: qPaid >= 1000,
            btn: s.claimed[`gf:14:${qWin.key}:1`] ? 'Đã chọn' : 'Chọn nhận',
            text: htmlBlock(
              htmlLine(
                `【Tự Chọn Đợt 1 — Mốc 1.000 TPoint ${qTheme.label}】` +
                  (s.claimed[`gf:14:${qWin.key}:1`] ? ' (ĐÃ NHẬN)' : ` (${fmtNum(Math.min(qPaid, 1000))}/1.000 TPoint — Chọn 1 món ×10)`),
                s.claimed[`gf:14:${qWin.key}:1`] ? '#888888' : '#00ff99',
              ),
            ),
            awards: [
              { id: 2042, count: 10, bind: 1 },
              { id: 9408, count: 10, bind: 1 },
              { id: 9494, count: 10, bind: 1 },
              { id: 1307, count: 10, bind: 1 },
            ],
          },
          {
            view: 9,
            order: 2,
            claimKey: `gf:14:${qWin.key}:2`,
            ready: qPaid >= 4000,
            btn: s.claimed[`gf:14:${qWin.key}:2`] ? 'Đã chọn' : 'Chọn nhận',
            text: htmlBlock(
              htmlLine(
                `【Tự Chọn Đợt 2 — Mốc 4.000 TPoint ${qTheme.label}】` +
                  (s.claimed[`gf:14:${qWin.key}:2`] ? ' (ĐÃ NHẬN)' : ` (${fmtNum(Math.min(qPaid, 4000))}/4.000 TPoint — Chọn 1 thần vật ×15)`),
                s.claimed[`gf:14:${qWin.key}:2`] ? '#888888' : '#ffcc00',
              ),
            ),
            awards: [
              { id: 1215, count: 15, bind: 1 },
              { id: 9120, count: 15, bind: 1 },
              { id: 1318, count: 15, bind: 1 },
              { id: 9393, count: 10, bind: 1 },
            ],
          },
        ],
      },

      // Event 15: Đại Lễ Kỷ Niệm Năm VLCM (Trưởng thành Cấp độ + Tích Nạp Cả Năm)
      {
        id: 15,
        name: `Đại Lễ Năm ${yWin.year}`,
        span: { start: Math.floor(yWin.startMs / 1000), end: Math.floor(yWin.endMs / 1000), now: nowSec },
        entries: [
          {
            view: 51,
            text: htmlBlock(
              htmlLine(`◆ ĐẠI LỄ KỶ NIỆM NĂM ${yWin.year} — VÕ LÂM CHÍ MỘNG ◆`, '#ff33cc'),
              htmlLine(`Đẳng cấp hiện tại: Cấp ${r.level || 1}  ·  Tổng tích nạp năm ${yWin.year}: ${fmtNum(yPaid)} TPoint`, '#ffcc00'),
            ),
          },
          {
            view: 3,
            order: 1,
            claimKey: `gf:15:${yWin.key}:1`,
            ready: (r.level || 1) >= 30,
            btn: 'Nhận quà',
            text: htmlBlock(htmlLine(`【Quà Trưởng Thành Năm ${yWin.year} — Cấp 30】Đạt cấp 30 trở lên (Hiện cấp ${r.level || 1})`, '#00ff99')),
            awards: [
              { id: -1, count: 200000 },
              { id: 1010, count: 15, bind: 1 },
              { id: 1009, count: 15, bind: 1 },
            ],
          },
          {
            view: 3,
            order: 2,
            claimKey: `gf:15:${yWin.key}:2`,
            ready: (r.level || 1) >= 60,
            btn: 'Nhận quà',
            text: htmlBlock(htmlLine(`【Quà Trưởng Thành Năm ${yWin.year} — Cấp 60】Đạt cấp 60 trở lên (Hiện cấp ${r.level || 1})`, '#00e5ff')),
            awards: [
              { id: -1, count: 500000 },
              { id: 1213, count: 10, bind: 1 },
              { id: 2042, count: 5, bind: 1 },
              { id: 9408, count: 5, bind: 1 },
            ],
          },
          {
            view: 3,
            order: 3,
            claimKey: `gf:15:${yWin.key}:3`,
            ready: (r.level || 1) >= 90,
            btn: 'Nhận quà',
            text: htmlBlock(htmlLine(`【Quà Đại Tông Sư Năm ${yWin.year} — Cấp 90】Đạt cấp 90 trở lên (Hiện cấp ${r.level || 1})`, '#ffcc00')),
            awards: [
              { id: -3, count: 1500 },
              { id: 1215, count: 8, bind: 1 },
              { id: 9736, count: 2, bind: 1 },
              { id: 9393, count: 5, bind: 1 },
            ],
          },
          {
            view: 3,
            order: 4,
            claimKey: `gf:15:${yWin.key}:4`,
            ready: yPaid >= 8000,
            btn: 'Nhận quà',
            text: htmlBlock(htmlLine(`【Tri Ân Quần Hùng Năm ${yWin.year}】Tích nạp trong năm đạt 8.000 TPoint (${fmtNum(Math.min(yPaid, 8000))}/8.000)`, '#ff6600')),
            awards: [
              { id: -2, count: 1000 },
              { id: 1215, count: 12, bind: 1 },
              { id: 57007, count: 1, bind: 1 },
              { id: 1318, count: 15, bind: 1 },
            ],
          },
        ],
      },

      // Event 16: Cửa Hàng Ưu Đãi Quý (view 10 — Quote + Buy bằng TPoint, tính luôn Tích Tiêu!)
      {
        id: 16,
        name: `Shop Ưu Đãi ${qTheme.code}`,
        span: { start: Math.floor(qWin.startMs / 1000), end: Math.floor(qWin.endMs / 1000), now: nowSec },
        entries: [
          {
            view: 51,
            text: htmlBlock(
              htmlLine(`◆ CỬA HÀNG ƯU ĐÃI ĐẶC BIỆT ${qTheme.label.toUpperCase()} ◆`, '#00ff99'),
              htmlLine('Mọi TPoint mua sắm tại Cửa Hàng Ưu Đãi đều được cộng trực tiếp vào sự kiện Tích Tiêu Ngày / Tháng / Quý / Năm!', '#ffcc00'),
            ),
          },
          ...(config.shop || []).map(row => {
            const d = defs.get(row.itemId);
            return {
              view: 10,
              itemId: row.itemId,
              itemName: d?.name || `#${row.itemId}`,
              iconBig: itemAssets.resolveIconBig(d),
              btn: `${row.price} TPoint`,
              text: htmlBlock(
                htmlLine(`【${d?.name || row.itemId}】Giá ưu đãi: ${fmtNum(row.price)} TPoint`, '#ffcc00'),
                htmlLine(row.effect || '', '#9ef802'),
              ),
            };
          }),
        ],
      },

      // Event 17: Lịch Vàng 7 Ngày & Đại Lễ Cuối Tuần (Thứ 2 .. Chủ Nhật)
      (() => {
        const dow = new Date(t).getDay();
        const todayKey = fmtDateKey(new Date(t));
        const wd = config.weekdays?.[String(dow)] || {
          name: 'Sự Kiện Hằng Ngày',
          weekend: dow === 0 || dow === 6,
          desc: 'Đăng nhập mỗi ngày nhận quà theo chủ đề trong tuần!',
          items: [{ id: -3, count: 200 }, { id: 3200, count: 2, bind: 1 }],
        };
        const dPaid = s.dailyPaid[todayKey] || 0;
        return {
          id: 17,
          name: wd.weekend ? '[Hot] Lễ Cuối Tuần' : 'Lịch Vàng 7 Ngày',
          span: null,
          entries: [
            {
              view: 51,
              text: htmlBlock(
                htmlLine(`◆ ${wd.name.toUpperCase()} ◆`, wd.weekend ? '#ff6600' : '#00e5ff'),
                htmlLine(wd.desc, '#ffcc00'),
                htmlLine('Thứ Bảy & Chủ Nhật tự động mở thêm 2 khung Giờ Vàng X2 EXP (14:00–16:00 & 20:00–22:00) cùng Gói Cuối Tuần đặc biệt!', '#9ef802'),
              ),
            },
            {
              view: 3,
              order: 1,
              claimKey: `gf:17:${todayKey}:1`,
              ready: true,
              btn: 'Nhận quà ngày',
              text: htmlBlock(htmlLine(`【Lộc Chủ Đề Hôm Nay】${wd.name} (Miễn phí mỗi ngày)`, '#00ff99')),
              awards: wd.items,
            },
            {
              view: 3,
              order: 2,
              claimKey: `gf:17:${todayKey}:2`,
              ready: wd.weekend && (dPaid >= 100 || bossToday >= 2),
              btn: wd.weekend ? 'Nhận lộc X2' : 'Mở T7 & CN',
              text: htmlBlock(
                htmlLine(
                  `【Đặc Quyền Đại Lễ Cuối Tuần】Thứ Bảy / Chủ Nhật tích nạp từ 100 TPoint (hoặc hạ 2 BOSS Thế Giới) nhận Rương Tử Kim & Đại Hồng Bao (Nạp ${fmtNum(Math.min(dPaid, 100))}/100 · BOSS ${Math.min(bossToday, 2)}/2)`,
                  '#ff9900',
                ),
              ),
              awards: [
                { id: 9221, count: 2, bind: 1 },
                { id: 7006, count: 2, bind: 1 },
                { id: 7012, count: 2, bind: 1 },
                { id: 9150, count: 10, bind: 1 },
              ],
            },
          ],
        };
      })(),

      // Event 18: Quỹ Đầu Tư Trưởng Thành Chí Tôn (Hoàn trả x5 TPoint theo cấp 20..100)
      {
        id: 18,
        name: 'Quỹ Trưởng Thành',
        span: null,
        entries: [
          {
            view: 51,
            text: htmlBlock(
              htmlLine('◆ QUỸ ĐẦU TƯ TRƯỞNG THÀNH CHÍ TÔN (HOÀN TRẢ GẤP 5 LẦN) ◆', '#ff9900'),
              htmlLine(
                s.totalPaid >= 1000
                  ? 'Trạng thái: ĐÃ KÍCH HOẠT QUỸ CHÍ TÔN! Hãy nhận thưởng theo từng mốc đẳng cấp dưới đây!'
                  : `Điều kiện kích hoạt miễn phí (không trừ TPoint): Tổng tích nạp đạt 1.000 TPoint (Hiện tại: ${fmtNum(s.totalPaid)}/1.000 TPoint).`,
                s.totalPaid >= 1000 ? '#00ff99' : '#ffcc00',
              ),
            ),
          },
          ...[
            [1, 20, 500, 500, 1213, 5],
            [2, 40, 800, 800, 3300, 4],
            [3, 60, 1000, 1000, 9221, 2],
            [4, 80, 1200, 1200, 1215, 5],
            [5, 100, 1500, 1500, 9222, 3],
          ].map(([ord, lv, tp, lockedTp, itemId, qty]) => ({
            view: 3,
            order: ord,
            claimKey: `gf:18:${ord}`,
            ready: s.totalPaid >= 1000 && (r.level || 1) >= lv,
            btn: 'Lĩnh quỹ',
            text: htmlBlock(
              htmlLine(
                `【Hoàn Trả Quỹ Cấp ${lv}】Đạt cấp ${lv} & kích hoạt Quỹ (Hiện cấp ${r.level || 1})`,
                (r.level || 1) >= lv ? '#00ff99' : '#ffcc00',
              ),
            ),
            awards: [
              { id: -2, count: tp },
              { id: -3, count: lockedTp },
              { id: itemId, count: qty, bind: 1 },
            ],
          })),
        ],
      },

      // Event 19: Thợ Săn Giang Hồ & Truy Sát BOSS Hằng Ngày (Rơi Quả Thông, Túi Như Ý, Túi Phúc)
      (() => {
        const todayKey = fmtDateKey(new Date(t));
        const mobsToday = r.welfare?.daily?.monsters || 0;
        return {
          id: 19,
          name: 'Thợ Săn Giang Hồ',
          span: null,
          entries: [
            {
              view: 51,
              text: htmlBlock(
                htmlLine('◆ THỢ SĂN GIANG HỒ & ĐẠI CHIẾN BOSS HẰNG NGÀY ◆', '#00ff99'),
                htmlLine(`Quái đã hạ hôm nay: ${fmtNum(mobsToday)}  ·  BOSS Thế Giới đã hạ hôm nay: ${bossToday}`, '#ffcc00'),
                htmlLine('Tích cực luyện công & săn BOSS mỗi ngày để nhận Quả Thông Sóc Báu, Túi Như Ý Bát Quái và Rương Tử Kim!', '#9ef802'),
              ),
            },
            {
              view: 3,
              order: 1,
              claimKey: `gf:19:${todayKey}:1`,
              ready: mobsToday >= 100,
              btn: 'Nhận thưởng',
              text: htmlBlock(htmlLine(`【Tiễu Trừ Ác Tặc I】Tiêu diệt 100 quái hôm nay (${Math.min(mobsToday, 100)}/100)`, '#00ff99')),
              awards: [
                { id: 3100, count: 3, bind: 1 },
                { id: 7004, count: 2, bind: 1 },
                { id: 9150, count: 3, bind: 1 },
              ],
            },
            {
              view: 3,
              order: 2,
              claimKey: `gf:19:${todayKey}:2`,
              ready: mobsToday >= 300,
              btn: 'Nhận thưởng',
              text: htmlBlock(htmlLine(`【Tiễu Trừ Ác Tặc II】Tiêu diệt 300 quái hôm nay (${Math.min(mobsToday, 300)}/300)`, '#00e5ff')),
              awards: [
                { id: 3200, count: 3, bind: 1 },
                { id: 7011, count: 2, bind: 1 },
                { id: 9150, count: 6, bind: 1 },
              ],
            },
            {
              view: 3,
              order: 3,
              claimKey: `gf:19:${todayKey}:3`,
              ready: bossToday >= 1,
              btn: 'Nhận thưởng',
              text: htmlBlock(htmlLine(`【Thợ Săn BOSS Thế Giới】Tiêu diệt 1 BOSS Thế Giới hôm nay (${Math.min(bossToday, 1)}/1)`, '#ff9900')),
              awards: [
                { id: 3300, count: 2, bind: 1 },
                { id: 7012, count: 1, bind: 1 },
                { id: 9221, count: 1, bind: 1 },
                { id: 9319, count: 10, bind: 1 },
              ],
            },
            {
              view: 3,
              order: 4,
              claimKey: `gf:19:${todayKey}:4`,
              ready: bossToday >= 3,
              btn: 'Nhận thưởng',
              text: htmlBlock(htmlLine(`【Độc Bá BOSS Thế Giới】Tiêu diệt 3 BOSS Thế Giới hôm nay (${Math.min(bossToday, 3)}/3)`, '#ff33cc')),
              awards: [
                { id: 9222, count: 1, bind: 1 },
                { id: 7006, count: 2, bind: 1 },
                { id: 3006, count: 2, bind: 1 },
                { id: 7822, count: 1, bind: 1 },
              ],
            },
          ],
        };
      })(),

      // Event 20: Chinh Phục Phó Bản & Võ Đài Hằng Ngày (Hòm Tự Chọn & Thiên Chùy)
      (() => {
        const todayKey = fmtDateKey(new Date(t));
        const pvpToday = r.welfare?.daily?.pvp || 0;
        return {
          id: 20,
          name: 'Phó Bản & Võ Đài',
          span: null,
          entries: [
            {
              view: 51,
              text: htmlBlock(
                htmlLine('◆ CHINH PHỤC PHÓ BẢN & VÕ ĐÀI LIÊN ĐẤU / HOA SƠN ◆', '#ffcc00'),
                htmlLine(`Phó bản vượt hôm nay: ${instToday}  ·  Trận Liên Đấu / Hoa Sơn hôm nay: ${pvpToday}`, '#9ef802'),
              ),
            },
            {
              view: 3,
              order: 1,
              claimKey: `gf:20:${todayKey}:1`,
              ready: instToday >= 1,
              btn: 'Nhận thưởng',
              text: htmlBlock(htmlLine(`【Vượt Ải Đầu Ngày】Hoàn thành 1 Phó Bản bất kỳ hôm nay (${Math.min(instToday, 1)}/1)`, '#00ff99')),
              awards: [
                { id: 7823, count: 1, bind: 1 },
                { id: 3004, count: 2, bind: 1 },
                { id: 9298, count: 5, bind: 1 },
              ],
            },
            {
              view: 3,
              order: 2,
              claimKey: `gf:20:${todayKey}:2`,
              ready: instToday >= 3,
              btn: 'Nhận thưởng',
              text: htmlBlock(htmlLine(`【Cao Thủ Phó Bản】Hoàn thành 3 Phó Bản trong ngày (${Math.min(instToday, 3)}/3)`, '#00e5ff')),
              awards: [
                { id: 710589, count: 1, bind: 1 },
                { id: 3005, count: 2, bind: 1 },
                { id: 9180, count: 1, bind: 1 },
              ],
            },
            {
              view: 3,
              order: 3,
              claimKey: `gf:20:${todayKey}:3`,
              ready: pvpToday >= 1,
              btn: 'Nhận thưởng',
              text: htmlBlock(htmlLine(`【Anh Hùng Luận Kiếm】Tham gia Liên Đấu 3vs3 hoặc Hoa Sơn Luận Kiếm hôm nay (${Math.min(pvpToday, 1)}/1)`, '#ff9900')),
              awards: [
                { id: 710590, count: 1, bind: 1 },
                { id: 7006, count: 1, bind: 1 },
                { id: 9319, count: 15, bind: 1 },
              ],
            },
          ],
        };
      })(),

      // Event 21: Lễ Bao Khai Mở Toàn Bộ Sự Kiện Mới (Trân Phẩm, Tầm Bảo, Túi Như Ý, Thích Khách, Bánh Chưng)
      {
        id: 21,
        name: '[Mới] Hội Tầm Bảo',
        span: null,
        entries: [
          {
            view: 51,
            text: htmlBlock(
              htmlLine('◆ KHAI MỞ ĐẠI HỘI SỰ KIỆN MỚI VÕ LÂM CHÍ MỘNG VNG ◆', '#ff6600'),
              htmlLine('1. 【Trân Phẩm Giờ Vàng】Biểu tượng Trân Phẩm trên đầu màn hình — mua bảo vật giới hạn bằng cả TPoint khóa & TPoint!', '#00ff99'),
              htmlLine('2. 【Tầm Bảo Sóc Báu & Thiên Chùy】Gặp Sóc Báu Tương Dương (49:72) hoặc nhấp đúp Quả Thông / Búa Chùy / Rương Tử Kim trong túi!', '#ffcc00'),
              htmlLine('3. 【Túi Như Ý Bát Quái】Nhấp đúp Túi Như Ý trong túi kèm Đá Huyền Hoàng để lật 8 thẻ Bát Quái & tích Hỗn Độn Khí!', '#00e5ff'),
              htmlLine('4. 【Thích Khách & Lễ Hội Tết】Gặp Lục Tiểu Phụng (77:146) nhận Mật Lệnh & Tiền Trang Ngầm; gặp Sứ Giả Hoạt Động (71:71) nấu Bánh Chưng & Chúc Phúc Năm Mới!', '#ff99ff'),
            ),
          },
          {
            view: 3,
            order: 1,
            claimKey: 'gf:21:1',
            ready: true,
            btn: 'Nhận trọn bộ',
            text: htmlBlock(htmlLine('【Lễ Bao Trải Nghiệm Đại Hội Sự Kiện】Tặng miễn phí toàn bộ đạo cụ mở màn mọi sự kiện mới!', '#00ff99')),
            awards: [
              { id: 7100, count: 1, bind: 1 },
              { id: 3300, count: 3, bind: 1 },
              { id: 7012, count: 2, bind: 1 },
              { id: 9150, count: 16, bind: 1 },
              { id: 9221, count: 2, bind: 1 },
              { id: 3005, count: 2, bind: 1 },
              { id: 7822, count: 1, bind: 1 },
            ],
          },
        ],
      },
      // Event 22: Đặc Quyền VIP Chí Tôn (VIP 1 → VIP 12 tặng Đỉnh Phong Thú & Thần Binh!)
      (() => {
        const curVip = VIP_TIERS.filter(v => s.totalPaid >= v.need).length;
        return {
          id: 22,
          name: `[VIP ${curVip}] Đặc Quyền VIP`,
          span: null,
          entries: [
            {
              view: 51,
              text: htmlBlock(
                htmlLine(`◆ HỆ THỐNG ĐẶC QUYỀN VIP CHÍ TÔN VNG (HIỆN TẠI: VIP ${curVip} / 12) ◆`, '#ffcc00'),
                htmlLine(`Tổng TPoint tích nạp trọn đời: ${fmtNum(s.totalPaid)} TPoint.`, '#00ff99'),
                htmlLine('Đạt các mốc VIP 3 / 5 / 7 / 9 / 11 / 12 tặng thẳng ĐỈNH PHONG THẦN THÚ max phẩm chất vào chuồng thú + Danh Hiệu Độc Quyền!', '#ff99ff'),
              ),
            },
            ...VIP_TIERS.map(v => ({
              view: 3,
              order: v.lv,
              claimKey: `gf:22:vip${v.lv}`,
              ready: s.totalPaid >= v.need,
              mountBonus: v.mountId || 0,
              titleBonus: v.titleId || 0,
              btn: `Quà VIP ${v.lv}`,
              text: htmlBlock(
                htmlLine(
                  `【Đặc Quyền VIP ${v.lv}】Tích nạp đạt ${fmtNum(v.need)} TPoint (${fmtNum(Math.min(s.totalPaid, v.need))}/${fmtNum(v.need)})` +
                    (v.mountName ? ` · TẶNG THẦN THÚ: ${v.mountName}!` : ''),
                  s.totalPaid >= v.need ? '#00ff99' : '#ffcc00',
                ),
              ),
              awards: [
                { id: -3, count: v.locked },
                ...v.items,
              ],
            })),
          ],
        };
      })(),

      // Event 23: Nạp Đơn Hoàn Trả Hằng Ngày (Hoàn trả TPoint Khóa khủng + Rương Kim Cương)
      (() => {
        const todayKey = fmtDateKey(new Date(t));
        const dPaid = s.dailyPaid[todayKey] || 0;
        const tiers = [
          [1, 300, 300, 3011, 2, 9221, 2],
          [2, 1000, 1000, 3013, 3, 9221, 4],
          [3, 3000, 3500, 3015, 4, 9222, 4],
          [4, 10000, 12000, 3006, 8, 9222, 8],
          [5, 25000, 35000, 114801, 1, 991402, 5],
        ];
        return {
          id: 23,
          name: '[Hot] Hoàn Trả Nạp Ngày',
          span: null,
          entries: [
            {
              view: 51,
              text: htmlBlock(
                htmlLine('◆ ĐẠI LỄ NẠP HÔM NAY — HOÀN TRẢ 100%+ TPOINT KHÓA & THÔNG VÀNG ◆', '#ff6600'),
                htmlLine(`Nạp trong ngày hôm nay: ${fmtNum(dPaid)} TPoint (Tự động làm mới 00:00 mỗi ngày).`, '#00ff99'),
              ),
            },
            ...tiers.map(([ord, need, rebate, it1, c1, it2, c2]) => ({
              view: 3,
              order: ord,
              claimKey: `gf:23:${todayKey}:${ord}`,
              ready: dPaid >= need,
              dailyTopupCur: dPaid,
              dailyTopupNeed: need,
              btn: 'Nhận hoàn trả',
              text: htmlBlock(
                htmlLine(`【Hoàn Trả Mốc ${fmtNum(need)} TP Hôm Nay】Tặng lại +${fmtNum(rebate)} TPoint Khóa & Bảo Vật (${fmtNum(Math.min(dPaid, need))}/${fmtNum(need)})`, '#ffcc00'),
              ),
              awards: [
                { id: -3, count: rebate },
                { id: it1, count: c1, bind: 1 },
                { id: it2, count: c2, bind: 1 },
              ],
            })),
          ],
        };
      })(),

      // Event 24: Cây Rung Tiền & Tụ Bảo Bồn VNG
      (() => {
        const todayKey = fmtDateKey(new Date(t));
        const dPaid = s.dailyPaid[todayKey] || 0;
        return {
          id: 24,
          name: 'Cây Rung Tiền VNG',
          span: null,
          entries: [
            {
              view: 51,
              text: htmlBlock(
                htmlLine('◆ CÂY RUNG TIỀN & TỤ BẢO BỒN HOÀNG KIM ◆', '#ffcc00'),
                htmlLine('Mỗi ngày đăng nhập được Rung Cây Tài Lộc miễn phí 1 lần, tích nạp mở thêm 3 tầng Tụ Bảo Bồn ngân lượng triệu phú!', '#9ef802'),
              ),
            },
            {
              view: 3,
              order: 1,
              claimKey: `gf:24:${todayKey}:1`,
              ready: true,
              btn: 'Rung cây ngay',
              text: htmlBlock(htmlLine('【Rung Cây Tài Lộc Miễn Phí Hằng Ngày】Tặng 5.000.000 Đồng + 500 TPoint Khóa + Đại Hồng Bao!', '#00ff99')),
              awards: [
                { id: -1, count: 5000000 },
                { id: -3, count: 500 },
                { id: 7006, count: 2, bind: 1 },
                { id: 3300, count: 2, bind: 1 },
              ],
            },
            {
              view: 3,
              order: 2,
              claimKey: `gf:24:${todayKey}:2`,
              ready: dPaid >= 200,
              dailyTopupCur: dPaid,
              dailyTopupNeed: 200,
              btn: 'Khai mở Bồn Bạc',
              text: htmlBlock(htmlLine(`【Tụ Bảo Bồn Tầng 1】Hôm nay tích nạp 200 TP nhận 25.000.000 Đồng + 1.000 TP Khóa + Túi Như Ý Lớn (${fmtNum(Math.min(dPaid, 200))}/200)`, '#00e5ff')),
              awards: [
                { id: -1, count: 25000000 },
                { id: -3, count: 1000 },
                { id: 7012, count: 3, bind: 1 },
                { id: 9150, count: 15, bind: 1 },
              ],
            },
            {
              view: 3,
              order: 3,
              claimKey: `gf:24:${todayKey}:3`,
              ready: dPaid >= 1500,
              dailyTopupCur: dPaid,
              dailyTopupNeed: 1500,
              btn: 'Khai mở Bồn Vàng',
              text: htmlBlock(htmlLine(`【Tụ Bảo Bồn Hoàng Kim】Hôm nay tích nạp 1.500 TP nhận 100.000.000 Đồng + 3.000 TP Khóa + Rương Kim Cương (${fmtNum(Math.min(dPaid, 1500))}/1.500)`, '#ff9900')),
              awards: [
                { id: -1, count: 100000000 },
                { id: -3, count: 3000 },
                { id: 9222, count: 4, bind: 1 },
                { id: 1213, count: 40, bind: 1 },
              ],
            },
          ],
        };
      })(),

      // Event 25: Phúc Lợi Chung Toàn Máy Chủ (cộng dồn cả người chơi & quần hùng Clone!)
      (() => {
        const serverTotal = roles().reduce((sum, x) => sum + (Number(x?.vngEvents?.totalPaid || x?.vngEvents?.totalTopup) || 0), 0);
        const tiers = [
          [1, 5000, [{ id: -3, count: 1000 }, { id: 3300, count: 5, bind: 1 }, { id: 1213, count: 20, bind: 1 }]],
          [2, 20000, [{ id: -3, count: 2000 }, { id: 7012, count: 5, bind: 1 }, { id: 9150, count: 25, bind: 1 }]],
          [3, 50000, [{ id: -3, count: 4000 }, { id: 9221, count: 5, bind: 1 }, { id: 3006, count: 5, bind: 1 }]],
          [4, 100000, [{ id: 113701, count: 1, bind: 1 }, { id: 2042, count: 15, bind: 1 }, { id: 9222, count: 5, bind: 1 }]],
        ];
        return {
          id: 25,
          name: 'Lộc Chung Toàn Server',
          span: null,
          entries: [
            {
              view: 51,
              text: htmlBlock(
                htmlLine('◆ ĐỒNG LÒNG VÕ LÂM — PHÚC LỢI THỊNH VƯỢNG TOÀN MÁY CHỦ ◆', '#00ff99'),
                htmlLine(`Tổng điểm Hưng Thịnh Nạp toàn máy chủ hiện tại: ${fmtNum(serverTotal)} điểm!`, '#ffcc00'),
                htmlLine('Cả máy chủ (bao gồm Quần Hùng Giang Hồ) cùng chung sức đạt mốc — mọi đại hiệp đều được lĩnh rương phúc lợi!', '#9ef802'),
              ),
            },
            ...tiers.map(([ord, need, awards]) => ({
              view: 3,
              order: ord,
              claimKey: `gf:25:${qWin.key}:${ord}`,
              ready: serverTotal >= need,
              btn: 'Hưởng lộc Server',
              text: htmlBlock(
                htmlLine(`【Rương Thịnh Vượng Máy Chủ Mốc ${fmtNum(need)}】(${fmtNum(Math.min(serverTotal, need))}/${fmtNum(need)})`, '#ffcc00'),
              ),
              awards,
            })),
          ],
        };
      })(),

      // Event 26: Tiệm Bảo Vật Chí Tôn VIP (Mua trực tiếp cả bằng TPoint và TPoint Khóa!)
      {
        id: 26,
        name: '[VIP] Tiệm Đồ Chí Tôn',
        span: null,
        entries: [
          {
            view: 51,
            text: htmlBlock(
              htmlLine('◆ KỲ TRÂN BẢO CÁC — TIỆM MUA TRỰC TIẾP TRANG BỊ CHÍ TÔN & ĐẠO CỤ VIP ◆', '#ff9900'),
              htmlLine('Cung cấp trọn bộ 16 món Trang Bị Nhân Vật & Thú Chí Tôn, Thẻ Sắc Danh Cầu Vồng, Thông Vàng, Rương Kim Cương! Hỗ trợ cả TPoint và TPoint Khóa!', '#00ff99'),
            ),
          },
          ...VIP_DIRECT_SHOP.map(row => {
            const d = defs.get(row.itemId);
            const unitLabel = row.money === 2 ? 'TP Khóa' : 'TPoint';
            return {
              view: 10,
              itemId: row.itemId,
              itemName: d?.name || `#${row.itemId}`,
              iconBig: itemAssets.resolveIconBig(d),
              btn: `${fmtNum(row.price)} ${unitLabel}`,
              text: htmlBlock(
                htmlLine(`【${d?.name || row.itemId}】Giá: ${fmtNum(row.price)} ${unitLabel}`, row.money === 2 ? '#00e5ff' : '#ffcc00'),
                htmlLine(row.effect || '', '#9ef802'),
              ),
            };
          }),
        ],
      },
      // 17. Sự Kiện Thu Thập & Hợp Thành Bảo Vật Giang Hồ VNG (đổi lặp lại từ nguyên liệu đánh Quái & BOSS + NPC 1727)
      {
        id: jianghuTreasure.COLLECTION_EVENT_ID,
        name: '[Hot] Hợp Thành Bảo Vật',
        span: { start: Math.floor(qWin.startMs / 1000), end: Math.floor(qWin.endMs / 1000), now: nowSec },
        entries: [
          {
            view: 51,
            text: htmlBlock(
              htmlLine('◆ Sự Kiện Thu Thập & Hợp Thành Bảo Vật Giang Hồ VNG ◆', '#ffcc00'),
              htmlLine(
                `Túi hiện có: Mảnh Thần Thiết ×${fmtNum(jianghuTreasure.bagCount(r, 912101))} · Túi Gấm Giang Hồ ×${fmtNum(jianghuTreasure.bagCount(r, 912102))} · Lệnh Bài Võ Lâm ×${fmtNum(jianghuTreasure.bagCount(r, 912103))}`,
                '#00ff99',
              ),
              htmlLine(
                'Đánh Quái, Tinh Anh & BOSS toàn cõi (hoặc gặp Sứ Giả Hoạt Động Tương Dương 71:71 / nhấp đúp nguyên liệu trong túi) để hợp thành không giới hạn!',
                '#80d8ff',
              ),
            ),
          },
          ...jianghuTreasure.RECIPES.map((rec) => {
            const ready = jianghuTreasure.hasCosts(r, rec.costs);
            const prog = jianghuTreasure.formatProgress(r, rec.costs);
            return {
              view: rec.view || 3,
              order: rec.order,
              claimKey: `gf:28:recipe:${rec.order}`,
              repeatable: true,
              costs: rec.costs,
              ready,
              btn: rec.view === 9 ? 'Chọn rèn' : 'Hợp thành',
              text: htmlBlock(
                htmlLine(`【Công Thức ${rec.order}】${rec.name}`, ready ? '#00ff99' : '#ffcc00'),
                htmlLine(`Tiến độ nguyên liệu: ${prog}`, ready ? '#9ef802' : '#ff9966'),
              ),
              awards: rec.rewards,
            };
          }),
        ],
      },
    ];

    // Append 4 Đua TOP Quý events (880001..880004) — automatically populates tab "Đua TOP" in client!
    if (includeRaces) {
      for (const rb of RACE_BOARDS) {
        if (onlyRaceEventId && rb.eventId !== onlyRaceEventId) continue;
        const list = rankedBoard(rb.board);
        const humanList = runtime.humanPriorityTop && !r.isClone ? rankedBoard(rb.board, { excludeClones: true }) : list;
        const top10 = list.slice(0, 10);
        const mine = list.find(x => x.id === r.id);
        const mineHuman = humanList.find(x => x.id === r.id);
        const myRank = mine ? mine.rank : 0;
        const effRank = mineHuman ? mineHuman.rank : myRank;
        const myVal = mine ? mine.value : 0;
        const tierClaimKey = `gf:${rb.eventId}:${qWin.key}:1`;
        const tierAwards = effRank === 1
          ? config.raceRewards.top1
          : (effRank >= 2 && effRank <= 3)
            ? config.raceRewards.top3
            : config.raceRewards.top10;
        const rankLabel = effRank > 0 && effRank !== myRank
          ? `Hạng người chơi #${effRank} · Toàn máy chủ #${myRank}`
          : (effRank ? `#${effRank}` : 'Chưa lên bảng');
        events.push({
          id: rb.eventId,
          name: rb.title,
          span: null,
          entries: [
            {
              view: 60,
              text: '',
              race: {
                state: 2, // đang đua (countdown live)
                start: Math.floor(qWin.startMs / 1000),
                end: Math.floor(qWin.endMs / 1000),
                now: nowSec,
                column: rb.column,
                rank: effRank,
                has: effRank > 0,
                value: myVal,
                note: `Mùa Đua Top ${qTheme.label}/${qWin.year} (${qTheme.festival}) — ${rankLabel}!`,
              },
            },
            {
              view: 61,
              text: '',
              table: {
                column: rb.column,
                rows: top10,
                footer: `Bảng xếp hạng cập nhật tức thì · Ngày mở máy chủ: ${serverOpenDays(t)} ngày`,
              },
            },
            {
              view: 62,
              text: htmlBlock(htmlLine('◆ Phần thưởng Hạng 1 toàn máy chủ ◆', '#ff6600')),
              awards: config.raceRewards.top1,
            },
            {
              view: 62,
              text: htmlBlock(htmlLine('◆ Phần thưởng Hạng 2 – 3 toàn máy chủ ◆', '#ffcc00')),
              awards: config.raceRewards.top3,
            },
            {
              view: 62,
              text: htmlBlock(htmlLine('◆ Phần thưởng Top 4 – 10 toàn máy chủ ◆', '#00e5ff')),
              awards: config.raceRewards.top10,
            },
            {
              view: 3,
              order: 1,
              claimKey: tierClaimKey,
              ready: effRank >= 1 && effRank <= 10 && myVal > 0,
              btn: 'Nhận lộc Top',
              text: htmlBlock(
                htmlLine(
                  `【Phúc Lợi Thượng Bảng ${qTheme.label}】Đạt Top 10 ${rb.column} nhận ngay thưởng mùa hiện tại (${rankLabel})`,
                  '#00ff99',
                ),
              ),
              awards: tierAwards,
            },
          ],
        });
      }
    }

    return events;
  }

  function claimableGiftEventIds(r, t = now(), prebuiltCatalog = null) {
    const s = init(r);
    const ids = [];
    const catalog = prebuiltCatalog || buildGiftCatalog(r, t);
    for (const ev of catalog) {
      const hasClaim = ev.entries.some(e =>
        (e.view === 3 || e.view === 9) && e.claimKey && e.ready && !s.claimed[e.claimKey],
      );
      if (hasClaim) ids.push(ev.id);
    }
    return ids;
  }

  function sendGiftDots(ws, t = now(), prebuiltCatalog = null) {
    if (!ws?.role || ws.isBot) return;
    const ids = claimableGiftEventIds(ws.role, t, prebuiltCatalog);
    send(ws, S.GiftDots, w => {
      w.u16(ids.length);
      for (const id of ids) w.i32(id);
      w.u8(ids.length > 0 ? 1 : 0);
    });
  }

  function sendFeatures(ws, t = now()) {
    if (!pushFeatures || !ws?.role || ws.isBot) return;
    const qWin = quarterWindow(t, forcedQuarterNum());
    const leftSec = Math.max(60, Math.ceil((qWin.endMs - t) / 1000));
    send(ws, S.Features, w => {
      w.u16(Unlocks.OPEN.length + 2);
      for (const id of Unlocks.OPEN) w.i32(id).u8(1).i32(0);
      w.i32(1).u8(1).i32(leftSec); // HUD "Nhận quà" (ev-xianshi) + countdown
      w.i32(2099).u8(1).i32(0);    // HUD "Bảng Xếp Hạng" (ev-rank)
    });
  }

  function sendGiftList(ws, tab = 1, t = now()) {
    if (!ws?.role || ws.isBot) return;
    const s = init(ws.role);
    const qWin = quarterWindow(t, forcedQuarterNum());
    const qTheme = quarterTheme(qWin.quarter);
    const catalog = buildGiftCatalog(ws.role, t);
    send(ws, S.GiftList, w => {
      w.i32(tab || 1);
      w.str(`Chuỗi sự kiện Võ Lâm Chí Mộng VNG · ${qTheme.label}/${qWin.year} (${qTheme.festival})`);
      w.u16(catalog.length);
      for (const ev of catalog) {
        const isNew = !s.seenEvents[ev.id] ? 1 : 0;
        w.i32(ev.id).str(ev.name).u8(isNew);
      }
      // Map NPC 1727 (Sứ Giả Hoạt Động Tương Dương) -> Event 28 ([Hot] Hợp Thành Bảo Vật) for client `Oot` func 1137!
      w.u16(1).i32(jianghuTreasure.COLLECTION_EVENT_ID).i32(jianghuTreasure.NPC_EVENT_ID);
    });
    sendGiftDots(ws, t, catalog);
  }

  function writeAwards(w, awards) {
    w.u8(awards.length);
    for (const raw of awards) {
      const a = awardDisplay(raw);
      w.i32(a.id).i32(a.count).str(a.name).i32(a.icon).u8(a.bind ? 1 : 0);
    }
  }

  function sendGiftCodeInfo(ws, t = now()) {
    const r = ws.role;
    init(r);
    const nowSec = Math.floor(t / 1000);
    const yWin = yearWindow(t);
    const entries = Object.entries(codes || {});
    const redeemedAtOf = code => {
      if (r.welfare?.codes?.[code]) return r.welfare.codes[code];
      const peer = roles().find(x => x.account && x.account === r.account && x.welfare?.codes?.[code]);
      return peer ? peer.welfare.codes[code] : 0;
    };
    send(ws, S.GiftInfo, w => {
      w.i32(GIFTCODE_EVENT_ID);
      w.u16(entries.length);
      entries.forEach(([code, def], idx) => {
        const claimedMs = redeemedAtOf(code);
        const awards = [];
        if (def.copper > 0) awards.push({ id: -1, count: def.copper });
        if (def.gold > 0) awards.push({ id: -2, count: def.gold });
        for (const it of def.items || []) awards.push({ id: it.id, count: it.count, bind: 1 });
        w.i32(GIFTCODE_EVENT_ID).u8(64).str(`Mã Quà: ${code}`);
        w.i32(idx + 1)
          .str(`Quà tặng tri ân Võ Lâm Chí Mộng (mỗi tài khoản nhập 1 lần).`)
          .str('Bấm "Điền mã" rồi nhấn "Nhận thưởng" để nhận ngay vào túi đồ!')
          .str(`Hiệu lực xuyên suốt năm ${yWin.year}`)
          .u32(Math.floor(yWin.startMs / 1000))
          .u32(Math.floor(yWin.endMs / 1000))
          .u32(nowSec)
          .u8(claimedMs > 0 ? 1 : 0)
          .str('');
        writeAwards(w, awards);
      });
      w.u8(0);  // no global span
      w.u16(0); // hours
      w.u16(0); // npc states
      w.u16(0); // shop links
      // showCodes trailer: fill every code so player can 1-click "Điền mã" / "Sao chép"
      w.u16(entries.length);
      entries.forEach(([code], idx) => w.u16(idx).str(code));
      // claimedAt trailer
      const claimedRows = entries
        .map(([code], idx) => ({ idx, sec: Math.floor((redeemedAtOf(code) || 0) / 1000) }))
        .filter(x => x.sec > 0);
      w.u16(claimedRows.length);
      for (const row of claimedRows) w.u16(row.idx).u32(row.sec);
    });
  }

  function sendGiftInfo(ws, eventId, t = now()) {
    if (!ws?.role) return;
    if (eventId === GIFTCODE_EVENT_ID) {
      sendGiftCodeInfo(ws, t);
      return;
    }
    const s = init(ws.role);
    const opts = eventId >= 880001
      ? { includeRaces: true, onlyRaceEventId: eventId }
      : { includeRaces: false };
    const catalog = buildGiftCatalog(ws.role, t, opts);
    const ev = catalog.find(x => x.id === eventId);
    if (!ev) {
      send(ws, S.GiftInfo, w => w.i32(eventId).u16(0).u8(0));
      return;
    }
    s.seenEvents[eventId] = 1;
    if (heldDefs) {
      const awardIds = ev.entries.flatMap((e) => (e.awards || []).map((a) => a.id).filter((id) => id > 0));
      if (awardIds.length) heldDefs(ws, awardIds);
    }
    const npcStates = [];
    send(ws, S.GiftInfo, w => {
      w.i32(ev.id);
      w.u16(ev.entries.length);
      ev.entries.forEach((e, idx) => {
        w.i32(ev.id).u8(e.view).str(e.text || '');
        if (e.view === 3 || e.view === 9) {
          writeAwards(w, e.awards || []);
          w.i32(e.order || 0).str(e.btn || 'Nhận thưởng');
          if (e.view === 3 && e.claimKey) {
            const st = s.claimed[e.claimKey] ? 2 : e.ready ? 1 : 0;
            npcStates.push({
              idx,
              func: Math.max(0, Math.floor(e.npcFunc || 0)),
              state: st,
              cur: Math.max(0, Math.floor(e.dailyTopupCur || 0)),
              need: Math.max(0, Math.floor(e.dailyTopupNeed || 0)),
            });
          }
        } else if (e.view === 10) {
          w.i32(e.itemId).str(e.itemName).i32(e.iconBig || 0).str(e.btn || 'Mua ngay');
        } else if (e.view === 51) {
          // header text only
        } else if (e.view === 60) {
          const rc = e.race;
          w.u8(rc.state).u32(rc.start).u32(rc.end).u32(rc.now)
            .str(rc.column).u16(rc.rank).u8(rc.has ? 1 : 0).f64(rc.value).str(rc.note);
        } else if (e.view === 61) {
          const tb = e.table;
          w.str(tb.column).u8(tb.rows.length);
          for (const row of tb.rows) w.u16(row.rank).str(row.name).f64(row.value);
          w.str(tb.footer || '');
        } else if (e.view === 62) {
          writeAwards(w, e.awards || []);
        }
      });
      if (ev.span) {
        w.u8(1).u32(ev.span.start).u32(ev.span.end).u32(ev.span.now);
      } else {
        w.u8(0);
      }
      w.u16(0); // hours
      w.u16(npcStates.length);
      for (const ns of npcStates) w.u16(ns.idx).i32(ns.func).u8(ns.state).i32(ns.cur).i32(ns.need);
      w.u16(0); // shop
      w.u16(0); // showCodes
      w.u16(0); // claimedAt
    });
  }

  function claimGift(ws, eventId, sub, order) {
    const r = ws.role, s = init(r), t = now();
    const opts = eventId >= 880001
      ? { includeRaces: true, onlyRaceEventId: eventId }
      : { includeRaces: false };
    const ev = buildGiftCatalog(r, t, opts).find(x => x.id === eventId);
    if (!ev) return;
    const entry = ev.entries.find(e => (e.view === 3 || e.view === 9) && e.order === order);
    if (!entry || !entry.claimKey) return;
    if (!entry.repeatable && s.claimed[entry.claimKey]) {
      notice(ws, 'Phần thưởng sự kiện này đại hiệp đã nhận rồi.');
      sendGiftInfo(ws, eventId, t);
      return;
    }
    if (!entry.ready || (Array.isArray(entry.costs) && !jianghuTreasure.hasCosts(r, entry.costs))) {
      const extra = Array.isArray(entry.costs) ? ` (${jianghuTreasure.formatProgress(r, entry.costs)})` : '';
      notice(ws, `Đại hiệp chưa đủ nguyên liệu của công thức hợp thành này${extra}.`);
      sendGiftInfo(ws, eventId, t);
      return;
    }
    let toGrant = entry.awards || [];
    if (entry.view === 9) {
      // `sub` carries the chosen itemId!
      const chosen = toGrant.find(a => a.id === sub);
      if (!chosen) { notice(ws, 'Lựa chọn phần thưởng không hợp lệ.'); return; }
      toGrant = [chosen];
    }
    if (heldDefs) {
      const gIds = toGrant.map(a => a.id).filter(id => id > 0);
      if (gIds.length) heldDefs(ws, gIds);
    }
    if (Array.isArray(entry.costs) && entry.costs.length > 0) {
      const staged = stageBag(r);
      if (!staged.inventory || !jianghuTreasure.consumeFromSlots(staged.inventory.slots, entry.costs)) {
        notice(ws, 'Nguyên liệu trong túi không đủ để hợp thành.');
        sendGiftInfo(ws, eventId, t);
        return;
      }
      staged.inventory.slots = staged.inventory.slots.filter(it => (it.count || 0) > 0);
      for (const it of toGrant.filter(x => x.id > 0)) {
        if (!grant(staged, it.id, it.count)) {
          notice(ws, 'Túi đồ đã đầy, vui lòng dọn túi trước khi hợp thành bảo vật!');
          return;
        }
      }
      r.inventory = staged.inventory;
      for (const it of toGrant.filter(x => x.id < 0)) {
        grantRewards(ws, [it]);
      }
      onChange(ws);
    } else if (!grantRewards(ws, toGrant)) {
      notice(ws, 'Túi đồ đã đầy, vui lòng dọn túi trước khi nhận quà sự kiện!');
      return;
    }
    let bonusMsg = '';
    if (entry.mountBonus && grantDirectMount(r, entry.mountBonus)) {
      const mName = mountModels[entry.mountBonus]?.[0] || 'Thần Thú';
      bonusMsg += ` Mở khóa thần thú 【${mName}】 vào chuồng!`;
    }
    if (entry.titleBonus) {
      if (entry.titleBonus === 3) r.vipTitle = true;
      else r.titlesGranted = [...new Set([...(r.titlesGranted || []), entry.titleBonus])];
      bonusMsg += ' Nhận Danh Hiệu Độc Quyền VIP!';
    }
    if (!entry.repeatable) s.claimed[entry.claimKey] = t;
    save();
    notice(ws, `${entry.repeatable ? 'Hợp thành' : 'Nhận thưởng'} thành công sự kiện 【${ev.name}】!${bonusMsg}`);
    sendGiftInfo(ws, eventId, t);
    sendGiftDots(ws, t);
  }

  function shopRowFor(eventId, itemId) {
    if (eventId === 16) return (config.shop || []).find(x => x.itemId === itemId) || null;
    if (eventId === 26) return VIP_DIRECT_SHOP.find(x => x.itemId === itemId) || null;
    return null;
  }

  function sendGiftQuote(ws, eventId, itemId) {
    const row = shopRowFor(eventId, itemId);
    if (!row) {
      notice(ws, 'Vật phẩm ưu đãi này hiện không mở bán.');
      return;
    }
    const d = defs.get(itemId);
    send(ws, S.GiftQuote, w => {
      w.i32(eventId)
        .i32(itemId)
        .i32(row.price)
        .u8(row.money || 1)
        .str(d?.name || `#${itemId}`)
        .i32(itemAssets.resolveIconBig(d))
        .str(row.effect || '');
    });
  }

  function handleGiftBuy(ws, eventId, itemId, count) {
    const r = ws.role;
    const row = shopRowFor(eventId, itemId);
    if (!row || !Number.isInteger(count) || count < 1 || count > 999) {
      notice(ws, 'Số lượng mua không hợp lệ.');
      return;
    }
    const cost = row.price * count;
    const moneyKind = row.money === 2 ? 2 : 1;
    const walletKey = moneyKind === 2 ? 'locked' : 'gold';
    r.wallet ||= { gold: 0, locked: 0 };
    if ((r.wallet[walletKey] || 0) < cost) {
      notice(ws, `Không đủ ${moneyKind === 2 ? 'TPoint khóa' : 'TPoint'} để mua vật phẩm ưu đãi.`);
      send(ws, S.GiftBuy, w => w.i32(itemId).u8(0).u8(moneyKind).i32(0));
      return;
    }
    if (!grantRewards(ws, [{ id: itemId, count, bind: 1 }])) {
      notice(ws, 'Túi đồ không đủ chỗ trống.');
      send(ws, S.GiftBuy, w => w.i32(itemId).u8(0).u8(moneyKind).i32(0));
      return;
    }
    r.wallet[walletKey] -= cost;
    if (moneyKind === 1) recordSpend(ws, cost, { silent: true });
    save();
    onChange(ws);
    const d = defs.get(itemId);
    notice(ws, `Mua ưu đãi thành công: +${count} ${d?.name || itemId} (-${fmtNum(cost)} TPoint)!`);
    send(ws, S.GiftBuy, w => w.i32(itemId).u8(1).u8(moneyKind).i32(count));
  }

  // =========================================================================
  // 5. GHI NHẬN NẠP (TOP-UP) & TIÊU (SPEND) TPOINT + QUẢN TRỊ ADMIN
  // =========================================================================
  function recordTopup(wsOrRole, amount, { creditWallet = true, source = '', t = now() } = {}) {
    const ws = wsOrRole?.role ? wsOrRole : null;
    const r = ws ? ws.role : wsOrRole;
    const pts = Math.floor(Number(amount) || 0);
    if (!r || pts <= 0) return false;
    const s = init(r);
    const d = new Date(t);
    const dayK = fmtDateKey(d);
    const mWin = monthWindow(t);
    const qWin = quarterWindow(t, forcedQuarterNum());
    const yWin = yearWindow(t);

    s.totalPaid += pts;
    s.dailyPaid[dayK] = (s.dailyPaid[dayK] || 0) + pts;
    s.monthlyPaid[mWin.key] = (s.monthlyPaid[mWin.key] || 0) + pts;
    s.monthWeekPaid[`${mWin.key}#W${mWin.curWeek}`] = (s.monthWeekPaid[`${mWin.key}#W${mWin.curWeek}`] || 0) + pts;
    s.quarterlyPaid[qWin.progressKey] = (s.quarterlyPaid[qWin.progressKey] || 0) + pts;
    s.yearlyPaid[yWin.key] = (s.yearlyPaid[yWin.key] || 0) + pts;
    pruneHistory(s.dailyPaid, 45);

    if (creditWallet) {
      r.wallet ||= { gold: 0, locked: 0 };
      r.wallet.gold = (r.wallet.gold || 0) + pts;
    }
    save();
    if (ws && ws.ready) {
      onChange(ws);
      sendTopupHud(ws, t);
      sendGiftDots(ws, t);
      const tag = source ? ` (${source})` : '';
      notice(ws, `【Sự Kiện Nạp】+${fmtNum(pts)} TPoint tính mốc Nạp Ngày / Tuần / Tháng / Quý / Năm${tag}!`);
    }
    if (pts >= 5000) {
      broadcast(`【Hào Hiệp Giang Hồ】Đại hiệp [${r.name}] vừa tích nạp +${fmtNum(pts)} TPoint, khuấy đảo chuỗi sự kiện Võ Lâm!`);
    }
    return true;
  }

  function recordSpend(wsOrRole, amount, { silent = false, t = now() } = {}) {
    const ws = wsOrRole?.role ? wsOrRole : null;
    const r = ws ? ws.role : wsOrRole;
    const pts = Math.floor(Number(amount) || 0);
    if (!r || pts <= 0) return false;
    const s = init(r);
    const d = new Date(t);
    const dayK = fmtDateKey(d);
    const mWin = monthWindow(t);
    const qWin = quarterWindow(t, forcedQuarterNum());
    const yWin = yearWindow(t);

    s.totalSpent += pts;
    s.dailySpent[dayK] = (s.dailySpent[dayK] || 0) + pts;
    s.monthlySpent[mWin.key] = (s.monthlySpent[mWin.key] || 0) + pts;
    s.quarterlySpent[qWin.progressKey] = (s.quarterlySpent[qWin.progressKey] || 0) + pts;
    s.yearlySpent[yWin.key] = (s.yearlySpent[yWin.key] || 0) + pts;
    pruneHistory(s.dailySpent, 45);

    save();
    if (ws && ws.ready) {
      sendSpendHud(ws, t);
      if (!silent && hasSpendDot(r, t)) {
        notice(ws, `【Tích Tiêu】Đã tiêu lũy kế hôm nay ${fmtNum(s.dailySpent[dayK])} TPoint — có mốc thưởng Tích Tiêu mới có thể nhận!`);
      }
    }
    return true;
  }

  function onOfflineActivity(ws, kind) {
    if (!runtime.offlineBonusEnabled || !ws?.role) return;
    const map = {
      worldBoss: [config.offlineBonuses?.worldBossTopup || 50, 'Thưởng săn BOSS Thế Giới'],
      instance: [config.offlineBonuses?.instanceClearTopup || 20, 'Thưởng vượt Phó Bản'],
      active100: [config.offlineBonuses?.active100Topup || 30, 'Thưởng đạt 100 Năng Động'],
    };
    const hit = map[kind];
    if (hit && hit[0] > 0) recordTopup(ws, hit[0], { creditWallet: true, source: hit[1] });
  }

  function resetRoleClaims(r, scope = 'all', t = now()) {
    const s = init(r);
    if (scope === 'all') {
      s.claimed = {};
      s.seenEvents = {};
    } else if (scope === 'counters') {
      r.vngEvents = {};
      init(r);
    } else if (scope === 'daily') {
      const dk = fmtDateKey(new Date(t));
      delete s.dailyPaid[dk];
      delete s.dailySpent[dk];
      const wWin = weekWindow(t);
      for (const k of Object.keys(s.claimed)) {
        if (k.includes(wWin.key) || k.includes(dk)) delete s.claimed[k];
      }
    }
    save();
  }

  function roleSummary(r, t = now()) {
    const s = init(r);
    const dk = fmtDateKey(new Date(t));
    const mWin = monthWindow(t);
    const qWin = quarterWindow(t, forcedQuarterNum());
    const yWin = yearWindow(t);
    return {
      totalPaid: s.totalPaid,
      totalSpent: s.totalSpent,
      todayPaid: s.dailyPaid[dk] || 0,
      todaySpent: s.dailySpent[dk] || 0,
      weekPaid: s.monthWeekPaid[`${mWin.key}#W${mWin.curWeek}`] || 0,
      monthPaid: s.monthlyPaid[mWin.key] || 0,
      monthSpent: s.monthlySpent[mWin.key] || 0,
      monthStreakDays: monthPaidDaysCount(s, mWin, config.topup?.streak?.dailyThreshold || 100),
      quarterKey: qWin.key,
      quarterPaid: quarterPaidOf(s, qWin),
      quarterSpent: quarterSpentOf(s, qWin),
      yearKey: yWin.key,
      yearPaid: s.yearlyPaid[yWin.key] || 0,
      yearSpent: s.yearlySpent[yWin.key] || 0,
      claimedCount: Object.keys(s.claimed).length,
    };
  }

  function status(t = now()) {
    const mWin = monthWindow(t);
    const qWin = quarterWindow(t, forcedQuarterNum());
    const yWin = yearWindow(t);
    const qTheme = quarterTheme(qWin.quarter);
    const mTheme = activeMonthTheme(mWin.month);
    return {
      seasonMode: runtime.seasonMode,
      monthMode: runtime.monthMode,
      offlineBonusEnabled: runtime.offlineBonusEnabled,
      humanPriorityTop: runtime.humanPriorityTop,
      serverOpenDays: serverOpenDays(t),
      activeMonth: `${pad2(mWin.month)}/${mWin.year}`,
      activeMonthTheme: mTheme,
      activeWeekInMonth: mWin.curWeek,
      activeQuarter: {
        quarter: qWin.quarter,
        realQuarter: qWin.realQuarter,
        key: qWin.key,
        ...qTheme,
      },
      activeYear: yWin.year,
      offlineBonuses: config.offlineBonuses,
      leaderboards: RACE_BOARDS.map(rb => ({
        board: rb.board,
        title: rb.title,
        column: rb.column,
        top5: topKBoard(rb.board, 5),
      })),
    };
  }

  function setMonthMode(mode) {
    if (mode !== 'auto' && !(Number.isInteger(Number(mode)) && Number(mode) >= 1 && Number(mode) <= 12)) return false;
    runtime.monthMode = mode === 'auto' ? 'auto' : Number(mode);
    const t = now();
    for (const peer of clients) {
      if (peer.isBot) continue;
      if (peer.ready && peer.readyState === 1 && peer.role) sendGiftDots(peer, t);
    }
    return true;
  }

  function setSeasonMode(mode) {
    if (!['auto', 'Q1', 'Q2', 'Q3', 'Q4'].includes(mode)) return false;
    runtime.seasonMode = mode;
    const t = now();
    for (const peer of clients) {
      if (peer.isBot) continue;
      if (peer.ready && peer.readyState === 1 && peer.role) {
        sendFeatures(peer, t);
        sendTopupHud(peer, t);
        sendSpendHud(peer, t);
        sendGiftDots(peer, t);
      }
    }
    return true;
  }

  function setOfflineBonus(enabled) {
    runtime.offlineBonusEnabled = !!enabled;
    return runtime.offlineBonusEnabled;
  }

  function setHumanPriorityTop(enabled) {
    runtime.humanPriorityTop = !!enabled;
    return runtime.humanPriorityTop;
  }

  function setServerOpenDays(days, t = now()) {
    const d = Math.max(1, Math.min(3650, Math.floor(Number(days) || 1)));
    runtime.serverOpenedAt = t - (d - 1) * 86400000;
    return serverOpenDays(t);
  }

  function exportConfig() {
    return { ...runtime };
  }

  function importConfig(cfg) {
    if (!cfg || typeof cfg !== 'object') return false;
    if (['auto', 'Q1', 'Q2', 'Q3', 'Q4'].includes(cfg.seasonMode)) runtime.seasonMode = cfg.seasonMode;
    if (cfg.monthMode === 'auto' || (Number.isInteger(Number(cfg.monthMode)) && Number(cfg.monthMode) >= 1 && Number(cfg.monthMode) <= 12)) {
      runtime.monthMode = cfg.monthMode === 'auto' ? 'auto' : Number(cfg.monthMode);
    }
    if (cfg.offlineBonusEnabled !== undefined) runtime.offlineBonusEnabled = !!cfg.offlineBonusEnabled;
    if (cfg.humanPriorityTop !== undefined) runtime.humanPriorityTop = !!cfg.humanPriorityTop;
    if (Number.isFinite(cfg.serverOpenedAt) && cfg.serverOpenedAt > 0) runtime.serverOpenedAt = Number(cfg.serverOpenedAt);
    return true;
  }

  function passSummary(r, t = now()) {
    const p = r?.passes || {};
    const todayKey = fmtDateKey(new Date(t));
    const weeklyDaysLeft = p.weeklyUntil > t ? Math.max(1, Math.ceil((p.weeklyUntil - t) / 86400000)) : 0;
    const monthlyDaysLeft = p.monthlyUntil > t ? Math.max(1, Math.ceil((p.monthlyUntil - t) / 86400000)) : 0;
    return {
      weeklyActive: weeklyDaysLeft > 0,
      monthlyActive: monthlyDaysLeft > 0,
      weeklyDaysLeft,
      monthlyDaysLeft,
      weeklyClaimedToday: p.weeklyClaimDay === todayKey,
      monthlyClaimedToday: p.monthlyClaimDay === todayKey,
    };
  }

  function deliverDailyPassRewards(wsOrRole, t = now()) {
    const ws = wsOrRole?.role ? wsOrRole : null;
    const r = ws ? ws.role : wsOrRole;
    if (!r || r.isClone) return 0;
    const p = (r.passes ||= { weeklyUntil: 0, monthlyUntil: 0, weeklyClaimDay: '', monthlyClaimDay: '' });
    const todayKey = fmtDateKey(new Date(t));
    let delivered = 0;

    if (p.weeklyUntil > t && p.weeklyClaimDay !== todayKey) {
      p.weeklyClaimDay = todayKey;
      const daysLeft = Math.max(1, Math.ceil((p.weeklyUntil - t) / 86400000));
      if (r.zhenqi) r.zhenqi.now = Math.min(r.zhenqi.max || 1_000_000, (r.zhenqi.now || 0) + 20000);
      if (deliverMail) {
        deliverMail(r, {
          from: 'Thẻ Tuần VNG',
          title: `Lộc Hằng Ngày — Thẻ Tuần (còn ${daysLeft} ngày)`,
          body: `Đại hiệp nhận lương hằng ngày từ Thẻ Tuần Hoàng Kim: +300 TP Khóa, +2.000.000 Đồng, +20.000 Chân Khí, 2 Long Châu & 3 Đĩnh Bạc!`,
          locked: 300,
          copper: 2_000_000,
          items: [
            { id: 1213, count: 2, bind: true },
            { id: 9319, count: 3, bind: true },
          ],
        });
      }
      delivered++;
    }

    if (p.monthlyUntil > t && p.monthlyClaimDay !== todayKey) {
      p.monthlyClaimDay = todayKey;
      const daysLeft = Math.max(1, Math.ceil((p.monthlyUntil - t) / 86400000));
      if (r.zhenqi) r.zhenqi.now = Math.min(r.zhenqi.max || 1_000_000, (r.zhenqi.now || 0) + 50000);
      if (deliverMail) {
        deliverMail(r, {
          from: 'Thẻ Tháng VNG',
          title: `Lộc Hằng Ngày — Thẻ Tháng (còn ${daysLeft} ngày)`,
          body: `Đại hiệp nhận lương hằng ngày từ Thẻ Tháng Chí Tôn: +800 TP Khóa, +5.000.000 Đồng, +50.000 Chân Khí, Đại Hồng Bao, 5 Đá Huyền Hoàng & 5 Long Châu!`,
          locked: 800,
          copper: 5_000_000,
          items: [
            { id: 7006, count: 1, bind: true },
            { id: 9150, count: 5, bind: true },
            { id: 1213, count: 5, bind: true },
          ],
        });
      }
      delivered++;
    }

    if (delivered > 0) {
      save();
      if (ws?.ready) {
        onChange(ws);
        notice(ws, `【Đặc Quyền Thẻ VIP】Đã phát lương hằng ngày Thẻ Tuần/Thẻ Tháng vào Phi Cáp Truyền Thư (phím H)!`);
      }
    }
    return delivered;
  }

  function activatePass(wsOrRole, kind, days, t = now()) {
    const ws = wsOrRole?.role ? wsOrRole : null;
    const r = ws ? ws.role : wsOrRole;
    if (!r) return null;
    const p = (r.passes ||= { weeklyUntil: 0, monthlyUntil: 0, weeklyClaimDay: '', monthlyClaimDay: '' });
    const addMs = Math.max(1, Number(days) || 7) * 86400000;
    if (kind === 'weekly') {
      p.weeklyUntil = Math.max(t, p.weeklyUntil || 0) + addMs;
    } else if (kind === 'monthly') {
      p.monthlyUntil = Math.max(t, p.monthlyUntil || 0) + addMs;
    }
    deliverDailyPassRewards(wsOrRole, t);
    save();
    return passSummary(r, t);
  }

  function vipThresholds() {
    return VIP_TIERS.map(tier => tier.need);
  }

  function login(ws) {
    if (!ws?.role || ws.isBot) return;
    init(ws.role);
    const t = now();
    deliverDailyPassRewards(ws, t);
    sendFeatures(ws, t);
    sendTopupHud(ws, t);
    sendSpendHud(ws, t);
    sendGiftDots(ws, t);
  }

  function handle(ws, id, b) {
    if (!Object.values(C).includes(id)) return false;
    if (!ws.ready || !ws.role) return true;
    const t = now();
    switch (id) {
      case C.TopupInfo:
        sendTopupInfo(ws, t);
        return true;
      case C.SpendInfo:
        sendSpendInfo(ws, t);
        return true;
      case C.GiftList:
        if (b.length !== 4) throw Error('vng-events length');
        sendGiftList(ws, b.readInt32BE(0), t);
        return true;
      case C.GiftInfo:
        if (b.length !== 4) throw Error('vng-events length');
        sendGiftInfo(ws, b.readInt32BE(0), t);
        return true;
      case C.Claim: {
        if (b.length !== 12) throw Error('vng-events length');
        const targetId = b.readInt32BE(0);
        const sub = b.readInt32BE(4);
        const order = b.readInt32BE(8);
        if (targetId >= 101 && targetId <= 109) claimTopup(ws, targetId, order);
        else if (targetId >= 201 && targetId <= 209) claimSpend(ws, targetId, order);
        else claimGift(ws, targetId, sub, order);
        return true;
      }
      case C.GiftQuote:
        if (b.length !== 8) throw Error('vng-events length');
        sendGiftQuote(ws, b.readInt32BE(0), b.readInt32BE(4));
        return true;
      case C.GiftBuy:
        if (b.length !== 12) throw Error('vng-events length');
        handleGiftBuy(ws, b.readInt32BE(0), b.readInt32BE(4), b.readInt32BE(8));
        return true;
      case C.SkillPill:
        send(ws, S.SkillPill, w => w.u8(0));
        return true;
      case C.NpcClaim: {
        if (b.length === 8) {
          const npcId = b.readInt32BE(0);
          const func = b.readInt32BE(4);
          if (onNpcClaim && onNpcClaim(ws, npcId, func, t)) {
            return true;
          }
          if (func === jianghuTreasure.NPC_FUNC_DAILY && onNpcDailyStarter) {
            onNpcDailyStarter(ws, t);
          }
        }
        sendGiftList(ws, 1, t);
        sendGiftInfo(ws, jianghuTreasure.COLLECTION_EVENT_ID, t);
        return true;
      }
      case C.DuaTop:
        if (b.length !== 3) throw Error('vng-events length');
        sendDuaTop(ws, b.readUInt8(0), b.readUInt16BE(1), t);
        return true;
      default:
        return false;
    }
  }

  return {
    init,
    login,
    handle,
    recordTopup,
    recordSpend,
    onOfflineActivity,
    resetRoleClaims,
    roleSummary,
    passSummary,
    activatePass,
    deliverDailyPassRewards,
    vipThresholds,
    status,
    setSeasonMode,
    setMonthMode,
    setOfflineBonus,
    setHumanPriorityTop,
    setServerOpenDays,
    exportConfig,
    importConfig,
    sendTopupInfo,
    sendTopupHud,
    sendSpendInfo,
    sendSpendHud,
    sendGiftList,
    sendGiftInfo,
    sendGiftDots,
    sendDuaTop,
    C,
    S,
  };
};

module.exports.packets = {
  sizes: {
    1240: 4,
    1241: 4,
    1242: 12,
    1243: 8,
    1244: 12,
    1245: 4,
    1246: 8,
    2642: 0,
    2645: 0,
    2700: 3,
  },
};
module.exports.C = C;
module.exports.S = S;
