// Hệ thống Lục Trùng Phi Thăng Tam Giới · Tam Thập Tam Thiên · Vũ Trụ · Hồng Hoang · Khai Thiên.
// Mở rộng tầng tu luyện tối thượng sau/song hành cùng Cửu Chuyển Luân Hồi (build 7c1bebf98598):
//   - Không reset cấp độ khi Phi Thăng (giữ nguyên cấp hiện tại để chinh phục quái & Thần Ma Cấp 265–500).
//   - Cộng thẳng đại lượng Công/Thủ/Sinh Lực/Bạo/Né vào stats(r), tăng trần Chân Khí tối đa lên 10.000.000,
//     cộng thêm Hệ Số Linh Khí Tiên Thiên (+15% -> +150% EXP) và mở lối truyền tống thẳng tới Bản Đồ Bản Mệnh Cõi Đó.

const MAX_ASCENSION = 6;

const ASCENSION_TIERS = Object.freeze([
  {
    tier: 1,
    name: 'Địa Tiên Minh Giới',
    realmTag: 'Tam Giới · U Minh Địa Phủ',
    homeScene: 20319,
    needLevel: 185,
    needReinc: 3,
    copper: 60_000_000,
    zhenqi: 250_000,
    lockedGold: 4000,
    topupPoints: 800,
    expMult: 1.15,
    titleId: 13,
    bonus: { atk: 8000, def: 5800, hp: 150000, mp: 35000, pp: 300, crit: 900, dodge: 900 },
    items: [{ id: 1213, count: 40 }, { id: 9222, count: 2 }, { id: 7006, count: 3 }],
  },
  {
    tier: 2,
    name: 'Thiên Tiên Linh Tiêu',
    realmTag: 'Tam Giới · Nam Thiên Môn Thiên Đình',
    homeScene: 20320,
    needLevel: 190,
    needReinc: 5,
    copper: 100_000_000,
    zhenqi: 400_000,
    lockedGold: 7000,
    topupPoints: 1200,
    expMult: 1.30,
    titleId: 11,
    bonus: { atk: 18000, def: 13000, hp: 340000, mp: 75000, pp: 650, crit: 1900, dodge: 1900 },
    items: [{ id: 1213, count: 60 }, { id: 9222, count: 3 }, { id: 7012, count: 3 }],
  },
  {
    tier: 3,
    name: 'Đại La Kim Tiên',
    realmTag: 'Tam Thập Tam Thiên · Đâu Suất Tử Tiêu Cung',
    homeScene: 20322,
    needLevel: 195,
    needReinc: 6,
    copper: 160_000_000,
    zhenqi: 550_000,
    lockedGold: 11000,
    topupPoints: 1800,
    expMult: 1.50,
    titleId: 11,
    bonus: { atk: 32000, def: 23000, hp: 600000, mp: 130000, pp: 1100, crit: 3200, dodge: 3200 },
    items: [{ id: 1213, count: 80 }, { id: 9222, count: 4 }, { id: 3015, count: 2 }],
  },
  {
    tier: 4,
    name: 'Chu Thiên Tinh Đế',
    realmTag: 'Cửu Thiên Tinh Hà · Vũ Trụ Tinh Đấu',
    homeScene: 20323,
    needLevel: 198,
    needReinc: 7,
    copper: 240_000_000,
    zhenqi: 700_000,
    lockedGold: 16000,
    topupPoints: 2600,
    expMult: 1.75,
    titleId: 14,
    bonus: { atk: 50000, def: 36000, hp: 950000, mp: 200000, pp: 1650, crit: 4800, dodge: 4800 },
    items: [{ id: 1213, count: 100 }, { id: 9222, count: 6 }, { id: 3015, count: 3 }],
  },
  {
    tier: 5,
    name: 'Hồng Hoang Thánh Nhân',
    realmTag: 'Thái Cổ Hồng Hoang · Bất Chu Sơn 360×360',
    homeScene: 20324,
    needLevel: 200,
    needReinc: 8,
    copper: 350_000_000,
    zhenqi: 850_000,
    lockedGold: 24000,
    topupPoints: 3800,
    expMult: 2.00,
    titleId: 14,
    bonus: { atk: 75000, def: 54000, hp: 1450000, mp: 300000, pp: 2400, crit: 6800, dodge: 6800 },
    items: [{ id: 1213, count: 150 }, { id: 9222, count: 8 }, { id: 740860, count: 2 }],
  },
  {
    tier: 6,
    name: 'Hỗn Độn Khai Thiên Đạo Tổ',
    realmTag: 'Hỗn Độn Khai Thiên · Bàn Cổ Sáng Thế 360×360',
    homeScene: 20326,
    needLevel: 200,
    needReinc: 9,
    copper: 500_000_000,
    zhenqi: 950_000,
    lockedGold: 36000,
    topupPoints: 5500,
    expMult: 2.50,
    titleId: 14,
    bonus: { atk: 110000, def: 80000, hp: 2200000, mp: 450000, pp: 3500, crit: 9500, dodge: 9500 },
    items: [{ id: 1213, count: 200 }, { id: 9222, count: 12 }, { id: 7822, count: 1 }, { id: 740860, count: 3 }],
  },
]);

function tierOf(r) {
  return Math.max(0, Math.min(MAX_ASCENSION, Math.floor(Number(r?.ascension) || 0)));
}

function specOf(tier) {
  return ASCENSION_TIERS.find((t) => t.tier === tier) || null;
}

function bonuses(r) {
  const t = tierOf(r);
  if (t <= 0) return { atk: 0, def: 0, hp: 0, mp: 0, pp: 0, crit: 0, dodge: 0 };
  const spec = specOf(t);
  return spec ? { ...spec.bonus } : { atk: 0, def: 0, hp: 0, mp: 0, pp: 0, crit: 0, dodge: 0 };
}

function expMultiplier(r) {
  const t = tierOf(r);
  return t > 0 ? (specOf(t)?.expMult || 1) : 1;
}

module.exports = function createAscension({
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
      `🌌 Đạo Quả Phi Thăng của ${r.name}: ${cur > 0 ? `Tầng ${cur}/${MAX_ASCENSION} 【${curSpec.name}】 (${curSpec.realmTag})` : 'Phàm Giới Chưa Phi Thăng (0/6)'}` +
        (cur > 0 ? ` · Linh Khí Tiên Thiên: X${curSpec.expMult.toFixed(2)} EXP Vĩnh Viễn!` : ''),
    ];
    if (cur > 0) {
      lines.push(
        `✨ Pháp Thân Tiên Thánh cộng thẳng: +${b.atk.toLocaleString('vi-VN')} Công · +${b.def.toLocaleString('vi-VN')} Thủ · +${b.hp.toLocaleString('vi-VN')} Sinh Lực · +${b.crit} Bạo · +${b.dodge} Né!`,
      );
    }
    if (!nextSpec) {
      lines.push('🪐 Đại hiệp đã chứng đạo 【Hỗn Độn Khai Thiên Đạo Tổ】 — siêu thoát Tam Giới, ngang hàng Bàn Cổ Sáng Thế!');
      return lines;
    }
    const zq = r.zhenqi?.now || 0;
    const reinc = Math.max(0, Number(r.reincarnation) || 0);
    lines.push(
      `⚡ Độ Kiếp Phi Thăng Tầng ${nextSpec.tier} 【${nextSpec.name}】 (${nextSpec.realmTag}) cần: Cấp ${r.level || 1}/${nextSpec.needLevel} · Chuyển Sinh ${reinc}/${nextSpec.needReinc} · Đồng ${(r.copper || 0).toLocaleString('vi-VN')}/${nextSpec.copper.toLocaleString('vi-VN')} · Chân Khí ${zq.toLocaleString('vi-VN')}/${nextSpec.zhenqi.toLocaleString('vi-VN')}.`,
      `🎁 Thưởng Phi Thăng (KHÔNG giảm cấp!): +${nextSpec.lockedGold.toLocaleString('vi-VN')} TP Khóa, +${nextSpec.topupPoints} TPoint Mốc Nạp VNG, X${nextSpec.expMult.toFixed(2)} EXP Vĩnh Viễn & Bảo Vật Hồng Hoang! Gõ /phithang ok để độ kiếp, hoặc /phithang bay để tới ${nextSpec.realmTag}!`,
    );
    return lines;
  }

  function attemptAscension(ws) {
    const r = ws.role;
    if (!r) return { ok: false, lines: ['Không tìm thấy nhân vật.'] };
    const cur = tierOf(r);
    if (cur >= MAX_ASCENSION) return { ok: false, lines: infoLines(r) };
    const next = specOf(cur + 1);
    if ((r.combat?.hp ?? 1) <= 0) {
      return { ok: false, lines: ['Nhân vật đang tử vong, hãy hồi sinh trước khi Độ Kiếp Phi Thăng!'] };
    }
    if ((r.level || 1) < next.needLevel) {
      return {
        ok: false,
        lines: [`Chưa đủ cấp độ Độ Kiếp 【${next.name}】: cần đạt Cấp ${next.needLevel} (hiện tại Cấp ${r.level || 1}).`, ...infoLines(r)],
      };
    }
    const reinc = Math.max(0, Number(r.reincarnation) || 0);
    if (reinc < next.needReinc) {
      return {
        ok: false,
        lines: [`Cần đạt Chuyển Sinh Tầng ${next.needReinc}/9 trước khi Phi Thăng 【${next.name}】 (hiện tại CS ${reinc}/9 — gõ /chuyensinh).`],
      };
    }
    if ((r.copper || 0) < next.copper) {
      return {
        ok: false,
        lines: [`Không đủ Đồng tụ Tiên Nguyên: cần ${next.copper.toLocaleString('vi-VN')} Đồng (hiện có ${(r.copper || 0).toLocaleString('vi-VN')} Đồng).`],
      };
    }
    r.zhenqi ||= { now: 0, max: 10_000_000 };
    r.zhenqi.max = Math.max(r.zhenqi.max || 0, 10_000_000);
    if ((r.zhenqi.now || 0) < next.zhenqi) {
      return {
        ok: false,
        lines: [`Không đủ Chân Khí ngưng tụ Đạo Quả: cần ${next.zhenqi.toLocaleString('vi-VN')} Chân Khí (hiện có ${(r.zhenqi.now || 0).toLocaleString('vi-VN')}).`],
      };
    }

    r.copper -= next.copper;
    r.zhenqi.now -= next.zhenqi;
    r.ascension = next.tier;
    r.wallet ||= { gold: 0, locked: 0 };
    r.wallet.locked = (r.wallet.locked || 0) + next.lockedGold;
    if (next.titleId) {
      r.titlesGranted = [...new Set([...(r.titlesGranted || []), next.titleId])];
      if (next.tier >= 4) r.vipTitle = true;
    }
    onTopupBonus(ws, next.topupPoints, `Phi Thăng ${next.name}`);

    const overflow = [];
    for (const it of next.items || []) {
      if (!grant(r, it.id, it.count)) overflow.push({ id: it.id, count: it.count, bind: true });
    }
    if (overflow.length && deliverMail) {
      deliverMail(r, {
        from: 'Hồng Hoang Thiên Đạo',
        title: `Lễ Bao Phi Thăng ${next.name}`,
        body: `Chúc mừng đạo hữu ${r.name} vượt qua Cửu Trọng Lôi Kiếp, phi thăng Tầng ${next.tier} 【${next.name}】 (${next.realmTag})!`,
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
      `【Phi Thăng Tam Giới】Tử khí đông lai ba vạn dặm! Đại hiệp [${r.name}] độ kiếp thành công, chứng đạo Phi Thăng Tầng ${next.tier} 【${next.name}】 (${next.realmTag}), uy chấn Chư Thiên Vạn Giới!`,
    );
    triggerGuardKneel(`Cung nghênh Tiên Tôn ${r.name} phi thăng ${next.name}!`, 8000);
    if (send && ws?.ready) {
      send(ws, 112, (w) => w.u8(1).str(`⚡ Phi Thăng thành công Tầng ${next.tier} 【${next.name}】! Giữ nguyên Cấp ${r.level}, nhận X${next.expMult.toFixed(2)} EXP!`));
    }

    return {
      ok: true,
      tier: next.tier,
      spec: next,
      lines: [
        `🌌 PHI THĂNG THÀNH CÔNG Tầng ${next.tier}/${MAX_ASCENSION} 【${next.name}】 (${next.realmTag}) — Giữ nguyên Cấp ${r.level}!`,
        `✨ Thưởng Đạo Quả: +${next.lockedGold.toLocaleString('vi-VN')} TP Khóa, +${next.topupPoints} TPoint Mốc Nạp · Tổng Pháp Thân +${b.atk.toLocaleString('vi-VN')} Công, +${b.def.toLocaleString('vi-VN')} Thủ, +${b.hp.toLocaleString('vi-VN')} HP & X${next.expMult.toFixed(2)} EXP Vĩnh Viễn!`,
      ],
    };
  }

  return {
    MAX_ASCENSION,
    ASCENSION_TIERS,
    tierOf,
    specOf,
    bonuses,
    expMultiplier,
    infoLines,
    attemptAscension,
  };
};

module.exports.MAX_ASCENSION = MAX_ASCENSION;
module.exports.ASCENSION_TIERS = ASCENSION_TIERS;
module.exports.tierOf = tierOf;
module.exports.specOf = specOf;
module.exports.bonuses = bonuses;
module.exports.expMultiplier = expMultiplier;
