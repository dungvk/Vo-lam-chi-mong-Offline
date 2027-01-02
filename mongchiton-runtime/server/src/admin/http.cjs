// Admin panel: the page at /admin/ and its JSON API at /admin-api/*.
// - Disabled (404) unless ADMIN_TOKEN is set to at least 16 characters, or ADMIN_LOCAL=1.
// - Only loopback clients by default: the site is plain HTTP, so the token must not cross the
//   network. Behind nginx, the client is X-Real-IP. Remote use: SSH tunnel, or ADMIN_REMOTE=1.
// - Requests carry "Authorization: Bearer <ADMIN_TOKEN>"; 10 failures per IP per 15 minutes → 429.
// - ADMIN_LOCAL=1 (run.sh / run.bat): no token. Ignored together with ADMIN_REMOTE=1. Without a
//   secret, the browser is the attack surface, so the Host must be localhost (DNS rebinding).
// - Every API request needs the X-VLCM-Admin header: a cross-site page cannot add it without a
//   CORS preflight, which this server never grants (CSRF).
// Edits run in this process on the live role objects, so they never race the checkpoint writer.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Limiter } = require('../auth/limiter.cjs');
const { hashPassword, validPassword, PASSWORD_MIN, PASSWORD_MAX } = require('../auth/accounts.cjs');
const { requiredExp, MAX_LEVEL } = require('../gameplay/progression.cjs');
const { itemDefinitions } = require('../gameplay/inventory.cjs');
const skills = require('../../data/skills.json');
const mountModels = require('../../data/mount-models.json');
const growth = require('../gameplay/mount-growth.cjs');
const { definitions: titleDefinitions, holders: titleHolders } = require('../gameplay/titles.cjs');
const meridianCfg = require('../../data/meridian.json');
const itemBuffRules = require('../gameplay/item-buffs.cjs');
const { ACTIONS, AdminError, int, TRAINING_STANCES, upgradeItems, kungfuSummary, amuletSummary, weaponSummary, POINT_NAMES, HEAD_MIN, HEAD_MAX, GUILD_RANKS, taskDefinitions, gearSets } = require('./actions.cjs');
const { makeVip, growMount, grantable, learnable, SKILL_GROUPS } = require('./vip.cjs');
const payCatalog = require('../../data/pay-packages.json');
const equipUpgradeCfg = require('../../data/equip-upgrade.json');
const biguanMod = require('../gameplay/biguan.cjs');
const liantiCfg = require('../../data/lianti.json');
const curiosMod = require('../gameplay/curios.cjs');
const wardrobeMod = require('../gameplay/wardrobe.cjs');
const reincarnationMod = require('../gameplay/reincarnation.cjs');

const PAGE = path.join(__dirname, '../../public/admin.html');
const MIN_TOKEN = 16;
const LOOPBACK = /^(::ffff:)?127\.\d+\.\d+\.\d+$|^::1$/;
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/i;
const HEADER = 'x-vlcm-admin';
const RELOGIN_NOTICE = 'Nhân vật vừa được quản trị viên cập nhật. Vui lòng vào lại game.';
const digest = s => crypto.createHash('sha256').update(String(s)).digest();
const skillById = new Map(skills.map(s => [s.id, s]));
const itemById = new Map(itemDefinitions.map(d => [d.id, d]));
// Icon URL (every catalog item has its small icon in the mirror) and the client's quality colour.
const itemAssets = require('../data/items.cjs');
const itemLook = d => ({ iconUrl: itemAssets.iconUrl(d), iconBigUrl: itemAssets.iconBigUrl(d), color: d?.quality ? itemAssets.assets.qualityColors[d.quality] : '' });

module.exports = function createAdmin({
  token, allowRemote = false, local = false, roles, save, flush, init, grant, online, refresh, kick, notice,
  transfer, landing, scenes, accounts, createRole, removeRole, onDeleteRole = null, clients = new Set(),
  systemEvents = null, vngEvents = null, flashshop = null, tetEvents = null,
  worldEvents = null, mail = null, vipMall = null, tenmau = null, cloneBots = null,
  onConfigChange = null, backups = null,
  bossStatus = () => [], invalidateRoleCache = () => {}, log = console.log,
}) {
  const open = local === true && !allowRemote;
  const hasToken = typeof token === 'string' && token.length >= MIN_TOKEN;
  const enabled = open || hasToken;
  const expected = hasToken ? digest(token) : null;
  const failures = new Limiter({ limit: 10, windowMs: 15 * 60 * 1000 });

  const catalog = {
    maxLevel: MAX_LEVEL,
    items: itemDefinitions.map(d => ({ id: d.id, name: d.name, kind: d.kind ?? 1, position: d.position || 0, stack: d.stack || 99, limitGrade: d.limitGrade ?? 1, icon: itemAssets.resolveIconBig(d), ...itemLook(d) })),
    skills: skills.map(s => ({ id: s.id, name: s.name, party: s.party, tab: s.tab })),
    skillGroups: SKILL_GROUPS.map(g => ({ key: g.key, name: g.name, tabs: g.tabs })),
    upgradeItems: upgradeItems.map(d => d.id),
    gearSets: [...gearSets.values()].map(s => ({ key: s.key, name: s.name, slots: s.rows.length })),
    titles: titleDefinitions.map(d => ({ id: d.id, name: d.name, kind: d.value ? 'ranked' : d.earned ? 'earned' : 'granted' })),
    pointNames: POINT_NAMES,
    head: { min: HEAD_MIN, max: HEAD_MAX },
    guildRanks: GUILD_RANKS,
    tasks: taskDefinitions.map(d => ({ id: d.id, name: d.name, level: d.level, objectives: d.objectives.length })),
    buffs: Object.entries(itemBuffRules.rules).map(([id, rule]) => ({
      id: Number(id), name: itemById.get(Number(id))?.name || `#${id}`, duration: rule.duration,
    })),
    mounts: Object.entries(mountModels).map(([id, [name]]) => ({ id: Number(id), name })),
    mountSlotMax: growth.rules.maxSlots,
    mountGrade: growth.rules.maxGrade,
    trainingStances: TRAINING_STANCES,
    longChauMax: meridianCfg.longChauMax,
    reincarnationTiers: (reincarnationMod.TIERS || []).map(t => ({ tier: t.tier, name: t.name, bonusPct: Math.round((t.statMult || 0) * 100) })),
    liantiRealms: (liantiCfg.levels || []).map(l => ({ realm: l.level, name: l.name, foodCount: l.foodCount })),
    curioTotalSets: (curiosMod.SETS || []).length,
    wardrobe: {
      costumes: wardrobeMod.COSTUMES.map(x => ({ index: x.index, name: x.name })),
      weapons: wardrobeMod.WEAPONS.map(x => ({ index: x.index, name: x.name })),
      backs: wardrobeMod.BACKS.map(x => ({ index: x.index, name: x.name })),
      orbs: wardrobeMod.ORB_PRESETS.map(x => ({ index: x.index, name: x.name })),
    },
    forge: {
      maxStars: equipUpgradeCfg.strengthen?.maxLevel || 15,
      maxInnate: equipUpgradeCfg.innate?.maxLevel || 10,
      maxAscend: equipUpgradeCfg.ascend?.maxLevel || 5,
      maxSockets: equipUpgradeCfg.gems?.maxSockets || 5,
      gems: Object.entries(equipUpgradeCfg.gems?.catalog || {}).map(([id, g]) => ({
        id: Number(id), name: g.name, type: g.type, val: g.val,
      })),
      optTypes: [
        { type: 1, label: 'Tấn công' },
        { type: 2, label: 'Phòng thủ' },
        { type: 3, label: 'Bạo kích' },
        { type: 4, label: 'Né tránh' },
        { type: 5, label: 'Sinh lực (HP)' },
        { type: 6, label: 'Nội lực (MP)' },
        { type: 7, label: 'Thể lực' },
      ],
    },
    scenes: [...scenes.values()].map(s => ({ id: s.id, name: s.name })).sort((a, b) => a.id - b.id),
  };
  const catalogJson = Buffer.from(JSON.stringify({ ok: true, ...catalog }));
  let cachedPageHtml = null;
  let cachedPageStamp = '';
  function getAdminPageBuffer() {
    const st = fs.statSync(PAGE);
    const stamp = `${st.mtimeMs}:${st.size}`;
    if (!cachedPageHtml || cachedPageStamp !== stamp) {
      cachedPageHtml = fs.readFileSync(PAGE);
      cachedPageStamp = stamp;
    }
    return cachedPageHtml;
  }

  function findActiveHumanInWorld() {
    for (const p of clients) {
      if (!p.isBot && p.ready && p.role && !p.place) return p;
    }
    return null;
  }

  function safeEarnedTitle(fn, r) {
    try { return fn(r) === true; } catch { return false; }
  }

  // O(1) per-role title ownership check for non-ranked titles, avoiding 14 × O(320+ roles) scans in detail(r)!
  function roleOwnsTitle(d, r, allRoles, hasHumanRole) {
    if (Array.isArray(r.titlesGranted) && r.titlesGranted.includes(d.id)) return true;
    if (d.value) {
      if (r.isClone && hasHumanRole) return false;
      return titleHolders(d, allRoles).has(r.id);
    }
    if (d.flag) return r[d.flag] === true;
    if (d.earned) return safeEarnedTitle(d.earned, r);
    return false;
  }

  function summary(r) {
    const isClone = r.isClone === true || String(r.account || '').startsWith('#clone:');
    return { id: r.id, name: r.name, account: r.account, party: r.party, level: r.level || 1, scene: r.scene, sceneName: scenes.get(r.scene)?.name || '', online: !!online(r), vipTitle: r.vipTitle === true, isClone };
  }
  function itemRow(it) {
    const d = itemById.get(it.id);
    return {
      slot: it.slot,
      id: it.id,
      count: it.count || 1,
      name: d?.name || `#${it.id}`,
      kind: d?.kind ?? 1,
      position: d?.position || 0,
      icon: d ? itemAssets.resolveIconBig(d) : 0,
      stars: Array.isArray(it.stars) ? it.stars.filter(s => s > 0).length : 0,
      innate: it.innate || 0,
      ascend: it.ascend || 0,
      gems: Array.isArray(it.gems) ? it.gems.map(g => ({ id: g.id, type: g.type, val: g.val })) : [],
      opts: Array.isArray(it.opts) ? it.opts.map(o => ({ type: o.type, val: o.val })) : [],
      ...itemLook(d),
    };
  }
  // The guild this character belongs to, read the same way guild.cjs reads it.
  function guildOf(r, allRoles, allGuilds) {
    const g = allGuilds.find(g => g.members.some(m => m.id === r.id));
    if (!g) return null;
    const me = g.members.find(m => m.id === r.id);
    const leaderId = g.members.find(m => m.rank === 1)?.id;
    const leader = allRoles.find(v => v.id === leaderId);
    return {
      id: g.id, name: g.name, notice: g.notice || '', flagName: g.flagName || '', autoJoin: g.autoJoin === true,
      members: g.members.length, copper: g.copper || 0, leader: leader?.name || '',
      rank: me.rank, title: me.title || '', gong: me.gong || 0,
    };
  }
  function detail(r) {
    init(r);
    const allRoles = roles();
    const allGuilds = [];
    let hasHumanRole = false;
    for (let i = 0; i < allRoles.length; i++) {
      const v = allRoles[i];
      if (!v) continue;
      if (!v.isClone) hasHumanRole = true;
      if (v.guildData) allGuilds.push(v.guildData);
    }
    const inv = r.inventory;
    return {
      ...summary(r),
      head: r.head, sex: r.sex,
      exp: r.exp || 0, expNext: requiredExp(r.level || 1), free: r.free, points: r.points,
      copper: r.copper, gold: r.wallet.gold, locked: r.wallet.locked || 0,
      zhenqi: r.zhenqi, sceneName: scenes.get(r.scene)?.name || '', x: r.x, y: r.y,
      pages: inv.pages,
      worn: inv.slots.filter(it => it.slot < 100).sort((a, b) => a.slot - b.slot).map(itemRow),
      bag: inv.slots.filter(it => it.slot >= 100).sort((a, b) => a.slot - b.slot).map(itemRow),
      skills: Object.entries(r.known).map(([id, k]) => ({ id: Number(id), level: k.level, name: skillById.get(Number(id))?.name || `#${id}` })).sort((a, b) => a.id - b.id),
      learnable: grantable(r).map(s => s.id),
      mounts: r.mounts.list.map(m => ({
        id: m.id, horseId: m.horseId, name: mountModels[m.horseId]?.[0] || `#${m.horseId}`,
        grade: m.grade, quality: m.quality, savvy: m.savvy, dream: m.dream, skillCount: (m.skills || []).length,
        riding: r.mounts.rideId === m.id, fighting: r.mounts.fightId === m.id, gear: (m.gear || []).map(itemRow),
      })),
      mountSlots: r.mounts.maxSlot,
      mountSkins: { unlocked: Object.keys(r.mounts.skins || {}).length, ride: r.mounts.rideSkin || 0, fight: r.mounts.fightSkin || 0 },
      meridian: {
        tier: r.meridian.tier, qihaiDone: r.meridian.qihai.filter(q => q.done).length, qihaiTotal: r.meridian.qihai.length,
        longChauUsed: r.meridian.longChauUsed || 0, hoThe: r.meridian.hoThe === true,
      },
      training: { stance: r.training?.dichCanKinhStance || 0 },
      kungfu: kungfuSummary(r),
      amulet: amuletSummary(r),
      biguan: {
        seconds: r.biguan?.startAt ? Math.min(biguanMod.packets.MAX_SECONDS, Math.max(0, Math.floor((Date.now() - r.biguan.startAt) / 1000))) : 0,
        max: biguanMod.packets.MAX_SECONDS,
      },
      feast: {
        day: r.feast?.day || '',
        gifts: Array.isArray(r.feast?.gifts) ? r.feast.gifts.length : 0,
      },
      reincarnation: r.reincarnation || 0,
      lianti: {
        realm: r.lianti?.realm || 1,
        maxRealm: liantiCfg.top || 8,
        name: liantiCfg.levels[(r.lianti?.realm || 1) - 1]?.name || '',
        used: r.lianti?.used || 0,
        foodCount: liantiCfg.levels[(r.lianti?.realm || 1) - 1]?.foodCount || 0,
      },
      curios: {
        completed: Object.values(r.curios?.sets || {}).filter(s => s?.state === 2).length,
        total: (curiosMod.SETS || []).length,
        totalPoints: r.curios?.totalPoints || 0,
      },
      wardrobe: {
        costume: r.wardrobe?.costume || 0,
        weapon: r.wardrobe?.weapon || 0,
        back: r.wardrobe?.back || 0,
        orbs: typeof r.wardrobe?.orbs === 'number' ? r.wardrobe.orbs : -1,
        unlockedCount: Array.isArray(r.wardrobe?.unlocked) ? r.wardrobe.unlocked.length : 0,
      },
      bagLocked: Boolean(r.bagPass?.pin),
      weapon: weaponSummary(r),
      tasks: {
        active: Object.keys(r.tasks?.active || {}).map(Number),
        completed: Object.keys(r.tasks?.completed || {}).map(Number),
      },
      guild: guildOf(r, allRoles, allGuilds),
      guilds: allGuilds.map(g => ({ id: g.id, name: g.name, members: g.members.length })),
      buffs: Object.entries(r.combat?.effects || {})
        .filter(([id]) => itemBuffRules.rules[id])
        .map(([id, e]) => ({ id: Number(id), name: itemById.get(Number(id))?.name || `#${id}`, until: e.until || 0 })),
      seals: { foot: r.langbaSeals?.footUntil || 0, mount: r.langbaSeals?.mountUntil || 0, learned: !!r.known?.[58007] },
      mall: { day: r.mallPurchases?.day || '', rows: Object.keys(r.mallPurchases?.rows || {}).length },
      vngEvents: vngEvents ? vngEvents.roleSummary(r) : null,
      passes: vngEvents?.passSummary ? vngEvents.passSummary(r) : null,
      titleShowAll: r.titles?.showAll !== false,
      // `owned` is what the game shows (ranking, earned or granted); `granted` is the hand-out itself.
      titles: titleDefinitions.map(d => ({
        id: d.id, name: d.name,
        kind: d.value ? 'ranked' : d.earned ? 'earned' : 'granted',
        owned: roleOwnsTitle(d, r, allRoles, hasHumanRole),
        granted: d.flag ? r[d.flag] === true : (r.titlesGranted || []).includes(d.id),
        hidden: (r.titles?.hidden || []).includes(d.id),
      })),
    };
  }

  function bearer(req) {
    const header = String(req.headers.authorization || '');
    return header.startsWith('Bearer ') ? header.slice(7) : '';
  }
  const authorized = given => open || crypto.timingSafeEqual(digest(given), expected);

  async function body(req) {
    let raw = '';
    for await (const chunk of req) { raw += chunk; if (raw.length > 65536) throw new AdminError('Dữ liệu quá lớn.'); }
    if (!raw) return {};
    let b;
    try { b = JSON.parse(raw); } catch { throw new AdminError('JSON không hợp lệ.'); }
    if (!b || typeof b !== 'object' || Array.isArray(b)) throw new AdminError('JSON không hợp lệ.');
    return b;
  }

  // Runs one action on one role, persists it, then refreshes or re-logs the player if online.
  async function act(r, action, b, ip) {
    invalidateRoleCache(r);
    init(r);
    const ws = online(r), ctx = { roles, grant, relogin: false };
    let message;
    if (action === 'teleport') {
      const scene = int(b.scene, 1, 2 ** 31 - 1, 'Bản đồ');
      if (!scenes.has(scene)) throw new AdminError('Không có bản đồ này.');
      if (ws) { if (!ws.entity || !transfer(ws, scene)) throw new AdminError('Không dịch chuyển được lúc này (đang bay, bị khống chế hoặc chưa vào bản đồ).'); }
      else { const point = landing(scene); if (!point) throw new AdminError('Bản đồ này chưa có điểm đứng hợp lệ.'); Object.assign(r, { scene }, point); }
      message = `Đã dịch chuyển tới ${scenes.get(scene).name} (${r.x}, ${r.y}).`;
    } else if (action === 'kick') {
      if (!ws) throw new AdminError('Nhân vật không online.');
      ctx.relogin = true; message = 'Đã đưa nhân vật ra khỏi game.';
    } else if (action === 'password') {
      if (!validPassword(b.password)) throw new AdminError(`Mật khẩu cần ${PASSWORD_MIN}–${PASSWORD_MAX} ký tự.`);
      await accounts().setPassword(r.account, await hashPassword(b.password));
      message = `Đã đặt mật khẩu mới cho tài khoản ${r.account}.`;
    } else if (action === 'account-lock') {
      const store = accounts();
      if (typeof store.setLocked !== 'function') throw new AdminError('Kho tài khoản không hỗ trợ khóa.');
      const lock = b.locked !== false;
      if (lock && !await store.get(r.account)) throw new AdminError(`Tài khoản ${r.account} chưa có mật khẩu nên chưa đăng nhập được; không cần khóa.`);
      await store.setLocked(r.account, lock);
      // Locking takes a player offline: the session is dead, so the client cannot come back.
      if (lock) ctx.relogin = true;
      message = lock
        ? `Đã khóa tài khoản ${r.account}: không đăng nhập được cho tới khi mở khóa.`
        : `Đã mở khóa tài khoản ${r.account}.`;
    } else if (action === 'vng-event') {
      if (!vngEvents) throw new AdminError('Máy chủ chưa bật module sự kiện Nạp/Tiêu VNG.');
      const kind = String(b.kind || '');
      if (kind === 'topup') {
        const amount = int(b.amount, 1, 10_000_000, 'Số TPoint nạp');
        const creditWallet = b.creditWallet !== false;
        vngEvents.recordTopup(ws || r, amount, { creditWallet, source: 'Quản trị viên nạp' });
        message = `Đã nạp sự kiện VNG +${amount.toLocaleString('vi-VN')} TPoint cho ${r.name}` + (creditWallet ? ' (đã cộng vào ví TPoint & toàn bộ mốc Nạp Ngày/Tuần/Tháng/Quý/Năm).' : ' (chỉ cộng điểm mốc sự kiện Nạp).');
      } else if (kind === 'spend') {
        const amount = int(b.amount, 1, 10_000_000, 'Số TPoint tích tiêu');
        vngEvents.recordSpend(ws || r, amount);
        message = `Đã cộng +${amount.toLocaleString('vi-VN')} TPoint vào tiến độ Tích Tiêu Ngày/Tháng/Quý/Năm cho ${r.name}.`;
      } else if (kind === 'reset') {
        const scope = ['all', 'daily', 'counters'].includes(b.scope) ? b.scope : 'all';
        vngEvents.resetRoleClaims(r, scope);
        message = scope === 'counters'
          ? `Đã xóa toàn bộ bộ đếm và lịch sử nhận quà Nạp/Tiêu VNG của ${r.name}.`
          : scope === 'daily'
            ? `Đã đặt lại tiến độ & mốc nhận Nạp/Tiêu hôm nay của ${r.name}.`
            : `Đã mở lại toàn bộ mốc nhận thưởng Nạp / Tích Tiêu / Sự Kiện Tháng-Quý-Năm cho ${r.name} (giữ nguyên số TPoint đã tích lũy).`;
      } else if (kind === 'event-pack') {
        const pack = [
          [3300, 5],  // Thông Tím
          [7012, 3],  // Túi Như Ý (Lớn)
          [9150, 20], // Đá Huyền Hoàng
          [9221, 3],  // Rương Tử Kim
          [9222, 2],  // Rương Kim Cương
          [3006, 3],  // Chùy tím
          [9319, 50], // Đĩnh Bạc (Tiền Trang Ngầm)
          [7006, 2],  // Đại Hồng Bao (Event)
          [7822, 1],  // Thần Cung Bí Kíp Rương
        ];
        const staged = JSON.parse(JSON.stringify(r));
        for (const [itemId, qty] of pack) {
          if (!grant(staged, itemId, qty)) throw new AdminError('Túi đồ của nhân vật không đủ chỗ trống (cần ít nhất 9 ô trống).');
        }
        r.inventory = staged.inventory;
        message = `Đã tặng Gói Đạo Cụ Đại Hội Sự Kiện VNG (Thông Tím, Túi Như Ý, Đá Huyền Hoàng, Rương Tử Kim/Kim Cương, Chùy Tím, Đĩnh Bạc, Đại Hồng Bao, Hòm Tự Chọn) cho ${r.name}!`;
      } else if (kind === 'pass') {
        const passKind = b.passKind === 'monthly' ? 'monthly' : 'weekly';
        const days = int(b.days ?? (passKind === 'monthly' ? 30 : 7), 1, 365, 'Số ngày thẻ');
        const ps = vngEvents.activatePass(ws || r, passKind, days);
        message = passKind === 'monthly'
          ? `Đã kích hoạt/gia hạn Thẻ Tháng Chí Tôn (+${days} ngày, hiện còn ${ps?.monthlyDaysLeft || days} ngày) và phát lương hôm nay vào Thư cho ${r.name}!`
          : `Đã kích hoạt/gia hạn Thẻ Tuần Hoàng Kim (+${days} ngày, hiện còn ${ps?.weeklyDaysLeft || days} ngày) và phát lương hôm nay vào Thư cho ${r.name}!`;
      } else {
        throw new AdminError('Thao tác sự kiện VNG trên nhân vật không hợp lệ.');
      }
    } else {
      const spec = ACTIONS[action];
      if (!spec) throw new AdminError('Thao tác không hợp lệ.');
      message = spec.run(r, b, ctx);
      if (!spec.live) ctx.relogin = true;
    }
    invalidateRoleCache(r);
    save();
    await flush();
    const safe = { ...b }; if ('password' in safe) safe.password = '***';
    log(`[admin] ${ip} ${action} role=${r.id} (${r.name}) ${JSON.stringify(safe)}`);
    if (ws && action !== 'password') {
      if (ctx.relogin) { notice(ws, RELOGIN_NOTICE); kick(ws); message += ' Người chơi đang online đã được đưa ra để vào lại game.'; }
      else if (action !== 'teleport') { refresh(ws); notice(ws, 'Nhân vật vừa được quản trị viên cập nhật.'); }
    }
    return message;
  }

  // Creates a character on an existing account (or auto-registers the account when b.autoRegister === true).
  async function create(b, ip) {
    if (typeof createRole !== 'function') throw new AdminError('Máy chủ không hỗ trợ tạo nhân vật từ trang quản trị.');
    const account = String(b.account ?? '').trim().toLowerCase();
    if (!account) throw new AdminError('Cần tên tài khoản sở hữu nhân vật.');
    if (b.autoRegister && (account.length > 48 || !/^[a-z0-9_.-]+$/.test(account))) {
      throw new AdminError('Tài khoản chỉ gồm chữ thường, số và dấu . _ - (tối đa 48 ký tự).');
    }
    const store = accounts?.();
    const existingAccount = store ? await store.get(account) : null;
    const exists = roles().some(v => String(v.account).toLowerCase() === account) || !!existingAccount;
    if (!exists && !b.autoRegister) {
      throw new AdminError(`Tài khoản ${account} không tồn tại. Hãy đăng ký trước ở trang /dang-ky/.`);
    }
    if (b.autoRegister && !existingAccount?.passwordHash) {
      const rawPw = String(b.password || '12345678');
      if (!validPassword(rawPw)) throw new AdminError(`Mật khẩu cần ${PASSWORD_MIN}–${PASSWORD_MAX} ký tự.`);
      if (store && typeof store.create === 'function' && !existingAccount) {
        await store.create({ name: account, passwordHash: await hashPassword(rawPw), createdIp: ip });
      } else if (store && typeof store.setPassword === 'function') {
        await store.setPassword(account, await hashPassword(rawPw));
      }
    }
    const name = String(b.name ?? '').trim();
    if (!name || name.length > 24 || [...name].some(c => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127))
      throw new AdminError('Tên: 1–24 ký tự, không chứa ký tự điều khiển.');
    if (roles().some(v => v.name.toLowerCase() === name.toLowerCase())) throw new AdminError(`Tên "${name}" đã có nhân vật khác dùng.`);
    const party = int(b.party ?? 1, 1, 6, 'Phái');
    const defaultSex = b.sex !== undefined ? int(b.sex, 0, 1, 'Giới tính') : ([1, 2, 6].includes(party) ? 0 : 1);
    const role = createRole({
      account, name,
      party,
      head: int(b.head ?? (defaultSex ? 30 : 12), HEAD_MIN, HEAD_MAX, 'Kiểu đầu'),
      sex: defaultSex,
    });
    init(role);
    const preset = String(b.preset || 'normal');
    if (preset === 'vip' || preset === 'vip_max') {
      makeVip(role);
      role.scene = 20002; role.x = 70; role.y = 72;
      if (tenmau) tenmau.grantDays(role, 30, 8);
    } else if (preset === 'hero120') {
      role.level = 120;
      const pts = 10 + 5 * 119;
      role.points = [Math.floor(pts * 0.4), Math.floor(pts * 0.2), Math.floor(pts * 0.15), pts - Math.floor(pts * 0.4) - Math.floor(pts * 0.2) - Math.floor(pts * 0.15)];
      role.free = 0;
      role.copper = 50_000_000;
      role.wallet = { gold: 10000, locked: 10000 };
      for (const s of learnable(role)) role.known[s.id] = { level: 120, slot: 0 };
      const set120 = gearSets.get('tier-120');
      if (set120) {
        const pieces = set120.forRole ? set120.forRole(role) : set120.rows;
        role.inventory.pages = 6;
        role.inventory.slots = role.inventory.slots.filter(it => it.slot >= 100);
        for (const d of pieces) role.inventory.slots.push({ slot: d.position, id: d.id, count: 1, stars: Array(8).fill(1) });
      }
      const m = growMount({ id: 1, horseId: 20041, grade: 1 });
      role.mounts = { maxSlot: 6, rideId: 1, fightId: 0, nextId: 2, list: [m] };
      role.scene = 20002; role.x = 70; role.y = 72;
    }
    invalidateRoleCache(role);
    save();
    await flush();
    log(`[admin] ${ip} role-create role=${role.id} (${role.name}) account=${account} preset=${preset}`);
    return {
      message: `Đã tạo nhân vật ${role.name} (ID ${role.id}) cho tài khoản ${account}` +
        (preset === 'vip' ? ' [Gói Max VIP Chí Tôn Cấp 200]' : preset === 'hero120' ? ' [Gói Cao Thủ Cấp 120 + Thần Thú]' : '') + '.',
      role: detail(role),
    };
  }

  // Deletes a character for good. The name must be retyped, so a stray click cannot do it.
  async function destroy(r, b, ip) {
    if (typeof removeRole !== 'function') throw new AdminError('Máy chủ không hỗ trợ xóa nhân vật từ trang quản trị.');
    if (String(b.confirmName ?? '').trim() !== r.name) throw new AdminError(`Hãy nhập đúng tên "${r.name}" để xác nhận xóa.`);
    const ws = online(r);
    if (ws) { notice(ws, 'Nhân vật đã bị quản trị viên xóa.'); kick(ws); }
    // A guild lives on its founder's role, so deleting the founder would take the guild with it.
    const own = roles().map(v => v.guildData).filter(Boolean).find(g => g.members.some(m => m.id === r.id));
    const founder = !!r.guildData;
    if (own) {
      if (founder) { for (const v of roles()) if (v.guildData?.id === own.id) delete v.guildData; }
      else own.members = own.members.filter(m => m.id !== r.id);
    }
    for (const v of roles()) {
      if (v.guildData?.applies) v.guildData.applies = v.guildData.applies.filter(a => a.id !== r.id);
      if (Array.isArray(v.friends)) v.friends = v.friends.filter(fid => fid !== r.id);
    }
    const { id, name, account } = r;
    onDeleteRole?.(id);
    removeRole(r);
    invalidateRoleCache(r);
    save();
    await flush();
    log(`[admin] ${ip} delete role=${id} (${name}) account=${account}`);
    return `Đã xóa vĩnh viễn nhân vật ${name} (ID ${id}) của tài khoản ${account}` +
      (own ? (founder ? `; bang ${own.name} do nhân vật này lập nên đã giải tán` : `; đã rút khỏi bang ${own.name}`) : '') + '.';
  }

  async function api(req, res, route, ip) {
    const json = (o, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); };
    if (!allowRemote && !LOOPBACK.test(ip)) return json({ ok: false, error: 'Trang quản trị chỉ mở cho truy cập từ chính máy chủ (localhost).' }, 403);
    if (open && !LOCAL_HOST.test(String(req.headers.host || ''))) return json({ ok: false, error: 'Hãy mở trang quản trị qua http://localhost.' }, 403);
    if (req.headers[HEADER] !== '1') return json({ ok: false, error: 'Thiếu header X-VLCM-Admin.' }, 403);
    const wait = failures.blocked(ip);
    if (wait) { res.setHeader('Retry-After', String(wait)); return json({ ok: false, error: 'Sai mã quá nhiều lần, thử lại sau.' }, 429); }
    const given = bearer(req);
    if (!authorized(given)) {
      if (given) failures.hit(ip); // opening the page without a saved token is not a guess
      return json({ ok: false, error: given ? 'Mã quản trị không đúng.' : 'Cần mã quản trị.' }, 401);
    }
    try {
      if (req.method === 'GET' && route === 'me') return json({ ok: true, open });
      if (req.method === 'GET' && route === 'catalog') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        return res.end(catalogJson);
      }
      if (req.method === 'GET' && route === 'events') {
        const st = systemEvents ? systemEvents.status() : { serverTime: Date.now(), events: [], worldBoss: {}, affiche: [] };
        return json({
          ok: true,
          ...st,
          vng: vngEvents ? vngEvents.status() : null,
          flashshop: flashshop ? flashshop.status() : null,
          tet: tetEvents ? tetEvents.status() : null,
          worldEvents: worldEvents ? worldEvents.status() : null,
          vipMall: vipMall ? vipMall.list() : [],
          payPackages: payCatalog.packages || [],
          clones: cloneBots ? cloneBots.status() : null,
          bosses: bossStatus(),
        });
      }
      if (req.method === 'POST' && route === 'world-events') {
        if (!worldEvents) throw new AdminError('Máy chủ chưa bật hệ thống Sự Kiện Bản Đồ & BOSS Liên Tục.');
        const b = await body(req);
        let message;
        if (b.action === 'start-event') {
          const key = String(b.key || 'mongol_siege');
          const minutes = int(b.minutes ?? 15, 2, 180, 'Thời lượng sự kiện');
          const st = worldEvents.startMapEvent(key, minutes);
          message = `Đã kích hoạt sự kiện biến đổi bản đồ: 【${st?.activeEvent?.name || key}】 (${minutes} phút)!`;
        } else if (b.action === 'stop-event') {
          worldEvents.stopMapEvent(false);
          message = 'Đã kết thúc sự kiện biến đổi bản đồ hiện tại và dọn sạch quân xâm lăng.';
        } else if (b.action === 'spawn-boss') {
          const count = int(b.count ?? 1, 1, 15, 'Số lượng BOSS');
          let sceneId = b.scene !== undefined ? int(b.scene, 1, 2 ** 31 - 1, 'Bản đồ') : 20002;
          let cx = undefined, cy = undefined;
          if (b.aroundPlayer) {
            const human = findActiveHumanInWorld();
            if (!human) throw new AdminError('Chưa có nhân vật người chơi thật nào đang đứng ở bản đồ chung.');
            sceneId = human.role.scene;
            cx = human.role.x + 3;
            cy = human.role.y + 3;
          }
          const tmplList = worldEvents.status().bossTemplates || [];
          const tmpl = tmplList[Number(b.templateIndex) || 0] || tmplList[0] || {};
          const customName = String(b.name || '').trim() || tmpl.name || '【BOSS Hoàng Kim】Đại Ma Đầu';
          const level = int(b.level ?? tmpl.level ?? 150, 1, 300, 'Cấp BOSS');
          const hp = int(b.hp ?? tmpl.hp ?? 2500000, 5000, 500_000_000, 'Máu BOSS');
          const topup = int(b.topup ?? 120, 0, 50000, 'Thưởng điểm Nạp');
          const locked = int(b.locked ?? 500, 0, 500000, 'Thưởng TP Khóa');
          let spawned = 0;
          for (let i = 0; i < count; i++) {
            const ox = cx !== undefined ? cx + (i ? (i % 5) * 2 - 4 : 0) : undefined;
            const oy = cy !== undefined ? cy + (i ? Math.floor(i / 5) * 2 : 0) : undefined;
            if (worldEvents.spawnGoldenBoss({
              scene: sceneId, x: ox, y: oy, name: customName, model: tmpl.model || 311,
              level, hp, topup, locked,
            })) spawned++;
          }
          message = `Đã triệu hồi ${spawned} × ${customName} tại ${scenes.get(sceneId)?.name || sceneId}!`;
        } else if (b.action === 'boss-wave') {
          const count = int(b.count ?? 5, 1, 15, 'Số lượng BOSS đợt này');
          const n = worldEvents.spawnBossWave(count);
          message = `Đã giáng thế đợt ${n} BOSS Hoàng Kim rải khắp Tương Dương & các bản đồ!`;
        } else if (b.action === 'clear-bosses') {
          const n = worldEvents.clearGoldenBosses();
          message = `Đã thu hồi ${n} BOSS Hoàng Kim trên các bản đồ.`;
        } else if (b.action === 'guard-kneel') {
          const text = String(b.text || 'Cung nghênh Chí Tôn Đại Hiệp giá lâm Tương Dương thành!').trim().slice(0, 120);
          const n = worldEvents.triggerGuardKneel(text, 8000);
          message = `Đã phát lệnh cho ${n} Cấm Vệ Quân Tương Dương đồng loạt quỳ gối cung nghênh!`;
        } else if (b.action === 'festival') {
          const kind = ['fireworks', 'rose_rain', 'festival'].includes(b.kind) ? b.kind : 'festival';
          const durationSec = int(b.durationSec ?? 15, 5, 60, 'Thời lượng hiệu ứng');
          const announce = b.announce !== false;
          const text = String(b.text || '').trim().slice(0, 200);
          const fx = worldEvents.triggerFestival(kind, { durationMs: durationSec * 1000, announce, text });
          const kindLabel = kind === 'rose_rain' ? 'Mưa Hoa Hồng' : kind === 'fireworks' ? 'Pháo Hoa' : 'Đại Lễ Pháo Hoa & Mưa Hoa Hồng';
          message = `Đã kích hoạt [${kindLabel}] (${durationSec} giây) toàn máy chủ — phát ngay tới ${fx.recipients} người chơi đang online (seq #${fx.seq})!`;
          log(`[admin] ${ip} world-events ${JSON.stringify(b)}`);
          return json({ ok: true, message, festival: fx, worldEvents: worldEvents.status() });
        } else if (b.action === 'options') {
          worldEvents.setOptions(b);
          await onConfigChange?.();
          message = 'Đã cập nhật & lưu cấu hình tự động xoay vòng Sự Kiện Bản Đồ & chu kỳ BOSS Liên Tục!';
        } else {
          throw new AdminError('Thao tác Sự Kiện Bản Đồ không hợp lệ.');
        }
        log(`[admin] ${ip} world-events ${JSON.stringify(b)}`);
        return json({ ok: true, message, worldEvents: worldEvents.status() });
      }
      if (req.method === 'POST' && route === 'shops') {
        const b = await body(req);
        let message;
        if (b.action === 'mall-add') {
          if (!vipMall) throw new AdminError('Máy chủ chưa bật Kỳ Trân Các mở rộng.');
          const itemId = int(b.itemId, 1, 2 ** 31 - 1, 'Mã vật phẩm');
          const tab = [1, 4, 5, 7].includes(Number(b.tab)) ? Number(b.tab) : 1;
          const price = int(b.price ?? 100, 1, 10_000_000, 'Giá bán');
          const origin = int(b.origin ?? price * 2, 1, 10_000_000, 'Giá gốc');
          const row = vipMall.add({ itemId, tab, price, origin, effect: String(b.effect || 'Vật phẩm VIP mới mở bán').slice(0, 100), hot: b.hot !== false ? 1 : 0 });
          if (!row) throw new AdminError('Mã vật phẩm không tồn tại trong danh mục.');
          message = `Đã đưa [${row.name}] lên kệ Thương Thành (Khu ${tab === 5 ? 'TPoint Khóa' : 'Tab ' + tab}) giá ${price.toLocaleString('vi-VN')}!`;
        } else if (b.action === 'mall-remove') {
          if (!vipMall || !vipMall.remove(b.id)) throw new AdminError('Không tìm thấy mặt hàng này trong Thương Thành VIP.');
          message = 'Đã gỡ mặt hàng khỏi Thương Thành VIP.';
        } else if (b.action === 'flash-add') {
          if (!flashshop) throw new AdminError('Máy chủ chưa bật Trân Phẩm Giờ Vàng.');
          const item = int(b.itemId, 1, 2 ** 31 - 1, 'Mã vật phẩm');
          const price = int(b.price ?? 100, 1, 10_000_000, 'Giá ưu đãi');
          const origin = int(b.origin ?? price * 2, 1, 10_000_000, 'Giá gốc');
          const total = int(b.total ?? 50, 1, 9999, 'Giới hạn toàn server');
          const perRole = int(b.perRole ?? 5, 1, 999, 'Giới hạn mỗi người');
          const money = Number(b.money) === 2 ? 2 : 1;
          const row = flashshop.addItem({ item, money, price, origin, total, perRole, bind: 1 }, clients);
          if (!row) throw new AdminError('Mã vật phẩm không tồn tại trong danh mục.');
          const d = itemById.get(item);
          message = `Đã mở bán [${d?.name || item}] tại Trân Phẩm Giờ Vàng (${price.toLocaleString('vi-VN')} ${money === 2 ? 'TP Khóa' : 'TPoint'})!`;
        } else if (b.action === 'flash-remove') {
          if (!flashshop || !flashshop.removeItem(b.id, clients)) throw new AdminError('Không tìm thấy mặt hàng Trân Phẩm này.');
          message = 'Đã gỡ mặt hàng khỏi Trân Phẩm Giờ Vàng.';
        } else {
          throw new AdminError('Thao tác cửa hàng không hợp lệ.');
        }
        await onConfigChange?.();
        log(`[admin] ${ip} shops ${JSON.stringify(b)}`);
        return json({
          ok: true,
          message,
          vipMall: vipMall ? vipMall.list() : [],
          flashshop: flashshop ? flashshop.status() : null,
        });
      }
      if (req.method === 'POST' && route === 'server-mail') {
        if (!mail) throw new AdminError('Máy chủ chưa bật Phi Cáp Truyền Thư.');
        const b = await body(req);
        const title = String(b.title || 'Đại Lễ Tri Ân Toàn Máy Chủ VNG').trim().slice(0, 64);
        const content = String(b.body || 'Ban Quản Trị Võ Lâm Chí Mộng gửi tặng đại hiệp gói phúc lợi đặc biệt! Chúc đại hiệp hành tẩu giang hồ vui vẻ!').trim().slice(0, 800);
        const gold = int(b.gold ?? 0, 0, 10_000_000, 'TPoint');
        const locked = int(b.locked ?? 0, 0, 10_000_000, 'TPoint Khóa');
        const copper = int(b.copper ?? 0, 0, 1_000_000_000, 'Đồng');
        const rawItems = Array.isArray(b.items) ? b.items.slice(0, 12) : [];
        const items = [];
        for (const it of rawItems) {
          const id = int(it.id, 1, 2 ** 31 - 1, 'Mã vật phẩm');
          const count = int(it.count ?? 1, 1, 9999, 'Số lượng');
          if (!itemById.has(id)) throw new AdminError(`Vật phẩm #${id} không tồn tại.`);
          items.push({ id, count, bind: true });
        }
        const targetMode = String(b.target || 'humans');
        let recipients = [];
        if (targetMode === 'role') {
          const targetRole = roles().find(r => r.id === Number(b.roleId));
          if (!targetRole) throw new AdminError('Không tìm thấy nhân vật nhận thư.');
          recipients = [targetRole];
        } else if (targetMode === 'all') {
          recipients = roles().filter(r => String(r.account || '') !== '#solo-stand-in');
        } else {
          recipients = roles().filter(r => !r.isClone && !String(r.account || '').startsWith('#clone:') && String(r.account || '') !== '#solo-stand-in');
        }
        if (!recipients.length) throw new AdminError('Chưa có nhân vật phù hợp để nhận thư.');
        for (const r of recipients) {
          init(r);
          mail.deliver(r, { from: 'GM Chí Tôn', title, body: content, gold, locked, copper, items });
          if (b.countAsTopup && gold > 0 && vngEvents) {
            const ws = online(r);
            vngEvents.recordTopup(ws || r, gold, { creditWallet: false, source: 'Thư Quà Nạp GM' });
          }
        }
        if (b.announce !== false && systemEvents && recipients.length > 1) {
          systemEvents.broadcast(`【Phúc Lợi Toàn Máy Chủ】GM vừa gửi thư quà [${title}] vào Phi Cáp Truyền Thư (phím H)! Mọi đại hiệp mau mở thư nhận lộc!`);
        }
        save();
        await flush();
        log(`[admin] ${ip} server-mail recipients=${recipients.length} title=${title}`);
        return json({ ok: true, sent: recipients.length, message: `Đã gửi Phi Cáp Truyền Thư [${title}] thành công tới ${recipients.length} nhân vật!` });
      }
      if (req.method === 'GET' && route === 'clones') {
        if (!cloneBots) throw new AdminError('Máy chủ chưa bật hệ thống Acc Clone AI.');
        return json({ ok: true, clones: cloneBots.status() });
      }
      if (req.method === 'POST' && route === 'clones') {
        if (!cloneBots) throw new AdminError('Máy chủ chưa bật hệ thống Acc Clone AI.');
        const b = await body(req);
        let message;
        const distLabel = d =>
          d === 'all_maps' ? 'Chia đều toàn bộ 24 bản đồ'
            : d === 'tuongduong' ? 'Tập trung Tương Dương'
              : d === 'hunting' ? 'Rải khắp bãi quái'
                : '50% Tương Dương · 50% Bãi luyện công';
        if (b.action === 'spawn') {
          const count = int(b.count ?? 300, 0, 600, 'Số lượng Clone');
          const st = cloneBots.spawnCount(count, { distribution: b.distribution });
          message = count > 0
            ? `Đã thả ${st.onlineClones} Acc Clone phủ khắp ${st.mapCount || st.scenes.length} bản đồ (${distLabel(st.distribution)})!`
            : 'Đã đưa toàn bộ Acc Clone ra khỏi game.';
        } else if (b.action === 'reconnect') {
          const cur = cloneBots.status();
          const want = Math.max(25, cur.targetCount || cur.totalClones || 300);
          const st = cloneBots.spawnCount(want);
          message = `Đã kết nối lại ${st.onlineClones} Acc Clone trực tuyến trên ${st.mapCount || st.scenes.length} bản đồ!`;
        } else if (b.action === 'add') {
          const delta = int(b.count ?? 50, 1, 300, 'Số Clone thêm');
          const st = cloneBots.addMore(delta, { distribution: b.distribution });
          message = `Đã gọi thêm +${delta} Acc Clone (hiện có ${st.onlineClones} Clone đang online trên ${st.mapCount || st.scenes.length} bản đồ)!`;
        } else if (b.action === 'gather') {
          let sceneId = b.scene !== undefined ? int(b.scene, 1, 2 ** 31 - 1, 'Bản đồ') : 20002;
          let cx = null, cy = null, aroundLabel = '';
          if (b.aroundPlayer) {
            const human = findActiveHumanInWorld();
            if (!human) throw new AdminError('Hiện chưa có nhân vật người chơi thật nào đang đứng ngoài bản đồ chung để triệu tập quanh.');
            sceneId = human.role.scene;
            cx = human.role.x;
            cy = human.role.y;
            aroundLabel = ` quanh ${human.role.name} (${cx}, ${cy})`;
          }
          if (!scenes.has(sceneId)) throw new AdminError('Không tìm thấy bản đồ này.');
          if (cloneBots.status().onlineClones === 0) cloneBots.spawnCount(20);
          const st = cloneBots.gatherAll(sceneId, cx, cy);
          message = `Đã triệu tập toàn bộ ${st.onlineClones} Acc Clone về ${scenes.get(sceneId).name}${aroundLabel}!`;
        } else if (b.action === 'options') {
          const st = cloneBots.setOptions({
            autoRun: b.autoRun,
            chatEnabled: b.chatEnabled,
            distribution: b.distribution,
          });
          message = `Đã cập nhật chế độ AI Clone: Tự chạy=${st.autoRun ? 'BẬT' : 'TẮT'}, Chat giang hồ=${st.chatEnabled ? 'BẬT' : 'TẮT'}.`;
        } else if (b.action === 'disconnect') {
          cloneBots.disconnectAll();
          message = 'Đã đăng xuất toàn bộ Acc Clone khỏi máy chủ (giữ nguyên dữ liệu nhân vật).';
        } else if (b.action === 'purge') {
          cloneBots.purgeAll();
          message = 'Đã xóa sạch toàn bộ Acc Clone & Bang Hội Clone (giữ nguyên 100% nhân vật người chơi thật).';
        } else {
          throw new AdminError('Thao tác Acc Clone không hợp lệ.');
        }
        await flush();
        log(`[admin] ${ip} clones ${JSON.stringify(b)}`);
        return json({ ok: true, message, clones: cloneBots.status() });
      }
      if (req.method === 'POST' && route === 'events') {
        if (!systemEvents) throw new AdminError('Máy chủ chưa bật bộ điều khiển sự kiện hệ thống.');
        const b = await body(req);
        let message;
        if (b.action === 'override') {
          const event = String(b.event || '');
          const mode = String(b.mode || '');
          const minutes = b.minutes !== undefined ? int(b.minutes, 1, 10080, 'Số phút') : 60;
          if (!['x2Exp', 'arena', 'huashan'].includes(event)) throw new AdminError('Sự kiện không hợp lệ.');
          if (!['auto', 'open', 'closed'].includes(mode)) throw new AdminError('Chế độ sự kiện không hợp lệ.');
          systemEvents.setOverride(event, mode, minutes);
          const label = mode === 'open' ? `bật cưỡng bức (${minutes} phút)` : mode === 'closed' ? 'đóng cưỡng bức' : 'trả về lịch tự động VLCM VNG';
          message = `Đã cập nhật sự kiện ${event}: ${label}.`;
        } else if (b.action === 'boss-wave') {
          const respawned = systemEvents.triggerBossWave({ manual: true });
          message = `Đã phát thông báo & triệu hồi đợt BOSS Thế Giới mới (${respawned} BOSS đang chờ hồi sinh đã xuất hiện lại ngay).`;
        } else if (b.action === 'announce') {
          const text = String(b.text || '').trim();
          if (!text || text.length > 240) throw new AdminError('Nội dung thông báo cần từ 1–240 ký tự.');
          systemEvents.broadcast(text);
          message = 'Đã phát thông báo chữ chạy toàn máy chủ.';
        } else if (b.action === 'season-mode') {
          if (!vngEvents) throw new AdminError('Máy chủ chưa bật chuỗi sự kiện Quý/Năm VNG.');
          const mode = String(b.mode || 'auto');
          if (!vngEvents.setSeasonMode(mode)) throw new AdminError('Chế độ Quý không hợp lệ.');
          const q = vngEvents.status().activeQuarter;
          systemEvents.broadcast(`【Sự Kiện VNG】Máy chủ đã khai mở chủ đề ${q.label}: ${q.festival}! Mở ngay biểu tượng "Nhận quà", "Nạp tích luỹ" và "Tích tiêu" trên màn hình!`);
          message = mode === 'auto'
            ? `Đã chuyển chuỗi sự kiện Quý về lịch thực tự động (${q.label}: ${q.festival}).`
            : `Đã kích hoạt ngay lễ hội ${q.label}: ${q.festival} cho toàn máy chủ!`;
        } else if (b.action === 'offline-bonus') {
          if (!vngEvents) throw new AdminError('Máy chủ chưa bật chuỗi sự kiện VNG.');
          const on = vngEvents.setOfflineBonus(b.enabled !== false);
          message = on
            ? 'Đã BẬT thưởng TPoint tính mốc sự kiện Nạp khi săn BOSS Thế Giới / vượt Phó Bản / đạt 100 Năng Động.'
            : 'Đã TẮT thưởng TPoint nạp tự động từ BOSS / Phó Bản.';
        } else if (b.action === 'server-days') {
          if (!vngEvents) throw new AdminError('Máy chủ chưa bật chuỗi sự kiện VNG.');
          const days = vngEvents.setServerOpenDays(int(b.days, 1, 3650, 'Ngày mở máy chủ'));
          message = `Đã đặt Ngày mở Máy Chủ cho Bảng Đua Top → Ngày thứ ${days}.`;
        } else if (b.action === 'month-mode') {
          if (!vngEvents) throw new AdminError('Máy chủ chưa bật chuỗi sự kiện VNG.');
          const mode = b.mode === 'auto' ? 'auto' : int(b.mode, 1, 12, 'Tháng lễ hội');
          vngEvents.setMonthMode(mode);
          const mt = vngEvents.status().activeMonthTheme;
          systemEvents.broadcast(`【Lễ Hội Tháng】Máy chủ đã mở chủ đề Tháng ${String(mt.month).padStart(2, '0')}: ${mt.title}! Mở ngay biểu tượng "Nhận quà" để lĩnh lộc!`);
          message = mode === 'auto'
            ? `Đã chuyển Lễ hội Tháng về lịch tự động (${mt.title}).`
            : `Đã kích hoạt Lễ hội Tháng ${mt.month}: ${mt.title}!`;
        } else if (b.action === 'flashshop-toggle') {
          if (!flashshop) throw new AdminError('Máy chủ chưa bật Trân Phẩm Giờ Vàng.');
          const on = flashshop.setEnabled(b.enabled !== false, clients);
          message = on ? 'Đã mở Cửa Hàng Hạn Giờ — Trân Phẩm Giờ Vàng trên màn hình người chơi.' : 'Đã tạm ẩn Cửa Hàng Trân Phẩm Giờ Vàng.';
        } else if (b.action === 'flashshop-restock') {
          if (!flashshop) throw new AdminError('Máy chủ chưa bật Trân Phẩm Giờ Vàng.');
          flashshop.resetStock(clients);
          systemEvents.broadcast('【Trân Phẩm Giờ Vàng】Cửa hàng Trân Phẩm vừa được làm mới toàn bộ số lượng giới hạn! Nhanh tay săn ưu đãi!');
          message = 'Đã làm mới 100% số lượng giới hạn hôm nay của Cửa Hàng Trân Phẩm!';
        } else if (b.action === 'tet-toggle') {
          if (!tetEvents) throw new AdminError('Máy chủ chưa bật Lễ Hội Bánh Chưng Tết.');
          const on = tetEvents.setEnabled(b.enabled !== false);
          message = on ? 'Đã mở Nồi Bánh Chưng Tết tại Sứ Giả Hoạt Động (Tương Dương 71:71).' : 'Đã tạm đóng Nồi Bánh Chưng Tết.';
        } else {
          throw new AdminError('Thao tác sự kiện không hợp lệ.');
        }
        await onConfigChange?.();
        log(`[admin] ${ip} events ${JSON.stringify(b)}`);
        return json({
          ok: true,
          message,
          ...systemEvents.status(),
          vng: vngEvents ? vngEvents.status() : null,
          flashshop: flashshop ? flashshop.status() : null,
          tet: tetEvents ? tetEvents.status() : null,
          worldEvents: worldEvents ? worldEvents.status() : null,
          vipMall: vipMall ? vipMall.list() : [],
          payPackages: payCatalog.packages || [],
          clones: cloneBots ? cloneBots.status() : null,
          bosses: bossStatus(),
        });
      }
      if (req.method === 'GET' && route === 'backups') {
        if (!backups) throw new AdminError('Máy chủ chưa bật tính năng Sao lưu Snapshot.');
        return json({ ok: true, backups: await backups.list() });
      }
      if (req.method === 'GET' && route === 'backups/download') {
        if (!backups) throw new AdminError('Máy chủ chưa bật tính năng Sao lưu Snapshot.');
        const name = String(new URL(req.url, 'http://x').searchParams.get('name') || '').trim();
        const buf = await backups.read(name);
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="${name.replace(/[^a-zA-Z0-9_.-]/g, '_')}"`,
          'Cache-Control': 'no-store',
        });
        return res.end(buf);
      }
      if (req.method === 'POST' && route === 'backups') {
        if (!backups) throw new AdminError('Máy chủ chưa bật tính năng Sao lưu Snapshot.');
        const b = await body(req);
        let message;
        if (b.action === 'create') {
          const created = await backups.create(String(b.label || 'manual'));
          message = `Đã tạo bản sao lưu Snapshot [${created.name}] (${created.roleCount} nhân vật)!`;
        } else if (b.action === 'restore') {
          const out = await backups.restore(String(b.name || ''));
          message = `Đã khôi phục thành công máy chủ về Snapshot [${out.name}] (${out.roleCount} nhân vật)! Bản sao lưu an toàn trước khôi phục: ${out.preBackupName}.`;
        } else if (b.action === 'delete') {
          await backups.remove(String(b.name || ''));
          message = `Đã xóa bản sao lưu [${b.name}].`;
        } else {
          throw new AdminError('Thao tác sao lưu không hợp lệ.');
        }
        log(`[admin] ${ip} backups ${JSON.stringify(b)}`);
        return json({ ok: true, message, backups: await backups.list() });
      }
      if (req.method === 'GET' && route === 'roles') {
        const q = String(new URL(req.url, 'http://x').searchParams.get('q') || '').trim().toLowerCase();
        const isClone = r => r.isClone === true || String(r.account || '').startsWith('#clone:');
        const src = roles();
        const list = q
          ? src.filter(r => String(r.id) === q || r.name.toLowerCase().includes(q) || String(r.account).toLowerCase().includes(q))
          : src.slice();
        list.sort((a, b) => Number(isClone(a)) - Number(isClone(b)) || a.id - b.id);
        return json({ ok: true, total: list.length, roles: list.slice(0, 650).map(summary) });
      }
      if (req.method === 'POST' && route === 'role-create') {
        const { message, role } = await create(await body(req), ip);
        return json({ ok: true, message, role });
      }
      const m = /^roles\/(\d+)(?:\/([a-z-]+))?$/.exec(route);
      const r = m && roles().find(v => v.id === Number(m[1]));
      if (m && !r) return json({ ok: false, error: 'Không tìm thấy nhân vật.' }, 404);
      if (m && req.method === 'GET' && !m[2]) {
        const row = await accounts().get(String(r.account).toLowerCase());
        return json({ ok: true, role: { ...detail(r), accountKnown: !!row, accountLocked: !!row?.lockedAt } });
      }
      // Deleting removes the character, so there is no detail to send back afterwards.
      if (m && req.method === 'POST' && m[2] === 'delete') {
        const message = await destroy(r, await body(req), ip);
        return json({ ok: true, message, deleted: true });
      }
      if (m && req.method === 'POST' && m[2]) {
        const message = await act(r, m[2], await body(req), ip);
        const row = await accounts().get(String(r.account).toLowerCase());
        return json({ ok: true, message, role: { ...detail(r), accountKnown: !!row, accountLocked: !!row?.lockedAt } });
      }
      return json({ ok: false, error: 'Không có API này.' }, 404);
    } catch (error) {
      if (error instanceof AdminError) return json({ ok: false, error: error.message }, 400);
      throw error;
    }
  }

  // Returns true when the request belonged to the admin panel.
  async function handle(req, res, p, ip) {
    if (p !== '/admin' && !p.startsWith('/admin/') && !p.startsWith('/admin-api/')) return false;
    if (!enabled) { res.writeHead(404); res.end('Not found'); return true; }
    if (p === '/admin') { res.writeHead(301, { Location: '/admin/' }); res.end(); return true; }
    if (p === '/admin/') {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-cache',
        'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; form-action 'none'",
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
      });
      res.end(getAdminPageBuffer());
      return true;
    }
    if (p.startsWith('/admin-api/')) { await api(req, res, p.slice(11), ip); return true; }
    res.writeHead(404); res.end('Not found'); return true;
  }

  return { enabled, open, handle, detail };
};
