// Phase 30 — Kiểm toán 100% định nghĩa S240/S1442 & triệt tiêu lỗi 404 icon (ico_jpg / ico_big / .vres)
// cho vip-mall.json, pay-packages.json, world-events.json, flashshop.json, extra-sect-items.json,
// vip-gear.json, meridian.json, vng-events.json, instances.json, drop-rules.json, drop-tables.json
// và bảng rớt thần trang & Thần Binh Hồng Hoang cấp 220–500 (sect-balance.cjs / extra-maps.cjs).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const net = require('node:net');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

const { Writer } = require('../src/network/codec.cjs');
const wire = require('../src/data/item-def-wire.cjs');
const itemAssets = require('../src/data/items.cjs');
const createInventory = require('../src/gameplay/inventory.cjs');
const createFlashShop = require('../src/gameplay/flashshop.cjs');
const createVngEvents = require('../src/gameplay/vng-events.cjs');
const sectBalance = require('../src/combat/sect-balance.cjs');
const extraMaps = require('../src/gameplay/extra-maps.cjs');
const jianghuTreasure = require('../src/gameplay/jianghu-treasure.cjs');
const legendaryForge = require('../src/gameplay/legendary-forge.cjs');
const alchemyFurnace = require('../src/gameplay/alchemy-furnace.cjs');
const domainBosses = require('../src/gameplay/domain-bosses.cjs');
const bounty = require('../src/gameplay/bounty.cjs');
const resenc = require('../src/assets/resenc.cjs');
const { createVirtualMapAssets, resAssetFileName } = require('../src/world/virtual-map-assets.cjs');

const ROOT = path.resolve(__dirname, '../..');
const H5 = path.join(ROOT, 'client/cdn-mct.tepaylink.vn/h5');
const RES = require('../config/resources.json');

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
const JPG_MAGIC = Buffer.from([0xff, 0xd8, 0xff]);

function resePath(logical) {
  const h = crypto
    .createHash('sha256')
    .update(Buffer.from(RES.k, 'hex'))
    .update('n')
    .update(logical.toLowerCase())
    .digest()
    .subarray(0, 16)
    .toString('hex');
  return `rese/${RES.g}/${h.slice(0, 2)}/${h.slice(2)}.vres`;
}

function bufReader(buf) {
  let o = 0;
  return {
    u8: () => buf[o++],
    u16: () => { const v = buf.readUInt16BE(o); o += 2; return v; },
    u32: () => { const v = buf.readUInt32BE(o); o += 4; return v; },
    i32: () => { const v = buf.readInt32BE(o); o += 4; return v; },
    str: () => { const n = buf.readUInt16BE(o); o += 2; const s = buf.toString('utf8', o, o + n); o += n; return s; },
    left: () => buf.length - o,
  };
}

function collectAuditedItemIds() {
  const sources = new Map();
  const addId = (src, id) => {
    const n = Number(id);
    if (!Number.isInteger(n) || n <= 0) return;
    if (!sources.has(n)) sources.set(n, new Set());
    sources.get(n).add(src);
  };

  function walkJson(label, node, parentKey = '') {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const el of node) {
        if (Number.isInteger(el) && ['items', 'pool', 'ids', 'drops'].includes(parentKey) && el >= 1000) {
          addId(label, el);
        } else {
          walkJson(label, el, parentKey);
        }
      }
      return;
    }
    for (const [k, v] of Object.entries(node)) {
      if (['itemId', 'item', 'rewardId', 'tokenItem'].includes(k) && Number.isInteger(v) && v > 0) {
        addId(label, v);
      } else if (
        k === 'id' &&
        Number.isInteger(v) &&
        v >= 1000 &&
        ['items', 'rewards', 'drops', 'pool', 'gifts', 'bonusItems'].includes(parentKey) &&
        label !== 'vip-mall.json'
      ) {
        addId(label, v);
      } else {
        walkJson(label, v, k);
      }
    }
  }

  for (const file of [
    'vip-mall.json',
    'pay-packages.json',
    'world-events.json',
    'flashshop.json',
    'extra-sect-items.json',
    'original-items.json',
    'vip-gear.json',
    'meridian.json',
    'dantian.json',
    'jingjie.json',
    'vng-events.json',
    'instances.json',
    'drop-rules.json',
    'drop-tables.json',
  ]) {
    walkJson(file, require(`../data/${file}`));
  }

  const localShops = require('../data/local-shop-items.json');
  for (const arr of Object.values(localShops.scenes || {})) {
    for (const id of arr) addId('local-shop-items.json', id);
  }

  for (const it of jianghuTreasure.ITEMS) addId('jianghu-treasure.cjs', it.id);
  for (const it of legendaryForge.ITEMS) addId('legendary-forge.cjs', it.id);
  for (const it of alchemyFurnace.ITEMS) addId('alchemy-furnace.cjs', it.id);
  for (const it of domainBosses.ITEMS) addId('domain-bosses.cjs', it.id);
  for (const entry of domainBosses.CHEST_BONUS_POOLS) addId('domain-bosses:chestPool', entry.id);
  for (const it of bounty.ITEMS) addId('bounty.cjs', it.id);
  for (const offer of bounty.CHIVALRY_SHOP) {
    for (const it of offer.items) addId('bounty:chivalryShop', it.id);
  }
  for (const sc of [20301, 20316, 20327]) {
    for (const isBoss of [false, true]) {
      for (const seed of [0.05, 0.18, 0.28, 0.6]) {
        const drops = alchemyFurnace.rollMonsterDrops({ party: 1, level: 260 }, { level: 260, isBoss, maxHp: isBoss ? 5_000_000 : 120_000 }, sc, () => seed);
        for (const dr of drops) addId('alchemy-furnace:drops', dr.itemId);
      }
    }
  }
  for (const mLv of [180, 280, 360, 460]) {
    for (const sceneId of [20315, 20327, 20328]) {
      for (const seed of [0.01, 0.25, 0.5]) {
        const drops = legendaryForge.rollMonsterDrops({ party: 1, level: mLv }, { level: mLv, isBoss: true, maxHp: 6_000_000 }, sceneId, () => seed);
        for (const dr of drops) addId('legendary-forge:drops', dr.itemId);
      }
    }
  }

  // Lv 220–500 Divine Weapons & sect gear drop tables (sect-balance.cjs)
  for (const s of Object.values(sectBalance.SECT_BALANCE)) {
    addId('sect-balance:gear', s.weapon);
    addId('sect-balance:gear', s.armor);
  }
  for (const w of sectBalance.DIVINE_WEAPON_LIST) addId('sect-balance:divine', w.id);
  for (const m of sectBalance.HIGH_TIER_MATERIALS) addId('sect-balance:material', m.id);

  // Deterministically exercise rollHighTierGearDrops across all 6 sects & Lv 220..500 bands
  for (const party of [1, 2, 3, 4, 5, 6]) {
    for (const mLv of [220, 280, 320, 380, 450, 500]) {
      for (const isBoss of [false, true]) {
        for (const seed of [0.0, 0.12, 0.35, 0.57, 0.85]) {
          let idx = 0;
          const seq = [0.001, seed, 0.2, seed, 0.4];
          const drops = sectBalance.rollHighTierGearDrops(
            { party, level: mLv },
            { level: mLv, isBoss, maxHp: isBoss ? 5_000_000 : 120_000 },
            20326,
            () => seq[idx++ % seq.length],
          );
          for (const dr of drops) addId('rollHighTierGearDrops', dr.itemId);
        }
      }
    }
  }

  // Exercise secret-realm drops (Kiếm Mộ Độc Cô 20327 & Cửu U Long Mạch 20328)
  if (typeof extraMaps.rollSecretRealmDrops === 'function') {
    for (const sceneId of [20327, 20328]) {
      for (const party of [1, 2, 3, 4, 5, 6]) {
        for (const isBoss of [false, true]) {
          for (const seed of [0.01, 0.25, 0.55, 0.82]) {
            let idx = 0;
            const seq = [0.001, seed, 0.15, seed];
            const drops = extraMaps.rollSecretRealmDrops(
              { party, level: 460 },
              { level: 460, isBoss, maxHp: isBoss ? 8_000_000 : 300_000 },
              sceneId,
              () => seq[idx++ % seq.length],
            );
            for (const dr of drops) addId('rollSecretRealmDrops', dr.itemId);
          }
        }
      }
    }
  }

  return sources;
}

test('100% vật phẩm trong các bảng thương thành, gói nạp, sự kiện, thần binh 6 phái & rớt đồ Lv 220–500 có định nghĩa S240 hợp lệ và icon 0 lỗi 404', () => {
  const defById = new Map(createInventory.itemDefinitions.map((d) => [d.id, d]));
  const audited = collectAuditedItemIds();
  assert.ok(audited.size >= 250, `expected >= 250 unique audited items, got ${audited.size}`);

  const ids = [...audited.keys()].sort((a, b) => a - b);
  for (const id of ids) {
    const srcs = [...audited.get(id)].join(', ');
    const d = defById.get(id);
    assert.ok(d, `Vật phẩm #${id} (${srcs}) thiếu định nghĩa trong inventory.cjs.itemDefinitions`);
    assert.ok(typeof d.name === 'string' && d.name.trim().length > 0, `Vật phẩm #${id} thiếu tên`);
    const small = itemAssets.resolveIconSmall(d);
    const big = itemAssets.resolveIconBig(d);
    assert.equal(
      fs.existsSync(path.join(H5, `res/data/ico_jpg/icon_${small}.jpg`)),
      true,
      `#${id} (${d.name}) thiếu icon nhỏ icon_${small}.jpg (${srcs})`,
    );
    assert.equal(
      fs.existsSync(path.join(H5, `res/data/ico_big/ico${big}.png`)),
      true,
      `#${id} (${d.name}) thiếu icon lớn ico${big}.png (${srcs})`,
    );
  }

  // Kiểm tra .vres ngoại trang (mid<model>.tse) cho toàn bộ thần binh & trang bị mở rộng 6 phái + VIP Chí Tôn
  for (const row of [
    ...require('../data/extra-sect-items.json').items,
    ...require('../data/vip-gear.json').items,
  ]) {
    if (row.model) {
      const rel = resePath(`data/avatar/clothes/mid${row.model}.tse`);
      assert.equal(
        fs.existsSync(path.join(H5, rel)),
        true,
        `#${row.id} (${row.name}) thiếu model ngoại trang .vres ${rel}`,
      );
    }
  }

  // Round-trip toàn bộ danh mục 4.600+ vật phẩm qua C1663 -> S240 (+ S1442) theo lô 60 ID
  const packets = [];
  const inv = createInventory({
    send: (_, id, fn) => { const w = new Writer(); fn(w); packets.push({ id, b: w.bytes() }); },
    save() {},
  });
  const allIds = createInventory.itemDefinitions.map((d) => d.id);
  for (let i = 0; i < allIds.length; i += 60) {
    packets.length = 0;
    const slice = allIds.slice(i, i + 60);
    inv.handle({ role: {} }, 1663, wire.defAsk(slice));
    const s240 = packets.find((p) => p.id === 240);
    assert.ok(s240, `thiếu gói S240 cho lô ${i}`);
    const parsed = wire.parseDefs(s240.b);
    assert.equal(parsed.length, slice.length);
    for (const row of parsed) {
      assert.equal(
        fs.existsSync(path.join(H5, `res/data/ico_jpg/icon_${row.icon}.jpg`)),
        true,
        `S240 wire #${row.id} phát icon nhỏ 404: icon_${row.icon}.jpg`,
      );
      assert.equal(
        fs.existsSync(path.join(H5, `res/data/ico_big/ico${row.iconBig}.png`)),
        true,
        `S240 wire #${row.id} phát icon lớn 404: ico${row.iconBig}.png`,
      );
    }
  }
});

test('Thương Thành (S851/S853), Trân Phẩm Giờ Vàng (S2850) & Sự Kiện VNG (S1263) chỉ phát iconBig có thật trên đĩa và tự đẩy S240 trước', () => {
  const packets = [];
  const inv = createInventory({
    send: (_, id, fn) => { const w = new Writer(); fn(w); packets.push({ id, b: w.bytes() }); },
    save() {},
    vipMall: require('../data/vip-mall.json'),
  });
  const ws = { ready: true, role: { id: 77, level: 260, party: 5, wallet: { gold: 50000, locked: 50000 } } };
  inv.init(ws.role);

  for (const tab of [1, 4, 5, 7]) {
    packets.length = 0;
    inv.handle(ws, 840, new Writer().u8(tab).u32(0).bytes());
    const s851 = packets.find((p) => p.id === 851);
    assert.ok(s851, `S851 tab ${tab}`);
    const r = bufReader(s851.b);
    assert.equal(r.u8(), tab);
    r.u32();
    r.u8();
    const n = r.u16();
    assert.ok(n > 0);
    for (let i = 0; i < n; i++) {
      const rowId = r.i32();
      const itemId = r.i32();
      r.i32(); r.i32(); r.u8(); r.u8();
      const name = r.str();
      const iconBig = r.i32();
      r.str(); r.str();
      assert.equal(
        fs.existsSync(path.join(H5, `res/data/ico_big/ico${iconBig}.png`)),
        true,
        `S851 tab ${tab} row ${rowId} (#${itemId} ${name}) phát iconBig 404: ico${iconBig}.png`,
      );
    }
    assert.equal(r.left(), 0);
  }

  // Kiểm tra C842 -> S853 quote cho các vật phẩm từng thiếu ico_big (101999, 103999, 118701, 9736, 1213)
  for (const itemId of [101999, 103999, 118701, 9736, 1213]) {
    packets.length = 0;
    inv.handle(ws, 842, new Writer().i32(itemId).u8(1).bytes());
    const s853 = packets.find((p) => p.id === 853);
    assert.ok(s853, `S853 quote cho #${itemId}`);
    const r = bufReader(s853.b);
    r.i32(); r.i32(); r.i32(); r.i32(); r.u8(); r.str();
    const iconBig = r.i32();
    assert.equal(
      fs.existsSync(path.join(H5, `res/data/ico_big/ico${iconBig}.png`)),
      true,
      `S853 #${itemId} phát iconBig 404: ico${iconBig}.png`,
    );
  }

  // Kiểm tra Trân Phẩm Giờ Vàng (C2840 -> S2850) + heldDefs
  let prepushed = [];
  packets.length = 0;
  const flash = createFlashShop({
    send: (_, id, fn) => { const w = new Writer(); fn(w); packets.push({ id, b: w.bytes() }); },
    heldDefs: (_, ids) => { prepushed = ids; },
    grant: () => true,
  });
  flash.handle(ws, 2840, Buffer.alloc(0));
  assert.ok(prepushed.length >= 24, 'flashshop tự đồng bộ heldDefs trước khi phát S2850');
  const s2850 = packets.find((p) => p.id === 2850);
  assert.ok(s2850, 'S2850 list');
  const rf = bufReader(s2850.b);
  rf.u32();
  const fn = rf.u16();
  assert.ok(fn >= 24);
  for (let i = 0; i < fn; i++) {
    const rowId = rf.i32();
    const itemId = rf.i32();
    const name = rf.str();
    const iconBig = rf.i32();
    rf.u8(); rf.i32(); rf.i32(); rf.i32(); rf.i32(); rf.i32(); rf.i32(); rf.u8(); rf.i32(); rf.i32(); rf.i32();
    assert.equal(
      fs.existsSync(path.join(H5, `res/data/ico_big/ico${iconBig}.png`)),
      true,
      `S2850 row ${rowId} (#${itemId} ${name}) phát iconBig 404: ico${iconBig}.png`,
    );
  }

  // Kiểm tra Kỳ Trân Bảo Các Event #26 (C1243 -> S1263 GiftQuote) trong vng-events.cjs
  const vng = createVngEvents({
    send: (_, id, fn) => { const w = new Writer(); fn(w); packets.push({ id, b: w.bytes() }); },
    grant: () => true,
  });
  for (const itemId of [101999, 103999, 118701, 9736, 1213]) {
    packets.length = 0;
    vng.handle(ws, 1243, new Writer().i32(26).i32(itemId).bytes());
    const s1263 = packets.find((p) => p.id === 1263);
    if (!s1263) continue;
    const rq = bufReader(s1263.b);
    rq.i32(); rq.i32(); rq.i32(); rq.u8(); rq.str();
    const iconBig = rq.i32();
    assert.equal(
      fs.existsSync(path.join(H5, `res/data/ico_big/ico${iconBig}.png`)),
      true,
      `S1263 Event 26 #${itemId} phát iconBig 404: ico${iconBig}.png`,
    );
  }
});

function getFreePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
    s.on('error', reject);
  });
}

test('virtual-map-assets.cjs và máy chủ HTTP OFFLINE=1 phục vụ 200 OK PNG/JPEG cho toàn bộ alias Động Tiêu 5165..5171 & icon thiếu', async () => {
  const vma = createVirtualMapAssets({
    cdn: H5,
    resKey: RES,
    scenes: new Map(),
    extraMapSpecs: [],
  });

  // 7 Động Tiêu (5165..5171 -> 5172..5178) + các mã icon nhỏ từng bị gọi sang ico_big
  for (const id of [5165, 5166, 5167, 5168, 5169, 5170, 5171, 3138, 3312, 3910, 3929, 4000, 4003, 4740, 4742, 7278]) {
    const rel = `res/data/ico_big/ico${id}.png`;
    const hit = vma.serve(rel, '/' + rel);
    assert.ok(hit && hit.data.length > 200, `thiếu virtual alias cho ${rel}`);
    assert.equal(hit.contentType, 'image/png');
    assert.deepEqual(hit.data.subarray(0, 4), PNG_MAGIC, `${rel} phải là PNG thật`);

    for (const logical of [rel, `data/ico_big/ico${id}.png`]) {
      const vresRel = resAssetFileName(vma.key, logical);
      const vresHit = vma.serve(vresRel, null);
      assert.ok(vresHit && vresHit.data.length > 200, `thiếu .vres alias cho ${logical}`);
      const dec = resenc.decrypt(vma.key, vresHit.data);
      assert.deepEqual(dec.plain.subarray(0, 4), PNG_MAGIC, `.vres ${logical} giải mã ra PNG hợp lệ`);
    }
  }

  for (const smallId of [0, 5567]) {
    const rel = `res/data/ico_jpg/icon_${smallId}.jpg`;
    const hit = vma.serve(rel, '/' + rel);
    assert.ok(hit && hit.data.length > 200, `thiếu virtual small icon alias cho ${rel}`);
    assert.equal(hit.contentType, 'image/jpeg');
    assert.deepEqual(hit.data.subarray(0, 3), JPG_MAGIC);
  }

  // Kiểm thử HTTP E2E với OFFLINE=1: đảm bảo 0 lỗi 404 trên đường dẫn /cdn/res/data/ico_big/...
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlcm-p30-'));
  const port = await getFreePort();
  const child = spawn(process.execPath, ['server/index.cjs'], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      DATA_DIR: tmpDir,
      ADMIN_LOCAL: '1',
      OPEN_LOGIN: '1',
      ENABLE_CLONE_BOTS: '0',
      MYSQL_URL: '',
      REDIS_URL: '',
      OFFLINE: '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    for (let i = 0; i < 60; i++) {
      try {
        const r = await fetch(`http://127.0.0.1:${port}/healthz`);
        if (r.ok) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 120));
    }

    for (const [urlPath, magic] of [
      ['/cdn/res/data/ico_big/ico5167.png', PNG_MAGIC],
      ['/cdn/res/data/ico_big/ico5171.png', PNG_MAGIC],
      ['/cdn/res/data/ico_big/ico3138.png', PNG_MAGIC],
      ['/cdn/res/data/ico_big/ico3912.png', PNG_MAGIC],
      ['/cdn/res/data/ico_big/ico2878.png', PNG_MAGIC],
      ['/cdn/res/data/ico_jpg/icon_5567.jpg', JPG_MAGIC],
    ]) {
      const res = await fetch(`http://127.0.0.1:${port}${urlPath}`);
      assert.equal(res.status, 200, `HTTP 200 OK cho ${urlPath}`);
      const buf = Buffer.from(await res.arrayBuffer());
      assert.deepEqual(buf.subarray(0, magic.length), magic, `magic header hợp lệ cho ${urlPath}`);
    }
  } finally {
    if (child.exitCode === null) {
      const exited = once(child, 'exit');
      child.kill();
      await exited;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
