// Hệ thống Kỳ Ngộ Địa Hình · Kiếm Bia Trấn Phái, Linh Tuyền Cổ & Thử Thách Tâm Ma (20301..20328).
// Kết nối trực tiếp:
//   1. Menu tương tác S320 (hàm 1067 Tham Ngộ Kiếm Bia / Tắm Linh Tuyền & hàm 1068 Thử Thách Tâm Ma Tại Chỗ) qua npc-menus.cjs -> C1246 NpcClaim.
//   2. Buff Võ Học Môn Phái & Cộng Hưởng Đồng Nguyên Thánh Địa (+Công, +Thủ, +Sinh Lực, +Bạo Kích, +Né Tránh hiển thị trên thanh Buff HUD qua S611/S613).
//   3. Chân Khí Đột Phá kinh mạch / đan điền + hồi đầy khí huyết tại Linh Tuyền Cổ.
//   4. Triệu hồi trực tiếp BOSS 【Tâm Ma Kiếp】 tại chỗ qua world-events.cjs; tiêu diệt chứng đạo buff 【Tâm Ma Đốn Ngộ】 45 phút!
const extraMaps = require('./extra-maps.cjs');
const npcMenus = require('../data/npc-menus.cjs');

const NEAR_INTERACT_TILES = 12;

function init(role) {
  if (!role || typeof role !== 'object') return { cooldowns: {}, enlightenCount: 0, heartDemonsSlain: 0 };
  role.terrainEncounters ||= {
    cooldowns: {},
    enlightenCount: 0,
    heartDemonsSlain: 0,
  };
  role.terrainEncounters.cooldowns ||= {};
  return role.terrainEncounters;
}

module.exports = function createTerrainEncounters({
  send,
  save = () => {},
  now = () => Date.now(),
  scenes = new Map(),
  collision = null,
  effects = null,
  stats = () => ({ hp: 1000, mp: 500, pp: 100, atk: 100, def: 50, crit: 10, dodge: 10 }),
  currentHp = (r) => r?.combat?.hp ?? 1000,
  rewardExp = () => 0,
  transfer = null,
  moveEntity = () => {},
  canTeleport = () => true,
  spawnHeartDemon = () => null,
  emitBreakthroughVfx = () => {},
  onChange = () => {},
} = {}) {
  function notice(ws, text) {
    if (!ws || ws.isBot) return;
    send(ws, 112, (w) => w.u8(1).str(String(text)));
  }

  function chatEcho(ws, title, lines) {
    if (!ws || ws.isBot) return;
    const list = Array.isArray(lines) ? lines : [lines];
    for (const line of list) {
      if (!line) continue;
      send(ws, 108, (w) => w.u8(0).u32(0).str(title).str(String(line)));
    }
  }

  function walkableBeside(sceneId, x, y) {
    const sc = scenes.get(sceneId);
    if (!sc) return { x, y };
    const grid = collision?.maps?.get(sceneId);
    const offsets = [
      [0, 1],
      [1, 0],
      [-1, 0],
      [0, -1],
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
      [0, 0],
    ];
    for (const [dx, dy] of offsets) {
      const nx = Math.max(2, Math.min(sc.w - 3, x + dx));
      const ny = Math.max(2, Math.min(sc.h - 3, y + dy));
      if (!grid || !grid.solid(nx, ny)) return { x: nx, y: ny };
    }
    return { x, y };
  }

  function findShrinesInScene(sceneId, preferredKind = null) {
    const sc = scenes.get(Number(sceneId));
    const all = extraMaps.listSceneEncounterNpcs(sc);
    if (!preferredKind) return all;
    const filtered = all.filter((n) => n.kind === preferredKind);
    return filtered.length ? filtered : all;
  }

  function findNearestShrine(role, preferredKind = null) {
    if (!role) return null;
    const list = findShrinesInScene(role.scene, preferredKind);
    if (!list.length) return null;
    return list
      .map((s) => ({
        ...s,
        dist: Math.max(Math.abs(s.x - (role.x || 0)), Math.abs(s.y - (role.y || 0))),
      }))
      .sort((a, b) => a.dist - b.dist || a.npcId - b.npcId)[0];
  }

  function enlightenAtShrine(ws, npc = null, { preferredKind = null } = {}) {
    if (!ws?.ready || !ws.role) return { ok: false, reason: 'not_ready' };
    const r = ws.role;
    const enc = extraMaps.getTerrainEncounterSpec(r.scene);
    if (!enc) {
      const msg = 'Kỳ ngộ Kiếm Bia & Linh Tuyền chỉ xuất hiện trên 28 bản đồ mở rộng (20301..20328). Gõ /kyngo bay để truyền tống ngay!';
      notice(ws, msg);
      return { ok: false, reason: 'not_expansion_map', message: msg };
    }
    if (currentHp(r) <= 0) {
      const msg = 'Nhân vật đang trọng thương, hãy hồi sinh trước khi tham ngộ kỳ ngộ!';
      notice(ws, msg);
      return { ok: false, reason: 'dead', message: msg };
    }

    let target = npc
      ? {
          npcId: npc.id,
          name: npc.name,
          x: npc.x,
          y: npc.y,
          kind: npcMenus.classifyTerrainNpc(npc, r.scene) || 'kiembia',
          dist: Math.max(Math.abs(npc.x - (r.x || 0)), Math.abs(npc.y - (r.y || 0))),
        }
      : findNearestShrine(r, preferredKind);

    if (!target) {
      const msg = 'Bản đồ này hiện không có Kiếm Bia hoặc Linh Tuyền nào khả dụng.';
      notice(ws, msg);
      return { ok: false, reason: 'no_shrine', message: msg };
    }
    if (target.dist > NEAR_INTERACT_TILES) {
      const msg = `Hãy tiến lại gần [${target.name}] tại (${target.x}:${target.y}) (cách ${target.dist} ô, cần ≤${NEAR_INTERACT_TILES} ô) hoặc gõ /kyngo bay!`;
      notice(ws, msg);
      return { ok: false, reason: 'too_far', shrine: target, message: msg };
    }

    const st = init(r);
    const t = now();
    const cdKey = `${r.scene}:${target.kind}`;
    const readyAt = Number(st.cooldowns[cdKey]) || 0;
    if (readyAt > t) {
      const leftSec = Math.max(1, Math.ceil((readyAt - t) / 1000));
      const msg = `Linh khí của [${target.name}] tại ${enc.sceneName} đang ngưng tụ lại (còn ${leftSec} giây). Đại hiệp có thể sang điểm kỳ ngộ khác hoặc mở Thử Thách Tâm Ma!`;
      notice(ws, msg);
      return { ok: false, reason: 'cooldown', secondsLeft: leftSec, message: msg };
    }

    const rw = extraMaps.computeEnlightenmentReward(r, r.scene, target.kind);
    st.cooldowns[cdKey] = t + extraMaps.TERRAIN_COOLDOWN_MS;
    st.enlightenCount = (st.enlightenCount || 0) + 1;

    r.combat ||= { cooldowns: {}, castUntil: 0, buffs: {} };
    r.combat.buffs ||= {};
    r.combat.buffs[rw.buffId] = {
      until: t + rw.durationMs,
      tier: rw.tier,
      sectMatch: rw.sectMatch,
      sceneId: r.scene,
    };

    if (ws.entity && effects?.apply) {
      effects.apply(ws.entity, {
        id: rw.buffId,
        icon: rw.buffIcon,
        name: rw.buffName,
        desc: rw.buffDesc,
        duration: rw.durationMs,
        status: 0,
      });
    }

    r.zhenqi ||= { now: 0, max: 1_000_000 };
    r.zhenqi.now = Math.min(r.zhenqi.max || 1_000_000, (r.zhenqi.now || 0) + rw.zhenqi);
    r.wallet ||= { gold: 0, locked: 0 };
    r.wallet.locked = (r.wallet.locked || 0) + rw.locked;
    const levels = rewardExp(r, rw.exp, 0);

    const maxStats = stats(r);
    if (target.kind === 'linhtuyen' || rw.sectMatch || levels > 0) {
      r.combat.hp = maxStats.hp;
      r.combat.mp = maxStats.mp;
      r.combat.pp = maxStats.pp;
    } else {
      r.combat.hp = Math.min(maxStats.hp, Math.round((currentHp(r) || maxStats.hp) + maxStats.hp * 0.35));
    }

    emitBreakthroughVfx(ws);
    onChange(ws);
    save();

    const sectTag = rw.sectMatch ? ` 【Đồng Nguyên Thánh Địa ${enc.sectName} +35%】` : '';
    const actionLabel = target.kind === 'linhtuyen' ? 'Tắm Linh Tuyền Tẩy Tủy' : 'Tham Ngộ Kiếm Bia';
    const msg =
      `✨ 【${actionLabel}】Tại [${target.name}]${sectTag}: nhận Buff [${rw.buffName}] (${rw.buffDesc}), ` +
      `+${rw.zhenqi.toLocaleString('vi-VN')} Chân Khí Đột Phá, +${rw.exp.toLocaleString('vi-VN')} EXP, +${rw.locked} TP Khóa` +
      (target.kind === 'linhtuyen' || rw.sectMatch ? ', khí huyết hồi phục 100%!' : '!');
    notice(ws, msg);
    chatEcho(ws, '【Kỳ Ngộ Địa Hình】', msg);
    return {
      ok: true,
      kind: target.kind,
      shrine: target,
      reward: rw,
      message: msg,
    };
  }

  function startHeartDemonTrial(ws, npc = null) {
    if (!ws?.ready || !ws.role) return { ok: false, reason: 'not_ready' };
    const r = ws.role;
    const enc = extraMaps.getTerrainEncounterSpec(r.scene);
    if (!enc) {
      const msg = 'Thử Thách Tâm Ma chỉ có thể khai mở trước Kiếm Bia / Linh Tuyền trên bản đồ mở rộng (20301..20328).';
      notice(ws, msg);
      return { ok: false, reason: 'not_expansion_map', message: msg };
    }
    if (currentHp(r) <= 0) {
      const msg = 'Nhân vật đang trọng thương, hãy hồi sinh trước khi khiêu chiến Tâm Ma!';
      notice(ws, msg);
      return { ok: false, reason: 'dead', message: msg };
    }

    const target = npc
      ? {
          npcId: npc.id,
          name: npc.name,
          x: npc.x,
          y: npc.y,
          kind: npcMenus.classifyTerrainNpc(npc, r.scene) || 'kiembia',
          dist: Math.max(Math.abs(npc.x - (r.x || 0)), Math.abs(npc.y - (r.y || 0))),
        }
      : findNearestShrine(r, null);

    if (!target) {
      const msg = 'Không tìm thấy điểm Kiếm Bia / Linh Tuyền trên bản đồ hiện tại.';
      notice(ws, msg);
      return { ok: false, reason: 'no_shrine', message: msg };
    }
    if (target.dist > NEAR_INTERACT_TILES + 2) {
      const msg = `Hãy đứng gần [${target.name}] (${target.x}:${target.y}) (≤${NEAR_INTERACT_TILES + 2} ô) để khai mở Thử Thách Tâm Ma!`;
      notice(ws, msg);
      return { ok: false, reason: 'too_far', shrine: target, message: msg };
    }

    const effLevel = Math.min(
      500,
      Math.max(100, (r.level || 100) + (r.reincarnation || 0) * 18 + (r.ascension || 0) * 36),
    );
    const res = spawnHeartDemon({
      scene: r.scene,
      x: target.x,
      y: target.y,
      challengerId: r.id,
      challengerName: r.name || 'Đại Hiệp',
      challengerLevel: effLevel,
      challengerParty: r.party || 1,
      shrineName: target.name,
      zhenqiBonus: enc.heartDemonZhenqi,
      locked: enc.heartDemonLocked,
      topup: enc.heartDemonTopup,
    });
    if (!res?.actor) {
      const msg = 'Chưa thể triệu hồi Tâm Ma tại khu vực này, vui lòng thử lại.';
      notice(ws, msg);
      return { ok: false, reason: 'spawn_failed', message: msg };
    }
    if (res.alreadyActive) {
      const a = res.actor;
      const msg = `🔥 Tâm Ma [${a.name}] của đại hiệp đang hiện thân tại (${a.x}:${a.y}) — hãy tiêu diệt trước khi triệu hồi tiếp!`;
      notice(ws, msg);
      return { ok: true, alreadyActive: true, actor: a, message: msg };
    }

    emitBreakthroughVfx(ws);
    const a = res.actor;
    const msg =
      `🔥 【Thử Thách Tâm Ma】${a.name} (Cấp ${a.level}) đã giáng lâm tại (${a.x}:${a.y}) bên cạnh [${target.name}]! ` +
      `Trảm diệt Tâm Ma nhận +${a.zhenqiBonus.toLocaleString('vi-VN')} Chân Khí, +${a.lockedBonus} TP Khóa & Buff 【Tâm Ma Đốn Ngộ】!`;
    notice(ws, msg);
    chatEcho(ws, '【Thử Thách Tâm Ma】', msg);
    return { ok: true, alreadyActive: false, actor: a, shrine: target, message: msg };
  }

  function onHeartDemonSlain(ws, bossActor) {
    if (!ws?.ready || !ws.role || ws.isBot) return;
    const r = ws.role;
    const st = init(r);
    st.heartDemonsSlain = (st.heartDemonsSlain || 0) + 1;
    const t = now();
    const sceneId = bossActor?.entity?.scene || r.scene || 20301;
    const spec = extraMaps.buildHeartDemonBuffSpec(sceneId);

    r.combat ||= { cooldowns: {}, castUntil: 0, buffs: {} };
    r.combat.buffs ||= {};
    r.combat.buffs[spec.buffId] = {
      until: t + spec.durationMs,
      tier: spec.tier,
      sectMatch: true,
      sceneId,
    };
    if (ws.entity && effects?.apply) {
      effects.apply(ws.entity, {
        id: spec.buffId,
        icon: spec.buffIcon,
        name: spec.buffName,
        desc: spec.buffDesc,
        duration: spec.durationMs,
        status: 0,
      });
    }
    const maxStats = stats(r);
    r.combat.hp = maxStats.hp;
    r.combat.mp = maxStats.mp;
    r.combat.pp = maxStats.pp;
    emitBreakthroughVfx(ws);
    onChange(ws);
    save();

    const zq = Number(bossActor?.zhenqiBonus) || 0;
    const msg =
      `⚡ 【Chứng Đạo Tâm Ma】Đại hiệp đã trảm diệt ${bossActor?.name || 'Tâm Ma'}, đạo tâm viên mãn! ` +
      `Nhận +${zq.toLocaleString('vi-VN')} Chân Khí Đột Phá & lĩnh ngộ [${spec.buffName}] (${spec.buffDesc})!`;
    notice(ws, msg);
    chatEcho(ws, '【Chứng Đạo Tâm Ma】', msg);
  }

  function handleNpcClaim(ws, npcId, func) {
    if (!ws?.ready || !ws.role || npcId === 1727) return false;
    if (func !== npcMenus.TERRAIN_FUNC.ENLIGHTEN && func !== npcMenus.TERRAIN_FUNC.HEART_DEMON) {
      return false;
    }
    const sc = scenes.get(ws.role.scene);
    const npc = sc?.npcs?.find((n) => n.id === npcId);
    if (!npc || !npcMenus.classifyTerrainNpc(npc, ws.role.scene)) return false;

    if (func === npcMenus.TERRAIN_FUNC.ENLIGHTEN) {
      enlightenAtShrine(ws, npc);
    } else {
      startHeartDemonTrial(ws, npc);
    }
    return true;
  }

  function flyToShrine(ws, rawArg = '') {
    if (!ws?.ready || !ws.role) return { ok: false, reason: 'not_ready' };
    if (!canTeleport(ws)) return { ok: false, reason: 'teleport_blocked' };
    const r = ws.role;
    const q = String(rawArg || '').trim().toLowerCase();
    let preferredKind = null;
    let targetSceneId = r.scene;

    if (['linhtuyen', 'suoi', 'tuyen', 'spring', 'lt'].includes(q)) {
      preferredKind = 'linhtuyen';
    } else if (['kiembia', 'bia', 'kiem', 'sword', 'kb'].includes(q)) {
      preferredKind = 'kiembia';
    } else if (q) {
      const dest = extraMaps.resolveDestination(q);
      if (dest && dest.id >= 20301) targetSceneId = dest.id;
    }

    if (!extraMaps.getTerrainEncounterSpec(targetSceneId)) {
      const sectMapByParty = { 1: 20303, 2: 20306, 3: 20307, 4: 20308, 5: 20301, 6: 20302 };
      targetSceneId = sectMapByParty[Number(r.party)] || 20301;
    }

    const shrines = findShrinesInScene(targetSceneId, preferredKind);
    const picked = shrines[0];
    if (!picked) {
      const msg = 'Không tìm thấy điểm Kiếm Bia / Linh Tuyền hợp lệ để truyền tống.';
      notice(ws, msg);
      return { ok: false, reason: 'no_shrine', message: msg };
    }
    const pt = walkableBeside(targetSceneId, picked.x, picked.y);
    if (r.scene !== targetSceneId) {
      if (!transfer || !transfer(ws, targetSceneId, pt.x, pt.y)) {
        const msg = 'Không thể truyền tống sang bản đồ kỳ ngộ lúc này.';
        notice(ws, msg);
        return { ok: false, reason: 'transfer_failed', message: msg };
      }
    } else {
      r.x = pt.x;
      r.y = pt.y;
      if (ws.entity) moveEntity(ws.entity, pt.x, pt.y);
      send(ws, 102, (w) => w.i32(r.scene).i16(pt.x).i16(pt.y));
    }
    save();
    const scName = scenes.get(targetSceneId)?.name || `#${targetSceneId}`;
    const msg = `🧭 Đã truyền tống tới [${picked.name}] tại [${scName} (${pt.x}:${pt.y})]! Nhấp vào NPC hoặc gõ /kyngo linhngo · /kyngo tamma!`;
    notice(ws, msg);
    chatEcho(ws, '【Kỳ Ngộ Địa Hình】', msg);
    return { ok: true, sceneId: targetSceneId, x: pt.x, y: pt.y, shrine: picked, message: msg };
  }

  function statusLines(ws) {
    const r = ws?.role;
    if (!r) return ['Chưa có thông tin nhân vật.'];
    const st = init(r);
    const t = now();
    const enc = extraMaps.getTerrainEncounterSpec(r.scene);
    const buffs = r.combat?.buffs || {};
    const activeList = [];
    for (const [bid, label] of [
      [extraMaps.TERRAIN_BUFF_IDS.KIEM_BIA, 'Kiếm Bia Võ Học'],
      [extraMaps.TERRAIN_BUFF_IDS.LINH_TUYEN, 'Linh Tuyền Tẩy Tủy'],
      [extraMaps.TERRAIN_BUFF_IDS.TAM_MA_DON_NGO, 'Tâm Ma Đốn Ngộ'],
    ]) {
      const left = Math.ceil(((buffs[bid]?.until || 0) - t) / 60000);
      if (left > 0) activeList.push(`${label} (${left} phút)`);
    }
    const lines = [
      `🗡️ 【Kỳ Ngộ Địa Hình · Kiếm Bia & Linh Tuyền】 — Đã lĩnh ngộ: ${st.enlightenCount || 0} lần · Trảm Tâm Ma: ${st.heartDemonsSlain || 0} lần`,
      `✨ Buff Võ Học đang kích hoạt: ${activeList.length ? activeList.join(' · ') : 'Chưa có (hãy tham ngộ Kiếm Bia / tắm Linh Tuyền!)'}`,
    ];
    if (enc) {
      const shrines = findShrinesInScene(r.scene);
      const shrineSummary = shrines
        .map((s) => `${s.kind === 'linhtuyen' ? '💧' : '🗡️'} ${s.name} (${s.x}:${s.y})`)
        .join(' · ');
      lines.push(
        `📍 Bản đồ hiện tại [${enc.sceneName}] (+${enc.baseZhenqi.toLocaleString('vi-VN')} Chân Khí cơ bản${enc.sect === Number(r.party) ? ' · ★ Thánh Địa Bản Môn +35%' : ''}): ${shrineSummary}`,
      );
    } else {
      lines.push('📍 Đang đứng ngoài 28 bản đồ mở rộng (20301..20328) — gõ /kyngo bay để bay tới Thánh Địa Bản Môn!');
    }
    lines.push('👉 Nhấp trực tiếp NPC Kiếm Bia / Linh Tuyền trên bản đồ hoặc gõ: /kyngo bay [kiembia|linhtuyen|<map>] · /kyngo linhngo · /kyngo tamma');
    return lines;
  }

  return {
    init,
    handleNpcClaim,
    enlightenAtShrine,
    startHeartDemonTrial,
    onHeartDemonSlain,
    flyToShrine,
    findNearestShrine,
    statusLines,
  };
};
module.exports.init = init;
