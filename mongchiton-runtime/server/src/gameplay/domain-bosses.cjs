// Hệ Sinh Thái BOSS Hộ Vực Đa Giai Đoạn & Rương Phong Ấn Hoàng Kim trên 28 Bản Đồ Mở Rộng (20301..20328):
//   • Mỗi bản đồ mở rộng 20301..20328 có 1 【BOSS Hộ Vực】 trấn giữ lãnh địa (domainBoss: true, isBoss: true)
//   • 2 giai đoạn Cuồng Nộ theo % Sinh Lực khi giao chiến thực tế:
//       - Giai đoạn 1 (<= 65% HP — Hộ Vực Triệu Tập): phát thoại chiến đấu kiếm hiệp (S825 + S108 bong bóng thoại trên đầu),
//         tăng +25% sát thương & tốc độ truy kích trong monster-ai.cjs, triệu hồi 2 【Hộ Vệ Hộ Vực】 trên ô đi được (!solid) cùng vây đánh
//       - Giai đoạn 2 (<= 30% HP — Huyết Chiến Đỉnh Phong): phát thoại tuyệt kỹ cuồng nộ + chấn động kim quang S117,
//         tăng +45% sát thương & tốc độ ra đòn, phát xung kích hộ vực và triệu hồi thêm 【Thân Vệ Tử Sĩ】 trợ chiến
//   • Khi BOSS Hộ Vực bị hạ gục: phát di ngôn bại trận và bung ngẫu nhiên 3–5 【Rương Phong Ấn Hoàng Kim (912601)】
//     (hiệu ứng rương báu eid2830 lấp lánh trên mặt đất qua drops.spawnBurst S250) quanh hiện trường để người chơi nhặt thưởng nóng (C270 / autoPick)
//   • Nhấp đúp mở Rương Phong Ấn Hoàng Kim (C260 hoặc /hovuc mo) nhận Đồng, Chân Khí, TP Khóa, Tinh Hồn Thần Binh, Thảo Dược Luyện Đan & Bảo Thạch Cấp 6–10.

const { writeAttack } = require('../combat/attack-packet.cjs');

const ITEM_IDS = Object.freeze({
  SEALED_GOLDEN_CHEST: 912601, // Rương Phong Ấn Hoàng Kim
});

// Icon 5044 / iconBig 5051 đã xác minh 100% tồn tại trên client/cdn-mct.tepaylink.vn/h5/res/data/{ico_jpg,ico_big} (0 lỗi 404).
const ITEMS = Object.freeze([
  {
    id: ITEM_IDS.SEALED_GOLDEN_CHEST,
    name: 'Rương Phong Ấn Hoàng Kim',
    desc: '<font color="#ffd700">【Chiến Lợi Phẩm BOSS Hộ Vực Đại Lục】</font><br>Bảo rương hoàng kim vỡ phong ấn văng ra quanh hiện trường khi đánh bại <b>BOSS Hộ Vực</b> trên 28 bản đồ mở rộng (20301..20328).<br><font color="#08ff19">Mở rương (nhấp đúp hoặc /hovuc mo):</font> Nhận thưởng nóng lượng lớn <b>Đồng</b>, <b>Chân Khí</b>, <b>TP Khóa</b> cùng bảo vật ngẫu nhiên: <b>Mảnh Thần Thiết</b>, <b>Tinh Hồn Thần Binh</b>, <b>Thảo Dược / Nội Đan Luyện Đan</b> & <b>Bảo Thạch Cấp 6–10</b>!',
    kind: 1,
    position: 0,
    limitGrade: 1,
    party: 0,
    stack: 99,
    icon: 5044,
    iconBig: 5051,
    ground: 2830,
    buyPrice: 0,
    salePrice: 30000,
    flags: 3,
    quality: 6,
    grade: 360,
  },
]);

const PHASE1_HP_RATIO = 0.65;
const PHASE2_HP_RATIO = 0.30;

const PHASE1_LINES = Object.freeze([
  'Lũ phàm nhân to gan dám xâm phạm cấm địa! Hộ Vệ Quân nghe lệnh — kết trận tru sát!',
  'Kiếm khí nơi đây do bản tọa trấn giữ ngàn năm, Hộ Vệ đâu — nghiền nát kẻ địch!',
  'Khá lắm! Đã bức ta xuất lĩnh bài hộ vực — chúng tướng sĩ, vây khốn tứ phương!',
  'Chân nguyên đại lục hội tụ! Hộ Vệ Tinh Anh, theo bản tọa nghênh địch!',
]);

const PHASE2_LINES = Object.freeze([
  'Huyết mạch hộ vực thiêu đốt! Thiên địa đồng quy — tiếp chiêu Cuồng Nộ Thiên Kiếp!',
  'Bản tọa thề không lùi nửa bước! Phá phong ấn — Huyết Sát Cuồng Lôi bộc phát!',
  'Khinh thường uy nghiêm hộ vực ư?! Thân Vệ Tử Sĩ, liều mình quyết chiến!',
  'Cửu thiên chấn động, vạn kiếm tề phát — xem ai sống sót rời khỏi lãnh địa này!',
]);

const DEATH_LINES = Object.freeze([
  'Phong ấn hoàng kim đã vỡ… cơ duyên đại lục này, đành nhường cho đại hiệp!',
  'Hảo võ công! Rương Phong Ấn ngàn năm của bản tọa… nay thuộc về kẻ mạnh!',
  'Không ngờ giang hồ lại xuất hiện kỳ tài bậc này… bảo khố hộ vực khai mở!',
]);

const CHEST_BONUS_POOLS = Object.freeze([
  { id: 912101, min: 2, max: 4, weight: 26 }, // Mảnh Thần Thiết
  { id: 912401, min: 1, max: 2, weight: 20 }, // Tinh Hồn Thần Binh
  { id: 912501, min: 2, max: 3, weight: 16 }, // Thiên Sơn Tuyết Liên
  { id: 912502, min: 2, max: 3, weight: 16 }, // Cửu Diệp Linh Chi
  { id: 912503, min: 1, max: 2, weight: 12 }, // Yêu Thú Nội Đan
  { id: 6601,   min: 1, max: 1, weight: 10 }, // Hồng Ngọc (loại 6)
  { id: 6701,   min: 1, max: 1, weight: 8 },  // Hồng Ngọc (loại 7)
  { id: 6702,   min: 1, max: 1, weight: 7 },  // Mã Não (loại 7)
  { id: 6801,   min: 1, max: 1, weight: 4 },  // Hồng Ngọc (Cấp 10)
  { id: 912403, min: 1, max: 1, weight: 3 },  // Hồng Hoang Đúc Hồn Thạch
]);

function findWalkableAround(grid, cx, cy, count, excludeSet = new Set()) {
  const out = [];
  for (let r = 1; r <= 6 && out.length < count; r++) {
    for (let dy = -r; dy <= r && out.length < count; dy++) {
      for (let dx = -r; dx <= r && out.length < count; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const nx = cx + dx, ny = cy + dy;
        if (nx < 2 || ny < 2) continue;
        if (grid && (nx >= grid.w - 2 || ny >= grid.h - 2 || grid.solid(nx, ny))) continue;
        const key = `${nx}:${ny}`;
        if (excludeSet.has(key)) continue;
        excludeSet.add(key);
        out.push({ x: nx, y: ny });
      }
    }
  }
  return out;
}

function pickWeightedReward(random) {
  const total = CHEST_BONUS_POOLS.reduce((s, e) => s + e.weight, 0);
  let roll = random() * total;
  let chosen = CHEST_BONUS_POOLS[0];
  for (const e of CHEST_BONUS_POOLS) {
    if ((roll -= e.weight) < 0) {
      chosen = e;
      break;
    }
  }
  const count = chosen.min + Math.floor(random() * (chosen.max - chosen.min + 1));
  return { id: chosen.id, count };
}

function createDomainBosses({
  send,
  save = () => {},
  world,
  scenes = new Map(),
  collision = null,
  dummies = new Map(),
  monsterAI = null,
  drops = null,
  inventory = null,
  defsById = new Map(),
  mobtalkTable = null,
  mobSpeech = null,
  members = (ws) => [ws.role.id],
  stats = () => ({ hp: 10000 }),
  currentHp = (r) => r.combat?.hp ?? 10000,
  deliverMail = null,
  transfer = null,
  moveEntity = null,
  canTeleport = () => true,
  ensureSceneSpawns = null,
  emitBreakthroughVfx = () => {},
  onChange = () => {},
  random = Math.random,
}) {
  const notice = (ws, text) => send(ws, 112, (w) => w.u8(1).str(text));
  const chatSys = (ws, tag, lines) => {
    const list = Array.isArray(lines) ? lines : [lines];
    for (const line of list) {
      if (!line) continue;
      send(ws, 904, (w) => w.u8(7).u32(0).str(tag).u8(0).str(String(line)));
    }
  };

  let nextGuardId = 86_000_001;
  // Map<Timeout, guardActor> để dọn sạch 100% timer xác hộ vệ khi reset BOSS hoặc dừng máy chủ (0 rò rỉ bộ nhớ).
  const pendingGuardTimers = new Map();

  function removeGuardNow(guard) {
    if (!guard) return;
    const placeMap = dummies.get(guard.place);
    if (placeMap && placeMap.get(guard.id) === guard) {
      placeMap.delete(guard.id);
    }
    if (guard.entity) {
      world.remove(guard.entity);
    }
  }

  function clearBossGuards(boss) {
    if (!boss) return;
    if (Array.isArray(boss.domainGuards)) {
      for (const g of boss.domainGuards) {
        for (const [timer, actor] of pendingGuardTimers.entries()) {
          if (actor === g) {
            clearTimeout(timer);
            pendingGuardTimers.delete(timer);
          }
        }
        removeGuardNow(g);
      }
      boss.domainGuards.length = 0;
    }
  }

  function resetBossState(boss) {
    if (!boss || !boss.domainBoss) return;
    boss.ragePhase = 0;
    boss.rageAtkMult = 1;
    clearBossGuards(boss);
  }

  function emitBossSpeech(boss, line) {
    if (!boss?.entity || !line) return;
    if (mobSpeech && typeof mobSpeech.battleCry === 'function') {
      mobSpeech.battleCry(boss.entity, line);
      return;
    }
    // Phát đồng thời gói S825 MonsterSay (nếu bảng mobtalk có cfgId) & S108 bong bóng thoại trực tiếp trên đầu BOSS
    const lines = mobtalkTable?.get?.(boss.cfgId);
    if (Array.isArray(lines) && lines.length > 0) {
      const validIdx = [];
      for (let i = 0; i < Math.min(255, lines.length); i++) {
        if (typeof lines[i] === 'string' && lines[i].length > 0) validIdx.push(i + 1);
      }
      if (validIdx.length > 0) {
        const pick = validIdx[Math.floor(random() * validIdx.length)];
        for (const peer of world.observers(boss.entity)) {
          if (!peer.isBot && peer.ready) send(peer, 825, (w) => w.u32(boss.id).u8(pick));
        }
      }
    }
    for (const peer of world.observers(boss.entity)) {
      if (!peer.isBot && peer.ready) {
        send(peer, 108, (w) => w.u8(1).u32(boss.id).str(boss.name).str(line));
      }
    }
  }

  function summonGuards(boss, attackerWs, count, titlePrefix) {
    const sceneId = boss.entity?.scene;
    const place = boss.entity?.place ?? sceneId;
    const actors = dummies.get(place);
    if (!sceneId || !actors) return [];
    const grid = collision?.maps?.get(sceneId);

    boss.domainGuards ||= [];
    boss.domainGuards = boss.domainGuards.filter((g) => g && g.hp > 0 && !g.respawning && actors.has(g.id));
    const occupied = new Set([`${boss.x}:${boss.y}`]);
    for (const g of boss.domainGuards) occupied.add(`${g.x}:${g.y}`);

    const spots = findWalkableAround(grid, boss.x, boss.y, count, occupied);
    const tpl = boss.guardTemplate || {
      cfgId: boss.cfgId,
      name: 'Hộ Vực Tinh Anh',
      model: boss.model || 10030,
      level: Math.max(1, (boss.level || 100) - 5),
    };

    const spawned = [];
    for (const pt of spots) {
      while (actors.has(nextGuardId) || world.instances?.get(place)?.entities.has(nextGuardId)) {
        nextGuardId++;
        if (nextGuardId > 86_999_999) nextGuardId = 86_000_001;
      }
      const gid = nextGuardId++;
      const guardMaxHp = Math.max(4000, Math.round((boss.maxHp || 50000) * 0.20));
      const baseName = String(tpl.name || 'Tinh Anh').replace(/^【[^】]+】\s*/, '');
      const guard = {
        id: gid,
        cfgId: tpl.cfgId || boss.cfgId,
        name: `【${titlePrefix}】${baseName}`,
        model: tpl.model || boss.model || 10030,
        level: Math.max(1, (boss.level || 100) - 4),
        maxHp: guardMaxHp,
        hp: guardMaxHp,
        exp: Math.max(500, Math.round((boss.exp || 10000) * 0.15)),
        copper: Math.max(200, Math.round((boss.copper || 2000) * 0.15)),
        zhenqiBonus: Math.max(20, Math.round((boss.zhenqiBonus || 100) * 0.15)),
        x: pt.x,
        y: pt.y,
        spawnX: pt.x,
        spawnY: pt.y,
        direction: Math.floor(random() * 8),
        place,
        isDomainGuard: true,
        bossOwnerId: boss.id,
      };
      guard.entity = {
        id: gid,
        actor: guard,
        scene: sceneId,
        place,
        x: pt.x,
        y: pt.y,
        write: (w) =>
          w
            .u32(guard.id)
            .u8(3)
            .str(guard.name)
            .i32(guard.cfgId || 0)
            .i32(guard.model || 143)
            .u8(0)
            .u16(guard.level ?? 1)
            .i16(guard.x)
            .i16(guard.y)
            .u8(guard.direction || 0)
            .i32(guard.hp)
            .i32(guard.maxHp)
            .u8(guard.hp <= 0 ? 1 : 0)
            .u8(0)
            .u16(0),
      };
      actors.set(gid, guard);
      world.add(guard.entity);
      if (attackerWs?.role) {
        monsterAI?.engage?.(guard, attackerWs);
      }
      boss.domainGuards.push(guard);
      spawned.push(guard);
    }
    return spawned;
  }

  // Xung kích cuồng nộ giai đoạn 2 (<= 30% HP): gây sát thương cảnh cáo an toàn (tối đa 12% MaxHP, luôn chừa >= 1 HP).
  function unleashPhase2Shockwave(boss) {
    if (!boss?.entity) return;
    const observers = [...world.observers(boss.entity)];
    const hitPeers = observers.filter(
      (p) =>
        !p.isBot &&
        p.ready &&
        p.role &&
        Math.max(Math.abs((p.role.x || 0) - boss.x), Math.abs((p.role.y || 0) - boss.y)) <= 8 &&
        currentHp(p.role) > 1,
    );
    for (const peer of observers) {
      if (!peer.isBot && peer.ready) {
        send(peer, 117, (w) => w.u32(peer.role?.id || boss.id));
      }
    }
    if (!hitPeers.length) return;
    for (const peer of observers) {
      if (!peer.isBot && peer.ready) {
        send(peer, 214, (w) => {
          w.u32(boss.id).i32(50000).u8(hitPeers.length);
          for (const v of hitPeers) w.u32(v.role.id).u16(200);
        });
      }
    }
    for (const victim of hitPeers) {
      const maxHp = Math.max(100, stats(victim.role).hp || 1000);
      const cur = currentHp(victim.role);
      const shockDmg = Math.min(cur - 1, Math.max(1, Math.floor(maxHp * 0.12)));
      if (shockDmg <= 0) continue;
      const left = cur - shockDmg;
      victim.role.combat.hp = left;
      for (const peer of observers) {
        if (!peer.isBot && peer.ready) {
          send(peer, 109, (w) => writeAttack(w, { attacker: boss.id, target: victim.role.id, skill: 50000, dmg: shockDmg, hp: left }));
          send(peer, 110, (w) => w.u32(victim.role.id).i32(left).i32(maxHp));
        }
      }
      onChange(victim);
    }
  }

  // Gọi ngay sau khi BOSS nhận sát thương nhưng vẫn còn sống (boss.hp > 0).
  function onBossDamaged(attackerWs, boss) {
    if (!boss?.domainBoss || boss.hp <= 0 || boss.respawning || !(boss.maxHp > 0)) return null;
    const ratio = boss.hp / boss.maxHp;
    const curPhase = boss.ragePhase || 0;
    const result = { triggeredPhases: [], guardsSpawned: 0 };

    if (curPhase < 1 && ratio <= PHASE1_HP_RATIO) {
      boss.ragePhase = 1;
      boss.rageAtkMult = 1.25;
      const line = PHASE1_LINES[Math.floor(random() * PHASE1_LINES.length)];
      emitBossSpeech(boss, line);
      const guards = summonGuards(boss, attackerWs, 2, 'Hộ Vệ Hộ Vực');
      result.triggeredPhases.push(1);
      result.guardsSpawned += guards.length;
      for (const peer of world.observers(boss.entity)) {
        if (!peer.isBot && peer.ready) {
          notice(peer, `🔥 【Cuồng Nộ Sơ Kỳ — 65% HP】${boss.name} gầm vang triệu hồi ${guards.length} Hộ Vệ Hộ Vực, uy lực tăng +25%!`);
        }
      }
    }

    if ((boss.ragePhase || 0) < 2 && ratio <= PHASE2_HP_RATIO) {
      boss.ragePhase = 2;
      boss.rageAtkMult = 1.45;
      const line = PHASE2_LINES[Math.floor(random() * PHASE2_LINES.length)];
      emitBossSpeech(boss, line);
      const aliveGuards = (boss.domainGuards || []).filter((g) => g.hp > 0 && !g.respawning).length;
      const extraNeed = aliveGuards < 2 ? 1 : 0;
      const extraGuards = extraNeed > 0 ? summonGuards(boss, attackerWs, extraNeed, 'Thân Vệ Tử Sĩ') : [];
      unleashPhase2Shockwave(boss);
      result.triggeredPhases.push(2);
      result.guardsSpawned += extraGuards.length;
      for (const peer of world.observers(boss.entity)) {
        if (!peer.isBot && peer.ready) {
          notice(peer, `⚡ 【Huyết Chiến Đỉnh Phong — 30% HP】${boss.name} bộc phát Xung Kích Hộ Vực, sát thương tăng +45%!`);
        }
      }
    }

    return result.triggeredPhases.length ? result : null;
  }

  // Xử lý khi Hộ Vệ (isDomainGuard) hoặc BOSS Hộ Vực (domainBoss) bị tiêu diệt.
  function onEntityKilled(actor, killerWs) {
    if (!actor) return { handledAsGuard: false, chestsSpawned: [] };

    if (actor.isDomainGuard) {
      const timer = setTimeout(() => {
        pendingGuardTimers.delete(timer);
        removeGuardNow(actor);
      }, 3000);
      timer.unref?.();
      pendingGuardTimers.set(timer, actor);
      return { handledAsGuard: true, chestsSpawned: [] };
    }

    if (!actor.domainBoss) return { handledAsGuard: false, chestsSpawned: [] };

    const deathLine = DEATH_LINES[Math.floor(random() * DEATH_LINES.length)];
    emitBossSpeech(actor, deathLine);
    clearBossGuards(actor);

    // Xuất hiện ngẫu nhiên 3–5 Rương Phong Ấn Hoàng Kim (912601) quanh hiện trường cho người chơi nhặt thưởng nóng!
    const chestCount = 3 + Math.floor(random() * 3); // 3..5 rương
    const sceneId = actor.entity?.scene;
    const place = actor.entity?.place ?? sceneId;
    let chestsSpawned = [];
    if (drops?.spawnBurst && sceneId) {
      const owners = killerWs?.role ? members(killerWs) : [];
      if (killerWs?.ready) {
        inventory?.held?.(killerWs, [{ id: ITEM_IDS.SEALED_GOLDEN_CHEST }]);
      }
      const chestEntries = Array.from({ length: chestCount }, () => ({
        itemId: ITEM_IDS.SEALED_GOLDEN_CHEST,
        count: 1,
        quality: 6,
        rare: true,
        category: 'other',
      }));
      chestsSpawned = drops.spawnBurst(sceneId, { x: actor.x, y: actor.y }, chestEntries, owners, place);
    }

    if (actor.entity) {
      for (const peer of world.observers(actor.entity)) {
        if (!peer.isBot && peer.ready) {
          const msg = `🏆 【BOSS Hộ Vực Bại Trận】Phong ấn vỡ tan! Xuất hiện ${chestsSpawned.length} × [Rương Phong Ấn Hoàng Kim] quanh (${actor.x}:${actor.y}) — mau nhặt thưởng nóng!`;
          notice(peer, msg);
          chatSys(peer, '【BOSS Hộ Vực】', msg);
        }
      }
    }

    return { handledAsGuard: false, chestsSpawned };
  }

  // Mở Rương Phong Ấn Hoàng Kim (912601) qua nhấp đúp C260 trong túi hoặc lệnh /hovuc mo
  function openSealedChest(ws, item, rawCount = 1) {
    if (!ws?.ready || !item || item.id !== ITEM_IDS.SEALED_GOLDEN_CHEST || (item.count || 0) <= 0) return false;
    const r = ws.role;
    const openCount = Math.max(1, Math.min(item.count, Math.floor(Number(rawCount) || 1)));
    const tierScale = Math.max(1, ((r.level || 1) / 100) + (r.reincarnation || 0) * 0.25 + (r.ascension || 0) * 0.5);

    let totalCopper = 0;
    let totalZhenqi = 0;
    let totalLocked = 0;
    const bonusMap = new Map();

    for (let i = 0; i < openCount; i++) {
      totalCopper += Math.round((120_000 + Math.floor(random() * 60_000)) * tierScale);
      totalZhenqi += Math.round((18_000 + Math.floor(random() * 8_000)) * Math.min(3, tierScale));
      totalLocked += Math.round((35 + Math.floor(random() * 20)) * Math.min(3, tierScale));
      const pick = pickWeightedReward(random);
      bonusMap.set(pick.id, (bonusMap.get(pick.id) || 0) + pick.count);
    }

    item.count -= openCount;
    r.inventory.slots = (r.inventory?.slots || []).filter((it) => it && (it.count || 0) > 0);

    if (Number.isSafeInteger((r.copper || 0) + totalCopper)) r.copper = (r.copper || 0) + totalCopper;
    r.zhenqi ||= { now: 0, max: 1_000_000 };
    r.zhenqi.now = Math.min(r.zhenqi.max || 1_000_000, (r.zhenqi.now || 0) + totalZhenqi);
    r.wallet ||= { gold: 0, locked: 0 };
    r.wallet.locked = (r.wallet.locked || 0) + totalLocked;

    const bonusItems = [...bonusMap.entries()].map(([id, count]) => ({ id, count }));
    inventory?.held?.(ws, bonusItems);

    const overflow = [];
    const gainedLabels = [];
    for (const rw of bonusItems) {
      const dName = defsById.get(rw.id)?.name || `#${rw.id}`;
      if (inventory?.grant?.(r, rw.id, rw.count)) {
        gainedLabels.push(`${dName} ×${rw.count}`);
      } else {
        overflow.push(rw);
        gainedLabels.push(`${dName} ×${rw.count} (Thư)`);
      }
    }

    if (overflow.length > 0 && deliverMail) {
      deliverMail(r, {
        from: 'Bảo Khố Hộ Vực',
        title: 'Bảo Vật Rương Phong Ấn Hoàng Kim',
        body: 'Túi đồ đã đầy khi khai mở Rương Phong Ấn Hoàng Kim, phần bảo vật còn lại được chuyển vào Phi Cáp Truyền Thư!',
        items: overflow.map((x) => ({ id: x.id, count: x.count, bind: true })),
      });
    }

    save();
    onChange(ws);
    emitBreakthroughVfx(ws);
    send(ws, 253, () => {});

    const msg = `✨ Khai mở ${openCount} × [Rương Phong Ấn Hoàng Kim]: +${totalCopper.toLocaleString('vi-VN')} Đồng, +${totalZhenqi.toLocaleString('vi-VN')} Chân Khí, +${totalLocked} TP Khóa & [${gainedLabels.join(', ')}]!`;
    notice(ws, msg);
    chatSys(ws, '【Rương Phong Ấn】', msg);
    return true;
  }

  function use(ws, item) {
    if (!ws?.ready || !item || item.id !== ITEM_IDS.SEALED_GOLDEN_CHEST) return false;
    return openSealedChest(ws, item, 1);
  }

  function openFromBagCommand(ws, mode = '1') {
    const r = ws.role;
    const chestSlots = (r.inventory?.slots || []).filter((it) => it && it.slot >= 100 && it.id === ITEM_IDS.SEALED_GOLDEN_CHEST && it.count > 0);
    if (!chestSlots.length) {
      const msg = 'Trong túi chưa có [Rương Phong Ấn Hoàng Kim]. Hãy săn 【BOSS Hộ Vực】 trên các bản đồ 20301..20328 (/hovuc bay)!';
      notice(ws, msg);
      return { ok: false, message: msg };
    }
    const openAll = String(mode || '').toLowerCase() === 'all' || String(mode || '').toLowerCase() === 'tatca';
    if (openAll) {
      for (const sl of chestSlots) {
        openSealedChest(ws, sl, sl.count);
      }
      return { ok: true };
    }
    openSealedChest(ws, chestSlots[0], Math.max(1, Number(mode) || 1));
    return { ok: true };
  }

  function findDomainBossInScene(sceneId) {
    const actors = dummies.get(sceneId);
    if (!actors) return null;
    for (const d of actors.values()) {
      if (d?.domainBoss) return d;
    }
    return null;
  }

  function statusLines(ws) {
    const r = ws.role;
    const chestCnt = (r.inventory?.slots || [])
      .filter((it) => it && it.slot >= 100 && it.id === ITEM_IDS.SEALED_GOLDEN_CHEST)
      .reduce((s, it) => s + (it.count || 0), 0);
    const lines = [
      `🐉 【Hệ Sinh Thái BOSS Hộ Vực & Rương Phong Ấn Hoàng Kim (28 Bản Đồ 20301..20328)】`,
      `🎁 Rương Phong Ấn Hoàng Kim trong túi: ${chestCnt} rương (nhấp đúp hoặc gõ /hovuc mo [all] để mở thưởng nóng)`,
    ];
    const curBoss = findDomainBossInScene(r.scene);
    if (curBoss) {
      const pct = curBoss.respawning || curBoss.hp <= 0 ? 0 : Math.max(1, Math.round((curBoss.hp / curBoss.maxHp) * 100));
      const phaseTxt = curBoss.respawning || curBoss.hp <= 0
        ? 'Đang hồi sinh'
        : (curBoss.ragePhase === 2 ? '⚡ Huyết Chiến II (+45% Công)' : curBoss.ragePhase === 1 ? '🔥 Cuồng Nộ I (+25% Công + Hộ Vệ)' : '🟢 Trấn Thủ');
      lines.push(`⚔️ Bản đồ hiện tại (#${r.scene}): ${curBoss.name} (Cấp ${curBoss.level}) tại (${curBoss.x}:${curBoss.y}) — HP ${pct}% · [${phaseTxt}]`);
    } else {
      lines.push(`🗺️ Bản đồ hiện tại chưa phải đại lục mở rộng 20301..20328. Gõ /hovuc bay [1..28] để truyền tống thẳng tới BOSS Hộ Vực!`);
    }
    lines.push('👉 Lệnh nhanh: /hovuc bay [1..28|mã_map] · /hovuc mo [all]');
    return lines;
  }

  function flyToDomainBoss(ws, rawQuery = '') {
    if (!canTeleport(ws)) return { ok: false };
    const extraMaps = require('./extra-maps.cjs');
    const r = ws.role;
    let targetScene = 0;
    if (rawQuery && String(rawQuery).trim()) {
      const dest = extraMaps.resolveDestination(rawQuery);
      if (dest && dest.id >= 20301 && dest.id <= 20328) targetScene = dest.id;
    }
    if (!targetScene) {
      if (r.scene >= 20301 && r.scene <= 20328) targetScene = r.scene;
      else targetScene = extraMaps.recommendTrainingMap(r)?.id || 20301;
    }
    if (!scenes.has(targetScene)) {
      notice(ws, `Bản đồ #${targetScene} hiện chưa khả dụng.`);
      return { ok: false };
    }
    if (r.scene !== targetScene) {
      if (!transfer || !transfer(ws, targetScene)) {
        notice(ws, 'Không thể truyền tống tới lãnh địa BOSS Hộ Vực lúc này.');
        return { ok: false };
      }
    }
    ensureSceneSpawns?.(ws);
    const boss = findDomainBossInScene(targetScene);
    if (!boss) {
      notice(ws, `Không tìm thấy BOSS Hộ Vực trên bản đồ #${targetScene}.`);
      return { ok: false };
    }
    const grid = collision?.maps?.get(targetScene);
    const landSpots = findWalkableAround(grid, boss.x, boss.y, 1);
    const land = landSpots[0] || { x: boss.x, y: boss.y };
    r.x = land.x;
    r.y = land.y;
    if (ws.entity) moveEntity?.(ws.entity, r.x, r.y);
    send(ws, 102, (w) => w.u32(r.scene).u16(r.x).u16(r.y));
    save();
    const mapName = scenes.get(targetScene)?.name || `#${targetScene}`;
    const msg = `⚔️ Đã truyền tống sát 【${boss.name}】 (Cấp ${boss.level}) tại ${mapName} (${boss.x}:${boss.y})! Hạ BOSS để bung 3–5 Rương Phong Ấn Hoàng Kim!`;
    notice(ws, msg);
    return { ok: true, boss, scene: targetScene, message: msg };
  }

  function close() {
    for (const [timer, actor] of pendingGuardTimers.entries()) {
      clearTimeout(timer);
      removeGuardNow(actor);
    }
    pendingGuardTimers.clear();
  }

  return {
    use,
    onBossDamaged,
    onEntityKilled,
    resetBossState,
    clearBossGuards,
    openSealedChest,
    openFromBagCommand,
    findDomainBossInScene,
    statusLines,
    flyToDomainBoss,
    close,
    pendingGuardTimerCount: () => pendingGuardTimers.size,
  };
}

module.exports = createDomainBosses;
module.exports.ITEM_IDS = ITEM_IDS;
module.exports.ITEMS = ITEMS;
module.exports.PHASE1_HP_RATIO = PHASE1_HP_RATIO;
module.exports.PHASE2_HP_RATIO = PHASE2_HP_RATIO;
module.exports.PHASE1_LINES = PHASE1_LINES;
module.exports.PHASE2_LINES = PHASE2_LINES;
module.exports.DEATH_LINES = DEATH_LINES;
module.exports.CHEST_BONUS_POOLS = CHEST_BONUS_POOLS;
