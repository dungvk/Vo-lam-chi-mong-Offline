// Private dungeon copies (phó bản) with Multi-Floor Heroic (Anh Hùng) & Primordial (Hồng Hoang)
// difficulty scaling (Lv 120–500). Protocol read out of the client's `instance` module (main.js,
// build 7c1bebf98598): opcode tables `qo` (C→S) and `bo` (S→C), readers CU/EU/SU/LU.
//   C650 List    i32 npcId                                  → S670 List (+ trailing `mucs` tiers!)
//   C651 Enter   i32 npcId, i32 mapId, u8 mode (1 thường, 3 Phó Bản Lệnh), u8 muc (0 Thường, 1 Anh Hùng, 2 Hồng Hoang)
//   C652 Reply   i32 askId, u8 1 đồng ý / 2 từ chối
//   C654 Portal  i16 x, i16 y   (sent by the client next to a port announced in S678 without flag 2)
//   C656 Leave   (empty)        (HUD "Rời phó bản" button)
//   S670 List    i32 npcId, u8 n × {i32 id, i32 mapId, str name, str tag, u32 tagColor, u16 levelMin,
//                u16 levelMax, u8 team, u8 rewardGrade, u16 entered, u16 max, u8 lenh, u8 flags
//                (1 vào được, 2 đã mở), str openTime, str des, u8 n × {i32 id, i32 count, str name}},
//                then u8 m (tier count), then n × m × {str name, u16 minLevel, u16 rewardPct}
//   S671 Ask     i32 id, str name, u16 levelMin, u8 rewardGrade, u8 seconds, i32 leader, u8 head,
//                str guild, u16 max, u8 n × {i32 id, str name, u16 level, u8 party, u8 status}
//   S672 Status  i32 roleId, u8 status (1 đồng ý, 2 từ chối, 3 chưa trả lời)
//   S673 Countdown i32 askId, u8 seconds      S674 Fail str
//   S675 State   i32 id (0 = rời phó bản), str name, i32 elapsedMs, i32 lifeMs, u8 flags (1 dừng giờ,
//                4 đếm BOSS), u16 round, u16 rounds, i32 killed, i32 total, str goal, str hint
//   S678 Ports   i32 sceneId, u8 n × {i32 id, i16 x, i16 y, str name, u8 flags (1 mở, 2 không tự vào)}
// The NPC menu (S320, chunk-2VQ6R7QO `pe`) carries function 16 (`vU`), which opens the list panel.
// The protocol scene id never changes; each copy is a world place key `<scene>#<run>` (world.cjs).
// Catalog and every number in it: server/data/instances.json (local rules are marked there).
const catalog = require('../../data/instances.json');
const OP = { list: 650, enter: 651, reply: 652, portal: 654, leave: 656, talk: 300, portalCore: 10051, travel: 2041 };
const S = { menu: 320, list: 670, ask: 671, status: 672, countdown: 673, fail: 674, state: 675, ports: 678, notice: 112 };
const MODE_LENH = 3, GUARDS = new Set([2456, 2457]);
const DEFAULT_TIERS = Object.freeze([
  { level: 0, key: 'thuong', aliases: ['0', 'thuong', 'so', 'normal'], name: 'Thường', minLevel: 0, rewardPct: 100, expMult: 1, copperMult: 1, zhenqi: 0, locked: 0 },
  { level: 1, key: 'anhhung', aliases: ['1', 'anhhung', 'ah', 'hero', 'heroic'], name: 'Anh Hùng', minLevel: 120, levelBand: [120, 320], rewardPct: 300, expMult: 18, copperMult: 12, zhenqi: 18000, locked: 180 },
  { level: 2, key: 'honghoang', aliases: ['2', 'honghoang', 'hh', 'thanthoai', 'primordial'], name: 'Hồng Hoang', minLevel: 180, levelBand: [220, 500], rewardPct: 600, expMult: 45, copperMult: 28, zhenqi: 55000, locked: 480 },
]);

function effectivePlayerLevel(r) {
  const lv = Math.max(1, Number(r?.level) || 1);
  const reinc = Math.max(0, Number(r?.reincarnation) || 0);
  const asc = Math.max(0, Number(r?.ascension) || 0);
  return lv + reinc * 16 + asc * 42;
}

function normalizeToken(raw) {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

// Per-kill bonus drops inside Anh Hùng (tier 1) & Hồng Hoang (tier 2) dungeons:
// drops Mảnh Thần Thiết (912101), Đá Ám Khí (9105), Bia Thần Kỳ (9107), Đá Tăng Tốc-Tiêu (9141),
// Đá Mở Khóa Ám Khí (9654), Nguyên liệu cao cấp (9298) & Bảo Thạch Cấp 6–10 (6601, 6701, 6704, 6801).
function rollMonsterDrops(_role, monster, _sceneId = 0, random = Math.random) {
  const tier = Number(monster?.dungeonTier) || 0;
  if (tier <= 0) return [];
  const boss = !!monster?.isBoss;
  const out = [];

  if (tier === 1) {
    if (boss) {
      out.push({ itemId: 912101, count: 1 + Math.floor(random() * 2), quality: 4, rare: true, category: 'material' });
      out.push({ itemId: 912401, count: 1, quality: 5, rare: true, category: 'material' });
      out.push({ itemId: 9105, count: 2 + Math.floor(random() * 3), quality: 3, rare: false, category: 'material' });
      out.push({ itemId: random() < 0.5 ? 6601 : 6701, count: 1, quality: 4, rare: true, category: 'material' });
    } else if (random() < 0.24) {
      const pick = random();
      if (pick < 0.38) out.push({ itemId: 9105, count: 1 + Math.floor(random() * 2), quality: 3, rare: false, category: 'material' });
      else if (pick < 0.66) out.push({ itemId: 912101, count: 1, quality: 4, rare: true, category: 'material' });
      else if (pick < 0.78) out.push({ itemId: 912401, count: 1, quality: 5, rare: true, category: 'material' });
      else if (pick < 0.90) out.push({ itemId: 9141, count: 1, quality: 3, rare: false, category: 'material' });
      else out.push({ itemId: 6601, count: 1, quality: 4, rare: true, category: 'material' });
    }
    return out;
  }

  // Tier 2: Hồng Hoang (Lv 220–500)
  if (boss) {
    out.push({ itemId: 912101, count: 2 + Math.floor(random() * 3), quality: 5, rare: true, category: 'material' });
    out.push({ itemId: 912401, count: 2 + Math.floor(random() * 2), quality: 5, rare: true, category: 'material' });
    out.push({ itemId: 9105, count: 4 + Math.floor(random() * 4), quality: 4, rare: true, category: 'material' });
    out.push({ itemId: random() < 0.45 ? 6801 : (random() < 0.5 ? 6701 : 6704), count: 1, quality: 5, rare: true, category: 'material' });
    if (random() < 0.45) {
      out.push({ itemId: 912402, count: 1, quality: 5, rare: true, category: 'material' });
    }
    if (random() < 0.35) {
      out.push({ itemId: 912403, count: 1, quality: 6, rare: true, category: 'material' });
    }
    if (random() < 0.5) {
      out.push({ itemId: 9654, count: 1, quality: 5, rare: true, category: 'material' });
    }
  } else if (random() < 0.30) {
    const pick = random();
    if (pick < 0.32) out.push({ itemId: 912101, count: 1 + Math.floor(random() * 2), quality: 4, rare: true, category: 'material' });
    else if (pick < 0.46) out.push({ itemId: 912401, count: 1, quality: 5, rare: true, category: 'material' });
    else if (pick < 0.72) out.push({ itemId: 9105, count: 2 + Math.floor(random() * 2), quality: 3, rare: false, category: 'material' });
    else if (pick < 0.86) out.push({ itemId: random() < 0.5 ? 9107 : 9298, count: 1, quality: 4, rare: true, category: 'material' });
    else out.push({ itemId: random() < 0.35 ? 6801 : 6701, count: 1, quality: 5, rare: true, category: 'material' });
  }
  return out;
}

function createInstances({ send, clients, save, world, scenes, collision, team = () => null,
  actors = () => null, drop = () => {}, reward = () => 0, onClear = () => {}, stop = () => {}, alive = () => true,
  inventory = null, mail = null, syncRole = () => {},
  data = catalog, now = () => Date.now() }) {
  // Only offer dungeons whose every floor scene is actually loaded, so a chain that lives in an
  // optional scene layer (e.g. Tàng Kinh Các, build 29ee050459b0) is dropped cleanly when absent.
  const npc = data.npc, defs = data.dungeons.filter(d => d.floors.every(f => scenes.has(f)));
  const tiers = (Array.isArray(data.difficulties) && data.difficulties.length ? data.difficulties : DEFAULT_TIERS)
    .slice()
    .sort((a, b) => a.level - b.level);
  const tierByLevel = new Map(tiers.map(t => [t.level, t]));
  const lenhItemId = Number(data.lenhItemId) || 1207;
  const lenhDailyMax = Number(data.lenhDailyMax) || 1;
  const byMap = new Map(defs.map(d => [d.floors[0], d]));
  const floorScenes = new Set(defs.flatMap(d => d.floors));
  const runs = new Map(), asks = new Map();
  let nextRun = 1, nextAsk = 1, swept = 0;
  const notice = (ws, text) => send(ws, S.notice, w => w.u8(1).str(text));
  const fail = (ws, text) => send(ws, S.fail, w => w.str(text));
  const online = id => [...clients].find(p => p.readyState === 1 && p.role?.id === id);
  const near = (r, x, y, n) => Math.max(Math.abs(r.x - x), Math.abs(r.y - y)) <= n;
  const day = () => { const d = new Date(now()); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };

  function dailyState(r) {
    // The client: "Số lượng tiêu hao sẽ bắt đầu tính lại vào 24:00" — counts reset at local midnight.
    if (r.instanceDaily?.day !== day()) r.instanceDaily = { day: day(), counts: {}, lenh: {} };
    r.instanceDaily.counts ||= {};
    r.instanceDaily.lenh ||= {};
    return r.instanceDaily;
  }
  const daily = r => dailyState(r).counts;
  const lenhDaily = r => dailyState(r).lenh;

  function canUnlockTier(r, def, tier) {
    const lv = Number(r?.level) || 1;
    if (lv < (def?.levelMin || 1)) return false;
    if (!tier || tier.level <= 0) return true;
    if (tier.level === 1) return lv >= (tier.minLevel || 120) || (r?.reincarnation || 0) >= 1 || (r?.ascension || 0) >= 1;
    return lv >= (tier.minLevel || 180) || (r?.reincarnation || 0) >= 3 || (r?.ascension || 0) >= 1;
  }

  function bestTierFor(r, def) {
    let picked = tiers[0];
    for (const t of tiers) if (canUnlockTier(r, def, t)) picked = t;
    return picked;
  }

  function resolveTierQuery(raw) {
    if (raw === undefined || raw === null || raw === '') return null;
    if (typeof raw === 'number' && tierByLevel.has(raw)) return tierByLevel.get(raw);
    const q = normalizeToken(raw);
    if (!q) return null;
    return tiers.find(t => String(t.level) === q || t.key === q || (t.aliases || []).includes(q) || normalizeToken(t.name) === q) || null;
  }

  function resolveDungeonQuery(raw) {
    const q = normalizeToken(raw);
    if (!q) return null;
    return (
      defs.find(d => String(d.id) === q || d.code === q || (d.aliases || []).includes(q)) ||
      defs.find(d => normalizeToken(d.name).includes(q)) ||
      null
    );
  }

  function bagCount(r, itemId) {
    return (r?.inventory?.slots || [])
      .filter(it => (it.slot || 0) >= 100 && it.id === itemId)
      .reduce((s, it) => s + (it.count || 0), 0);
  }

  function consumeBagItem(r, itemId, need = 1) {
    if (bagCount(r, itemId) < need) return false;
    let left = need;
    for (const it of r.inventory?.slots || []) {
      if ((it.slot || 0) >= 100 && it.id === itemId && left > 0) {
        const take = Math.min(left, it.count || 0);
        it.count -= take;
        left -= take;
      }
    }
    if (r.inventory) r.inventory.slots = r.inventory.slots.filter(it => (it.count || 0) > 0);
    return true;
  }

  function deliverRewardItems(ws, items, mailTitle, mailBody) {
    if (!items.length) return { bagged: 0, mailed: 0 };
    const r = ws.role;
    const overflow = [];
    let bagged = 0;
    for (const it of items) {
      if (!(it.count > 0)) continue;
      if (inventory?.grant && inventory.grant(r, it.id, it.count)) {
        bagged += it.count;
      } else {
        overflow.push({ id: it.id, count: it.count, bind: true });
      }
    }
    if (overflow.length && mail?.deliver) {
      mail.deliver(r, {
        from: 'Truyền Tống Phó Bản',
        title: mailTitle,
        body: mailBody,
        items: overflow,
      });
    }
    return { bagged, mailed: overflow.reduce((s, x) => s + x.count, 0) };
  }

  function walkable(sceneId, origin, avoid, min) {
    const grid = collision?.maps?.get(sceneId), scene = scenes.get(sceneId);
    if (!grid || !scene) return { x: origin.x, y: origin.y };
    for (let radius = 0; radius <= 30; radius++)
      for (let dx = -radius; dx <= radius; dx++) for (let dy = -radius; dy <= radius; dy++) {
        const x = origin.x + dx, y = origin.y + dy;
        if (x < 0 || y < 0 || x >= scene.w || y >= scene.h || grid.solid(x, y)) continue;
        if (avoid.some(p => near({ x, y }, p.x, p.y, min - 1))) continue;
        return { x, y };
      }
    return { x: origin.x, y: origin.y };
  }
  const exits = (def, sceneId) => (scenes.get(sceneId)?.trans || []).filter(t => !def.floors.includes(t.target));
  // The closed gate to the next floor for floor index `i`. `nexts` (one [x,y] per floor, null on the
  // last) wins over a single uniform `next`; both are the enable:false next-floor portals from
  // volamcm/scenes.json. Thiên Quan uses a uniform next; Doanh Trại/Tàng Kinh Các vary by floor.
  const nextAt = (def, i) => def.nexts ? (Array.isArray(def.nexts[i]) ? { x: def.nexts[i][0], y: def.nexts[i][1] } : null) : (def.next || null);
  // Players arrive two tiles clear of the floor's portals, next to the way out.
  function arrival(def, sceneId, nextPoint) {
    const portals = [...(scenes.get(sceneId)?.trans || []), ...(nextPoint ? [nextPoint] : [])];
    const scene = scenes.get(sceneId), origin = exits(def, sceneId)[0] || { x: Math.floor((scene?.w || 2) / 2), y: Math.floor((scene?.h || 2) / 2) };
    return walkable(sceneId, origin, portals, 2);
  }
  const npcHome = () => ({ scene: npc.scene, ...walkable(npc.scene, scenes.get(npc.scene)?.npcs?.find(n => n.id === npc.id) || { x: 0, y: 0 }, [], 0) });

  // ── Borrowed floors (LOCAL rule, see `floorMonsters` in instances.json) ──────────────────────────
  const borrowSpecs = new Map();
  for (const d of defs) for (const [scene, spec] of Object.entries(d.floorMonsters || {}))
    if (spec?.source === 'local-borrowed' && d.floors.includes(Number(scene))) borrowSpecs.set(Number(scene), { def: d, spec });
  const walkCache = new Map(), borrowCache = new Map();
  function walkArea(sceneId) {
    if (!walkCache.has(sceneId)) {
      const g = collision?.maps?.get(sceneId); let n = 0;
      if (g) for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (!g.solid(x, y)) n++;
      walkCache.set(sceneId, n);
    }
    return walkCache.get(sceneId);
  }
  const rampOf = def => { const r = def.ramp !== undefined ? def.ramp : data.borrowRamp; return r && typeof r === 'object' ? r : null; };
  function mixOf(rows) {
    const mix = new Map();
    for (const r of rows) {
      if (!r.cfgId || GUARDS.has(r.cfgId) || !r.model || !(r.maxHp > 0)) continue;
      const key = [r.cfgId, r.name, r.model, r.level, r.maxHp].join('|');
      if (mix.has(key)) mix.get(key).count++;
      else mix.set(key, { row: { cfgId: r.cfgId, name: r.name, model: r.model, level: r.level ?? 0, maxHp: r.maxHp, direction: 0 }, count: 1 });
    }
    return [...mix.values()];
  }
  function lineage(sceneId, seen = new Set()) {
    const entry = borrowSpecs.get(sceneId);
    if (!entry || seen.has(sceneId)) return null;
    seen.add(sceneId);
    const { def, spec } = entry, from = Number(spec.from);
    let base;
    if (borrowSpecs.has(from)) base = lineage(from, seen);
    else {
      const grid = collision?.maps?.get(from);
      base = grid ? { mix: mixOf(require('./monsters.cjs').spawns(from, grid)), steps: 0, root: from } : null;
    }
    if (!base?.mix.length || !walkArea(sceneId) || !walkArea(from)) return null;
    const i = def.floors.indexOf(sceneId), j = def.floors.indexOf(from);
    const area = data.borrowArea || {}, ratio = walkArea(sceneId) / walkArea(from);
    const scale = Math.min(area.maxScale ?? 2, Math.max(area.minScale ?? 0.5, ratio));
    return { mix: base.mix.map(m => ({ row: m.row, count: Math.max(1, Math.round(m.count * scale)) })),
      steps: base.steps + (j >= 0 && j < i ? i - j : 0), root: base.root, from };
  }
  function borrowGround(def, sceneId) {
    const grid = collision.maps.get(sceneId), scene = scenes.get(sceneId), index = def.floors.indexOf(sceneId);
    const next = nextAt(def, index), entry = arrival(def, sceneId, next);
    const anchors = [...(scene.trans || []), ...(scene.npcs || []), ...(next ? [next] : [])];
    if (grid.solid(entry.x, entry.y)) return [];
    const queue = [entry], seen = new Set([entry.y * grid.w + entry.x]), result = [];
    for (let k = 0; k < queue.length; k++) {
      const p = queue[k];
      if (p.x > 2 && p.y > 2 && p.x < grid.w - 3 && p.y < grid.h - 3 && !near(p, entry.x, entry.y, 7)
        && !anchors.some(t => near(p, t.x, t.y, 4))) result.push(p);
      for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
        const x = p.x + dx, y = p.y + dy, key = y * grid.w + x;
        if (!seen.has(key) && grid.canStep(p.x, p.y, x, y)) { seen.add(key); queue.push({ x, y }); }
      }
    }
    return result;
  }
  function borrowRows(sceneId) {
    const entry = borrowSpecs.get(sceneId), info = entry && lineage(sceneId);
    if (!info || !collision?.maps?.get(sceneId) || !scenes.get(sceneId)) return null;
    const ramp = rampOf(entry.def), n = ramp ? Math.min(info.steps, ramp.maxFloors ?? Infinity) : 0;
    const rewards = require('./monsters.cjs').rewards;
    const wanted = info.mix.map(m => ({
      row: { ...m.row, level: m.row.level > 0 ? m.row.level + Math.round((ramp?.levelsPerFloor || 0) * n) : m.row.level,
        maxHp: Math.round(m.row.maxHp * (1 + (ramp?.hpPerFloor || 0) * n)) },
      count: m.count + Math.round((ramp?.countPerFloor || 0) * n) }));
    const positions = borrowGround(entry.def, sceneId), totalWanted = wanted.reduce((s, m) => s + m.count, 0), result = [];
    if (!positions.length) return null;
    let step = Math.max(1, Math.floor(positions.length / Math.max(1, totalWanted)));
    const gcd = (a, b) => b ? gcd(b, a % b) : a;
    while (gcd(step, positions.length) !== 1) step++;
    let cursor = 0;
    for (const m of wanted) {
      let missing = m.count;
      for (let attempts = 0; missing > 0 && attempts < positions.length; attempts++) {
        const p = positions[(cursor++ * step) % positions.length];
        if (result.some(r => near(r, p.x, p.y, 2))) continue;
        result.push(rewards({ ...m.row, x: p.x, y: p.y, id: 10000000 + sceneId * 1000 + result.length,
          placement: 'local-borrowed', borrowedFrom: info.from, borrowedRoot: info.root, rampSteps: n }));
        missing--;
      }
    }
    return result.length ? result : null;
  }
  // Fresh rows for one copy of a borrowed floor, or null when the floor keeps its verified spawns.
  function spawns(sceneId) {
    if (!borrowSpecs.has(sceneId)) return null;
    if (!borrowCache.has(sceneId)) borrowCache.set(sceneId, borrowRows(sceneId));
    return borrowCache.get(sceneId)?.map(r => ({ ...r })) || null;
  }

  // Scales monsters on a dungeon floor for Anh Hùng (Lv 120–320) & Hồng Hoang (Lv 220–500) runs,
  // while leaving Thường (muc === 0) 100% unaltered.
  function spawnsForPlace(placeKey, sceneId, fallbackSpawnsFn = null) {
    const base = spawns(sceneId) || (typeof fallbackSpawnsFn === 'function' ? fallbackSpawnsFn(sceneId) : null);
    if (!base || typeof placeKey !== 'string' || !placeKey.includes('#')) return base;
    const run = runs.get(Number(placeKey.split('#')[1]));
    if (!run || !run.tier || run.tier.level <= 0) return base;

    const tier = run.tier;
    const floorIdx = Math.max(0, run.def.floors.indexOf(sceneId));
    const totalFloors = Math.max(1, run.def.floors.length);
    const progress = totalFloors > 1 ? floorIdx / (totalFloors - 1) : 1;
    const [bandMin, bandMax] = tier.levelBand || (tier.level === 2 ? [220, 500] : [120, 320]);
    const span = tier.level === 2 ? 60 : 40;
    const anchor = Math.min(bandMax - span, Math.max(bandMin, run.scaleLevel || bandMin));
    const targetLv = Math.min(bandMax, Math.max(bandMin, Math.round(anchor + progress * span)));
    const combatRows = base.filter(r => r.cfgId && !GUARDS.has(r.cfgId));
    const singleBossFloor = combatRows.length <= 2;

    return base.map((row, idx) => {
      if (!row.cfgId || GUARDS.has(row.cfgId)) return { ...row };
      const isFloorBoss = singleBossFloor || (floorIdx === totalFloors - 1 && idx === combatRows.length - 1);
      const mobLv = isFloorBoss ? Math.min(bandMax, targetLv + (tier.level === 2 ? 8 : 5)) : targetLv;
      const baseHp = tier.level === 2
        ? Math.round((48000 + mobLv * 520) * (1 + floorIdx * 0.08) * (isFloorBoss ? 2.6 : 1))
        : Math.round((16000 + mobLv * 280) * (1 + floorIdx * 0.06) * (isFloorBoss ? 2.2 : 1));
      const maxHp = Math.max(Math.round((row.maxHp || 1000) * (tier.level === 2 ? 4.2 : 2.2)), baseHp);
      const exp = tier.level === 2
        ? Math.max(Math.round((row.exp || 500) * 8), Math.round((42000 + mobLv * 1100) * (1 + floorIdx * 0.07) * (isFloorBoss ? 2.5 : 1)))
        : Math.max(Math.round((row.exp || 500) * 3.5), Math.round((12000 + mobLv * 420) * (1 + floorIdx * 0.05) * (isFloorBoss ? 2.0 : 1)));
      const copper = tier.level === 2
        ? Math.max(Math.round((row.copper || 100) * 6), Math.round((6500 + mobLv * 170) * (isFloorBoss ? 2.2 : 1)))
        : Math.max(Math.round((row.copper || 100) * 3), Math.round((2200 + mobLv * 80) * (isFloorBoss ? 1.8 : 1)));
      return {
        ...row,
        name: `[${tier.name}] ${row.name}`,
        level: mobLv,
        maxHp,
        exp,
        copper,
        zhenqiBonus: tier.level === 2 ? (isFloorBoss ? 3200 : 650) : (isFloorBoss ? 1200 : 240),
        lockedBonus: tier.level === 2 ? (isFloorBoss ? 45 : 8) : (isFloorBoss ? 18 : 3),
        isBoss: isFloorBoss,
        dungeonTier: tier.level,
      };
    });
  }

  function warp(ws, scene, point, place) {
    stop(ws);
    if (ws.entity) world.remove(ws.entity);
    ws.entity = null; ws.itemShop = null; ws.place = place; ws.placeAnnounced = false;
    Object.assign(ws.role, { scene, x: point.x, y: point.y });
    ws.ready = false;
    send(ws, 102, w => w.i32(scene).i16(point.x).i16(point.y).u8(0));
    save();
  }
  function floor(run, index) {
    let f = run.floors[index];
    if (!f) {
      const scene = run.def.floors[index];
      f = run.floors[index] = { index, scene, place: { scene, key: `${scene}#${run.id}`, run: run.id, floor: index }, total: null, killed: 0, cleared: false };
    }
    return f;
  }
  function total(f) {
    if (f.total === null) {
      const list = actors(f.place.key);
      if (!list) return 0;
      f.total = [...list.values()].filter(d => d.cfgId && !GUARDS.has(d.cfgId)).length;
      if (!f.total) f.cleared = true;
    }
    return f.total;
  }
  function state(ws) {
    const run = runs.get(ws.place?.run);
    if (!run) { send(ws, S.state, w => w.i32(0)); return; }
    const f = floor(run, ws.place.floor), last = f.index === run.def.floors.length - 1;
    const goal = run.done ? 'Đã vượt ải! Ra cổng để rời phó bản.'
      : f.cleared ? (last ? 'Đã vượt ải!' : 'Tầng đã sạch quái, đi vào cổng để sang tầng sau.')
      : 'Tiêu diệt toàn bộ quái trong phó bản.';
    const multi = run.def.floors.length > 1;
    const tierLevel = run.tier?.level || 0;
    const title = tierLevel > 0 ? `${run.def.name} · ${run.tier.name}` : run.def.name;
    const hint = tierLevel > 0
      ? `Độ khó ${run.tier.name} (Quái Cấp ${run.lvMin}–${run.lvMax} · Thưởng ×${Math.round((run.tier.rewardPct || 100) / 100)})`
      : '';
    send(ws, S.state, w => w.i32(run.def.id).str(title).i32(Math.min(now() - run.start, run.life))
      .i32(run.life).u8(run.done ? 1 : 0).u16(multi ? f.index + 1 : 0).u16(multi ? run.def.floors.length : 0)
      .i32(f.killed).i32(total(f)).str(goal).str(hint));
  }
  function ports(ws) {
    const run = runs.get(ws.place?.run);
    if (!run || ws.place.floor >= run.def.floors.length - 1) return;
    const f = floor(run, ws.place.floor), next = nextAt(run.def, f.index);
    if (!next) return;
    const to = scenes.get(run.def.floors[f.index + 1]);
    send(ws, S.ports, w => w.i32(f.scene).u8(1).i32(f.scene * 10 + 1).i16(next.x).i16(next.y)
      .str(to?.name || '').u8(f.cleared ? 1 : 0));
  }
  const inside = run => [...run.members].map(online).filter(ws => ws?.place?.run === run.id);
  const onFloor = (run, index) => inside(run).filter(ws => ws.place.floor === index);

  function leave(ws, home = true, text) {
    const r = ws.role, record = r.dungeon, run = runs.get(ws.place?.run);
    run?.members.delete(r.id);
    delete r.dungeon;
    send(ws, S.state, w => w.i32(0));
    if (text) notice(ws, text);
    if (home) { const to = record?.home || npcHome(); warp(ws, to.scene, to, null); }
    else ws.place = null;
    save();
  }
  function destroy(run) {
    runs.delete(run.id);
    for (const ws of inside(run)) leave(ws, true);
    for (const f of run.floors) if (f) drop(f.place.key);
  }
  function problem(ws, def, { tier = tiers[0], useLenh = false } = {}) {
    const r = ws.role;
    if (ws.place || r.dungeon) return 'đang ở trong phó bản.';
    if (!alive(ws)) return 'đã tử vong.';
    if ((r.level || 1) < def.levelMin) return `cần đạt cấp ${def.levelMin}.`;
    if (tier && tier.level > 0 && !canUnlockTier(r, def, tier)) {
      return `cần đạt cấp ${tier.minLevel} để mở độ khó ${tier.name}.`;
    }
    if (useLenh) {
      if (!def.allowLenh) return 'không thể dùng Phó Bản Lệnh ở phó bản này.';
      if ((daily(r)[def.id] || 0) < def.daily) return 'chưa dùng hết lượt miễn phí trong ngày.';
      if ((lenhDaily(r)[def.id] || 0) >= lenhDailyMax) return `hôm nay đã dùng tối đa ${lenhDailyMax} Phó Bản Lệnh.`;
      if (bagCount(r, lenhItemId) < 1) return 'không có Phó Bản Lệnh trong túi.';
      return null;
    }
    if ((daily(r)[def.id] || 0) >= def.daily) return 'đã hết lượt vào hôm nay.';
    return null;
  }
  function join(run, ws, index = 0, { useLenh = false } = {}) {
    const r = ws.role;
    if (useLenh) {
      consumeBagItem(r, lenhItemId, 1);
      lenhDaily(r)[run.def.id] = (lenhDaily(r)[run.def.id] || 0) + 1;
      inventory?.snapshot?.(ws);
    } else {
      const counts = daily(r);
      counts[run.def.id] = (counts[run.def.id] || 0) + 1;
    }
    r.dungeon = { run: run.id, id: run.def.id, muc: run.tier?.level || 0, home: { scene: r.scene, x: r.x, y: r.y } };
    run.members.add(r.id);
    const f = floor(run, index);
    warp(ws, f.scene, arrival(run.def, f.scene, nextAt(run.def, index)), f.place);
  }
  function computeRunBand(tier, members) {
    if (!tier || tier.level <= 0) return { scaleLevel: 0, lvMin: 0, lvMax: 0 };
    const avgEff = Math.round(
      members.reduce((s, p) => s + effectivePlayerLevel(p.role), 0) / Math.max(1, members.length),
    );
    const [bandMin, bandMax] = tier.levelBand || (tier.level === 2 ? [220, 500] : [120, 320]);
    const span = tier.level === 2 ? 60 : 40;
    const lvMin = Math.min(bandMax - span, Math.max(bandMin, avgEff));
    const lvMax = Math.min(bandMax, lvMin + span);
    return { scaleLevel: avgEff, lvMin, lvMax };
  }
  function start(def, members, teamId, { tier = tiers[0], useLenh = false } = {}) {
    const band = computeRunBand(tier, members);
    const run = {
      id: nextRun++,
      def,
      tier,
      scaleLevel: band.scaleLevel,
      lvMin: band.lvMin,
      lvMax: band.lvMax,
      team: teamId ?? null,
      start: now(),
      life: def.lifeMinutes * 60000,
      floors: [],
      members: new Set(),
      done: false,
      closeAt: 0,
    };
    runs.set(run.id, run);
    for (const ws of members) join(run, ws, 0, { useLenh });
    return run;
  }

  function lenhFlagFor(r, d) {
    if (!d.allowLenh) return 0;
    if ((daily(r)[d.id] || 0) < d.daily) return 2;
    if ((lenhDaily(r)[d.id] || 0) >= lenhDailyMax) return 1;
    return 3;
  }

  function list(ws, npcId) {
    const counts = daily(ws.role);
    send(ws, S.list, w => {
      w.i32(npcId).u8(defs.length);
      for (const d of defs) {
        const preview = Array.isArray(d.rewards) ? d.rewards : [];
        w.i32(d.id).i32(d.floors[0]).str(d.name).str(d.tag || '').u32(d.tagColor || 0)
          .u16(d.levelMin).u16(0).u8(0).u8(d.rewardGrade || 0)
          .u16(counts[d.id] || 0).u16(d.daily).u8(lenhFlagFor(ws.role, d)).u8(3)
          .str(d.openTime || 'Cả ngày').str(d.des || '').u8(preview.length);
        for (const rw of preview) w.i32(rw.id).i32(rw.count || 1).str(rw.name || '');
      }
      w.u8(tiers.length);
      for (const d of defs) {
        for (const t of tiers) {
          w.str(t.name).u16(Math.max(d.levelMin, t.minLevel || 0)).u16(t.rewardPct || 100);
        }
      }
    });
  }

  function resolveEntryTier(r, def, rawMuc) {
    const explicit = tierByLevel.get(Number(rawMuc));
    if (explicit && explicit.level > 0) return explicit;
    if ((Number(rawMuc) || 0) === 0 && r?.instanceAutoTier === true) {
      return bestTierFor(r, def);
    }
    return tiers[0];
  }

  function initiateEntry(ws, def, { mode = 1, rawMuc = 0, bypassNpc = false } = {}) {
    const r = ws.role;
    if (!bypassNpc) {
      const npcRow = scenes.get(npc.scene)?.npcs?.find(n => n.id === npc.id);
      if (r.scene !== npc.scene || !npcRow || !near(r, npcRow.x, npcRow.y, 8)) {
        fail(ws, 'Hãy đến gặp Truyền Tống ở Tương Dương để vào phó bản.');
        return { ok: false, error: 'Hãy đến gặp Truyền Tống ở Tương Dương để vào phó bản.' };
      }
    }
    const useLenh = mode === MODE_LENH;
    if (useLenh) {
      if (!def.allowLenh) {
        fail(ws, 'Phó bản này không thể dùng Phó Bản Lệnh để vào');
        return { ok: false, error: 'Phó bản này không thể dùng Phó Bản Lệnh để vào' };
      }
      if ((daily(r)[def.id] || 0) < def.daily) {
        fail(ws, 'Dùng hết số lần vào miễn phí mới được dùng Phó Bản Lệnh');
        return { ok: false, error: 'Dùng hết số lần vào miễn phí mới được dùng Phó Bản Lệnh' };
      }
      if ((lenhDaily(r)[def.id] || 0) >= lenhDailyMax) {
        fail(ws, `Hôm nay dùng Phó Bản Lệnh tối đa vào được ${lenhDailyMax} lần`);
        return { ok: false, error: `Hôm nay dùng Phó Bản Lệnh tối đa vào được ${lenhDailyMax} lần` };
      }
      if (bagCount(r, lenhItemId) < 1) {
        fail(ws, 'Không có [Phó Bản Lệnh] trong túi đồ.');
        return { ok: false, error: 'Không có [Phó Bản Lệnh] trong túi đồ.' };
      }
    }
    if ([...asks.values()].some(a => a.members.includes(r.id))) {
      fail(ws, 'Đang chờ đội xác nhận vào phó bản.');
      return { ok: false, error: 'Đang chờ đội xác nhận vào phó bản.' };
    }
    const tier = resolveEntryTier(r, def, rawMuc);
    const t = team(ws);
    // A teammate already inside: join that copy on the floor the team has reached.
    const running = t && [...runs.values()].find(run => run.team === t.id && run.def === def && !run.done && run.members.size);
    if (running) {
      const issue = problem(ws, def, { tier: running.tier, useLenh });
      if (issue) {
        fail(ws, `${r.name} ${issue}`);
        return { ok: false, error: `${r.name} ${issue}` };
      }
      join(running, ws, Math.max(...inside(running).map(p => p.place.floor), 0), { useLenh });
      return { ok: true, joined: true, run: running };
    }
    const party = t ? t.members.map(online).filter(p => p?.ready && p.role.scene === r.scene) : [ws];
    if (t && t.leader !== r.id && party.length > 1) {
      fail(ws, 'Ngươi không phải đội trưởng, không thể truyền tống phó bản');
      return { ok: false, error: 'Ngươi không phải đội trưởng, không thể truyền tống phó bản' };
    }
    const members = [ws, ...party.filter(p => p !== ws)];
    for (const p of members) {
      const issue = problem(p, def, { tier, useLenh: p === ws ? useLenh : false });
      if (issue) {
        fail(ws, `${p.role.name} ${issue}`);
        return { ok: false, error: `${p.role.name} ${issue}` };
      }
    }
    if (members.length === 1) {
      const run = start(def, members, t?.id, { tier, useLenh });
      return { ok: true, run };
    }
    const askName = tier.level > 0 ? `${def.name} · ${tier.name}` : def.name;
    const ask = {
      id: nextAsk++,
      def,
      tier,
      useLenh,
      team: t.id,
      leader: r.id,
      members: members.map(p => p.role.id),
      status: new Map(members.map(p => [p.role.id, p === ws ? 1 : 3])),
      until: now() + data.askSecs * 1000,
      go: 0,
    };
    asks.set(ask.id, ask);
    for (const p of members) send(p, S.ask, w => {
      w.i32(ask.id).str(askName).u16(Math.max(def.levelMin, tier.minLevel || 0)).u8(def.rewardGrade || 0)
        .u8(data.askSecs).i32(r.id).u8(r.head || 0).str('').u16(def.daily).u8(members.length);
      for (const m of members) w.i32(m.role.id).str(m.role.name).u16(m.role.level || 1).u8(m.role.party || 0).u8(ask.status.get(m.role.id));
    });
    return { ok: true, ask };
  }

  function enter(ws, npcId, mapId, mode, rawMuc = 0) {
    const def = byMap.get(mapId);
    if (!def || npcId !== npc.id) return fail(ws, 'Hãy đến gặp Truyền Tống ở Tương Dương để vào phó bản.');
    initiateEntry(ws, def, { mode, rawMuc, bypassNpc: false });
  }
  function cancelAsk(ask, text) {
    asks.delete(ask.id);
    for (const id of ask.members) { const p = online(id); if (p) fail(p, text); }
  }
  function reply(ws, askId, yes) {
    const ask = asks.get(askId), id = ws.role.id;
    if (!ask || !ask.members.includes(id) || ask.go || ask.status.get(id) !== 3) return;
    ask.status.set(id, yes ? 1 : 2);
    for (const m of ask.members) { const p = online(m); if (p) send(p, S.status, w => w.i32(id).u8(yes ? 1 : 2)); }
    if (!yes) return cancelAsk(ask, `${ws.role.name} từ chối vào phó bản.`);
    if ([...ask.status.values()].every(v => v === 1)) {
      ask.go = now() + data.countdownSecs * 1000;
      for (const m of ask.members) { const p = online(m); if (p) send(p, S.countdown, w => w.i32(ask.id).u8(data.countdownSecs)); }
    }
  }
  function launch(ask) {
    asks.delete(ask.id);
    const leader = online(ask.leader);
    if (!leader?.ready) return cancelAsk(ask, 'Đội trưởng đã rời đi, hủy vào phó bản.');
    const members = ask.members.map(online).filter(p =>
      p?.ready && p.role.scene === leader.role.scene && !problem(p, ask.def, { tier: ask.tier, useLenh: p === leader ? ask.useLenh : false }),
    );
    if (!members.includes(leader)) return cancelAsk(ask, 'Đội trưởng không thể vào phó bản lúc này.');
    for (const id of ask.members) if (!members.some(p => p.role.id === id)) { const p = online(id); if (p) fail(p, 'Không thể vào phó bản lúc này.'); }
    start(ask.def, members, ask.team, { tier: ask.tier, useLenh: ask.useLenh });
  }

  function advance(ws, run) {
    const f = floor(run, ws.place.floor);
    if (!f.cleared) { notice(ws, 'Cổng chưa mở. Hãy tiêu diệt hết quái trên tầng này.'); return; }
    const next = floor(run, f.index + 1);
    warp(ws, next.scene, arrival(run.def, next.scene, nextAt(run.def, next.index)), next.place);
  }
  function portal(ws, x, y) {
    const run = runs.get(ws.place.run), r = ws.role;
    if (!run || !ws.ready) return;
    const last = ws.place.floor >= run.def.floors.length - 1, next = last ? null : nextAt(run.def, ws.place.floor);
    if (next && near({ x, y }, next.x, next.y, 1) && near(r, next.x, next.y, 1)) return advance(ws, run);
    const exit = exits(run.def, r.scene).find(t => near({ x, y }, t.x, t.y, 1) && near(r, t.x, t.y, 1));
    if (exit) leave(ws, true, 'Đã rời phó bản.');
  }
  function grantFloorMilestone(run, f) {
    const tierLevel = run.tier?.level || 0;
    if (tierLevel <= 0 || run.def.floors.length <= 1) return;
    if ((f.index + 1) % 5 !== 0 || f.index >= run.def.floors.length - 1) return;
    const shardCount = tierLevel === 2 ? 2 : 1;
    const soulCount = tierLevel === 2 ? 2 : 1;
    const stoneCount = tierLevel === 2 ? 3 : 2;
    const zhenqiAdd = tierLevel === 2 ? 6000 : 2500;
    for (const ws of onFloor(run, f.index)) {
      const r = ws.role;
      r.zhenqi ||= { now: 0, max: 1_000_000 };
      r.zhenqi.now = Math.min(r.zhenqi.max || 1_000_000, (r.zhenqi.now || 0) + zhenqiAdd);
      deliverRewardItems(
        ws,
        [{ id: 912101, count: shardCount }, { id: 912401, count: soulCount }, { id: 9105, count: stoneCount }],
        `Thưởng Vượt Tầng ${f.index + 1} · ${run.def.name} (${run.tier.name})`,
        `Phần thưởng mốc tầng ${f.index + 1} phó bản ${run.def.name} độ khó ${run.tier.name}.`,
      );
      syncRole(ws);
      notice(ws, `🏆 【Mốc Tầng ${f.index + 1}/${run.def.floors.length} · ${run.tier.name}】Thưởng nóng: Mảnh Thần Thiết ×${shardCount}, Tinh Hồn Thần Binh ×${soulCount}, Đá Ám Khí ×${stoneCount}, +${zhenqiAdd.toLocaleString('vi-VN')} Chân Khí!`);
    }
    save();
  }
  function complete(run) {
    run.done = true; run.closeAt = now() + data.closeAfterClearSecs * 1000;
    const tier = run.tier || tiers[0];
    const tierLevel = tier.level || 0;
    const mult = Math.max(1, Math.round((tier.rewardPct || 100) / 100));
    const isMulti = run.def.floors.length > 1;
    for (const ws of inside(run)) {
      const r = ws.role;
      const baseExp = run.def.reward?.exp || 0;
      const baseCopper = run.def.reward?.copper || 0;
      const scaledExp = tierLevel > 0
        ? Math.round(baseExp * (tier.expMult || mult) * (1 + Math.max(0, (run.lvMax || 120) - 120) * 0.008))
        : baseExp;
      const scaledCopper = tierLevel > 0
        ? Math.round(baseCopper * (tier.copperMult || mult))
        : baseCopper;
      const levels = reward(r, scaledExp, scaledCopper);

      let extraSummary = '';
      if (tierLevel > 0) {
        const zq = Math.round((tier.zhenqi || 0) * (isMulti ? 1 : 0.35));
        const lk = Math.round((tier.locked || 0) * (isMulti ? 1 : 0.35));
        if (zq > 0) {
          r.zhenqi ||= { now: 0, max: 1_000_000 };
          r.zhenqi.now = Math.min(r.zhenqi.max || 1_000_000, (r.zhenqi.now || 0) + zq);
        }
        if (lk > 0) {
          r.wallet ||= { gold: 0, locked: 0 };
          r.wallet.locked = (r.wallet.locked || 0) + lk;
        }
        const items = (run.def.rewards || []).map(rw => ({
          id: rw.id,
          count: Math.max(1, Math.round((rw.count || 1) * mult)),
        }));
        if (tierLevel >= 1 && isMulti) {
          items.push({ id: 912401, count: tierLevel === 2 ? 3 : 1 });
        }
        if (tierLevel === 2 && isMulti) {
          items.push({ id: 912402, count: 1 }, { id: 912403, count: 1 }, { id: 6801, count: 1 }, { id: 9654, count: 1 });
        }
        const deliv = deliverRewardItems(
          ws,
          items,
          `Đại Thưởng Hoàn Thành ${run.def.name} (${tier.name})`,
          `Chúc mừng đại hiệp vượt toàn bộ ${run.def.floors.length} tầng ${run.def.name} chế độ ${tier.name}!`,
        );
        syncRole(ws);
        extraSummary = ` [+${zq.toLocaleString('vi-VN')} Chân Khí, +${lk} TP Khóa, +${deliv.bagged + deliv.mailed} bảo vật${deliv.mailed > 0 ? ' (đã gửi thư phần tràn túi)' : ''}]`;
      }
      onClear(ws, run.def, tier);
      const label = tierLevel > 0 ? `${run.def.name} (${tier.name})` : run.def.name;
      notice(ws, `Vượt phó bản ${label}: +${scaledExp} EXP, +${scaledCopper} đồng.${extraSummary}${levels ? ` Đạt cấp ${r.level}!` : ''} Phó bản đóng sau ${data.closeAfterClearSecs} giây.`);
    }
    save();
  }
  function clear(run, f) {
    f.cleared = true;
    grantFloorMilestone(run, f);
    if (f.index === run.def.floors.length - 1) complete(run);
    for (const ws of run.done ? inside(run) : onFloor(run, f.index)) { state(ws); ports(ws); }
  }
  // gameplay calls this instead of scheduling a respawn: dungeon monsters stay dead.
  function killed(d) {
    const [, id] = String(d.dungeon).split('#'), run = runs.get(Number(id));
    const f = run?.floors.find(x => x?.place.key === d.dungeon);
    if (f && !f.cleared && d.cfgId && !GUARDS.has(d.cfgId)) {
      f.killed++;
      if (f.killed >= total(f)) clear(run, f);
      else for (const ws of onFloor(run, f.index)) state(ws);
    }
    // The client drops corpses after 3 s; leave the world the same way.
    const timer = setTimeout(() => world.remove(d.entity), 3000); timer.unref?.();
  }

  function sweep() {
    const t = now();
    for (const ask of [...asks.values()]) {
      if (ask.go && t >= ask.go) launch(ask);
      else if (!ask.go && t >= ask.until) cancelAsk(ask, 'Hết thời gian xác nhận vào phó bản.');
    }
    for (const run of [...runs.values()]) {
      for (const id of [...run.members]) {
        const ws = online(id);
        if (!ws) { run.members.delete(id); continue; }
        if (ws.place?.run !== run.id) { run.members.delete(id); continue; }
        if (ws.role.scene !== ws.place.scene) leave(ws, false);
      }
      if (!run.members.size) destroy(run);
      else if (t >= run.start + run.life) { for (const ws of inside(run)) leave(ws, true, 'Hết thời gian phó bản.'); destroy(run); }
      else if (run.done && t >= run.closeAt) { for (const ws of inside(run)) leave(ws, true, 'Phó bản đã đóng.'); destroy(run); }
    }
  }
  function tick(ws) {
    if (now() - swept >= 250) { swept = now(); sweep(); }
    if (ws?.ready && ws.place && !ws.placeAnnounced && runs.has(ws.place.run)) {
      ws.placeAnnounced = true;
      const run = runs.get(ws.place.run), f = floor(run, ws.place.floor);
      total(f);
      if (!f.resolved && f.total === 0) { f.resolved = true; clear(run, f); }
      state(ws); ports(ws);
    }
  }
  // Before the first S102 of a login: nobody wakes up inside a dungeon copy.
  function login(r) {
    const home = r.dungeon?.home || (floorScenes.has(r.scene) ? npcHome() : null);
    delete r.dungeon;
    if (home) Object.assign(r, { scene: home.scene, x: home.x, y: home.y });
  }
  function handle(ws, id, b) {
    const r = ws.role;
    if (id === OP.talk) {
      if (b.length !== 4 || b.readInt32BE(0) !== npc.id || r.scene !== npc.scene) return false;
      const row = scenes.get(npc.scene)?.npcs?.find(n => n.id === npc.id);
      if (!ws.ready || !row || !near(r, row.x, row.y, 8)) return false;
      send(ws, S.menu, w => w.i32(npc.id).i32(row.icon || 0).i32(0).u8(1).i32(npc.func).str(npc.funcName).u8(0).u8(0).u8(0).u8(1).u8(0));
      return true;
    }
    if (id === OP.list) { if (ws.ready) list(ws, b.readInt32BE(0)); return true; }
    if (id === OP.enter) { if (ws.ready) enter(ws, b.readInt32BE(0), b.readInt32BE(4), b[8], b.length > 9 ? b[9] : 0); return true; }
    if (id === OP.reply) { reply(ws, b.readInt32BE(0), b[4] === 1); return true; }
    const here = ws.place && ws.place.scene === r.scene;
    if (id === OP.leave && here) { leave(ws, true, 'Đã rời phó bản.'); return true; }
    if (id === OP.portal || (id === OP.portalCore && here)) { if (here) portal(ws, b.readInt16BE(0), b.readInt16BE(2)); return true; }
    if (id === OP.travel && floorScenes.has(b.readInt32BE(0))) { notice(ws, 'Hãy vào phó bản qua Truyền Tống ở Tương Dương.'); return true; }
    return false;
  }

  // Status & command helpers for `/phoban`
  function describeStatus(ws) {
    const r = ws.role;
    const counts = daily(r);
    const eff = effectivePlayerLevel(r);
    const recTier = bestTierFor(r, defs[0] || { levelMin: 20 });
    const chains = defs.filter(d => d.floors.length > 1);
    const lines = [
      `🏯 【Phó Bản Đa Tầng Anh Hùng & Hồng Hoang (Lv 120–500)】 — Cấp hiệu dụng: ${eff} · Bậc mở khóa cao nhất: [${recTier.name}] · Tự động scale tại NPC 1656: ${r.instanceAutoTier ? 'BẬT' : 'TẮT'}`,
      ...chains.map(d => {
        const used = counts[d.id] || 0;
        const rwText = (d.rewards || []).map(x => `${x.name} ×${x.count}`).join(', ');
        return `   • [${d.name} · ${d.floors.length} Tầng] (Mã: ${d.code || d.id}) — Lượt ngày: ${used}/${d.daily} · Thưởng cơ bản: ${rwText} (Anh Hùng ×3, Hồng Hoang ×6 + Ngọc Cấp 10 & Đá Mở Khóa Ám Khí!)`;
      }),
      '👉 Cú pháp: /phoban <thienquan|tangkinhcac|mecung|doanhtrai> [thuong|anhhung|honghoang] · /phoban auto [on|off] · /phoban npc (bay tới NPC Truyền Tống 1656 mở bảng S670) · /phoban roi!',
    ];
    if (ws.place && runs.has(ws.place.run)) {
      const run = runs.get(ws.place.run);
      const f = floor(run, ws.place.floor);
      lines.unshift(`⚔ Đang chinh chiến: 【${run.def.name} · ${run.tier?.name || 'Thường'}】 Tầng ${f.index + 1}/${run.def.floors.length} (Đã hạ ${f.killed}/${total(f)} quái).`);
    }
    return lines;
  }

  function enterByCommand(ws, dungeonArg, tierArg) {
    const r = ws.role;
    const def = resolveDungeonQuery(dungeonArg);
    if (!def) {
      return { ok: false, message: `Không tìm thấy phó bản "${dungeonArg}". Hỗ trợ: thienquan (13 tầng), tangkinhcac (10 tầng), mecung (16 tầng), doanhtrai (20 tầng).` };
    }
    let pickedTier;
    if (tierArg) {
      pickedTier = resolveTierQuery(tierArg);
      if (!pickedTier) {
        return { ok: false, message: `Độ khó "${tierArg}" không hợp lệ. Chọn: thuong (0), anhhung (1 - Lv 120–320), hoặc honghoang (2 - Lv 220–500).` };
      }
    } else {
      pickedTier = bestTierFor(r, def);
    }
    const useLenh = (daily(r)[def.id] || 0) >= def.daily && def.allowLenh && bagCount(r, lenhItemId) > 0 && (lenhDaily(r)[def.id] || 0) < lenhDailyMax;
    const res = initiateEntry(ws, def, {
      mode: useLenh ? MODE_LENH : 1,
      rawMuc: pickedTier.level,
      bypassNpc: true,
    });
    if (!res.ok) return { ok: false, message: `Không thể vào ${def.name} (${pickedTier.name}): ${res.error}` };
    if (res.ask) return { ok: true, message: `Đã gửi lời mời phó bản 【${def.name} · ${pickedTier.name}】 cho toàn đội!` };
    return {
      ok: true,
      run: res.run,
      message: `⚔ Khai mở phó bản 【${def.name} · ${pickedTier.name}】 (${def.floors.length} tầng${pickedTier.level > 0 ? ` · Quái Cấp ${res.run.lvMin}–${res.run.lvMax} · Thưởng ×${Math.round(pickedTier.rewardPct / 100)}` : ''})${useLenh ? ' [Tiêu hao 1 Phó Bản Lệnh]' : ''}!`,
    };
  }

  return {
    handle,
    tick,
    sweep,
    login,
    killed,
    spawns,
    spawnsForPlace,
    rollMonsterDrops,
    describeStatus,
    enterByCommand,
    leaveInstance: (ws) => {
      if (!ws.place || !runs.has(ws.place.run)) return false;
      leave(ws, true, 'Đã rời phó bản.');
      return true;
    },
    openAtNpc: (ws) => list(ws, npc.id),
    tiers,
    bestTierFor,
    runs,
    asks,
    floorScenes,
    catalog: data,
  };
}

createInstances.rollMonsterDrops = rollMonsterDrops;
createInstances.effectivePlayerLevel = effectivePlayerLevel;

module.exports = createInstances;
