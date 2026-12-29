// Phúc lợi: điểm danh (daily/monthly check-in), quà online (online-time + login-day rewards),
// giftcode, năng động hằng ngày (S553 Active), hộp quà online (S552 Box), thu hoạch hôm nay
// (S554 Benefit) và thông báo toàn máy chủ (S559 Affiche).
// Protocol decoded from the shipped client, build 7c1bebf98598 (docs/PROTOCOL-WELFARE.md).
const fs = require('fs'), path = require('path');
const C = { SignInfo: 530, SignCheck: 531, SignClaim: 532, OnlineInfo: 533, LoginClaim: 534, BoxClaim: 535,
  ActiveInfo: 536, ActiveCheck: 537, ChestClaim: 538, BenefitInfo: 539, CodeCheck: 540, CodeRedeem: 541,
  PendingTake: 542, Affiche: 543 };
const S = { Sign: 550, Online: 551, Box: 552, Active: 553, Benefit: 554, Code: 555, CodeDone: 556,
  Pending: 557, Hint: 558, Affiche: 559, Open: 560 };
// Hint bit flags (chunk-MN4IK5S6: sign/active/login/pending/box).
const HINT = { sign: 0x1, active: 0x2, login: 0x4, pending: 0x8, box: 0x10 };
const configFile = path.join(__dirname, '../../data/welfare.json');
const codesFile = path.join(__dirname, '../../data/giftcodes.json');
const defaultFileConfig = JSON.parse(fs.readFileSync(configFile));

function monthKey(t) { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth() + 1}`; }
function dayKey(t) { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; }
function weekKey(t) {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}
const weekdayMon0 = t => (new Date(t).getDay() + 6) % 7;
// Monday-first weekday (1..7) of day 1 of the month, matching the client's renderDays offset.
function firstWeekday(t) { const d = new Date(t); const j = new Date(d.getFullYear(), d.getMonth(), 1).getDay(); return ((j + 6) % 7) + 1; }
function daysInMonth(t) { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); }
function popcount(mask) { let n = 0; for (let i = 1; i <= 31; i++) if (mask & (1 << i)) n++; return n; }

module.exports = function welfare({ send, save, grant, onChange = () => {}, onChestClaim = () => {}, itemDefs = require('./inventory.cjs').itemDefinitions,
  roles = () => [], affiche = () => [], now = Date.now, config = defaultFileConfig, codes = JSON.parse(fs.readFileSync(codesFile)).codes }) {
  const defs = new Map(itemDefs.map(d => [d.id, d]));
  const signTiers = config.sign?.tiers || [], signDaily = config.sign?.daily || [];
  const onlineTiers = config.online?.tiers || [], loginTiers = config.online?.logins || [];
  const activeCfg = config.active || defaultFileConfig.active || { max: 100, checkLockedGold: 50, vipBonusLockedGold: 50, tasks: [], chests: [] };
  const activeTasks = activeCfg.tasks || [], activeChests = activeCfg.chests || [];
  const boxCfg = config.box || defaultFileConfig.box || { cooldownSeconds: 1200, dailyMax: 6, copper: 20000, rewards: [] };
  const codeMap = new Map(Object.entries(codes || {}).map(([k, v]) => [k.toUpperCase(), v]));
  const notice = (ws, text) => send(ws, 112, w => w.u8(1).str(text));

  function init(r) {
    const w = (r.welfare ||= {});
    w.sign ||= { month: '', mask: 0, claimed: {} };
    w.online ||= { day: '', seconds: 0, tiers: {}, loginDate: '', loginTotal: 0, logins: {} };
    w.codes ||= {};
    w.daily ||= { day: '', login: 1, monsters: 0, tasks: 0, instances: 0, pvp: 0, boss: 0, exp: 0, chanKhi: 0,
      checked: false, chests: {}, bonusScore: 0, boxCount: 0, boxUntil: 0 };
    w.activeWeek ||= { week: '', mask: 0 };
    return w;
  }
  // Server-local monthly reset for điểm danh.
  function refreshSign(w, t) {
    const key = monthKey(t);
    if (w.sign.month !== key) { w.sign.month = key; w.sign.mask = 0; w.sign.claimed = {}; }
  }
  // Server-local daily reset for the online-time accumulator; login-day count is lifetime.
  function refreshOnline(w, t) {
    const key = dayKey(t);
    if (w.online.day !== key) { w.online.day = key; w.online.seconds = 0; w.online.tiers = {}; }
  }
  function refreshDaily(w, t) {
    const key = dayKey(t);
    if (w.daily.day !== key) {
      w.daily = { day: key, login: 1, monsters: 0, tasks: 0, instances: 0, pvp: 0, boss: 0, exp: 0, chanKhi: 0,
        checked: false, chests: {}, bonusScore: 0, boxCount: 0, boxUntil: 0 };
    }
    const wk = weekKey(t);
    if (w.activeWeek.week !== wk) w.activeWeek = { week: wk, mask: 0 };
  }
  function signCount(w) { return popcount(w.sign.mask >>> 0); }
  function reward(w, rw) { const d = defs.get(rw.id); w.i32(rw.id).i32(rw.count).str(d?.name || String(rw.id)).i32(d?.icon || 0); }

  // --- điểm danh ---------------------------------------------------------------------------------
  function signState(w, tier) {
    if (w.sign.claimed[tier.day]) return 2;            // đã nhận
    return signCount(w) >= tier.day ? 1 : 0;           // 1 có thể nhận, 0 chưa đủ
  }
  function signedToday(w, t) {
    refreshSign(w, t);
    return (w.sign.mask & (1 << new Date(t).getDate())) !== 0;
  }
  function sendSign(ws) {
    const w = init(ws.role), t = now(); refreshSign(w, t);
    const d = new Date(t), today = d.getDate();
    const focus = signTiers.find(x => signState(w, x) === 1)?.day || signTiers[0]?.day || 1;
    send(ws, S.Sign, wr => {
      wr.u8(1).u8(d.getMonth() + 1).u8(daysInMonth(t)).u8(today).u8(firstWeekday(t)).u32(w.sign.mask >>> 0).u8(focus).u8(signTiers.length);
      for (const tier of signTiers) { wr.u8(tier.day).u8(signState(w, tier)).u8(tier.rewards.length); for (const rw of tier.rewards) reward(wr, rw); }
    });
  }
  // Daily check-in: once per server-local day grants `daily`, sets today's bit (so the month count rises).
  function signCheck(ws) {
    const w = init(ws.role), t = now(); refreshSign(w, t); refreshDaily(w, t);
    const today = new Date(t).getDate(), bit = 1 << today;
    if (!(w.sign.mask & bit)) {
      if (!grantAll(ws, signDaily)) { notice(ws, 'Túi đồ đã đầy, không thể điểm danh hôm nay.'); return; }
      w.sign.mask = (w.sign.mask | bit) >>> 0; save(); onChange(ws);
      notice(ws, 'Điểm danh thành công. Nhận quà điểm danh hằng ngày!');
    }
    sendSign(ws); sendHint(ws);
  }
  function signClaim(ws, day) {
    const w = init(ws.role), t = now(); refreshSign(w, t);
    const tier = signTiers.find(x => x.day === day);
    if (tier && !w.sign.claimed[day] && signCount(w) >= day) {
      if (!grantAll(ws, tier.rewards)) { notice(ws, 'Túi đồ đã đầy, không thể nhận mốc điểm danh.'); return; }
      w.sign.claimed[day] = now(); save(); onChange(ws);
      notice(ws, `Nhận thưởng mốc ${day} ngày điểm danh!`);
    } else if (tier && w.sign.claimed[day]) notice(ws, 'Mốc điểm danh này đã nhận.');
    else notice(ws, 'Chưa đủ số ngày điểm danh cho mốc này.');
    sendSign(ws); sendHint(ws);
  }

  // --- quà online + quà đăng nhập + hộp quà online ----------------------------------------------
  function loginState(w, tier) {
    if (w.online.logins[tier.day]) return 2;
    return w.online.loginTotal >= tier.day ? 1 : 0;
  }
  function boxState(w, t) {
    refreshDaily(w, t);
    const max = boxCfg.dailyMax || 0;
    if (max <= 0 || (w.daily.boxCount || 0) >= max || !(boxCfg.rewards?.length)) return { has: false, cd: 0 };
    const cd = Math.max(0, Math.ceil(((w.daily.boxUntil || 0) - t) / 1000));
    return { has: true, cd };
  }
  function sendBox(ws) {
    const w = init(ws.role), b = boxState(w, now());
    send(ws, S.Box, wr => wr.u8(b.has ? 1 : 0).i32(b.cd));
  }
  function boxClaim(ws) {
    const r = ws.role, w = init(r), t = now(), b = boxState(w, t);
    if (!b.has) { notice(ws, 'Hôm nay đã nhận hết hộp quà online.'); sendBox(ws); return; }
    if (b.cd > 0) { notice(ws, `Hộp quà online đang hồi, còn ${b.cd} giây.`); sendBox(ws); return; }
    const pick = boxCfg.rewards[(w.daily.boxCount || 0) % boxCfg.rewards.length];
    if (pick && !grantAll(ws, [pick])) { notice(ws, 'Túi đồ đã đầy, hãy dọn bớt trước khi mở hộp quà online.'); sendBox(ws); return; }
    const copper = boxCfg.copper || 0;
    if (copper > 0 && Number.isSafeInteger((r.copper || 0) + copper)) r.copper = (r.copper || 0) + copper;
    w.daily.boxCount = (w.daily.boxCount || 0) + 1;
    w.daily.boxUntil = t + (boxCfg.cooldownSeconds || 1200) * 1000;
    save(); onChange(ws);
    const d = pick ? defs.get(pick.id) : null;
    notice(ws, `Mở Hộp Quà Online (${w.daily.boxCount}/${boxCfg.dailyMax}): +${copper} đồng` + (pick ? `, +${pick.count} ${d?.name || pick.id}` : '') + '!');
    sendBox(ws); sendHint(ws);
  }
  function sendOnline(ws) {
    const w = init(ws.role), t = now(); refreshOnline(w, t);
    send(ws, S.Online, wr => {
      wr.i32(Math.min(w.online.seconds, 2 ** 31 - 1)).u8(onlineTiers.length);
      for (const tier of onlineTiers) { wr.u16(tier.minutes).u8(tier.rewards.length); for (const rw of tier.rewards) reward(wr, rw); }
      wr.u8(Math.min(255, w.online.loginTotal)).u8(loginTiers.length);
      for (const tier of loginTiers) { wr.u8(tier.day).u8(loginState(w, tier)).u8(tier.rewards.length); for (const rw of tier.rewards) reward(wr, rw); }
    });
    sendBox(ws);
  }
  // Accumulate online seconds and auto-grant any online-time tier reached today.
  function accrue(ws) {
    if (!ws.ready || !ws.role) return;
    const w = init(ws.role), t = now(); refreshOnline(w, t);
    const last = ws.welfareAt ?? t;
    const secs = Math.floor((t - last) / 1000);
    if (secs <= 0) return;
    ws.welfareAt = last + secs * 1000;
    w.online.seconds += secs;
    let granted = false;
    for (const tier of onlineTiers)
      if (!w.online.tiers[tier.minutes] && w.online.seconds >= tier.minutes * 60 && grantAll(ws, tier.rewards)) {
        w.online.tiers[tier.minutes] = true; granted = true;
        notice(ws, `Nhận quà online ${tier.minutes} phút!`);
      }
    if (granted) { save(); onChange(ws); sendOnline(ws); sendHint(ws); }
  }
  function loginClaim(ws, day) {
    const w = init(ws.role), t = now(); refreshOnline(w, t);
    const tier = loginTiers.find(x => x.day === day);
    if (tier && !w.online.logins[day] && w.online.loginTotal >= day) {
      if (!grantAll(ws, tier.rewards)) { notice(ws, 'Túi đồ đã đầy, không thể nhận quà đăng nhập.'); return; }
      w.online.logins[day] = now(); save(); onChange(ws);
      notice(ws, `Nhận quà đăng nhập ngày thứ ${day}!`);
    } else if (tier && w.online.logins[day]) notice(ws, 'Quà đăng nhập này đã nhận.');
    else notice(ws, 'Chưa đủ số ngày đăng nhập cho mốc này.');
    sendOnline(ws); sendHint(ws);
  }

  // --- năng động hằng ngày (S553 Active) --------------------------------------------------------
  function taskProgress(w, key, t) {
    if (key === 'sign') return signedToday(w, t) ? 1 : 0;
    if (key === 'login') return Math.min(1, w.daily.login || 1);
    return Math.max(0, w.daily[key] || 0);
  }
  function activeScore(w, t) {
    refreshDaily(w, t);
    let score = Math.max(0, w.daily.bonusScore || 0);
    for (const task of activeTasks) {
      if (taskProgress(w, task.key, t) >= task.max) score += task.score;
    }
    return score;
  }
  function chestState(w, score, idx, chest) {
    if (w.daily.chests?.[idx]) return 2;
    return score >= chest.need ? 1 : 0;
  }
  function sendActive(ws) {
    const r = ws.role, w = init(r), t = now();
    const score = activeScore(w, t), max = activeCfg.max || 100;
    send(ws, S.Active, wr => {
      wr.i32(score).i32(max).u8(r.vipTitle ? 1 : 0).u8(w.daily.checked ? 1 : 0).u8(w.activeWeek.mask & 0x7f)
        .u16(activeTasks.length);
      for (const task of activeTasks) {
        const done = Math.min(task.max, taskProgress(w, task.key, t));
        wr.str(task.name).str(task.tip || '').u16(done).u16(task.max).u16(task.score);
      }
      wr.u8(activeChests.length);
      activeChests.forEach((chest, i) => {
        reward(wr, chest.reward);
        wr.i32(chest.need).u8(chestState(w, score, i + 1, chest));
      });
    });
  }
  function activeCheck(ws) {
    const r = ws.role, w = init(r), t = now();
    refreshDaily(w, t);
    if (w.daily.checked) {
      notice(ws, 'Hôm nay bạn đã báo danh Năng Động rồi.');
      sendActive(ws); sendHint(ws);
      return;
    }
    w.daily.checked = true;
    w.activeWeek.mask |= (1 << weekdayMon0(t));
    const gain = (activeCfg.checkLockedGold || 50) + (r.vipTitle ? (activeCfg.vipBonusLockedGold || 50) : 0);
    r.wallet ||= { gold: 0, locked: 0 };
    r.wallet.locked = (r.wallet.locked || 0) + gain;
    save(); onChange(ws);
    notice(ws, `Báo danh Năng Động thành công: +${gain} TPoint khóa!`);
    sendActive(ws); sendHint(ws);
  }
  function chestClaim(ws, index1) {
    const w = init(ws.role), t = now(), score = activeScore(w, t);
    const chest = activeChests[index1 - 1];
    if (!chest) { sendActive(ws); return; }
    if (w.daily.chests[index1]) { notice(ws, 'Rương Năng Động này đã nhận hôm nay.'); sendActive(ws); return; }
    if (score < chest.need) { notice(ws, `Cần đạt ${chest.need} điểm Năng Động để mở rương này.`); sendActive(ws); return; }
    if (!grantAll(ws, [chest.reward])) { notice(ws, 'Túi đồ đã đầy, không thể nhận rương Năng Động.'); sendActive(ws); return; }
    w.daily.chests[index1] = t;
    save(); onChange(ws);
    const d = defs.get(chest.reward.id);
    notice(ws, `Nhận thưởng mốc ${chest.need} Năng Động: +${chest.reward.count} ${d?.name || chest.reward.id}!`);
    onChestClaim(ws, index1, chest);
    sendActive(ws); sendHint(ws);
  }

  // Called by gameplay subsystems when the player kills monsters, finishes tasks/dungeons, slays bosses, etc.
  function record(ws, delta = {}) {
    if (!ws?.role) return;
    const w = init(ws.role), t = now();
    const beforeScore = activeScore(w, t);
    for (const key of ['monsters', 'tasks', 'instances', 'pvp', 'boss', 'exp', 'chanKhi']) {
      if (delta[key] > 0) w.daily[key] = (w.daily[key] || 0) + delta[key];
    }
    const afterScore = activeScore(w, t);
    if (afterScore !== beforeScore && ws.ready) sendHint(ws);
  }

  // --- thu hoạch hôm nay & thông báo toàn server ------------------------------------------------
  function adviceFor(r) {
    const meridianDone = r.meridian?.tier === 1 && r.meridian?.hoThe === true
      && Array.isArray(r.meridian?.process) && r.meridian.process.every((id, i) => id === (i + 1) * 100 + 1);
    if (!meridianDone) return 0;
    if ((r.mounts?.list?.length || 0) === 0) return 2;
    if (!((r.weapon?.hidden?.id || r.weapon?.anqi?.id) > 0) && (r.level || 1) >= 14) return 3;
    if ((r.amulet?.grade || 0) < 5 && (r.level || 1) >= 40) return 5;
    if (((r.jingjie?.level ?? r.jingjie?.stage) || 0) < 3 && (r.level || 1) >= 60) return 6;
    return -1;
  }
  function sendBenefit(ws) {
    const r = ws.role, w = init(r), t = now();
    refreshDaily(w, t);
    const d = w.daily, adv = adviceFor(r);
    send(ws, S.Benefit, wr => wr.f64(d.exp || 0).i32(d.monsters || 0).i32(d.instances || 0)
      .i32(d.chanKhi || 0).i32(d.boss || 0).i32(d.tasks || 0).u8(adv < 0 ? (256 + adv) : adv));
  }
  function sendAffiche(ws) {
    const rows = (affiche() || []).slice(-25);
    send(ws, S.Affiche, wr => {
      wr.u8(rows.length);
      for (const row of rows) wr.f64(row.at).str(row.text);
    });
  }

  // --- giftcode ----------------------------------------------------------------------------------
  function redeemed(r, code) {
    // Once per account: a code counts as used if any role of the account holds it.
    if (r.welfare?.codes?.[code]) return true;
    return roles().some(x => x.account && x.account === r.account && x.welfare?.codes?.[code]);
  }
  function stageBag(r) {
    return {
      ...r,
      inventory: r.inventory
        ? { ...r.inventory, slots: (r.inventory.slots || []).map(it => ({ ...it })) }
        : undefined,
    };
  }
  function codeRedeem(ws, raw, eventId) {
    const r = ws.role, w = init(r), code = String(raw || '').trim().toUpperCase();
    if (!code) { notice(ws, 'Hãy nhập mã thẻ quà tặng.'); return; }
    const def = codeMap.get(code);
    if (!def) { notice(ws, 'Mã quà tặng không tồn tại hoặc đã hết hạn.'); return; }
    if (redeemed(r, code)) { notice(ws, 'Mã quà tặng này tài khoản của bạn đã nhận rồi.'); return; }
    const copper = def.copper || 0, gold = def.gold || 0, items = def.items || [];
    if (copper && !Number.isSafeInteger((r.copper || 0) + copper)) { notice(ws, 'Vượt giới hạn tiền đồng.'); return; }
    // Stage items so a full bag refuses atomically.
    const staged = stageBag(r);
    for (const it of items) if (!grant(staged, it.id, it.count)) { notice(ws, 'Túi đồ đã đầy, hãy dọn bớt rồi nhập lại mã.'); return; }
    if (staged.inventory) r.inventory = staged.inventory;
    if (copper) r.copper = (r.copper || 0) + copper;
    if (gold) { r.wallet ||= { gold: 0, locked: 0 }; r.wallet.gold = (r.wallet.gold || 0) + gold; }
    w.codes[code] = now(); save(); onChange(ws);
    // S.Code shows what was granted; S.CodeDone clears the client's code input.
    send(ws, S.Code, wr => { wr.i32(copper).i32(0).i32(gold).u8(items.length); for (const it of items) reward(wr, it); });
    send(ws, S.CodeDone, () => {});
    notice(ws, `Nhập mã "${code}" thành công!`);
    void eventId;
  }

  const sendPending = ws => send(ws, S.Pending, w => w.u16(0));

  function hintFlags(ws) {
    const w = init(ws.role), t = now(); refreshSign(w, t); refreshOnline(w, t); refreshDaily(w, t);
    let flags = 0;
    const today = new Date(t).getDate();
    if (!(w.sign.mask & (1 << today)) || signTiers.some(x => signState(w, x) === 1)) flags |= HINT.sign;
    if (loginTiers.some(x => loginState(w, x) === 1)) flags |= HINT.login;
    const score = activeScore(w, t);
    if (!w.daily.checked || activeChests.some((c, i) => chestState(w, score, i + 1, c) === 1)) flags |= HINT.active;
    const b = boxState(w, t);
    if (b.has && b.cd === 0) flags |= HINT.box;
    return flags;
  }
  function sendHint(ws) { send(ws, S.Hint, w => w.u8(hintFlags(ws))); }

  function grantAll(ws, rewards) {
    const r = ws.role, staged = stageBag(r);
    for (const rw of rewards) if (!grant(staged, rw.id, rw.count)) return false;
    if (staged.inventory) r.inventory = staged.inventory;
    return true;
  }

  function login(ws) {
    const w = init(ws.role), t = now();
    refreshSign(w, t); refreshOnline(w, t); refreshDaily(w, t);
    const today = dayKey(t);
    if (w.online.loginDate !== today) { w.online.loginDate = today; w.online.loginTotal++; save(); }
    ws.welfareAt = t;
    sendHint(ws);
  }
  function tick(ws) { accrue(ws); }

  function handle(ws, id, b) {
    if (!Object.values(C).includes(id)) return false;
    if (!ws.ready || !ws.role) return true;
    switch (id) {
      case C.SignInfo: sendSign(ws); break;
      case C.SignCheck: signCheck(ws); break;
      case C.SignClaim: if (b.length !== 4) throw Error('welfare length'); signClaim(ws, b.readInt32BE(0)); break;
      case C.OnlineInfo: sendOnline(ws); break;
      case C.LoginClaim: if (b.length !== 4) throw Error('welfare length'); loginClaim(ws, b.readInt32BE(0)); break;
      case C.CodeRedeem: {
        if (b.length < 2) throw Error('welfare length');
        const n = b.readUInt16BE(0);
        if (2 + n + 4 !== b.length) throw Error('welfare length');
        codeRedeem(ws, b.toString('utf8', 2, 2 + n), b.readInt32BE(2 + n)); break;
      }
      case C.CodeCheck: break;                            // query only; nothing to push for the local build
      case C.BoxClaim: boxClaim(ws); break;
      case C.ActiveInfo: sendActive(ws); break;
      case C.ActiveCheck: activeCheck(ws); break;
      case C.ChestClaim: if (b.length !== 1) throw Error('welfare length'); chestClaim(ws, b.readUInt8(0)); break;
      case C.BenefitInfo: sendBenefit(ws); break;
      case C.PendingTake: sendPending(ws); break;
      case C.Affiche: sendAffiche(ws); break;
      default: return false;
    }
    return true;
  }

  return { init, handle, login, tick, accrue, record, activeScore, sendSign, sendOnline, sendActive, sendBox, sendBenefit, sendAffiche, sendHint,
    redeemCode: (ws, code) => codeRedeem(ws, code, 0),
    definitions: { config, codes: codeMap }, C, S };
};
module.exports.packets = { sizes: { 530: 0, 531: 0, 532: 4, 533: 0, 534: 4, 535: 0, 536: 0, 537: 0, 538: 1, 539: 0, 542: 4, 543: 0 } };
module.exports.C = { SignInfo: 530, SignCheck: 531, SignClaim: 532, OnlineInfo: 533, LoginClaim: 534, BoxClaim: 535, ActiveInfo: 536, ActiveCheck: 537, ChestClaim: 538, BenefitInfo: 539, CodeCheck: 540, CodeRedeem: 541, PendingTake: 542, Affiche: 543 };
module.exports.S = { Sign: 550, Online: 551, Box: 552, Active: 553, Benefit: 554, Code: 555, CodeDone: 556, Pending: 557, Hint: 558, Affiche: 559, Open: 560 };
