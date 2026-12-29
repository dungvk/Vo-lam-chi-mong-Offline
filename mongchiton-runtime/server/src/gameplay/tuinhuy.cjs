// Minigame Túi Như Ý / Càn Khôn Túi Bát Quái & Hỗn Độn Chi Khí (build 7c1bebf98598, main.js `tuinhuy`, chunk-J6NVVHPN.js).
// Hỗ trợ cả 2 chế độ gốc của VNG:
//   - Chế độ Thường (mode = 3): tốn 1 Đá Huyền Hoàng mở bàn 8 thẻ Bát Quái, lật tối đa 4 lượt (1/2/4/8 đá), đủ 4 lượt tặng Rút Thưởng Miễn Phí 24 thẻ!
//   - Chế độ Càn Khôn Nhất Trịch (mode = 4): tốn 15 Đá Huyền Hoàng mở cả 4 lượt, xong được quyền Nhận cả 4 bảo vật hoặc Hoàn trả 5 Đá Huyền Hoàng + Rút Thưởng Miễn Phí!
//   - Tích đầy 100% Hỗn Độn Chi Khí kích hoạt Rút Phần Thưởng Siêu Cấp 24 thẻ miễn phí!
//
// Opcodes:
//   C 1143 Start (i32 goods, u8 mode, u8 isRefresh)  -> S 1315 Board
//   C 1144 Flip  (i32 goods, u8 mode, u8 cardIndex)  -> S 1316 Flip
//   C 1145 Rest  (i32 goods, u8 mode)                -> S 1317 Rest
//   C 1146 Draw  (i32 goods, u8 kind)                -> S 1318 Draw (23 thẻ + 1 thẻ trúng)
//   C 1147 Claim (i32 goods, u8 mode, u8 giveUp)     -> S 1319 Claimed
//   S 1314 Select (i32 goods)                        -> mở hộp thoại chọn chế độ khi nhấp đúp Túi Như Ý (7011 / 7012)

const C = Object.freeze({
  Start: 1143,
  Flip: 1144,
  Rest: 1145,
  Draw: 1146,
  Claim: 1147,
});

const S = Object.freeze({
  Select: 1314,
  Board: 1315,
  Flip: 1316,
  Rest: 1317,
  Draw: 1318,
  Claimed: 1319,
  Unclaimed: 1320,
});

const STONE_ID = 9150; // Đá Huyền Hoàng
const BAG_IDS = new Set([7011, 7012, 9256]);
const MODE_NORMAL = 3;
const MODE_ALLIN = 4;
const FLIP_COSTS = [0, 2, 4, 8]; // lượt 1 miễn phí (đã thu 1 đá lúc mở bàn), lượt 2..4 cần 2/4/8 đá

const BOARD_POOL = [
  { id: 1213, count: 4, quality: 3, hot: false },
  { id: 9102, count: 3, quality: 3, hot: false },
  { id: 1010, count: 10, quality: 2, hot: false },
  { id: 1009, count: 10, quality: 2, hot: false },
  { id: 1011, count: 8, quality: 3, hot: false },
  { id: 9298, count: 8, quality: 3, hot: false },
  { id: 9318, count: 8, quality: 3, hot: false },
  { id: 9120, count: 5, quality: 4, hot: true },
  { id: 1215, count: 3, quality: 4, hot: true },
  { id: 2042, count: 3, quality: 4, hot: true },
  { id: 9408, count: 3, quality: 4, hot: true },
  { id: 3006, count: 2, quality: 4, hot: true },
];

const SUPER_POOL = [
  { id: 1215, count: 6, quality: 4, hot: true },
  { id: 9736, count: 1, quality: 4, hot: true },
  { id: 9393, count: 4, quality: 4, hot: true },
  { id: 2042, count: 6, quality: 4, hot: true },
  { id: 9408, count: 6, quality: 4, hot: true },
  { id: 9494, count: 4, quality: 4, hot: true },
  { id: 9120, count: 8, quality: 4, hot: true },
  { id: 1307, count: 8, quality: 4, hot: true },
];

module.exports = function createTuiNhuY({
  send,
  save = () => {},
  inventory,
  broadcast = () => {},
  itemDefs = require('./inventory.cjs').itemDefinitions,
  random = () => Math.random(),
} = {}) {
  const defs = new Map(itemDefs.map(d => [d.id, d]));
  const notice = (ws, text) => send(ws, 112, w => w.u8(1).str(text));

  function init(r) {
    const s = (r.tuiNhuY ||= { hunDun: 0, round: null, bonusDraws: [] });
    s.hunDun = Math.max(0, Math.min(100, Number(s.hunDun) || 0));
    s.bonusDraws ||= [];
    return s;
  }

  function countOf(r, itemId) {
    return (r.inventory?.slots || [])
      .filter(x => x.slot >= 100 && x.id === itemId)
      .reduce((sum, x) => sum + (x.count || 0), 0);
  }

  function consume(r, itemId, qty) {
    if (qty <= 0) return true;
    if (countOf(r, itemId) < qty) return false;
    let left = qty;
    for (const it of r.inventory.slots) {
      if (it.slot >= 100 && it.id === itemId && left > 0) {
        const take = Math.min(it.count, left);
        it.count -= take;
        left -= take;
      }
    }
    r.inventory.slots = r.inventory.slots.filter(x => x.count > 0);
    return true;
  }

  function roll8Cards(goodsId) {
    const mult = goodsId === 7012 ? 2 : 1; // Túi Như Ý (Lớn) nhân đôi số lượng phần thưởng!
    const pool = [...BOARD_POOL];
    const picked = [];
    for (let i = 0; i < 8; i++) {
      const idx = Math.floor(random() * pool.length);
      const base = pool.splice(idx, 1)[0] || BOARD_POOL[i % BOARD_POOL.length];
      picked.push({
        id: base.id,
        count: base.count * mult,
        quality: base.quality,
        hot: !!base.hot,
        stars: 0,
        opts: [],
      });
    }
    return picked;
  }

  function hotLabel(cards) {
    return cards
      .filter(c => c.hot)
      .slice(0, 4)
      .map(c => defs.get(c.id)?.name || `#${c.id}`)
      .join(';');
  }

  function writeCard(w, c) {
    w.i32(c.id)
      .i16(c.count || 1)
      .u8(c.quality || 3)
      .u8(c.hot ? 1 : 0)
      .i32(0)
      .u8(1)
      .u8(c.stars || 0)
      .u8((c.opts || []).length);
    for (const o of c.opts || []) w.u8(o.type || 1).i32(o.val || 0);
  }

  function writeCardList(w, list) {
    w.u8(list.length);
    for (const c of list) writeCard(w, c);
  }

  function sendBoard(ws, s, started = false) {
    const rd = s.round;
    if (!rd) return;
    inventory?.held?.(ws, rd.cards.map(c => ({ id: c.id })));
    send(ws, S.Board, w => {
      w.i32(rd.goods).u8(rd.mode);
      writeCardList(w, rd.cards);
      w.u8(s.hunDun).str(hotLabel(rd.cards)).u8(rd.refresh).u8(started ? 1 : 0);
    });
  }

  function handleStart(ws, goodsId, mode, isRefresh) {
    const r = ws.role, s = init(r);
    const validMode = mode === MODE_ALLIN ? MODE_ALLIN : MODE_NORMAL;
    if (isRefresh === 1) {
      if (!s.round || s.round.flips > 0 || s.round.refresh <= 0) {
        notice(ws, 'Không còn lượt làm mới miễn phí cho ván này.');
        return;
      }
      s.round.refresh -= 1;
      s.round.cards = roll8Cards(s.round.goods);
      save();
      sendBoard(ws, s, false);
      return;
    }
    const bagId = BAG_IDS.has(goodsId) ? goodsId : 7011;
    const stoneNeed = validMode === MODE_ALLIN ? 15 : 1;
    if (countOf(r, bagId) < 1) {
      notice(ws, `Không đủ ${defs.get(bagId)?.name || 'Túi Như Ý'} trong túi đồ.`);
      return;
    }
    if (countOf(r, STONE_ID) < stoneNeed) {
      notice(ws, `Cần ${stoneNeed} Đá Huyền Hoàng để khởi động chế độ này.`);
      return;
    }
    consume(r, bagId, 1);
    consume(r, STONE_ID, stoneNeed);
    s.round = {
      goods: bagId,
      mode: validMode,
      cards: roll8Cards(bagId),
      flippedIdx: [],
      picked: [],
      flips: 0,
      refresh: 3,
      claimed: false,
    };
    save();
    inventory.snapshot(ws);
    sendBoard(ws, s, false);
  }

  function handleFlip(ws, _goodsId, _mode, cardIndex) {
    const r = ws.role, s = init(r);
    const rd = s.round;
    if (!rd || rd.flips >= 4 || cardIndex < 0 || cardIndex >= 8 || rd.flippedIdx.includes(cardIndex)) return;
    const extraStone = rd.mode === MODE_NORMAL ? (FLIP_COSTS[rd.flips] || 0) : 0;
    if (extraStone > 0 && countOf(r, STONE_ID) < extraStone) {
      notice(ws, `Cần ${extraStone} Đá Huyền Hoàng để lật thẻ Bát Quái thứ ${rd.flips + 1}.`);
      return;
    }
    const item = rd.cards[cardIndex];
    if (rd.mode === MODE_NORMAL) {
      if (!inventory.grant(r, item.id, item.count)) {
        notice(ws, 'Túi đồ đã đầy, hãy dọn túi trước khi lật thẻ tiếp theo!');
        return;
      }
    }
    if (extraStone > 0) consume(r, STONE_ID, extraStone);
    rd.flippedIdx.push(cardIndex);
    rd.picked.push(item);
    rd.flips += 1;
    s.hunDun = Math.min(100, s.hunDun + 25);

    let triggerSuper = false;
    if (s.hunDun >= 100) {
      triggerSuper = true;
      s.hunDun = 0;
      s.bonusDraws.push(3);
    }

    let nextCost = 0;
    if (rd.mode === MODE_NORMAL) {
      if (rd.flips < 4) nextCost = FLIP_COSTS[rd.flips];
      else {
        nextCost = -1; // kích hoạt Rút Thưởng Miễn Phí 24 thẻ!
        s.bonusDraws.push(1);
        rd.claimed = true;
      }
    }
    save();
    inventory.snapshot(ws);
    send(ws, S.Flip, w => {
      w.i32(rd.goods).u8(rd.mode).u8(cardIndex);
      writeCard(w, item);
      w.u8(s.hunDun).u8(rd.flips).i16(nextCost).u8(triggerSuper ? 1 : 0);
    });
  }

  function handleRest(ws) {
    const s = init(ws.role);
    const rd = s.round;
    if (!rd) return;
    const rest = rd.cards.filter((_, idx) => !rd.flippedIdx.includes(idx));
    send(ws, S.Rest, w => {
      w.i32(rd.goods).u8(rd.mode);
      writeCardList(w, rest);
      w.u8(s.hunDun);
    });
  }

  function handleClaim(ws, _goodsId, _mode, giveUp) {
    const r = ws.role, s = init(r);
    const rd = s.round;
    if (!rd || rd.claimed) {
      send(ws, S.Claimed, w => w.i32(rd?.goods || 7011).u8(0).u8(0).u8(0));
      return;
    }
    if (giveUp === 1 && rd.mode === MODE_ALLIN) {
      if (!inventory.grant(r, STONE_ID, 5)) {
        notice(ws, 'Túi đồ đã đầy, không thể nhận hoàn trả 5 Đá Huyền Hoàng.');
        return;
      }
      notice(ws, 'Đã bỏ phần thưởng ván này và nhận lại 5 Đá Huyền Hoàng!');
    } else if (rd.mode === MODE_ALLIN) {
      const staged = {
        ...r,
        inventory: r.inventory
          ? { ...r.inventory, slots: (r.inventory.slots || []).map(it => ({ ...it })) }
          : undefined,
      };
      for (const it of rd.picked) {
        if (!inventory.grant(staged, it.id, it.count)) {
          notice(ws, 'Túi đồ cần đủ chỗ trống để nhận cả 4 bảo vật Càn Khôn Nhất Trịch!');
          return;
        }
      }
      r.inventory = staged.inventory;
      notice(ws, 'Nhận trọn bộ 4 bảo vật Càn Khôn Nhất Trịch thành công!');
    }
    rd.claimed = true;
    let drawCode = 0;
    if (rd.mode === MODE_ALLIN) {
      s.bonusDraws.push(2);
      drawCode = 254; // -2 signed -> mở bảng Rút Thưởng Miễn Phí 24 thẻ!
    }
    save();
    inventory.snapshot(ws);
    send(ws, S.Claimed, w => w.i32(rd.goods).u8(rd.mode).u8(0).u8(drawCode));
  }

  function handleDraw(ws, goodsId, kind) {
    const r = ws.role, s = init(r);
    const pool = kind === 3 ? SUPER_POOL : BOARD_POOL;
    const mult = goodsId === 7012 ? 2 : 1;
    const list23 = [];
    for (let i = 0; i < 23; i++) {
      const src = pool[i % pool.length];
      list23.push({ id: src.id, count: src.count * mult, quality: src.quality, hot: !!src.hot, stars: 0, opts: [] });
    }
    const winSrc = pool[Math.floor(random() * pool.length)];
    const won = { id: winSrc.id, count: winSrc.count * mult, quality: winSrc.quality, hot: !!winSrc.hot, stars: 0, opts: [] };
    if (!inventory.grant(r, won.id, won.count)) {
      notice(ws, 'Túi đồ đã đầy, hãy dọn túi trước khi rút thưởng miễn phí!');
      return;
    }
    const idx = s.bonusDraws.indexOf(kind);
    if (idx >= 0) s.bonusDraws.splice(idx, 1);
    save();
    inventory.snapshot(ws);
    inventory.held?.(ws, [...list23, won].map(c => ({ id: c.id })));
    const d = defs.get(won.id);
    notice(ws, `【Túi Như Ý】Rút thưởng miễn phí trúng: +${won.count} ${d?.name || won.id}!`);
    if (kind === 3 || won.hot) {
      broadcast(`【Càn Khôn Như Ý】Đại hiệp [${r.name}] rút thưởng Bát Quái đoạt được cực phẩm [${d?.name || won.id}] ×${won.count}!`);
    }
    send(ws, S.Draw, w => {
      w.i32(goodsId || 7011).u8(kind);
      writeCardList(w, list23);
      writeCard(w, won);
    });
  }

  function use(ws, item) {
    if (!ws?.ready || !ws.role || !item || !BAG_IDS.has(item.id)) return false;
    inventory.held?.(ws, [{ id: item.id }, { id: STONE_ID }]);
    send(ws, S.Select, w => w.i32(item.id));
    return true;
  }

  function handle(ws, id, b) {
    if (!Object.values(C).includes(id)) return false;
    if (!ws.ready || !ws.role) return true;
    switch (id) {
      case C.Start:
        if (b.length !== 6) throw Error('tuinhuy length');
        handleStart(ws, b.readInt32BE(0), b.readUInt8(4), b.readUInt8(5));
        return true;
      case C.Flip:
        if (b.length !== 6) throw Error('tuinhuy length');
        handleFlip(ws, b.readInt32BE(0), b.readUInt8(4), b.readUInt8(5));
        return true;
      case C.Rest:
        if (b.length !== 5) throw Error('tuinhuy length');
        handleRest(ws);
        return true;
      case C.Draw:
        if (b.length !== 5) throw Error('tuinhuy length');
        handleDraw(ws, b.readInt32BE(0), b.readUInt8(4));
        return true;
      case C.Claim:
        if (b.length !== 6) throw Error('tuinhuy length');
        handleClaim(ws, b.readInt32BE(0), b.readUInt8(4), b.readUInt8(5));
        return true;
      default:
        return false;
    }
  }

  return { init, use, handle, C, S };
};

module.exports.packets = {
  sizes: {
    1143: 6,
    1144: 6,
    1145: 5,
    1146: 5,
    1147: 6,
  },
};
module.exports.C = C;
module.exports.S = S;
