// Hệ thống Tầm Bảo Sóc Báu, Thông Vàng, Vòng Quay Rương Báu / Khóa Khổng Minh,
// Túi Quà Cấp Độ Tân Thủ (7100..7119), Hòm Quà Tự Chọn & Thiên Chùy Bách Luyện
// chuẩn client gốc Võ Lâm Chí Mộng VNG (build 7c1bebf98598, main.js `twitchgift`, chunk-I7TJOWW2.js).
//
// Opcodes:
//   C 1108 Open (i32 box)                              -> S 1300 Items (16 ô quà + kết quả)
//   C 1109 Roll (i32 box)                              -> S 1301 Roll (u8 effect, i32 box, i32 pos)
//   C 1110 Receive (i32 box, u8 0)                     -> S 1302 Clear + S 1303 Next
//   C 1111 Missed (i32 box)                            -> S 1300 Items (mode=1 unclaimed)
//   C 1112 Check (0B)                                  -> S 1306 UnclaimedLead (i32 box)
//   C 1113 Friend (0B)                                 -> S 1304 Friend (i32 points, u8 5, 5×i16)
//   C 1114 ClaimGoldPinecones (0B)                     -> S 1304 Friend + nhận Thông Vàng 3011..3015
//   C 1115 TakeLevelPack (i32 box, i16 slot)           -> mở Túi Quà Cấp 5..100 + trao túi cấp kế tiếp
//   C 1116 HammerOpen (i32 hammer)                     -> S 1310 Status (u8 1)
//   C 1117 HammerPreview (i16 slot, i32 id, u8 op, i32 hammer) -> S 1311 Rate (i16 rate, str "")
//   C 1118 HammerForge (i16 slot, i32 id, u8 op, i32 hammer)   -> S 1312 Result (u8 ok, u8 win, i16 slot)
//   C 1119 ChoicePick (i32 box, i16 slot, u8 index)    -> nhận vật phẩm tự chọn
const defaultConfig = require('../../data/twitchgift.json');

const C = Object.freeze({
  Open: 1108,
  Roll: 1109,
  Receive: 1110,
  Missed: 1111,
  Check: 1112,
  Friend: 1113,
  ClaimGold: 1114,
  TakePack: 1115,
  HammerOpen: 1116,
  HammerPreview: 1117,
  HammerForge: 1118,
  Choose: 1119,
});

const S = Object.freeze({
  Items: 1300,
  Roll: 1301,
  Clear: 1302,
  Next: 1303,
  Friend: 1304,
  OpenGold: 1305,
  Lead: 1306,
  LevelPack: 1307,
  OpenPanel: 1308,
  HammerStatus: 1310,
  HammerPreview: 1311,
  HammerResult: 1312,
  ChoiceBox: 1313,
});

const PINECONES = new Set([3100, 3200, 3300]);
const GOLD_PINECONES = new Set([3011, 3012, 3013, 3014, 3015]);
const LOCK_BOXES = new Set([7004, 9180, 9221, 9222]);
const HAMMERS = new Set([3003, 3004, 3005, 3006]);
const HONG_BAO_EVENT = 7006;

const pad2 = n => String(n).padStart(2, '0');
function dayKey(t) {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function levelPackSpec(boxId) {
  if (boxId < 7100 || boxId > 7119) return null;
  const idx = boxId - 7100; // 0..19 -> level 5..100
  const level = (idx + 1) * 5;
  const copper = level * 10000;
  const locked = level * 15;
  const items = [
    { id: 1010, count: Math.max(3, Math.floor(level / 5)), quality: 3, bind: true },
    { id: 1009, count: Math.max(3, Math.floor(level / 5)), quality: 3, bind: true },
  ];
  if (level >= 30) items.push({ id: 1213, count: Math.max(2, Math.floor(level / 15)), quality: 4, bind: true });
  if (level >= 60) items.push({ id: 9120, count: Math.max(2, Math.floor(level / 20)), quality: 4, bind: true });
  if (level < 100) items.push({ id: boxId + 1, count: 1, quality: 4, bind: true });
  return { box: boxId, level, copper, locked, items };
}

module.exports = function createTwitchGift({
  send,
  save = () => {},
  inventory,
  onTopupBonus = () => {},
  onChange = () => {},
  broadcast = () => {},
  itemDefs = require('./inventory.cjs').itemDefinitions,
  config = defaultConfig,
  now = () => Date.now(),
  random = () => Math.random(),
} = {}) {
  const defs = new Map(itemDefs.map(d => [d.id, d]));
  const notice = (ws, text) => send(ws, 112, w => w.u8(1).str(text));

  function init(r, t = now()) {
    const dk = dayKey(t);
    const s = (r.twitchGift ||= { day: dk, points: 0, goldClaimed: {}, pending: {} });
    if (s.day !== dk) {
      s.day = dk;
      s.points = 0;
      s.goldClaimed = {};
    }
    s.pending ||= {};
    s.goldClaimed ||= {};
    return s;
  }

  function build16Awards(boxId) {
    const base = config.pools?.[String(boxId)] || config.pools?.['3100'] || [];
    const out = [];
    for (let i = 0; i < 16; i++) {
      const src = base[i % base.length];
      out.push({
        id: src.id,
        pos: i + 1,
        quality: src.quality || 3,
        count: src.count || 1,
        hot: !!src.hot,
        stars: src.stars || 0,
        opts: Array.isArray(src.opts) ? src.opts : [],
        bind: true,
      });
    }
    return out;
  }

  function writeEntry(w, e) {
    w.i32(e.id)
      .i32(e.pos || 0)
      .u8(e.quality || 1)
      .i16(e.count || 1)
      .u8(e.hot ? 1 : 0)
      .u8(e.stars || 0)
      .u8((e.opts || []).length);
    for (const o of e.opts || []) w.u8(o.type || 1).i32(o.val || 0);
    w.u8(e.bind !== false ? 1 : 0);
  }

  function sendItemsPacket(ws, boxId, mode, awards, hit) {
    const needed = [...awards, hit].filter(Boolean).map(x => ({ id: x.id }));
    inventory?.held?.(ws, needed);
    send(ws, S.Items, w => {
      w.u8(1).u8(mode).u8(awards.length);
      for (const a of awards) writeEntry(w, a);
      writeEntry(w, hit || { id: 0, pos: 0, quality: 1, count: 0 });
      w.i32(boxId);
    });
  }

  function consumeOneFromBag(r, itemId, preferredSlot = 0) {
    const slots = r.inventory?.slots || [];
    const it = (preferredSlot >= 100 && slots.find(x => x.slot === preferredSlot && x.id === itemId && x.count > 0)) ||
      slots.find(x => x.slot >= 100 && x.id === itemId && x.count > 0);
    if (!it) return false;
    it.count -= 1;
    r.inventory.slots = slots.filter(x => x.count > 0);
    return true;
  }

  function countInBag(r, itemId) {
    return (r.inventory?.slots || [])
      .filter(x => x.slot >= 100 && x.id === itemId)
      .reduce((sum, x) => sum + (x.count || 0), 0);
  }

  function grantEntry(r, hit) {
    if (hit.stars > 0 || (hit.opts && hit.opts.length > 0)) {
      const inst = {
        id: hit.id,
        count: hit.count || 1,
        ...(hit.stars > 0 ? { stars: Array(hit.stars).fill(1) } : {}),
        ...(hit.opts?.length ? { opts: hit.opts } : {}),
      };
      return inventory.receive(r, [inst]);
    }
    return inventory.grant(r, hit.id, hit.count || 1);
  }

  // --- Friend points & Gold Pinecones (S1304) ---
  function goldClaimableArray(s) {
    return (config.goldThresholds || []).map((row, idx) => {
      if (s.points >= row.points && !s.goldClaimed[idx]) return 1;
      return 0;
    });
  }

  function sendFriend(ws) {
    const s = init(ws.role);
    const arr = goldClaimableArray(s);
    send(ws, S.Friend, w => {
      w.i32(Math.min(1500, s.points)).u8(arr.length);
      for (const n of arr) w.i16(n);
    });
  }

  function stageBag(r) {
    return {
      ...r,
      inventory: r.inventory
        ? { ...r.inventory, slots: (r.inventory.slots || []).map(it => ({ ...it })) }
        : undefined,
    };
  }

  function claimGoldPinecones(ws) {
    const r = ws.role, s = init(r);
    const thresholds = config.goldThresholds || [];
    const toGive = [];
    thresholds.forEach((row, idx) => {
      if (s.points >= row.points && !s.goldClaimed[idx]) toGive.push({ idx, item: row.item });
    });
    if (!toGive.length) {
      notice(ws, 'Chưa có Thông Vàng mới đủ điểm hảo hữu để nhận.');
      sendFriend(ws);
      return;
    }
    const staged = stageBag(r);
    for (const g of toGive) {
      if (!inventory.grant(staged, g.item, 1)) {
        notice(ws, 'Túi đồ đã đầy, hãy dọn bớt trước khi nhận Thông Vàng!');
        return;
      }
    }
    r.inventory = staged.inventory;
    for (const g of toGive) s.goldClaimed[g.idx] = now();
    save();
    inventory.snapshot(ws);
    sendFriend(ws);
    notice(ws, `Sóc Báu tặng đại hiệp ${toGive.length} quả Thông Vàng quý hiếm! Hãy nhấp đúp Thông Vàng trong túi để đào bảo!`);
  }

  // --- Open / Roll / Receive for Pinecones & Rare Chests ---
  function handleOpen(ws, boxId) {
    const r = ws.role, s = init(r);
    if (!PINECONES.has(boxId) && !GOLD_PINECONES.has(boxId) && !LOCK_BOXES.has(boxId)) return;
    if (s.pending[boxId]) {
      const p = s.pending[boxId];
      sendItemsPacket(ws, boxId, 1, p.awards, p.hit);
      return;
    }
    if (LOCK_BOXES.has(boxId)) {
      const previewAwards = build16Awards(boxId);
      sendItemsPacket(ws, boxId, 0, previewAwards, previewAwards[0]);
      return;
    }
    // Pinecones & Gold Pinecones consume 1 item on C1108 ("Hiển thị bảo bối")
    if (!consumeOneFromBag(r, boxId)) {
      const d = defs.get(boxId);
      notice(ws, `Trong túi không còn ${d?.name || 'Quả Thông'} để đổi thưởng.`);
      return;
    }
    if (PINECONES.has(boxId)) {
      const gain = config.friendGain?.[String(boxId)] || 10;
      s.points = Math.min(1500, (s.points || 0) + gain);
    }
    const awards = build16Awards(boxId);
    const pickIdx = Math.min(awards.length - 1, Math.floor(random() * awards.length));
    const hit = awards[pickIdx];
    s.pending[boxId] = { awards, hit };
    save();
    inventory.snapshot(ws);
    sendItemsPacket(ws, boxId, 0, awards, hit);
    if (PINECONES.has(boxId)) sendFriend(ws);
  }

  function handleRoll(ws, boxId) {
    const r = ws.role, s = init(r);
    if (!LOCK_BOXES.has(boxId)) return;
    if (s.pending[boxId]) {
      send(ws, S.Roll, w => w.u8(0).i32(boxId).i32(s.pending[boxId].hit.pos));
      return;
    }
    if (!consumeOneFromBag(r, boxId)) {
      const d = defs.get(boxId);
      notice(ws, `Trong túi không còn ${d?.name || 'Rương Báu'} để mở.`);
      send(ws, S.Clear, w => w.i32(boxId));
      return;
    }
    const awards = build16Awards(boxId);
    const pickIdx = Math.min(awards.length - 1, Math.floor(random() * awards.length));
    const hit = awards[pickIdx];
    s.pending[boxId] = { awards, hit };
    save();
    inventory.snapshot(ws);
    // Refresh board with exact awards & hit, then trigger spin animation S1301!
    sendItemsPacket(ws, boxId, 2, awards, hit);
    send(ws, S.Roll, w => w.u8(1).i32(boxId).i32(hit.pos));
  }

  function handleReceive(ws, boxId) {
    const r = ws.role, s = init(r);
    const pend = s.pending[boxId];
    if (!pend || !pend.hit) {
      send(ws, S.Clear, w => w.i32(boxId));
      return;
    }
    if (!grantEntry(r, pend.hit)) {
      notice(ws, 'Túi đồ không đủ chỗ trống, hãy dọn túi rồi nhận lại bảo vật!');
      return;
    }
    delete s.pending[boxId];
    save();
    inventory.snapshot(ws);
    onChange(ws);
    const d = defs.get(pend.hit.id);
    const boxDef = defs.get(boxId);
    notice(ws, `Nhận bảo vật thành công: +${pend.hit.count} ${d?.name || pend.hit.id}!`);
    if (pend.hit.hot) {
      broadcast(`【Tầm Bảo Giang Hồ】Đại hiệp [${r.name}] mở [${boxDef?.name || 'Bảo Rương'}] may mắn đoạt được cực phẩm [${d?.name || pend.hit.id}] ×${pend.hit.count}!`);
    }
    send(ws, S.Clear, w => w.i32(boxId));
    if (PINECONES.has(boxId) || GOLD_PINECONES.has(boxId)) {
      send(ws, S.Next, w => w.i32(boxId));
    } else if (LOCK_BOXES.has(boxId) && countInBag(r, boxId) > 0) {
      const previewAwards = build16Awards(boxId);
      sendItemsPacket(ws, boxId, 0, previewAwards, previewAwards[0]);
    }
  }

  function handleMissed(ws, boxId) {
    const s = init(ws.role);
    const pend = s.pending[boxId];
    if (pend) sendItemsPacket(ws, boxId, 1, pend.awards, pend.hit);
  }

  function handleCheck(ws) {
    const s = init(ws.role);
    const firstBox = Object.keys(s.pending).map(Number).find(id => s.pending[id]?.hit);
    if (firstBox) send(ws, S.Lead, w => w.i32(firstBox));
  }

  // --- Túi Quà Cấp Độ Tân Thủ (7100..7119) ---
  function handleTakePack(ws, boxId, slot) {
    const r = ws.role;
    const spec = levelPackSpec(boxId);
    if (!spec) return;
    if ((r.level || 1) < spec.level) {
      notice(ws, `Cần đạt cấp ${spec.level} mới có thể mở Túi Quà này.`);
      return;
    }
    const staged = stageBag(r);
    if (!consumeOneFromBag(staged, boxId, slot)) {
      notice(ws, 'Không tìm thấy Túi Quà Cấp Độ trong túi.');
      return;
    }
    for (const it of spec.items) {
      if (!inventory.grant(staged, it.id, it.count)) {
        notice(ws, 'Túi đồ cần thêm ô trống để nhận trọn bộ quà thăng cấp!');
        return;
      }
    }
    r.inventory = staged.inventory;
    if (Number.isSafeInteger((r.copper || 0) + spec.copper)) r.copper = (r.copper || 0) + spec.copper;
    r.wallet ||= { gold: 0, locked: 0 };
    r.wallet.locked = (r.wallet.locked || 0) + spec.locked;
    save();
    inventory.snapshot(ws);
    onChange(ws);
    notice(ws, `Mở Túi Quà Cấp ${spec.level}: +${spec.copper.toLocaleString('vi-VN')} đồng, +${spec.locked} TPoint khóa và quà tiếp sức!`);
  }

  // --- Hòm Quà Tự Chọn (C1119) ---
  function handleChoose(ws, boxId, slot, pickIndex) {
    const r = ws.role;
    const choices = config.choiceBoxes?.[String(boxId)];
    if (!choices || pickIndex < 0 || pickIndex >= choices.length) {
      notice(ws, 'Lựa chọn vật phẩm không hợp lệ.');
      return;
    }
    const chosen = choices[pickIndex];
    const staged = stageBag(r);
    if (!consumeOneFromBag(staged, boxId, slot)) {
      notice(ws, 'Không tìm thấy Hòm Tự Chọn trong túi.');
      return;
    }
    if (!inventory.grant(staged, chosen.id, chosen.count)) {
      notice(ws, 'Túi đồ đã đầy, không thể nhận vật phẩm đã chọn.');
      return;
    }
    r.inventory = staged.inventory;
    save();
    inventory.snapshot(ws);
    onChange(ws);
    const d = defs.get(chosen.id);
    notice(ws, `Đã chọn nhận: +${chosen.count} ${d?.name || chosen.id}!`);
  }

  // --- Thiên Chùy Bách Luyện (3003..3006) ---
  const weaponTable = require('../../../resolved-data/client-data/weapon.json');
  const WEAPON_PANEL_ITEMS = new Set([...(weaponTable.bow || []), ...(weaponTable.dongxiao || [])].map(row => row.itemId));
  const MAX_HAMMER_OPT_VAL = 50000;
  const wearableGear = d => !!d && d.kind === 2 && d.position >= 1 && d.position < 21 && !WEAPON_PANEL_ITEMS.has(d.id);
  const litStarCount = it => (Array.isArray(it?.stars) ? it.stars.filter(s => s > 0).length : 0);

  function inspectHammerTarget(r, slot, itemId, op, hammerId) {
    const hSpec = config.hammers?.[String(hammerId)];
    if (!hSpec || slot < 100) return null;
    const it = (r.inventory?.slots || []).find(x => x.slot === slot && x.id === itemId);
    const d = defs.get(itemId);
    if (!it || !wearableGear(d)) return null;
    const curStars = litStarCount(it);
    if (op === 0 && curStars >= 10) return { rate: 0, reason: 'Trang bị này đã đạt tối đa 10 sao cường hóa!' };
    if (op !== 0 && Array.isArray(it.opts) && it.opts.length > 0 && it.opts.every(o => (o.val || 0) >= MAX_HAMMER_OPT_VAL)) {
      return { rate: 0, reason: 'Thuộc tính phụ của trang bị này đã đạt cực hạn tôi luyện!' };
    }
    return { rate: hSpec.rate, it, d, hSpec };
  }

  function handleHammerPreview(ws, slot, itemId, op, hammerId) {
    const check = inspectHammerTarget(ws.role, slot, itemId, op, hammerId);
    if (!check || check.rate <= 0) {
      if (check?.reason) notice(ws, check.reason);
      send(ws, S.HammerPreview, w => w.i16(0).str(''));
      return;
    }
    send(ws, S.HammerPreview, w => w.i16(check.rate).str(''));
  }

  function handleHammerForge(ws, slot, itemId, op, hammerId) {
    const r = ws.role;
    const check = inspectHammerTarget(r, slot, itemId, op, hammerId);
    if (!check || check.rate <= 0 || !consumeOneFromBag(r, hammerId)) {
      notice(ws, check?.reason || 'Không đủ búa rèn hoặc trang bị không hợp lệ.');
      send(ws, S.HammerResult, w => w.u8(0));
      return;
    }
    const win = random() * 100 < check.rate;
    if (win) {
      const it = check.it;
      if (op === 0) {
        const curStars = litStarCount(it);
        const nextStars = Math.min(10, curStars + Math.max(1, check.hSpec.starAdd || 1));
        it.stars = Array(nextStars).fill(1);
        notice(ws, `【Thiên Chùy Bách Luyện】Rèn thành công! [${check.d.name}] tăng lên ${nextStars} sao!`);
      } else {
        const boost = 1 + (check.hSpec.optBoost || 20) / 100;
        if (Array.isArray(it.opts) && it.opts.length > 0) {
          it.opts = it.opts.map(o => ({
            type: o.type || 1,
            val: Math.min(MAX_HAMMER_OPT_VAL, Math.max((o.val || 10) + 5, Math.round((o.val || 10) * boost))),
          }));
        } else {
          const tierMult = Math.max(1, (hammerId - 3002) || 1);
          it.opts = [{ type: 1, val: 25 * tierMult }, { type: 5, val: 120 * tierMult }];
        }
        notice(ws, `【Thiên Chùy Bách Luyện】Tôi luyện thành công! Thuộc tính phụ của [${check.d.name}] tăng mạnh!`);
      }
    } else {
      notice(ws, '【Thiên Chùy Bách Luyện】Lần đập búa này chưa thành công, trang bị vẫn giữ nguyên.');
    }
    save();
    inventory.snapshot(ws);
    send(ws, S.HammerResult, w => {
      w.u8(1).u8(win ? 1 : 0);
      if (win) w.i16(slot);
    });
  }

  // --- Hooked into inventory.cjs `useMount(ws, item)` when player double-clicks item in bag ---
  function use(ws, item) {
    if (!ws?.ready || !ws.role || !item) return false;
    const id = item.id;
    // Pinecones & Hammers open their interactive panels without consuming on double-click!
    if (PINECONES.has(id) || HAMMERS.has(id)) {
      inventory.held?.(ws, [{ id }]);
      send(ws, S.OpenPanel, w => w.i32(id));
      if (PINECONES.has(id)) sendFriend(ws);
      return true;
    }
    if (GOLD_PINECONES.has(id)) {
      inventory.held?.(ws, [{ id }]);
      send(ws, S.OpenGold, w => w.i32(id));
      return true;
    }
    if (LOCK_BOXES.has(id)) {
      const s = init(ws.role);
      if (s.pending[id]) {
        sendItemsPacket(ws, id, 1, s.pending[id].awards, s.pending[id].hit);
      } else {
        const awards = build16Awards(id);
        sendItemsPacket(ws, id, 0, awards, awards[0]);
      }
      return true;
    }
    const pack = levelPackSpec(id);
    if (pack) {
      inventory.held?.(ws, pack.items.map(x => ({ id: x.id })));
      send(ws, S.LevelPack, w => {
        w.i32(pack.box).i16(item.slot).i16(pack.level).i32(pack.copper).i32(pack.locked).u8(pack.items.length);
        for (const it of pack.items) w.i32(it.id).i32(it.count).u8(it.quality || 3).u8(it.bind ? 1 : 0);
      });
      return true;
    }
    const choices = config.choiceBoxes?.[String(id)];
    if (choices) {
      inventory.held?.(ws, [{ id }, ...choices.map(x => ({ id: x.id }))]);
      send(ws, S.ChoiceBox, w => {
        w.i32(id).i16(item.slot).u8(choices.length);
        for (const c of choices) w.i32(c.id).i32(c.count).u8(1);
      });
      return true;
    }
    if (id === HONG_BAO_EVENT) {
      item.count -= 1;
      const r = ws.role;
      const copper = 150000;
      const locked = 200;
      const topupPts = 100;
      if (Number.isSafeInteger((r.copper || 0) + copper)) r.copper = (r.copper || 0) + copper;
      r.wallet ||= { gold: 0, locked: 0 };
      r.wallet.locked = (r.wallet.locked || 0) + locked;
      onTopupBonus(ws, topupPts, 'Mở Đại Hồng Bao Sự Kiện');
      save();
      onChange(ws);
      notice(ws, `Mở Đại Hồng Bao (Event): +${copper.toLocaleString('vi-VN')} đồng, +${locked} TPoint khóa, +${topupPts} TPoint tính mốc sự kiện Nạp!`);
      return true;
    }
    return false;
  }

  function login(ws) {
    if (!ws?.role) return;
    init(ws.role);
    handleCheck(ws);
  }

  function handle(ws, id, b) {
    if (!Object.values(C).includes(id)) return false;
    if (!ws.ready || !ws.role) return true;
    switch (id) {
      case C.Open:
        if (b.length !== 4) throw Error('twitchgift length');
        handleOpen(ws, b.readInt32BE(0));
        return true;
      case C.Roll:
        if (b.length !== 4) throw Error('twitchgift length');
        handleRoll(ws, b.readInt32BE(0));
        return true;
      case C.Receive:
        if (b.length !== 5) throw Error('twitchgift length');
        handleReceive(ws, b.readInt32BE(0));
        return true;
      case C.Missed:
        if (b.length !== 4) throw Error('twitchgift length');
        handleMissed(ws, b.readInt32BE(0));
        return true;
      case C.Check:
        handleCheck(ws);
        return true;
      case C.Friend:
        sendFriend(ws);
        return true;
      case C.ClaimGold:
        claimGoldPinecones(ws);
        return true;
      case C.TakePack:
        if (b.length !== 6) throw Error('twitchgift length');
        handleTakePack(ws, b.readInt32BE(0), b.readInt16BE(4));
        return true;
      case C.HammerOpen:
        if (b.length !== 4) throw Error('twitchgift length');
        send(ws, S.HammerStatus, w => w.u8(HAMMERS.has(b.readInt32BE(0)) ? 1 : 0));
        return true;
      case C.HammerPreview:
        if (b.length !== 11) throw Error('twitchgift length');
        handleHammerPreview(ws, b.readInt16BE(0), b.readInt32BE(2), b.readUInt8(6), b.readInt32BE(7));
        return true;
      case C.HammerForge:
        if (b.length !== 11) throw Error('twitchgift length');
        handleHammerForge(ws, b.readInt16BE(0), b.readInt32BE(2), b.readUInt8(6), b.readInt32BE(7));
        return true;
      case C.Choose:
        if (b.length !== 7) throw Error('twitchgift length');
        handleChoose(ws, b.readInt32BE(0), b.readInt16BE(4), b.readUInt8(6));
        return true;
      default:
        return false;
    }
  }

  return { init, login, handle, use, sendFriend, C, S };
};

module.exports.packets = {
  sizes: {
    1108: 4,
    1109: 4,
    1110: 5,
    1111: 4,
    1112: 0,
    1113: 0,
    1114: 0,
    1115: 6,
    1116: 4,
    1117: 11,
    1118: 11,
    1119: 7,
  },
};
module.exports.C = C;
module.exports.S = S;
