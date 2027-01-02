// Hệ thống Sự Kiện Biến Đổi Bản Đồ Thời Gian Thực & BOSS Hoàng Kim Liên Tục chuẩn Võ Lâm Chí Mộng VNG.
//   - 5 sự kiện biến đổi bản đồ tự động xoay vòng hoặc bật nóng từ GM Studio (/admin/):
//     1) mongol_siege:   Mông Cổ Công Thành · Huyết Chiến Tương Dương
//     2) treasure_rain:  Bảo Vật Thiên Giáng · Mưa Thần Kiếm & Đạo Tặc Hoàng Kim
//     3) mythic_beasts:  Tứ Linh & Thượng Cổ Niên Thú Đại Náo Giang Hồ
//     4) bonfire_feast:  Đại Yến Tiệc Tương Dương & Nghi Lễ Cấm Vệ Quân Quỳ Lạy (S2680 TdGuardKneel)
//     5) demon_invasion: Quần Ma Loạn Thế · Thập Đại Ác Nhân Xâm Lăng (+100% EXP bản đồ)
//   - Hệ thống BOSS Hoàng Kim Liên Tục: tự động giáng thế BOSS khắp Tương Dương & các bản đồ theo chu kỳ,
//     hỗ trợ GM triệu hồi BOSS tùy chỉnh hoặc triệu hồi ngay cạnh nhân vật đang chơi!
const defaultConfig = require('../../data/world-events.json');

module.exports = function createWorldEvents({
  enabled = true,
  send,
  clients,
  world,
  collision,
  scenes,
  ensureSceneLoaded = () => {},
  actorsOf = () => null,
  ownerOf = null,
  clearEffects = () => {},
  rewardExp = () => 0,
  grant = () => false,
  deliverMail = null,
  onTopupBonus = () => {},
  onBossRecord = () => {},
  onHeartDemonSlain = () => {},
  onChange = () => {},
  broadcast = () => {},
  save = () => {},
  config = defaultConfig,
  now = () => Date.now(),
}) {
  let nextEntityId = 75_000_001;
  let activeEvent = null; // { spec, startedAt, endsAt, entities: Map<id, actor>, bannerEntities: [] }
  let eventCursor = 0;
  let autoRotate = enabled && config.autoRotate !== false;
  let rotateMinutes = Math.max(3, Number(config.rotateMinutes) || 15);

  let continuousBossEnabled = enabled && config.continuousBossEnabled !== false;
  let continuousBossIntervalSec = Math.max(30, Number(config.continuousBossIntervalSec) || 180);
  let maxContinuousBosses = Math.max(1, Number(config.maxContinuousBosses) || 10);
  let lastContinuousSpawnAt = 0;
  let lastBonfireTickAt = 0;
  let lastGuardKneelAt = 0;
  let lastTalkTickAt = 0;
  let lastScheduledSlot = '';
  let spectacleSeq = 1;
  let lastSpectacleLabel = '';
  let lastSpectacleKind = 'fireworks';
  let lastSpectacleAt = 0;
  let lastSpectacleDurationMs = 13000;
  let lastSpectacleRecipients = 0;

  const continuousBosses = new Map(); // entityId -> actor
  const pendingCleanupTimers = new Map(); // timer -> actor (corpse-removal timers tracked for zero-leak teardown)

  function findOnlinePeerByRoleId(roleId) {
    if (!roleId) return null;
    if (typeof ownerOf === 'function') {
      const hit = ownerOf(roleId);
      if (hit && hit.ready && hit.role?.id === roleId) return hit;
    }
    for (const p of clients || []) {
      if (p.ready && p.role?.id === roleId) return p;
    }
    return null;
  }

  function flushCleanupTimers(predicate = null) {
    for (const [timer, actor] of [...pendingCleanupTimers.entries()]) {
      if (predicate && !predicate(actor)) continue;
      clearTimeout(timer);
      pendingCleanupTimers.delete(timer);
      if (actor) actor.cleanupTimer = null;
      removeActor(actor);
    }
  }

  const FESTIVAL_PRESETS = Object.freeze({
    fireworks: {
      label: 'Pháo Hoa Toàn Máy Chủ',
      announcement: '【Lễ Hội Pháo Hoa】Ban Quản Trị khai pháo mừng đại hội! Pháo hoa rực sáng khắp bầu trời giang hồ!',
    },
    rose_rain: {
      label: 'Mưa Hoa Hồng Toàn Máy Chủ',
      announcement: '【Mưa Hoa Hồng】Ban Quản Trị ban phúc mưa hoa hồng ngập tràn khắp chốn Võ Lâm!',
    },
    festival: {
      label: 'Đại Lễ Pháo Hoa & Mưa Hoa Hồng',
      announcement: '【Đại Lễ Giang Hồ】Pháo hoa rực trời & Mưa hoa hồng toàn máy chủ! Chúc chư vị đại hiệp hành tẩu vui vẻ!',
    },
  });

  function emitSceneSpectacle(sceneIds, label = '', opts = {}) {
    const kind = Object.prototype.hasOwnProperty.call(FESTIVAL_PRESETS, opts.kind) ? opts.kind : 'fireworks';
    const durationMs = Math.max(5000, Math.min(60000, Math.round(Number(opts.durationMs) || 13000)));
    spectacleSeq++;
    if (label) lastSpectacleLabel = label;
    lastSpectacleKind = kind;
    lastSpectacleAt = now();
    lastSpectacleDurationMs = durationMs;
    const set = Array.isArray(sceneIds) && sceneIds.length ? new Set(sceneIds) : null;
    let recipients = 0;
    for (const peer of clients || []) {
      if (peer.isBot || !peer.ready || !peer.role?.id) continue;
      if (set && !set.has(peer.role.scene)) continue;
      send(peer, 117, w => w.u32(peer.role.id));
      recipients++;
    }
    lastSpectacleRecipients = recipients;
    return {
      seq: spectacleSeq,
      kind: lastSpectacleKind,
      durationMs: lastSpectacleDurationMs,
      label: lastSpectacleLabel,
      at: lastSpectacleAt,
      recipients,
    };
  }

  function triggerFestival(kind = 'festival', opts = {}) {
    const normalizedKind = Object.prototype.hasOwnProperty.call(FESTIVAL_PRESETS, kind) ? kind : 'festival';
    const preset = FESTIVAL_PRESETS[normalizedKind];
    const durationMs = Math.max(5000, Math.min(60000, Math.round(Number(opts.durationMs) || 15000)));
    const customText = String(opts.text || '').trim().slice(0, 200);
    const announcement = customText || preset.announcement;
    const fx = emitSceneSpectacle(null, preset.label, { kind: normalizedKind, durationMs });
    if (opts.announce !== false) broadcast(announcement);
    return { ...fx, announcement: opts.announce !== false ? announcement : '' };
  }

  function summarizeEventRewards(spec) {
    let bossCount = 0;
    let mobCount = 0;
    let totalLocked = 0;
    let totalTopup = 0;
    let totalCopper = 0;
    const itemTotals = new Map();
    const wavePreview = [];
    for (const sp of spec.spawns || []) {
      const count = Math.max(1, Number(sp.count) || 1);
      if (sp.isBoss) bossCount += count;
      else mobCount += count;
      totalLocked += Math.max(0, Number(sp.locked) || 0) * count;
      totalTopup += Math.max(0, Number(sp.topup) || 0) * count;
      totalCopper += Math.max(0, Number(sp.copper) || 0) * count;
      const items = (sp.items || []).map(it => ({
        id: Number(it.id),
        count: Math.max(1, Number(it.count) || 1),
      })).filter(it => Number.isFinite(it.id) && it.id > 0);
      for (const it of items) {
        itemTotals.set(it.id, (itemTotals.get(it.id) || 0) + it.count * count);
      }
      wavePreview.push({
        name: sp.name || 'Mục tiêu sự kiện',
        scene: sp.scene,
        sceneName: scenes.get(sp.scene)?.name || `#${sp.scene}`,
        level: Number(sp.level) || 1,
        hp: Number(sp.hp) || 0,
        count,
        isBoss: !!sp.isBoss,
        locked: Number(sp.locked) || 0,
        topup: Number(sp.topup) || 0,
        copper: Number(sp.copper) || 0,
        items,
      });
    }
    const items = [...itemTotals.entries()]
      .map(([id, count]) => ({ id, count }))
      .sort((a, b) => b.count - a.count || a.id - b.id);
    const bonfire = spec.bonfire ? {
      scene: spec.bonfire.scene,
      sceneName: scenes.get(spec.bonfire.scene)?.name || `#${spec.bonfire.scene}`,
      x: spec.bonfire.x,
      y: spec.bonfire.y,
      radius: spec.bonfire.radius || 28,
      lockedGold: Number(spec.bonfire.lockedGold) || 0,
      copper: Number(spec.bonfire.copper) || 0,
      zhenqi: Number(spec.bonfire.zhenqi) || 0,
      intervalSec: 6,
    } : null;
    return { bossCount, mobCount, totalLocked, totalTopup, totalCopper, bonfire, items, wavePreview };
  }

  function randInt(min, max) {
    return min + Math.floor(Math.random() * (max - min + 1));
  }
  function pick(arr) {
    return arr && arr.length ? arr[Math.floor(Math.random() * arr.length)] : null;
  }

  function nearestWalkable(sceneId, x, y) {
    const sc = scenes.get(sceneId);
    if (!sc) return { x: 70, y: 70 };
    const grid = collision?.maps?.get(sceneId);
    const cx = Math.max(4, Math.min(sc.w - 5, Math.round(x)));
    const cy = Math.max(4, Math.min(sc.h - 5, Math.round(y)));
    if (!grid || !grid.solid(cx, cy)) return { x: cx, y: cy };
    for (let r = 1; r <= 24; r++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dy = -r; dy <= r; dy++) {
          if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
          const nx = cx + dx, ny = cy + dy;
          if (nx >= 4 && ny >= 4 && nx < sc.w - 4 && ny < sc.h - 4 && !grid.solid(nx, ny)) {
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
    for (let i = 0; i < 35; i++) {
      const x = randInt(18, Math.max(20, sc.w - 18));
      const y = randInt(18, Math.max(20, sc.h - 18));
      if (!grid || !grid.solid(x, y)) return { x, y };
    }
    return nearestWalkable(sceneId, Math.floor(sc.w / 2), Math.floor(sc.h / 2));
  }

  // Spawns a decorative non-combat banner/pillar entity on the map (kind 3 with cfgId 0 / high HP or decorative).
  function spawnDecoration({ scene, x, y, name, model }) {
    if (!scenes.has(scene)) return null;
    const pt = nearestWalkable(scene, x, y);
    const id = nextEntityId++;
    const ent = {
      id,
      scene,
      place: scene,
      x: pt.x,
      y: pt.y,
      write: w => w.u32(id).u8(3).str(name).i32(0).i32(model || 10056)
        .u8(0).u16(100).i16(pt.x).i16(pt.y).u8(0).i32(9999999).i32(9999999).u8(0).u8(0).u16(0),
    };
    if (world?.add) world.add(ent);
    return ent;
  }

  // Spawns a live combat-capable event monster / boss / treasure sword into dummies.get(scene) & world AOI.
  function spawnCombatActor(spec) {
    const sceneId = spec.scene;
    if (!scenes.has(sceneId)) return null;
    ensureSceneLoaded(sceneId);
    const actors = actorsOf(sceneId);
    if (!actors) return null;

    const pt = nearestWalkable(sceneId, spec.x, spec.y);
    const id = nextEntityId++;
    const maxHp = Math.max(5000, Math.floor(Number(spec.hp) || 500000));
    const level = Math.max(1, Math.floor(Number(spec.level) || 120));
    const d = {
      id,
      cfgId: spec.cfgId || 999001,
      name: spec.name,
      model: spec.model || 311,
      level,
      x: pt.x,
      y: pt.y,
      spawnX: pt.x,
      spawnY: pt.y,
      hp: maxHp,
      maxHp,
      exp: 15000 + level * 800,
      copper: spec.copper || 500000,
      direction: randInt(0, 7),
      worldEvent: true,
      eventKind: spec.eventKind || 'event',
      isBoss: !!spec.isBoss,
      topupBonus: spec.topup || 0,
      lockedBonus: spec.locked || 0,
      copperBonus: spec.copper || 0,
      rewardItems: spec.items || [],
      talk: spec.talk || '',
    };
    d.entity = {
      id: d.id,
      actor: d,
      scene: sceneId,
      place: sceneId,
      x: d.x,
      y: d.y,
      write: w => w.u32(d.id).u8(3).str(d.name).i32(d.cfgId).i32(d.model)
        .u8(0).u16(d.level).i16(d.x).i16(d.y).u8(d.direction)
        .i32(d.hp).i32(d.maxHp).u8(d.hp <= 0 ? 1 : 0).u8(0).u16(0),
    };
    actors.set(d.id, d);
    if (world?.add) world.add(d.entity);
    return d;
  }

  function removeActor(d) {
    if (!d) return;
    if (d.cleanupTimer) {
      clearTimeout(d.cleanupTimer);
      pendingCleanupTimers.delete(d.cleanupTimer);
      d.cleanupTimer = null;
    }
    if (d.respawnTimer) { clearTimeout(d.respawnTimer); d.respawnTimer = null; }
    clearEffects(d.entity);
    const actors = actorsOf(d.entity?.scene);
    actors?.delete(d.id);
    if (d.entity && world?.remove) world.remove(d.entity);
  }

  // S2680 TdGuardKneel: makes Tương Dương's Imperial Guards (cfgId 2456 / 2457) kneel and shout!
  function triggerGuardKneel(text = 'Cung nghênh Chí Tôn Đại Hiệp giá lâm Tương Dương thành!', durationMs = 6500) {
    ensureSceneLoaded(20002);
    const actors = actorsOf(20002);
    if (!actors) return 0;
    const guards = [];
    for (const a of actors.values()) {
      if ((a.cfgId === 2456 || a.cfgId === 2457) && !a.respawning) {
        guards.push(a);
        if (guards.length >= 32) break;
      }
    }
    if (!guards.length) return 0;
    const slice = guards;
    for (const peer of clients) {
      if (!peer.isBot && peer.ready && peer.role?.scene === 20002) {
        send(peer, 2680, w => {
          w.str(text).u16(Math.min(30000, durationMs)).u8(slice.length);
          for (const g of slice) w.u32(g.id).u8(g.direction || 4);
        });
      }
    }
    return slice.length;
  }

  // S108 Scene Chat (channel 1): nearby battle-cry shout from active Event / Golden Bosses!
  // Never write .str(text) into S825 (MonsterSay reads u32 entityId + u8 tableIndex only).
  function broadcastBossTalk(actor, text) {
    if (!actor?.entity || !text || !world?.observers) return;
    for (const peer of world.observers(actor.entity)) {
      if (!peer.isBot && peer.ready) {
        send(peer, 108, w => w.u8(1).u32(actor.id).str(actor.name || 'BOSS Hoàng Kim').str(String(text)));
      }
    }
  }

  function stopMapEvent(silent = false) {
    flushCleanupTimers(d => d?.eventKind === 'mapEvent');
    if (!activeEvent) return;
    const prevName = activeEvent.spec.name;
    for (const d of activeEvent.entities.values()) removeActor(d);
    for (const b of activeEvent.bannerEntities) if (world?.remove) world.remove(b);
    activeEvent = null;
    if (!silent) {
      broadcast(`【Sự Kiện Bản Đồ】Sự kiện [${prevName}] đã khép lại, giang hồ tạm thời yên bình!`);
    }
  }

  function startMapEvent(key, durationMinutes = rotateMinutes, opts = {}) {
    const specs = config.events || [];
    const spec = specs.find(e => e.key === key) || specs[0];
    if (!spec) return null;
    stopMapEvent(true);

    const t = now();
    const bannerEntities = [];
    for (const b of spec.banners || []) {
      const ent = spawnDecoration(b);
      if (ent) bannerEntities.push(ent);
    }

    const entities = new Map();
    for (const sp of spec.spawns || []) {
      const count = Math.max(1, sp.count || 1);
      const spread = sp.spread || 0;
      for (let i = 0; i < count; i++) {
        const ox = count === 1 ? 0 : randInt(-spread, spread);
        const oy = count === 1 ? 0 : randInt(-spread, spread);
        const actor = spawnCombatActor({
          ...sp,
          x: sp.x + ox,
          y: sp.y + oy,
          eventKind: 'mapEvent',
        });
        if (actor) entities.set(actor.id, actor);
      }
    }

    activeEvent = {
      spec,
      manual: opts.manual !== false,
      startedAt: t,
      endsAt: t + Math.max(1, durationMinutes) * 60 * 1000,
      entities,
      bannerEntities,
    };

    const stNow = status();
    const ae = stNow.activeEvent;
    const coordStr = ae && Number.isFinite(ae.primaryX) && Number.isFinite(ae.primaryY)
      ? ` (${ae.primaryX}:${ae.primaryY})`
      : '';
    const sceneNames = (spec.scenes || []).map(id => scenes.get(id)?.name || `#${id}`).join(', ');
    broadcast(`【Sự Kiện Bản Đồ — ${spec.badge}】${spec.name} vừa bùng nổ tại [${ae?.primaryMap || sceneNames}${coordStr}]! Bấm Tham Chiến trên banner hoặc gõ /sukien tp để bay ngay nhận TPoint Khóa, mốc Nạp VNG & Rương Chí Tôn!`);

    if (spec.key === 'mongol_siege') {
      triggerGuardKneel('Khẩn cấp! Đại quân Mông Cổ công thành, thỉnh cầu quần hùng bảo vệ Tương Dương!', 8000);
    } else if (spec.key === 'bonfire_feast' || spec.key === 'sect_tournament') {
      triggerGuardKneel('Cung nghênh chư vị Anh Hùng Chí Tôn dự Đại Hội Võ Lâm & Đại Yến Hoàng Gia!', 8000);
    }
    emitSceneSpectacle(spec.scenes || [20002], spec.name);
    return stNow;
  }

  // Spawns 1 or more Continuous Golden Bosses across popular maps (or a custom GM summon!)
  function spawnGoldenBoss(custom = null) {
    const pool = config.continuousBossPool || [];
    const tmpl = pick(pool) || custom;
    if (!tmpl) return null;

    const sceneId = custom?.scene || pick(tmpl.scenes || [20002]) || 20002;
    if (!scenes.has(sceneId)) return null;
    const pt = (Number.isFinite(custom?.x) && Number.isFinite(custom?.y))
      ? nearestWalkable(sceneId, custom.x, custom.y)
      : (sceneId === 20002
          ? nearestWalkable(20002, 70 + randInt(-18, 18), 74 + randInt(-18, 18))
          : randomWalkable(sceneId));

    const actor = spawnCombatActor({
      scene: sceneId,
      x: pt.x,
      y: pt.y,
      name: custom?.name || tmpl.name || '【BOSS Hoàng Kim】Đại Ma Đầu',
      model: custom?.model || tmpl.model || 311,
      level: custom?.level || tmpl.level || 150,
      hp: custom?.hp || tmpl.hp || 2500000,
      isBoss: true,
      eventKind: 'goldenBoss',
      topup: custom?.topup ?? tmpl.topup ?? 120,
      locked: custom?.locked ?? tmpl.locked ?? 500,
      copper: custom?.copper ?? tmpl.copper ?? 5000000,
      items: custom?.items || tmpl.items || [{ id: 9221, count: 2 }, { id: 1213, count: 15 }],
      talk: custom?.talk || 'Kẻ nào dám cả gan tranh đoạt bảo vật với bản tọa?!',
    });
    if (!actor) return null;
    continuousBosses.set(actor.id, actor);
    const mapName = scenes.get(sceneId)?.name || `#${sceneId}`;
    broadcast(`【BOSS Hoàng Kim Giáng Thế】${actor.name} (Cấp ${actor.level}) vừa xuất hiện tại [${mapName} (${actor.x}, ${actor.y})]! Hạ gục nhận ngay mốc Nạp VNG & bảo vật khủng!`);
    return actor;
  }

  // Triệu hồi BOSS 【Thủ Bảo Nhân】 khi người chơi khai quật Tầm Bảo Đồ Cổ trên 26 bản đồ mở rộng (20301..20326)
  function spawnTreasureGuardian({ scene = 20301, x = 80, y = 80, openerName = 'Đại Hiệp', openerLevel = 150, lucky = false } = {}) {
    if (!scenes.has(scene)) return null;
    const lv = Math.max(100, Math.min(500, Math.round(Number(openerLevel) || 150)));
    const pt = nearestWalkable(scene, x + 1, y + 1);
    const title = lv >= 350
      ? '【Thủ Bảo Nhân】Thái Cổ Long Mạch Thần Tướng'
      : lv >= 220
        ? '【Thủ Bảo Nhân】Thượng Cổ Khôi Lỗi Vương'
        : '【Thủ Bảo Nhân】Hộ Mộ Cổ Tướng';
    const model = lv >= 350 ? 10119 : lv >= 220 ? 10089 : 311;
    const hp = Math.max(350_000, Math.round(lv * lv * (lucky ? 38 : 30)));
    const gemId = lv >= 260 || lucky ? 6801 : 6701;
    const actor = spawnCombatActor({
      scene,
      x: pt.x,
      y: pt.y,
      name: title,
      model,
      level: lv,
      hp,
      isBoss: true,
      eventKind: 'treasureGuardian',
      topup: lucky ? 160 : 120,
      locked: lucky ? 800 : 600,
      copper: lucky ? 4_000_000 : 2_800_000,
      items: [
        { id: 912203, count: lucky ? 2 : 1 },
        { id: gemId, count: 1 },
        { id: 912103, count: 2 },
      ],
      talk: `To gan! ${openerName} dám động tới long mạch cổ bảo ngàn năm của bản tọa?!`,
    });
    if (!actor) return null;
    continuousBosses.set(actor.id, actor);
    const mapName = scenes.get(scene)?.name || `#${scene}`;
    broadcast(`【Thủ Bảo Nhân Thức Tỉnh】Đại hiệp [${openerName}] khai quật Tầm Bảo Đồ tại [${mapName} (${actor.x}:${actor.y})], đánh thức ${actor.name} (Cấp ${actor.level})! Tiêu diệt nhận Rương Cổ Vật Hoàng Kim & Bảo Thạch Cấp 7–10!`);
    broadcastBossTalk(actor, actor.talk);
    return actor;
  }

  // Triệu hồi BOSS 【Tâm Ma Kiếp】 tại chỗ khi đại hiệp khiêu chiến Tâm Ma trước Kiếm Bia / Linh Tuyền trên bản đồ mở rộng (20301..20328)
  function spawnHeartDemonTrial({
    scene = 20301,
    x = 80,
    y = 80,
    challengerId = 0,
    challengerName = 'Đại Hiệp',
    challengerLevel = 150,
    challengerParty = 1,
    shrineName = 'Kiếm Bia Trấn Phái',
    zhenqiBonus = 45_000,
    locked = 200,
    topup = 90,
  } = {}) {
    if (!scenes.has(scene)) return null;
    if (challengerId > 0) {
      for (const existing of continuousBosses.values()) {
        if (
          existing.eventKind === 'heartDemon' &&
          existing.challengerId === challengerId &&
          existing.entity?.scene === scene &&
          existing.hp > 0 &&
          !existing.respawning
        ) {
          return { alreadyActive: true, actor: existing };
        }
      }
    }
    const lv = Math.max(95, Math.min(500, Math.round(Number(challengerLevel) || 150)));
    const pt = nearestWalkable(scene, x + 2, y + 1);
    const sectModels = { 1: 10080, 2: 10031, 3: 10035, 4: 10089, 5: 777782, 6: 10081 };
    const model = sectModels[Number(challengerParty)] || 10089;
    const hp = Math.max(160_000, Math.round(lv * lv * 18));
    const items = [
      { id: 1231, count: lv >= 240 ? 4 : 2 },
      { id: 912101, count: lv >= 240 ? 3 : 2 },
      { id: 912201, count: 1 },
    ];
    if (scene >= 20319 || lv >= 280) {
      items.push({ id: scene % 2 === 0 ? 9495 : 9494, count: 4 });
    }
    const actor = spawnCombatActor({
      scene,
      x: pt.x,
      y: pt.y,
      name: `【Tâm Ma Kiếp】${String(challengerName).slice(0, 18)} Ma Ảnh`,
      model,
      level: lv,
      hp,
      isBoss: true,
      eventKind: 'heartDemon',
      topup,
      locked,
      copper: Math.max(1_200_000, lv * 18_000),
      items,
      talk: `Ngươi muốn chứng đạo tuyệt học tại [${shrineName}]? Hãy bước qua Tâm Ma của chính mình trước đã!`,
    });
    if (!actor) return null;
    actor.challengerId = challengerId;
    actor.zhenqiBonus = Math.max(20_000, Math.round(Number(zhenqiBonus) || 45_000));
    actor.shrineName = shrineName;
    continuousBosses.set(actor.id, actor);
    const mapName = scenes.get(scene)?.name || `#${scene}`;
    broadcast(`【Tâm Ma Xuất Thế】Đại hiệp [${challengerName}] khai mở Thử Thách Tâm Ma trước [${shrineName}] tại [${mapName} (${actor.x}:${actor.y})]! Hàng phục ${actor.name} (Cấp ${actor.level}) để chứng đạo Tâm Ma Đốn Ngộ!`);
    broadcastBossTalk(actor, actor.talk);
    return { alreadyActive: false, actor };
  }

  function spawnBossWave(count = 4) {
    const spawned = [];
    for (let i = 0; i < count; i++) {
      const b = spawnGoldenBoss();
      if (b) spawned.push(b);
    }
    return spawned.length;
  }

  function clearGoldenBosses() {
    const n = continuousBosses.size;
    for (const d of continuousBosses.values()) removeActor(d);
    continuousBosses.clear();
    flushCleanupTimers(d => d?.eventKind !== 'mapEvent');
    return n;
  }

  // Called from gameplay.cjs killed(d, killer) when d.worldEvent === true.
  function killed(d, killerId) {
    if (!d?.worldEvent) return false;
    const killerWs = findOnlinePeerByRoleId(killerId);

    if (activeEvent?.entities.has(d.id)) activeEvent.entities.delete(d.id);
    if (continuousBosses.has(d.id)) continuousBosses.delete(d.id);

    // Clean corpse from world after 3s (tracked so stopMapEvent / clearGoldenBosses / close never leak timers or actors)
    if (d.cleanupTimer) {
      clearTimeout(d.cleanupTimer);
      pendingCleanupTimers.delete(d.cleanupTimer);
    }
    const cleanup = setTimeout(() => {
      pendingCleanupTimers.delete(cleanup);
      d.cleanupTimer = null;
      removeActor(d);
    }, 3000);
    cleanup.unref?.();
    d.cleanupTimer = cleanup;
    pendingCleanupTimers.set(cleanup, d);

    if (killerWs && !killerWs.isBot) {
      const r = killerWs.role;
      r.wallet ||= { gold: 0, locked: 0 };
      if (d.lockedBonus > 0) r.wallet.locked = (r.wallet.locked || 0) + d.lockedBonus;
      if (d.copperBonus > 0 && Number.isSafeInteger((r.copper || 0) + d.copperBonus)) {
        r.copper = (r.copper || 0) + d.copperBonus;
      }
      if (d.zhenqiBonus > 0) {
        r.zhenqi ||= { now: 0, max: 1_000_000 };
        r.zhenqi.now = Math.min(r.zhenqi.max || 1_000_000, (r.zhenqi.now || 0) + d.zhenqiBonus);
      }
      if (d.isBoss) onBossRecord(killerWs);
      if (d.topupBonus > 0) onTopupBonus(killerWs, d.topupBonus, `Chiến công hạ ${d.name}`);
      if (d.eventKind === 'heartDemon') onHeartDemonSlain(killerWs, d);

      // Grant items directly to bag; if bag is full, deliver via Phi Cáp Truyền Thư (System Mail)!
      const overflow = [];
      for (const it of d.rewardItems || []) {
        if (!grant(r, it.id, it.count || 1)) overflow.push({ id: it.id, count: it.count || 1, bind: true });
      }
      if (overflow.length && deliverMail) {
        deliverMail(r, {
          from: 'Chiến Trường VNG',
          title: `Chiến lợi phẩm: ${d.name.slice(0, 36)}`,
          body: `Chúc mừng đại hiệp đã tiêu diệt ${d.name}! Túi đồ đầy nên chiến lợi phẩm được chuyển vào Phi Cáp Truyền Thư.`,
          items: overflow,
        });
      }
      onChange(killerWs);
      save();
      send(killerWs, 112, w => w.u8(1).str(
        `【Chiến Công】Hạ ${d.name}: +${(d.lockedBonus || 0).toLocaleString('vi-VN')} TP Khóa` +
        (d.topupBonus ? `, +${d.topupBonus} TPoint Mốc Nạp VNG` : '') + '!',
      ));
    }

    if (d.isBoss && killerWs?.role) {
      const mapName = scenes.get(d.entity?.scene)?.name || '';
      broadcast(`【Uy Chấn Giang Hồ】Đại hiệp [${killerWs.role.name}] tại [${mapName}] đã kết liễu ${d.name}, đoạt đại lễ bao Hoàng Kim!`);
      emitSceneSpectacle([d.entity?.scene || killerWs.role.scene], `Chiến tích hạ ${d.name}`);
    }

    // If all combat mobs of the active map event were cleared before timer ends (except bonfire), spawn a reinforcement wave!
    if (activeEvent && activeEvent.entities.size === 0 && activeEvent.spec.key !== 'bonfire_feast' && activeEvent.endsAt - now() > 45000) {
      const spec = activeEvent.spec;
      for (const sp of spec.spawns || []) {
        const count = Math.max(1, Math.ceil((sp.count || 1) * 0.75));
        const spread = sp.spread || 0;
        for (let i = 0; i < count; i++) {
          const actor = spawnCombatActor({
            ...sp,
            x: sp.x + (count === 1 ? 0 : randInt(-spread, spread)),
            y: sp.y + (count === 1 ? 0 : randInt(-spread, spread)),
            eventKind: 'mapEvent',
          });
          if (actor) activeEvent.entities.set(actor.id, actor);
        }
      }
      broadcast(`【Chiến Sự Leo Thang】Đợt viện binh mới của sự kiện [${spec.name}] vừa tràn vào bản đồ!`);
    }
    return true;
  }

  function expMultiplierForScene(sceneId) {
    if (!activeEvent) return 1;
    if ((activeEvent.spec.scenes || []).includes(sceneId)) {
      return 1 + (Number(activeEvent.spec.expBonus) || 0);
    }
    return 1;
  }

  function tick() {
    if (!enabled) return;
    const t = now();

    // 1. Hourly scheduled continent events (takes priority once per matching hour unless a GM manual event is active) & auto-rotate fallback
    if (autoRotate && (config.events || []).length > 0 && (!activeEvent || !activeEvent.manual)) {
      const dt = new Date(t);
      const hr = dt.getHours();
      const slotKey = `${dt.getFullYear()}-${dt.getMonth() + 1}-${dt.getDate()}-${hr}`;
      const scheduled = config.events.find(e => Array.isArray(e.scheduleHours) && e.scheduleHours.includes(hr));
      if (scheduled && lastScheduledSlot !== `${slotKey}:${scheduled.key}`) {
        lastScheduledSlot = `${slotKey}:${scheduled.key}`;
        startMapEvent(scheduled.key, rotateMinutes, { manual: false });
      }
    }
    if (activeEvent && t >= activeEvent.endsAt) {
      stopMapEvent(false);
    }
    if (!activeEvent && autoRotate && (config.events || []).length > 0) {
      const spec = config.events[eventCursor % config.events.length];
      eventCursor = (eventCursor + 1) % config.events.length;
      startMapEvent(spec.key, rotateMinutes, { manual: false });
    }

    // 2. Continuous Golden Bosses
    if (continuousBossEnabled && t - lastContinuousSpawnAt >= continuousBossIntervalSec * 1000) {
      lastContinuousSpawnAt = t;
      if (continuousBosses.size < maxContinuousBosses) {
        spawnGoldenBoss();
      }
    }

    // 3. Bonfire Feast aura in Tương Dương (every 6 seconds)
    if (activeEvent?.spec.bonfire && t - lastBonfireTickAt >= 6000) {
      lastBonfireTickAt = t;
      const bf = activeEvent.spec.bonfire;
      for (const peer of clients) {
        if (peer.isBot || !peer.ready || !peer.role || peer.role.scene !== bf.scene) continue;
        const dist = Math.max(Math.abs(peer.role.x - bf.x), Math.abs(peer.role.y - bf.y));
        if (dist <= (bf.radius || 30)) {
          const r = peer.role;
          const expGain = Math.max(1000, (r.level || 1) * 1200);
          rewardExp(r, expGain, bf.copper || 100000);
          r.wallet ||= { gold: 0, locked: 0 };
          r.wallet.locked = (r.wallet.locked || 0) + (bf.lockedGold || 25);
          if (r.zhenqi) r.zhenqi.now = Math.min(r.zhenqi.max || 1000000, (r.zhenqi.now || 0) + (bf.zhenqi || 1000));
          onChange(peer);
          send(peer, 112, w => w.u8(0).str(`【Lửa Trại Yến Tiệc】+${expGain.toLocaleString('vi-VN')} EXP, +${bf.lockedGold || 25} TP Khóa, +${(bf.copper || 100000).toLocaleString('vi-VN')} Đồng!`));
        }
      }
    }

    // 4. Imperial Guard Kneel ceremony during Tương Dương events (every 22 seconds)
    if (activeEvent && ['bonfire_feast', 'mongol_siege'].includes(activeEvent.spec.key) && t - lastGuardKneelAt >= 22000) {
      lastGuardKneelAt = t;
      const msg = activeEvent.spec.key === 'bonfire_feast'
        ? 'Cung chúc chư vị Đại Hiệp vạn sự cát tường, độc bá võ lâm!'
        : 'Thề sống chết bảo vệ thành Tương Dương cùng chư vị Anh Hùng!';
      triggerGuardKneel(msg, 6000);
    }

    // 5. Boss battle cries (every 12 seconds) — O(N) reservoir sample without intermediate array allocations
    if (t - lastTalkTickAt >= 12000) {
      lastTalkTickAt = t;
      let speaker = null;
      let seenTalkers = 0;
      const consider = (a) => {
        if (!a || !a.talk || a.hp <= 0 || a.respawning) return;
        seenTalkers++;
        if (Math.floor(Math.random() * seenTalkers) === 0) speaker = a;
      };
      if (activeEvent) {
        for (const a of activeEvent.entities.values()) consider(a);
      }
      for (const a of continuousBosses.values()) consider(a);
      if (speaker) broadcastBossTalk(speaker, speaker.talk);
    }
  }

  function setOptions(opts = {}) {
    if (opts.autoRotate !== undefined) autoRotate = !!opts.autoRotate;
    if (opts.rotateMinutes !== undefined) rotateMinutes = Math.max(2, Math.min(180, Number(opts.rotateMinutes) || 15));
    if (opts.continuousBossEnabled !== undefined) continuousBossEnabled = !!opts.continuousBossEnabled;
    if (opts.continuousBossIntervalSec !== undefined) {
      continuousBossIntervalSec = Math.max(15, Math.min(3600, Number(opts.continuousBossIntervalSec) || 180));
    }
    if (opts.maxContinuousBosses !== undefined) {
      maxContinuousBosses = Math.max(1, Math.min(40, Number(opts.maxContinuousBosses) || 10));
    }
    return status();
  }

  function resolveActivePrimaryTarget(ev) {
    const preferred = (ev.spec.scenes || [])[0] || 20002;
    let firstEnt = null;
    let preferredEnt = null;
    for (const e of ev.entities.values()) {
      if (!firstEnt) firstEnt = e;
      if ((e.entity?.scene || preferred) === preferred) {
        preferredEnt = e;
        break;
      }
    }
    const pickEnt = preferredEnt || firstEnt;
    if (pickEnt) {
      const sceneId = pickEnt.entity?.scene || preferred;
      return {
        sceneId,
        map: scenes.get(sceneId)?.name || `#${sceneId}`,
        x: pickEnt.x,
        y: pickEnt.y,
      };
    }
    if (ev.spec.bonfire && scenes.has(ev.spec.bonfire.scene)) {
      const bf = ev.spec.bonfire;
      return { sceneId: bf.scene, map: scenes.get(bf.scene)?.name || `#${bf.scene}`, x: bf.x, y: bf.y };
    }
    const sp0 = (ev.spec.spawns || [])[0];
    if (sp0 && scenes.has(sp0.scene)) {
      return { sceneId: sp0.scene, map: scenes.get(sp0.scene)?.name || `#${sp0.scene}`, x: sp0.x, y: sp0.y };
    }
    return { sceneId: preferred, map: scenes.get(preferred)?.name || 'Tương Dương', x: null, y: null };
  }

  function isContinentSceneId(sceneId) {
    const id = Number(sceneId);
    return id >= 20315 && id <= 20326;
  }

  function formatSceneRange(sceneIds) {
    const sorted = [...(sceneIds || [])].map(Number).filter(Number.isFinite).sort((a, b) => a - b);
    if (!sorted.length) return '';
    return sorted.length === 1 ? String(sorted[0]) : `${sorted[0]}..${sorted[sorted.length - 1]}`;
  }

  // Precompute immutable static catalog, schedule slot descriptors, and boss templates once at boot
  // so status() & /admin-api/events & /api/live-event run in <0.1ms with zero redundant allocations!
  const staticCatalog = (config.events || []).map(e => {
    const sceneIds = (e.scenes || []).map(Number).filter(Number.isFinite);
    const isContinent = sceneIds.some(isContinentSceneId);
    return {
      key: e.key,
      name: e.name,
      badge: e.badge,
      desc: e.desc,
      expBonus: e.expBonus || 0,
      isContinent,
      sceneRange: formatSceneRange(sceneIds),
      scheduleHours: Array.isArray(e.scheduleHours) ? [...e.scheduleHours].sort((a, b) => a - b) : [],
      scenes: sceneIds.map(id => ({ id, name: scenes.get(id)?.name || `#${id}` })),
      rewards: summarizeEventRewards(e),
    };
  });
  const staticContinentEvents = staticCatalog.filter(e => e.isContinent);
  const staticBossTemplates = (config.continuousBossPool || []).map((b, idx) => ({
    index: idx,
    name: b.name,
    model: b.model,
    level: b.level,
    hp: b.hp,
    locked: b.locked || 0,
    topup: b.topup || 0,
    copper: b.copper || 0,
    items: (b.items || []).map(it => ({ id: Number(it.id), count: Math.max(1, Number(it.count) || 1) })),
    scenes: (b.scenes || []).map(id => ({ id, name: scenes.get(id)?.name || `#${id}` })),
  }));
  const staticRawScheduleSlots = (() => {
    const rawSlots = [];
    for (const catEntry of staticCatalog) {
      if (!catEntry.scheduleHours.length) continue;
      for (const hr of catEntry.scheduleHours) {
        const hour = Number(hr);
        if (!Number.isInteger(hour) || hour < 0 || hour > 23) continue;
        rawSlots.push({
          hour,
          timeLabel: `${String(hour).padStart(2, '0')}:00`,
          key: catEntry.key,
          name: catEntry.name,
          badge: catEntry.badge,
          expBonus: catEntry.expBonus,
          isContinent: catEntry.isContinent,
          sceneRange: catEntry.sceneRange,
          scenes: catEntry.scenes,
        });
      }
    }
    rawSlots.sort((a, b) => a.hour - b.hour || a.key.localeCompare(b.key));
    return rawSlots;
  })();

  let cachedSchedSec = -1;
  let cachedSchedEventKey = '';
  let cachedScheduleResult = null;

  function computeScheduleSnapshot(t) {
    const secBucket = Math.floor(t / 1000);
    const curActiveKey = activeEvent?.spec.key || '';
    if (cachedScheduleResult && cachedSchedSec === secBucket && cachedSchedEventKey === curActiveKey) {
      return cachedScheduleResult;
    }
    const dt = new Date(t);
    const curHour = dt.getHours();
    let nextScheduled = null;
    if (staticRawScheduleSlots.length > 0) {
      for (const dayOffset of [0, 1]) {
        for (const slot of staticRawScheduleSlots) {
          const targetAt = new Date(
            dt.getFullYear(),
            dt.getMonth(),
            dt.getDate() + dayOffset,
            slot.hour,
            0,
            0,
            0,
          ).getTime();
          if (targetAt > t) {
            nextScheduled = {
              ...slot,
              dayOffset,
              targetAt,
              secondsUntil: Math.max(0, Math.ceil((targetAt - t) / 1000)),
            };
            break;
          }
        }
        if (nextScheduled) break;
      }
    }

    const scheduleSlots = staticRawScheduleSlots.map(slot => {
      const activeNow = curActiveKey === slot.key;
      let slotState = 'upcoming';
      if (activeNow && curHour === slot.hour) slotState = 'running';
      else if (nextScheduled && nextScheduled.dayOffset === 0 && nextScheduled.hour === slot.hour && nextScheduled.key === slot.key) slotState = 'next';
      else if (curHour === slot.hour) slotState = activeNow ? 'running' : 'current_hour';
      else if (slot.hour < curHour) slotState = 'passed';
      else if (nextScheduled && nextScheduled.hour === slot.hour && nextScheduled.key === slot.key) slotState = 'next';
      return {
        ...slot,
        activeNow,
        slotState,
      };
    });

    cachedSchedSec = secBucket;
    cachedSchedEventKey = curActiveKey;
    cachedScheduleResult = { scheduleSlots, nextScheduled };
    return cachedScheduleResult;
  }

  // Ultra-lightweight O(bosses) target query for 320+ clone-bots AI (avoids building catalog/schedule snapshots).
  function activeHuntingTargets(filterSceneId = null) {
    const out = [];
    for (const b of continuousBosses.values()) {
      if (b.hp <= 0 || b.respawning) continue;
      const scId = b.entity?.scene || 20002;
      if (filterSceneId !== null && scId !== filterSceneId) continue;
      out.push({ id: b.id, sceneId: scId, x: b.x, y: b.y, isBoss: true, eventKind: b.eventKind || 'goldenBoss' });
    }
    if (activeEvent) {
      for (const e of activeEvent.entities.values()) {
        if (e.hp <= 0 || e.respawning) continue;
        const scId = e.entity?.scene || 20002;
        if (filterSceneId !== null && scId !== filterSceneId) continue;
        out.push({ id: e.id, sceneId: scId, x: e.x, y: e.y, isBoss: !!e.isBoss, eventKind: 'mapEvent' });
      }
    }
    return out;
  }

  function status() {
    const t = now();
    let onlineHumanCount = 0;
    for (const peer of clients || []) {
      if (!peer.isBot && peer.ready && peer.role?.id) onlineHumanCount++;
    }
    const primary = activeEvent ? resolveActivePrimaryTarget(activeEvent) : null;
    const { scheduleSlots, nextScheduled } = computeScheduleSnapshot(t);
    const goldenBosses = [];
    for (const b of continuousBosses.values()) {
      if (b.hp <= 0 || b.respawning) continue;
      const scId = b.entity?.scene || 20002;
      goldenBosses.push({
        id: b.id,
        name: b.name,
        level: b.level,
        sceneId: scId,
        map: scenes.get(scId)?.name || '',
        x: b.x,
        y: b.y,
        hp: b.hp,
        maxHp: b.maxHp,
        percent: Math.max(1, Math.round((b.hp / Math.max(1, b.maxHp)) * 100)),
      });
    }
    return {
      serverNow: t,
      autoRotate,
      rotateMinutes,
      continuousBossEnabled,
      continuousBossIntervalSec,
      maxContinuousBosses,
      onlineHumanCount,
      catalog: staticCatalog,
      continentEvents: staticContinentEvents,
      scheduleSlots,
      nextScheduled,
      bossTemplates: staticBossTemplates,
      spectacleSeq,
      lastSpectacleLabel,
      lastSpectacleKind,
      lastSpectacleAt,
      lastSpectacleDurationMs,
      lastSpectacleRecipients,
      activeEvent: activeEvent ? {
        key: activeEvent.spec.key,
        name: activeEvent.spec.name,
        badge: activeEvent.spec.badge,
        desc: activeEvent.spec.desc,
        expBonus: activeEvent.spec.expBonus || 0,
        scheduleHours: Array.isArray(activeEvent.spec.scheduleHours) ? [...activeEvent.spec.scheduleHours] : [],
        primaryScene: primary.sceneId,
        primaryMap: primary.map,
        primaryX: primary.x,
        primaryY: primary.y,
        scenes: (activeEvent.spec.scenes || []).map(id => ({ id, name: scenes.get(id)?.name || `#${id}` })),
        aliveCount: activeEvent.entities.size,
        secondsLeft: Math.max(0, Math.ceil((activeEvent.endsAt - t) / 1000)),
      } : null,
      goldenBosses,
    };
  }

  function close() {
    stopMapEvent(true);
    clearGoldenBosses();
    flushCleanupTimers();
  }

  function exportConfig() {
    return {
      autoRotate,
      rotateMinutes,
      continuousBossEnabled,
      continuousBossIntervalSec,
      maxContinuousBosses,
    };
  }

  function importConfig(cfg) {
    if (!cfg || typeof cfg !== 'object') return false;
    setOptions(cfg);
    return true;
  }

  return {
    tick,
    killed,
    startMapEvent,
    stopMapEvent,
    spawnGoldenBoss,
    spawnTreasureGuardian,
    spawnHeartDemonTrial,
    spawnBossWave,
    clearGoldenBosses,
    triggerGuardKneel,
    triggerFestival,
    expMultiplierForScene,
    activeHuntingTargets,
    setOptions,
    status,
    close,
    exportConfig,
    importConfig,
    pendingCleanupTimerCount: () => pendingCleanupTimers.size,
  };
};
