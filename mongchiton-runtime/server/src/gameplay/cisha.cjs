// Sự kiện Thích Khách Mật Lệnh & Tiền Trang Ngầm chuẩn Võ Lâm Chí Mộng VNG
// (build 7c1bebf98598, main.js `cisha` & chunk-BL6TMPPL.js).
//
// Hỗ trợ đầy đủ cả chơi đa nhân vật (PvP ám sát mục tiêu trên mật lệnh) lẫn chơi Offline Solo
// (hóa trang Thích Khách tiêu diệt 10 ác tặc dã ngoại hoặc 1 BOSS Thế Giới là hoàn thành mật lệnh!).
// Phần thưởng Đĩnh Bạc (9319) dùng để đổi bảo vật quý, Thông Tím, Túi Như Ý, Rương Tử Kim và Đại Hồng Bao tại Tiền Trang Ngầm!
//
// Opcodes:
//   C 1944 Order    (u8 op: 0=xem mật lệnh, 1=tốn 5 TPoint đổi mục tiêu) -> S 1963 Order
//   C 1945 Reward   (u8 kind: 0=mở hộp nhận bạc, 1=phục thù, 2=tạo mới phục thù, 3=mở bảng giới thiệu) -> S 1964 Reward
//   C 1946 Claim    (0B) -> nhận Đĩnh Bạc (9319) + S 1962 State
//   C 1947 Avenge   (i32 rowId >= 9001) -> nhận thưởng phục thù (nếu < 9001 nhường cho pvp.cjs báo thù!)
//   C 1948 Bank     (0B) -> S 1965 Tiền Trang Ngầm
//   C 1949 Exchange (i32 rowId, i16 count) -> đổi vật phẩm bằng Đĩnh Bạc (9319)
//   C 1950 Clue     (i32 npcId, u8 op) -> S 1966 Clue

const C = Object.freeze({
  Order: 1944,
  Reward: 1945,
  Claim: 1946,
  Avenge: 1947,
  Bank: 1948,
  Exchange: 1949,
  Clue: 1950,
});

const S = Object.freeze({
  State: 1962,
  Order: 1963,
  Reward: 1964,
  Bank: 1965,
  Clue: 1966,
  Marks: 1967,
});

const CISHA_TASK_ID = 20001;
const LUC_TIEU_PHUNG_ID = 1681;
const LUC_TIEU_PHUNG_SCENE = 20002;
const SILVER_ITEM_ID = 9319; // Đĩnh Bạc (dùng làm Bạc lẻ tại Tiền Trang Ngầm)
const CONTRACT_SECONDS = 3 * 3600;
const SOLO_KILLS_NEED = 10;

// Cửa hàng Tiền Trang Ngầm (đổi bằng Đĩnh Bạc 9319)
const BANK_OFFERS = [
  { id: 1, item: 7006, silver: 15 },  // Đại Hồng Bao (Event) (+150k đồng, +200 TP khóa, +100 TP nạp sự kiện!)
  { id: 2, item: 3300, silver: 8 },   // Thông Tím (Tầm Bảo Sóc Báu)
  { id: 3, item: 7012, silver: 12 },  // Túi Như Ý (Lớn)
  { id: 4, item: 9150, silver: 3 },   // Đá Huyền Hoàng
  { id: 5, item: 9221, silver: 18 },  // Rương Tử Kim
  { id: 6, item: 3006, silver: 16 },  // Chùy tím (Thiên Chùy Bách Luyện)
  { id: 7, item: 1213, silver: 10 },  // Long Châu
  { id: 8, item: 9120, silver: 12 },  // Mộng Huyễn Đơn
  { id: 9, item: 1215, silver: 22 },  // Chân Long Đồng Nhân
  { id: 10, item: 2042, silver: 18 }, // Bí Kíp Giáng Long
  { id: 11, item: 9408, silver: 18 }, // Dịch Cân Đơn
  { id: 12, item: 7822, silver: 25 }, // Thần Cung Bí Kíp Rương (Hòm Tự Chọn)
];

const AVENGE_POOL = [
  { id: 9001, item: 1213, count: 3 },
  { id: 9002, item: 3300, count: 2 },
  { id: 9003, item: 9120, count: 2 },
  { id: 9004, item: 7011, count: 2 },
  { id: 9005, item: 3005, count: 2 },
  { id: 9006, item: 9150, count: 5 },
];

const pad2 = n => String(n).padStart(2, '0');
function dayKey(t) {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

module.exports = function createCisha({
  send,
  save = () => {},
  clients = new Set(),
  roles = () => [],
  scenes = new Map(),
  inventory,
  pvp = null,
  onSpend = () => {},
  broadcast = () => {},
  now = () => Date.now(),
  showOnLogin = true,
} = {}) {
  const notice = (ws, text) => send(ws, 112, w => w.u8(1).str(text));

  function dailyLimit(r) {
    return r?.vipTitle ? 5 : 3;
  }

  function init(r, t = now()) {
    const dk = dayKey(t);
    const s = (r.cisha ||= {
      day: dk,
      status: 0, // 0: chưa nhận, 1: đang làm, 2: có thể trả, 3: quá giờ
      until: 0,
      taken: 0,
      targetId: 0,
      targetName: '',
      targetLevel: 1,
      soloKills: 0,
      rewardAmount: 0,
      avengeChoices: [],
    });
    if (s.day !== dk) {
      s.day = dk;
      s.taken = 0;
    }
    if (s.status === 1 && s.until > 0 && t >= s.until) {
      s.status = 3;
      pvp?.setCisha?.(r, 0, 0);
    }
    s.avengeChoices ||= [];
    return s;
  }

  function silverCount(r) {
    return (r.inventory?.slots || [])
      .filter(x => x.slot >= 100 && x.id === SILVER_ITEM_ID)
      .reduce((sum, x) => sum + (x.count || 0), 0);
  }

  function consumeSilver(r, amount) {
    if (silverCount(r) < amount) return false;
    let left = amount;
    for (const it of r.inventory.slots) {
      if (it.slot >= 100 && it.id === SILVER_ITEM_ID && left > 0) {
        const take = Math.min(it.count, left);
        it.count -= take;
        left -= take;
      }
    }
    r.inventory.slots = r.inventory.slots.filter(x => x.count > 0);
    return true;
  }

  function pickTarget(r) {
    const others = roles().filter(x => x && x.id !== r.id);
    if (others.length > 0) {
      // Prefer online player first, otherwise any character on the server
      const onlineIds = new Set([...clients].filter(p => p.ready && p.role).map(p => p.role.id));
      const pool = others.filter(x => onlineIds.has(x.id));
      const list = pool.length ? pool : others;
      const hit = list[Math.floor(Math.random() * list.length)];
      return { id: hit.id, name: hit.name, level: hit.level || 1, scene: hit.scene || 20002, x: hit.x || 75, y: hit.y || 90 };
    }
    return {
      id: 0,
      name: `Ác Tặc Mật Lệnh (${SOLO_KILLS_NEED} quái/BOSS)`,
      level: Math.max(20, r.level || 20),
      scene: r.scene || 20002,
      x: r.x || 75,
      y: r.y || 90,
    };
  }

  function sendState(ws, t = now()) {
    if (!ws?.role) return;
    const r = ws.role, s = init(r, t);
    const left = s.status === 1 && s.until > t ? Math.ceil((s.until - t) / 1000) : 0;
    let flags = 0;
    if (s.rewardAmount > 0) flags |= 1;
    if (s.avengeChoices.length > 0) flags |= 2;
    if (s.status === 0 && s.taken < dailyLimit(r)) flags |= 4; // bật C1950 khi bấm "Nhiệm vụ Thích Khách" tại Lục Tiểu Phụng
    if (!showOnLogin) flags |= 128; // closed
    send(ws, S.State, w => {
      w.u8(s.status)
        .i32(left)
        .u8(s.taken)
        .u8(dailyLimit(r))
        .u8(flags)
        .i32(0)
        .i32(s.targetId || 0);
    });
  }

  function sendOrder(ws) {
    const r = ws.role, s = init(r);
    const targetRole = s.targetId ? roles().find(x => x && x.id === s.targetId) : null;
    const isOnline = targetRole
      ? [...clients].some(p => p.ready && p.role?.id === targetRole.id)
      : true;
    const scId = targetRole ? (targetRole.scene || 20002) : (r.scene || 20002);
    const mapName = scenes.get(scId)?.name || 'Tương Dương';
    const guild = roles().map(v => v.guildData).filter(Boolean).find(g => targetRole && g.members.some(m => m.id === targetRole.id));
    send(ws, S.Order, w => {
      w.str(targetRole ? targetRole.name : (s.targetName || `Ác Tặc (${s.soloKills}/${SOLO_KILLS_NEED})`))
        .u16(targetRole ? (targetRole.level || 1) : (s.targetLevel || r.level || 20))
        .str(guild ? guild.name : 'Vô Môn Vô Phái')
        .u8(1)
        .u8(isOnline ? 1 : 0)
        .str(mapName)
        .i16(targetRole ? (targetRole.x || 70) : (r.x || 70))
        .i16(targetRole ? (targetRole.y || 70) : (r.y || 70))
        .i32(scId);
    });
  }

  function sendIntro(ws) {
    const r = ws.role;
    inventory?.held?.(ws, [{ id: SILVER_ITEM_ID }]);
    send(ws, S.Reward, w => {
      w.u8(3)
        .i32(SILVER_ITEM_ID)
        .i32(10) // silverBase
        .i32(10) // silverStep (+1 Đĩnh Bạc mỗi 10 cấp)
        .u8(4)   // avengeChoices
        .u16(15) // minLevel
        .i32(100)
        .u8(0)
        .u8(0)
        .u16(180)
        .u8(3)
        .u8(5)
        .i32(LUC_TIEU_PHUNG_ID)
        .str('Lục Tiểu Phụng')
        .i32(LUC_TIEU_PHUNG_SCENE)
        .str(scenes.get(LUC_TIEU_PHUNG_SCENE)?.name || 'Tương Dương')
        .i16(77)
        .i16(146);
    });
    void r;
  }

  function acceptContract(ws, t = now()) {
    const r = ws.role, s = init(r, t);
    if ((r.level || 1) < 15) {
      notice(ws, 'Cần đạt cấp 15 trở lên mới có thể nhận Thích Khách Mật Lệnh.');
      return false;
    }
    if (s.status === 1) {
      sendOrder(ws);
      return true;
    }
    if (s.rewardAmount > 0) {
      notice(ws, 'Hãy bấm biểu tượng [Thích] trên màn hình để nhận thưởng mật lệnh trước!');
      send(ws, S.Reward, w => w.u8(0).i32(s.rewardAmount));
      return true;
    }
    if (s.taken >= dailyLimit(r)) {
      notice(ws, `Hôm nay đại hiệp đã nhận đủ ${dailyLimit(r)} lượt Thích Khách Mật Lệnh.`);
      return false;
    }
    const tgt = pickTarget(r);
    s.status = 1;
    s.until = t + CONTRACT_SECONDS * 1000;
    s.taken += 1;
    s.targetId = tgt.id;
    s.targetName = tgt.name;
    s.targetLevel = tgt.level;
    s.soloKills = 0;
    if (tgt.id > 0) pvp?.setCisha?.(r, tgt.id, CONTRACT_SECONDS * 1000);
    save();
    sendState(ws, t);
    sendOrder(ws);
    notice(ws, `Đã nhận 【Thích Khách Mật Lệnh】(${s.taken}/${dailyLimit(r)}): Hạ mục tiêu hoặc tiêu diệt ${SOLO_KILLS_NEED} quái/BOSS khi hóa trang Thích Khách để lĩnh Đĩnh Bạc!`);
    return true;
  }

  function completeContract(ws, bonusLevel = 0) {
    const r = ws.role, s = init(r);
    if (s.status !== 1) return;
    const lv = Math.max(bonusLevel, s.targetLevel || r.level || 20);
    const amount = 10 + Math.floor(lv / 10) * 2;
    s.status = 0;
    s.until = 0;
    s.targetId = 0;
    s.soloKills = 0;
    s.rewardAmount = (s.rewardAmount || 0) + amount;
    pvp?.setCisha?.(r, 0, 0);
    save();
    if (ws?.ready) {
      sendState(ws);
      notice(ws, `【Thích Khách Thành Công】Đã hoàn thành mật lệnh! Bấm biểu tượng 【Thích】 trên màn hình để lĩnh ${s.rewardAmount} Đĩnh Bạc!`);
    }
  }

  function cancelContract(ws) {
    const r = ws.role, s = init(r);
    if (s.status !== 1 && s.status !== 3) return false;
    s.status = 0;
    s.until = 0;
    s.targetId = 0;
    s.soloKills = 0;
    pvp?.setCisha?.(r, 0, 0);
    save();
    sendState(ws);
    notice(ws, 'Đã hủy nhiệm vụ Thích Khách Mật Lệnh.');
    return true;
  }

  // Hooked when player kills a monster, BOSS, or PvP victim
  function onKill(ws, { isBoss = false, victimRole = null } = {}) {
    if (!ws?.role) return;
    const r = ws.role, s = init(r);
    if (s.status !== 1) return;
    if (victimRole && (s.targetId === 0 || victimRole.id === s.targetId)) {
      completeContract(ws, victimRole.level || 50);
      broadcast(`【Thích Khách Mật Lệnh】Thích khách thần bí vừa ám sát thành công mục tiêu [${victimRole.name}]!`);
      return;
    }
    s.soloKills = (s.soloKills || 0) + (isBoss ? SOLO_KILLS_NEED : 1);
    if (s.soloKills >= SOLO_KILLS_NEED) {
      completeContract(ws, r.level || 30);
    } else if (s.soloKills === Math.ceil(SOLO_KILLS_NEED / 2)) {
      notice(ws, `【Thích Khách Mật Lệnh】Tiến độ truy sát ác tặc: ${s.soloKills}/${SOLO_KILLS_NEED}.`);
    }
  }

  function sendBank(ws) {
    const r = ws.role;
    inventory?.held?.(ws, [{ id: SILVER_ITEM_ID }, ...BANK_OFFERS.map(o => ({ id: o.item }))]);
    // Allow redeeming anywhere on the offline server (`far = false`, encoded as trailing u8 = 1)
    send(ws, S.Bank, w => {
      w.i32(silverCount(r)).u8(BANK_OFFERS.length);
      for (const row of BANK_OFFERS) w.i32(row.id).i32(row.item).i32(row.silver);
      w.u8(1);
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

  function handleExchange(ws, rowId, count) {
    const r = ws.role;
    const offer = BANK_OFFERS.find(x => x.id === rowId);
    if (!offer || !Number.isInteger(count) || count < 1 || count > 999) {
      notice(ws, 'Số lượng đổi tại Tiền Trang Ngầm không hợp lệ.');
      return;
    }
    const cost = offer.silver * count;
    if (silverCount(r) < cost) {
      notice(ws, `Không đủ Đĩnh Bạc (Bạc lẻ): cần ${cost}, hiện có ${silverCount(r)}.`);
      sendBank(ws);
      return;
    }
    const staged = stageBag(r);
    if (!consumeSilver(staged, cost) || !inventory.grant(staged, offer.item, count)) {
      notice(ws, 'Túi đồ không đủ chỗ trống, hãy dọn bớt trước khi đổi vật phẩm!');
      return;
    }
    r.inventory = staged.inventory;
    save();
    inventory.snapshot(ws);
    sendBank(ws);
    notice(ws, `Đổi vật phẩm Tiền Trang Ngầm thành công (-${cost} Đĩnh Bạc)!`);
  }

  function handle(ws, id, b) {
    // Allow task abandon C305 for CISHA_TASK_ID (20001)
    if (id === 305 && b.length === 4 && b.readInt32BE(0) === CISHA_TASK_ID) {
      cancelContract(ws);
      return true;
    }
    // Defer C1947 Avenge to pvp.cjs unless it's one of our avenge reward choice ids (>= 9001)
    if (id === C.Avenge) {
      if (b.length !== 4) throw Error('cisha length');
      const pickId = b.readInt32BE(0);
      const s = init(ws.role);
      if (!s.avengeChoices.length || pickId < 9001) return false;
      const hit = s.avengeChoices.find(x => x.id === pickId);
      if (!hit) return true;
      if (!inventory.grant(ws.role, hit.item, hit.count)) {
        notice(ws, 'Túi đồ đã đầy, không thể nhận thưởng phục thù.');
        return true;
      }
      s.avengeChoices = [];
      save();
      inventory.snapshot(ws);
      sendState(ws);
      notice(ws, 'Nhận thưởng Phục Thù thành công!');
      return true;
    }
    if (![C.Order, C.Reward, C.Claim, C.Bank, C.Exchange, C.Clue].includes(id)) return false;
    if (!ws.ready || !ws.role) return true;
    const r = ws.role, s = init(r);
    switch (id) {
      case C.Order: {
        if (b.length !== 1) throw Error('cisha length');
        const op = b.readUInt8(0);
        if (op === 1) {
          r.wallet ||= { gold: 0, locked: 0 };
          if ((r.wallet.gold || 0) < 5) {
            notice(ws, 'Cần 5 TPoint để làm mới mục tiêu mật lệnh.');
            return true;
          }
          r.wallet.gold -= 5;
          onSpend(ws, 5);
          const tgt = pickTarget(r);
          s.targetId = tgt.id;
          s.targetName = tgt.name;
          s.targetLevel = tgt.level;
          if (tgt.id > 0) pvp?.setCisha?.(r, tgt.id, Math.max(1000, s.until - now()));
          save();
          inventory.wallet(ws);
          notice(ws, 'Đã làm mới mục tiêu Thích Khách Mật Lệnh (-5 TPoint).');
        }
        sendOrder(ws);
        return true;
      }
      case C.Reward: {
        if (b.length !== 1) throw Error('cisha length');
        const kind = b.readUInt8(0);
        if (kind === 3) {
          sendIntro(ws);
        } else if (kind === 0) {
          inventory?.held?.(ws, [{ id: SILVER_ITEM_ID }]);
          send(ws, S.Reward, w => w.u8(0).i32(s.rewardAmount || 0));
        } else if (kind === 1 || kind === 2) {
          if (kind === 2) {
            r.wallet ||= { gold: 0, locked: 0 };
            if ((r.wallet.gold || 0) < 1) { notice(ws, 'Cần 1 TPoint để làm mới thưởng phục thù.'); return true; }
            r.wallet.gold -= 1;
            onSpend(ws, 1);
            inventory.wallet(ws);
          }
          if (!s.avengeChoices.length) s.avengeChoices = AVENGE_POOL.slice(0, 4);
          inventory?.held?.(ws, s.avengeChoices.map(x => ({ id: x.item })));
          send(ws, S.Reward, w => {
            w.u8(1).u8(s.avengeChoices.length);
            for (const row of s.avengeChoices) w.i32(row.id).i32(row.item).i32(row.count);
          });
        }
        return true;
      }
      case C.Claim: {
        if (b.length !== 0) throw Error('cisha length');
        const amt = s.rewardAmount || 0;
        if (amt <= 0) { sendState(ws); return true; }
        inventory?.held?.(ws, [{ id: SILVER_ITEM_ID }]);
        if (!inventory.grant(r, SILVER_ITEM_ID, amt)) {
          notice(ws, 'Túi đồ đã đầy, hãy dọn bớt trước khi nhận Đĩnh Bạc!');
          return true;
        }
        s.rewardAmount = 0;
        save();
        inventory.snapshot(ws);
        sendState(ws);
        notice(ws, `Nhận thưởng Thích Khách Mật Lệnh: +${amt} Đĩnh Bạc! Mở 【Tiền Trang Ngầm】 để đổi bảo vật!`);
        return true;
      }
      case C.Bank:
        if (b.length !== 0) throw Error('cisha length');
        sendBank(ws);
        return true;
      case C.Exchange:
        if (b.length !== 6) throw Error('cisha length');
        handleExchange(ws, b.readInt32BE(0), b.readInt16BE(4));
        return true;
      case C.Clue: {
        if (b.length !== 5) throw Error('cisha length');
        const npcId = b.readInt32BE(0);
        // Talking to Lục Tiểu Phụng (1681) func 56 also accepts a fresh contract if none active!
        if (npcId === LUC_TIEU_PHUNG_ID && s.status === 0) {
          acceptContract(ws);
        }
        send(ws, S.Clue, w => {
          w.i32(npcId).u8(1).u8(1).str('Hãy kiểm tra Thích Khách Mật Lệnh trên thanh nhiệm vụ!').u8(2);
        });
        return true;
      }
      default:
        return false;
    }
  }

  // Also allow accepting directly when talking to Lục Tiểu Phụng (C300 on 1681) if player clicked "Nhận nhiệm vụ" from Intro!
  function onTalkNpc(ws, npcId) {
    if (npcId === LUC_TIEU_PHUNG_ID && ws?.role) {
      const s = init(ws.role);
      if (s.status === 1) sendOrder(ws);
    }
  }

  function login(ws) {
    if (!ws?.role) return;
    init(ws.role);
    if (showOnLogin) sendState(ws);
  }

  return { init, login, handle, acceptContract, completeContract, cancelContract, onKill, onTalkNpc, sendState, sendBank, C, S };
};

module.exports.packets = {
  sizes: {
    1944: 1,
    1946: 0,
    1948: 0,
    1949: 6,
    1950: 5,
    // 1945 (1) and 1947 (4) are already registered in pvp.cjs packets.sizes
  },
};
module.exports.C = C;
module.exports.S = S;
