// NPC function rows for the S320 menu (docs/NPC-FUNCTIONS.md).
// 1. resolved-data/captured/npc-menus.json: menus captured from the original server
//    (scripts/capture-npc-menus.browser.js + import-npc-menus.cjs). A captured NPC uses its real rows, even
//    when they are none. Only plain function rows (kind 0) are served: shop (kind 1) and transfer
//    (kind 2) rows need flows this server answers elsewhere, so they stay in the file but are not sent.
// 2. server/data/npc-functions.json: the LOCAL fallback, used only for NPCs not captured yet.
// A missing or malformed capture file just leaves the local table in use.
const fs = require('node:fs');
const path = require('node:path');

const CAPTURED = path.join(__dirname, '..', '..', '..', 'resolved-data', 'captured', 'npc-menus.json');

const MERCHANT_NICKNAMES = new Set([
  'Thuốc',
  'Tạp Hóa',
  'Thợ Rèn',
  'Gấm Vóc',
  'Trang Sức',
  'Luyện Ngựa',
  'Thú Cưỡi',
]);

// Native client function IDs in main.js `Not = new Set([1067, 1068])`:
// clicking either row sends C1246 NpcClaim(i32 npcId, i32 funcId) and closes the NPC dialog cleanly.
const TERRAIN_FUNC = Object.freeze({
  ENLIGHTEN: 1067,
  HEART_DEMON: 1068,
});

const ALCHEMY_NPC_ID = 1655; // Thần Y (Tương Dương 20002, x:81, y:36)
const ALCHEMY_FUNC = Object.freeze({
  REFINE: 1067,
  DAILY_HERBS: 1068,
});

function alchemyMenuRows(npcId) {
  if ((Number(npcId) || 0) !== ALCHEMY_NPC_ID) return [];
  return [
    { id: ALCHEMY_FUNC.REFINE, name: 'Lò Luyện Đan — Luyện Chế Linh Dược Đặc Chế', kind: 0 },
    { id: ALCHEMY_FUNC.DAILY_HERBS, name: 'Nhận Túi Dược Thảo Luyện Đan Ngày', kind: 0 },
  ];
}

const SPRING_NAME_RE = /(linh tuyền|ôn tuyền|tinh tuyền|thác|đàm|hồ|liên hoa|thanh liên|ốc đảo|bỉ ngạn|dao trì|khê)/i;

function classifyTerrainNpc(npc, sceneId = 0) {
  if (!npc || typeof npc !== 'object') return null;
  const sc = Number(sceneId || npc.sceneId || 0);
  if (sc < 20301 || sc > 20399) return null;
  if (MERCHANT_NICKNAMES.has(npc.nickname)) return null;
  const id = Number(npc.id) || 0;
  if (id >= 95101 && id <= 95199) return 'linhtuyen';
  if (id >= 95001 && id <= 95099) return 'kiembia';
  const label = `${npc.name || ''} ${npc.nickname || ''}`;
  if (SPRING_NAME_RE.test(label)) return 'linhtuyen';
  if (id >= 93150 && id <= 93299 && (id % 10 === 7 || id % 10 === 8)) return 'linhtuyen';
  return 'kiembia';
}

function terrainEncounterRows(npc, sceneId = 0) {
  const kind = classifyTerrainNpc(npc, sceneId);
  if (!kind) return [];
  return [
    {
      id: TERRAIN_FUNC.ENLIGHTEN,
      name: kind === 'linhtuyen' ? 'Tắm Linh Tuyền Cổ Tẩy Tủy' : 'Tham Ngộ Kiếm Bia Trấn Phái',
      kind: 0,
    },
    {
      id: TERRAIN_FUNC.HEART_DEMON,
      name: 'Thử Thách Tâm Ma Tại Chỗ',
      kind: 0,
    },
  ];
}

function load(file = CAPTURED, local = require('../../data/npc-functions.json')) {
  let captured = {};
  try {
    const json = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (json && typeof json.menus === 'object') captured = json.menus;
  } catch { /* no capture yet */ }
  const rows = id => {
    const m = captured[id];
    if (m && Array.isArray(m.funcs)) return m.funcs.filter(f => f && f.kind === 0 && Number.isInteger(f.id) && typeof f.name === 'string');
    return (local[id] || []).map(f => ({ id: f.id, name: f.name, kind: 0 }));
  };
  return { rows, captured: id => Boolean(captured[id]), count: Object.keys(captured).length };
}
module.exports = {
  load,
  CAPTURED,
  TERRAIN_FUNC,
  ALCHEMY_NPC_ID,
  ALCHEMY_FUNC,
  alchemyMenuRows,
  classifyTerrainNpc,
  terrainEncounterRows,
};
