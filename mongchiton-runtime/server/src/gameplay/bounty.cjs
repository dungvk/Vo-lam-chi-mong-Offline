// Hệ thống Truy Nã Giang Hồ & Săn Ác Bá Đại Lục 5 Sao (10 Vòng/Ngày · Bảo Khố Hiệp Nghĩa · build 7c1bebf98598):
//   • Bảng điểm nóng truy nã mở rộng sang toàn bộ 26+ bản đồ cấp cao 20301..20326 (và bí cảnh 20327..20328)
//     cho nhân vật Lv 100–500 (kèm Chuyển Sinh / Phi Thăng), song song điểm nóng bản đồ gốc cho Lv 1–99.
//   • Hệ thống cấp độ nhiệm vụ 1★ – 5★ (Bình Thường · Tinh Nhuệ · Huyền Thiết · Địa Sát · Thiên Sát Ác Bá):
//       - Cấp sao càng cao hệ số thưởng EXP / Đồng / Chân Khí / TP Khóa & Điểm Hiệp Nghĩa càng lớn (tới 3.2× ở 5★).
//       - Có thể thăng trực tiếp lệnh hiện tại lên 5★ bằng lượt miễn phí mỗi ngày, Truy Nã Lệnh Hoàng Kim (912701) hoặc Đồng.
//   • Nhiệm vụ 5★ triệu hồi trực tiếp 【Ác Bá 5★】 Tinh Anh Đại Lục trên ô đi được (!solid) kèm thoại khiêu chiến S825/S108,
//     đồng thời hiệu triệu Tổ Đội Clone AI cùng vây đánh (kể cả Clone AI kết liễu vẫn tính trọn công trạng & thưởng cho chủ nhân!).
//   • Tích lũy Điểm Hiệp Nghĩa (bảo lưu vĩnh viễn qua ngày) & Hiệp Nghĩa Lệnh Bài (912702) để đổi 6 gói Thần Vật
//     tại Bảo Khố Hiệp Nghĩa Lục Phiến Môn (Rương Thần Vật Hiệp Nghĩa 912703, Tinh Hồn, Đá Ám Khí, Ngọc Cấp 10,
//     Hồng Hoang Đúc Hồn Thạch và Thần Binh Tiên Thiên / Hồng Hoang Bậc 320–450 đúng môn phái!).
//   • Kết nối NPC Tổng Bổ Đầu Lục Phiến Môn — Đao Khách (1673, Tương Dương 115:70) qua S320 (1067/1068 -> C1246),
//     nhấp đúp vật phẩm C260 và bộ lệnh /truyna (/bounty, /santhuong, /hiepnghia).

const extraMaps = require('./extra-maps.cjs');
const sectBalance = require('../combat/sect-balance.cjs');

let cachedSpotsData = null;
function getSpotsData() {
  return cachedSpotsData || (cachedSpotsData = require('../../../resolved-data/original-monster-spots.json').spots || []);
}

const GUARDS = new Set([2456, 2457]);
const MAX_ROUNDS = 10;
const SILVER_ITEM_ID = 9319; // Đĩnh Bạc
const FIVE_STAR_COPPER_COST = 150_000;

const ITEM_IDS = Object.freeze({
  GOLDEN_WARRANT: 912701,  // Truy Nã Lệnh Hoàng Kim
  CHIVALRY_TOKEN: 912702,  // Hiệp Nghĩa Lệnh Bài
  CHIVALRY_CHEST: 912703,  // Rương Thần Vật Hiệp Nghĩa
});

// 100% icon & iconBig đã xác minh tồn tại thật trên client/cdn-mct.tepaylink.vn/h5/res/data/{ico_jpg,ico_big} (0 lỗi 404).
const ITEMS = Object.freeze([
  {
    id: ITEM_IDS.GOLDEN_WARRANT,
    name: 'Truy Nã Lệnh Hoàng Kim',
    desc: '<font color="#ffd700">【Thánh Lệnh Lục Phiến Môn · Truy Nã 5 Sao】</font><br>Kim bài sắc phong của Tổng Bổ Đầu Lục Phiến Môn.<br><font color="#08ff19">Công dụng (nhấp đúp hoặc /truyna 5sao):</font> Thăng ngay nhiệm vụ Truy Nã hiện tại lên <b>5★ Thiên Sát Ác Bá</b> (thưởng ×3.2 EXP/Đồng/Chân Khí, +120 Điểm Hiệp Nghĩa) trên 26+ đại lục cấp cao và triệu hồi <b>【Ác Bá 5★】</b> cùng tổ đội Clone AI vây bắt!',
    kind: 1,
    position: 0,
    limitGrade: 1,
    party: 0,
    stack: 99,
    icon: 2238,
    iconBig: 2267,
    buyPrice: 0,
    salePrice: 25000,
    flags: 3,
    quality: 6,
    grade: 360,
  },
  {
    id: ITEM_IDS.CHIVALRY_TOKEN,
    name: 'Hiệp Nghĩa Lệnh Bài',
    desc: '<font color="#00e5ff">【Tín Vật Hành Hiệp Trượng Nghĩa】</font><br>Lệnh bài vinh danh cao thủ trừ bạo an dân từ nhiệm vụ Truy Nã 3★–5★ & tiêu diệt Ác Bá Đại Lục.<br><font color="#08ff19">Công dụng (nhấp đúp sử dụng):</font> Nhận ngay <b>+50 Điểm Hiệp Nghĩa</b> & <b>+5.000 Chân Khí</b> để đổi Thần Binh Hồng Hoang, Đá Ám Khí, Ngọc Cấp 10 & Đúc Hồn Thạch tại Bảo Khố Hiệp Nghĩa (<b>/truyna shop</b>)!',
    kind: 1,
    position: 0,
    limitGrade: 1,
    party: 0,
    stack: 999,
    icon: 3890,
    iconBig: 3894,
    buyPrice: 0,
    salePrice: 15000,
    flags: 3,
    quality: 5,
    grade: 320,
  },
  {
    id: ITEM_IDS.CHIVALRY_CHEST,
    name: 'Rương Thần Vật Hiệp Nghĩa',
    desc: '<font color="#ff5500">【Bảo Khố Lục Phiến Môn · Thần Vật Giang Hồ】</font><br>Bảo rương ban thưởng cho Thần Bổ hoàn thành Truy Nã Vòng 10 hoặc đổi bằng Điểm Hiệp Nghĩa.<br><font color="#08ff19">Mở rương (nhấp đúp hoặc /truyna moruong):</font> Nhận lượng lớn <b>Đồng</b>, <b>Chân Khí</b>, <b>TP Khóa</b>, <b>+30 Điểm Hiệp Nghĩa</b> cùng bảo vật quý: cơ hội đoạt <b>Thần Binh Trấn Phái Bậc 220–320 đúng môn phái</b>, <b>Tinh Hồn Thần Binh</b>, <b>Hồng Hoang Đúc Hồn Thạch</b>, <b>Đá Mở Khóa Ám Khí</b> & <b>Bảo Thạch Cấp 7–10</b>!',
    kind: 1,
    position: 0,
    limitGrade: 1,
    party: 0,
    stack: 99,
    icon: 11375,
    iconBig: 11357,
    ground: 2830,
    buyPrice: 0,
    salePrice: 40000,
    flags: 3,
    quality: 6,
    grade: 420,
  },
]);

const BOUNTY_NPC = Object.freeze({
  id: 1673, // Đao Khách — Tổng Bổ Đầu Lục Phiến Môn (Tương Dương 20002, x:115, y:70)
  scene: 20002,
  x: 115,
  y: 70,
  name: 'Đao Khách (Tổng Bổ Đầu)',
});

// Native client function IDs in main.js `Not = new Set([1067, 1068])` -> emit C1246(npcId, funcId)
const NPC_FUNCS = Object.freeze({
  HUNT_5STAR: 1067,
  CHIVALRY_VAULT: 1068,
});

function npcMenuRows(npcId) {
  if ((Number(npcId) || 0) !== BOUNTY_NPC.id) return [];
  return [
    { id: NPC_FUNCS.HUNT_5STAR, name: 'Bảng Truy Nã Đại Lục 5★ — Nhận Lệnh & Triệu Hồi Ác Bá', kind: 0 },
    { id: NPC_FUNCS.CHIVALRY_VAULT, name: 'Bảo Khố Hiệp Nghĩa — Nhận Lệnh Ngày & Đổi Thần Vật', kind: 0 },
  ];
}

const STAR_SPECS = Object.freeze({
  1: { stars: 1, badge: '1★', title: 'Bình Thường', mult: 1.0,  chivalry: 15,  tokens: 0, lockedBonus: 0,   summonsWarlord: false },
  2: { stars: 2, badge: '2★', title: 'Tinh Nhuệ',   mult: 1.35, chivalry: 25,  tokens: 0, lockedBonus: 20,  summonsWarlord: false },
  3: { stars: 3, badge: '3★', title: 'Huyền Thiết', mult: 1.75, chivalry: 40,  tokens: 1, lockedBonus: 45,  summonsWarlord: false },
  4: { stars: 4, badge: '4★', title: 'Địa Sát',     mult: 2.30, chivalry: 65,  tokens: 2, lockedBonus: 80,  summonsWarlord: false },
  5: { stars: 5, badge: '5★', title: 'Thiên Sát Ác Bá', mult: 3.20, chivalry: 120, tokens: 3, lockedBonus: 160, summonsWarlord: true },
});

const WARLORD_TITLES = Object.freeze([
  'Huyết Đao Ác Bá',
  'Độc Nhãn Thống Lĩnh',
  'Hắc Phong Đại Đạo',
  'Thiết Chưởng Ma Đầu',
  'Đoạt Mệnh Diêm La',
  'Thiên Sát Lĩnh Chủ',
  'Cửu U Phản Đồ',
  'Cuồng Sa Bá Chủ',
]);

const WARLORD_TAUNTS = Object.freeze([
  'Lục Phiến Môn lại phái ngươi tới nộp mạng sao? Muốn lấy đầu bản tọa, xem đao kiếm ai bén hơn!',
  'Ha ha! Lệnh Truy Nã 5 Sao ư? Cả đám cao thủ các ngươi xông lên một lượt ta cũng không ngán!',
  'Giang hồ hiểm ác, kẻ mạnh làm vua! Đỡ tuyệt chiêu của bản tọa đây!',
  'Dám vây bắt bản tọa ngay trên đại lục này, hôm nay quyết một trận sinh tử!',
]);

const WARLORD_DEFEAT_LINES = Object.freeze([
  'Khá lắm… quần hùng liên thủ uy lực thật kinh người… bản tọa tâm phục khẩu phục!',
  'Lục Phiến Môn quả nhiều cao thủ… bảo vật trên người ta, đại hiệp cứ lấy đi!',
  'Không ngờ hôm nay lại bại dưới tay đại hiệp cùng chư vị anh hùng…',
]);

// Bảo Khố Hiệp Nghĩa Lục Phiến Môn — Đổi Điểm Hiệp Nghĩa lấy Thần Vật (100% vật phẩm có icon thật 0 lỗi 404).
const CHIVALRY_SHOP = Object.freeze([
  {
    key: '1',
    aliases: ['1', 'ruong', 'thanvat', 'chest'],
    name: 'Rương Thần Vật Hiệp Nghĩa',
    cost: 120,
    desc: '1 × Rương Thần Vật Hiệp Nghĩa (mở ra Thần Binh 220–320 / Đúc Hồn / Ngọc Cấp 7–10)',
    items: [{ id: ITEM_IDS.CHIVALRY_CHEST, count: 1 }],
  },
  {
    key: '2',
    aliases: ['2', 'thiet', 'ren', 'tinhhon'],
    name: 'Lễ Bao Đoán Tạo Thần Binh',
    cost: 180,
    desc: '3 × Tinh Hồn Thần Binh + 2 × Thần Thiết Tinh Luyện',
    items: [
      { id: 912401, count: 3 },
      { id: 912402, count: 2 },
    ],
  },
  {
    key: '3',
    aliases: ['3', 'amkhi', 'cung', 'thankhi'],
    name: 'Lễ Bao Thức Tỉnh Ám Khí & Thần Cung',
    cost: 220,
    desc: '2 × Đá Mở Khóa Ám Khí + 2 × Long Thú Cân Thần + 3 × Thăng Đoạn Thạch',
    items: [
      { id: 9654, count: 2 },
      { id: 9393, count: 2 },
      { id: 9142, count: 3 },
    ],
  },
  {
    key: '4',
    aliases: ['4', 'baothach', 'ngoc', 'gem'],
    name: 'Bảo Hạp Hồng Ngọc Cấp 10',
    cost: 280,
    desc: '1 × Hồng Ngọc (Cấp 10) + 2 × Hồng Ngọc (loại 7)',
    items: [
      { id: 6801, count: 1 },
      { id: 6701, count: 2 },
    ],
  },
  {
    key: '5',
    aliases: ['5', 'duchon', 'kimdan', 'dan'],
    name: 'Chí Bảo Đúc Hồn & Cửu Chuyển Kim Đan',
    cost: 360,
    desc: '2 × Hồng Hoang Đúc Hồn Thạch + 2 × Cửu Chuyển Kim Đan',
    items: [
      { id: 912403, count: 2 },
      { id: 912504, count: 2 },
    ],
  },
  {
    key: '6',
    aliases: ['6', 'thanbinh', 'honghoang', 'tranphai', 'vukhi'],
    name: 'Thần Binh Hồng Hoang Trấn Phái (Đúng Môn Phái)',
    cost: 600,
    desc: '1 × Thần Binh Tiên Thiên / Hồng Hoang (Bậc 320 hoặc 450 theo cấp nhân vật, kích hoạt sẵn dòng ẩn & Kiếm Khí) + 1 × Hồng Hoang Đúc Hồn Thạch',
    sectDivineWeapon: true,
    items: [{ id: 912403, count: 1 }],
  },
]);

const CHEST_REWARD_POOL = Object.freeze([
  { id: 912401, min: 2, max: 3, weight: 24 }, // Tinh Hồn Thần Binh
  { id: 912402, min: 1, max: 2, weight: 20 }, // Thần Thiết Tinh Luyện
  { id: 912101, min: 3, max: 5, weight: 18 }, // Mảnh Thần Thiết
  { id: 9654,   min: 1, max: 2, weight: 14 }, // Đá Mở Khóa Ám Khí
  { id: 6701,   min: 1, max: 1, weight: 10 }, // Hồng Ngọc (loại 7)
  { id: 912403, min: 1, max: 1, weight: 8 },  // Hồng Hoang Đúc Hồn Thạch
  { id: 6801,   min: 1, max: 1, weight: 6 },  // Hồng Ngọc (Cấp 10)
]);

const pad2 = n => String(n).padStart(2, '0');
function dayKey(t) {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function starIcons(stars) {
  const s = Math.max(1, Math.min(5, Number(stars) || 1));
  return '★'.repeat(s) + '☆'.repeat(5 - s);
}

function effectiveBountyLevel(r) {
  const rawLv = Math.max(1, Number(r?.level) || 1);
  const reinc = Math.max(0, Number(r?.reincarnation) || 0);
  const asc = Math.max(0, Number(r?.ascension) || 0);
  if (rawLv >= 180 && (reinc > 0 || asc > 0)) {
    return Math.min(500, rawLv + reinc * 28 + asc * 35);
  }
  return Math.min(500, rawLv);
}

function buildContinentSpots(scenes) {
  const out = [];
  for (const spec of extraMaps.EXTRA_MAP_SPECS || []) {
    if (!spec || spec.id < 20301 || spec.id > 20328) continue;
    if (scenes.size > 0 && !scenes.has(spec.id)) continue;
    const mobs = Array.isArray(spec.monsters) ? spec.monsters : [];
    const elite = mobs[mobs.length - 1] || mobs[0] || null;
    for (let idx = 0; idx < mobs.length; idx++) {
      const m = mobs[idx];
      if (!m || !m.cfgId || (m.count || 0) < 2) continue;
      out.push({
        sceneID: spec.id,
        mapCode: spec.code,
        mapName: spec.name,
        monsterID: m.cfgId,
        monsterName: m.name,
        model: m.model || 10080,
        level: m.level || spec.minRecLv || 100,
        count: m.count || 8,
        isContinent: true,
        isCore26: spec.id >= 20301 && spec.id <= 20326,
        isEliteSpot: idx === mobs.length - 1,
        eliteCfgId: elite?.cfgId || m.cfgId,
        eliteName: elite?.name || m.name,
        eliteModel: elite?.model || m.model || 10080,
        eliteLevel: elite?.level || (m.level || 100) + 12,
        eliteHp: elite?.maxHp || m.maxHp || 85_000,
        eliteExp: elite?.exp || m.exp || 180_000,
        eliteCopper: elite?.copper || m.copper || 25_000,
        eliteZhenqi: elite?.zhenqi || m.zhenqi || 450,
      });
    }
  }
  return out;
}

function findWalkableNear(grid, scene, cx, cy, maxRadius = 8) {
  const w = grid?.w || scene?.w || 160;
  const h = grid?.h || scene?.h || 160;
  const clampX = Math.max(3, Math.min(w - 4, Math.round(cx || Math.floor(w / 2))));
  const clampY = Math.max(3, Math.min(h - 4, Math.round(cy || Math.floor(h / 2))));
  for (let r = 2; r <= maxRadius; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const nx = clampX + dx;
        const ny = clampY + dy;
        if (nx < 2 || ny < 2 || nx >= w - 2 || ny >= h - 2) continue;
        if (!grid || !grid.solid(nx, ny)) return { x: nx, y: ny };
      }
    }
  }
  if (!grid || !grid.solid(clampX, clampY)) return { x: clampX, y: clampY };
  return { x: clampX, y: clampY };
}

function createBounty({
  send,
  scenes = new Map(),
  world = null,
  collision = null,
  dummies = new Map(),
  monsterAI = null,
  drops = null,
  inventory = null,
  social = null,
  defsById = new Map(),
  mobtalkTable = null,
  ensureDummies = null,
  emitBreakthroughVfx = null,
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
  let classicSpots = null;
  let continentSpots = null;
  let cloneBotsRef = null;
  let warlordSeq = 1;

  // Quản lý thực thể 【Ác Bá 5★】 đang sống theo chủ nhân & theo bản đồ (tra cứu O(1) cho Clone AI!)
  const warlordByOwner = new Map(); // roleId -> warlordActor
  const warlordsByScene = new Map(); // sceneId -> Set<warlordActor>
  const pendingCleanupTimers = new Map(); // Timeout -> warlordActor

  function setCloneBots(cb) {
    cloneBotsRef = cb || null;
  }

  function notice(ws, text) {
    if (ws) send(ws, 112, w => w.u8(1).str(text));
  }

  function chatSys(ws, title, text) {
    if (ws) send(ws, 108, w => w.u8(0).u32(0).str(title).str(text));
  }

  function getClassicSpots() {
    if (!classicSpots) {
      classicSpots = scenes.size
        ? getSpotsData()
            .filter(s => s && s.monsterID && !GUARDS.has(s.monsterID) && s.count >= 3 && s.level >= 1 && scenes.has(s.sceneID))
            .map(s => ({ ...s, isContinent: false, isCore26: false }))
        : [];
    }
    return classicSpots;
  }

  function getContinentSpots() {
    if (!continentSpots) {
      continentSpots = buildContinentSpots(scenes);
    }
    return continentSpots;
  }

  function listContinentHotspots() {
    const byScene = new Map();
    for (const s of getContinentSpots()) {
      if (!byScene.has(s.sceneID)) {
        byScene.set(s.sceneID, {
          sceneId: s.sceneID,
          mapName: s.mapName,
          minLevel: s.level,
          maxLevel: s.level,
          eliteCfgId: s.eliteCfgId,
          eliteName: s.eliteName,
          spotCount: 0,
        });
      }
      const row = byScene.get(s.sceneID);
      row.minLevel = Math.min(row.minLevel, s.level);
      row.maxLevel = Math.max(row.maxLevel, s.level);
      row.spotCount++;
    }
    return [...byScene.values()].sort((a, b) => a.sceneId - b.sceneId);
  }

  function ensureState(r, t = now()) {
    const dk = dayKey(t);
    const b = (r.bounty ||= {
      day: dk,
      done: 0,
      rerolls: 0,
      freeFiveStarUsed: false,
      dailyWarrantClaimed: false,
      chivalry: 0,
      totalChivalry: 0,
      fiveStarDone: 0,
      warlordsSlain: 0,
      active: null,
    });
    if (!Number.isFinite(b.chivalry)) b.chivalry = 0;
    if (!Number.isFinite(b.totalChivalry)) b.totalChivalry = b.chivalry;
    if (!Number.isFinite(b.fiveStarDone)) b.fiveStarDone = 0;
    if (!Number.isFinite(b.warlordsSlain)) b.warlordsSlain = 0;
    if (b.day !== dk) {
      b.day = dk;
      b.done = 0;
      b.rerolls = 0;
      b.freeFiveStarUsed = false;
      b.dailyWarrantClaimed = false;
      b.active = null;
    }
    return b;
  }

  function rollStarRank(r, round, forceStars = 0) {
    if (forceStars >= 1 && forceStars <= 5) return Math.floor(forceStars);
    if (round >= 10) return 5;
    if (round === 5) return random() < 0.45 ? 5 : 4;
    const effLv = effectiveBountyLevel(r);
    const roll = random();
    if (round === 1) {
      // Vòng 1 ưu tiên 1★..4★ khi nhận tự động để tân thủ làm quen mượt mà (vẫn thăng 5★ chủ động qua /truyna 5sao!)
      if (roll < 0.25) return 1;
      if (roll < 0.55) return 2;
      if (roll < 0.82) return 3;
      return 4;
    }
    if (effLv >= 100) {
      if (roll < 0.12) return 1;
      if (roll < 0.32) return 2;
      if (roll < 0.58) return 3;
      if (roll < 0.80) return 4;
      return 5;
    }
    if (roll < 0.24) return 1;
    if (roll < 0.54) return 2;
    if (roll < 0.78) return 3;
    if (roll < 0.92) return 4;
    return 5;
  }

  function pickSpotForRole(r, excludeCfgId = 0, { preferContinent = null, stars = 1 } = {}) {
    const effLv = effectiveBountyLevel(r);
    const cSpots = getContinentSpots();
    const oSpots = getClassicSpots();
    const wantContinent = preferContinent !== null ? Boolean(preferContinent) : (effLv >= 100 && cSpots.length > 0);

    let pool = wantContinent && cSpots.length
      ? cSpots
      : (effLv >= 85 && cSpots.length ? [...cSpots, ...oSpots] : (oSpots.length ? oSpots : cSpots));

    if (!pool.length) {
      pool = [{
        sceneID: 20001,
        monsterID: 1000,
        monsterName: 'Ác Tặc Sơn Trại',
        level: 10,
        count: 10,
        isContinent: false,
      }];
    }

    // Với nhiệm vụ 4★–5★ trên đại lục cấp cao, ưu tiên các bãi quái mạnh / tinh anh của bản đồ khớp cấp
    let candidates = pool.filter(s => s.monsterID !== excludeCfgId && Math.abs((s.level || 1) - effLv) <= 26);
    if (!candidates.length) {
      candidates = pool.filter(s => s.monsterID !== excludeCfgId && Math.abs((s.level || 1) - effLv) <= 60);
    }
    if (!candidates.length) {
      candidates = [...pool]
        .filter(s => s.monsterID !== excludeCfgId)
        .sort((a, b) => Math.abs((a.level || 1) - effLv) - Math.abs((b.level || 1) - effLv))
        .slice(0, 10);
    }
    if (stars >= 4 && candidates.length > 2) {
      const stronger = candidates.filter(s => (s.level || 1) >= effLv - 10);
      if (stronger.length) candidates = stronger;
    }
    return candidates[Math.floor(random() * candidates.length)] || pool[0];
  }

  function buildWarlordMeta(spot, stars, round, effLv) {
    if (stars < 5) return null;
    const title = WARLORD_TITLES[(spot.sceneID + round) % WARLORD_TITLES.length];
    const baseName = spot.eliteName || spot.monsterName || `Ác Tặc #${spot.monsterID}`;
    const cleanBase = String(baseName).replace(/^【[^】]+】/u, '').trim();
    return {
      cfgId: spot.eliteCfgId || spot.monsterID,
      model: spot.eliteModel || spot.model || 10080,
      name: `【Ác Bá 5★】${title} · ${cleanBase}`,
      level: Math.min(500, Math.max(spot.eliteLevel || (spot.level || 100) + 10, effLv)),
      baseHp: spot.eliteHp || 85_000,
      baseExp: spot.eliteExp || 180_000,
      baseCopper: spot.eliteCopper || 25_000,
      baseZhenqi: spot.eliteZhenqi || 450,
    };
  }

  function indexWarlord(actor) {
    if (!actor?.entity?.scene) return;
    let set = warlordsByScene.get(actor.entity.scene);
    if (!set) {
      set = new Set();
      warlordsByScene.set(actor.entity.scene, set);
    }
    set.add(actor);
  }

  function unindexWarlord(actor) {
    if (!actor) return;
    if (actor.bountyOwnerId && warlordByOwner.get(actor.bountyOwnerId) === actor) {
      warlordByOwner.delete(actor.bountyOwnerId);
    }
    const scId = actor.entity?.scene;
    if (scId) {
      const set = warlordsByScene.get(scId);
      if (set) {
        set.delete(actor);
        if (set.size === 0) warlordsByScene.delete(scId);
      }
    }
  }

  function removeWarlordNow(actor) {
    if (!actor || actor._removed) return;
    actor._removed = true;
    unindexWarlord(actor);
    const place = actor.entity?.place ?? actor.entity?.scene;
    const actors = dummies.get(place);
    if (actors?.get(actor.id) === actor) actors.delete(actor.id);
    if (actor.entity && world) world.remove(actor.entity);
  }

  function clearOwnerWarlord(roleId) {
    const existing = warlordByOwner.get(roleId);
    if (!existing) return;
    for (const [timer, w] of pendingCleanupTimers.entries()) {
      if (w === existing) {
        clearTimeout(timer);
        pendingCleanupTimers.delete(timer);
      }
    }
    removeWarlordNow(existing);
  }

  function activeWarlordInScene(sceneId) {
    const set = warlordsByScene.get(sceneId);
    if (!set || set.size === 0) return null;
    for (const w of set) {
      if (!w._removed && w.hp > 0 && !w.respawning) return w;
    }
    return null;
  }

  function emitWarlordSpeech(actor, text) {
    if (!actor?.entity || !world || !text) return;
    const lines = mobtalkTable?.get?.(actor.cfgId);
    const lineIdx = Array.isArray(lines) && lines.length > 0 ? 1 + Math.floor(random() * lines.length) : 0;
    for (const peer of world.observers(actor.entity)) {
      if (peer.isBot || !peer.ready) continue;
      if (lineIdx > 0) send(peer, 825, w => w.u32(actor.id).u8(lineIdx));
      send(peer, 108, w => w.u8(1).u32(actor.id).str(actor.name).str(text));
    }
  }

  function assignNext(r, { excludeCfgId = 0, forceStars = 0, preferContinent = null, t = now() } = {}) {
    const st = ensureState(r, t);
    clearOwnerWarlord(r.id);
    if (st.done >= MAX_ROUNDS) {
      st.active = null;
      return null;
    }
    const round = st.done + 1;
    const stars = rollStarRank(r, round, forceStars);
    const spot = pickSpotForRole(r, excludeCfgId, { preferContinent, stars });
    const effLv = effectiveBountyLevel(r);
    const need = stars === 5 ? Math.min(18, 6 + round) : Math.min(25, 8 + round * 2);
    const mapName = scenes.get(spot.sceneID)?.name || spot.mapName || `Bản đồ #${spot.sceneID}`;
    const warlordMeta = buildWarlordMeta(spot, stars, round, effLv);

    st.active = {
      round,
      stars,
      starTitle: STAR_SPECS[stars].title,
      cfgId: spot.monsterID,
      name: spot.monsterName || `Ác Tặc #${spot.monsterID}`,
      level: spot.level || r.level || 10,
      sceneId: spot.sceneID,
      mapName,
      isContinent: Boolean(spot.isContinent),
      need,
      kills: 0,
      warlord: warlordMeta,
      warlordSpawnedId: 0,
      warlordSlain: false,
    };
    return st.active;
  }

  // Triệu hồi 【Ác Bá 5★】 Tinh Anh ngay cạnh đại hiệp trên ô đi được (!solid) + hiệu triệu Tổ Đội Clone AI vây đánh!
  function summonWarlord(ws, { rallyClones = true, silentIfAlive = true } = {}) {
    if (!ws || ws.isBot || !ws.role || !world) return null;
    const r = ws.role;
    const st = ensureState(r);
    const a = st.active;
    if (!a || a.stars < 5 || a.warlordSlain || r.scene !== a.sceneId) return null;
    const place = ws.place?.scene === r.scene ? ws.place.key : (ws.entity?.place ?? r.scene);
    if (place !== r.scene) return null; // không triệu hồi trong phó bản riêng

    const existing = warlordByOwner.get(r.id);
    if (existing && !existing._removed && existing.hp > 0 && !existing.respawning && existing.entity?.scene === r.scene) {
      if (rallyClones && cloneBotsRef?.rallyBountySquad) {
        cloneBotsRef.rallyBountySquad(ws, existing, 3);
      }
      if (!silentIfAlive) {
        notice(ws, `⚔ ${existing.name} đang hiện diện tại (${existing.x}:${existing.y}) — Máu ${Math.ceil((existing.hp / existing.maxHp) * 100)}%!`);
      }
      return existing;
    }

    clearOwnerWarlord(r.id);
    ensureDummies?.(ws);
    let actors = dummies.get(r.scene);
    if (!actors) {
      actors = new Map();
      dummies.set(r.scene, actors);
    }
    const scene = scenes.get(r.scene);
    const grid = collision?.maps?.get(r.scene);
    const pt = findWalkableNear(grid, scene, r.x, r.y, 7);
    const effLv = effectiveBountyLevel(r);
    const meta = a.warlord || buildWarlordMeta(
      {
        sceneID: a.sceneId,
        monsterID: a.cfgId,
        monsterName: a.name,
        level: a.level,
      },
      5,
      a.round,
      effLv,
    );
    a.warlord = meta;

    const wid = 880_000 + (warlordSeq++);
    const scaledHp = Math.max(45_000, Math.round((meta.baseHp || 85_000) * 1.45));
    const warlord = {
      id: wid,
      cfgId: meta.cfgId || a.cfgId,
      name: meta.name,
      model: meta.model || 10080,
      level: meta.level || a.level,
      x: pt.x,
      y: pt.y,
      spawnX: pt.x,
      spawnY: pt.y,
      hp: scaledHp,
      maxHp: scaledHp,
      exp: Math.round((meta.baseExp || 180_000) * 1.8),
      copper: Math.round((meta.baseCopper || 25_000) * 2.0),
      zhenqiBonus: Math.round((meta.baseZhenqi || 450) * 2.5),
      lockedBonus: 35,
      extraMap: r.scene >= 20301,
      isBoss: true,
      bountyWarlord: true,
      bountyOwnerId: r.id,
      bountyOwnerName: r.name,
      bountyRound: a.round,
      rageAtkMult: 1.18,
    };
    warlord.entity = {
      id: wid,
      actor: warlord,
      scene: r.scene,
      place: r.scene,
      x: pt.x,
      y: pt.y,
      write: w =>
        w
          .u32(warlord.id)
          .u8(3)
          .str(warlord.name)
          .i32(warlord.cfgId || 0)
          .i32(warlord.model || 10080)
          .u8(0)
          .u16(warlord.level ?? 1)
          .i16(warlord.x)
          .i16(warlord.y)
          .u8(warlord.direction || 0)
          .i32(warlord.hp)
          .i32(warlord.maxHp)
          .u8(warlord.hp <= 0 ? 1 : 0)
          .u8(0)
          .u16(0),
    };

    actors.set(wid, warlord);
    warlordByOwner.set(r.id, warlord);
    indexWarlord(warlord);
    a.warlordSpawnedId = wid;
    world.add(warlord.entity);

    if (ws.ready) {
      monsterAI?.engage?.(warlord, ws);
      emitBreakthroughVfx?.(ws);
    }
    const taunt = WARLORD_TAUNTS[Math.floor(random() * WARLORD_TAUNTS.length)];
    emitWarlordSpeech(warlord, taunt);

    let rallied = [];
    if (rallyClones && cloneBotsRef?.rallyBountySquad) {
      rallied = cloneBotsRef.rallyBountySquad(ws, warlord, 3) || [];
    }

    const squadNote = rallied.length > 0
      ? ` Huynh đệ Tổ Đội Clone AI [${rallied.map(b => b.name).join(', ')}] đã phi thân tới cùng hợp lực vây đánh!`
      : ' Hạ gục Ác Bá 5★ sẽ hoàn thành tức thì Vòng Truy Nã & nhận thưởng Hiệp Nghĩa hậu hĩnh!';
    const alertMsg = `🔥 ${warlord.name} (Cấp ${warlord.level}) đã lộ diện tại [${a.mapName}] (${warlord.x}:${warlord.y})!${squadNote}`;
    notice(ws, alertMsg);
    chatSys(ws, '【Lục Phiến Môn · Truy Nã 5★】', alertMsg);
    return warlord;
  }

  function onSceneReady(ws) {
    if (!ws || ws.isBot || !ws.ready || !ws.role) return;
    const st = ensureState(ws.role);
    const a = st.active;
    if (a && a.stars === 5 && !a.warlordSlain && ws.role.scene === a.sceneId) {
      summonWarlord(ws, { rallyClones: true, silentIfAlive: true });
    }
  }

  function statusLines(ws, { autoAccept = true } = {}) {
    const r = ws.role;
    const t = now();
    const st = ensureState(r, t);
    const chivLine = `🏅 Điểm Hiệp Nghĩa tích lũy: ${(st.chivalry || 0).toLocaleString('vi-VN')} điểm (Tổng lịch sử: ${(st.totalChivalry || 0).toLocaleString('vi-VN')} · Ác Bá 5★ đã diệt: ${st.warlordsSlain || 0}) — Gõ /truyna shop để đổi Thần Vật!`;

    if (st.done >= MAX_ROUNDS) {
      return [
        `🎯 【Truy Nã Giang Hồ】Hôm nay đại hiệp đã hoàn thành xuất sắc trọn vẹn ${MAX_ROUNDS}/${MAX_ROUNDS} vòng Truy Nã! Hãy quay lại vào ngày mai.`,
        chivLine,
      ];
    }
    if (!st.active && autoAccept) {
      assignNext(r, { t });
      save();
    }
    const a = st.active;
    if (!a) {
      return [
        `🎯 【Truy Nã Giang Hồ】Tiến độ hôm nay: ${st.done}/${MAX_ROUNDS} vòng. Gõ /truyna để nhận lệnh truy nã!`,
        chivLine,
      ];
    }
    const stars = a.stars || 1;
    const spec = STAR_SPECS[stars] || STAR_SPECS[1];
    const liveWarlord = warlordByOwner.get(r.id);
    const warlordTip = stars === 5
      ? (liveWarlord && !liveWarlord._removed && liveWarlord.hp > 0 && liveWarlord.entity?.scene === a.sceneId
          ? ` · ⚔ Ác Bá 5★ tại (${liveWarlord.x}:${liveWarlord.y}) còn ${Math.ceil((liveWarlord.hp / liveWarlord.maxHp) * 100)}% HP`
          : ` · ⚔ Bay tới [${a.mapName}] sẽ triệu hồi ngay ${a.warlord?.name || '【Ác Bá 5★】'} & Tổ Đội Clone AI vây đánh!`)
      : ` · Gõ /truyna 5sao để thăng lên 5★ Thiên Sát Ác Bá (×3.2 thưởng)!`;

    return [
      `🎯 【Truy Nã Vòng ${a.round}/${MAX_ROUNDS} · ${starIcons(stars)} ${spec.title} (×${spec.mult} Thưởng | +${spec.chivalry} Hiệp Nghĩa)】Mục tiêu: [${a.name}] (Cấp ${a.level}) tại [${a.mapName}] — Tiến độ: ${a.kills}/${a.need}${warlordTip}`,
      chivLine,
      `⚡ Lệnh nhanh: /truyna tp (bay tới mục tiêu) · /truyna 5sao (thăng 5★ Ác Bá Đại Lục) · /truyna todoi (gọi Clone AI vây đánh) · /truyna doi (đổi mục tiêu) · /truyna shop (đổi Thần Vật).`,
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
    const spec = STAR_SPECS[a.stars || 1] || STAR_SPECS[1];
    return [
      `🔄 Đã làm mới Truy Nã Vòng ${a.round}/${MAX_ROUNDS} [${starIcons(a.stars)} ${spec.title}]: Tiêu diệt ${a.need} [${a.name}] (Cấp ${a.level}) tại [${a.mapName}] (+${spec.chivalry} Điểm Hiệp Nghĩa)! Gõ /truyna tp để bay tới hoặc /truyna 5sao để thăng 5★ Ác Bá.`,
    ];
  }

  // Thăng trực tiếp nhiệm vụ hiện tại lên 5★ Thiên Sát Ác Bá trên Đại Lục 20301..20326+
  function elevateToFiveStar(ws, { viaItem = null } = {}) {
    const r = ws.role;
    const t = now();
    const st = ensureState(r, t);
    if (st.done >= MAX_ROUNDS) return statusLines(ws);
    if (!st.active) assignNext(r, { t });
    let a = st.active;
    if (!a) return ['Hiện không có nhiệm vụ Truy Nã khả dụng.'];

    if ((a.stars || 1) >= 5) {
      if (ws.ready && ws.entity && r.scene === a.sceneId) {
        summonWarlord(ws, { rallyClones: true, silentIfAlive: false });
      }
      return [
        `🔥 Lệnh Truy Nã Vòng ${a.round}/${MAX_ROUNDS} tại [${a.mapName}] đã đạt đỉnh 【★★★★★ Thiên Sát Ác Bá】 rồi! Gõ /truyna tp để tới hiện trường ngay.`,
      ];
    }

    let costLabel = '';
    if (viaItem && viaItem.id === ITEM_IDS.GOLDEN_WARRANT && viaItem.count > 0) {
      viaItem.count -= 1;
      r.inventory.slots = (r.inventory.slots || []).filter(it => (it.count || 0) > 0);
      costLabel = '1 × [Truy Nã Lệnh Hoàng Kim]';
    } else if (!st.freeFiveStarUsed) {
      st.freeFiveStarUsed = true;
      costLabel = 'Đặc quyền miễn phí đầu ngày';
    } else {
      const warrantSlot = (r.inventory?.slots || []).find(it => it.slot >= 100 && it.id === ITEM_IDS.GOLDEN_WARRANT && it.count > 0);
      if (warrantSlot) {
        warrantSlot.count -= 1;
        r.inventory.slots = r.inventory.slots.filter(it => (it.count || 0) > 0);
        costLabel = '1 × [Truy Nã Lệnh Hoàng Kim]';
      } else if ((r.copper || 0) >= FIVE_STAR_COPPER_COST) {
        r.copper -= FIVE_STAR_COPPER_COST;
        costLabel = `${FIVE_STAR_COPPER_COST.toLocaleString('vi-VN')} Đồng`;
      } else {
        return [
          `Cần 1 × [Truy Nã Lệnh Hoàng Kim] (gõ /truyna nhan để nhận miễn phí mỗi ngày) hoặc ${FIVE_STAR_COPPER_COST.toLocaleString('vi-VN')} Đồng để thăng lệnh lên 5★ Ác Bá!`,
        ];
      }
    }

    // Với nhân vật Lv 100–500 (hoặc đã mở 26 map đại lục), khi thăng 5★ mà đang ở map thường sẽ chuyển thẳng lên Điểm Nóng Đại Lục 20301..20326!
    const effLv = effectiveBountyLevel(r);
    if (effLv >= 100 && !a.isContinent && getContinentSpots().length > 0) {
      const preservedKills = a.kills || 0;
      a = assignNext(r, { forceStars: 5, preferContinent: true, t });
      a.kills = Math.min(a.need - 1, preservedKills);
    } else {
      a.stars = 5;
      a.starTitle = STAR_SPECS[5].title;
      a.need = Math.max((a.kills || 0) + 1, Math.min(18, 6 + a.round));
      const spotMatch = [...getContinentSpots(), ...getClassicSpots()].find(s => s.sceneID === a.sceneId && s.monsterID === a.cfgId);
      a.warlord = buildWarlordMeta(
        spotMatch || { sceneID: a.sceneId, monsterID: a.cfgId, monsterName: a.name, level: a.level },
        5,
        a.round,
        effLv,
      );
    }

    onChange(ws);
    save();

    if (ws.ready && ws.entity && r.scene === a.sceneId) {
      summonWarlord(ws, { rallyClones: true, silentIfAlive: false });
    }

    return [
      `🌟 【Thăng Cấp 5★ Thành Công】(${costLabel}) Vòng ${a.round}/${MAX_ROUNDS} tại [${a.mapName}] đã thăng lên 【★★★★★ Thiên Sát Ác Bá】 (×3.2 Thưởng · +120 Điểm Hiệp Nghĩa)!`,
      `⚔ Ác Bá mục tiêu: ${a.warlord?.name || a.name} — Gõ /truyna tp để bay tới triệu hồi Ác Bá & Tổ Đội Clone AI cùng vây đánh!`,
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

    if (r.scene === a.sceneId && !ws.place && (!ws.entity?.place || ws.entity.place === a.sceneId)) {
      if ((a.stars || 1) === 5 && !a.warlordSlain && ws.ready && ws.entity) {
        const w = summonWarlord(ws, { rallyClones: true, silentIfAlive: false });
        if (w) {
          return [`⚔ Đại hiệp đang ở [${a.mapName}] — Đã triệu hồi ${w.name} tại (${w.x}:${w.y}) cùng huynh đệ Clone AI vây đánh!`];
        }
      }
      return [`Đại hiệp đang đứng ngay tại [${a.mapName}] rồi! Hãy tiêu diệt [${a.name}] (${a.kills}/${a.need}).`];
    }

    if (!transfer || !transfer(ws, a.sceneId)) {
      return [`Hiện không thể truyền tống tới [${a.mapName}], hãy rời phó bản hoặc trạng thái khống chế trước.`];
    }
    save();

    // Nếu môi trường test / đồng bộ giữ ws.ready = true sau transfer thì triệu hồi Ác Bá 5★ ngay lập tức
    // (còn trên WebSocket thực, enter() đặt ws.ready=false và C2 SceneReady sẽ gọi onSceneReady(ws) triệu hồi chuẩn xác!)
    if ((a.stars || 1) === 5 && !a.warlordSlain && ws.ready && ws.entity && r.scene === a.sceneId) {
      summonWarlord(ws, { rallyClones: true, silentIfAlive: true });
    }

    const starBadge = STAR_SPECS[a.stars || 1]?.badge || '1★';
    return [
      `🚀 Đã truyền tống miễn phí tới [${a.mapName}] (${starBadge})! Mau truy sát ${a.stars === 5 && a.warlord ? a.warlord.name : `[${a.name}]`} (${a.kills}/${a.need})!`,
    ];
  }

  function teleportToNpc(ws) {
    const r = ws?.role;
    if (!r) return ['Chưa đăng nhập nhân vật.'];
    if ((r.combat?.hp ?? 1) <= 0) return ['Nhân vật đang tử vong, không thể truyền tống.'];
    if (r.scene !== BOUNTY_NPC.scene) {
      if (!transfer || !transfer(ws, BOUNTY_NPC.scene)) {
        return ['Không thể truyền tống về Tương Dương lúc này.'];
      }
    }
    const grid = collision?.maps?.get(BOUNTY_NPC.scene);
    const pt = findWalkableNear(grid, scenes.get(BOUNTY_NPC.scene), BOUNTY_NPC.x, BOUNTY_NPC.y, 3);
    r.x = pt.x;
    r.y = pt.y;
    if (ws.entity && world) {
      world.move(ws.entity, r.x, r.y);
      send(ws, 107, w => w.u32(r.id).i16(r.x).i16(r.y).u8(0));
    }
    save();
    return [`🏛 Đã đưa đại hiệp tới gặp Tổng Bổ Đầu Lục Phiến Môn — Đao Khách (${BOUNTY_NPC.x}:${BOUNTY_NPC.y}) tại Tương Dương!`];
  }

  function rallySquadCommand(ws) {
    const r = ws.role;
    const st = ensureState(r);
    const a = st.active;
    if (!a) return statusLines(ws);
    let warlord = warlordByOwner.get(r.id);
    if ((a.stars || 1) === 5 && !a.warlordSlain && r.scene === a.sceneId && ws.ready && ws.entity && (!warlord || warlord._removed || warlord.hp <= 0)) {
      warlord = summonWarlord(ws, { rallyClones: true, silentIfAlive: false });
      if (warlord) {
        return [`⚔ Đã triệu hồi ${warlord.name} tại (${warlord.x}:${warlord.y}) và phát pháo hiệu gọi Tổ Đội Clone AI vây đánh!`];
      }
    }
    if (!cloneBotsRef?.rallyBountySquad) {
      return ['Hệ thống Quần Hùng Clone AI hiện chưa bật. Gõ /clone 60 (hoặc bật trong GM Admin) để triệu tập hào kiệt giang hồ!'];
    }
    const anchor = (warlord && !warlord._removed && warlord.hp > 0 && warlord.entity?.scene === r.scene)
      ? warlord
      : { sceneId: r.scene, x: r.x, y: r.y, name: a.name, entity: { scene: r.scene } };
    const rallied = cloneBotsRef.rallyBountySquad(ws, anchor, 3) || [];
    if (!rallied.length) {
      return ['Hiện chưa có cao thủ Clone AI rảnh rỗi trên giang hồ. Hãy bật Clone AI (/clone 60) để lập đội săn Ác Bá!'];
    }
    return [
      `🤝 【Tổ Đội Hiệp Nghĩa】Đã chiêu mộ ${rallied.length} cao thủ Clone AI [${rallied.map(b => `${b.name} (Lv.${b.level})`).join(', ')}] gia nhập tổ đội & hội quân tại (${anchor.x}:${anchor.y}) cùng đại hiệp vây bắt mục tiêu!`,
    ];
  }

  function claimDailyWarrant(ws, t = now()) {
    const r = ws.role;
    const st = ensureState(r, t);
    if (st.dailyWarrantClaimed) {
      return [
        `📜 Hôm nay đại hiệp đã nhận [Truy Nã Lệnh Hoàng Kim] & [Hiệp Nghĩa Lệnh Bài] ngày rồi! Điểm Hiệp Nghĩa hiện có: ${(st.chivalry || 0).toLocaleString('vi-VN')}.`,
      ];
    }
    st.dailyWarrantClaimed = true;
    const gifts = [
      { id: ITEM_IDS.GOLDEN_WARRANT, count: 2 },
      { id: ITEM_IDS.CHIVALRY_TOKEN, count: 1 },
    ];
    inventory?.held?.(ws, gifts);
    const overflow = [];
    for (const g of gifts) {
      if (!grant(r, g.id, g.count)) overflow.push({ id: g.id, count: g.count, bind: true });
    }
    if (overflow.length && deliverMail) {
      deliverMail(r, {
        from: 'Lục Phiến Môn',
        title: 'Quân Tư Truy Nã Hoàng Kim Hàng Ngày',
        body: 'Tổng Bổ Đầu gửi tặng đại hiệp Truy Nã Lệnh Hoàng Kim & Hiệp Nghĩa Lệnh Bài hàng ngày.',
        items: overflow,
      });
    }
    onChange(ws);
    save();
    return [
      '🎁 【Quân Tư Lục Phiến Môn】Đã nhận miễn phí 2 × [Truy Nã Lệnh Hoàng Kim] + 1 × [Hiệp Nghĩa Lệnh Bài]! Nhấp đúp lệnh bài trong túi hoặc gõ /truyna 5sao để săn Ác Bá 5 Sao ngay!',
    ];
  }

  function shopLines(ws) {
    const r = ws.role;
    const st = ensureState(r);
    const lines = [
      `🏛 【Bảo Khố Hiệp Nghĩa Lục Phiến Môn】Điểm Hiệp Nghĩa hiện có: ${(st.chivalry || 0).toLocaleString('vi-VN')} điểm (Ác Bá 5★ đã diệt: ${st.warlordsSlain || 0}):`,
    ];
    for (const row of CHIVALRY_SHOP) {
      lines.push(` • [${row.key}] ${row.name} — ${row.cost} Hiệp Nghĩa (${row.desc}) -> gõ /truyna doiqua ${row.key}`);
    }
    return lines;
  }

  function resolveShopOffer(query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return null;
    return (
      CHIVALRY_SHOP.find(o => o.key === q || o.aliases.includes(q)) ||
      CHIVALRY_SHOP.find(o => o.aliases.some(al => q.includes(al))) ||
      null
    );
  }

  function exchangeChivalry(ws, query) {
    const r = ws.role;
    const st = ensureState(r);
    const offer = query
      ? resolveShopOffer(query)
      : [...CHIVALRY_SHOP].reverse().find(o => (st.chivalry || 0) >= o.cost) || CHIVALRY_SHOP[0];

    if (!offer) {
      return [
        `Không tìm thấy gói Thần Vật "${query}". Gõ /truyna shop để xem mã 1..6!`,
      ];
    }
    if ((st.chivalry || 0) < offer.cost) {
      return [
        `Điểm Hiệp Nghĩa chưa đủ để đổi [${offer.name}]: hiện có ${st.chivalry || 0}/${offer.cost} điểm. Hãy hoàn thành Truy Nã 3★–5★ hoặc dùng [Hiệp Nghĩa Lệnh Bài] trong túi!`,
      ];
    }

    const grants = offer.items.map(it => ({ id: it.id, count: it.count }));
    let divineChosen = null;
    if (offer.sectDivineWeapon) {
      const party = Number(r.party) >= 1 && Number(r.party) <= 6 ? Number(r.party) : 1;
      const ladder = sectBalance.DIVINE_WEAPONS_BY_SECT.get(party) || sectBalance.DIVINE_WEAPONS_BY_SECT.get(1);
      const effLv = effectiveBountyLevel(r);
      divineChosen = effLv >= 320 ? (ladder[2] || ladder[1]) : (ladder[1] || ladder[0]);
      if (divineChosen) grants.unshift({ id: divineChosen.id, count: 1 });
    }

    st.chivalry -= offer.cost;
    inventory?.held?.(ws, grants);
    const overflow = [];
    for (const g of grants) {
      if (!grant(r, g.id, g.count)) overflow.push({ id: g.id, count: g.count, bind: true });
    }
    if (overflow.length && deliverMail) {
      deliverMail(r, {
        from: 'Bảo Khố Lục Phiến Môn',
        title: `Thần Vật Hiệp Nghĩa: ${offer.name}`,
        body: `Đại hiệp ${r.name} đã dùng ${offer.cost} Điểm Hiệp Nghĩa đổi [${offer.name}]. Túi đầy nên vật phẩm được gửi an toàn qua Thư.`,
        items: overflow,
      });
    }

    onChange(ws);
    save();
    emitBreakthroughVfx?.(ws);

    const summary = grants.map(g => `${g.count} × [${defsById.get(g.id)?.name || (divineChosen?.id === g.id ? divineChosen.name : '#' + g.id)}]`).join(', ');
    if (divineChosen) {
      broadcast(`【Bảo Khố Hiệp Nghĩa】Đại hiệp [${r.name}] tích đủ ${offer.cost} Điểm Hiệp Nghĩa tại Lục Phiến Môn, rước về Thần Binh Trấn Phái 【${divineChosen.name}】!`);
    }
    return [
      `🏆 【Đổi Thần Vật Thành Công】Đã tiêu hao ${offer.cost} Điểm Hiệp Nghĩa (còn ${st.chivalry} điểm) -> Nhận: ${summary}!`,
    ];
  }

  function openChivalryChest(ws, item, rawCount = 1) {
    if (!ws?.role || !item || item.id !== ITEM_IDS.CHIVALRY_CHEST || (item.count || 0) <= 0) return false;
    const r = ws.role;
    const st = ensureState(r);
    const openCount = Math.max(1, Math.min(item.count, Math.floor(Number(rawCount) || 1)));
    const effLv = effectiveBountyLevel(r);
    const scale = Math.max(1, effLv / 95);

    let totalCopper = 0;
    let totalZhenqi = 0;
    let totalLocked = 0;
    let totalChiv = 0;
    const bonusMap = new Map();
    let wonWeapon = null;

    const totalWeight = CHEST_REWARD_POOL.reduce((s, x) => s + x.weight, 0);
    for (let i = 0; i < openCount; i++) {
      totalCopper += Math.round((160_000 + Math.floor(random() * 60_000)) * scale);
      totalZhenqi += Math.round((22_000 + Math.floor(random() * 8_000)) * Math.min(3.5, scale));
      totalLocked += Math.round((50 + Math.floor(random() * 30)) * Math.min(3, scale));
      totalChiv += 30;

      // 18% cơ hội đoạt trực tiếp Thần Binh Trấn Phái Bậc 220–320 đúng môn phái!
      if (!wonWeapon && random() < 0.18) {
        const party = Number(r.party) >= 1 && Number(r.party) <= 6 ? Number(r.party) : 1;
        const ladder = sectBalance.DIVINE_WEAPONS_BY_SECT.get(party) || sectBalance.DIVINE_WEAPONS_BY_SECT.get(1);
        wonWeapon = effLv >= 240 ? (ladder[1] || ladder[0]) : ladder[0];
        bonusMap.set(wonWeapon.id, (bonusMap.get(wonWeapon.id) || 0) + 1);
      } else {
        let roll = random() * totalWeight;
        let picked = CHEST_REWARD_POOL[0];
        for (const row of CHEST_REWARD_POOL) {
          if ((roll -= row.weight) < 0) {
            picked = row;
            break;
          }
        }
        const cnt = picked.min + Math.floor(random() * (picked.max - picked.min + 1));
        bonusMap.set(picked.id, (bonusMap.get(picked.id) || 0) + cnt);
      }
    }

    item.count -= openCount;
    r.inventory.slots = (r.inventory.slots || []).filter(it => (it.count || 0) > 0);
    r.copper = Math.min(Number.MAX_SAFE_INTEGER, (r.copper || 0) + totalCopper);
    r.zhenqi ||= { now: 0, max: 1_000_000 };
    r.zhenqi.now = Math.min(r.zhenqi.max || 1_000_000, (r.zhenqi.now || 0) + totalZhenqi);
    r.wallet ||= { gold: 0, locked: 0 };
    r.wallet.locked = (r.wallet.locked || 0) + totalLocked;
    st.chivalry = (st.chivalry || 0) + totalChiv;
    st.totalChivalry = (st.totalChivalry || 0) + totalChiv;

    const bonusList = [...bonusMap.entries()].map(([id, count]) => ({ id, count }));
    inventory?.held?.(ws, bonusList);
    const overflow = [];
    for (const b of bonusList) {
      if (!grant(r, b.id, b.count)) overflow.push({ id: b.id, count: b.count, bind: true });
    }
    if (overflow.length && deliverMail) {
      deliverMail(r, {
        from: 'Lục Phiến Môn',
        title: 'Thần Vật Từ Rương Hiệp Nghĩa',
        body: 'Túi đồ đã đầy, thần vật mở từ Rương Thần Vật Hiệp Nghĩa được chuyển an toàn qua Thư.',
        items: overflow,
      });
    }

    onChange(ws);
    save();
    emitBreakthroughVfx?.(ws);

    const summary = bonusList.map(b => `${b.count} × [${defsById.get(b.id)?.name || '#' + b.id}]`).join(', ');
    const msg = `✨ Mở ${openCount} × [Rương Thần Vật Hiệp Nghĩa]: +${totalCopper.toLocaleString('vi-VN')} Đồng, +${totalZhenqi.toLocaleString('vi-VN')} Chân Khí, +${totalLocked} TP Khóa, +${totalChiv} Điểm Hiệp Nghĩa & nhận ${summary}!`;
    notice(ws, msg);
    chatSys(ws, '【Bảo Khố Hiệp Nghĩa】', msg);
    return true;
  }

  function openBagChestsCommand(ws) {
    const slot = (ws?.role?.inventory?.slots || []).find(it => it.slot >= 100 && it.id === ITEM_IDS.CHIVALRY_CHEST && it.count > 0);
    if (!slot) {
      return ['Trong túi hiện chưa có [Rương Thần Vật Hiệp Nghĩa] (912703). Gõ /truyna shop để đổi bằng Điểm Hiệp Nghĩa!'];
    }
    openChivalryChest(ws, slot, slot.count);
    return [];
  }

  // Nhấp đúp sử dụng vật phẩm động Truy Nã (C260 -> gameplay.cjs useMount chain)
  function use(ws, item) {
    if (!ws?.role || !item || (item.count || 0) <= 0) return false;
    if (item.id === ITEM_IDS.GOLDEN_WARRANT) {
      const lines = elevateToFiveStar(ws, { viaItem: item });
      for (const line of lines) chatSys(ws, '【Lục Phiến Môn】', line);
      if (lines[0]) notice(ws, lines[0]);
      return true;
    }
    if (item.id === ITEM_IDS.CHIVALRY_TOKEN) {
      const r = ws.role;
      const st = ensureState(r);
      const cnt = item.count;
      const gainedChiv = cnt * 50;
      const gainedZq = cnt * 5000;
      item.count = 0;
      r.inventory.slots = (r.inventory.slots || []).filter(it => (it.count || 0) > 0);
      st.chivalry = (st.chivalry || 0) + gainedChiv;
      st.totalChivalry = (st.totalChivalry || 0) + gainedChiv;
      r.zhenqi ||= { now: 0, max: 1_000_000 };
      r.zhenqi.now = Math.min(r.zhenqi.max || 1_000_000, (r.zhenqi.now || 0) + gainedZq);
      onChange(ws);
      save();
      const msg = `🏅 Đã sử dụng ${cnt} × [Hiệp Nghĩa Lệnh Bài]: +${gainedChiv} Điểm Hiệp Nghĩa (Tổng hiện có: ${st.chivalry.toLocaleString('vi-VN')}) & +${gainedZq.toLocaleString('vi-VN')} Chân Khí!`;
      notice(ws, msg);
      chatSys(ws, '【Lục Phiến Môn】', msg);
      return true;
    }
    if (item.id === ITEM_IDS.CHIVALRY_CHEST) {
      return openChivalryChest(ws, item, 1);
    }
    return false;
  }

  // Tương tác menu S320 -> C1246 tại NPC Đao Khách (1673, Tương Dương 115:70)
  function handleNpcClaim(ws, npcId, func, t = now()) {
    if ((Number(npcId) || 0) !== BOUNTY_NPC.id) return false;
    if (func === NPC_FUNCS.HUNT_5STAR) {
      const st = ensureState(ws.role, t);
      if (st.done >= MAX_ROUNDS) {
        const lines = statusLines(ws);
        for (const l of lines) chatSys(ws, '【Lục Phiến Môn】', l);
        if (lines[0]) notice(ws, lines[0]);
        return true;
      }
      if (!st.active) assignNext(ws.role, { t });
      const out = [];
      if ((st.active?.stars || 1) < 5) {
        out.push(...elevateToFiveStar(ws));
      }
      out.push(...teleportToTarget(ws));
      for (const l of out) chatSys(ws, '【Lục Phiến Môn】', l);
      if (out[0]) notice(ws, out[0]);
      return true;
    }
    if (func === NPC_FUNCS.CHIVALRY_VAULT) {
      const st = ensureState(ws.role, t);
      const out = [];
      if (!st.dailyWarrantClaimed) {
        out.push(...claimDailyWarrant(ws, t));
      }
      if ((st.chivalry || 0) >= CHIVALRY_SHOP[0].cost) {
        out.push(...exchangeChivalry(ws, null));
      } else {
        out.push(...shopLines(ws));
      }
      for (const l of out) chatSys(ws, '【Bảo Khố Hiệp Nghĩa】', l);
      if (out[0]) notice(ws, out[0]);
      return true;
    }
    return false;
  }

  // Dọn xác 【Ác Bá 5★】 sau 3 giây để không vào vòng hồi sinh vô hạn của quái thường
  function onEntityKilled(actor) {
    if (!actor?.bountyWarlord) return { handledAsWarlord: false };
    const defeatLine = WARLORD_DEFEAT_LINES[Math.floor(random() * WARLORD_DEFEAT_LINES.length)];
    emitWarlordSpeech(actor, defeatLine);
    unindexWarlord(actor);
    const timer = setTimeout(() => {
      pendingCleanupTimers.delete(timer);
      removeWarlordNow(actor);
    }, 3000);
    timer.unref?.();
    pendingCleanupTimers.set(timer, actor);
    return { handledAsWarlord: true };
  }

  // Tự động gọi từ gameplay.cjs killed() khi người chơi (hoặc Clone AI đồng đội / hào kiệt vây đánh) hạ quái / Ác Bá 5★
  function onKill(ws, mob) {
    if (!ws || ws.isBot || !ws.role || !mob) return false;
    const r = ws.role;
    const t = now();
    const st = ensureState(r, t);
    const a = st.active;
    if (!a || st.done >= MAX_ROUNDS) return false;

    const teamMembers = social?.members?.(ws) || [r.id];
    const isMyWarlord = Boolean(
      mob.bountyWarlord &&
      mob.entity?.scene === a.sceneId &&
      (!mob.bountyOwnerId || mob.bountyOwnerId === r.id || teamMembers.includes(mob.bountyOwnerId)),
    );
    const exactMatch = mob.cfgId === a.cfgId;
    const sameSceneFallback = mob.entity?.scene === a.sceneId && mob.exp > 0 && !GUARDS.has(mob.cfgId) && mob.cfgId === a.cfgId;
    if (!isMyWarlord && !exactMatch && !sameSceneFallback) return false;

    let warlordBonusChivalry = 0;
    if (isMyWarlord) {
      a.warlordSlain = true;
      a.kills = a.need;
      st.warlordsSlain = (st.warlordsSlain || 0) + 1;
      warlordBonusChivalry = 35;
    } else {
      a.kills = Math.min(a.need, (a.kills || 0) + 1);
    }

    if (a.kills < a.need) {
      if (a.kills === 1 || a.kills === Math.ceil(a.need / 2) || a.need - a.kills === 2) {
        const badge = STAR_SPECS[a.stars || 1]?.badge || '1★';
        send(ws, 112, w => w.u8(0).str(`【Truy Nã Vòng ${a.round}/${MAX_ROUNDS} · ${badge}】${a.name}: ${a.kills}/${a.need}`));
      }
      return true;
    }

    // Hoàn thành vòng Truy Nã!
    const finishedRound = a.round;
    const finishedStars = a.stars || 1;
    const finishedSpec = STAR_SPECS[finishedStars] || STAR_SPECS[1];
    const finishedName = isMyWarlord ? mob.name : a.name;

    clearOwnerWarlord(r.id);
    st.done = Math.min(MAX_ROUNDS, st.done + 1);
    if (finishedStars === 5) st.fiveStarDone = (st.fiveStarDone || 0) + 1;
    st.active = null;

    const effLv = effectiveBountyLevel(r);
    const mult = finishedSpec.mult;
    const expGain = Math.floor((12000 + effLv * 2400) * (1 + finishedRound * 0.25) * mult);
    const copperGain = Math.floor((120000 + effLv * 4500) * (1 + finishedRound * 0.2) * mult);
    const zhenqiGain = Math.floor((2500 + finishedRound * 1000 + (effLv >= 100 ? effLv * 25 : 0)) * mult);
    const lockedGain =
      Math.floor((80 + finishedRound * 30) * Math.min(2.2, mult)) +
      (finishedSpec.lockedBonus || 0) +
      (finishedRound === 5 ? 300 : finishedRound === 10 ? 800 : 0);
    const silverGain = 2 + Math.floor(finishedRound / 2) + (finishedStars >= 4 ? finishedStars - 2 : 0);
    const milestoneChiv = finishedRound === 5 ? 60 : finishedRound === 10 ? 150 : 0;
    const chivalryGain = finishedSpec.chivalry + warlordBonusChivalry + milestoneChiv;

    rewardExp(r, expGain, copperGain);
    r.zhenqi ||= { now: 0, max: 1_000_000 };
    r.zhenqi.now = Math.min(r.zhenqi.max || 1_000_000, (r.zhenqi.now || 0) + zhenqiGain);
    r.wallet ||= { gold: 0, locked: 0 };
    r.wallet.locked = (r.wallet.locked || 0) + lockedGain;
    st.chivalry = (st.chivalry || 0) + chivalryGain;
    st.totalChivalry = (st.totalChivalry || 0) + chivalryGain;

    const rewardItems = [{ id: SILVER_ITEM_ID, count: silverGain }];
    if (finishedSpec.tokens > 0) {
      rewardItems.push({ id: ITEM_IDS.CHIVALRY_TOKEN, count: finishedSpec.tokens });
    }
    if (isMyWarlord) {
      rewardItems.push({ id: 912101, count: 2 }); // 2 × Mảnh Thần Thiết thưởng nóng diệt Ác Bá 5★
    }
    let topupBonus = 0;
    if (finishedRound === 5) {
      rewardItems.push({ id: 9221, count: 1 }, { id: 1213, count: 5 }, { id: ITEM_IDS.GOLDEN_WARRANT, count: 1 });
      topupBonus = 100;
    } else if (finishedRound === 10) {
      rewardItems.push(
        { id: ITEM_IDS.CHIVALRY_CHEST, count: 1 },
        { id: 9222, count: 1 },
        { id: 9221, count: 2 },
        { id: 1213, count: 12 },
      );
      topupBonus = 300;
    }
    if (topupBonus > 0) onTopupBonus(ws, topupBonus, `Hoàn thành Truy Nã Vòng ${finishedRound} (${finishedSpec.badge})`);

    inventory?.held?.(ws, rewardItems);
    const overflow = [];
    for (const it of rewardItems) {
      if (!grant(r, it.id, it.count)) overflow.push({ id: it.id, count: it.count, bind: true });
    }
    if (overflow.length && deliverMail) {
      deliverMail(r, {
        from: 'Lục Phiến Môn',
        title: `Thưởng Truy Nã Vòng ${finishedRound}/${MAX_ROUNDS} (${finishedSpec.badge})`,
        body: `Đại hiệp ${r.name} đã trừ khử ${finishedName}, hoàn thành Vòng ${finishedRound} [${finishedSpec.badge}]! Túi đồ đầy nên phần thưởng được chuyển qua Thư.`,
        items: overflow,
      });
    }

    const next = st.done < MAX_ROUNDS ? assignNext(r, { excludeCfgId: mob.cfgId, t }) : null;
    onChange(ws);
    save();

    const msg =
      `【Truy Nã Vòng ${finishedRound}/${MAX_ROUNDS} · ${finishedSpec.badge} Hoàn Tất】+${expGain.toLocaleString('vi-VN')} EXP, +${copperGain.toLocaleString('vi-VN')} Đồng, +${zhenqiGain.toLocaleString('vi-VN')} Chân Khí, +${lockedGain} TP Khóa, +${silverGain} Đĩnh Bạc, +${chivalryGain} Điểm Hiệp Nghĩa (Tổng: ${st.chivalry})` +
      (topupBonus ? `, +${topupBonus} TPoint Mốc Nạp VNG!` : '!');
    send(ws, 112, w => w.u8(1).str(msg));
    send(ws, 108, w => w.u8(0).u32(0).str('【Lục Phiến Môn】').str(msg));

    if (isMyWarlord) {
      broadcast(`【Thần Bổ Trừ Ác Bá】Đại hiệp [${r.name}] đã tru diệt ${finishedName} trong nhiệm vụ Truy Nã 5★, thu về +${chivalryGain} Điểm Hiệp Nghĩa & chiến lợi phẩm Lục Phiến Môn!`);
    }

    if (next) {
      const nextSpec = STAR_SPECS[next.stars || 1] || STAR_SPECS[1];
      send(ws, 108, w =>
        w.u8(0).u32(0).str('【Lục Phiến Môn】').str(
          `➡ Đã tự mở Vòng ${next.round}/${MAX_ROUNDS} [${starIcons(next.stars)} ${nextSpec.title}]: Tiêu diệt ${next.need} [${next.name}] tại [${next.mapName}] (gõ /truyna tp để bay tới, /truyna 5sao để thăng 5★)!`,
        ),
      );
    } else {
      broadcast(`【Thần Bổ Giang Hồ】Đại hiệp [${r.name}] đã hoàn thành trọn vẹn 10/10 Vòng Truy Nã Giang Hồ hôm nay, đoạt Rương Thần Vật Hiệp Nghĩa & Đại Lễ Bao Kim Cương!`);
    }
    return true;
  }

  function close() {
    for (const [timer, actor] of pendingCleanupTimers.entries()) {
      clearTimeout(timer);
      removeWarlordNow(actor);
    }
    pendingCleanupTimers.clear();
    for (const actor of [...warlordByOwner.values()]) {
      removeWarlordNow(actor);
    }
    warlordByOwner.clear();
    warlordsByScene.clear();
  }

  return {
    MAX_ROUNDS,
    ITEM_IDS,
    ITEMS,
    BOUNTY_NPC,
    NPC_FUNCS,
    STAR_SPECS,
    CHIVALRY_SHOP,
    setCloneBots,
    listContinentHotspots,
    ensureState,
    assignNext,
    summonWarlord,
    activeWarlordInScene,
    onSceneReady,
    onEntityKilled,
    statusLines,
    rerollTarget,
    elevateToFiveStar,
    teleportToTarget,
    teleportToNpc,
    rallySquadCommand,
    claimDailyWarrant,
    shopLines,
    exchangeChivalry,
    openChivalryChest,
    openBagChestsCommand,
    use,
    handleNpcClaim,
    onKill,
    close,
    pendingTimerCount: () => pendingCleanupTimers.size,
  };
}

createBounty.ITEMS = ITEMS;
createBounty.ITEM_IDS = ITEM_IDS;
createBounty.BOUNTY_NPC = BOUNTY_NPC;
createBounty.NPC_FUNCS = NPC_FUNCS;
createBounty.STAR_SPECS = STAR_SPECS;
createBounty.CHIVALRY_SHOP = CHIVALRY_SHOP;
createBounty.npcMenuRows = npcMenuRows;
createBounty.effectiveBountyLevel = effectiveBountyLevel;

module.exports = createBounty;
