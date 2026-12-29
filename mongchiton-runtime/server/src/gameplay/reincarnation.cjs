// Hệ thống Chuyển Sinh — Cửu Chuyển Luân Hồi chuẩn Võ Lâm Chí Mộng Offline (build 7c1bebf98598).
// Không cần gói S* mới: toàn bộ sức mạnh Chuyển Sinh cộng trực tiếp vào stats(r) thông qua bonuses(r),
// mở giới hạn mặc trang bị cấp <= 200 ở mọi cấp sau khi Chuyển Sinh, đồng thời giữ nguyên chuẩn công thức
// tiềm năng 10 + 5 * (level - 1) để tương thích 100% với C371/C372 và Admin Studio (actions.cjs).

const MAX_TIER = 9;
const RESET_LEVEL = 60;

const TIERS = Object.freeze([
  {
    tier: 1,
    name: 'Nhất Chuyển Kim Thân',
    needLevel: 160,
    copper: 5_000_000,
    zhenqi: 50_000,
    lockedGold: 1000,
    topupPoints: 200,
    titleId: 12, // Hiệp Khách Hành
    bonus: { atk: 650, def: 450, hp: 12000, mp: 3000, pp: 40, crit: 120, dodge: 120 },
    items: [{ id: 1213, count: 10 }, { id: 9221, count: 1 }],
  },
  {
    tier: 2,
    name: 'Nhị Chuyển Huyền Công',
    needLevel: 165,
    copper: 10_000_000,
    zhenqi: 80_000,
    lockedGold: 1500,
    topupPoints: 300,
    titleId: 12,
    bonus: { atk: 1400, def: 980, hp: 26000, mp: 6500, pp: 80, crit: 250, dodge: 250 },
    items: [{ id: 1213, count: 15 }, { id: 9221, count: 2 }],
  },
  {
    tier: 3,
    name: 'Tam Chuyển Tiên Thiên',
    needLevel: 170,
    copper: 18_000_000,
    zhenqi: 120_000,
    lockedGold: 2200,
    topupPoints: 450,
    titleId: 10, // Nhất Đại Tông Sư
    bonus: { atk: 2300, def: 1600, hp: 44000, mp: 10500, pp: 125, crit: 400, dodge: 400 },
    items: [{ id: 1213, count: 20 }, { id: 9221, count: 2 }, { id: 3300, count: 3 }],
  },
  {
    tier: 4,
    name: 'Tứ Chuyển Long Tượng',
    needLevel: 175,
    copper: 28_000_000,
    zhenqi: 170_000,
    lockedGold: 3000,
    topupPoints: 600,
    titleId: 10,
    bonus: { atk: 3400, def: 2380, hp: 66000, mp: 15000, pp: 175, crit: 580, dodge: 580 },
    items: [{ id: 1213, count: 25 }, { id: 9221, count: 3 }, { id: 3006, count: 2 }],
  },
  {
    tier: 5,
    name: 'Ngũ Chuyển Càn Khôn',
    needLevel: 180,
    copper: 40_000_000,
    zhenqi: 230_000,
    lockedGold: 4000,
    topupPoints: 800,
    titleId: 13, // Lão Ngoan Đồng
    bonus: { atk: 4750, def: 3320, hp: 92000, mp: 21000, pp: 230, crit: 800, dodge: 800 },
    items: [{ id: 1213, count: 35 }, { id: 9221, count: 4 }, { id: 7006, count: 2 }],
  },
  {
    tier: 6,
    name: 'Lục Chuyển Thái Hư',
    needLevel: 185,
    copper: 55_000_000,
    zhenqi: 300_000,
    lockedGold: 5500,
    topupPoints: 1000,
    titleId: 13,
    bonus: { atk: 6350, def: 4450, hp: 124000, mp: 28000, pp: 290, crit: 1050, dodge: 1050 },
    items: [{ id: 1213, count: 45 }, { id: 9221, count: 5 }, { id: 7006, count: 3 }],
  },
  {
    tier: 7,
    name: 'Thất Chuyển Niết Bàn',
    needLevel: 190,
    copper: 75_000_000,
    zhenqi: 400_000,
    lockedGold: 7500,
    topupPoints: 1300,
    titleId: 11, // Thiên Hạ Đệ Nhất
    bonus: { atk: 8250, def: 5800, hp: 162000, mp: 36000, pp: 360, crit: 1350, dodge: 1350 },
    items: [{ id: 1213, count: 60 }, { id: 9222, count: 2 }, { id: 7006, count: 4 }],
  },
  {
    tier: 8,
    name: 'Bát Chuyển Hỗn Nguyên',
    needLevel: 195,
    copper: 100_000_000,
    zhenqi: 520_000,
    lockedGold: 10000,
    topupPoints: 1700,
    titleId: 11,
    bonus: { atk: 10500, def: 7400, hp: 208000, mp: 45000, pp: 440, crit: 1700, dodge: 1700 },
    items: [{ id: 1213, count: 80 }, { id: 9222, count: 3 }, { id: 7006, count: 5 }],
  },
  {
    tier: 9,
    name: 'Cửu Chuyển Chí Tôn',
    needLevel: 200,
    copper: 150_000_000,
    zhenqi: 700_000,
    lockedGold: 15000,
    topupPoints: 2500,
    titleId: 14, // Minh Chủ Võ Lâm
    bonus: { atk: 13500, def: 9600, hp: 270000, mp: 60000, pp: 550, crit: 2200, dodge: 2200 },
    items: [{ id: 1213, count: 100 }, { id: 9222, count: 5 }, { id: 7822, count: 1 }],
  },
]);

function tierOf(r) {
  return Math.max(0, Math.min(MAX_TIER, Math.floor(Number(r?.reincarnation) || 0)));
}

function specOf(tier) {
  return TIERS.find(t => t.tier === tier) || null;
}

// Cộng thẳng chỉ số Chuyển Sinh (bao gồm cả phần sức mạnh tương đương +100 điểm tiềm năng/tầng) vào stats(r).
function bonuses(r) {
  const t = tierOf(r);
  if (t <= 0) return { atk: 0, def: 0, hp: 0, mp: 0, pp: 0, crit: 0, dodge: 0 };
  const spec = specOf(t);
  if (!spec) return { atk: 0, def: 0, hp: 0, mp: 0, pp: 0, crit: 0, dodge: 0 };
  // Cộng thêm giá trị tương đương +100 điểm tiềm năng mỗi tầng (25 Công, 25 Thủ, 25 Thân, 25 Thể)
  const potBonus = t * 25;
  return {
    atk: spec.bonus.atk + potBonus * 2,
    def: spec.bonus.def + potBonus * 2,
    hp: spec.bonus.hp + potBonus * 8,
    mp: spec.bonus.mp + potBonus * 4,
    pp: spec.bonus.pp + potBonus,
    crit: spec.bonus.crit + potBonus,
    dodge: spec.bonus.dodge + potBonus * 2,
  };
}

function rebalancePotentialPoints(r, newLevel) {
  const allowance = 10 + 5 * (newLevel - 1);
  const pts = Array.isArray(r.points) && r.points.length === 4 ? r.points : [0, 0, 0, 0];
  const spent = pts.reduce((a, b) => a + (b || 0), 0);
  if (spent <= allowance) {
    r.points = pts.slice();
    r.free = allowance - spent;
    return;
  }
  if (spent > 0) {
    const scaled = pts.map(p => Math.floor(((p || 0) * allowance) / spent));
    const scaledSum = scaled.reduce((a, b) => a + b, 0);
    r.points = scaled;
    r.free = Math.max(0, allowance - scaledSum);
  } else {
    r.points = [0, 0, 0, 0];
    r.free = allowance;
  }
}

module.exports = function createReincarnation({
  send,
  save = () => {},
  grant = () => false,
  deliverMail = null,
  onTopupBonus = () => {},
  triggerGuardKneel = () => {},
  broadcast = () => {},
  stats = () => ({ hp: 1000, mp: 500, pp: 100 }),
  invalidateRoleCache = () => {},
  onChange = () => {},
  syncTitles = () => {},
} = {}) {
  function infoLines(r) {
    const cur = tierOf(r);
    const curSpec = specOf(cur);
    const nextSpec = specOf(cur + 1);
    const b = bonuses(r);
    const lines = [
      `☯ Cảnh giới Luân Hồi của ${r.name}: ${cur > 0 ? `Tầng ${cur}/${MAX_TIER} 【${curSpec.name}】` : 'Phàm Thân (0/9)'}` +
        (cur > 0 ? ` · Đặc quyền: Mặc tự do mọi thần binh/trang bị tới Cấp 200!` : ''),
    ];
    if (cur > 0) {
      lines.push(
        `✨ Thuộc tính Kim Thân cộng thẳng: +${b.atk.toLocaleString('vi-VN')} Công · +${b.def.toLocaleString('vi-VN')} Thủ · +${b.hp.toLocaleString('vi-VN')} Sinh Lực · +${b.crit} Bạo · +${b.dodge} Né!`,
      );
    }
    if (!nextSpec) {
      lines.push('👑 Đại hiệp đã viên mãn Cửu Chuyển Chí Tôn — đứng trên đỉnh phong thiên hạ!');
      return lines;
    }
    const zq = r.zhenqi?.now || 0;
    lines.push(
      `🔥 Đột phá Tầng ${nextSpec.tier} 【${nextSpec.name}】 cần: Cấp ${r.level || 1}/${nextSpec.needLevel} · Đồng ${(r.copper || 0).toLocaleString('vi-VN')}/${nextSpec.copper.toLocaleString('vi-VN')} · Chân Khí ${zq.toLocaleString('vi-VN')}/${nextSpec.zhenqi.toLocaleString('vi-VN')}.`,
      `🎁 Thưởng đột phá: Về Cấp ${RESET_LEVEL} tu luyện tiếp +${nextSpec.lockedGold.toLocaleString('vi-VN')} TP Khóa, +${nextSpec.topupPoints} TPoint Mốc Nạp VNG, Danh Hiệu & Bảo Rương! Gõ /chuyensinh ok để đột phá!`,
    );
    return lines;
  }

  function attemptBreakthrough(ws) {
    const r = ws.role;
    if (!r) return { ok: false, lines: ['Không tìm thấy nhân vật.'] };
    const cur = tierOf(r);
    if (cur >= MAX_TIER) {
      return { ok: false, lines: infoLines(r) };
    }
    const next = specOf(cur + 1);
    if ((r.combat?.hp ?? 1) <= 0) {
      return { ok: false, lines: ['Nhân vật đang trọng thương tử vong, hãy hồi sinh trước khi Chuyển Sinh!'] };
    }
    if ((r.level || 1) < next.needLevel) {
      return {
        ok: false,
        lines: [
          `Chưa đủ cấp độ đột phá 【${next.name}】: cần đạt Cấp ${next.needLevel} (hiện tại Cấp ${r.level || 1}).`,
          ...infoLines(r),
        ],
      };
    }
    if ((r.copper || 0) < next.copper) {
      return {
        ok: false,
        lines: [`Không đủ Đồng để kết tụ Kim Thân: cần ${next.copper.toLocaleString('vi-VN')} Đồng (hiện có ${(r.copper || 0).toLocaleString('vi-VN')} Đồng).`],
      };
    }
    r.zhenqi ||= { now: 0, max: 1_000_000 };
    if ((r.zhenqi.now || 0) < next.zhenqi) {
      return {
        ok: false,
        lines: [`Không đủ Chân Khí hộ mạch: cần ${next.zhenqi.toLocaleString('vi-VN')} Chân Khí (hiện có ${(r.zhenqi.now || 0).toLocaleString('vi-VN')}).`],
      };
    }

    // Khấu trừ tài nguyên & thực hiện Luân Hồi Đột Phá
    r.copper -= next.copper;
    r.zhenqi.now -= next.zhenqi;
    r.reincarnation = next.tier;
    r.reincBonusPoints = next.tier * 100;
    r.level = RESET_LEVEL;
    r.exp = 0;
    rebalancePotentialPoints(r, RESET_LEVEL);

    r.wallet ||= { gold: 0, locked: 0 };
    r.wallet.locked = (r.wallet.locked || 0) + next.lockedGold;
    if (next.titleId) {
      r.titlesGranted = [...new Set([...(r.titlesGranted || []), next.titleId])];
      if (next.tier >= 9) r.vipTitle = true;
    }
    onTopupBonus(ws, next.topupPoints, `Đột phá ${next.name}`);

    const overflow = [];
    for (const it of next.items || []) {
      if (!grant(r, it.id, it.count)) overflow.push({ id: it.id, count: it.count, bind: true });
    }
    if (overflow.length && deliverMail) {
      deliverMail(r, {
        from: 'Thiên Đạo Luân Hồi',
        title: `Lễ Bao ${next.name}`,
        body: `Chúc mừng đại hiệp ${r.name} lịch kiếp thành công, chứng đạo 【${next.name}】! Quà đột phá được gửi qua Phi Cáp Truyền Thư.`,
        items: overflow,
      });
    }

    invalidateRoleCache(r);
    const st = stats(r);
    r.combat ||= { cooldowns: {}, castUntil: 0, buffs: {} };
    r.combat.hp = st.hp;
    r.combat.mp = st.mp;
    r.combat.pp = st.pp;

    onChange(ws);
    syncTitles();
    save();

    const b = bonuses(r);
    broadcast(
      `【Cửu Chuyển Luân Hồi】Kim quang vạn trượng! Đại hiệp [${r.name}] vừa nghịch thiên cải mệnh, đột phá Tầng ${next.tier} 【${next.name}】, chiến lực tăng vọt!`,
    );
    triggerGuardKneel(`Cung chúc Đại Hiệp ${r.name} chứng đạo ${next.name}!`, 7000);
    if (send && ws?.ready) {
      send(ws, 112, w => w.u8(1).str(`Đột phá thành công Tầng ${next.tier} 【${next.name}】! Về Cấp ${RESET_LEVEL}, mở khóa mặc trang bị Cấp 200!`));
    }

    return {
      ok: true,
      tier: next.tier,
      spec: next,
      lines: [
        `⚡ ĐỘT PHÁ THÀNH CÔNG Tầng ${next.tier} 【${next.name}】! Cấp độ tái sinh về Cấp ${RESET_LEVEL} (vẫn mặc tự do toàn bộ trang bị Cấp 200)!`,
        `✨ Nhận thưởng: +${next.lockedGold.toLocaleString('vi-VN')} TP Khóa, +${next.topupPoints} TPoint Mốc Nạp VNG · Tổng cộng thẳng +${b.atk.toLocaleString('vi-VN')} Công, +${b.def.toLocaleString('vi-VN')} Thủ, +${b.hp.toLocaleString('vi-VN')} HP!`,
      ],
    };
  }

  return {
    MAX_TIER,
    RESET_LEVEL,
    TIERS,
    tierOf,
    specOf,
    bonuses,
    infoLines,
    attemptBreakthrough,
  };
};

module.exports.MAX_TIER = MAX_TIER;
module.exports.RESET_LEVEL = RESET_LEVEL;
module.exports.TIERS = TIERS;
module.exports.tierOf = tierOf;
module.exports.specOf = specOf;
module.exports.bonuses = bonuses;
