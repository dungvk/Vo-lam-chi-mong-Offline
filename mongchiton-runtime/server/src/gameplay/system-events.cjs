// Hệ thống lịch sự kiện chuẩn Võ Lâm Chí Mộng VNG & bộ điều khiển Admin (build 7c1bebf98598).
// Quản lý:
//   - Giờ Nhân Đôi Kinh Nghiệm (S974 X2 banner + hệ số x2 EXP đánh quái / bế quan)
//   - Đợt làm mới BOSS Thế Giới (hồi sinh tức thì + S972 Open banner + thông báo S112 kind=4)
//   - Liên Đấu 3vs3 & Hoa Sơn Luận Kiếm (lịch tự động + chế độ bật/tắt cưỡng bức từ /admin/)
//   - Bảng thông báo toàn máy chủ (S112 kind=4 marquee + lịch sử S559 Affiche)
const defaultConfig = require('../../data/system-events.json');

const NOTICE_WORLD = 4; // chunk-MBGQJ7I7 `jo = 4`: chữ chạy toàn server + lưu vào tab Thông báo
const MAX_AFFICHE = 40;
const DOTS = { daily: 1, instance: 2, pk: 4, boss: 8 }; // chunk-JPJB2LUO

const pad2 = n => String(n).padStart(2, '0');
const minuteOfDay = d => d.getHours() * 60 + d.getMinutes();

module.exports = function createSystemEvents({
  send,
  clients,
  now = () => Date.now(),
  config = defaultConfig,
  onBossWave = () => 0,
} = {}) {
  // Per-event override: { mode: 'auto' | 'open' | 'closed', until: number (0 = không giới hạn) }
  const overrides = {
    x2Exp: { mode: 'auto', until: 0 },
    arena: { mode: 'auto', until: 0 },
    huashan: { mode: 'auto', until: 0 },
  };

  const affiche = [
    {
      at: now(),
      text: 'Chào mừng đại hiệp đến với Võ Lâm Chí Mộng! Mở bảng Hoạt Động để xem lịch X2 EXP, BOSS Thế Giới, Phó Bản, Liên Đấu và Hoa Sơn Luận Kiếm.',
    },
  ];

  let lastStepAt = 0;
  let lastX2Sig = '';
  let lastArenaOpen = null;
  let lastHuashanOpen = null;
  let lastBossMinuteKey = '';

  const onlinePeers = () => [...(clients || [])].filter(p => p.ready && p.readyState === 1 && p.role);

  function expireOverride(key, t) {
    const ov = overrides[key];
    if (ov && ov.mode !== 'auto' && ov.until > 0 && ov.until <= t) {
      ov.mode = 'auto';
      ov.until = 0;
    }
    return ov;
  }

  // --- Giờ Nhân Đôi EXP (x2Exp + Giờ Vàng Mở Rộng Cuối Tuần T7 & CN) ------------------
  function windowsForDate(dt) {
    const base = config.x2Exp?.windows || [];
    const dow = dt.getDay();
    const extra = (dow === 0 || dow === 6) ? (config.x2Exp?.weekendWindows || []) : [];
    return [...base, ...extra].sort((a, b) => a.from - b.from);
  }

  function scheduledX2(t) {
    const d = new Date(t);
    const curSec = d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds();
    const todayWindows = windowsForDate(d);
    for (const w of todayWindows) {
      const startSec = w.from * 3600;
      const endSec = w.to * 3600;
      if (curSec >= startSec && curSec < endSec) {
        const until = new Date(d);
        until.setHours(w.to, 0, 0, 0);
        return { open: true, state: 1, secs: Math.max(1, endSec - curSec), from: w.from, to: w.to, until: until.getTime() };
      }
    }
    // Next upcoming window (today or tomorrow)
    let best = null;
    for (let dayOffset = 0; dayOffset <= 1; dayOffset++) {
      const dayDate = new Date(d);
      dayDate.setDate(d.getDate() + dayOffset);
      for (const w of windowsForDate(dayDate)) {
        const at = new Date(dayDate);
        at.setHours(w.from, 0, 0, 0);
        if (at <= d) continue;
        if (!best || at < best.at) best = { at, from: w.from, to: w.to };
      }
    }
    if (!best) return { open: false, state: 0, secs: 0, from: 0, to: 0, nextSecs: 0 };
    const nextSecs = Math.max(1, Math.ceil((best.at.getTime() - t) / 1000));
    const preSec = (config.x2Exp?.preNoticeMinutes ?? 15) * 60;
    if (nextSecs <= preSec) {
      return { open: false, state: 2, secs: nextSecs, from: best.from, to: best.to, nextSecs };
    }
    return { open: false, state: 0, secs: 0, from: best.from, to: best.to, nextSecs };
  }

  function x2Info(t = now()) {
    const ov = expireOverride('x2Exp', t);
    if (ov.mode === 'closed') {
      const sched = scheduledX2(t);
      return { open: false, mode: 'closed', state: 0, secs: 0, from: 0, to: 0, nextSecs: sched.nextSecs || 0 };
    }
    if (ov.mode === 'open') {
      const d = new Date(t);
      const secs = ov.until > t ? Math.max(1, Math.ceil((ov.until - t) / 1000)) : 3600;
      const end = new Date(ov.until > t ? ov.until : t + 3600 * 1000);
      const from = d.getHours();
      const to = end.getHours() === from ? (from + 1) % 24 : end.getHours();
      return { open: true, mode: 'open', state: 1, secs, from, to, until: ov.until };
    }
    return { mode: 'auto', ...scheduledX2(t) };
  }

  function expMultiplier(t = now()) {
    return x2Info(t).open ? (config.x2Exp?.multiplier || 2) : 1;
  }

  function sendX2(ws, t = now()) {
    const info = x2Info(t);
    send(ws, 974, w => w.u8(info.state).i32(info.secs).u8(info.from).u8(info.to));
  }

  // --- Liên Đấu 3vs3 (arena) ----------------------------------------------------------
  function scheduledArena(t) {
    const d = new Date(t), m = minuteOfDay(d), sec = d.getSeconds();
    const hours = config.arena?.hours || [];
    for (const [from, to] of hours) {
      if (m >= from && m < to) {
        const secs = Math.max(1, (to - m) * 60 - sec);
        const until = new Date(d);
        until.setHours(0, 0, 0, 0);
        return { open: true, secs, nextSecs: 0, until: until.getTime() + to * 60000 };
      }
    }
    let best = null;
    for (const [from] of hours) {
      const at = new Date(d);
      at.setHours(Math.floor(from / 60), from % 60, 0, 0);
      if (at <= d) at.setDate(at.getDate() + 1);
      if (!best || at < best) best = at;
    }
    const nextSecs = best ? Math.max(1, Math.ceil((best.getTime() - t) / 1000)) : 0;
    return { open: false, secs: 0, nextSecs, until: 0 };
  }

  function arenaInfo(t = now()) {
    const ov = expireOverride('arena', t);
    if (ov.mode === 'closed') return { open: false, mode: 'closed', secs: 0, nextSecs: 0, until: 0 };
    if (ov.mode === 'open') {
      const secs = ov.until > t ? Math.max(1, Math.ceil((ov.until - t) / 1000)) : 3600;
      return { open: true, mode: 'open', secs, nextSecs: 0, until: ov.until || t + 3600 * 1000 };
    }
    return { mode: 'auto', ...scheduledArena(t) };
  }

  // --- Hoa Sơn Luận Kiếm (huashan) ----------------------------------------------------
  function scheduledHuashan(t) {
    const d = new Date(t), day = d.getDay(), m = minuteOfDay(d), sec = d.getSeconds();
    const days = config.huashan?.days || [1, 4];
    const from = config.huashan?.from ?? 1260, to = config.huashan?.to ?? 1320;
    if (days.includes(day) && m >= from && m < to) {
      const until = new Date(d);
      until.setHours(0, 0, 0, 0);
      return { open: true, secs: Math.max(1, (to - m) * 60 - sec), nextSecs: 0, until: until.getTime() + to * 60000 };
    }
    let best = null;
    for (let add = 0; add <= 7; add++) {
      const at = new Date(d);
      at.setDate(d.getDate() + add);
      at.setHours(Math.floor(from / 60), from % 60, 0, 0);
      if (!days.includes(at.getDay()) || at <= d) continue;
      if (!best || at < best) best = at;
    }
    const nextSecs = best ? Math.max(1, Math.ceil((best.getTime() - t) / 1000)) : 0;
    return { open: false, secs: 0, nextSecs, until: 0 };
  }

  function huashanInfo(t = now()) {
    const ov = expireOverride('huashan', t);
    if (ov.mode === 'closed') return { open: false, mode: 'closed', secs: 0, nextSecs: 0, until: 0 };
    if (ov.mode === 'open') {
      const secs = ov.until > t ? Math.max(1, Math.ceil((ov.until - t) / 1000)) : 3600;
      return { open: true, mode: 'open', secs, nextSecs: 0, until: ov.until || t + 3600 * 1000 };
    }
    return { mode: 'auto', ...scheduledHuashan(t) };
  }

  // --- BOSS Thế Giới (worldBoss) ------------------------------------------------------
  function bossWaveInfo(t = now()) {
    const d = new Date(t);
    const times = config.worldBoss?.times || ['08:30', '12:30', '17:30', '23:30'];
    let best = null;
    for (const raw of times) {
      const [h, m] = raw.split(':').map(Number);
      const at = new Date(d);
      at.setHours(h, m, 0, 0);
      if (at <= d) at.setDate(at.getDate() + 1);
      if (!best || at < best.at) best = { at, text: `${pad2(h)}:${pad2(m)}` };
    }
    const nextSecs = best ? Math.max(1, Math.ceil((best.at.getTime() - t) / 1000)) : 0;
    return { nextText: best ? best.text : '', nextSecs };
  }

  // Signed countdown for S971 activity cards: < 0 means active now, > 0 means waiting for next window.
  function cardCountdown(eventKey, t = now()) {
    if (eventKey === 'x2Exp') {
      const info = x2Info(t);
      return info.open ? -info.secs : (info.nextSecs || 0);
    }
    if (eventKey === 'arena') {
      const info = arenaInfo(t);
      return info.open ? -info.secs : (info.nextSecs || 0);
    }
    if (eventKey === 'huashan') {
      const info = huashanInfo(t);
      return info.open ? -info.secs : (info.nextSecs || 0);
    }
    if (eventKey === 'worldBoss') {
      return bossWaveInfo(t).nextSecs || 0;
    }
    return 0;
  }

  function isEventOpen(eventKey, t = now()) {
    if (eventKey === 'x2Exp') return x2Info(t).open;
    if (eventKey === 'arena') return arenaInfo(t).open;
    if (eventKey === 'huashan') return huashanInfo(t).open;
    return false;
  }

  // --- Broadcasts, Banners & Dots -----------------------------------------------------
  function recordAffiche(text, t = now()) {
    const clean = String(text || '').trim();
    if (!clean) return;
    affiche.push({ at: t, text: clean });
    if (affiche.length > MAX_AFFICHE) affiche.splice(0, affiche.length - MAX_AFFICHE);
  }

  function broadcast(text, { banner = null, t = now() } = {}) {
    const clean = String(text || '').trim();
    if (!clean) return;
    recordAffiche(clean, t);
    for (const peer of onlinePeers()) {
      send(peer, 112, w => w.u8(NOTICE_WORLD).str(clean));
      if (banner) send(peer, 972, w => w.u8(banner.kind).str(banner.name));
    }
  }

  function dotsMask(t = now()) {
    let mask = 0;
    if (x2Info(t).open) mask |= DOTS.daily;
    if (arenaInfo(t).open || huashanInfo(t).open) mask |= DOTS.pk;
    return mask;
  }

  function sendDots(ws, extraMask = 0, t = now()) {
    const mask = (dotsMask(t) | extraMask) & 0xff;
    send(ws, 973, w => w.u8(mask));
  }

  function triggerBossWave({ manual = false, t = now() } = {}) {
    const respawned = onBossWave() || 0;
    broadcast(
      manual
        ? '【Hệ Thống】Quản trị viên đã triệu hồi đợt BOSS Thế Giới mới! Các đại BOSS đã xuất hiện trên khắp bản đồ dã ngoại!'
        : '【Hệ Thống】Thời khắc đã điểm! Các đại BOSS Thế Giới đã xuất hiện tại bản đồ dã ngoại, quần hùng mau đi chinh phạt!',
      { banner: { kind: config.worldBoss?.bannerKind || 6, name: config.worldBoss?.name || 'BOSS Thế Giới' }, t },
    );
    for (const peer of onlinePeers()) sendDots(peer, DOTS.boss, t);
    return respawned;
  }

  // --- Periodic scheduler step --------------------------------------------------------
  function tick() {
    const t = now();
    if (t - lastStepAt < 1000) return;
    lastStepAt = t;

    // 1. Giờ Nhân Đôi EXP transitions
    const x2 = x2Info(t);
    const x2Sig = `${x2.mode}:${x2.state}:${x2.from}:${x2.to}`;
    if (lastX2Sig === '') {
      lastX2Sig = x2Sig;
    } else if (x2Sig !== lastX2Sig) {
      const prevState = Number(lastX2Sig.split(':')[1] || 0);
      lastX2Sig = x2Sig;
      for (const peer of onlinePeers()) {
        sendX2(peer, t);
        sendDots(peer, 0, t);
      }
      if (x2.state === 1 && prevState !== 1) {
        broadcast(`【Hệ Thống】Giờ Nhân Đôi Kinh Nghiệm (${pad2(x2.from)}:00 - ${pad2(x2.to)}:00) đã bắt đầu! Đánh quái và Bế Quan nhận X2 EXP!`, { t });
      } else if (x2.state === 2 && prevState === 0) {
        broadcast(`【Hệ Thống】Giờ Nhân Đôi Kinh Nghiệm sẽ bắt đầu lúc ${pad2(x2.from)}:00, chư vị đại hiệp hãy chuẩn bị!`, { t });
      } else if (x2.state === 0 && prevState === 1) {
        broadcast('【Hệ Thống】Giờ Nhân Đôi Kinh Nghiệm đã kết thúc. Hẹn gặp lại chư vị ở khung giờ tiếp theo!', { t });
      }
    }

    // 2. Liên Đấu 3vs3 transitions
    const ar = arenaInfo(t);
    if (lastArenaOpen === null) lastArenaOpen = ar.open;
    else if (ar.open !== lastArenaOpen) {
      lastArenaOpen = ar.open;
      for (const peer of onlinePeers()) sendDots(peer, 0, t);
      if (ar.open) {
        broadcast('【Hệ Thống】Đấu trường Liên Đấu 3vs3 đã mở cửa báo danh! Mở bảng Hoạt Động → PK Nhiệt Huyết để tham chiến!', {
          banner: { kind: config.arena?.bannerKind || 2, name: config.arena?.name || 'Liên Đấu 3vs3' },
          t,
        });
      } else {
        broadcast('【Hệ Thống】Khung giờ báo danh Liên Đấu 3vs3 đã khép lại.', { t });
      }
    }

    // 3. Hoa Sơn Luận Kiếm transitions
    const hs = huashanInfo(t);
    if (lastHuashanOpen === null) lastHuashanOpen = hs.open;
    else if (hs.open !== lastHuashanOpen) {
      lastHuashanOpen = hs.open;
      for (const peer of onlinePeers()) sendDots(peer, 0, t);
      if (hs.open) {
        broadcast('【Hệ Thống】Hoa Sơn Luận Kiếm đã khai mở! Quần hùng cấp 60+ hãy tìm Ngự Sứ Tương Dương vào Luận Kiếm Đài đoạt Hiên Viên Thần Kiếm!', {
          banner: { kind: config.huashan?.bannerKind || 4, name: config.huashan?.name || 'Hoa Sơn Luận Kiếm' },
          t,
        });
      }
    }

    // 4. Scheduled BOSS Thế Giới waves (HH:MM exact minute once)
    const d = new Date(t);
    const hm = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
    const minuteKey = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()} ${hm}`;
    if ((config.worldBoss?.times || []).includes(hm) && d.getSeconds() < 10 && lastBossMinuteKey !== minuteKey) {
      lastBossMinuteKey = minuteKey;
      triggerBossWave({ manual: false, t });
    }
  }

  function login(ws) {
    const t = now();
    if (x2Info(t).state !== 0) sendX2(ws, t);
    const mask = dotsMask(t);
    if (mask !== 0) sendDots(ws, 0, t);
  }

  // --- Admin inspection & live control ------------------------------------------------
  function setOverride(eventKey, mode, minutes = 60) {
    if (!overrides[eventKey]) throw Error('Sự kiện không hợp lệ.');
    if (!['auto', 'open', 'closed'].includes(mode)) throw Error('Chế độ không hợp lệ.');
    const t = now();
    const durMs = mode === 'open' && minutes > 0 ? minutes * 60 * 1000 : 0;
    overrides[eventKey] = { mode, until: durMs > 0 ? t + durMs : 0 };
    // Force immediate re-evaluation and client notification
    lastStepAt = 0;
    tick();
    // Always re-push X2 state to online players when x2Exp is touched so banner updates instantly
    if (eventKey === 'x2Exp') {
      for (const peer of onlinePeers()) sendX2(peer, t);
    }
    return status(t);
  }

  function status(t = now()) {
    const x2 = x2Info(t), ar = arenaInfo(t), hs = huashanInfo(t), bw = bossWaveInfo(t);
    return {
      serverTime: t,
      events: [
        {
          key: 'x2Exp',
          name: config.x2Exp?.name || 'Giờ Nhân Đôi Kinh Nghiệm',
          schedule: '12:00-13:00, 19:00-20:00 hằng ngày',
          open: x2.open,
          mode: x2.mode,
          until: overrides.x2Exp.until || x2.until || 0,
          secondsLeft: x2.open ? x2.secs : (x2.nextSecs || 0),
        },
        {
          key: 'arena',
          name: config.arena?.name || 'Liên Đấu 3vs3',
          schedule: '01:00-02:00, 09:00-12:00, 14:00-17:00, 22:30-23:30',
          open: ar.open,
          mode: ar.mode,
          until: overrides.arena.until || ar.until || 0,
          secondsLeft: ar.open ? ar.secs : (ar.nextSecs || 0),
        },
        {
          key: 'huashan',
          name: config.huashan?.name || 'Hoa Sơn Luận Kiếm',
          schedule: '21:00-22:00 Thứ 2 & Thứ 5',
          open: hs.open,
          mode: hs.mode,
          until: overrides.huashan.until || hs.until || 0,
          secondsLeft: hs.open ? hs.secs : (hs.nextSecs || 0),
        },
      ],
      worldBoss: {
        schedule: (config.worldBoss?.times || []).join(', '),
        nextText: bw.nextText,
        nextSecs: bw.nextSecs,
      },
      affiche: affiche.slice(-15).reverse(),
    };
  }

  function exportConfig() {
    return { overrides: JSON.parse(JSON.stringify(overrides)) };
  }

  function importConfig(cfg) {
    if (!cfg || typeof cfg !== 'object' || !cfg.overrides) return false;
    for (const k of ['x2Exp', 'arena', 'huashan']) {
      const ov = cfg.overrides[k];
      if (ov && ['auto', 'open', 'closed'].includes(ov.mode)) {
        overrides[k] = { mode: ov.mode, until: Math.max(0, Number(ov.until) || 0) };
      }
    }
    return true;
  }

  return {
    config,
    tick,
    login,
    x2Info,
    expMultiplier,
    sendX2,
    arenaOpen: (t = now()) => arenaInfo(t).open,
    huashanOpen: (t = now()) => huashanInfo(t).open,
    huashanClosesAt: (t = now()) => huashanInfo(t).until,
    cardCountdown,
    isEventOpen,
    broadcast,
    recordAffiche,
    affiche: () => affiche.slice(),
    triggerBossWave,
    sendDots,
    setOverride,
    status,
    exportConfig,
    importConfig,
  };
};
module.exports.NOTICE_WORLD = NOTICE_WORLD;
module.exports.DOTS = DOTS;
