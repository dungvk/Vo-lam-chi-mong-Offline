// Lễ Hội Tết Nguyên Đán: Nồi Bánh Chưng (main.js `tet`, C 2880 -> S 2890 / S 2891)
// & Chúc Phúc Năm Mới Nhận Lì Xì (main.js `tetdinhmui`, C 2920 -> S 2925).
//
// Tích hợp trực tiếp tại Sứ Giả Hoạt Động (NPC 1727, Tương Dương 71:71):
//   - Func 1042: "Nồi Bánh Chưng Tết" -> mở giao diện nấu bánh 3 công thức (Đại Hồng Bao, Túi Như Ý Lớn, Rương Tử Kim)
//   - Func 1174: "Chúc Phúc Năm Mới"  -> nhập lời chúc phát chữ chạy vàng toàn máy chủ + nhận Lì Xì Đầu Năm mỗi ngày!

const C = Object.freeze({
  Cake: 2880,
  Wish: 2920,
});

const S = Object.freeze({
  CakeInfo: 2890,
  CakeState: 2891,
  WishPrompt: 2925,
});

const COOK_SECONDS = 2;
const COUNTS = [1, 5, 10];
const RECIPES = [
  {
    // Công thức 1: Đại Hồng Bao (Event) (+150k đồng, +200 TP khóa, +100 TP nạp sự kiện khi mở!)
    item: 7006,
    need: [
      { item: 9298, count: 1 }, // Nguyên liệu cao cấp (nhận từ Điểm danh / Hộp quà online / Năng động)
      { item: 9318, count: 1 }, // Đĩnh Sắt
    ],
  },
  {
    // Công thức 2: Túi Như Ý (Lớn)
    item: 7012,
    need: [
      { item: 9298, count: 2 },
      { item: 9318, count: 2 },
      { item: 1010, count: 2 }, // Kinh Mạch Đồng Nhân
    ],
  },
  {
    // Công thức 3: Rương Tử Kim
    item: 9221,
    need: [
      { item: 9298, count: 3 },
      { item: 9318, count: 3 },
      { item: 1011, count: 2 }, // Đá May Mắn
    ],
  },
];

const pad2 = n => String(n).padStart(2, '0');
function dayKey(t) {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

module.exports = function createTetEvents({
  send,
  save = () => {},
  inventory,
  deliverMail = null,
  onTopupBonus = () => {},
  onChange = () => {},
  broadcast = () => {},
  itemDefs = require('./inventory.cjs').itemDefinitions,
  now = () => Date.now(),
  enabledByDefault = true,
} = {}) {
  const defs = new Map(itemDefs.map(d => [d.id, d]));
  let enabled = enabledByDefault;
  const notice = (ws, text) => send(ws, 112, w => w.u8(1).str(text));

  function countOf(r, itemId) {
    return (r.inventory?.slots || [])
      .filter(x => x.slot >= 100 && x.id === itemId)
      .reduce((sum, x) => sum + (x.count || 0), 0);
  }

  function consume(r, itemId, qty) {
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

  function sendCakeInfo(ws) {
    const allIds = RECIPES.flatMap(r => [r.item, ...r.need.map(n => n.item)]);
    inventory?.held?.(ws, allIds.map(id => ({ id })));
    send(ws, S.CakeInfo, w => {
      w.u8(enabled ? 1 : 0).u16(COOK_SECONDS).u8(COUNTS.length);
      for (const c of COUNTS) w.i16(c);
      w.u8(RECIPES.length);
      for (const rec of RECIPES) {
        w.i32(rec.item).u8(rec.need.length);
        for (const n of rec.need) w.i32(n.item).i16(n.count);
      }
    });
  }

  function startCook(ws, recipeIdx, count) {
    if (!enabled) {
      notice(ws, 'Sự kiện Nồi Bánh Chưng hiện đang tạm đóng.');
      send(ws, S.CakeState, w => w.u8(0).u16(0).i32(0).i16(0));
      return;
    }
    const rec = RECIPES[recipeIdx];
    if (!rec || !COUNTS.includes(count)) {
      notice(ws, 'Công thức hoặc số lượng nấu không hợp lệ.');
      send(ws, S.CakeState, w => w.u8(0).u16(0).i32(0).i16(0));
      return;
    }
    const r = ws.role;
    for (const n of rec.need) {
      if (countOf(r, n.item) < n.count * count) {
        const d = defs.get(n.item);
        notice(ws, `Chưa đủ nguyên liệu: cần ${n.count * count} ${d?.name || n.item}.`);
        send(ws, S.CakeState, w => w.u8(0).u16(0).i32(rec.item).i16(count));
        return;
      }
    }
    ws._tetCook = { recipeIdx, count };
    send(ws, S.CakeState, w => w.u8(1).u16(COOK_SECONDS).i32(rec.item).i16(count));
  }

  function stageBag(r) {
    return {
      ...r,
      inventory: r.inventory
        ? { ...r.inventory, slots: (r.inventory.slots || []).map(it => ({ ...it })) }
        : undefined,
    };
  }

  function finishCook(ws) {
    const job = ws._tetCook;
    delete ws._tetCook;
    if (!job || !enabled) {
      send(ws, S.CakeState, w => w.u8(0).u16(0).i32(0).i16(0));
      return;
    }
    const rec = RECIPES[job.recipeIdx];
    if (!rec) return;
    const r = ws.role;
    const staged = stageBag(r);
    for (const n of rec.need) {
      if (!consume(staged, n.item, n.count * job.count)) {
        notice(ws, 'Nguyên liệu trong túi đã thay đổi, nấu thất bại.');
        send(ws, S.CakeState, w => w.u8(0).u16(0).i32(rec.item).i16(job.count));
        return;
      }
    }
    if (!inventory.grant(staged, rec.item, job.count)) {
      notice(ws, 'Túi đồ đã đầy, hãy dọn túi trước khi vớt bánh ra!');
      send(ws, S.CakeState, w => w.u8(0).u16(0).i32(rec.item).i16(job.count));
      return;
    }
    r.inventory = staged.inventory;
    save();
    inventory.snapshot(ws);
    const d = defs.get(rec.item);
    notice(ws, `【Nồi Bánh Chưng Tết】Chế tạo thành công: +${job.count} ${d?.name || rec.item}!`);
    if (job.count >= 5) {
      broadcast(`【Hội Bánh Chưng Tết】Đại hiệp [${r.name}] vừa vớt mẻ bánh đầu xuân nhận được [${d?.name || rec.item}] ×${job.count}!`);
    }
    send(ws, S.CakeState, w => w.u8(2).u16(0).i32(rec.item).i16(job.count));
  }

  function handleWish(ws, op, rawWish, t = now()) {
    if (op === 1 || op === 2) {
      send(ws, S.WishPrompt, w => w.u16(80));
      return;
    }
    if (op !== 3) return;
    const wish = String(rawWish || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!wish) {
      notice(ws, 'Lời chúc phúc không thể để trống!');
      return;
    }
    const r = ws.role;
    r.tetEvents ||= { wishDay: '', totalWishes: 0 };
    broadcast(`【Chúc Phúc Tân Xuân】Đại hiệp [${r.name}] chúc toàn máy chủ: "${wish}"`);
    const dk = dayKey(t);
    if (r.tetEvents.wishDay !== dk) {
      r.tetEvents.wishDay = dk;
      r.tetEvents.totalWishes = (r.tetEvents.totalWishes || 0) + 1;
      const copper = 100000;
      const locked = 200;
      if (Number.isSafeInteger((r.copper || 0) + copper)) r.copper = (r.copper || 0) + copper;
      r.wallet ||= { gold: 0, locked: 0 };
      r.wallet.locked = (r.wallet.locked || 0) + locked;
      inventory.held?.(ws, [{ id: 7006 }]);
      const bagged = inventory.grant(r, 7006, 1); // tặng thêm 1 Đại Hồng Bao (Event)
      if (!bagged && deliverMail) {
        deliverMail(r, {
          from: 'Sứ Giả Tân Xuân',
          title: 'Lì Xì Chúc Phúc Đầu Năm',
          body: 'Túi đồ của đại hiệp đã đầy, Sứ Giả gửi Đại Hồng Bao (Event) vào Phi Cáp Truyền Thư!',
          items: [{ id: 7006, count: 1, bind: true }],
        });
      }
      onTopupBonus(ws, 50, 'Lì Xì Chúc Phúc Đầu Năm');
      save();
      onChange(ws);
      notice(ws, '【Lì Xì Chúc Phúc】Nhận lộc chúc phúc hôm nay: +100.000 đồng, +200 TPoint khóa, +1 Đại Hồng Bao (Event)' + (!bagged && deliverMail ? ' (gửi qua Thư)' : '') + ' và +50 TPoint mốc Nạp!');
    } else {
      r.tetEvents.totalWishes = (r.tetEvents.totalWishes || 0) + 1;
      save();
      notice(ws, 'Đã phát lời chúc phúc của đại hiệp lên toàn máy chủ! (Lộc Lì Xì chúc phúc nhận 1 lần/ngày).');
    }
  }

  function setEnabled(on) {
    enabled = !!on;
    return enabled;
  }

  function status() {
    return { enabled, recipes: RECIPES.length };
  }

  function handle(ws, id, b) {
    if (id !== C.Cake && id !== C.Wish) return false;
    if (!ws.ready || !ws.role) return true;
    if (id === C.Cake) {
      if (!b.length) throw Error('tet cake length');
      const op = b.readUInt8(0);
      if (op === 1) {
        if (b.length !== 5) throw Error('tet cake length');
        sendCakeInfo(ws);
        return true;
      }
      if (op === 2) {
        if (b.length !== 8) throw Error('tet cake length');
        startCook(ws, b.readUInt8(5), b.readInt16BE(6));
        return true;
      }
      if (op === 3) {
        if (b.length !== 5) throw Error('tet cake length');
        finishCook(ws);
        return true;
      }
      throw Error('tet cake length');
    }
    // C.Wish (2920)
    if (b.length < 5) throw Error('tet wish length');
    const op = b.readUInt8(0);
    if (op === 1 || op === 2) {
      if (b.length !== 5) throw Error('tet wish length');
      handleWish(ws, op, '');
      return true;
    }
    if (op === 3) {
      if (b.length < 7) throw Error('tet wish length');
      const strLen = b.readUInt16BE(5);
      if (7 + strLen !== b.length || strLen > 240) throw Error('tet wish length');
      handleWish(ws, 3, b.toString('utf8', 7, 7 + strLen));
      return true;
    }
    throw Error('tet wish length');
  }

  function exportConfig() {
    return { enabled };
  }

  function importConfig(cfg) {
    if (!cfg || typeof cfg !== 'object') return false;
    if (cfg.enabled !== undefined) enabled = !!cfg.enabled;
    return true;
  }

  return { handle, sendCakeInfo, setEnabled, status, exportConfig, importConfig, C, S };
};

module.exports.C = C;
module.exports.S = S;
