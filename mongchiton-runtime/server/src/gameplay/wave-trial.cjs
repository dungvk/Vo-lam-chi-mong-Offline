// Hệ thống Lôi Đài Thí Luyện Sinh Tử Theo Đợt (10 Đợt Leo Tháp — build 7c1bebf98598).
// Đưa người chơi vào không gian bản đồ riêng (`place` tách biệt trên đấu trường 20215 hoặc bản đồ sẵn có),
// hiển thị HUD Phó Bản gốc của client bằng gói S675:
//   S675: i32 id, str name, i32 elapsedMs, i32 lifeMs, u8 flags, u16 round, u16 rounds, i32 killed, i32 total, str goal, str hint
// Quái và Ma Đầu sử dụng cfgId / model thực từ dữ liệu gốc, leo thang sức mạnh qua 10 Đợt.
// Vượt mỗi đợt hồi 40% HP/MP + thưởng nóng; tử vong hoặc hết giờ được hồi sinh an toàn về bản đồ cũ không mất EXP!

const TRIAL_ID = 9901;
const TRIAL_NAME = 'Thí Luyện Sinh Tử';
const TOTAL_ROUNDS = 10;
const LIFE_MS = 15 * 60 * 1000; // 15 phút
const PREFERRED_SCENES = [20215, 20038, 20002, 20001];

// Trích xuất mẫu quái & BOSS đã xác minh từ dữ liệu gốc (lazy-cached khi người chơi đầu tiên bước vào Thí Luyện)
let cachedVerifiedTemplates = null;
function getVerifiedTemplates() {
  if (cachedVerifiedTemplates) return cachedVerifiedTemplates;
  const originalMonsters = require('../../../resolved-data/original-monsters.json');
  const referenceModels = require('../../../resolved-data/volamcm/monster-models.json');
  const seen = new Set();
  const normals = [];
  const bosses = [];
  for (const list of Object.values(originalMonsters.scenes || {})) {
    for (const row of list) {
      if (!row?.cfgId || [2456, 2457].includes(row.cfgId) || !row.model || row.maxHp <= 0 || seen.has(row.cfgId)) continue;
      seen.add(row.cfgId);
      const ref = referenceModels[row.cfgId];
      const entry = { cfgId: row.cfgId, name: row.name, model: row.model, type: ref?.type || 1 };
      if (entry.type === 2) bosses.push(entry);
      else normals.push(entry);
    }
  }
  for (const [idStr, ref] of Object.entries(referenceModels || {})) {
    const cfgId = Number(idStr);
    if (!cfgId || [2456, 2457].includes(cfgId) || seen.has(cfgId) || !ref?.avatarId || !ref?.name) continue;
    seen.add(cfgId);
    const entry = { cfgId, name: ref.name, model: ref.avatarId, type: ref.type || 1 };
    if (entry.type === 2) bosses.push(entry);
    else normals.push(entry);
  }
  if (!normals.length) normals.push({ cfgId: 1000, name: 'Hắc Phong Chiến Sĩ', model: 143, type: 1 });
  if (!bosses.length) bosses.push(normals[0]);
  cachedVerifiedTemplates = { normals, bosses };
  return cachedVerifiedTemplates;
}

module.exports = function createWaveTrial({
  send,
  world,
  scenes = new Map(),
  collision = null,
  dummies,
  monsterAI = null,
  effects = null,
  stats = () => ({ hp: 1000, mp: 500, pp: 100, atk: 100, def: 50 }),
  rewardExp = () => 0,
  grant = () => false,
  deliverMail = null,
  onTopupBonus = () => {},
  stopActions = () => {},
  onChange = () => {},
  broadcast = () => {},
  roles = () => [],
  save = () => {},
  now = () => Date.now(),
} = {}) {
  const sessions = new Map(); // roleId -> session
  let nextTrialSeq = 1;
  let nextEntityId = 86_000_001;

  function pickArenaScene(fallbackScene) {
    for (const id of PREFERRED_SCENES) {
      if (scenes.has(id)) return id;
    }
    return fallbackScene || [...scenes.keys()][0] || 20001;
  }

  function walkablePoint(sceneId, cx, cy) {
    const sc = scenes.get(sceneId);
    const grid = collision?.maps?.get(sceneId);
    const ox = cx ?? Math.floor((sc?.w || 80) / 2);
    const oy = cy ?? Math.floor((sc?.h || 80) / 2);
    if (!sc || !grid) return { x: ox, y: oy };
    for (let r = 0; r <= 30; r++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dy = -r; dy <= r; dy++) {
          const x = ox + dx, y = oy + dy;
          if (x > 2 && y > 2 && x < sc.w - 3 && y < sc.h - 3 && !grid.solid(x, y)) {
            return { x, y };
          }
        }
      }
    }
    return { x: ox, y: oy };
  }

  function inTrial(ws) {
    const r = ws?.role;
    if (!r) return false;
    const s = sessions.get(r.id);
    return !!s && ws.place?.key === s.placeKey;
  }

  function sendHud(ws, s) {
    if (!ws) return;
    if (!s) {
      send(ws, 675, w => w.i32(0));
      return;
    }
    const elapsed = Math.max(0, Math.min(s.lifeMs, now() - s.startedAt));
    const goal = s.done
      ? 'Đã chinh phục trọn vẹn 10 Đợt Thí Luyện Sinh Tử!'
      : `Đợt ${s.round}/${TOTAL_ROUNDS}: Tiêu diệt ${s.killed}/${s.total} tinh anh & Ma Đầu!`;
    const hint = `Kỷ lục cá nhân: Đợt ${ws.role?.waveTrialBest || 0}/${TOTAL_ROUNDS} · Gõ /thiluyen roi để rời lôi đài`;
    send(ws, 675, w =>
      w
        .i32(TRIAL_ID)
        .str(TRIAL_NAME)
        .i32(elapsed)
        .i32(s.lifeMs)
        .u8(s.done ? 1 : 0)
        .u16(s.round)
        .u16(TOTAL_ROUNDS)
        .i32(s.killed)
        .i32(s.total)
        .str(goal)
        .str(hint),
    );
  }

  function cleanupPlace(placeKey) {
    const actors = dummies?.get(placeKey);
    if (actors) {
      for (const d of actors.values()) {
        if (d.respawnTimer) {
          clearTimeout(d.respawnTimer);
          d.respawnTimer = null;
        }
        effects?.clear?.(d.entity);
        if (d.entity) world?.remove?.(d.entity);
      }
      dummies.delete(placeKey);
    }
    monsterAI?.forget?.(placeKey);
  }

  function warpPlayer(ws, sceneId, pt, placeObj) {
    stopActions(ws);
    if (ws.entity) world?.remove?.(ws.entity);
    ws.entity = null;
    ws.itemShop = null;
    ws.place = placeObj;
    ws.role.scene = sceneId;
    ws.role.x = pt.x;
    ws.role.y = pt.y;
    ws.ready = false;
    send(ws, 102, w => w.i32(sceneId).i16(pt.x).i16(pt.y).u8(0));
  }

  function spawnWave(ws, s, round) {
    const r = ws.role;
    const st = stats(r);
    const reinc = Math.max(0, Number(r.reincarnation) || 0);
    const baseLv = Math.max(10, (r.level || 1) + reinc * 15 + (round - 1) * 3);

    let actors = dummies.get(s.placeKey);
    if (!actors) {
      actors = new Map();
      dummies.set(s.placeKey, actors);
    } else {
      for (const old of actors.values()) {
        effects?.clear?.(old.entity);
        if (old.entity) world?.remove?.(old.entity);
      }
      actors.clear();
    }

    const normalCount = Math.min(8, 3 + Math.floor(round / 2));
    const hasBoss = round === 5 || round === 10 || round >= 8;
    const total = normalCount + (hasBoss ? 1 : 0);
    s.round = round;
    s.killed = 0;
    s.total = total;
    s.announced = true;

    const center = { x: r.x || s.center.x, y: r.y || s.center.y };
    // Sức mạnh quái cân bằng theo chỉ số thực của nhân vật để vừa kịch tính vừa có thể cày vượt ải
    const baseMobHp = Math.max(400, Math.floor((st.atk * (2.2 + round * 0.45)) * (1 + reinc * 0.12)));

    const tmpls = getVerifiedTemplates();
    for (let i = 0; i < normalCount; i++) {
      const tmpl = tmpls.normals[(round * 3 + i) % tmpls.normals.length];
      const angle = (Math.PI * 2 * i) / normalCount;
      const pt = walkablePoint(s.sceneId, Math.round(center.x + Math.cos(angle) * 4), Math.round(center.y + Math.sin(angle) * 4));
      const id = nextEntityId++;
      const maxHp = baseMobHp;
      const d = {
        id,
        cfgId: tmpl.cfgId,
        name: `[Đợt ${round}] ${tmpl.name}`,
        model: tmpl.model,
        level: baseLv,
        x: pt.x,
        y: pt.y,
        spawnX: pt.x,
        spawnY: pt.y,
        hp: maxHp,
        maxHp,
        exp: 400 + baseLv * 35,
        copper: 500 + baseLv * 25,
        direction: i % 8,
        waveTrial: s.placeKey,
        waveOwnerId: r.id,
      };
      d.entity = {
        id: d.id,
        actor: d,
        scene: s.sceneId,
        place: s.placeKey,
        x: d.x,
        y: d.y,
        write: w =>
          w
            .u32(d.id)
            .u8(3)
            .str(d.name)
            .i32(d.cfgId)
            .i32(d.model)
            .u8(0)
            .u16(d.level)
            .i16(d.x)
            .i16(d.y)
            .u8(d.direction)
            .i32(d.hp)
            .i32(d.maxHp)
            .u8(d.hp <= 0 ? 1 : 0)
            .u8(0)
            .u16(0),
      };
      actors.set(d.id, d);
      world?.add?.(d.entity);
    }

    if (hasBoss) {
      const bossTmpl = tmpls.bosses[round % tmpls.bosses.length];
      const pt = walkablePoint(s.sceneId, center.x + 3, center.y - 3);
      const id = nextEntityId++;
      const maxHp = Math.floor(baseMobHp * (round === 10 ? 4.2 : 2.8));
      const d = {
        id,
        cfgId: bossTmpl.cfgId,
        name: `【Ma Đầu Đợt ${round}】${bossTmpl.name}`,
        model: bossTmpl.model,
        level: baseLv + 5,
        x: pt.x,
        y: pt.y,
        spawnX: pt.x,
        spawnY: pt.y,
        hp: maxHp,
        maxHp,
        exp: 2500 + baseLv * 120,
        copper: 15000 + baseLv * 250,
        direction: 4,
        boss: true,
        waveTrial: s.placeKey,
        waveOwnerId: r.id,
      };
      d.entity = {
        id: d.id,
        actor: d,
        scene: s.sceneId,
        place: s.placeKey,
        x: d.x,
        y: d.y,
        write: w =>
          w
            .u32(d.id)
            .u8(3)
            .str(d.name)
            .i32(d.cfgId)
            .i32(d.model)
            .u8(0)
            .u16(d.level)
            .i16(d.x)
            .i16(d.y)
            .u8(d.direction)
            .i32(d.hp)
            .i32(d.maxHp)
            .u8(d.hp <= 0 ? 1 : 0)
            .u8(0)
            .u16(0),
      };
      actors.set(d.id, d);
      world?.add?.(d.entity);
    }

    sendHud(ws, s);
    send(ws, 112, w => w.u8(1).str(`⚔ 【Thí Luyện Sinh Tử — Đợt ${round}/${TOTAL_ROUNDS}】${total} mục tiêu đã xuất hiện! Hãy quét sạch lôi đài!`));
  }

  function start(ws) {
    const r = ws?.role;
    if (!r) return ['Không tìm thấy nhân vật.'];
    if (inTrial(ws)) {
      const s = sessions.get(r.id);
      sendHud(ws, s);
      return [`Đại hiệp đang ở trong Thí Luyện Sinh Tử Đợt ${s.round}/${TOTAL_ROUNDS} (${s.killed}/${s.total}). Gõ /thiluyen roi để thoát.`];
    }
    if (ws.place || r.dungeon) {
      return ['Đại hiệp đang ở trong Phó Bản khác, hãy rời phó bản trước khi vào Thí Luyện Sinh Tử!'];
    }
    if ((r.combat?.hp ?? 1) <= 0) {
      return ['Nhân vật đang tử vong, hãy hồi sinh trước khi bước lên Lôi Đài Thí Luyện!'];
    }

    const sceneId = pickArenaScene(r.scene);
    const sc = scenes.get(sceneId);
    const center = walkablePoint(sceneId, Math.floor((sc?.w || 80) / 2), Math.floor((sc?.h || 80) / 2));
    const placeKey = `${sceneId}#trial${nextTrialSeq++}`;
    const placeObj = { scene: sceneId, key: placeKey, waveTrial: true, ownerId: r.id };

    const s = {
      ownerId: r.id,
      sceneId,
      placeKey,
      placeObj,
      center,
      home: { scene: r.scene, x: r.x, y: r.y },
      startedAt: now(),
      lifeMs: LIFE_MS,
      round: 1,
      killed: 0,
      total: 0,
      done: false,
      closeAt: 0,
      announced: false,
    };
    sessions.set(r.id, s);
    r.waveTrialHome = { ...s.home };
    dummies.set(placeKey, new Map()); // Chặn dummy() sinh quái dã ngoại vào lôi đài riêng

    warpPlayer(ws, sceneId, center, placeObj);
    save();
    return [
      `🔥 Đã tiến vào 【Lôi Đài Thí Luyện Sinh Tử】 (10 Đợt)! Tiêu diệt hết quái mỗi đợt để hồi 40% HP/MP và nhận thưởng liên hoàn!`,
    ];
  }

  function leave(ws, { reason = 'Đã rời Lôi Đài Thí Luyện Sinh Tử.', restoreVitals = true } = {}) {
    const r = ws?.role;
    if (!r) return false;
    const s = sessions.get(r.id);
    sessions.delete(r.id);
    delete r.waveTrialHome;
    if (s) cleanupPlace(s.placeKey);
    if (!s && !ws.place?.waveTrial) return false;

    send(ws, 675, w => w.i32(0));
    if (restoreVitals) {
      const st = stats(r);
      r.combat ||= { cooldowns: {}, castUntil: 0, buffs: {} };
      r.combat.hp = st.hp;
      r.combat.mp = st.mp;
      delete r.combat.inCombatUntil;
    }
    const home = s?.home || { scene: 20002, ...walkablePoint(20002, 70, 72) };
    warpPlayer(ws, home.scene, { x: home.x, y: home.y }, null);
    onChange(ws);
    save();
    if (reason) send(ws, 112, w => w.u8(1).str(reason));
    return true;
  }

  function onWaveCleared(ws, s) {
    const r = ws.role;
    const round = s.round;
    r.waveTrialBest = Math.max(r.waveTrialBest || 0, round);

    // Hồi 40% HP & MP sau mỗi đợt
    const st = stats(r);
    r.combat ||= { cooldowns: {}, castUntil: 0, buffs: {} };
    r.combat.hp = Math.min(st.hp, Math.max(1, (r.combat.hp || 1)) + Math.floor(st.hp * 0.4));
    r.combat.mp = Math.min(st.mp, (r.combat.mp || 0) + Math.floor(st.mp * 0.4));

    const lv = Math.max(1, r.level || 1);
    const expGain = Math.floor((8000 + lv * 1500) * (1 + round * 0.3));
    const copperGain = Math.floor((80000 + lv * 3000) * (1 + round * 0.25));
    const zhenqiGain = 2000 + round * 1200;
    const lockedGain = 60 + round * 40 + (round === 5 ? 300 : round === 10 ? 1000 : 0);

    rewardExp(r, expGain, copperGain);
    r.zhenqi ||= { now: 0, max: 1_000_000 };
    r.zhenqi.now = Math.min(r.zhenqi.max || 1_000_000, (r.zhenqi.now || 0) + zhenqiGain);
    r.wallet ||= { gold: 0, locked: 0 };
    r.wallet.locked = (r.wallet.locked || 0) + lockedGain;

    const items = [];
    let topup = 0;
    if (round === 5) {
      items.push({ id: 9221, count: 2 }, { id: 1213, count: 8 });
      topup = 150;
    } else if (round === 10) {
      items.push({ id: 9222, count: 2 }, { id: 9221, count: 3 }, { id: 7006, count: 2 });
      topup = 400;
    }
    if (topup > 0) onTopupBonus(ws, topup, `Vượt Đợt ${round} Thí Luyện Sinh Tử`);

    const overflow = [];
    for (const it of items) {
      if (!grant(r, it.id, it.count)) overflow.push({ id: it.id, count: it.count, bind: true });
    }
    if (overflow.length && deliverMail) {
      deliverMail(r, {
        from: 'Lôi Đài Sinh Tử',
        title: `Chiến Lợi Phẩm Thí Luyện Đợt ${round}`,
        body: `Chúc mừng đại hiệp ${r.name} vượt qua Đợt ${round}/${TOTAL_ROUNDS} Thí Luyện Sinh Tử!`,
        items: overflow,
      });
    }

    if (ws.entity) {
      for (const peer of world?.observers?.(ws.entity) || []) {
        send(peer, 110, w => w.u32(r.id).i32(r.combat.hp).i32(st.hp));
      }
    }
    onChange(ws);
    save();

    const summary = `【Vượt Đợt ${round}/${TOTAL_ROUNDS}】Hồi 40% HP/MP · +${expGain.toLocaleString('vi-VN')} EXP, +${copperGain.toLocaleString('vi-VN')} Đồng, +${zhenqiGain.toLocaleString('vi-VN')} Chân Khí, +${lockedGain} TP Khóa${topup ? `, +${topup} TPoint Nạp VNG` : ''}!`;
    send(ws, 108, w => w.u8(0).u32(0).str('【Thí Luyện】').str(summary));

    if (round >= TOTAL_ROUNDS) {
      s.done = true;
      s.closeAt = now() + 8000;
      sendHud(ws, s);
      send(ws, 112, w => w.u8(1).str('🏆 Chúc mừng đại hiệp đã CHINH PHỤC ĐỈNH PHONG 10/10 ĐỢT THÍ LUYỆN SINH TỬ! Tự động rời lôi đài sau 8 giây.'));
      broadcast(`【Thí Luyện Sinh Tử】Đại hiệp [${r.name}] thần uy vô địch, một mình quét sạch toàn bộ 10/10 Đợt Thí Luyện Sinh Tử, đoạt Đại Lễ Bao Chí Tôn!`);
      return;
    }

    spawnWave(ws, s, round + 1);
  }

  function killed(d, killerWs) {
    if (!d?.waveTrial) return false;
    const s = sessions.get(d.waveOwnerId);
    const timer = setTimeout(() => {
      const map = dummies?.get(d.waveTrial);
      map?.delete(d.id);
      if (d.entity) world?.remove?.(d.entity);
    }, 2500);
    timer.unref?.();

    if (!s || s.done) return true;
    s.killed = Math.min(s.total, s.killed + 1);
    if (killerWs) {
      if (s.killed >= s.total) {
        onWaveCleared(killerWs, s);
      } else {
        sendHud(killerWs, s);
      }
    }
    return true;
  }

  // Khi nhân vật bị đánh bại trong Thí Luyện: hồi sinh an toàn về bản đồ cũ không mất EXP!
  function onPlayerDeath(ws) {
    if (!inTrial(ws)) return false;
    const s = sessions.get(ws.role.id);
    const reached = s ? s.round : 1;
    leave(ws, {
      reason: `【Thí Luyện Kết Thúc】Đại hiệp dừng bước tại Đợt ${reached}/${TOTAL_ROUNDS} (Kỷ lục: Đợt ${ws.role.waveTrialBest || 0}). Đã hồi phục đầy Sinh Lực và đưa về bản đồ cũ an toàn!`,
      restoreVitals: true,
    });
    return true;
  }

  function tick(ws) {
    const r = ws?.role;
    if (!r || !ws.ready) return;
    const s = sessions.get(r.id);
    if (!s) return;
    if (ws.place?.key !== s.placeKey || r.scene !== s.sceneId) {
      sessions.delete(r.id);
      delete r.waveTrialHome;
      cleanupPlace(s.placeKey);
      send(ws, 675, w => w.i32(0));
      return;
    }
    if (!s.announced) {
      spawnWave(ws, s, 1);
      return;
    }
    const t = now();
    if (s.done && s.closeAt && t >= s.closeAt) {
      leave(ws, { reason: 'Đã hoàn tất Thí Luyện Sinh Tử và trở về giang hồ!', restoreVitals: true });
      return;
    }
    if (!s.done && t - s.startedAt >= s.lifeMs) {
      leave(ws, { reason: 'Đã hết 15 phút Thí Luyện Sinh Tử! Nhân vật được đưa về bản đồ cũ an toàn.', restoreVitals: true });
    }
  }

  function logout(ws) {
    const r = ws?.role;
    if (!r) return;
    const s = sessions.get(r.id);
    if (s) {
      sessions.delete(r.id);
      cleanupPlace(s.placeKey);
      Object.assign(r, s.home);
      delete r.waveTrialHome;
    }
    if (ws.place?.waveTrial) ws.place = null;
  }

  function login(r) {
    if (r?.waveTrialHome) {
      Object.assign(r, r.waveTrialHome);
      delete r.waveTrialHome;
    }
  }

  function topLines() {
    const ranked = roles()
      .filter(r => r && !r.isClone && (r.waveTrialBest || 0) > 0)
      .sort((a, b) => (b.waveTrialBest || 0) - (a.waveTrialBest || 0) || (b.level || 1) - (a.level || 1))
      .slice(0, 10);
    if (!ranked.length) return ['🏆 Chưa có cao thủ nào ghi danh Bảng Vàng Thí Luyện Sinh Tử. Gõ /thiluyen để khai chiến!'];
    return [
      '🏆 【Bảng Vàng Thí Luyện Sinh Tử】:',
      ...ranked.map((r, i) => ` #${i + 1} ${r.name} (Cấp ${r.level || 1}${r.reincarnation ? ` · CS ${r.reincarnation}` : ''}) — Vượt Đợt ${r.waveTrialBest}/${TOTAL_ROUNDS}`),
    ];
  }

  return {
    TRIAL_ID,
    TOTAL_ROUNDS,
    inTrial,
    start,
    leave,
    killed,
    onPlayerDeath,
    tick,
    logout,
    login,
    topLines,
    sessions,
  };
};
