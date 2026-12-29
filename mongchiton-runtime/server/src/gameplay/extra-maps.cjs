// Hệ thống Bản Đồ Mở Rộng & Thánh Địa 6 Môn Phái (20301..20305).
// Cung cấp:
//   1. Bãi quái luyện công & tinh anh tự động trải đều trên lưới walkable (.vmap) của 5 bản đồ mới,
//      giữ khoảng cách an toàn quanh khu vực NPC Chưởng Môn / Thợ Rèn / Cổng Truyền Tống.
//   2. Danh mục 9 Thánh Địa Môn Phái & Đấu Trường Lễ Hội cho lệnh `/bando` và bảng HUD 1-Click.
const fs = require('node:fs');
const path = require('node:path');

const EXTRA_SCENE_DIR = path.join(__dirname, '../../data/extra-scenes');

const EXTRA_MAP_SPECS = Object.freeze([
  {
    id: 20301,
    code: 'bachda',
    aliases: ['1', '20301', 'bachda', 'bachdason', 'bachdasontrang', 'bd'],
    name: 'Bạch Đà Sơn Trang',
    sect: 5,
    sectLabel: 'Thánh Địa Bạch Đà (Nữ)',
    recLevel: '80–150',
    theme: 'Độc Vụ Lục Bảo · Tây Vực Linh Xà',
    monsters: [
      { cfgId: 930101, name: 'Linh Xà Độc Vệ', model: 185, level: 95, maxHp: 58000, count: 10 },
      { cfgId: 930102, name: 'Bạch Đà Thị Nữ Kiếm', model: 305, level: 115, maxHp: 92000, count: 9 },
      { cfgId: 930103, name: 'Tây Vực Kim Xà Tướng', model: 10030, level: 135, maxHp: 145000, count: 7 },
    ],
  },
  {
    id: 20302,
    code: 'quangminh',
    aliases: ['2', '20302', 'quangminh', 'quangminhdinh', 'minhgiao', 'qmd', 'mg'],
    name: 'Quang Minh Đỉnh',
    sect: 6,
    sectLabel: 'Tổng Đàn Minh Giáo (Nam)',
    recLevel: '90–160',
    theme: 'Thánh Hỏa Lưu Tinh · Quang Minh Đỉnh',
    monsters: [
      { cfgId: 930201, name: 'Thánh Hỏa Giáo Đồ', model: 162, level: 105, maxHp: 68000, count: 9 },
      { cfgId: 930202, name: 'Ngũ Hành Liệt Hỏa Sứ', model: 10010, level: 125, maxHp: 110000, count: 8 },
      { cfgId: 930203, name: 'Quang Minh Hộ Pháp Vương', model: 10026, level: 145, maxHp: 175000, count: 6 },
    ],
  },
  {
    id: 20303,
    code: 'thieulam',
    aliases: ['3', '20303', 'thieulam', 'datmavien', 'thieulamdatmavien', 'dmv', 'tl'],
    name: 'Thiếu Lâm Đạt Ma Viện',
    sect: 1,
    sectLabel: 'Thánh Địa Thiếu Lâm (Nam)',
    recLevel: '100–170',
    theme: 'Phật Quang Kim Liên · Tàng Kinh Cổ Tự',
    monsters: [
      { cfgId: 930301, name: 'Thập Bát Đồng Nhân', model: 310, level: 115, maxHp: 88000, count: 9 },
      { cfgId: 930302, name: 'Đạt Ma Võ Tăng', model: 10009, level: 135, maxHp: 135000, count: 8 },
      { cfgId: 930303, name: 'Kim Cang Hộ Tự Thiền Sư', model: 311, level: 155, maxHp: 210000, count: 6 },
    ],
  },
  {
    id: 20304,
    code: 'conluan',
    aliases: ['4', '20304', 'conluan', 'bangtuyetcoc', 'conluanbangtuyet', 'cl'],
    name: 'Côn Luân Băng Tuyết Cốc',
    sect: 0,
    sectLabel: 'Bí Cảnh Luyện Thể & Săn Cổ Vật',
    recLevel: '130–190',
    theme: 'Băng Tuyết Cực Quang · Đỉnh Côn Luân',
    monsters: [
      { cfgId: 930401, name: 'Tuyết Sơn Bạch Hổ', model: 188, level: 135, maxHp: 130000, count: 10 },
      { cfgId: 930402, name: 'Côn Luân Hàn Băng Khách', model: 10019, level: 155, maxHp: 195000, count: 9 },
      { cfgId: 930403, name: 'Huyền Băng Cổ Thú', model: 10023, level: 175, maxHp: 280000, count: 7 },
    ],
  },
  {
    id: 20305,
    code: 'hoangthanh',
    aliases: ['5', '20305', 'hoangthanh', 'lehoidai', 'hoangthanhlehoidai', 'ht'],
    name: 'Hoàng Thành Lễ Hội Đài',
    sect: 0,
    sectLabel: 'Đấu Trường Lục Phái & Đại Yến Pháo Hoa',
    recLevel: '140–200',
    theme: 'Pháo Hoa Hoàng Cung · Đèn Trời Lễ Hội',
    monsters: [
      { cfgId: 930501, name: 'Hoàng Cung Cấm Vệ Tinh Anh', model: 10083, level: 150, maxHp: 180000, count: 10 },
      { cfgId: 930502, name: 'Thần Lộc Phúc Tinh', model: 309, level: 165, maxHp: 240000, count: 8 },
      { cfgId: 930503, name: 'Kim Giáp Thiên Tướng', model: 10089, level: 185, maxHp: 350000, count: 7 },
    ],
  },
]);

const SANCTUARY_DESTINATIONS = Object.freeze([
  ...EXTRA_MAP_SPECS,
  {
    id: 20026,
    code: 'toanchan',
    aliases: ['6', '20026', 'toanchan', 'trungduong', 'trungduongcung'],
    name: 'Trùng Dương Cung-Điện',
    sect: 2,
    sectLabel: 'Thánh Địa Toàn Chân (Nam)',
    recLevel: '60–160',
    theme: 'Thái Cực Đạo Cung · Chung Nam Đỉnh',
  },
  {
    id: 20014,
    code: 'como',
    aliases: ['7', '20014', 'como', 'hoatuminh'],
    name: 'Cổ Mộ',
    sect: 3,
    sectLabel: 'Thánh Địa Cổ Mộ (Nữ)',
    recLevel: '50–150',
    theme: 'U Lâm Đom Đóm · Ngọc Nữ Tâm Kinh',
  },
  {
    id: 20009,
    code: 'daohoa',
    aliases: ['8', '20009', 'daohoa', 'daohoadao'],
    name: 'Đào Hoa',
    sect: 4,
    sectLabel: 'Thánh Địa Đào Hoa Đảo (Nữ)',
    recLevel: '60–150',
    theme: 'Mưa Hoa Đào · Bích Hải Triều Sinh',
  },
  {
    id: 20002,
    code: 'tuongduong',
    aliases: ['9', '20002', 'tuongduong', 'kinhthanh', 'td'],
    name: 'Tương Dương',
    sect: 0,
    sectLabel: 'Kinh Thành Giao Thương Trung Tâm',
    recLevel: '1–200',
    theme: 'Kinh Thành Phồn Hoa',
  },
]);

const specByScene = new Map(EXTRA_MAP_SPECS.map((s) => [s.id, s]));
const sceneDocCache = new Map();

function getExtraSceneDoc(sceneId) {
  if (sceneDocCache.has(sceneId)) return sceneDocCache.get(sceneId);
  const p = path.join(EXTRA_SCENE_DIR, `${sceneId}.json`);
  const doc = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null;
  sceneDocCache.set(sceneId, doc);
  return doc;
}

function spawns(sceneId, grid, rewardFn = (r) => r) {
  const spec = specByScene.get(sceneId);
  if (!spec || !grid) return [];
  const doc = getExtraSceneDoc(sceneId);
  const anchors = [...(doc?.npcs || []), ...(doc?.trans || [])];
  const cx = Math.floor(grid.w / 2), cy = Math.floor(grid.h / 2);

  // Collect deterministic walkable tiles outside a 7-tile safe zone around NPCs & portals
  const candidates = [];
  for (let y = 8; y < grid.h - 8; y += 3) {
    for (let x = 8; x < grid.w - 8; x += 3) {
      if (grid.solid(x, y)) continue;
      if (Math.hypot(x - cx, y - cy) < 8) continue;
      if (anchors.some((a) => Math.max(Math.abs(a.x - x), Math.abs(a.y - y)) < 6)) continue;
      candidates.push({ x, y });
    }
  }
  if (!candidates.length) return [];

  const out = [];
  const totalNeeded = spec.monsters.reduce((s, m) => s + m.count, 0);
  const step = Math.max(1, Math.floor(candidates.length / Math.max(1, totalNeeded)));
  let idx = 0;
  for (const m of spec.monsters) {
    for (let c = 0; c < m.count; c++) {
      const pt = candidates[(idx * step + c * 7) % candidates.length];
      idx++;
      if (!pt) continue;
      out.push(
        rewardFn({
          id: 10000000 + sceneId * 1000 + out.length,
          cfgId: m.cfgId,
          name: m.name,
          model: m.model,
          level: m.level,
          maxHp: m.maxHp,
          x: pt.x,
          y: pt.y,
          direction: (out.length * 3) % 8,
          placement: 'extra-scene-walkable',
        }),
      );
    }
  }
  return out;
}

function normalizeQuery(raw) {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function resolveDestination(raw) {
  const q = normalizeQuery(raw);
  if (!q) return null;
  return (
    SANCTUARY_DESTINATIONS.find((d) => d.aliases.includes(q)) ||
    SANCTUARY_DESTINATIONS.find((d) => normalizeQuery(d.name).includes(q)) ||
    null
  );
}

function describeMaps(currentSceneId) {
  const lines = [
    '🗺️ 【Bản Đồ Mở Rộng & Thánh Địa 6 Môn Phái】 (Truyền tống miễn phí 100%):',
  ];
  SANCTUARY_DESTINATIONS.forEach((d, idx) => {
    const here = d.id === currentSceneId ? ' ★ [Đang đứng]' : '';
    const tag = d.id >= 20301 ? '🔥 MAP MỚI' : '☯️ Thánh Địa';
    lines.push(`  ${idx + 1}. [${tag}] ${d.name} (#${d.id} · Cấp ${d.recLevel}) — ${d.sectLabel}${here}`);
  });
  lines.push('👉 Cú pháp: /bando <1..9 | bachda | quangminh | thieulam | conluan | hoangthanh | como | daohoa>');
  return lines;
}

module.exports = {
  EXTRA_MAP_SPECS,
  SANCTUARY_DESTINATIONS,
  spawns,
  resolveDestination,
  describeMaps,
};
