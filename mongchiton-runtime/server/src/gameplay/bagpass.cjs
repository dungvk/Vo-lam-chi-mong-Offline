// Khóa Rương An Toàn & Đổi Tên Nhân Vật Trực Tiếp — decoded from chunk-XLMYXBDA.js & main.js:58371-58480.
//
// Client -> Server:
//   C 2240 Set      str pass1, str pass2               Thiết lập mật khẩu khóa rương (4..10 ký tự)
//   C 2241 Change   str oldPass, str new1, str new2    Đổi hoặc xóa mật khẩu (new1="" xóa khóa)
//   C 2242 Open     str pass                           Mở khóa rương trong phiên đăng nhập
//   C 2243 Lock     (0 B)                              Khóa lại rương ngay lập tức
//   C 2244 Forget   u8 op (0 hỏi, 1 bắt đầu phá khóa 3 ngày, 2 hủy phá khóa)
//   C 2245 Rename   str newName, u8 keepOld            Đổi tên nhân vật trực tiếp (NPC Thu Hương 1987 func 1007 / Thẻ Đổi Tên 722151)
//
// Server -> Client:
//   S 2260 State      u8 has, u8 unlocked, u8 done     done: 0 sync/lock, 1 set(đóng bp-safe), 2/3 change(đóng bp-update), 4 open(đóng bp-safe)
//   S 2261 Forget     i32 secondsLeft                  -1 khi chưa yêu cầu phá khóa, >=0 số giây còn lại
//   S 2262 EntityName u32 roleId, str newName          Cập nhật tên trên đầu nhân vật theo thời gian thực & đóng bảng bp-rename

const C_SET = 2240;
const C_CHANGE = 2241;
const C_OPEN = 2242;
const C_LOCK = 2243;
const C_FORGET = 2244;
const C_RENAME = 2245;

const S_STATE = 2260;
const S_FORGET = 2261;
const S_ENTITY_NAME = 2262;

const DONE_NONE = 0;
const DONE_SET = 1;
const DONE_CHANGE = 2;
const DONE_CLEAR = 3;
const DONE_OPEN = 4;

const FORGET_ASK = 0;
const FORGET_START = 1;
const FORGET_CANCEL = 2;
const FORGET_DURATION_MS = 3 * 24 * 3600 * 1000; // 3 ngày theo đúng mô tả client

const RENAME_CARD_ID = 722151; // Thẻ Đổi Tên
const RENAME_LOCKED_TP_COST = 500;
const RENAME_COPPER_FALLBACK = 100_000;
const RENAME_COOLDOWN_MS = 60 * 1000; // 60 giây trên server offline để trải nghiệm mượt

const SIZES = {
  [C_LOCK]: 0,
  [C_FORGET]: 1,
};

function readReader(b) {
  let p = 0;
  const take = (n) => {
    if (p + n > b.length) throw Error("bagpass length");
    const at = p;
    p += n;
    return at;
  };
  return {
    u8: () => b.readUInt8(take(1)),
    str: () => {
      const len = b.readUInt16BE(take(2));
      if (len > 128) throw Error("bagpass string length");
      return b.toString("utf8", take(len), p);
    },
    end: () => {
      if (p !== b.length) throw Error("bagpass length");
    },
  };
}

function validateWire(id, b) {
  if (id === C_LOCK) { if (b.length !== 0) throw Error("bagpass length"); return; }
  if (id === C_FORGET) { if (b.length !== 1) throw Error("bagpass length"); return; }
  if (![C_SET, C_CHANGE, C_OPEN, C_RENAME].includes(id)) return;
  const q = readReader(b);
  if (id === C_SET) { q.str(); q.str(); }
  else if (id === C_CHANGE) { q.str(); q.str(); q.str(); }
  else if (id === C_OPEN) { q.str(); }
  else if (id === C_RENAME) { q.str(); q.u8(); }
  q.end();
}

function cleanRoleName(raw) {
  return String(raw || "")
    .replace(/[\u0000-\u001f\u007f<>[\]{}|\\/"'`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

module.exports = function createBagpass({
  send, save, roles, world, inventory, self, sheet, broadcast, onRenamed, now = Date.now,
}) {
  const notice = (ws, s) => send(ws, 112, (w) => w.u8(1).str(s));
  const hasPin = (r) => Boolean(r?.bagPass?.pin);
  const isUnlocked = (ws) => !hasPin(ws?.role) || Boolean(ws?.bagPassUnlocked);
  const isLocked = (ws) => hasPin(ws?.role) && !ws?.bagPassUnlocked;

  function sendState(ws, done = DONE_NONE) {
    const has = hasPin(ws.role);
    const unlocked = has ? Boolean(ws.bagPassUnlocked) : false;
    send(ws, S_STATE, (w) => w.u8(has ? 1 : 0).u8(unlocked ? 1 : 0).u8(done));
  }

  function checkForgetExpiry(ws) {
    const r = ws.role;
    if (r?.bagPass?.forgetAt && now() >= r.bagPass.forgetAt) {
      delete r.bagPass;
      ws.bagPassUnlocked = false;
      save();
      notice(ws, "Thời hạn 3 ngày phá khóa an toàn đã hoàn tất, khóa rương đã được gỡ bỏ.");
      return true;
    }
    return false;
  }

  function validPin(pin) {
    return typeof pin === "string" && pin.length >= 4 && pin.length <= 10;
  }

  function spendRenameFee(ws) {
    const r = ws.role;
    const slots = r.inventory?.slots || [];
    const card = slots.find((it) => it.slot >= 100 && it.id === RENAME_CARD_ID && it.count > 0);
    if (card) {
      card.count -= 1;
      r.inventory.slots = slots.filter((it) => it.count > 0);
      inventory?.snapshot?.(ws);
      return "1 × Thẻ Đổi Tên";
    }
    r.wallet ||= { gold: 0, locked: 0 };
    if ((r.wallet.locked || 0) >= RENAME_LOCKED_TP_COST) {
      r.wallet.locked -= RENAME_LOCKED_TP_COST;
      inventory?.wallet?.(ws);
      return `${RENAME_LOCKED_TP_COST} TPoint Khóa`;
    }
    if ((r.wallet.gold || 0) >= RENAME_LOCKED_TP_COST) {
      r.wallet.gold -= RENAME_LOCKED_TP_COST;
      inventory?.wallet?.(ws);
      return `${RENAME_LOCKED_TP_COST} TPoint`;
    }
    if ((r.copper || 0) >= RENAME_COPPER_FALLBACK) {
      r.copper -= RENAME_COPPER_FALLBACK;
      return `${RENAME_COPPER_FALLBACK.toLocaleString("vi-VN")} Đồng`;
    }
    return null;
  }

  function renameRole(ws, rawName, keepOld = false) {
    if (!ws?.ready || !ws.role) return { ok: false, error: "Nhân vật chưa sẵn sàng." };
    if (isLocked(ws)) {
      notice(ws, "Rương đang khóa an toàn! Hãy mở khóa rương trước khi đổi tên nhân vật.");
      return { ok: false, error: "Khóa rương đang bật." };
    }
    const r = ws.role;
    const nextName = cleanRoleName(rawName);
    if (nextName.length < 2 || nextName.length > 18) {
      notice(ws, "Tên nhân vật mới phải từ 2 đến 18 ký tự hợp lệ.");
      return { ok: false, error: "Độ dài tên không hợp lệ." };
    }
    if (nextName === r.name) {
      notice(ws, "Tên mới trùng với tên hiện tại.");
      return { ok: false, error: "Trùng tên hiện tại." };
    }
    const lower = nextName.toLowerCase();
    const taken = (roles?.() || []).some((other) => other && other.id !== r.id && String(other.name || "").toLowerCase() === lower);
    if (taken) {
      notice(ws, `Danh hiệu [${nextName}] đã có cao thủ sử dụng trong giang hồ!`);
      return { ok: false, error: "Tên đã tồn tại." };
    }
    const t = now();
    if (r.lastRenameAt && t - r.lastRenameAt < RENAME_COOLDOWN_MS) {
      const waitSec = Math.ceil((RENAME_COOLDOWN_MS - (t - r.lastRenameAt)) / 1000);
      notice(ws, `Vừa đổi tên, hãy đợi ${waitSec} giây nữa mới có thể đổi tiếp.`);
      return { ok: false, error: "Đang hồi thời gian đổi tên." };
    }
    const feeLabel = spendRenameFee(ws);
    if (!feeLabel) {
      notice(ws, `Cần có Thẻ Đổi Tên (722151), ${RENAME_LOCKED_TP_COST} TPoint hoặc ${RENAME_COPPER_FALLBACK.toLocaleString("vi-VN")} Đồng để đổi tên.`);
      return { ok: false, error: "Không đủ phí đổi tên." };
    }

    const oldName = r.name;
    if (keepOld) r.formerName = oldName;
    r.name = nextName;
    r.lastRenameAt = t;
    onRenamed?.(ws, oldName, nextName);
    save();
    self?.(ws);
    sheet?.(ws);

    const writeEntityName = (w) => w.u32(r.id).str(r.name);
    const recipients = new Set([ws]);
    if (ws.entity && world?.observers) {
      for (const peer of world.observers(ws.entity)) if (peer?.ready) recipients.add(peer);
    }
    for (const peer of recipients) send(peer, S_ENTITY_NAME, writeEntityName);

    notice(ws, `Đã đổi tên thành công thành [${nextName}] (tiêu hao ${feeLabel})!`);
    broadcast?.(`【Cải Danh Giang Hồ】Đại hiệp [${oldName}] nay chính thức đổi danh hiệu thành [${nextName}], vang danh thiên hạ!`);
    return { ok: true, oldName, newName: nextName, feeLabel };
  }

  function handle(ws, id, b) {
    if (![C_SET, C_CHANGE, C_OPEN, C_LOCK, C_FORGET, C_RENAME].includes(id)) return false;
    validateWire(id, b);
    if (!ws.ready) return true;
    const r = ws.role;
    checkForgetExpiry(ws);

    if (id === C_SET) {
      const q = readReader(b), p1 = q.str(), p2 = q.str(); q.end();
      if (hasPin(r)) { notice(ws, "Bạn đã thiết lập khóa rương rồi."); return true; }
      if (!validPin(p1) || p1 !== p2) { notice(ws, "Mật khẩu khóa rương phải từ 4–10 ký tự và khớp nhau."); return true; }
      r.bagPass = { pin: p1, setAt: now() };
      ws.bagPassUnlocked = false;
      save();
      sendState(ws, DONE_SET);
      notice(ws, "Đã thiết lập Khóa Rương An Toàn! Vật phẩm của bạn đã được bảo vệ.");
      return true;
    }

    if (id === C_OPEN) {
      const q = readReader(b), pin = q.str(); q.end();
      if (!hasPin(r)) { sendState(ws, DONE_OPEN); return true; }
      if (pin !== r.bagPass.pin) {
        notice(ws, "Mật khẩu mở khóa rương không chính xác!");
        return true;
      }
      ws.bagPassUnlocked = true;
      sendState(ws, DONE_OPEN);
      notice(ws, "Đã mở khóa rương an toàn trong phiên này.");
      return true;
    }

    if (id === C_LOCK) {
      if (hasPin(r)) {
        ws.bagPassUnlocked = false;
        sendState(ws, DONE_NONE);
        notice(ws, "Đã khóa rương an toàn.");
      }
      return true;
    }

    if (id === C_CHANGE) {
      const q = readReader(b), oldPin = q.str(), n1 = q.str(), n2 = q.str(); q.end();
      if (!hasPin(r)) { notice(ws, "Bạn chưa thiết lập khóa rương."); return true; }
      if (oldPin !== r.bagPass.pin) { notice(ws, "Mật khẩu cũ không chính xác!"); return true; }
      if (n1 === "" && n2 === "") {
        delete r.bagPass;
        ws.bagPassUnlocked = false;
        save();
        sendState(ws, DONE_CLEAR);
        notice(ws, "Đã gỡ bỏ mật khẩu Khóa Rương An Toàn.");
        return true;
      }
      if (!validPin(n1) || n1 !== n2) { notice(ws, "Mật khẩu mới phải từ 4–10 ký tự và khớp nhau."); return true; }
      r.bagPass.pin = n1;
      delete r.bagPass.forgetAt;
      ws.bagPassUnlocked = true;
      save();
      sendState(ws, DONE_CHANGE);
      notice(ws, "Đã đổi mật khẩu Khóa Rương An Toàn thành công.");
      return true;
    }

    if (id === C_FORGET) {
      const op = b[0];
      if (!hasPin(r)) { send(ws, S_FORGET, (w) => w.i32(-1)); return true; }
      if (op === FORGET_START) {
        r.bagPass.forgetAt = now() + FORGET_DURATION_MS;
        save();
        notice(ws, "Đã bắt đầu đếm ngược 3 ngày phá khóa an toàn.");
      } else if (op === FORGET_CANCEL) {
        delete r.bagPass.forgetAt;
        save();
        notice(ws, "Đã hủy yêu cầu phá khóa an toàn.");
      }
      const leftSec = r.bagPass.forgetAt ? Math.max(0, Math.ceil((r.bagPass.forgetAt - now()) / 1000)) : -1;
      send(ws, S_FORGET, (w) => w.i32(leftSec));
      return true;
    }

    if (id === C_RENAME) {
      const q = readReader(b), nextName = q.str(), keepOld = q.u8() !== 0; q.end();
      renameRole(ws, nextName, keepOld);
      return true;
    }
    return false;
  }

  return {
    handle,
    login(ws) {
      ws.bagPassUnlocked = false;
      const expired = checkForgetExpiry(ws);
      if (hasPin(ws.role) || expired) sendState(ws, DONE_NONE);
    },
    isLocked,
    isUnlocked,
    rename: renameRole,
    sendState,
  };
};

module.exports.sizes = SIZES;
module.exports.validateWire = validateWire;
module.exports.RENAME_CARD_ID = RENAME_CARD_ID;
module.exports.packets = {
  C_SET, C_CHANGE, C_OPEN, C_LOCK, C_FORGET, C_RENAME,
  S_STATE, S_FORGET, S_ENTITY_NAME,
};
