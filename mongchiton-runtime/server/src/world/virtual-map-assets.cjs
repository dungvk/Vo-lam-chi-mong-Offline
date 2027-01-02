// Hệ thống Tài Nguyên Bản Đồ Mới Độc Quyền (.mappak) & Đại Lục Khổng Lồ 320x320 (.vres Động).
// Phục vụ trực tiếp từ bộ nhớ/gói .mappak cho:
//   - 8 bộ đồ họa bản đồ kiếm hiệp 2.5D vẽ mới hoàn toàn (custom_viennguyet, custom_vannguyet,
//     custom_vosong, custom_lientram, custom_mega_tayvuc, custom_mega_conluan, custom_mega_chienquoc,
//     custom_mega_honghoang) với đầy đủ lưới va chạm VMAP, smallMap và tới 40x40 = 1600 ô tile 200x200 .vres.
//   - Bảng bản đồ thế giới (@data/world.json) mở rộng đủ 18 vùng đất mới mà KHÔNG sửa bất kỳ tệp nào
//     trong client/, client-readable/ hay resolved-data/.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const resenc = require('../assets/resenc.cjs');
const { BIG_ICON_REMAP, SMALL_ICON_REMAP } = require('../data/items.cjs');

const ROOT = path.resolve(__dirname, '../../..');
const BUILD_DIR = 'v/7c1bebf98598/';
const DEFAULT_CUSTOM_ART_DIR = path.join(ROOT, 'server/data/custom-map-art');
const QUAD_TILES = 160;
const QUAD_ZONES = 20;

const MEGA_MAP_DEFS = Object.freeze({
  custom_mega_tayvuc: { w: 320, h: 320, custom: true },
  custom_mega_conluan: { w: 320, h: 320, custom: true },
  custom_mega_chienquoc: { w: 320, h: 320, custom: true },
  custom_mega_honghoang: { w: 320, h: 320, custom: true },
  custom_tamgioi_diaphu: { w: 240, h: 240, custom: true },
  custom_tamgioi_thiendinh: { w: 240, h: 240, custom: true },
  custom_tamgioi_tulagioi: { w: 320, h: 320, custom: true },
  custom_vutru_tamthaptamthien: { w: 320, h: 320, custom: true },
  custom_vutru_tinhha: { w: 320, h: 320, custom: true },
  custom_honghoang_batchuson: { w: 360, h: 360, custom: true },
  custom_thiendia_huyenhoang: { w: 320, h: 320, custom: true },
  custom_khaitien_honduon: { w: 360, h: 360, custom: true },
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
  mega_kiemmo_docco: {
    w: 320,
    h: 320,
    quads: ['shendiaogu', 'jueqingshenjian', 'huashan', 'zhongnanhoushan'],
  },
  mega_cuuu_longmach: {
    w: 320,
    h: 320,
    quads: ['gumu', 'kuafulunjiantai', 'yuanyueshanzhuangdisanceng', 'hushuitiaoyue'],
  },
});

const packHeaderCache = new Map();
const vmapCache = new Map();

const sha = (...parts) =>
  crypto
    .createHash('sha256')
    .update(Buffer.concat(parts.map((p) => Buffer.from(p))))
    .digest();

function resAssetFileName(key, logicalPath) {
  const name = String(logicalPath).replace(/\\/g, '/').toLowerCase();
  const h = sha(key.raw, 'n', name).subarray(0, 16).toString('hex');
  return `rese/${key.gen}/${h.slice(0, 2)}/${h.slice(2)}.vres`;
}

function makeEtag(tag, buf) {
  return `"vlcm-${tag}-${crypto.createHash('sha1').update(buf).digest('hex').slice(0, 20)}"`;
}

// Đọc chỉ mục JSON gọn nhẹ từ đầu file .mappak (không nạp toàn bộ ảnh vào RAM)
function loadCustomMapPack(pathName, customDir = DEFAULT_CUSTOM_ART_DIR) {
  if (!pathName || !/^[a-z0-9_]+$/i.test(pathName)) return null;
  const pakFile = path.join(customDir, `${pathName}.mappak`);
  if (!fs.existsSync(pakFile)) return null;
  const st = fs.statSync(pakFile);
  const stamp = `${pakFile}|${st.mtimeMs}|${st.size}`;
  if (packHeaderCache.has(stamp)) return packHeaderCache.get(stamp);

  const fd = fs.openSync(pakFile, 'r');
  try {
    const head = Buffer.alloc(8);
    if (fs.readSync(fd, head, 0, 8, 0) !== 8 || head.toString('ascii', 0, 4) !== 'MPAK') return null;
    const jsonLen = head.readUInt32BE(4);
    if (jsonLen <= 0 || jsonLen > 2 * 1024 * 1024) return null;
    const jsonBuf = Buffer.alloc(jsonLen);
    if (fs.readSync(fd, jsonBuf, 0, jsonLen, 8) !== jsonLen) return null;
    const meta = JSON.parse(jsonBuf.toString('utf8'));
    const pack = { pathName, pakFile, dataStart: 8 + jsonLen, meta };
    packHeaderCache.set(stamp, pack);
    return pack;
  } finally {
    fs.closeSync(fd);
  }
}

function readPackSlice(pack, range) {
  if (!pack || !Array.isArray(range) || range.length < 2) return null;
  const [off, len] = range;
  if (!(len > 0)) return null;
  const out = Buffer.alloc(len);
  const fd = fs.openSync(pack.pakFile, 'r');
  try {
    const got = fs.readSync(fd, out, 0, len, pack.dataStart + off);
    return got === len ? out : null;
  } finally {
    fs.closeSync(fd);
  }
}

function carveRect(cells, w, h, x0, y0, x1, y1, val = 0) {
  const minX = Math.max(0, x0), maxX = Math.min(w - 1, x1);
  const minY = Math.max(0, y0), maxY = Math.min(h - 1, y1);
  for (let y = minY; y <= maxY; y++) {
    const row = y * w;
    for (let x = minX; x <= maxX; x++) cells[row + x] = val;
  }
}

function getMegaVmapBuffer(
  pathName,
  mapDir = path.join(ROOT, 'resolved-data/map'),
  customDir = DEFAULT_CUSTOM_ART_DIR,
) {
  const cacheKey = `${path.resolve(mapDir)}|${path.resolve(customDir)}|${pathName}`;
  if (vmapCache.has(cacheKey)) return vmapCache.get(cacheKey);

  // 1. Ưu tiên đọc lưới VMAP từ gói đồ họa mới .mappak (cho cả 160x160 & 320x320 custom_*)
  const pack = loadCustomMapPack(pathName, customDir);
  if (pack && pack.meta && pack.meta.vmap) {
    const vbuf = readPackSlice(pack, pack.meta.vmap);
    if (vbuf) {
      vmapCache.set(cacheKey, vbuf);
      return vbuf;
    }
  }

  // 2. Fallback ghép 2x2 từ 4 bản đồ 160x160 gốc
  const def = MEGA_MAP_DEFS[pathName];
  if (!def || !Array.isArray(def.quads)) return null;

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

  carveRect(cells, W, H, 148, 148, 172, 172, 0);
  carveRect(cells, W, H, 156, 74, 164, 246, 0);
  carveRect(cells, W, H, 74, 156, 246, 164, 0);
  carveRect(cells, W, H, 65, 77, 255, 83, 0);
  carveRect(cells, W, H, 65, 237, 255, 243, 0);
  carveRect(cells, W, H, 77, 65, 83, 255, 0);
  carveRect(cells, W, H, 237, 65, 243, 255, 0);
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
  // Keep 20002's real physical portals intact (do NOT inject phantom (70,72) portals missing on server,
  // which previously caused auto-walk to stand at (70,72) and time out). Expansion/Cosmic maps fly free via C2041 or /bando!
  const outScenes = (baseWorld.scenes || []).map((s) => ({ ...s }));

  const extraIds = [...scenes.keys()].filter((id) => id >= 20301 && !existingIds.has(id)).sort((a, b) => a - b);
  for (const id of extraIds) {
    const sc = scenes.get(id);
    const sp = specMap.get(id);
    const minLv = sp ? Math.min(...sp.monsters.map((m) => m.level)) : 100;
    const maxLv = sp ? Math.max(...sp.monsters.map((m) => m.level)) : 200;
    const elite = sp ? sp.monsters[sp.monsters.length - 1] : null;
    const sizeTag = sc.w >= 340 ? `Siêu Vũ Trụ ${sc.w}×${sc.h} · ` : sc.w >= 300 ? `Đại Lục ${sc.w}×${sc.h} · ` : sc.w >= 220 ? `Đại Giới ${sc.w}×${sc.h} · ` : '';
    const realmTag = sp?.realmGroupLabel ? `[${sp.realmGroupLabel}] ` : '';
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
        level: sp ? `${realmTag}Cấp ${sp.recLevel} (${sp.expTag})` : `Cấp ${minLv}–${maxLv}`,
        desc: sp ? `${realmTag}${sp.expTag} · Cấp ${sp.recLevel}` : `Cấp ${minLv}–${maxLv}`,
        bossId: elite ? elite.cfgId : 0,
        bossName: elite ? elite.name.replace(/^【[^】]+】/, '') : 'Thủ Lĩnh Bí Cảnh',
        time: 'Truyền tống Miễn Phí 24/7',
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
  customArtDir = DEFAULT_CUSTOM_ART_DIR,
  keyFile = path.join(root, 'server/config/resources.json'),
  maxTileCache = 600,
  warn = console.warn,
} = {}) {
  const staticRel = new Map();
  const staticPath = new Map();
  const tileLookup = new Map();
  const tileLru = new Map();
  const virtualLogicalSet = new Set();
  let key = null;

  try {
    key = resenc.loadKey(keyFile);

    // 1. Bảng @data/world.json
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

    // 2. Các cảnh mở rộng @data/scene/203xx.json
    const customPathNames = new Set();
    for (const [id, sc] of scenes) {
      if (id < 20301) continue;
      if (loadCustomMapPack(sc.pathName, customArtDir)) customPathNames.add(sc.pathName);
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

    // Quét thêm mọi gói .mappak có trong thư mục custom-map-art
    if (fs.existsSync(customArtDir)) {
      for (const f of fs.readdirSync(customArtDir)) {
        if (f.endsWith('.mappak')) customPathNames.add(f.slice(0, -7));
      }
    }

    // 2b. Gói Đại Bản Đồ 5 Cõi & 78 biểu tượng kiến trúc kiếm hiệp nền trong suốt (worldmap_atlas.wmpak)
    const wmAtlasFile = path.join(customArtDir, 'worldmap_atlas.wmpak');
    if (enabled && fs.existsSync(wmAtlasFile)) {
      const fd = fs.openSync(wmAtlasFile, 'r');
      try {
        const head = Buffer.alloc(8);
        if (fs.readSync(fd, head, 0, 8, 0) === 8 && head.toString('ascii', 0, 4) === 'MPAK') {
          const jLen = head.readUInt32BE(4);
          const jBuf = Buffer.alloc(jLen);
          fs.readSync(fd, jBuf, 0, jLen, 8);
          const wmMeta = JSON.parse(jBuf.toString('utf8'));
          const dataStart = 8 + jLen;
          for (const [relPath, range] of Object.entries(wmMeta.files || {})) {
            const [off, len] = range;
            const buf = Buffer.alloc(len);
            if (fs.readSync(fd, buf, 0, len, dataStart + off) !== len) continue;
            const ct = relPath.endsWith('.png')
              ? 'image/png'
              : relPath.endsWith('.webp')
                ? 'image/webp'
                : relPath.endsWith('.avif')
                  ? 'image/avif'
                  : relPath.endsWith('.tse') || relPath.endsWith('.json')
                    ? 'application/json; charset=utf-8'
                    : 'image/jpeg';
            const entry = {
              data: buf,
              etag: makeEtag('wmatlas', buf),
              contentType: ct,
              immutable: false,
            };
            staticRel.set(relPath, entry);
            staticRel.set(BUILD_DIR + relPath, entry);
            staticPath.set('/' + relPath, entry);
            const encUi = resenc.encrypt(key, buf, { rounds: 20, gzip: false });
            const vresUiEntry = {
              data: encUi,
              etag: makeEtag('wmatlas-vres', encUi),
              contentType: 'application/octet-stream',
              immutable: false,
            };
            const vresRel = resAssetFileName(key, relPath);
            staticRel.set(vresRel, vresUiEntry);
            staticRel.set(BUILD_DIR + vresRel, vresUiEntry);
            virtualLogicalSet.add(relPath.toLowerCase());
          }
          // Bí danh biểu tượng địa danh Đại Bản Đồ cho Kiếm Mộ Độc Cô (wm_20327) & Cửu U Long Mạch (wm_20328)
          for (const [dstId, srcId] of [['wm_20327', 'wm_20313'], ['wm_20328', 'wm_20319']]) {
            for (const st of ['up', 'over', 'down']) {
              const srcRel = `art/program526/skin/ui.tse/ui.mpa.world.button.${srcId}.${st}.png`;
              const dstRel = `art/program526/skin/ui.tse/ui.mpa.world.button.${dstId}.${st}.png`;
              const srcEntry = staticRel.get(srcRel);
              const srcVresEntry = staticRel.get(resAssetFileName(key, srcRel));
              if (srcEntry && !staticRel.has(dstRel)) {
                staticRel.set(dstRel, srcEntry);
                staticRel.set(BUILD_DIR + dstRel, srcEntry);
                staticPath.set('/' + dstRel, srcEntry);
                virtualLogicalSet.add(dstRel.toLowerCase());
              }
              if (srcVresEntry) {
                const dstVresRel = resAssetFileName(key, dstRel);
                staticRel.set(dstVresRel, srcVresEntry);
                staticRel.set(BUILD_DIR + dstVresRel, srcVresEntry);
              }
            }
          }
        }
      } finally {
        fs.closeSync(fd);
      }
    }

    // 2c. Gói fallback hợp lệ cho hiệu ứng ngoại trang bị thiếu trên CDN (res/data/avatar/effect/eid1.tse)
    //     Dùng lại .tse CWS v9 hợp lệ đã có trong mirror (đọc chỉ-đọc, không sửa client/), phục vụ cả raw & .vres.
    const eid1SrcFile = ['data/avatar/effect/eid10000.tse', 'data/avatar/effect/eid2830.tse']
      .map((logical) => path.join(cdn, resAssetFileName(key, logical)))
      .find((full) => fs.existsSync(full));
    if (enabled && eid1SrcFile) {
      const { rounds, plain } = resenc.decrypt(key, fs.readFileSync(eid1SrcFile));
      const encFallback = resenc.encrypt(key, plain, { rounds, gzip: false });
      const rawEntry = {
        data: plain,
        etag: makeEtag('eid1-raw', plain),
        contentType: 'application/octet-stream',
        immutable: true,
      };
      const encEntry = {
        data: encFallback,
        etag: makeEtag('eid1-vres', encFallback),
        contentType: 'application/octet-stream',
        immutable: true,
      };
      for (const relPath of ['res/data/avatar/effect/eid1.tse', 'data/avatar/effect/eid1.tse']) {
        staticRel.set(relPath, rawEntry);
        staticRel.set(BUILD_DIR + relPath, rawEntry);
        staticPath.set('/' + relPath, rawEntry);
        const vresRel = resAssetFileName(key, relPath);
        staticRel.set(vresRel, encEntry);
        staticRel.set(BUILD_DIR + vresRel, encEntry);
        virtualLogicalSet.add(relPath);
      }
    }

    // 2d. Bí danh & fallback zero-404 cho biểu tượng vật phẩm lớn/nhỏ (res/data/ico_big/ico<N>.png & ico_jpg/icon_<N>.jpg)
    //     Đảm bảo cả khi client JS (bảng Động Tiêu weapon.json 5165..5171, S851/S2850/S1260..) gọi thẳng ID icon nhỏ
    //     vào đường dẫn ico_big thì vẫn nhận ảnh PNG/JPG thật từ mirror, tuyệt đối không sinh lỗi 404.
    if (enabled) {
      const registerIconAlias = (dstRel, srcRel, contentType, tag) => {
        if (staticRel.has(dstRel) || fs.existsSync(path.join(cdn, dstRel))) return;
        const srcFull = path.join(cdn, srcRel);
        if (!fs.existsSync(srcFull)) return;
        const buf = fs.readFileSync(srcFull);
        const rawEntry = {
          data: buf,
          etag: makeEtag(tag, buf),
          contentType,
          immutable: true,
        };
        staticRel.set(dstRel, rawEntry);
        staticRel.set(BUILD_DIR + dstRel, rawEntry);
        staticPath.set('/' + dstRel, rawEntry);
        virtualLogicalSet.add(dstRel.toLowerCase());
        const encBuf = resenc.encrypt(key, buf, { rounds: 20, gzip: false });
        const encEntry = {
          data: encBuf,
          etag: makeEtag(tag + '-vres', encBuf),
          contentType: 'application/octet-stream',
          immutable: true,
        };
        for (const logical of [dstRel, dstRel.replace(/^res\//, '')]) {
          const vresRel = resAssetFileName(key, logical);
          if (!staticRel.has(vresRel)) {
            staticRel.set(vresRel, encEntry);
            staticRel.set(BUILD_DIR + vresRel, encEntry);
          }
          virtualLogicalSet.add(logical.toLowerCase());
        }
      };

      for (const [fromId, toId] of Object.entries(BIG_ICON_REMAP)) {
        registerIconAlias(
          `res/data/ico_big/ico${fromId}.png`,
          `res/data/ico_big/ico${toId}.png`,
          'image/png',
          `icobig-${fromId}`,
        );
      }
      for (const [fromId, toId] of Object.entries({ 0: 4003, ...SMALL_ICON_REMAP })) {
        registerIconAlias(
          `res/data/ico_jpg/icon_${fromId}.jpg`,
          `res/data/ico_jpg/icon_${toId}.jpg`,
          'image/jpeg',
          `icosml-${fromId}`,
        );
      }
    }

    // 3. Đăng ký toàn bộ gói đồ họa bản đồ mới .mappak (160x160 & 320x320 vẽ mới 100%)
    for (const customName of customPathNames) {
      const pack = loadCustomMapPack(customName, customArtDir);
      if (!pack) continue;
      const vmapBuf = readPackSlice(pack, pack.meta.vmap);
      if (vmapBuf) {
        staticPath.set(`/data/map/${customName}.vmap`, {
          data: vmapBuf,
          etag: makeEtag('vmap-' + customName, vmapBuf),
          contentType: 'application/octet-stream',
          immutable: true,
        });
        const encVmap = resenc.encrypt(key, vmapBuf, { rounds: 20, gzip: true });
        const vmapEntry = {
          data: encVmap,
          etag: makeEtag('vmap-vres-' + customName, encVmap),
          contentType: 'application/octet-stream',
          immutable: true,
        };
        const vmapRel = resenc.fileName(key, `map/${customName}.vmap`);
        staticRel.set(BUILD_DIR + vmapRel, vmapEntry);
        staticRel.set(vmapRel, vmapEntry);
        virtualLogicalSet.add(`@data/map/${customName}.vmap`);
      }

      const smallPlain = readPackSlice(pack, pack.meta.smallmap);
      if (smallPlain) {
        const plainSmallEntry = {
          data: smallPlain,
          etag: makeEtag('smap-plain-' + customName, smallPlain),
          contentType: 'image/jpeg',
          immutable: true,
        };
        staticRel.set(`smallMap/${customName}.jpg`, plainSmallEntry);
        staticRel.set(`smallmap/${customName}.jpg`, plainSmallEntry);
        staticRel.set(`${BUILD_DIR}smallMap/${customName}.jpg`, plainSmallEntry);
        staticRel.set(`img/brand/m-bd-${customName}.webp`, plainSmallEntry);
        staticRel.set(`${BUILD_DIR}img/brand/m-bd-${customName}.webp`, plainSmallEntry);

        const encSmall = resenc.encrypt(key, smallPlain, { rounds: 20, gzip: false });
        const smallLogical = `smallmap/${customName}.jpg`;
        const smallRel = resAssetFileName(key, smallLogical);
        const smallEntry = {
          data: encSmall,
          etag: makeEtag('smap-' + customName, encSmall),
          contentType: 'application/octet-stream',
          immutable: true,
        };
        staticRel.set(smallRel, smallEntry);
        staticRel.set(BUILD_DIR + smallRel, smallEntry);
        const brandSmapRel = resAssetFileName(key, `img/brand/m-bd-${customName}.webp`);
        staticRel.set(brandSmapRel, smallEntry);
        staticRel.set(BUILD_DIR + brandSmapRel, smallEntry);
        virtualLogicalSet.add(smallLogical);
      }

      const tiles = pack.meta.tiles || {};
      for (const [coordKey, range] of Object.entries(tiles)) {
        const logical = `data/map1/${customName}/${coordKey}.jpg`;
        const tileRel = resAssetFileName(key, logical);
        const rec = { pack, range, logical };
        tileLookup.set(tileRel, rec);
        tileLookup.set(BUILD_DIR + tileRel, rec);
        virtualLogicalSet.add(logical);
      }
    }

    // 4. Hỗ trợ thêm các đại lục ghép 2x2 dự phòng nếu không dùng .mappak
    for (const [megaName, def] of Object.entries(MEGA_MAP_DEFS)) {
      if (!Array.isArray(def.quads) || customPathNames.has(megaName)) continue;
      const vmapBuf = getMegaVmapBuffer(megaName, mapDir, customArtDir);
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

      const baseSmallRel = resAssetFileName(key, `smallmap/${def.quads[0]}.jpg`);
      const baseSmallFile = path.join(cdn, baseSmallRel);
      if (fs.existsSync(baseSmallFile)) {
        const { rounds, plain } = resenc.decrypt(key, fs.readFileSync(baseSmallFile));
        const plainSmallEntry = {
          data: plain,
          etag: makeEtag('smap-plain-' + megaName, plain),
          contentType: 'image/jpeg',
          immutable: true,
        };
        staticRel.set(`smallMap/${megaName}.jpg`, plainSmallEntry);
        staticRel.set(`smallmap/${megaName}.jpg`, plainSmallEntry);
        staticRel.set(`${BUILD_DIR}smallMap/${megaName}.jpg`, plainSmallEntry);
        staticRel.set(`img/brand/m-bd-${megaName}.webp`, plainSmallEntry);
        staticRel.set(`${BUILD_DIR}img/brand/m-bd-${megaName}.webp`, plainSmallEntry);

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
        const brandSmapRel = resAssetFileName(key, `img/brand/m-bd-${megaName}.webp`);
        staticRel.set(brandSmapRel, smallEntry);
        staticRel.set(BUILD_DIR + brandSmapRel, smallEntry);
        virtualLogicalSet.add(smallLogical);
      }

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

    let plain = null;
    let rounds = 20;
    if (spec.pack && spec.range) {
      plain = readPackSlice(spec.pack, spec.range);
    } else if (spec.srcRel) {
      const srcFile = path.join(cdn, spec.srcRel);
      if (!fs.existsSync(srcFile)) return null;
      const dec = resenc.decrypt(key, fs.readFileSync(srcFile));
      plain = dec.plain;
      rounds = dec.rounds;
    }
    if (!plain) return null;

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
  loadCustomMapPack,
  getMegaVmapBuffer,
  buildEnrichedWorldJson,
  createVirtualMapAssets,
};
