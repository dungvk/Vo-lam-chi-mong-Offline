// Hệ thống Ghép Đại Bản Đồ 320x320 (Mega-Continent Stitcher) & Máy Chủ Tài Nguyên .vres Động.
// Cho phép mở rộng các đại lục khổng lồ 320x320 ô (8000x8000 px, gấp 4 lần bản đồ chuẩn 160x160)
// và làm giàu bảng bản đồ thế giới (@data/world.json) hoàn toàn từ bộ nhớ mà KHÔNG chạm vào bất kỳ
// tệp nào trong thư mục client/, client-readable/ hay resolved-data/.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const resenc = require('../assets/resenc.cjs');

const ROOT = path.resolve(__dirname, '../../..');
const BUILD_DIR = 'v/7c1bebf98598/';
const QUAD_TILES = 160;
const QUAD_ZONES = 20; // 160 * 25px / 200px = 20 zone tiles per quadrant side

// 4 Đại Lục Khổng Lồ 320x320 (ghép liền mạch 2x2 từ 4 bản đồ 160x160 sạch 100% tile offline):
// quads = [Tây Bắc (NW), Đông Bắc (NE), Tây Nam (SW), Đông Nam (SE)]
const MEGA_MAP_DEFS = Object.freeze({
  mega_tayvuc_dailuc: {
    w: 320,
    h: 320,
    quads: ['wanshoushanzhuang', 'taohuadao', 'jueqinggu', 'shendiaogu'],
  },
  mega_conluan_tienvuc: {
    w: 320,
    h: 320,
    quads: ['yuanyueshanzhuangdiyiceng', 'yuanyueshanzhuangdierceng', 'yuanyueshanzhuangdisanceng', 'huashan'],
  },
  mega_chienquoc_binhnguyen: {
    w: 320,
    h: 320,
    quads: ['xiangyangzhanchang', 'dashengguan', 'zhongnanshan', 'niujiacun'],
  },
  mega_cuuthien_thanhvuc: {
    w: 320,
    h: 320,
    quads: ['lunjiantai', 'biwuleitai01', 'yuanyueshanzhuangdierceng', 'yuanyueshanzhuangdisanceng'],
  },
});

const vmapCache = new Map();

const sha = (...parts) =>
  crypto
    .createHash('sha256')
    .update(Buffer.concat(parts.map((p) => Buffer.from(p))))
    .digest();

// Đường dẫn .vres cho tài nguyên ảnh bản đồ (không có tiền tố "@data/" và không nằm dưới v/<build>/)
function resAssetFileName(key, logicalPath) {
  const name = String(logicalPath).replace(/\\/g, '/').toLowerCase();
  const h = sha(key.raw, 'n', name).subarray(0, 16).toString('hex');
  return `rese/${key.gen}/${h.slice(0, 2)}/${h.slice(2)}.vres`;
}

function makeEtag(tag, buf) {
  return `"vlcm-${tag}-${crypto.createHash('sha1').update(buf).digest('hex').slice(0, 20)}"`;
}

function carveRect(cells, w, h, x0, y0, x1, y1, val = 0) {
  const minX = Math.max(0, x0), maxX = Math.min(w - 1, x1);
  const minY = Math.max(0, y0), maxY = Math.min(h - 1, y1);
  for (let y = minY; y <= maxY; y++) {
    const row = y * w;
    for (let x = minX; x <= maxX; x++) cells[row + x] = val;
  }
}

// Dựng lưới va chạm VMAP 320x320 từ 4 góc phần tư 160x160 và mở Đại Quảng Trường Giao Lộ Trung Tâm
// (160,160) cùng hệ thống Đại Lộ Hoàng Gia nối thông 100% cả 4 vùng đất.
function getMegaVmapBuffer(pathName, mapDir = path.join(ROOT, 'resolved-data/map')) {
  const def = MEGA_MAP_DEFS[pathName];
  if (!def) return null;
  const cacheKey = path.resolve(mapDir) + '|' + pathName;
  if (vmapCache.has(cacheKey)) return vmapCache.get(cacheKey);

  const W = def.w, H = def.h;
  const out = Buffer.alloc(10 + W * H);
  out.write('VMAP', 0, 'ascii');
  out[4] = 1;
  out[5] = 0;
  out.writeUInt16BE(W, 6);
  out.writeUInt16BE(H, 8);
  const cells = out.subarray(10);

  for (let q = 0; q < 4; q++) {
    const qFile = path.join(mapDir, def.quads[q] + '.vmap');
    if (!fs.existsSync(qFile)) return null;
    const qb = fs.readFileSync(qFile);
    if (qb.length < 10 || qb.toString('ascii', 0, 4) !== 'VMAP') return null;
    const qw = qb.readUInt16BE(6), qh = qb.readUInt16BE(8);
    if (qw !== QUAD_TILES || qh !== QUAD_TILES) return null;
    const qCells = qb.subarray(10, 10 + qw * qh);
    const ox = (q % 2) * QUAD_TILES;
    const oy = Math.floor(q / 2) * QUAD_TILES;
    for (let y = 0; y < QUAD_TILES; y++) {
      qCells.copy(cells, (oy + y) * W + ox, y * QUAD_TILES, (y + 1) * QUAD_TILES);
    }
  }

  // 1. Quảng Trường Giao Lộ Trung Tâm Đại Lục (148..172 x 148..172)
  carveRect(cells, W, H, 148, 148, 172, 172, 0);
  // 2. Trục Đại Lộ Chữ Thập Trung Tâm (rộng 9 ô nối thẳng Bắc-Nam & Đông-Tây)
  carveRect(cells, W, H, 156, 74, 164, 246, 0);
  carveRect(cells, W, H, 74, 156, 246, 164, 0);
  // 3. Vành Đai Đại Lộ Tứ Phương (rộng 7 ô nối trực tiếp tâm 4 quần đảo (80,80), (240,80), (80,240), (240,240))
  carveRect(cells, W, H, 65, 77, 255, 83, 0);
  carveRect(cells, W, H, 65, 237, 255, 243, 0);
  carveRect(cells, W, H, 77, 65, 83, 255, 0);
  carveRect(cells, W, H, 237, 65, 243, 255, 0);
  // 4. Hàng rào viền biên giới ngoài cùng của đại lục 320x320
  carveRect(cells, W, H, 0, 0, W - 1, 2, 1);
  carveRect(cells, W, H, 0, H - 3, W - 1, H - 1, 1);
  carveRect(cells, W, H, 0, 0, 2, H - 1, 1);
  carveRect(cells, W, H, W - 3, 0, W - 1, H - 1, 1);

  vmapCache.set(cacheKey, out);
  return out;
}

function buildEnrichedWorldJson(baseWorld, scenes, extraMapSpecs = []) {
  const specMap = new Map((extraMapSpecs || []).map((s) => [s.id, s]));
  const existingIds = new Set((baseWorld.scenes || []).map((s) => s.id));
  const outScenes = (baseWorld.scenes || []).map((s) => {
    if (s.id !== 20002) return s;
    // Bổ sung liên kết truyền tống ảo từ Tương Dương (20002) sang các bản đồ mở rộng trong đồ thị Thế Giới
    // để giao diện Bản Đồ Thế Giới (phím M) hiển thị đầy đủ kết nối chặng và thông tin vùng.
    const extraTrans = [];
    let portalId = 99501;
    for (const [id, sc] of scenes) {
      if (id < 20301) continue;
      if ((s.trans || []).some((t) => t.target === id)) continue;
      extraTrans.push({ id: portalId++, x: 70, y: 72, target: id, targetName: sc.name });
    }
    return { ...s, trans: [...(s.trans || []), ...extraTrans] };
  });

  const extraIds = [...scenes.keys()].filter((id) => id >= 20301 && !existingIds.has(id)).sort((a, b) => a - b);
  for (const id of extraIds) {
    const sc = scenes.get(id);
    const sp = specMap.get(id);
    const minLv = sp ? Math.min(...sp.monsters.map((m) => m.level)) : 100;
    const maxLv = sp ? Math.max(...sp.monsters.map((m) => m.level)) : 200;
    const elite = sp ? sp.monsters[sp.monsters.length - 1] : null;
    const sizeTag = sc.w >= 300 ? `Đại Lục ${sc.w}×${sc.h} · ` : '';
    outScenes.push({
      id: sc.id,
      name: sc.name,
      pathName: sc.pathName,
      levelLimit: 0,
      isFuben: false,
      trans: (sc.trans || []).map((t) => ({ id: t.id, x: t.x, y: t.y, target: t.target })),
      info: {
        id: sc.id,
        restrict: 0,
        monst: `${sizeTag}Quái Cấp ${minLv}–${maxLv}`,
        level: sp ? `Cấp ${sp.recLevel} (${sp.expTag})` : `Cấp ${minLv}–${maxLv}`,
        desc: sp ? `${sp.expTag} · Cấp ${sp.recLevel}` : `Cấp ${minLv}–${maxLv}`,
        bossId: elite ? elite.cfgId : 0,
        bossName: elite ? elite.name.replace(/^【[^】]+】/, '') : 'Thủ Lĩnh Bí Cảnh',
        time: 'Liên tục 24/7',
        expand: 1,
      },
    });
  }
  return { ...baseWorld, scenes: outScenes };
}

function createVirtualMapAssets({
  scenes = new Map(),
  extraMapSpecs = [],
  enabled = process.env.CLIENT_PATCHES !== '0',
  root = ROOT,
  cdn = path.join(root, 'client/cdn-mct.tepaylink.vn/h5'),
  mapDir = path.join(root, 'resolved-data/map'),
  keyFile = path.join(root, 'server/config/resources.json'),
  maxTileCache = 600,
  warn = console.warn,
} = {}) {
  const staticRel = new Map(); // cdn-rel path -> { data, etag, contentType, immutable }
  const staticPath = new Map(); // http pathname -> { data, etag, contentType, immutable }
  const tileLookup = new Map(); // cdn-rel .vres path -> { quadPath, logical }
  const tileLru = new Map(); // cdn-rel .vres path -> { data, etag, contentType, immutable }
  const virtualLogicalSet = new Set();
  let key = null;

  try {
    key = resenc.loadKey(keyFile);

    // 1. Bảng @data/world.json (cả bản trần /data/world.json và bản mã hoá .vres)
    const worldRel = BUILD_DIR + resenc.fileName(key, 'world.json');
    const worldDisk = path.join(cdn, worldRel);
    if (enabled && fs.existsSync(worldDisk)) {
      const { rounds, plain } = resenc.decrypt(key, fs.readFileSync(worldDisk));
      const baseWorld = JSON.parse(plain.toString('utf8'));
      const enriched = buildEnrichedWorldJson(baseWorld, scenes, extraMapSpecs);
      const jsonBytes = Buffer.from(JSON.stringify(enriched));
      const encBytes = resenc.encrypt(key, jsonBytes, { rounds, gzip: true });
      const encEntry = {
        data: encBytes,
        etag: makeEtag('world-vres', encBytes),
        contentType: 'application/octet-stream',
        immutable: false,
      };
      staticRel.set(worldRel, encEntry);
      staticRel.set(resenc.fileName(key, 'world.json'), encEntry);
      staticPath.set('/data/world.json', {
        data: jsonBytes,
        etag: makeEtag('world-json', jsonBytes),
        contentType: 'application/json; charset=utf-8',
        immutable: false,
      });
      virtualLogicalSet.add('@data/world.json');
    }

    // 2. Các cảnh mở rộng @data/scene/203xx.json dưới dạng .vres để trình duyệt nạp trực tiếp 0-404
    for (const [id, sc] of scenes) {
      if (id < 20301) continue;
      const plainScene = Buffer.from(JSON.stringify(sc));
      const encScene = resenc.encrypt(key, plainScene, { rounds: 20, gzip: true });
      const entry = {
        data: encScene,
        etag: makeEtag('scene-' + id, encScene),
        contentType: 'application/octet-stream',
        immutable: false,
      };
      const rel = resenc.fileName(key, `scene/${id}.json`);
      staticRel.set(BUILD_DIR + rel, entry);
      staticRel.set(rel, entry);
      virtualLogicalSet.add(`@data/scene/${id}.json`);
    }

    // 3. Đại Bản Đồ 320x320: .vmap (trần & .vres), smallMap .vres và 40x40 = 1600 ô tile .vres mỗi đại lục
    for (const [megaName, def] of Object.entries(MEGA_MAP_DEFS)) {
      const vmapBuf = getMegaVmapBuffer(megaName, mapDir);
      if (!vmapBuf) continue;

      staticPath.set(`/data/map/${megaName}.vmap`, {
        data: vmapBuf,
        etag: makeEtag('vmap-' + megaName, vmapBuf),
        contentType: 'application/octet-stream',
        immutable: true,
      });

      const encVmap = resenc.encrypt(key, vmapBuf, { rounds: 20, gzip: true });
      const vmapEntry = {
        data: encVmap,
        etag: makeEtag('vmap-vres-' + megaName, encVmap),
        contentType: 'application/octet-stream',
        immutable: true,
      };
      const vmapRel = resenc.fileName(key, `map/${megaName}.vmap`);
      staticRel.set(BUILD_DIR + vmapRel, vmapEntry);
      staticRel.set(vmapRel, vmapEntry);
      virtualLogicalSet.add(`@data/map/${megaName}.vmap`);

      // smallmap/<megaName>.jpg .vres (lấy ảnh JPEG chuẩn từ góc phần tư chủ đạo, mã hoá nguyên khối không nén gzip)
      const baseSmallRel = resAssetFileName(key, `smallmap/${def.quads[0]}.jpg`);
      const baseSmallFile = path.join(cdn, baseSmallRel);
      if (fs.existsSync(baseSmallFile)) {
        const { rounds, plain } = resenc.decrypt(key, fs.readFileSync(baseSmallFile));
        const encSmall = resenc.encrypt(key, plain, { rounds, gzip: false });
        const smallLogical = `smallmap/${megaName}.jpg`;
        const smallRel = resAssetFileName(key, smallLogical);
        const smallEntry = {
          data: encSmall,
          etag: makeEtag('smap-' + megaName, encSmall),
          contentType: 'application/octet-stream',
          immutable: true,
        };
        staticRel.set(smallRel, smallEntry);
        staticRel.set(BUILD_DIR + smallRel, smallEntry);
        virtualLogicalSet.add(smallLogical);
      }

      // Đăng ký bảng tra nhanh 40x40 = 1600 zone tiles (200x200 px) cho từng đại lục 320x320
      const maxZx = Math.ceil((def.w * 25) / 200);
      const maxZy = Math.ceil((def.h * 25) / 200);
      for (let zy = 0; zy < maxZy; zy++) {
        const qy = zy >= QUAD_ZONES ? 1 : 0;
        const ly = zy % QUAD_ZONES;
        for (let zx = 0; zx < maxZx; zx++) {
          const qx = zx >= QUAD_ZONES ? 1 : 0;
          const lx = zx % QUAD_ZONES;
          const quadName = def.quads[qy * 2 + qx];
          const logical = `data/map1/${megaName}/${zx}_${zy}.jpg`;
          const tileRel = resAssetFileName(key, logical);
          const srcRel = resAssetFileName(key, `data/map1/${quadName}/${lx}_${ly}.jpg`);
          tileLookup.set(tileRel, { srcRel, logical });
          tileLookup.set(BUILD_DIR + tileRel, { srcRel, logical });
          virtualLogicalSet.add(logical);
        }
      }
    }
  } catch (err) {
    warn(`[virtual-map-assets] không khởi tạo được tài nguyên đại bản đồ (${err.message})`);
  }

  function serveTile(relKey) {
    const hit = tileLru.get(relKey);
    if (hit) {
      tileLru.delete(relKey);
      tileLru.set(relKey, hit);
      return hit;
    }
    const spec = tileLookup.get(relKey);
    if (!spec || !key) return null;
    const srcFile = path.join(cdn, spec.srcRel);
    if (!fs.existsSync(srcFile)) return null;
    const { rounds, plain } = resenc.decrypt(key, fs.readFileSync(srcFile));
    const enc = resenc.encrypt(key, plain, { rounds, gzip: false });
    const entry = {
      data: enc,
      etag: makeEtag('mtile', enc),
      contentType: 'application/octet-stream',
      immutable: true,
    };
    tileLru.set(relKey, entry);
    if (tileLru.size > maxTileCache) {
      const oldest = tileLru.keys().next().value;
      tileLru.delete(oldest);
    }
    return entry;
  }

  function serve(rel, pathname) {
    if (pathname && staticPath.has(pathname)) return staticPath.get(pathname);
    if (rel) {
      if (staticRel.has(rel)) return staticRel.get(rel);
      if (tileLookup.has(rel)) return serveTile(rel);
    }
    return null;
  }

  function hasLogical(logicalPath) {
    return virtualLogicalSet.has(String(logicalPath).toLowerCase());
  }

  return {
    serve,
    hasLogical,
    key,
  };
}

module.exports = {
  MEGA_MAP_DEFS,
  QUAD_TILES,
  QUAD_ZONES,
  resAssetFileName,
  getMegaVmapBuffer,
  buildEnrichedWorldJson,
  createVirtualMapAssets,
};
