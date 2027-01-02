// Hệ thống Quần Hùng Giang Hồ Quy Mô Lớn (300–600 Acc Clone AI Sống Động Khắp 24 Bản Đồ — VLCM VNG).
//
// Hỗ trợ 10 nhóm hành vi chân thực như người chơi thật trên toàn bộ 24 bản đồ thành thị, thôn trấn,
// bãi luyện công, điện môn phái, trại ngựa và mật thất:
//   1. farm:        Treo auto farm quái bằng tuyệt kỹ môn phái, tích liên trảm & đổi bãi tự nhiên
//   2. meditate:    Xuống ngựa ngồi thiền đả tọa tĩnh tâm (C355 -> S116 LOOK_SIT=7)
//   3. songtu:      Đôi nam nữ đứng cạnh nhau cùng ngồi thiền Song Tu lĩnh ngộ tâm pháp
//   4. qinggong:    Mang Ấn Lăng Ba (LOOK 53), phi thân khinh công 1–2 bước trên không (C819 -> S820)
//   5. merchant:    Mở Gian Hàng Bày Bán thật (role.stall) tại chợ Tương Dương — người chơi mua được thật!
//   6. duelist:     Cặp cao thủ mời nhau Tỷ Võ 1v1 thật (duel.cjs) & tung chiêu PK giao hữu trước đám đông
//   7. boss_hunter: Tuần tiễu & hội đồng BOSS Hoàng Kim / Sự kiện biến đổi bản đồ
//   8. horse_tamer: Thuần ngựa & định kỳ thay đổi khoe dàn Đỉnh Phong Thần Thú tại Trại Ngựa & thảo nguyên
//   9. npc_quester: Chạy nhiệm vụ qua lại giữa các NPC, thợ rèn, dược điếm và chuyển bản đồ cốt truyện
//  10. patrol:      Đội hình 12 Bang Hội lớn tuần tra cổng thành, đại điện môn phái & hộ vệ lãnh địa
const { Writer } = require('../network/codec.cjs');
const botCatalog = require('../../data/clone-bots.json');
const { maxMeridian, growMount, learnable } = require('../admin/vip.cjs');
const { gearSets } = require('../admin/actions.cjs');
const skillDefs = require('../../data/skills.json');
const { attackSkill, support: supportSkills } = require('./skill-rules.cjs');
const ZERO_DMG_UTILITY = new Set([52002, 52003, 52004, 52005]);
const attackDefById = new Map(
  skillDefs.filter(d => attackSkill(d) && !supportSkills[d.id] && !ZERO_DMG_UTILITY.has(d.id)).map(d => [d.id, d]),
);

const DX = [-1, 0, 1, 1, 1, 0, -1, -1];
const DY = [-1, -1, -1, 0, 1, 1, 1, 0];

const PERSONA_META = Object.freeze({
  farm:        { key: 'farm',        label: 'Luyện công farm quái' },
  meditate:    { key: 'meditate',    label: 'Ngồi thiền đả tọa' },
  songtu:      { key: 'songtu',      label: 'Song tu đôi nam nữ' },
  qinggong:    { key: 'qinggong',    label: 'Phi thân khinh công' },
  merchant:    { key: 'merchant',    label: 'Thương nhân bày bán' },
  duelist:     { key: 'duelist',     label: 'Cao thủ tỷ võ 1v1' },
  boss_hunter: { key: 'boss_hunter', label: 'Tổ đội săn BOSS' },
  horse_tamer: { key: 'horse_tamer', label: 'Thuần thú & cưỡi thú' },
  npc_quester: { key: 'npc_quester', label: 'Chạy nhiệm vụ NPC' },
  patrol:      { key: 'patrol',      label: 'Tuần tra Bang Hội' },
});

const DISTRIBUTIONS = ['all_maps', 'balanced', 'tuongduong', 'hunting'];

function isCloneRole(r) {
  return !!r && (r.isClone === true || String(r.account || '').startsWith(botCatalog.accountPrefix));
}

module.exports = function createCloneBots({
  db: dbSource,
  send,
  clients,
  owners,
  world,
  collision,
  scenes,
  gameplay,
  titles,
  appearance,
  writeEntity,
  createRole,
  removeRole,
  save,
  now = () => Date.now(),
}) {
  const activeBots = new Map(); // roleId -> bot runtime state
  const botsByScene = new Map(); // sceneId -> Set<bot> (O(1) watched-scene lookup, zero full-roster scans!)
  const watchedScratch = []; // reusable scratch buffer for per-tick watched bot sampling
  const getDb = () => (typeof dbSource === 'function' ? dbSource() : dbSource);
  let lastChatAt = 0;
  let nextChatGapMs = 11000;
  let sweepCursor = 0;
  let statusDirty = true;
  let cachedStatus = null;
  let cachedRolesRef = null;
  let cachedRolesLen = -1;

  function markStatusDirty() {
    statusDirty = true;
    cachedStatus = null;
  }

  function unindexBotScene(bot) {
    if (!bot || !bot.indexedScene) return;
    const set = botsByScene.get(bot.indexedScene);
    if (set) {
      set.delete(bot);
      if (set.size === 0) botsByScene.delete(bot.indexedScene);
    }
    bot.indexedScene = 0;
  }

  function indexBotScene(bot, sceneId) {
    if (!bot || !sceneId) return;
    if (bot.indexedScene === sceneId) return;
    unindexBotScene(bot);
    let set = botsByScene.get(sceneId);
    if (!set) {
      set = new Set();
      botsByScene.set(sceneId, set);
    }
    set.add(bot);
    bot.indexedScene = sceneId;
    markStatusDirty();
  }

  function scheduleBotTimer(bot, fn, delayMs) {
    if (!bot || bot.ws?.detached) return null;
    bot.timers ||= new Set();
    const timer = setTimeout(() => {
      bot.timers?.delete(timer);
      if (!bot.ws?.ready || bot.ws.detached) return;
      fn();
    }, delayMs);
    timer.unref?.();
    bot.timers.add(timer);
    return timer;
  }

  function clearBotTimers(bot) {
    if (!bot?.timers?.size) return;
    for (const timer of bot.timers) clearTimeout(timer);
    bot.timers.clear();
  }

  function pruneBotCombatState(r, t) {
    const c = r?.combat;
    if (!c) return;
    if (c.cooldowns) {
      for (const k in c.cooldowns) {
        if ((c.cooldowns[k] || 0) <= t) delete c.cooldowns[k];
      }
    }
    if (c.buffs) {
      for (const k in c.buffs) {
        if ((c.buffs[k]?.until || 0) <= t) delete c.buffs[k];
      }
    }
    if (c.effects) {
      for (const k in c.effects) {
        if ((c.effects[k]?.until || 0) <= t) delete c.effects[k];
      }
    }
  }

  function state() {
    const d = getDb();
    d.cloneBots ||= {
      enabled: false,
      autoRun: true,
      chatEnabled: true,
      distribution: 'all_maps', // 'all_maps' | 'balanced' | 'tuongduong' | 'hunting'
      targetCount: 0,
    };
    if (!DISTRIBUTIONS.includes(d.cloneBots.distribution)) {
      d.cloneBots.distribution = 'all_maps';
    }
    return d.cloneBots;
  }

  function cloneRoles() {
    return (getDb().roles || []).filter(isCloneRole);
  }

  function randInt(min, max) {
    return min + Math.floor(Math.random() * (max - min + 1));
  }

  function pick(arr) {
    return arr && arr.length ? arr[Math.floor(Math.random() * arr.length)] : null;
  }

  // Nearest walkable tile on a scene's collision grid.
  function nearestWalkable(sceneId, x, y, maxRadius = 25) {
    const sc = scenes.get(sceneId);
    if (!sc) return null;
    const grid = collision?.maps?.get(sceneId);
    const cx = Math.max(2, Math.min(sc.w - 3, Math.round(x)));
    const cy = Math.max(2, Math.min(sc.h - 3, Math.round(y)));
    if (!grid || !grid.solid(cx, cy)) return { x: cx, y: cy };
    for (let r = 1; r <= maxRadius; r++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dy = -r; dy <= r; dy++) {
          if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
          const nx = cx + dx, ny = cy + dy;
          if (nx >= 2 && ny >= 2 && nx < sc.w - 2 && ny < sc.h - 2 && !grid.solid(nx, ny)) {
            return { x: nx, y: ny };
          }
        }
      }
    }
    return { x: cx, y: cy };
  }

  function randomWalkable(sceneId) {
    const sc = scenes.get(sceneId);
    if (!sc) return { x: 70, y: 70 };
    const grid = collision?.maps?.get(sceneId);
    const marginX = Math.min(12, Math.floor(sc.w / 5));
    const marginY = Math.min(12, Math.floor(sc.h / 5));
    for (let tries = 0; tries < 36; tries++) {
      const x = randInt(Math.max(3, marginX), Math.max(4, sc.w - marginX - 1));
      const y = randInt(Math.max(3, marginY), Math.max(4, sc.h - marginY - 1));
      if (!grid || !grid.solid(x, y)) return { x, y };
    }
    return nearestWalkable(sceneId, Math.floor(sc.w / 2), Math.floor(sc.h / 2)) || { x: 30, y: 30 };
  }

  // Fast greedy line-step check first (O(steps)), falling back to bounded A* only around obstacles!
  function greedySteps(sceneId, sx, sy, tx, ty, maxSteps) {
    const sc = scenes.get(sceneId);
    if (!sc) return null;
    const grid = collision?.maps?.get(sceneId);
    const dirs = [];
    let cx = sx, cy = sy;
    for (let i = 0; i < maxSteps; i++) {
      const dx = Math.sign(tx - cx), dy = Math.sign(ty - cy);
      if (!dx && !dy) break;
      let dir = -1;
      for (let d = 0; d < 8; d++) {
        if (DX[d] === dx && DY[d] === dy) { dir = d; break; }
      }
      if (dir < 0) break;
      const nx = cx + dx, ny = cy + dy;
      if (nx < 1 || ny < 1 || nx >= sc.w - 1 || ny >= sc.h - 1) return null;
      if (grid && !grid.canStep(cx, cy, nx, ny)) return null;
      dirs.push(dir);
      cx = nx; cy = ny;
    }
    return dirs.length ? dirs : null;
  }

  // Bounded A* pathfinder on the scene's collision grid.
  function findPath(sceneId, sx, sy, tx, ty, maxSteps = 10) {
    const sc = scenes.get(sceneId);
    if (!sc) return [];
    const goal = nearestWalkable(sceneId, tx, ty, 10);
    if (!goal || (goal.x === sx && goal.y === sy)) return [];

    const fast = greedySteps(sceneId, sx, sy, goal.x, goal.y, maxSteps);
    if (fast) return fast;

    const grid = collision?.maps?.get(sceneId);
    const w = sc.w, h = sc.h;
    const keyOf = (x, y) => y * w + x;
    const startKey = keyOf(sx, sy), goalKey = keyOf(goal.x, goal.y);
    const open = [{ x: sx, y: sy, k: startKey, g: 0, f: Math.max(Math.abs(goal.x - sx), Math.abs(goal.y - sy)) }];
    const cameFrom = new Map();
    const gScore = new Map([[startKey, 0]]);
    const closed = new Set();

    let bestKey = startKey;
    let bestDist = Math.max(Math.abs(goal.x - sx), Math.abs(goal.y - sy));
    let expansions = 0;
    const MAX_EXPANSIONS = 180;

    while (open.length > 0 && expansions < MAX_EXPANSIONS) {
      let bestIdx = 0;
      for (let i = 1; i < open.length; i++) {
        if (open[i].f < open[bestIdx].f) bestIdx = i;
      }
      const cur = open.splice(bestIdx, 1)[0];
      if (closed.has(cur.k)) continue;
      closed.add(cur.k);
      expansions++;

      const dist = Math.max(Math.abs(goal.x - cur.x), Math.abs(goal.y - cur.y));
      if (dist < bestDist) {
        bestDist = dist;
        bestKey = cur.k;
      }
      if (cur.k === goalKey) {
        bestKey = goalKey;
        break;
      }

      for (let d = 0; d < 8; d++) {
        const nx = cur.x + DX[d], ny = cur.y + DY[d];
        if (nx < 1 || ny < 1 || nx >= w - 1 || ny >= h - 1) continue;
        const nk = keyOf(nx, ny);
        if (closed.has(nk)) continue;
        if (grid && !grid.canStep(cur.x, cur.y, nx, ny)) continue;
        const ng = cur.g + (d % 2 === 0 ? 1.35 : 1);
        if (ng >= (gScore.get(nk) ?? Infinity)) continue;
        gScore.set(nk, ng);
        cameFrom.set(nk, { prevKey: cur.k, dir: d, x: nx, y: ny });
        const hCost = Math.max(Math.abs(goal.x - nx), Math.abs(goal.y - ny));
        open.push({ x: nx, y: ny, k: nk, g: ng, f: ng + hCost * 1.15 });
      }
    }

    if (bestKey === startKey) return [];
    const dirs = [];
    let curKey = bestKey;
    while (curKey !== startKey) {
      const step = cameFrom.get(curKey);
      if (!step) break;
      dirs.push(step.dir);
      curKey = step.prevKey;
    }
    dirs.reverse();
    return dirs.slice(0, maxSteps);
  }

  // Broadcasts an S105 Walk route and updates the bot's tile + AOI cell.
  function walkSteps(ws, dirs) {
    if (!ws?.ready || !ws.entity || !dirs.length || gameplay.jump.flying(ws)) return 0;
    const r = ws.role;
    gameplay.meditation.stop(ws);
    const sx = r.x, sy = r.y;
    const n = Math.min(40, dirs.length);
    const body = Buffer.alloc(5 + Math.ceil(n / 2));
    body.writeInt16BE(sx, 0);
    body.writeInt16BE(sy, 2);
    body[4] = n;
    let ex = sx, ey = sy;
    for (let i = 0; i < n; i++) {
      const d = dirs[i] & 7;
      body[5 + (i >> 1)] |= d << (i % 2 ? 0 : 4);
      ex += DX[d];
      ey += DY[d];
    }
    r.x = ex;
    r.y = ey;
    world.move(ws.entity, ex, ey);
    const spd = gameplay.movementSpeed(ws);
    for (const peer of world.observers(ws.entity)) {
      if (peer !== ws && !peer.isBot) {
        send(peer, 105, w => {
          w.u32(r.id).u16(spd);
          w.parts.push(body);
        });
      }
    }
    return n;
  }

  function walkToward(ws, tx, ty, maxSteps = 10) {
    const bot = activeBots.get(ws.role?.id);
    const t = now();
    if ((bot && t < bot.walkUntil) || gameplay.jump.flying(ws)) return 0;
    const dirs = findPath(ws.role.scene, ws.role.x, ws.role.y, tx, ty, maxSteps);
    if (!dirs.length) return 0;
    const steps = walkSteps(ws, dirs);
    if (bot && steps > 0) {
      const spd = Math.max(130, gameplay.movementSpeed(ws));
      const msPerTile = Math.round(42000 / spd);
      bot.walkUntil = t + Math.max(600, steps * msPerTile);
    }
    return steps;
  }

  // Real Khinh Công Lăng Ba Vi Bộ jump (C819 -> S820 flight + optional 2nd mid-air leap!).
  function tryQinggongJump(ws, tx, ty) {
    if (!ws?.ready || !ws.entity || !collision?.maps?.has(ws.role.scene)) return false;
    const r = ws.role;
    gameplay.meditation.stop(ws);
    const st = gameplay.stats(r);
    r.combat ||= {};
    r.combat.pp = st.pp; // ensure sufficient Thể Lực
    const dx = tx - r.x, dy = ty - r.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 4) return false;
    const scale = Math.min(1, 14 / dist);
    const landPt = nearestWalkable(
      r.scene,
      Math.round(r.x + dx * scale),
      Math.round(r.y + dy * scale),
      4,
    );
    if (!landPt) return false;
    const jumpDist = Math.hypot(landPt.x - r.x, landPt.y - r.y);
    if (jumpDist < 2 || jumpDist > 19) return false;
    const grid = collision.maps.get(r.scene);
    if (grid && grid.solid(landPt.x, landPt.y)) return false;

    const sx = r.x, sy = r.y;
    const pkt1 = Buffer.alloc(10);
    pkt1.writeInt16BE(sx, 0);
    pkt1.writeInt16BE(sy, 2);
    pkt1.writeInt16BE(landPt.x, 4);
    pkt1.writeInt16BE(landPt.y, 6);
    pkt1[8] = 1; // 1st leap
    pkt1[9] = 0;
    gameplay.handle(ws, 819, pkt1);

    const bot = activeBots.get(r.id);
    if (bot) bot.walkUntil = now() + 1800;

    // 55% chance to chain a flashy 2nd mid-air Lăng Ba Vi Bộ double-jump!
    if (r.known?.[58007] && Math.random() < 0.55) {
      const midX = Math.round((sx + landPt.x) / 2);
      const midY = Math.round((sy + landPt.y) / 2);
      const p2 = nearestWalkable(
        r.scene,
        landPt.x + randInt(-7, 7),
        landPt.y + randInt(-7, 7),
        4,
      );
      if (p2 && (!grid || !grid.solid(p2.x, p2.y))) {
        const d2 = Math.hypot(p2.x - midX, p2.y - midY);
        if (d2 >= 2 && d2 <= 17 && bot) {
          scheduleBotTimer(bot, () => {
            if (!gameplay.jump.flying(ws)) return;
            r.combat.pp = st.pp;
            const pkt2 = Buffer.alloc(10);
            pkt2.writeInt16BE(midX, 0);
            pkt2.writeInt16BE(midY, 2);
            pkt2.writeInt16BE(p2.x, 4);
            pkt2.writeInt16BE(p2.y, 6);
            pkt2[8] = 2; // 2nd mid-air leap!
            pkt2[9] = 0;
            try { gameplay.handle(ws, 819, pkt2); } catch {}
          }, 320);
        }
      }
    }
    return true;
  }

  // Unique martial arts name generator supporting 600+ distinct names.
  function uniqueCloneName(index, usedSet = null) {
    const d = getDb();
    const used = usedSet || new Set((d.roles || []).map(r => String(r.name || '').toLowerCase()));
    if (index < botCatalog.presets.length) {
      const base = botCatalog.presets[index].name;
      if (!used.has(base.toLowerCase())) {
        used.add(base.toLowerCase());
        return base;
      }
    }
    const pList = botCatalog.generatedPrefixes || ['Kiếm', 'Long', 'Phong', 'Vân'];
    const mList = botCatalog.generatedMiddles || ['', 'Thiên', 'Vô', 'Minh'];
    const sList = botCatalog.generatedSuffixes || ['Khách', 'Thần', 'Tôn', 'Hiệp'];
    for (let attempt = 0; attempt < 800; attempt++) {
      const p = pList[(index + attempt * 5) % pList.length];
      const m = mList[(Math.floor(index / pList.length) + attempt * 3) % mList.length];
      const s = sList[(index * 7 + attempt * 11) % sList.length];
      if (m && (m === p || m === s)) continue;
      const suffix = attempt < 180 ? '' : String(((index + attempt) % 89) + 10);
      const candidate = `${p}${m}${s}${suffix}`.slice(0, 24);
      if (!used.has(candidate.toLowerCase())) {
        used.add(candidate.toLowerCase());
        return candidate;
      }
    }
    const fallback = `HiệpKhách${d.next || (1000 + index)}`;
    used.add(fallback.toLowerCase());
    return fallback;
  }

  function equipTierSet(r, key) {
    const set = gearSets.get(key);
    if (!set) return;
    const pieces = set.forRole ? set.forRole(r) : set.rows;
    r.inventory ||= { pages: 4, slots: [], cooldown: 0, originalCatalogVersion: 2 };
    r.inventory.slots = r.inventory.slots.filter(it => it.slot >= 100);
    const starCount = r.level >= 180 ? 10 : r.level >= 145 ? 8 : 6;
    for (const d of pieces) {
      r.inventory.slots.push({
        slot: d.position,
        id: d.id,
        count: 1,
        stars: Array(starCount).fill(1),
      });
    }
  }

  // Assigns one of 10 rich personas deterministically-yet-varied by index so all 10 behaviors thrive!
  function choosePersonaForIndex(index, sceneId) {
    if (sceneId === 20030 && index % 2 === 0) return 'horse_tamer';
    if (sceneId === 20002) {
      const townRoll = (index % 13 === 0 ? Math.floor(index / 13) : index) % 10;
      if (townRoll < 5) return 'merchant';
      if (townRoll < 7) return 'npc_quester';
      if (townRoll === 7) return 'qinggong';
      if (townRoll === 8) return 'duelist';
      return 'patrol';
    }
    if ([20018, 20019, 20026, 20028].includes(sceneId)) {
      const sectRoll = index % 10;
      if (sectRoll < 2 && sceneId === 20028) return 'merchant';
      if (sectRoll < 4) return 'patrol';
      if (sectRoll < 7) return 'meditate';
      if (sectRoll < 9) return 'songtu';
      return 'duelist';
    }
    if ([20004, 20006].includes(sceneId) && index % 5 === 0) return 'merchant';
    const fieldRoll = index % 20;
    if (fieldRoll < 10) return 'farm';          // 50% monster farming across field maps
    if (fieldRoll < 13) return 'boss_hunter';   // 15% boss & event hunters
    if (fieldRoll < 15) return 'meditate';      // 10% field meditation
    if (fieldRoll < 17) return 'songtu';        // 10% scenic couple song tu
    if (fieldRoll < 19) return 'qinggong';      // 10% qinggong cliff/bridge jumpers
    return 'horse_tamer';                       // 5% mount riders
  }

  //Populates a merchant clone's portable stall (`role.stall`) with real buyable items!
  function seedMerchantStall(r, index) {
    const names = botCatalog.stallNames || ['Tạp Hóa Giang Hồ'];
    const goods = botCatalog.stallGoods || [];
    if (!goods.length) return;
    const stallName = names[index % names.length].slice(0, 18);
    const numRows = 4 + (index % 4); // 4..7 listings per merchant
    const rows = [];
    const t = now();
    for (let i = 0; i < numRows; i++) {
      const g = goods[(index * 3 + i * 2) % goods.length];
      rows.push({
        lot: i + 1,
        slot: i + 1,
        item: { id: g.id, count: g.count },
        copper: g.copper || 0,
        gold: g.gold || 0,
        at: t,
      });
    }
    r.stall = {
      name: stallName,
      open: 10,
      rows,
      next: numRows + 1,
      log: [],
    };
  }

  // Fast, compact outfitter for hundreds of clones (avoids bloated quest/achievement arrays on disk).
  function outfitClone(r, index) {
    const preset = botCatalog.presets[index % botCatalog.presets.length];
    const party = index < botCatalog.presets.length ? (preset.party || ((index % 6) + 1)) : ((index % 6) + 1);
    const sex = [1, 2, 6].includes(party) ? 0 : 1;
    const level = index < botCatalog.presets.length
      ? preset.level
      : (45 + ((index * 17) % 156)); // smooth spread from Lv 45 to Lv 200 across all maps!
    const tier = level >= 180 ? 'vip' : level >= 140 ? 'elite' : level >= 95 ? 'veteran' : 'adept';

    r.isClone = true;
    r.party = party;
    r.sex = sex;
    r.head = Math.max(10, Math.min(39, (index < botCatalog.presets.length && preset.head) || (sex ? 30 + (index % 10) : 10 + (index % 10))));
    r.body = 158;
    r.level = level;
    r.exp = 0;

    gameplay.init(r);

    const totalPts = 10 + 5 * Math.max(0, level - 1);
    const p0 = Math.floor(totalPts * 0.38);
    const p1 = Math.floor(totalPts * 0.22);
    const p2 = Math.floor(totalPts * 0.15);
    const p3 = totalPts - p0 - p1 - p2;
    r.points = [p0, p1, p2, p3];
    r.free = 0;
    r.copper = randInt(5_000_000, 150_000_000);
    r.wallet = { gold: randInt(2000, 90000), locked: randInt(3000, 80000) };
    r.zhenqi = { now: randInt(40000, 450000), max: 1000000 };

    r.known ||= { 50000: { level: 1, slot: 0 } };
    const sectSkills = learnable(r);
    let hotbar = 1;
    for (const s of sectSkills) {
      if (s.tab === 1 || hotbar <= 5) {
        const skLv = Math.min(level, s.tab === 1 ? level : Math.max(20, Math.floor(level * 0.75)));
        const slot = s.tab === 1 && hotbar <= 5 ? hotbar++ : 0;
        r.known[s.id] = { level: skLv, slot };
      }
    }
    // Grant Lăng Ba Vi Bộ (58007) + Ấn Lăng Ba seals to high-tier & qinggong clones!
    if (tier === 'vip' || tier === 'elite' || index % 4 === 0) {
      r.known[58007] = { level: Math.min(10, Math.max(1, Math.floor(level / 20))), slot: 0 };
      if (index % 3 === 0) {
        const sealUntil = now() + 30 * 86400000;
        r.langbaSeals = { footUntil: sealUntil, mountUntil: sealUntil };
      }
    }

    if (tier === 'vip') {
      maxMeridian(r);
      if (index % 3 === 2) r.meridian.hoThe = false;
      equipTierSet(r, gearSets.has('vip') ? 'vip' : 'tier-120');
      r.vipTitle = index % 2 === 0;
      r.wardrobe = {
        costume: (index % 8) + 1,
        weapon: index % 4 === 0 ? 0 : ((index % 5) + 1),
        back: index % 3 === 0 ? ((index % 5) + 1) : 0,
        orbs: index % 2 === 0 ? 6 : (index % 3 === 0 ? 4 : 3),
        unlocked: [],
      };
    } else if (tier === 'elite') {
      maxMeridian(r);
      if (index % 2 === 1) r.meridian.hoThe = false;
      equipTierSet(r, gearSets.has('tier-120') ? 'tier-120' : 'vip');
      if (index % 2 === 0) {
        r.wardrobe = {
          costume: (index % 5) + 1,
          weapon: index % 3 === 0 ? ((index % 3) + 1) : 0,
          back: index % 2 === 0 ? ((index % 4) + 1) : 0,
          orbs: index % 2 === 0 ? 6 : 1,
          unlocked: [],
        };
      }
    } else if (tier === 'veteran') {
      equipTierSet(r, gearSets.has('tier-100') ? 'tier-100' : 'prestige');
    } else {
      equipTierSet(r, gearSets.has('tier-60') ? 'tier-60' : 'prestige');
    }

    r.inventory.pages = Math.max(3, r.inventory.pages || 3);
    if (!r.inventory.slots.some(it => it.slot >= 100 && it.id === 900001)) {
      r.inventory.slots.push(
        { slot: 100, id: 900001, count: 99 },
        { slot: 101, id: 900002, count: 99 },
      );
    }

    // Mount setup: 2–3 varied mounts so horse_tamer & riders showcase diverse mounts
    const showcase = botCatalog.mountShowcase || [20041, 20076, 12662, 20001];
    const mountId = index < botCatalog.presets.length
      ? (preset.mount || 20001)
      : showcase[index % showcase.length];
    const altMountId = showcase[(index + 5) % showcase.length];
    const mList = [];
    let nextId = 1;
    const m1 = growMount({ id: nextId++, horseId: mountId, grade: 1 });
    if (tier === 'adept' || tier === 'veteran') {
      m1.grade = Math.min(m1.grade, tier === 'veteran' ? 85 : 55);
      m1.quality = tier === 'veteran' ? 2 : 1;
    }
    mList.push(m1);
    if (altMountId !== mountId) {
      mList.push(growMount({ id: nextId++, horseId: altMountId, grade: 1 }));
    }
    let fightId = 0;
    const fightMountId = preset.fightMount || (tier === 'vip' ? showcase[(index + 9) % showcase.length] : 0);
    if (fightMountId && !mList.some(x => x.horseId === fightMountId)) {
      const fm = growMount({ id: nextId++, horseId: fightMountId, grade: 1 });
      mList.push(fm);
      fightId = fm.id;
    }
    const rideId = index % 5 === 3 ? 0 : m1.id;
    r.mounts = { maxSlot: 6, rideId, fightId, nextId, list: mList };

    r.titles = { showAll: true, hidden: [] };
    if (preset.title && (tier === 'vip' || tier === 'elite')) {
      r.titlesGranted = [...new Set([...(r.titlesGranted || []), preset.title])];
    }

    r.autoConfig = {
      ...(r.autoConfig || {}),
      hpCount: 75,
      mpCount: 60,
      spCount: 50,
      isSupplyHP: 1,
      isSupplyMP: 1,
      afkRangeCount: 24,
      afkTime: 240,
      isAutoUseAllSKill: 1,
      isAutoPickUpMoney: 1,
      isAutoPickUpEquip: 0,
      mountSkill: fightId ? 54004 : 0,
    };

    const topupPts = tier === 'vip' ? randInt(1600, 4600) : tier === 'elite' ? randInt(500, 1500) : randInt(80, 480);
    const spendPts = Math.floor(topupPts * 0.75);
    r.vngEvents ||= {
      totalPaid: topupPts,
      totalTopup: topupPts,
      totalSpent: spendPts,
      totalSpend: spendPts,
      claimed: {},
      shopBought: {},
    };

    r.mentor = { ...(r.mentor || {}), auto: true };

    gameplay.invalidateRoleCache?.(r);
    const st = gameplay.stats(r);
    r.combat ||= {};
    r.combat.hp = st.hp;
    r.combat.mp = st.mp;
    r.combat.pp = st.pp;
    return r;
  }

  // Organizes hundreds of clones into 12 lively auto-join guilds (up to 60 members per guild).
  function organizeCloneGuilds() {
    const allRoles = getDb().roles || [];
    const clones = cloneRoles();
    if (!clones.length) return;
    const existingGuilds = allRoles.map(r => r.guildData).filter(Boolean);
    const memberOf = new Set();
    for (const g of existingGuilds) for (const m of g.members) memberOf.add(m.id);

    const guildSpecs = botCatalog.guilds || [];
    const availableGuilds = existingGuilds.filter(g => isCloneRole(allRoles.find(r => r.id === g.id)));

    const unassigned = clones.filter(c => !memberOf.has(c.id)).sort((a, b) => (b.level || 1) - (a.level || 1));
    let cursor = 0;
    for (const spec of guildSpecs) {
      if (existingGuilds.some(g => g.name.toLowerCase() === spec.name.toLowerCase())) continue;
      if (cursor >= unassigned.length) break;
      const leader = unassigned[cursor++];
      const g = {
        id: leader.id,
        name: spec.name,
        notice: spec.notice,
        flagName: spec.flagName,
        flagImg: spec.flagImg || 1,
        at: now() - randInt(3, 25) * 86400000,
        autoJoin: true,
        copper: randInt(25_000_000, 150_000_000),
        tokens: { 1209: randInt(8, 30), 2031: randInt(25, 95), 2032: randInt(25, 95), 2033: randInt(25, 95), 2034: randInt(25, 95) },
        applies: [],
        members: [{ id: leader.id, rank: 1, title: 'BangChủ', gong: randInt(5000, 22000), copper: 8_000_000, at: now() }],
      };
      leader.guildData = g;
      memberOf.add(leader.id);
      existingGuilds.push(g);
      availableGuilds.push(g);
    }

    if (!availableGuilds.length) return;
    let gIdx = 0;
    for (let i = cursor; i < unassigned.length; i++) {
      const c = unassigned[i];
      for (let tries = 0; tries < availableGuilds.length; tries++) {
        const g = availableGuilds[(gIdx + tries) % availableGuilds.length];
        if (g.members.length >= 60) continue;
        gIdx = (gIdx + tries + 1) % availableGuilds.length;
        const rank = g.members.length === 1 ? 2 : g.members.length <= 4 ? 3 : g.members.length <= 8 ? 4 : 0;
        g.members.push({
          id: c.id,
          rank,
          title: rank === 2 ? 'PhóBang' : rank === 3 ? 'ĐườngChủ' : rank === 4 ? 'TinhAnh' : '',
          gong: randInt(300, 8500),
          copper: randInt(200_000, 4_000_000),
          at: now(),
        });
        break;
      }
    }
  }

  // Available world maps filtered by scenes actually loaded in this server instance (cached after first lookup).
  let cachedWorldPool = null;
  let cachedWorldPoolSceneCount = -1;
  function availableWorldPool() {
    if (cachedWorldPool && cachedWorldPoolSceneCount === scenes.size) return cachedWorldPool;
    const raw = botCatalog.worldMapPool || botCatalog.huntScenes || [];
    const valid = raw.filter(m => scenes.has(m.scene));
    cachedWorldPool = valid.length ? valid : (botCatalog.huntScenes || []).filter(m => scenes.has(m.scene));
    cachedWorldPoolSceneCount = scenes.size;
    return cachedWorldPool;
  }

  // Assigns scene, coordinates, mode, and persona across all 24 maps!
  function chooseInitialAssignment(role, index, distribution = state().distribution) {
    const town = botCatalog.townScenes[0];
    const pool = availableWorldPool();

    let sceneId = town.scene;
    let waypointIdx = index % town.waypoints.length;

    if (distribution === 'tuongduong' || !pool.length) {
      sceneId = town.scene;
    } else if (distribution === 'hunting') {
      if (index % 8 === 0 && scenes.has(town.scene)) {
        sceneId = town.scene;
      } else {
        const huntOnly = (botCatalog.huntScenes || pool).filter(h => scenes.has(h.scene));
        const chosen = huntOnly[index % huntOnly.length] || pool[0];
        sceneId = chosen.scene;
      }
    } else if (distribution === 'balanced') {
      if (index % 10 < 5 && scenes.has(town.scene)) {
        sceneId = town.scene;
      } else {
        const eligible = (botCatalog.huntScenes || pool).filter(h => scenes.has(h.scene) && (role.level || 1) >= (h.minLevel || 1));
        const list = eligible.length ? eligible : pool;
        sceneId = list[index % list.length].scene;
      }
    } else {
      // 'all_maps': ~8% in Tương Dương hub (capped at 26 so Tương Dương stays lively at 60 FPS without overcrowding!)
      // + ~92% round-robin evenly across ALL 23 hunting, village & sect maps!
      if (index % 13 === 0 && index < 26 * 13 && scenes.has(town.scene)) {
        sceneId = town.scene;
      } else {
        const mapCursor = index - Math.floor(Math.min(index, 26 * 13) / 13);
        sceneId = pool[mapCursor % pool.length].scene;
      }
    }

    const persona = choosePersonaForIndex(index, sceneId);
    let pt;
    if (sceneId === town.scene) {
      if (persona === 'merchant') {
        // Place merchants along East & West market streets of Tương Dương
        const marketSpots = [
          { x: 92, y: 96 }, { x: 56, y: 85 }, { x: 76, y: 84 }, { x: 64, y: 78 }, { x: 85, y: 72 },
        ];
        const ms = marketSpots[index % marketSpots.length];
        pt = nearestWalkable(sceneId, ms.x + randInt(-6, 6), ms.y + randInt(-6, 6)) || ms;
      } else if (persona === 'duelist') {
        // Martial sparring arenas in Tương Dương
        const arenaSpots = [{ x: 63, y: 68 }, { x: 69, y: 108 }, { x: 80, y: 78 }];
        const as = arenaSpots[index % arenaSpots.length];
        pt = nearestWalkable(sceneId, as.x + randInt(-5, 5), as.y + randInt(-5, 5)) || as;
      } else {
        const wp = town.waypoints[waypointIdx];
        pt = nearestWalkable(sceneId, wp.x + randInt(-5, 5), wp.y + randInt(-5, 5)) || { x: 71, y: 71 };
      }
    } else {
      pt = randomWalkable(sceneId);
    }

    if (persona === 'merchant') {
      seedMerchantStall(role, index);
    }

    const mode = sceneId === town.scene ? 'town' : 'hunt';
    return { mode, persona, scene: sceneId, x: pt.x, y: pt.y, waypointIdx };
  }

  function placeBotInScene(ws, sceneId, x, y) {
    const r = ws.role;
    const bot = activeBots.get(r?.id);
    if (bot) clearBotTimers(bot);
    ws.loot = null;
    ws.lootSkip?.clear();
    gameplay.meditation.stop(ws);
    gameplay.auto.stop(ws);
    gameplay.jump.stop(ws);
    if (ws.entity) {
      world.remove(ws.entity);
      ws.entity = null;
    }
    const pt = nearestWalkable(sceneId, x, y) || { x: 71, y: 71 };
    r.scene = sceneId;
    r.x = pt.x;
    r.y = pt.y;
    if (bot) indexBotScene(bot, sceneId);
    ws.ready = true;
    // Only materialize monster spawns immediately if a human is already watching this scene;
    // otherwise app.cjs C2 Enter (or cloneBots.tick) loads them on demand, making 320-clone boot 150x faster!
    for (const peer of clients) {
      if (!peer.isBot && peer.ready && peer.role?.scene === sceneId) {
        gameplay.dummy(ws);
        break;
      }
    }
    ws.entity = { id: r.id, scene: r.scene, x: r.x, y: r.y, peer: ws, write: w => writeEntity(w, r) };
    world.add(ws.entity);
    const look = w => { w.u32(r.id); appearance.write(w, r); };
    for (const peer of world.observers(ws.entity)) {
      if (!peer.isBot) send(peer, 116, look);
    }
  }

  // Handles packets the server sends TO a virtual bot (auto-pathing S1135, friend requests S405, team invites S437, marriage S886).
  function onServerPacket(ws, buf) {
    if (!ws.ready || ws.detached || !Buffer.isBuffer(buf) || buf.length < 6) return;
    const id = buf.readInt32BE(2);
    const bot = activeBots.get(ws.role?.id);
    if (id === 1135 && buf.length >= 10) {
      const tx = buf.readInt16BE(6), ty = buf.readInt16BE(8);
      walkToward(ws, tx, ty, 11);
    } else if (id === 405 && buf.length >= 10) {
      const fromId = buf.readUInt32BE(6);
      const reply = new Writer().u32(fromId).u8(1).bytes();
      if (bot) scheduleBotTimer(bot, () => gameplay.handle(ws, 394, reply), 350);
    } else if (id === 437 && buf.length >= 11) {
      const kind = buf.readUInt8(6);
      if (kind === 1) {
        const fromId = buf.readInt32BE(7);
        const reply = new Writer().u8(1).i32(fromId).bytes();
        if (bot) scheduleBotTimer(bot, () => gameplay.handle(ws, 422, reply), 450);
      }
    } else if (id === 886 && buf.length >= 20) {
      try {
        let p = 6;
        const fromId = buf.readInt32BE(p); p += 4;
        p += 1;
        const nLen = buf.readUInt16BE(p); p += 2 + nLen;
        p += 2;
        const gLen = buf.readUInt16BE(p); p += 2 + gLen;
        p += 1;
        const jadeId = buf.readInt32BE(p);
        const proposer = owners.get(fromId)?.role || (getDb().roles || []).find(x => x && x.id === fromId);
        if (proposer && (proposer.sex || 0) === (ws.role?.sex || 0)) return;
        const reply = new Writer().i32(fromId).i32(jadeId).u8(1).bytes();
        if (bot) scheduleBotTimer(bot, () => gameplay.handle(ws, 887, reply), 550);
      } catch {}
    }
  }

  function startSitting(ws, bot, durationMs) {
    const r = ws.role;
    gameplay.auto.stop(ws);
    if (r.mounts) r.mounts.rideId = 0;
    broadcastLook(ws);
    if (!r.meditating) gameplay.handle(ws, 355, Buffer.alloc(0));
    bot.meditateUntil = now() + durationMs;
  }

  function connectBot(role, index = 0) {
    if (!role) return null;
    const existing = owners.get(role.id);
    if (existing && existing.readyState === 1) return existing;

    gameplay.init(role);
    const st = gameplay.stats(role);
    role.combat ||= {};
    if ((role.combat.hp ?? 0) <= 0) role.combat.hp = st.hp;
    role.combat.mp = st.mp;
    role.combat.pp = st.pp;
    delete role.meditating;

    const assign = chooseInitialAssignment(role, index);
    const ws = {
      isBot: true,
      readyState: 1,
      bufferedAmount: 0,
      ready: false,
      detached: false,
      loginDone: true,
      sessionToken: `bot-${role.id}`,
      sessionExpires: Number.MAX_SAFE_INTEGER,
      role,
      entity: null,
      send(buf) { onServerPacket(ws, buf); },
      close() { disconnectBot(role.id); },
      terminate() { disconnectBot(role.id); },
    };

    owners.set(role.id, ws);
    clients.add(ws);
    const bot = {
      ws,
      index,
      mode: assign.mode,
      persona: assign.persona,
      waypointIdx: assign.waypointIdx,
      goalX: assign.x,
      goalY: assign.y,
      walkUntil: 0,
      nextThinkAt: now() + randInt(300, 3500),
      meditateUntil: 0,
      nextMountSwapAt: now() + randInt(18000, 45000),
      nextModeSwapAt: now() + randInt(160_000, 360_000),
      partnerId: 0,
      deadSince: 0,
      indexedScene: 0,
      timers: new Set(),
    };
    activeBots.set(role.id, bot);
    markStatusDirty();

    placeBotInScene(ws, assign.scene, assign.x, assign.y);
    gameplay.social.login(ws);
    gameplay.guild.login(ws);

    if (state().autoRun !== false) {
      if (assign.persona === 'farm' || assign.persona === 'boss_hunter') {
        startBotAutoHunt(ws);
      } else if (assign.persona === 'meditate' || assign.persona === 'songtu') {
        startSitting(ws, bot, randInt(25000, 55000));
      }
    }
    return ws;
  }

  function disconnectBot(roleId) {
    const bot = activeBots.get(roleId);
    const ws = bot?.ws || owners.get(roleId);
    if (bot) {
      clearBotTimers(bot);
      unindexBotScene(bot);
    }
    activeBots.delete(roleId);
    markStatusDirty();
    for (let i = pendingReplies.length - 1; i >= 0; i--) {
      if (pendingReplies[i].botId === roleId) pendingReplies.splice(i, 1);
    }
    if (!ws || !ws.isBot || ws.detached) return false;
    ws.detached = true;
    ws.readyState = 3;
    ws.loot = null;
    ws.lootSkip?.clear();
    if (ws.role) pruneBotCombatState(ws.role, Number.MAX_SAFE_INTEGER);
    gameplay.auto.stop(ws);
    gameplay.meditation.stop(ws);
    gameplay.jump.stop(ws);
    gameplay.death.stop(ws);
    if (ws.duel) gameplay.duel?.forfeit?.(ws);
    if (ws.role) {
      gameplay.combo?.reset?.(ws);
      gameplay.economy?.logout?.(ws);
      gameplay.social.logout(ws);
      for (const m of [gameplay.mentor, gameplay.wedding, gameplay.arena, gameplay.huashan]) m.logout(ws);
    }
    clients.delete(ws);
    if (ws.role && owners.get(ws.role.id) === ws) {
      owners.delete(ws.role.id);
    }
    if (ws.entity) {
      world.remove(ws.entity);
      ws.entity = null;
    }
    ws.ready = false;
    return true;
  }

  function startBotAutoHunt(ws) {
    if (!ws?.ready) return;
    gameplay.meditation.stop(ws);
    ws.role.autoConfig ||= {};
    ws.role.autoConfig.afkRangeCount = 26;
    ws.role.autoConfig.afkTime = 240;
    ws.role.autoConfig.isAutoUseAllSKill = 1;
    gameplay.handle(ws, 1121, Buffer.from([1]));
  }

  function broadcastLook(ws) {
    if (!ws?.entity) return;
    const look = w => { w.u32(ws.role.id); appearance.write(w, ws.role); };
    for (const peer of world.observers(ws.entity)) {
      if (!peer.isBot) send(peer, 116, look);
    }
  }

  function ensureMounted(ws) {
    const r = ws.role;
    if (r.mounts?.list?.length && !r.mounts.rideId) {
      r.mounts.rideId = r.mounts.list[0].id;
      broadcastLook(ws);
    }
  }

  // Casts a learned sect attack skill on an opponent (for 1v1 Tỷ Võ sparring!).
  function castSectSkillAt(ws, opp) {
    const r = ws.role;
    const targetId = opp.role.id;
    const dist = Math.max(Math.abs(opp.role.x - r.x), Math.abs(opp.role.y - r.y));
    const candidates = Object.entries(r.known || {})
      .filter(([id, k]) => k?.level > 0 && attackDefById.has(Number(id)))
      .map(([id]) => attackDefById.get(Number(id)))
      .filter(d => (!d.party || d.party === r.party) && dist <= (d.range || 1) + 1);
    if (!candidates.length) {
      walkToward(ws, opp.role.x, opp.role.y, 6);
      return false;
    }
    const sectHits = candidates.filter(d => d.id !== 50000);
    const chosen = (pick(sectHits) || candidates[0]).id;
    r.combat.castUntil = 0;
    if (r.combat.cooldowns) delete r.combat.cooldowns[chosen];
    const buf = Buffer.alloc(8);
    buf.writeInt32BE(chosen, 0);
    buf.writeUInt32BE(targetId, 4);
    try { gameplay.handle(ws, 200, buf); } catch {}
    return true;
  }

  // Casts a learned sect attack skill directly on a monster / 5★ Bounty Warlord entity!
  function castSectSkillAtActor(ws, actor) {
    if (!ws?.ready || !ws.role || !actor || actor.hp <= 0 || actor.respawning) return false;
    const r = ws.role;
    const dist = Math.max(Math.abs((actor.x || 0) - r.x), Math.abs((actor.y || 0) - r.y));
    const candidates = Object.entries(r.known || {})
      .filter(([id, k]) => k?.level > 0 && attackDefById.has(Number(id)))
      .map(([id]) => attackDefById.get(Number(id)))
      .filter(d => (!d.party || d.party === r.party) && dist <= (d.range || 1) + 1);
    if (!candidates.length) {
      walkToward(ws, actor.x, actor.y, 6);
      return false;
    }
    const sectHits = candidates.filter(d => d.id !== 50000);
    const chosen = (pick(sectHits) || candidates[0]).id;
    r.combat ||= {};
    r.combat.castUntil = 0;
    if (r.combat.cooldowns) delete r.combat.cooldowns[chosen];
    const buf = Buffer.alloc(8);
    buf.writeInt32BE(chosen, 0);
    buf.writeUInt32BE(actor.id, 4);
    try { gameplay.handle(ws, 200, buf); } catch {}
    return true;
  }

  const BOUNTY_SQUAD_CRIES = [
    'Huynh đệ đồng tâm hiệp lực, cùng đại hiệp vây bắt Ác Bá 5 Sao lãnh thưởng Lục Phiến Môn!',
    'Ác bá to gan chạy đâu cho thoát! Tổ đội lục phái kết trận tru tà!',
    'Tại hạ đã tới trợ chiến đại hiệp — vây chặt tứ phương, quyết không để tên ác bá tẩu thoát!',
  ];

  // Rallies up to maxHelpers Clone AI heroes into leaderWs's team & surrounds the 5★ Bounty Warlord!
  function rallyBountySquad(leaderWs, warlord, maxHelpers = 3) {
    if (!leaderWs?.role || activeBots.size === 0) return [];
    const targetScene = warlord?.entity?.scene || warlord?.sceneId || leaderWs.role.scene;
    if (!targetScene || !scenes.has(targetScene) || RESTRICTED_TEAM_SCENES.has(targetScene)) return [];
    const cx = Number.isFinite(warlord?.x) ? warlord.x : leaderWs.role.x;
    const cy = Number.isFinite(warlord?.y) ? warlord.y : leaderWs.role.y;

    const picked = [];
    const pickedIds = new Set();
    const curTeam = gameplay.social?.team?.(leaderWs);
    if (curTeam?.members?.length) {
      for (const mid of curTeam.members) {
        if (mid === leaderWs.role.id) continue;
        const b = activeBots.get(mid);
        if (b?.ws?.ready && !b.ws.detached && !b.ws.duel) {
          picked.push(b);
          pickedIds.add(mid);
          if (picked.length >= maxHelpers) break;
        }
      }
    }

    const tryRecruitFrom = (iter, combatOnly) => {
      for (const b of iter) {
        if (picked.length >= maxHelpers) break;
        if (!b?.ws?.ready || b.ws.detached || b.ws.duel || pickedIds.has(b.ws.role.id)) continue;
        if (combatOnly && !['boss_hunter', 'farm', 'patrol', 'qinggong'].includes(b.persona)) continue;
        const otherTeam = gameplay.social?.team?.(b.ws);
        if (otherTeam && otherTeam.leader !== leaderWs.role.id) continue;
        picked.push(b);
        pickedIds.add(b.ws.role.id);
      }
    };

    const sameSceneBots = botsByScene.get(targetScene);
    if (sameSceneBots) tryRecruitFrom(sameSceneBots, true);
    if (picked.length < maxHelpers) tryRecruitFrom(activeBots.values(), true);
    if (picked.length < maxHelpers) tryRecruitFrom(activeBots.values(), false);

    const offsets = [
      { dx: -2, dy: -1 },
      { dx: 2, dy: -1 },
      { dx: 0, dy: 2 },
      { dx: -2, dy: 2 },
    ];
    const out = [];
    for (let i = 0; i < picked.length; i++) {
      const bot = picked[i];
      const off = offsets[i % offsets.length];
      gameplay.social?.joinTeam?.(leaderWs, bot.ws);
      gameplay.meditation.stop(bot.ws);
      if (bot.ws.role.mounts) bot.ws.role.mounts.rideId = 0;
      placeBotInScene(bot.ws, targetScene, cx + off.dx, cy + off.dy);
      startBotAutoHunt(bot.ws);
      if (bot.ws.auto && warlord?.id) {
        bot.ws.auto.target = warlord.id;
        bot.ws.auto.x = cx;
        bot.ws.auto.y = cy;
      }
      bot.nextThinkAt = now();
      out.push({ id: bot.ws.role.id, name: bot.ws.role.name, level: bot.ws.role.level, party: bot.ws.role.party });
    }

    if (out.length > 0 && leaderWs.ready) {
      const captain = picked[0].ws.role;
      const cry = BOUNTY_SQUAD_CRIES[captain.id % BOUNTY_SQUAD_CRIES.length];
      send(leaderWs, 108, w => w.u8(1).u32(captain.id).str(captain.name).str(cry));
    }
    return out;
  }

  function collectOnlineHumans() {
    const humans = [];
    for (const p of clients) {
      if (!p.isBot && p.ready && p.role) humans.push(p);
    }
    return humans;
  }

  function pickBotInScenes(sceneSet) {
    let chosen = null;
    let seen = 0;
    for (const scId of sceneSet) {
      const set = botsByScene.get(scId);
      if (!set) continue;
      for (const b of set) {
        if (!b.ws.ready) continue;
        seen++;
        if (Math.floor(Math.random() * seen) === 0) chosen = b;
      }
    }
    if (chosen) return chosen;
    seen = 0;
    for (const b of activeBots.values()) {
      if (!b.ws.ready) continue;
      seen++;
      if (Math.floor(Math.random() * seen) === 0) chosen = b;
    }
    return chosen;
  }

  function maybeChat(t) {
    const cfg = state();
    if (!cfg.chatEnabled || !cfg.autoRun || activeBots.size === 0) return;
    if (t - lastChatAt < nextChatGapMs) return;
    lastChatAt = t;
    nextChatGapMs = randInt(10000, 20000);

    const humans = collectOnlineHumans();
    if (!humans.length) return;

    const humanScenes = new Set();
    for (let i = 0; i < humans.length; i++) humanScenes.add(humans[i].role.scene);
    const speaker = pickBotInScenes(humanScenes);
    if (!speaker || !speaker.ws.ready) return;

    const r = speaker.ws.role;
    let pool = speaker.mode === 'hunt' ? botCatalog.chatHunt : botCatalog.chatTown;
    if (speaker.persona === 'merchant' && botCatalog.chatMerchant?.length) pool = botCatalog.chatMerchant;
    else if ((speaker.persona === 'meditate' || speaker.persona === 'songtu') && botCatalog.chatMeditate?.length) pool = botCatalog.chatMeditate;
    else if (speaker.persona === 'duelist' && speaker.ws.duel && botCatalog.chatDuel?.length) pool = botCatalog.chatDuel;

    const line = pick(pool);
    if (!line) return;

    const inHumanScene = humanScenes.has(r.scene);
    const channel = inHumanScene && Math.random() < 0.75 ? 1 : 0;
    for (const peer of humans) {
      if (channel === 0 || peer.role.scene === r.scene) {
        send(peer, 108, w => w.u8(channel).u32(r.id).str(r.name).str(line));
      }
    }
  }

  const RESTRICTED_TEAM_SCENES = (() => {
    const s = new Set([20197, 20215, 20222]);
    try {
      const inst = require('../../data/instances.json');
      for (const dg of inst.dungeons || []) {
        for (const fl of dg.floors || []) s.add(fl);
      }
    } catch {}
    return s;
  })();

  const pendingReplies = [];
  let lastHumanReplyAt = 0;

  function buildHumanChatReply(humanName, text) {
    const q = String(text || '').toLowerCase();
    if (/(^|\s)(chào|xin chào|hello|hi|chao|alo)(\s|!|\?|$)/u.test(q)) {
      return pick([
        `Chào đại hiệp ${humanName}, chúc huynh đài hành tẩu giang hồ đại cát!`,
        `Hảo hữu ${humanName} mới lên mạng đó à, cùng đi săn BOSS Hoàng Kim không?`,
        `Chào ${humanName}! Hôm nay Tương Dương đông vui quá!`,
      ]);
    }
    if (/(boss|hoàng kim|săn)/u.test(q)) {
      return pick([
        `Đại hiệp ${humanName} gõ /boss là xem được tọa độ BOSS Hoàng Kim ngay đó!`,
        `Nghe đồn BOSS Hoàng Kim vừa xuất hiện, lập tổ đội cùng săn thôi ${humanName}!`,
        `Đội ta cũng đang tìm BOSS Hoàng Kim kiếm Rương Tử Kim và mốc Nạp VNG đây!`,
      ]);
    }
    if (/(^|\s)(pt|tổ đội|kéo|train|luyện công)(\s|!|\?|$)/u.test(q)) {
      return pick([
        `Đại hiệp ${humanName} cứ mời tổ đội đi, tại hạ theo hộ pháp dọn quái giúp ngay!`,
        `Mời tổ đội đi huynh đài, đồng đội hạ quái đại hiệp vẫn hưởng trọn EXP và vật phẩm!`,
      ]);
    }
    if (/(bang|vào bang|xin slot)/u.test(q)) {
      return pick([
        `Các bang lớn đều đang bật tự động duyệt đó ${humanName}, mở bảng Bang (phím G) xin vào là được ngay!`,
        `Hoan nghênh đại hiệp ${humanName} gia nhập bang hội cùng xưng bá võ lâm!`,
      ]);
    }
    if (/(tỷ võ|tyvo|pk|solo|đấu)/u.test(q)) {
      return pick([
        `Muốn so tài cao thấp thì đứng gần hoặc gõ /tyvo kèm tên tại hạ nhé ${humanName}!`,
        `Võ học vô biên, đại hiệp ${humanName} cứ gõ /tyvo là chúng ta tỷ thí ngay!`,
      ]);
    }
    if (/(code|giftcode|quà|nạp|vip)/u.test(q)) {
      return pick([
        `Đại hiệp ${humanName} mở mục Nhận Quà hoặc gõ /code nhận trọn bộ Giftcode miễn phí nhé!`,
        `Cổng Nạp VNG Pay ở /nap-tien/ miễn phí 100%, nhớ kích hoạt Thẻ Tuần và Thẻ Tháng nhận lương mỗi ngày!`,
      ]);
    }
    return null;
  }

  function onHumanChat(ws, channel, text) {
    const cfg = state();
    if (!cfg.enabled || !cfg.autoRun || !cfg.chatEnabled || activeBots.size === 0) return false;
    if (!ws || ws.isBot || !ws.ready || !ws.role) return false;
    const t = now();
    if (t - lastHumanReplyAt < 6000 || pendingReplies.length >= 3) return false;
    const line = buildHumanChatReply(ws.role.name, text);
    if (!line) return false;

    const sameSceneSet = botsByScene.get(ws.role.scene);
    let speaker = null;
    let seenSame = 0;
    if (sameSceneSet) {
      for (const b of sameSceneSet) {
        if (!b.ws.ready) continue;
        seenSame++;
        if (Math.floor(Math.random() * seenSame) === 0) speaker = b;
      }
    }
    if (!speaker && channel === 0) {
      let seenAny = 0;
      for (const b of activeBots.values()) {
        if (!b.ws.ready) continue;
        seenAny++;
        if (Math.floor(Math.random() * seenAny) === 0) speaker = b;
      }
    }
    if (!speaker) return false;

    lastHumanReplyAt = t;
    const replyChannel = seenSame > 0 && channel !== 0 ? 1 : 0;
    pendingReplies.push({
      dueAt: t + randInt(800, 1800),
      botId: speaker.ws.role.id,
      channel: replyChannel,
      scene: speaker.ws.role.scene,
      line,
    });
    return true;
  }

  function flushChatReplies(t) {
    if (!pendingReplies.length) return;
    const humans = collectOnlineHumans();
    for (let i = pendingReplies.length - 1; i >= 0; i--) {
      const item = pendingReplies[i];
      if (t < item.dueAt) continue;
      pendingReplies.splice(i, 1);
      const bot = activeBots.get(item.botId);
      if (!bot?.ws?.ready || !bot.ws.role) continue;
      for (const peer of humans) {
        if (item.channel === 0 || peer.role.scene === bot.ws.role.scene) {
          send(peer, 108, w => w.u8(item.channel).u32(bot.ws.role.id).str(bot.ws.role.name).str(item.line));
        }
      }
    }
  }

  // Pairs up songtu bots (opposite sex in same scene) using O(sceneBots) botsByScene index!
  function findSongTuPartner(bot) {
    const r = bot.ws.role;
    if (bot.partnerId) {
      const p = activeBots.get(bot.partnerId);
      if (p && p.ws.ready && p.ws.role.scene === r.scene) return p;
      bot.partnerId = 0;
    }
    const localBots = botsByScene.get(r.scene);
    if (!localBots) return null;
    for (const other of localBots) {
      if (other === bot || !other.ws.ready || other.ws.role.scene !== r.scene) continue;
      if (other.persona === 'songtu' && other.ws.role.sex !== r.sex && (!other.partnerId || other.partnerId === r.id)) {
        bot.partnerId = other.ws.role.id;
        other.partnerId = r.id;
        return other;
      }
    }
    return null;
  }

  function thinkOne(bot, t) {
    const ws = bot.ws;
    const r = ws.role;
    if (!ws.ready || ws.detached || !r) return;
    pruneBotCombatState(r, t);

    // 1. Recover if dead
    const maxHp = gameplay.stats(r).hp;
    if ((r.combat?.hp ?? maxHp) <= 0) {
      if (!bot.deadSince) bot.deadSince = t;
      if (t - bot.deadSince >= 3500) {
        bot.deadSince = 0;
        gameplay.death.revive(ws, 0, true);
        r.combat.hp = maxHp;
        r.combat.mp = gameplay.stats(r).mp;
        if (ws.entity) {
          for (const peer of world.observers(ws.entity)) {
            if (!peer.isBot) send(peer, 110, w => w.u32(r.id).i32(r.combat.hp).i32(maxHp));
          }
        }
      }
      return;
    }
    bot.deadSince = 0;

    // Keep MP & out-of-PvP HP topped up
    const maxMp = gameplay.stats(r).mp;
    if ((r.combat?.mp ?? maxMp) < maxMp * 0.35) r.combat.mp = maxMp;
    if (!ws.duel && (r.combat?.hp ?? maxHp) < maxHp * 0.45 && t > (r.combat?.pvpUntil || 0)) {
      r.combat.hp = maxHp;
      if (ws.entity) {
        for (const peer of world.observers(ws.entity)) {
          if (!peer.isBot) send(peer, 110, w => w.u32(r.id).i32(r.combat.hp).i32(maxHp));
        }
      }
    }

    if (t < bot.walkUntil || gameplay.jump.flying(ws)) return;

    // 2. Follow human team leader if grouped with a real player (O(1) owners lookup, never follow into Arena, Hoa Sơn, or Dungeons)!
    const team = gameplay.social.team(ws);
    if (team && team.leader !== r.id) {
      const cand = owners.get(team.leader);
      const leaderWs = (cand && !cand.isBot && cand.ready && cand.role?.id === team.leader) ? cand : null;
      const leaderScene = leaderWs?.role?.scene;
      const leaderInInstance = Boolean(leaderWs?.place || (leaderWs?.entity?.place && leaderWs.entity.place !== leaderScene));
      if (leaderWs && !leaderInInstance && !RESTRICTED_TEAM_SCENES.has(leaderScene)) {
        if (leaderScene !== r.scene && scenes.has(leaderScene)) {
          placeBotInScene(ws, leaderScene, leaderWs.role.x + randInt(-2, 2), leaderWs.role.y + randInt(-2, 2));
          return;
        }
        const dist = Math.max(Math.abs(leaderWs.role.x - r.x), Math.abs(leaderWs.role.y - r.y));
        if (dist > 6) {
          gameplay.auto.stop(ws);
          walkToward(ws, leaderWs.role.x + randInt(-2, 2), leaderWs.role.y + randInt(-2, 2), 10);
          return;
        }
        const activeWarlord = gameplay.bounty?.activeWarlordInScene?.(r.scene);
        if (activeWarlord && Math.max(Math.abs(activeWarlord.x - r.x), Math.abs(activeWarlord.y - r.y)) <= 18) {
          if (Math.max(Math.abs(activeWarlord.x - r.x), Math.abs(activeWarlord.y - r.y)) > 3) {
            walkToward(ws, activeWarlord.x + randInt(-1, 1), activeWarlord.y + randInt(-1, 1), 6);
          } else {
            castSectSkillAtActor(ws, activeWarlord);
          }
        }
        if (!ws.auto) startBotAutoHunt(ws);
        return;
      }
    }

    // 3. Active 1v1 Tỷ Võ Sparring Match (vs another Clone AI OR vs a Human Player via /tyvo)!
    if (ws.duel) {
      const opp = activeBots.get(ws.duel.oppId)?.ws || owners.get(ws.duel.oppId);
      if (opp && opp.ready && opp.role?.scene === r.scene) {
        const dist = Math.max(Math.abs(opp.role.x - r.x), Math.abs(opp.role.y - r.y));
        if (dist > 3) {
          walkToward(ws, opp.role.x, opp.role.y, 6);
        } else {
          castSectSkillAt(ws, opp);
        }
        bot.nextThinkAt = t + randInt(900, 1500);
        return;
      }
    }

    // 4. Rally against nearby World Event / Golden Bosses / 5★ Bounty Warlords (only combat personas so peaceful town dwellers don't swarm 60 AoEs on 1 tile!)
    if (['farm', 'boss_hunter', 'patrol'].includes(bot.persona)) {
      const warlord = gameplay.bounty?.activeWarlordInScene?.(r.scene);
      if (warlord && Math.max(Math.abs(warlord.x - r.x), Math.abs(warlord.y - r.y)) <= 26) {
        if (r.meditating) gameplay.meditation.stop(ws);
        if (Math.max(Math.abs(warlord.x - r.x), Math.abs(warlord.y - r.y)) > 3) {
          walkToward(ws, warlord.x + randInt(-2, 2), warlord.y + randInt(-2, 2), 8);
        } else {
          castSectSkillAtActor(ws, warlord);
        }
        if (!ws.auto) startBotAutoHunt(ws);
        return;
      }
      if (gameplay.hasActiveEventMob?.(r.scene, r.x, r.y, 26)) {
        if (r.meditating) gameplay.meditation.stop(ws);
        if (!ws.auto) startBotAutoHunt(ws);
        else ws.auto.deadline = t + 240 * 60000;
        return;
      }
    }

    // 5. Persona-specific AI behaviors!
    switch (bot.persona) {
      // --- A. MERCHANT: Portable Market Stall in Tương Dương ---
      case 'merchant': {
        if (ws.auto) gameplay.auto.stop(ws);
        // Auto-restock stall if buyers bought items!
        if (!r.stall?.rows?.length || r.stall.rows.length < 3) {
          seedMerchantStall(r, bot.index);
        }
        // Small stroll around stall spot every ~25s so marketplace feels alive
        if (Math.random() < 0.22) {
          const pt = nearestWalkable(r.scene, bot.goalX + randInt(-3, 3), bot.goalY + randInt(-3, 3)) || { x: r.x, y: r.y };
          walkToward(ws, pt.x, pt.y, 4);
        }
        bot.nextThinkAt = t + randInt(6000, 12000);
        return;
      }

      // --- B. MEDITATE & SONG TU: Peaceful Meditation & Couple Cultivation ---
      case 'meditate':
      case 'songtu': {
        if (r.meditating) {
          if (t < bot.meditateUntil) {
            bot.nextThinkAt = Math.min(bot.meditateUntil, t + 6000);
            return;
          }
          // Stand up, stretch / walk a few steps, then sit back down!
          gameplay.meditation.stop(ws);
          if (bot.persona === 'songtu') {
            const partner = findSongTuPartner(bot);
            if (partner) {
              const px = partner.ws.role.x + (r.sex === 0 ? -1 : 1);
              const py = partner.ws.role.y;
              walkToward(ws, px, py, 6);
              bot.nextThinkAt = t + 2200;
              return;
            }
          }
          const pt = nearestWalkable(r.scene, r.x + randInt(-6, 6), r.y + randInt(-6, 6)) || { x: r.x, y: r.y };
          walkToward(ws, pt.x, pt.y, 6);
          bot.nextThinkAt = t + randInt(2500, 4500);
          return;
        }
        if (bot.persona === 'songtu') {
          const partner = findSongTuPartner(bot);
          if (partner && Math.max(Math.abs(partner.ws.role.x - r.x), Math.abs(partner.ws.role.y - r.y)) > 3) {
            walkToward(ws, partner.ws.role.x + 1, partner.ws.role.y, 8);
            return;
          }
        }
        startSitting(ws, bot, randInt(28000, 65000));
        bot.nextThinkAt = t + 6000;
        return;
      }

      // --- C. QINGGONG: Mid-air Lăng Ba Vi Bộ Acrobatics ---
      case 'qinggong': {
        if (ws.auto) gameplay.auto.stop(ws);
        ensureMounted(ws);
        const dest = r.scene === 20002
          ? pick(botCatalog.townScenes[0].waypoints)
          : randomWalkable(r.scene);
        const tx = dest.x + randInt(-5, 5), ty = dest.y + randInt(-5, 5);
        if (Math.random() < 0.65 && tryQinggongJump(ws, tx, ty)) {
          bot.nextThinkAt = t + randInt(2600, 4800);
          return;
        }
        walkToward(ws, tx, ty, randInt(7, 12));
        return;
      }

      // --- D. DUELIST: 1v1 Friendly Sparring at Martial Plazas ---
      case 'duelist': {
        if (ws.auto) gameplay.auto.stop(ws);
        // Look for another free duelist in the same scene within 16 tiles via O(sceneBots) index!
        let rival = null;
        const localBots = botsByScene.get(r.scene);
        if (localBots) {
          for (const other of localBots) {
            if (other === bot || !other.ws.ready || other.ws.duel || other.ws.role.scene !== r.scene) continue;
            if (other.persona === 'duelist' && Math.max(Math.abs(other.ws.role.x - r.x), Math.abs(other.ws.role.y - r.y)) <= 16) {
              rival = other;
              break;
            }
          }
        }
        if (rival && gameplay.duel) {
          const dist = Math.max(Math.abs(rival.ws.role.x - r.x), Math.abs(rival.ws.role.y - r.y));
          if (dist > 4) {
            walkToward(ws, rival.ws.role.x + 1, rival.ws.role.y, 7);
            return;
          }
          if (r.mounts) r.mounts.rideId = 0;
          if (rival.ws.role.mounts) rival.ws.role.mounts.rideId = 0;
          broadcastLook(ws);
          broadcastLook(rival.ws);
          if (gameplay.duel.invite(ws, rival.ws.role.id) === '') {
            gameplay.duel.respond(rival.ws, true);
            bot.nextThinkAt = t + 900;
            rival.nextThinkAt = t + 1100;
            return;
          }
        }
        // Patrol plaza waiting for next sparring bout
        const pt = nearestWalkable(r.scene, bot.goalX + randInt(-6, 6), bot.goalY + randInt(-6, 6)) || randomWalkable(r.scene);
        walkToward(ws, pt.x, pt.y, 6);
        bot.nextThinkAt = t + randInt(3000, 5500);
        return;
      }

      // --- E. HORSE TAMER: Ranch & Mount Showcase Riders ---
      case 'horse_tamer': {
        if (r.mounts?.list?.length > 1 && t >= bot.nextMountSwapAt) {
          bot.nextMountSwapAt = t + randInt(20000, 45000);
          const curIdx = r.mounts.list.findIndex(m => m.id === r.mounts.rideId);
          const nextMount = r.mounts.list[(curIdx + 1) % r.mounts.list.length];
          r.mounts.rideId = nextMount.id;
          broadcastLook(ws);
        } else {
          ensureMounted(ws);
        }
        const pt = randomWalkable(r.scene);
        walkToward(ws, pt.x, pt.y, randInt(8, 13));
        return;
      }

      // --- F. NPC QUESTER & PATROL: Town Errands, Story Map Hops & Guild Patrols ---
      case 'npc_quester':
      case 'patrol': {
        if (ws.auto) gameplay.auto.stop(ws);
        ensureMounted(ws);
        // Questers occasionally travel to another map as if progressing main story!
        if (bot.persona === 'npc_quester' && state().distribution !== 'tuongduong' && t >= bot.nextModeSwapAt) {
          bot.nextModeSwapAt = t + randInt(150_000, 320_000);
          const pool = availableWorldPool();
          if (pool.length && Math.random() < 0.35) {
            const destScene = r.scene === 20002 ? pick(pool).scene : 20002;
            const pt = destScene === 20002 ? pick(botCatalog.townScenes[0].waypoints) : randomWalkable(destScene);
            bot.mode = destScene === 20002 ? 'town' : 'hunt';
            bot.goalX = pt.x; bot.goalY = pt.y;
            placeBotInScene(ws, destScene, pt.x, pt.y);
            return;
          }
        }
        const sc = scenes.get(r.scene);
        const dist = Math.max(Math.abs(bot.goalX - r.x), Math.abs(bot.goalY - r.y));
        if (dist > 2) {
          if (walkToward(ws, bot.goalX, bot.goalY, randInt(6, 11)) > 0) return;
        }
        // Pick next NPC in this scene (or town waypoint / random patrol point)
        if (r.scene === 20002) {
          const wps = botCatalog.townScenes[0].waypoints;
          bot.waypointIdx = (bot.waypointIdx + randInt(1, wps.length - 1)) % wps.length;
          const wp = wps[bot.waypointIdx];
          const pt = nearestWalkable(20002, wp.x + randInt(-4, 4), wp.y + randInt(-4, 4)) || wp;
          bot.goalX = pt.x; bot.goalY = pt.y;
        } else if (sc?.npcs?.length) {
          const npc = pick(sc.npcs);
          const pt = nearestWalkable(r.scene, npc.x + randInt(-3, 3), npc.y + randInt(-3, 3)) || randomWalkable(r.scene);
          bot.goalX = pt.x; bot.goalY = pt.y;
        } else {
          const pt = randomWalkable(r.scene);
          bot.goalX = pt.x; bot.goalY = pt.y;
        }
        bot.nextThinkAt = t + randInt(2800, 6500);
        return;
      }

      // --- G. FARM & BOSS HUNTER: Monster Grinding & Boss Hunting Squads ---
      case 'boss_hunter':
      case 'farm':
      default: {
        // Boss hunters walk toward active Golden Bosses / Map Event bosses in the same scene via O(1) activeHuntingTargets!
        if (bot.persona === 'boss_hunter' && t >= bot.nextModeSwapAt) {
          bot.nextModeSwapAt = t + randInt(15_000, 35_000);
          const targets = gameplay.worldEvents?.activeHuntingTargets
            ? gameplay.worldEvents.activeHuntingTargets(r.scene)
            : (gameplay.worldEvents?.status?.()?.goldenBosses || []).filter(b => b.sceneId === r.scene);
          const localBoss = targets.find(b => b.isBoss) || targets[0] || null;
          if (localBoss && Math.max(Math.abs(localBoss.x - r.x), Math.abs(localBoss.y - r.y)) > 8) {
            walkToward(ws, localBoss.x + randInt(-3, 3), localBoss.y + randInt(-3, 3), 12);
            startBotAutoHunt(ws);
            return;
          }
        }
        if (!ws.auto) {
          const pt = randomWalkable(r.scene);
          walkToward(ws, pt.x, pt.y, randInt(7, 12));
          startBotAutoHunt(ws);
          return;
        }
        ws.auto.deadline = t + 240 * 60000;
        if (!ws.auto.target) {
          // Occasional Qinggong leap to next monster pack!
          const pt = randomWalkable(r.scene);
          if (r.known?.[58007] && Math.random() < 0.2 && tryQinggongJump(ws, pt.x, pt.y)) {
            ws.auto.x = pt.x;
            ws.auto.y = pt.y;
            return;
          }
          const moved = walkToward(ws, pt.x, pt.y, randInt(6, 11));
          if (moved > 0) {
            ws.auto.x = r.x;
            ws.auto.y = r.y;
          }
        }
      }
    }
  }

  let lastSweep = 0;
  let lastBossRallyAt = 0;
  function rallyBossHuntersToWatchedScenes(humanScenes, t) {
    if (t - lastBossRallyAt < 12000) return;
    lastBossRallyAt = t;
    if (state().distribution === 'tuongduong') return;
    const rawTargets = gameplay.worldEvents?.activeHuntingTargets
      ? gameplay.worldEvents.activeHuntingTargets(null)
      : (gameplay.worldEvents?.status?.()?.goldenBosses || []);
    const bosses = [];
    for (let i = 0; i < rawTargets.length; i++) {
      const b = rawTargets[i];
      if (humanScenes.has(b.sceneId) && scenes.has(b.sceneId)) bosses.push(b);
    }
    if (!bosses.length) return;
    const prioritized = bosses.filter(b => b.isBoss);
    const targetBoss = pick(prioritized.length ? prioritized : bosses);
    let localHunters = 0;
    const localSet = botsByScene.get(targetBoss.sceneId);
    if (localSet) {
      for (const b of localSet) {
        if (b.persona === 'boss_hunter' && b.ws.ready && !b.ws.duel) localHunters++;
      }
    }
    if (localHunters >= 4) return;
    const need = Math.min(2, 4 - localHunters);
    const recruits = [];
    for (const bot of activeBots.values()) {
      if (bot.persona !== 'boss_hunter' || !bot.ws.ready || bot.ws.duel) continue;
      if (humanScenes.has(bot.ws.role.scene)) continue;
      if (gameplay.social?.team?.(bot.ws)) continue;
      recruits.push(bot);
      if (recruits.length >= need) break;
    }
    for (let i = 0; i < recruits.length; i++) {
      const recruit = recruits[i];
      placeBotInScene(recruit.ws, targetBoss.sceneId, targetBoss.x + randInt(-4, 4), targetBoss.y + randInt(-4, 4));
      startBotAutoHunt(recruit.ws);
    }
  }

  function tick(watchedScenes = null) {
    const t = now();
    if (t - lastSweep < 200) return;
    lastSweep = t;
    const cfg = state();
    if (!cfg.enabled || !cfg.autoRun || activeBots.size === 0) return;

    let humanScenes = watchedScenes;
    if (!humanScenes) {
      humanScenes = new Set();
      for (const p of clients) if (!p.isBot && p.ready && p.role) humanScenes.add(p.role.scene);
    }
    if (humanScenes.size === 0) return;

    rallyBossHuntersToWatchedScenes(humanScenes, t);
    flushChatReplies(t);

    // O(watchedBots) lookup via botsByScene instead of scanning all 320–600 activeBots every 200ms!
    watchedScratch.length = 0;
    for (const p of clients) {
      if (p.isBot || !p.ready || !p.role) continue;
      const tm = gameplay.social?.team?.(p);
      if (tm && tm.leader === p.role.id && tm.members.length > 1) {
        for (let i = 0; i < tm.members.length; i++) {
          const mid = tm.members[i];
          if (mid === p.role.id) continue;
          const b = activeBots.get(mid);
          if (b && b.ws.ready && !b.ws.detached && !humanScenes.has(b.ws.role?.scene)) {
            watchedScratch.push(b);
          }
        }
      }
    }
    for (const scId of humanScenes) {
      const set = botsByScene.get(scId);
      if (!set || set.size === 0) continue;
      let dummyChecked = false;
      for (const bot of set) {
        if (!bot.ws.ready || bot.ws.detached || !bot.ws.role) continue;
        if (bot.ws.role.scene !== scId) {
          // Sync index if an external caller mutated role.scene directly (e.g. test harness)
          indexBotScene(bot, bot.ws.role.scene);
          if (!humanScenes.has(bot.ws.role.scene)) continue;
        }
        if (!dummyChecked) {
          dummyChecked = true;
          gameplay.dummy(bot.ws);
        }
        watchedScratch.push(bot);
      }
    }
    const totalWatched = watchedScratch.length;
    if (!totalWatched) return;

    const maxPerSweep = Math.min(totalWatched, 14);
    let processed = 0;
    for (let i = 0; i < totalWatched && processed < maxPerSweep; i++) {
      const idx = (sweepCursor + i) % totalWatched;
      const bot = watchedScratch[idx];
      if (t < bot.nextThinkAt) continue;
      bot.nextThinkAt = t + randInt(1600, 3400);
      processed++;
      try {
        thinkOne(bot, t);
      } catch (e) {
        console.error('clone bot tick', e.message);
      }
    }
    sweepCursor = (sweepCursor + maxPerSweep) % Math.max(1, totalWatched);
    watchedScratch.length = 0; // release references immediately after sweep
    maybeChat(t);
  }

  function spawnCount(targetCount, options = {}) {
    const max = botCatalog.maxBots || 600;
    const want = Math.max(0, Math.min(max, Math.floor(Number(targetCount) || 0)));
    const cfg = state();
    if (options.distribution && DISTRIBUTIONS.includes(options.distribution)) {
      cfg.distribution = options.distribution;
    }
    cfg.targetCount = want;
    cfg.enabled = want > 0;
    if (options.autoRun !== undefined) cfg.autoRun = !!options.autoRun;
    if (options.chatEnabled !== undefined) cfg.chatEnabled = !!options.chatEnabled;

    let clones = cloneRoles();
    const usedNames = new Set((getDb().roles || []).map(r => String(r.name || '').toLowerCase()));
    while (clones.length < want) {
      const idx = clones.length;
      const name = uniqueCloneName(idx, usedNames);
      const preset = botCatalog.presets[idx % botCatalog.presets.length];
      const party = idx < botCatalog.presets.length ? (preset.party || ((idx % 6) + 1)) : ((idx % 6) + 1);
      const sex = [1, 2, 6].includes(party) ? 0 : 1;
      const role = createRole({
        account: `${botCatalog.accountPrefix}${idx + 1}`,
        name,
        party,
        head: (idx < botCatalog.presets.length && preset.head) || (sex ? 30 + (idx % 10) : 10 + (idx % 10)),
        sex,
      });
      outfitClone(role, idx);
      clones.push(role);
    }

    organizeCloneGuilds();

    const desiredIds = new Set(clones.slice(0, want).map(r => r.id));
    for (const roleId of [...activeBots.keys()]) {
      if (!desiredIds.has(roleId)) disconnectBot(roleId);
    }

    clones.slice(0, want).forEach((role, idx) => {
      if (!activeBots.has(role.id)) {
        connectBot(role, idx);
      } else if (options.reposition) {
        const assign = chooseInitialAssignment(role, idx, cfg.distribution);
        const bot = activeBots.get(role.id);
        bot.mode = assign.mode;
        bot.persona = assign.persona;
        bot.waypointIdx = assign.waypointIdx;
        bot.goalX = assign.x;
        bot.goalY = assign.y;
        bot.partnerId = 0;
        placeBotInScene(bot.ws, assign.scene, assign.x, assign.y);
        if (cfg.autoRun) {
          if (assign.persona === 'farm' || assign.persona === 'boss_hunter') startBotAutoHunt(bot.ws);
          else if (assign.persona === 'meditate' || assign.persona === 'songtu') startSitting(bot.ws, bot, randInt(25000, 55000));
        }
      }
    });

    titles?.sync?.();
    markStatusDirty();
    save();
    return status();
  }

  function addMore(delta, options = {}) {
    const cur = activeBots.size;
    return spawnCount(cur + Math.max(1, Number(delta) || 1), options);
  }

  function disconnectAll() {
    const cfg = state();
    cfg.enabled = false;
    cfg.targetCount = 0;
    pendingReplies.length = 0;
    for (const id of [...activeBots.keys()]) disconnectBot(id);
    botsByScene.clear();
    watchedScratch.length = 0;
    markStatusDirty();
    save();
    return status();
  }

  function gatherAll(sceneId = 20002, centerX = null, centerY = null) {
    if (!scenes.has(sceneId)) return status();
    const townWps = sceneId === 20002 ? botCatalog.townScenes[0].waypoints : null;
    let idx = 0;
    for (const bot of activeBots.values()) {
      let tx, ty;
      if (Number.isFinite(centerX) && Number.isFinite(centerY)) {
        tx = centerX + randInt(-10, 10);
        ty = centerY + randInt(-10, 10);
      } else if (townWps) {
        const wp = townWps[idx % townWps.length];
        tx = wp.x + randInt(-5, 5);
        ty = wp.y + randInt(-5, 5);
      } else {
        const pt = randomWalkable(sceneId);
        tx = pt.x;
        ty = pt.y;
      }
      bot.mode = sceneId === 20002 ? 'town' : 'hunt';
      bot.persona = choosePersonaForIndex(idx, sceneId);
      bot.goalX = tx;
      bot.goalY = ty;
      placeBotInScene(bot.ws, sceneId, tx, ty);
      if (state().autoRun) {
        if (bot.persona === 'farm' || bot.persona === 'boss_hunter') startBotAutoHunt(bot.ws);
        else if (bot.persona === 'meditate' || bot.persona === 'songtu') startSitting(bot.ws, bot, randInt(25000, 55000));
      }
      idx++;
    }
    state().distribution = sceneId === 20002 ? 'tuongduong' : 'hunting';
    titles?.sync?.();
    markStatusDirty();
    save();
    return status();
  }

  function purgeAll() {
    disconnectAll();
    const clones = cloneRoles();
    const cloneIds = new Set(clones.map(r => r.id));
    for (const cid of cloneIds) {
      gameplay.guild?.removeRole?.(cid);
      gameplay.social?.removeRole?.(cid);
      gameplay.mentor?.removeRole?.(cid);
      gameplay.wedding?.removeRole?.(cid);
    }
    for (const r of getDb().roles || []) {
      if (r.guildData) {
        if (cloneIds.has(r.id)) delete r.guildData;
        else {
          r.guildData.members = (r.guildData.members || []).filter(m => !cloneIds.has(m.id));
          r.guildData.applies = (r.guildData.applies || []).filter(a => !cloneIds.has(a.id));
        }
      }
      if (Array.isArray(r.friends)) {
        r.friends = r.friends.filter(fid => !cloneIds.has(fid));
      }
    }
    for (const c of clones) removeRole(c);
    markStatusDirty();
    save();
    return status();
  }

  function setOptions({ autoRun, chatEnabled, distribution } = {}) {
    const cfg = state();
    if (autoRun !== undefined) {
      cfg.autoRun = !!autoRun;
      if (!cfg.autoRun) {
        for (const bot of activeBots.values()) {
          gameplay.auto.stop(bot.ws);
          gameplay.meditation.stop(bot.ws);
        }
      }
    }
    if (chatEnabled !== undefined) cfg.chatEnabled = !!chatEnabled;
    if (distribution && DISTRIBUTIONS.includes(distribution)) {
      cfg.distribution = distribution;
      if (activeBots.size > 0) spawnCount(activeBots.size, { distribution, reposition: true });
    }
    markStatusDirty();
    save();
    return status();
  }

  function restore() {
    const envCount = Number(process.env.CLONE_BOTS || 0);
    const cfg = state();
    if (envCount > 0) {
      spawnCount(envCount);
    } else if (cfg.enabled && cfg.targetCount > 0) {
      spawnCount(cfg.targetCount);
    }
  }

  function status() {
    const cfg = state();
    const allRoles = getDb().roles || [];
    if (!statusDirty && cachedStatus && cachedRolesRef === allRoles && cachedRolesLen === allRoles.length) {
      return cachedStatus;
    }
    let totalClones = 0;
    for (let i = 0; i < allRoles.length; i++) {
      if (isCloneRole(allRoles[i])) totalClones++;
    }
    const byScene = new Map();
    const byPersona = new Map();
    for (const meta of Object.values(PERSONA_META)) {
      byPersona.set(meta.key, { key: meta.key, label: meta.label, count: 0 });
    }
    for (const bot of activeBots.values()) {
      const scId = bot.ws.role?.scene || 0;
      if (scId && bot.indexedScene !== scId) indexBotScene(bot, scId);
      let cur = byScene.get(scId);
      if (!cur) {
        cur = { sceneId: scId, name: scenes.get(scId)?.name || `#${scId}`, count: 0 };
        byScene.set(scId, cur);
      }
      cur.count++;

      let pEntry = byPersona.get(bot.persona);
      if (!pEntry) {
        pEntry = { key: bot.persona, label: bot.persona, count: 0 };
        byPersona.set(bot.persona, pEntry);
      }
      pEntry.count++;
    }
    cachedRolesRef = allRoles;
    cachedRolesLen = allRoles.length;
    statusDirty = false;
    cachedStatus = {
      enabled: cfg.enabled,
      autoRun: cfg.autoRun !== false,
      chatEnabled: cfg.chatEnabled !== false,
      distribution: cfg.distribution || 'all_maps',
      targetCount: cfg.targetCount || 0,
      totalClones,
      onlineClones: activeBots.size,
      maxBots: botCatalog.maxBots || 600,
      mapCount: byScene.size,
      activities: [...byPersona.values()].filter(x => x.count > 0).sort((a, b) => b.count - a.count),
      scenes: [...byScene.values()].sort((a, b) => b.count - a.count),
    };
    return cachedStatus;
  }

  function close() {
    pendingReplies.length = 0;
    for (const id of [...activeBots.keys()]) disconnectBot(id);
    botsByScene.clear();
    watchedScratch.length = 0;
    markStatusDirty();
  }

  function pendingTimerCount() {
    let total = 0;
    for (const bot of activeBots.values()) total += bot.timers?.size || 0;
    return total;
  }

  return {
    isCloneRole,
    PERSONA_META,
    tick,
    restore,
    status,
    spawnCount,
    addMore,
    disconnectAll,
    gatherAll,
    purgeAll,
    setOptions,
    onHumanChat,
    rallyBountySquad,
    castSectSkillAtActor,
    connectBot,
    disconnectBot,
    close,
    pendingTimerCount,
  };
};
module.exports.isCloneRole = isCloneRole;
