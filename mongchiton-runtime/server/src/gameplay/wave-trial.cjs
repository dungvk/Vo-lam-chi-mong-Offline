// Hệ thống Cửu Trùng Tháp 20 Tầng & Chúc Phúc Chiến Trường (Affix) — nâng cấp từ Thí Luyện Sinh Tử (build 7c1bebf98598).
// Đưa người chơi vào không gian lôi đài riêng (`place` tách biệt trên đấu trường 20215 hoặc bản đồ sẵn có),
// hiển thị HUD Phó Bản gốc của client bằng gói S675:
//   S675: i32 id, str name, i32 elapsedMs, i32 lifeMs, u8 flags, u16 round, u16 rounds, i32 killed, i32 total, str goal, str hint
// Tính năng chiều sâu:
//   1. 20 Tầng leo tháp kịch tính (Tầng 5 · 10 · 15 · 20 xuất hiện Ma Đầu / Tháp Chủ trấn tầng).
//   2. 4 Linh Phù Chúc Phúc Chiến Trường (Affix): Hút Máu (hutmau) · Cuồng Lôi (cuongloi) · Phản Đòn (phandon) · Bạo Kích (baokich).
//      Mỗi 5 tầng tự động kích hoạt thêm 1 Linh Phù mới (hoặc người chơi chủ động chọn/đổi qua `/thiluyen phu <loại>` ngay từ Tầng 1!).
//   3. Phát thưởng mốc mỗi 5 tầng (Tầng 5 · 10 · 15 · 20) qua Phi Cáp Truyền Thư (`deliverMail`) kèm 【Rương Thần Khí Cửu Trùng】 (912301).
//   4. Lưu kỷ lục tầng cao nhất (`role.waveTrialBest` 1..20 & thời gian nhanh nhất `role.waveTrialBestMs`) đồng bộ Bảng Xếp Hạng (ranking.cjs #9).

const TRIAL_ID = 9901;
const TRIAL_NAME = 'Cửu Trùng Tháp · Thí Luyện';
const TOTAL_ROUNDS = 20;
const LIFE_MS = 25 * 60 * 1000; // 25 phút chinh phục 20 tầng
const PREFERRED_SCENES = [20215, 20038, 20002, 20001];

const ITEM_IDS = Object.freeze({
  SACRED_WEAPON_CHEST: 912301, // Rương Thần Khí Cửu Trùng
});

// 100% icon nhỏ (ico_jpg/icon_11375.jpg) & icon lớn (ico_big/ico11357.png) có thật trên đĩa (0 lỗi 404).
const ITEMS = Object.freeze([
  {
    id: ITEM_IDS.SACRED_WEAPON_CHEST,
    name: 'Rương Thần Khí Cửu Trùng',
    desc: '<font color="#ffd700">【Bảo Rương Chinh Phục Cửu Trùng Tháp】</font><br>Phần thưởng mốc vinh danh cao thủ vượt <b>Tầng 5 · 10 · 15 · 20 Cửu Trùng Tháp</b>.<br><font color="#08ff19">Nhấp đúp mở rương nhận:</font> <b>Đá Mở Khóa Ám Khí (9654)</b>, <b>Long Thú Cân Thần (9393)</b>, <b>Thăng Đoạn Thạch (9142)</b>, <b>Bí Kíp Tiễn Thuật (57001..57007)</b>, <b>Mũi Tên Đặc Chế</b>, <b>Mảnh Thần Thiết</b>, <b>+35.000 Chân Khí</b> & <b>+400 TPoint Khóa</b>!',
    kind: 1,
    position: 0,
    limitGrade: 1,
    party: 0,
    stack: 99,
    icon: 11375,
    iconBig: 11357,
    model: 0,
    durability: 0,
    buyPrice: 0,
    salePrice: 10000,
    flags: 11,
    drugType: 0,
    value: 0,
    optMax: [0, 0, 0, 0, 0, 0, 0],
    quality: 5,
  },
]);

const AFFIX_ORDER = Object.freeze(['hutmau', 'cuongloi', 'phandon', 'baokich']);

// 100% icon buff HUD (3145, 4725, 3149, 4721) tồn tại thực trong res/data/ico_jpg/icon_*.jpg (0 lỗi 404).
const AFFIX_SPECS = Object.freeze({
  hutmau: {
    key: 'hutmau',
    aliases: ['1', 'hutmau', 'haphuyet', 'mau', 'drain', 'vamp'],
    effectId: 90201,
    icon: 3145,
    shortName: 'Hút Máu',
    name: 'Linh Phù · Huyết Tinh Hấp Huyết',
    desc: 'Mỗi đòn đánh trong Cửu Trùng Tháp hút 16% sát thương + 3% Sinh Lực tối đa về bản thân.',
  },
  cuongloi: {
    key: 'cuongloi',
    aliases: ['2', 'cuongloi', 'loi', 'samset', 'thunder', 'lightning'],
    effectId: 90202,
    icon: 4725,
    shortName: 'Cuồng Lôi',
    name: 'Linh Phù · Cửu Thiên Cuồng Lôi',
    desc: 'Đòn đánh giáng Cửu Thiên Lôi Điện lan tối đa 3 quái quanh mục tiêu, gây thêm +45% sát thương lôi hệ.',
  },
  phandon: {
    key: 'phandon',
    aliases: ['3', 'phandon', 'phanchan', 'giap', 'thorns', 'reflect'],
    effectId: 90203,
    icon: 3149,
    shortName: 'Phản Đòn',
    name: 'Linh Phù · Kim Cang Phản Chấn',
    desc: 'Giảm 30% sát thương nhận vào trong tháp và phản chấn thương tổn ngược lại quái tấn công.',
  },
  baokich: {
    key: 'baokich',
    aliases: ['4', 'baokich', 'crit', 'phaquan', 'satthuong'],
    effectId: 90204,
    icon: 4721,
    shortName: 'Bạo Kích',
    name: 'Linh Phù · Phá Quân Bạo Kích',
    desc: 'Tất cả đòn đánh trong tháp bùng phát Bạo Kích Hoàng Kim, tăng +35% tổng sát thương kỹ năng.',
  },
});

function resolveAffixKey(raw) {
  const q = String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  if (!q) return null;
  for (const spec of Object.values(AFFIX_SPECS)) {
    if (spec.aliases.includes(q)) return spec.key;
  }
  return null;
}

const MILESTONE_REWARDS = Object.freeze({
  5: {
    chests: 1,
    topup: 150,
    locked: 400,
    title: 'Hộ Tháp Tầng 5',
    extraItems: [
      { id: 9654, count: 1 },
      { id: 912101, count: 3 },
    ],
  },
  10: {
    chests: 2,
    topup: 300,
    locked: 800,
    title: 'Trấn Tháp Tầng 10',
    extraItems: [
      { id: 9393, count: 2 },
      { id: 9142, count: 2 },
    ],
  },
  15: {
    chests: 3,
    topup: 450,
    locked: 1400,
    title: 'Thiên Vương Tầng 15',
    extraItems: [
      { id: 9654, count: 2 },
      { id: 9393, count: 3 },
      { id: 912101, count: 6 },
    ],
  },
  20: {
    chests: 5,
    topup: 800,
    locked: 2800,
    title: 'Đỉnh Phong Cửu Trùng Tầng 20',
    extraItems: [
      { id: 9654, count: 3 },
      { id: 9393, count: 4 },
      { id: 9142, count: 4 },
      { id: 9298, count: 3 },
    ],
  },
});

// Trích xuất mẫu quái & BOSS đã xác minh từ dữ liệu gốc (lazy-cached khi người chơi đầu tiên bước vào Tháp)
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
  inventory = null,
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
  random = Math.random,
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

  function maxAffixCapacity(round) {
    // Tầng 1..4: tối đa 1 Linh Phù (nếu chọn sớm); Tầng 5..9: 1..2; Tầng 10..14: 2..3; Tầng 15..20: đủ 4 Linh Phù cộng hưởng!
    return Math.min(4, 1 + Math.floor(Math.max(0, round - 1) / 5));
  }

  function formatActiveAffixes(s) {
    if (!s || !s.affixes?.length) return 'Chưa kích hoạt';
    return s.affixes.map((k) => AFFIX_SPECS[k]?.shortName || k).join(' + ');
  }

  function syncAffixEffects(ws, s) {
    if (!ws?.entity || !effects) return;
    const activeSet = new Set(s?.affixes || []);
    const remainMs = s ? Math.max(5000, s.lifeMs - Math.max(0, now() - s.startedAt)) : 0;
    for (const spec of Object.values(AFFIX_SPECS)) {
      if (activeSet.has(spec.key) && remainMs > 0) {
        if (!effects.has(ws.entity, spec.effectId)) {
          effects.apply(ws.entity, {
            id: spec.effectId,
            icon: spec.icon,
            name: spec.name,
            desc: spec.desc,
            duration: remainMs,
            status: 0,
          });
        }
      } else if (effects.has(ws.entity, spec.effectId)) {
        effects.remove(ws.entity, spec.effectId);
      }
    }
  }

  function clearAffixEffects(ws) {
    if (!ws) return;
    for (const spec of Object.values(AFFIX_SPECS)) {
      if (ws.entity && effects?.has?.(ws.entity, spec.effectId)) {
        effects.remove(ws.entity, spec.effectId);
      } else if (ws.role?.combat?.effects?.[spec.effectId]) {
        delete ws.role.combat.effects[spec.effectId];
      }
    }
  }

  function activateNextAffix(ws, s, { preferredKey = null, reasonLabel = '' } = {}) {
    if (!s) return null;
    const pickKey =
      (preferredKey && !s.affixes.includes(preferredKey) && AFFIX_SPECS[preferredKey] ? preferredKey : null) ||
      (s.preferredAffix && !s.affixes.includes(s.preferredAffix) && AFFIX_SPECS[s.preferredAffix] ? s.preferredAffix : null) ||
      AFFIX_ORDER.find((k) => !s.affixes.includes(k)) ||
      null;
    if (!pickKey) return null;
    s.affixes.push(pickKey);
    syncAffixEffects(ws, s);
    const spec = AFFIX_SPECS[pickKey];
    const msg = `✨ ${reasonLabel || '【Chúc Phúc Chiến Trường】'}Đã khai mở [${spec.name}] (${spec.desc})! Gõ /thiluyen phu <hutmau|cuongloi|phandon|baokich> để đổi Linh Phù tùy ý!`;
    send(ws, 112, (w) => w.u8(1).str(msg));
    send(ws, 108, (w) => w.u8(0).u32(0).str('【Cửu Trùng Tháp】').str(msg));
    return spec;
  }

  function selectAffix(ws, rawKey) {
    const r = ws?.role;
    if (!r) return { ok: false, message: 'Không tìm thấy nhân vật.' };
    const key = resolveAffixKey(rawKey);
    if (!key) {
      const activeS = sessions.get(r.id);
      const lines = [
        `🔮 【Linh Phù Chúc Phúc Cửu Trùng Tháp】 — Đang kích hoạt: ${activeS ? formatActiveAffixes(activeS) : `Tự chọn mặc định: ${AFFIX_SPECS[r.waveTrialPreferredAffix]?.shortName || 'Hút Máu'}`}`,
        ...AFFIX_ORDER.map((k, idx) => `  ${idx + 1}. [${AFFIX_SPECS[k].shortName}] (${k}) — ${AFFIX_SPECS[k].desc}`),
        '👉 Gõ /thiluyen phu <hutmau | cuongloi | phandon | baokich> để chọn hoặc đổi Linh Phù trợ chiến ngay trong tháp!',
      ];
      return { ok: true, info: true, lines, message: lines[0] };
    }

    r.waveTrialPreferredAffix = key;
    const spec = AFFIX_SPECS[key];
    const s = sessions.get(r.id);
    if (!s || !inTrial(ws)) {
      save();
      return {
        ok: true,
        affix: key,
        message: `🔮 Đã đặt [${spec.name}] làm Linh Phù ưu tiên khi bước vào Cửu Trùng Tháp! Gõ /thiluyen để khai chiến!`,
      };
    }

    s.preferredAffix = key;
    const cap = maxAffixCapacity(s.round);
    if (!s.affixes.includes(key)) {
      if (s.affixes.length < cap) {
        s.affixes.push(key);
      } else {
        // Cho phép đổi Linh Phù mới nhất sang Linh Phù người chơi muốn khắc chế tầng hiện tại!
        s.affixes[s.affixes.length - 1] = key;
      }
    }
    syncAffixEffects(ws, s);
    sendHud(ws, s);
    save();
    const msg = `🔮 Đã kích hoạt [${spec.name}] (${spec.desc}) · Tổ hợp hiện tại (${s.affixes.length}/${cap}): ${formatActiveAffixes(s)}!`;
    send(ws, 112, (w) => w.u8(1).str(msg));
    return { ok: true, affix: key, activeAffixes: [...s.affixes], message: msg };
  }

  function sendHud(ws, s) {
    if (!ws) return;
    if (!s) {
      send(ws, 675, (w) => w.i32(0));
      return;
    }
    const elapsed = Math.max(0, Math.min(s.lifeMs, now() - s.startedAt));
    const affixTxt = formatActiveAffixes(s);
    const goal = s.done
      ? `Đã chinh phục trọn vẹn ${TOTAL_ROUNDS}/${TOTAL_ROUNDS} Tầng Cửu Trùng Tháp!`
      : `Tầng ${s.round}/${TOTAL_ROUNDS}: Hạ ${s.killed}/${s.total} mục tiêu · Linh Phù: ${affixTxt}`;
    const hint = `Kỷ lục: Tầng ${ws.role?.waveTrialBest || 0}/${TOTAL_ROUNDS} · /thiluyen phu <hutmau|cuongloi|phandon|baokich> · /thiluyen roi`;
    send(ws, 675, (w) =>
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
    send(ws, 102, (w) => w.i32(sceneId).i16(pt.x).i16(pt.y).u8(0));
  }

  function bossTitleForFloor(round) {
    if (round === 20) return '【Tháp Chủ Tầng 20】';
    if (round === 15) return '【Thiên Vương Tầng 15】';
    if (round === 10) return '【Trấn Tháp Tầng 10】';
    if (round === 5) return '【Hộ Tháp Tầng 5】';
    return `【Ma Đầu Tầng ${round}】`;
  }

  function spawnWave(ws, s, round) {
    const r = ws.role;
    const st = stats(r);
    const reinc = Math.max(0, Number(r.reincarnation) || 0);
    const asc = Math.max(0, Number(r.ascension) || 0);
    const baseLv = Math.min(500, Math.max(10, (r.level || 1) + reinc * 15 + asc * 25 + (round - 1) * 4));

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

    const normalCount = Math.min(10, 3 + Math.floor(round / 2));
    const isMilestoneBoss = round % 5 === 0;
    const hasBoss = isMilestoneBoss || round === 8 || round === 13 || round >= 18;
    const total = normalCount + (hasBoss ? 1 : 0);
    s.round = round;
    s.killed = 0;
    s.total = total;
    s.announced = true;

    // Tự động kích hoạt Chúc Phúc Chiến Trường ở mỗi mốc 5 tầng (Tầng 5, 10, 15, 20) hoặc nếu người chơi đã chọn sẵn Linh Phù ưu tiên từ Tầng 1!
    if (round === 1 && s.preferredAffix && !s.affixes.length) {
      activateNextAffix(ws, s, {
        preferredKey: s.preferredAffix,
        reasonLabel: '【Linh Phù Khởi Chiến Tầng 1】',
      });
    } else if (round % 5 === 0) {
      const targetCount = Math.min(4, Math.floor(round / 5));
      while (s.affixes.length < targetCount) {
        if (!activateNextAffix(ws, s, { reasonLabel: `【Chúc Phúc Mốc Tầng ${round}】` })) break;
      }
    } else {
      syncAffixEffects(ws, s);
    }

    const center = { x: r.x || s.center.x, y: r.y || s.center.y };
    const baseMobHp = Math.max(400, Math.floor(st.atk * (2.1 + round * 0.38) * (1 + reinc * 0.1 + asc * 0.15)));

    const tmpls = getVerifiedTemplates();
    for (let i = 0; i < normalCount; i++) {
      const tmpl = tmpls.normals[(round * 3 + i) % tmpls.normals.length];
      const angle = (Math.PI * 2 * i) / normalCount;
      const pt = walkablePoint(
        s.sceneId,
        Math.round(center.x + Math.cos(angle) * 4),
        Math.round(center.y + Math.sin(angle) * 4),
      );
      const id = nextEntityId++;
      const maxHp = baseMobHp;
      const d = {
        id,
        cfgId: tmpl.cfgId,
        name: `[Tầng ${round}] ${tmpl.name}`,
        model: tmpl.model,
        level: baseLv,
        x: pt.x,
        y: pt.y,
        spawnX: pt.x,
        spawnY: pt.y,
        hp: maxHp,
        maxHp,
        exp: 500 + baseLv * 45,
        copper: 600 + baseLv * 30,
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
        write: (w) =>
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
      const bossMult = round === 20 ? 5.0 : round === 15 ? 4.0 : round === 10 ? 3.4 : 2.8;
      const maxHp = Math.floor(baseMobHp * bossMult);
      const d = {
        id,
        cfgId: bossTmpl.cfgId,
        name: `${bossTitleForFloor(round)}${bossTmpl.name}`,
        model: bossTmpl.model,
        level: Math.min(500, baseLv + 6),
        x: pt.x,
        y: pt.y,
        spawnX: pt.x,
        spawnY: pt.y,
        hp: maxHp,
        maxHp,
        exp: 3500 + baseLv * 160,
        copper: 20000 + baseLv * 320,
        direction: 4,
        boss: true,
        isBoss: true,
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
        write: (w) =>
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
    send(ws, 112, (w) =>
      w
        .u8(1)
        .str(
          `⚔ 【Cửu Trùng Tháp — Tầng ${round}/${TOTAL_ROUNDS}】${total} mục tiêu xuất trận (Linh Phù: ${formatActiveAffixes(s)})!`,
        ),
    );
  }

  function start(ws, rawPreferredAffix = '') {
    const r = ws?.role;
    if (!r) return ['Không tìm thấy nhân vật.'];
    const pref = resolveAffixKey(rawPreferredAffix);
    if (pref) r.waveTrialPreferredAffix = pref;

    if (inTrial(ws)) {
      const s = sessions.get(r.id);
      sendHud(ws, s);
      return [
        `Đại hiệp đang chinh chiến Cửu Trùng Tháp Tầng ${s.round}/${TOTAL_ROUNDS} (${s.killed}/${s.total} · Linh Phù: ${formatActiveAffixes(s)}). Gõ /thiluyen phu <hutmau|cuongloi|phandon|baokich> hoặc /thiluyen roi.`,
      ];
    }
    if (ws.place || r.dungeon) {
      return ['Đại hiệp đang ở trong Phó Bản khác, hãy rời phó bản trước khi bước vào Cửu Trùng Tháp!'];
    }
    if ((r.combat?.hp ?? 1) <= 0) {
      return ['Nhân vật đang trọng thương, hãy hồi sinh trước khi bước lên Cửu Trùng Tháp!'];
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
      affixes: [],
      preferredAffix: r.waveTrialPreferredAffix || null,
    };
    sessions.set(r.id, s);
    r.waveTrialHome = { ...s.home };
    dummies.set(placeKey, new Map());

    warpPlayer(ws, sceneId, center, placeObj);
    save();
    return [
      `🔥 Đã tiến vào 【Cửu Trùng Tháp · 20 Tầng Thí Luyện】! Mỗi 5 tầng tự kích hoạt Linh Phù Chúc Phúc Chiến Trường & phát thưởng 【Rương Thần Khí Cửu Trùng】 qua Phi Cáp Truyền Thư!`,
      `🔮 Gõ /thiluyen phu <hutmau | cuongloi | phandon | baokich> bất cứ lúc nào để chọn Linh Phù trợ chiến!`,
    ];
  }

  function leave(ws, { reason = 'Đã rời Cửu Trùng Tháp an toàn.', restoreVitals = true, silent = false } = {}) {
    const r = ws?.role;
    if (!r) return false;
    const s = sessions.get(r.id);
    sessions.delete(r.id);
    delete r.waveTrialHome;
    clearAffixEffects(ws);
    if (s) cleanupPlace(s.placeKey);
    if (!s && !ws.place?.waveTrial) return false;

    send(ws, 675, (w) => w.i32(0));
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
    if (reason && !silent) send(ws, 112, (w) => w.u8(1).str(reason));
    return true;
  }

  function recordPersonalBest(r, round, elapsedMs) {
    const prevBest = Number(r.waveTrialBest) || 0;
    if (round > prevBest) {
      r.waveTrialBest = round;
      r.waveTrialBestMs = elapsedMs;
      return true;
    }
    if (round === prevBest && elapsedMs > 0 && (!r.waveTrialBestMs || elapsedMs < r.waveTrialBestMs)) {
      r.waveTrialBestMs = elapsedMs;
      return true;
    }
    return false;
  }

  function deliverMilestoneChestMail(ws, s, round) {
    const ms = MILESTONE_REWARDS[round];
    if (!ms) return;
    const r = ws.role;
    r.waveTrialMilestones ||= {};
    const firstClear = !r.waveTrialMilestones[round];
    if (firstClear) r.waveTrialMilestones[round] = now();

    const topup = firstClear ? ms.topup : Math.round(ms.topup * 0.4);
    if (topup > 0) onTopupBonus(ws, topup, `Chinh phục Mốc Tầng ${round} Cửu Trùng Tháp`);

    const mailItems = [
      { id: ITEM_IDS.SACRED_WEAPON_CHEST, count: ms.chests, bind: true },
      ...(firstClear ? ms.extraItems.map((it) => ({ id: it.id, count: it.count, bind: true })) : []),
    ];

    if (deliverMail) {
      deliverMail(r, {
        from: 'Cửu Trùng Tháp',
        title: `Thưởng Mốc Tầng ${round}/20 · ${ms.title}`,
        body:
          `Chúc mừng đại hiệp ${r.name} đã phá giải Tầng ${round}/${TOTAL_ROUNDS} Cửu Trùng Tháp` +
          (firstClear ? ' (Kỷ lục Phá Mốc Lần Đầu)!' : '!') +
          ` Kèm theo ${ms.chests} × [Rương Thần Khí Cửu Trùng] cùng thần tài rèn Binh Khí!`,
        items: mailItems,
      });
    } else {
      for (const it of mailItems) grant(r, it.id, it.count);
    }

    const mailNotice =
      `📬 【Phá Mốc Tầng ${round}/20】Đã gửi ${ms.chests} × [Rương Thần Khí Cửu Trùng]` +
      (firstClear ? ' + Lễ Bao Phá Mốc Lần Đầu' : '') +
      ` vào Phi Cáp Truyền Thư (phím H)!`;
    send(ws, 112, (w) => w.u8(1).str(mailNotice));
    send(ws, 108, (w) => w.u8(0).u32(0).str('【Cửu Trùng Tháp】').str(mailNotice));
  }

  function onWaveCleared(ws, s) {
    const r = ws.role;
    const round = s.round;
    const elapsedMs = Math.max(1, now() - s.startedAt);
    recordPersonalBest(r, round, elapsedMs);

    // Hồi 40% HP & MP sau mỗi tầng
    const st = stats(r);
    r.combat ||= { cooldowns: {}, castUntil: 0, buffs: {} };
    r.combat.hp = Math.min(st.hp, Math.max(1, r.combat.hp || 1) + Math.floor(st.hp * 0.4));
    r.combat.mp = Math.min(st.mp, (r.combat.mp || 0) + Math.floor(st.mp * 0.4));

    const lv = Math.max(1, r.level || 1);
    const expGain = Math.floor((8000 + lv * 1500) * (1 + round * 0.32));
    const copperGain = Math.floor((80000 + lv * 3000) * (1 + round * 0.25));
    const zhenqiGain = 2200 + round * 1400;
    const ms = MILESTONE_REWARDS[round];
    const lockedGain = 60 + round * 40 + (ms ? ms.locked : 0);

    rewardExp(r, expGain, copperGain);
    r.zhenqi ||= { now: 0, max: 1_000_000 };
    r.zhenqi.now = Math.min(r.zhenqi.max || 1_000_000, (r.zhenqi.now || 0) + zhenqiGain);
    r.wallet ||= { gold: 0, locked: 0 };
    r.wallet.locked = (r.wallet.locked || 0) + lockedGain;

    // Phát thưởng mốc Rương Thần Khí qua Phi Cáp Truyền Thư mỗi 5 tầng (5 · 10 · 15 · 20)
    if (ms) {
      deliverMilestoneChestMail(ws, s, round);
    }

    if (ws.entity) {
      for (const peer of world?.observers?.(ws.entity) || []) {
        send(peer, 110, (w) => w.u32(r.id).i32(r.combat.hp).i32(st.hp));
      }
    }
    onChange(ws);
    save();

    const summary = `【Vượt Tầng ${round}/${TOTAL_ROUNDS}】Hồi 40% HP/MP · +${expGain.toLocaleString('vi-VN')} EXP, +${copperGain.toLocaleString('vi-VN')} Đồng, +${zhenqiGain.toLocaleString('vi-VN')} Chân Khí, +${lockedGain} TP Khóa!`;
    send(ws, 108, (w) => w.u8(0).u32(0).str('【Cửu Trùng Tháp】').str(summary));

    if (round >= TOTAL_ROUNDS) {
      s.done = true;
      s.closeAt = now() + 8000;
      sendHud(ws, s);
      send(ws, 112, (w) =>
        w
          .u8(1)
          .str(
            `🏆 Chúc mừng đại hiệp đã ĐĂNG ĐỈNH ${TOTAL_ROUNDS}/${TOTAL_ROUNDS} TẦNG CỬU TRÙNG THÁP! Rương Thần Khí đã gửi vào Thư (phím H), tự rời tháp sau 8 giây.`,
          ),
      );
      broadcast(
        `【Đỉnh Phong Cửu Trùng Tháp】Đại hiệp [${r.name}] uy chấn thiên hạ, một mình quét sạch toàn bộ ${TOTAL_ROUNDS}/${TOTAL_ROUNDS} Tầng Cửu Trùng Tháp, vinh đăng Bảng Xếp Hạng & đoạt 5 Rương Thần Khí Cửu Trùng!`,
      );
      return;
    }

    spawnWave(ws, s, round + 1);
  }

  // --- Thực chiến 4 Linh Phù Chúc Phúc Chiến Trường (Hút Máu · Cuồng Lôi · Phản Đòn · Bạo Kích) ---
  function hasAffix(ws, key) {
    const r = ws?.role;
    if (!r) return false;
    const s = sessions.get(r.id);
    return !!s && ws.place?.key === s.placeKey && s.affixes.includes(key);
  }

  function modifyPlayerHit(ws, target, baseDamage) {
    if (!target?.waveTrial || !hasAffix(ws, 'baokich')) {
      return { damage: baseDamage, crit: false };
    }
    return {
      damage: Math.max(1, Math.floor(baseDamage * 1.35)),
      crit: true,
    };
  }

  function afterPlayerHit(ws, primaryTarget, dealtDamage, triggerChain = false) {
    const r = ws?.role;
    if (!r || !primaryTarget?.waveTrial) return { healed: 0, chainHits: [] };
    const s = sessions.get(r.id);
    if (!s || ws.place?.key !== s.placeKey) return { healed: 0, chainHits: [] };

    let healed = 0;
    if (s.affixes.includes('hutmau') && dealtDamage > 0) {
      const maxHp = stats(r).hp;
      const cur = Math.min(maxHp, r.combat?.hp ?? maxHp);
      const gain = Math.max(1, Math.floor(dealtDamage * 0.16 + maxHp * 0.03));
      const nextHp = Math.min(maxHp, cur + gain);
      healed = Math.max(0, nextHp - cur);
      if (healed > 0) {
        r.combat.hp = nextHp;
        if (ws.entity) {
          for (const peer of world?.observers?.(ws.entity) || []) {
            send(peer, 110, (w) => w.u32(r.id).i32(nextHp).i32(maxHp));
          }
        }
      }
    }

    const chainHits = [];
    if (triggerChain && s.affixes.includes('cuongloi') && dealtDamage > 0) {
      const actors = dummies?.get(s.placeKey);
      if (actors) {
        const boltDmg = Math.max(1, Math.floor(dealtDamage * 0.45));
        const others = [...actors.values()]
          .filter((a) => a && a.id !== primaryTarget.id && a.hp > 0 && !a.respawning)
          .sort(
            (a, b) =>
              Math.hypot(a.x - primaryTarget.x, a.y - primaryTarget.y) -
              Math.hypot(b.x - primaryTarget.x, b.y - primaryTarget.y),
          )
          .slice(0, 3);
        for (const extra of others) {
          const taken = Math.min(extra.hp, boltDmg);
          extra.hp -= taken;
          chainHits.push({ actor: extra, damage: taken, dead: extra.hp === 0 });
        }
      }
    }
    return { healed, chainHits };
  }

  function onMonsterAttack(ws, attackerMob, incomingDamage) {
    if (!attackerMob?.waveTrial || !hasAffix(ws, 'phandon')) {
      return { damage: incomingDamage, reflect: 0 };
    }
    const reduced = Math.max(1, Math.floor(incomingDamage * 0.7));
    const st = stats(ws.role);
    const reflect = Math.max(
      25,
      Math.floor(st.def * 2.2 + st.atk * 0.45 + Math.min(40_000, (attackerMob.maxHp || 1000) * 0.12)),
    );
    return { damage: reduced, reflect };
  }

  // Mở 【Rương Thần Khí Cửu Trùng】 (912301) trực tiếp trong túi (C260 -> useMount hook)
  function use(ws, item) {
    if (!item || item.id !== ITEM_IDS.SACRED_WEAPON_CHEST) return false;
    if (!ws?.ready || !ws.role) return true;
    const r = ws.role;
    const bookId = 57001 + Math.floor(random() * 7);
    const arrowId = 31304 + Math.floor(random() * 3);
    const rewards = [
      { id: 9654, count: 1 }, // Đá Mở Khóa Ám Khí
      { id: 9393, count: 2 }, // Long Thú Cân Thần (Thức tỉnh Cung)
      { id: 9142, count: 2 }, // Thăng Đoạn Thạch (Thức tỉnh Ống Tiêu)
      { id: bookId, count: 1 }, // Bí Kíp Tiễn Thuật ngẫu nhiên 1..7
      { id: arrowId, count: 80 }, // 80 Mũi Tên Đặc Chế (Băng / Hỏa / Độc)
      { id: 912101, count: 3 }, // Mảnh Thần Thiết
    ];

    item.count -= 1;
    if (item.count <= 0 && r.inventory?.slots) {
      r.inventory.slots = r.inventory.slots.filter((it) => it.count > 0);
    }

    const overflow = [];
    for (const rw of rewards) {
      if (!grant(r, rw.id, rw.count)) {
        overflow.push({ id: rw.id, count: rw.count, bind: true });
      }
    }
    if (overflow.length && deliverMail) {
      deliverMail(r, {
        from: 'Cửu Trùng Tháp',
        title: 'Vật Phẩm Rương Thần Khí Cửu Trùng',
        body: 'Túi đồ đầy nên phần thưởng còn lại từ [Rương Thần Khí Cửu Trùng] đã được chuyển vào Thư.',
        items: overflow,
      });
    }

    r.zhenqi ||= { now: 0, max: 1_000_000 };
    r.zhenqi.now = Math.min(r.zhenqi.max || 1_000_000, (r.zhenqi.now || 0) + 35_000);
    r.wallet ||= { gold: 0, locked: 0 };
    r.wallet.locked = (r.wallet.locked || 0) + 400;

    inventory?.snapshot?.(ws);
    inventory?.wallet?.(ws);
    onChange(ws);
    save();

    const msg =
      '🎁 Mở [Rương Thần Khí Cửu Trùng]: nhận Đá Mở Khóa Ám Khí ×1, Long Thú Cân Thần ×2, Thăng Đoạn Thạch ×2, Bí Kíp Tiễn Thuật ×1, Mũi Tên Đặc Chế ×80, Mảnh Thần Thiết ×3, +35.000 Chân Khí & +400 TP Khóa!';
    send(ws, 112, (w) => w.u8(1).str(msg));
    send(ws, 108, (w) => w.u8(0).u32(0).str('【Rương Thần Khí】').str(msg));
    return true;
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

  // Khi nhân vật bị đánh bại trong Tháp: hồi sinh an toàn về bản đồ cũ không mất EXP!
  function onPlayerDeath(ws) {
    if (!inTrial(ws)) return false;
    const s = sessions.get(ws.role.id);
    const reached = s ? s.round : 1;
    leave(ws, {
      reason: `【Cửu Trùng Tháp Kết Thúc】Đại hiệp dừng bước tại Tầng ${reached}/${TOTAL_ROUNDS} (Kỷ lục: Tầng ${ws.role.waveTrialBest || 0}/${TOTAL_ROUNDS}). Đã hồi phục đầy Sinh Lực và đưa về bản đồ cũ an toàn!`,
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
      clearAffixEffects(ws);
      cleanupPlace(s.placeKey);
      send(ws, 675, (w) => w.i32(0));
      return;
    }
    if (!s.announced) {
      spawnWave(ws, s, 1);
      return;
    }
    const t = now();
    if (s.done && s.closeAt && t >= s.closeAt) {
      leave(ws, { reason: 'Đã hoàn tất Cửu Trùng Tháp 20 Tầng và trở về giang hồ!', restoreVitals: true });
      return;
    }
    if (!s.done && t - s.startedAt >= s.lifeMs) {
      leave(ws, {
        reason: 'Đã hết thời gian khiêu chiến Cửu Trùng Tháp! Nhân vật được đưa về bản đồ cũ an toàn.',
        restoreVitals: true,
      });
    }
  }

  function logout(ws) {
    const r = ws?.role;
    if (!r) return;
    clearAffixEffects(ws);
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

  function leaderboard(limit = 10) {
    return roles()
      .filter((r) => r && !r.isClone && (r.waveTrialBest || 0) > 0)
      .sort(
        (a, b) =>
          (b.waveTrialBest || 0) - (a.waveTrialBest || 0) ||
          ((a.waveTrialBestMs || Infinity) - (b.waveTrialBestMs || Infinity)) ||
          (b.level || 1) - (a.level || 1),
      )
      .slice(0, Math.max(1, limit))
      .map((r, i) => ({
        rank: i + 1,
        id: r.id,
        name: r.name,
        level: r.level || 1,
        reincarnation: r.reincarnation || 0,
        bestFloor: r.waveTrialBest || 0,
        bestTimeSec: r.waveTrialBestMs ? Math.max(1, Math.round(r.waveTrialBestMs / 1000)) : null,
      }));
  }

  function topLines() {
    const ranked = leaderboard(10);
    if (!ranked.length) {
      return ['🏆 Chưa có cao thủ nào ghi danh Bảng Vàng Cửu Trùng Tháp (20 Tầng). Gõ /thiluyen để khai chiến!'];
    }
    return [
      `🏆 【Bảng Xếp Hạng Cửu Trùng Tháp (${TOTAL_ROUNDS} Tầng)】:`,
      ...ranked.map(
        (row) =>
          ` #${row.rank} ${row.name} (Cấp ${row.level}${row.reincarnation ? ` · CS ${row.reincarnation}` : ''}) — Đạt Tầng ${row.bestFloor}/${TOTAL_ROUNDS}` +
          (row.bestTimeSec ? ` (${row.bestTimeSec}s)` : ''),
      ),
    ];
  }

  return {
    TRIAL_ID,
    TRIAL_NAME,
    TOTAL_ROUNDS,
    ITEM_IDS,
    AFFIX_SPECS,
    inTrial,
    start,
    leave,
    selectAffix,
    hasAffix,
    modifyPlayerHit,
    afterPlayerHit,
    onMonsterAttack,
    use,
    killed,
    onPlayerDeath,
    tick,
    logout,
    login,
    leaderboard,
    topLines,
    sessions,
  };
};

module.exports.TRIAL_ID = TRIAL_ID;
module.exports.TRIAL_NAME = TRIAL_NAME;
module.exports.TOTAL_ROUNDS = TOTAL_ROUNDS;
module.exports.ITEM_IDS = ITEM_IDS;
module.exports.ITEMS = ITEMS;
module.exports.AFFIX_ORDER = AFFIX_ORDER;
module.exports.AFFIX_SPECS = AFFIX_SPECS;
module.exports.MILESTONE_REWARDS = MILESTONE_REWARDS;
module.exports.resolveAffixKey = resolveAffixKey;
