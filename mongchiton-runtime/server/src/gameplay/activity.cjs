// Activity panel (Hoạt động), main.js `activity` module + chunk-JPJB2LUO (opcodes) + chunk-R7R6YKHH
// (readers), build 7c1bebf98598:
//   C950 BossInfo (no body)            → S970 Boss: str next, i32 secs, u8 n × {i32 id, str name,
//        u16 level, i32 model, str map, i32 sceneId, i16 x, i16 y, u8 percent (0 = chưa hiện),
//        str killer, i32 killerId, u8 killerOnline, str des, str skill}
//   C951 List u8 tab (1 ngày, 2 phó bản, 3 PK), u16 page → S971 List: u8 tab, u16 page, u16 pages,
//        u8 n × card (layout in chunk-R7R6YKHH `c`)
// BOSS rows come from verified world.json + play.volamcm.com reference tables.
// Card tabs (1 ngày, 2 phó bản, 3 PK) combine verified huodong/*.swf card art ids with LOCAL
// Võ Lâm Chí Mộng VNG schedules/descriptions in server/data/system-events.json and instances.json.
const worldScenes = require('../../../resolved-data/world.json').scenes;
const points = require('../../../resolved-data/volamcm/monster-points.json');
const models = require('../../../resolved-data/volamcm/monster-models.json');
const instancesCatalog = require('../../data/instances.json');
const defaultEventsCfg = require('../../data/system-events.json');

const PAGE_SIZE = 6; // 3×2 card grid in both desktop (chunk-2G7YCRAA) and mobile (m-hoat-dong)

function bossRows() {
  const fuben = new Set(worldScenes.filter(s => s.isFuben).map(s => s.id)), name = new Map(worldScenes.map(s => [s.id, s.name]));
  const rows = [];
  for (const s of worldScenes) {
    const id = s.info?.bossId, model = models[id];
    if (!id || !model || rows.some(r => r.id === id)) continue;
    const lair = Object.entries(points).map(([k, v]) => [Number(k), v.find(p => p.monsterId === id)]).find(([k, p]) => p && !fuben.has(k));
    if (!lair) continue;
    const [sceneId, point] = lair;
    rows.push({ id, name: model.name, model: model.avatarId, sceneId, map: name.get(sceneId) || '', x: point.gridX, y: point.gridY,
      times: String(s.info.time || '').split(',').map(t => t.trim()).filter(t => /^\d{1,2}:\d{2}$/.test(t)),
      des: `Bản đồ: ${s.name}.` + (s.info.time ? ` Giờ xuất hiện: ${s.info.time}.` : '') });
  }
  return rows;
}

function dayKey(t) {
  const d = new Date(t);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}
function monthKey(t) {
  const d = new Date(t);
  return `${d.getFullYear()}-${d.getMonth() + 1}`;
}

module.exports = function activity({
  send,
  clients,
  collision,
  world = null,
  scenes = null,
  actors = () => null,
  events = null,
  onBossKilled = () => {},
  now = () => Date.now(),
}) {
  const rows = bossRows(), killers = new Map(), levels = new Map();
  const cfg = events?.config || defaultEventsCfg;
  const online = id => {
    for (const p of clients || []) {
      if (p.readyState === 1 && p.role?.id === id) return true;
    }
    return false;
  };

  function level(row) {
    if (!levels.has(row.id)) {
      const grid = collision?.maps?.get(row.sceneId);
      levels.set(row.id, grid ? require('./monsters.cjs').spawns(row.sceneId, grid).find(m => m.cfgId === row.id)?.level || 0 : 0);
    }
    return levels.get(row.id);
  }
  function percent(row) {
    const list = actors(row.sceneId);
    if (!list) return 100;                       // lair not loaded yet: the boss spawns with the first visitor
    const alive = [...list.values()].filter(d => d.cfgId === row.id && d.hp > 0 && !d.respawning);
    if (!alive.length) return 0;
    return Math.max(1, Math.floor(100 * Math.max(...alive.map(d => d.hp / d.maxHp))));
  }
  // Next scheduled appearance (local server time) across the verified schedules + VNG boss wave times.
  function next() {
    const t = new Date(now());
    const times = [...new Set([...rows.flatMap(r => r.times), ...(cfg.worldBoss?.times || [])])];
    let best = null;
    for (const time of times) {
      const [h, m] = time.split(':').map(Number), at = new Date(t);
      at.setHours(h, m, 0, 0);
      if (at <= t) at.setDate(at.getDate() + 1);
      if (!best || at < best.at) best = { at, time };
    }
    return best ? { text: best.time, secs: Math.ceil((best.at - t) / 1000) } : { text: '', secs: 0 };
  }
  function boss(ws) {
    const n = next();
    send(ws, 970, w => {
      w.str(n.text).i32(n.secs).u8(rows.length);
      for (const row of rows) {
        const k = killers.get(row.id);
        w.i32(row.id).str(row.name).u16(level(row)).i32(row.model).str(row.map).i32(row.sceneId).i16(row.x).i16(row.y)
          .u8(percent(row)).str(k?.name || '').i32(k?.id || 0).u8(k && online(k.id) ? 1 : 0).str(row.des).str('Tuyệt kỹ BOSS');
      }
    });
  }

  // Immediately respawns any slain/respawning World Boss in already-loaded field scenes.
  function respawnBosses() {
    let count = 0;
    for (const row of rows) {
      const list = actors(row.sceneId);
      if (!list) continue;
      for (const d of list.values()) {
        if (d.cfgId !== row.id) continue;
        if (d.hp > 0 && !d.respawning) continue;
        if (d.respawnTimer) { clearTimeout(d.respawnTimer); d.respawnTimer = null; }
        if (world && d.entity) world.remove(d.entity);
        d.hp = d.maxHp || 1;
        d.respawning = false;
        d.ai = null;
        d.x = d.spawnX;
        d.y = d.spawnY;
        if (d.entity) {
          d.entity.x = d.x;
          d.entity.y = d.y;
          if (world) world.add(d.entity);
        }
        count++;
      }
    }
    return count;
  }

  function counterFor(role, kind, t) {
    const today = dayKey(t);
    const daily = role?.welfare?.daily?.day === today ? role.welfare.daily : null;
    if (kind === 'signToday') {
      const sign = role?.welfare?.sign;
      const d = new Date(t);
      const signed = sign?.month === monthKey(t) && ((sign.mask >>> 0) & (1 << d.getDate())) !== 0;
      return { done: signed ? 1 : 0, max: 1 };
    }
    if (kind === 'dailyTasks') {
      return { done: Math.min(6, daily?.tasks || 0), max: 6 };
    }
    if (kind === 'arenaToday') {
      return { done: Math.min(6, daily?.pvp || 0), max: 6 };
    }
    return null;
  }

  function hydrateCard(def, role, t) {
    const c = def.counter ? counterFor(role, def.counter, t) : null;
    const countdown = def.eventKey && events ? events.cardCountdown(def.eventKey, t) : 0;
    const hot = def.eventKey && events ? events.isEventOpen(def.eventKey, t) : !!def.hot;
    return {
      id: def.id,
      activeId: def.activeId,
      name: def.name,
      time: def.time,
      type: def.type,
      cond: def.cond,
      text: def.text,
      counted: !!c,
      done: c ? c.done : 0,
      max: c ? c.max : 0,
      awards: def.awards || [],
      btn: def.btn || null,
      hot,
      open: def.open !== false,
      isNew: !!def.isNew,
      countdown,
    };
  }

  function instanceCards(role, t) {
    const today = dayKey(t);
    const counts = role?.instanceDaily?.day === today ? (role.instanceDaily.counts || {}) : {};
    const npc = instancesCatalog.npc || { id: 1656, scene: 20002 };
    const npcPos = scenes?.get(npc.scene)?.npcs?.find(n => n.id === npc.id) || { x: 59, y: 67 };
    const artMap = cfg.dungeonArtById || {};
    const defs = (instancesCatalog.dungeons || []).filter(d => !scenes?.size || d.floors.every(f => scenes.has(f)));
    return defs.map(d => ({
      id: 2000 + d.id,
      activeId: artMap[String(d.id)] || 12,
      name: d.name,
      time: 'Cả ngày',
      type: d.floors.length > 1 ? `Vượt ải (${d.floors.length} tầng)` : 'Phó bản BOSS',
      cond: `Cấp ${d.levelMin} trở lên`,
      text: `${d.des} Phần thưởng vượt ải: +${d.reward?.exp || 0} EXP, +${d.reward?.copper || 0} đồng.`,
      counted: true,
      done: Math.min(d.daily || 1, counts[d.id] || 0),
      max: d.daily || 1,
      awards: [1, 2, 5],
      btn: { type: 1, npcId: npc.id, sceneId: npc.scene, x: npcPos.x, y: npcPos.y },
      hot: false,
      open: true,
      isNew: d.id === 115,
      countdown: 0,
    }));
  }

  function cardsForTab(tab, role, t) {
    if (tab === 1) return (cfg.dailyCards || []).map(c => hydrateCard(c, role, t));
    if (tab === 2) return instanceCards(role, t);
    if (tab === 3) return (cfg.pkCards || []).map(c => hydrateCard(c, role, t));
    return [];
  }

  function sendList(ws, tab, requestedPage) {
    const t = now();
    const all = cardsForTab(tab, ws.role, t);
    const pages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
    const page = Math.max(1, Math.min(requestedPage || 1, pages));
    const slice = all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    send(ws, 971, w => {
      w.u8(tab).u16(page).u16(pages).u8(slice.length);
      for (const card of slice) {
        w.i32(card.id)
          .u8(card.activeId)
          .str(card.name)
          .str(card.time)
          .str(card.type)
          .str(card.cond)
          .str(card.text)
          .u8(card.counted ? 1 : 0);
        if (card.counted) w.i32(card.done).i32(card.max);
        w.u8(card.awards.length);
        for (const aw of card.awards) w.u8(aw);
        w.u8(card.btn ? 1 : 0);
        if (card.btn) {
          w.u8(card.btn.type)
            .i32(card.btn.type === 2 ? (card.btn.panel || 0) : (card.btn.npcId || 0))
            .i32(card.btn.sceneId || 0)
            .i16(card.btn.x || 0)
            .i16(card.btn.y || 0);
        }
        w.u8(card.hot ? 1 : 0)
          .u8(card.open ? 1 : 0)
          .u8(card.isNew ? 1 : 0)
          .i32(card.countdown || 0);
      }
    });
  }

  function killed(d, killer) {
    const row = rows.find(r => r.id === d.cfgId && r.sceneId === d.entity?.scene);
    const ws = row && [...(clients || [])].find(p => p.role?.id === killer);
    if (ws) {
      killers.set(row.id, { id: killer, name: ws.role.name });
      onBossKilled(ws, row);
    }
  }

  function bossStatus() {
    return rows.map(row => {
      const k = killers.get(row.id);
      return {
        id: row.id,
        name: row.name,
        level: level(row),
        map: row.map,
        sceneId: row.sceneId,
        x: row.x,
        y: row.y,
        percent: percent(row),
        killer: k?.name || '',
      };
    });
  }

  function handle(ws, id, b) {
    if (id === 950) { if (ws.ready) boss(ws); return true; }
    if (id === 951) {
      if (b.length !== 3) throw Error('activity list length');
      if (ws.ready) sendList(ws, b.readUInt8(0), b.readUInt16BE(1));
      return true;
    }
    return false;
  }

  return { handle, killed, rows, respawnBosses, bossStatus, cardsForTab };
};
