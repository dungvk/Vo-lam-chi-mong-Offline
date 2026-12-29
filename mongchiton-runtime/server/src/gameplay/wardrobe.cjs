// Hệ thống Tủ Ngoại Trang Cẩm Y, Ảo Hóa Thần Binh & Linh Châu Hộ Thể Xoay 360° (S116 EntityLook).
// Mọi mã model (data/avatar/clothes/mid<N>.tse) và effect (data/avatar/effect/eid<N>.tse) đều đã được
// kiểm chứng tồn tại thật trên đĩa của client build 7c1bebf98598:
//   - kind 8:  Cẩm Y Thời Trang (giáp thân)
//   - kind 1 + kind 11: Ảo Hóa Vũ Khí / Thần Khí (tuyệt đối KHÔNG dùng 10131/10133/10135/10137 của Hoa Sơn)
//   - kind 5:  Cung Tên / Ngọc Tiêu đeo lưng (có đủ cả mid<N> và midm<N>)
//   - kind 41, 42, 43: Linh Châu Hộ Thể xoay 360° mượt 60fps quanh nhân vật (main.js k4 renderer)
//   - kind 6:  Vòng Hào Quang Chân Long / Trận Pháp dưới chân

const HOA_SON_CARRIER_MODELS = new Set([10131, 10133, 10135, 10137]);

const COSTUMES = Object.freeze([
  { index: 0, key: 'mac_dinh', model: 0, name: 'Mặc theo Giáp trang bị', minLevel: 1, minReinc: 0, costLocked: 0 },
  { index: 1, key: 'hoang_kim', model: 777804, name: 'Hoàng Kim Chiến Bào', minLevel: 1, minReinc: 0, costLocked: 0 },
  { index: 2, key: 'bach_ngoc', model: 777806, name: 'Bạch Ngọc Cẩm Y', minLevel: 60, minReinc: 0, costLocked: 0 },
  { index: 3, key: 'huyet_long', model: 777808, name: 'Huyết Long Thánh Giáp', minLevel: 100, minReinc: 0, costLocked: 0 },
  { index: 4, key: 'tu_ha', model: 777810, name: 'Tử Hà Tiên Y', minLevel: 120, minReinc: 0, costLocked: 0 },
  { index: 5, key: 'phuong_vu', model: 777812, name: 'Phượng Vũ Nghê Thường', minLevel: 150, minReinc: 0, costLocked: 0 },
  { index: 6, key: 'thien_ma', model: 777822, name: 'Thiên Ma Bá Vương Giáp', minLevel: 180, minReinc: 1, costLocked: 300 },
  { index: 7, key: 'chi_ton', model: 777825, name: 'Chí Tôn Thần Long Y', minLevel: 200, minReinc: 3, costLocked: 500 },
  { index: 8, key: 'cuu_thien', model: 7778320, name: 'Cửu Thiên Đế Vương Bào', minLevel: 200, minReinc: 5, costLocked: 1000 },
]);

const WEAPONS = Object.freeze([
  { index: 0, key: 'mac_dinh', model: 0, name: 'Mặc theo Vũ Khí trang bị', minLevel: 1, minReinc: 0, costLocked: 0 },
  { index: 1, key: 'du_long', model: 10063, name: 'Du Long Bảo Đao', minLevel: 1, minReinc: 0, costLocked: 0 },
  { index: 2, key: 'ho_duc', model: 777827, name: 'Hổ Dực Thần Khí', minLevel: 80, minReinc: 0, costLocked: 0 },
  { index: 3, key: 'than_khuyen', model: 777829, name: 'Thần Khuyển Chiến Binh', minLevel: 120, minReinc: 0, costLocked: 0 },
  { index: 4, key: 'long_nha', model: 777831, name: 'Long Nha Tuyệt Kiếm', minLevel: 160, minReinc: 1, costLocked: 400 },
  { index: 5, key: 'ba_vuong', model: 777833, name: 'Bá Vương Thần Binh', minLevel: 200, minReinc: 3, costLocked: 800 },
]);

const BACKS = Object.freeze([
  { index: 0, key: 'mac_dinh', model: 0, name: 'Mặc theo Cung/Tiêu đang đeo', minLevel: 1, minReinc: 0, costLocked: 0 },
  { index: 1, key: 'van_thach', model: 10105, name: 'Vạn Thạch Bảo Cung', minLevel: 1, minReinc: 0, costLocked: 0 },
  { index: 2, key: 'hien_vien', model: 10109, name: 'Hiên Viên Thần Cung', minLevel: 90, minReinc: 0, costLocked: 0 },
  { index: 3, key: 'bach_kim_tieu', model: 777815, name: 'Bạch Kim Trường Tiêu', minLevel: 100, minReinc: 0, costLocked: 0 },
  { index: 4, key: 'hau_nghe', model: 10139, name: 'Hậu Nghệ Thần Cung', minLevel: 140, minReinc: 1, costLocked: 300 },
  { index: 5, key: 'phuong_hoang_tieu', model: 777818, name: 'Phượng Hoàng Ngọc Tiêu', minLevel: 180, minReinc: 2, costLocked: 500 },
]);

const ORB_PRESETS = Object.freeze([
  { index: 0, key: 'tat', orbs: [], aura: 0, name: 'Tắt Linh Châu xoay 360°', minLevel: 1, minReinc: 0, costLocked: 0 },
  { index: 1, key: 'don_chau', orbs: [10610], aura: 0, name: 'Đơn Châu Hộ Thể (1 Châu xoay 360°)', minLevel: 50, minReinc: 0, costLocked: 0 },
  { index: 2, key: 'song_chau', orbs: [10610, 2880], aura: 0, name: 'Song Châu Nhật Nguyệt (2 Châu xoay 360°)', minLevel: 100, minReinc: 0, costLocked: 0 },
  { index: 3, key: 'tam_tai', orbs: [10610, 10610, 10610], aura: 0, name: 'Tam Tài Thần Châu (3 Châu xoay 360°)', minLevel: 150, minReinc: 1, costLocked: 300 },
  { index: 4, key: 'chan_long', orbs: [10610, 2880, 10610], aura: 2882, name: 'Tam Châu + Hào Quang Chân Long', minLevel: 180, minReinc: 2, costLocked: 600 },
  { index: 5, key: 'tran_phap', orbs: [10610, 10610, 10610], aura: 2879, name: 'Tam Châu + Quang Hoàn Trận Pháp', minLevel: 200, minReinc: 4, costLocked: 900 },
  { index: 6, key: 'mon_phai', sectDynamic: true, orbs: [10610, 2880], aura: 2879, name: 'Hào Quang Bản Mệnh 6 Phái (Tự đổi theo Phái)', minLevel: 1, minReinc: 0, costLocked: 0 },
  { index: 7, key: 'phat_quang', orbs: [2880, 10610, 2880], aura: 2882, name: 'Phật Quang Kim Cang Trận (Thiếu Lâm)', minLevel: 30, minReinc: 0, costLocked: 0 },
  { index: 8, key: 'thai_cuc', orbs: [10610, 10610, 10610], aura: 2879, name: 'Thái Cực Bát Quái Kiếm Trận (Toàn Chân)', minLevel: 30, minReinc: 0, costLocked: 0 },
  { index: 9, key: 'han_bang', orbs: [10610, 2881], aura: 10309, name: 'Ngọc Nữ Hàn Băng Quang (Cổ Mộ)', minLevel: 30, minReinc: 0, costLocked: 0 },
  { index: 10, key: 'lac_anh', orbs: [2880, 2881], aura: 10314, name: 'Bích Hải Lạc Anh Trận (Đào Hoa)', minLevel: 30, minReinc: 0, costLocked: 0 },
  { index: 11, key: 'linh_xa', orbs: [2881, 10610, 2881], aura: 10170, name: 'Tây Vực Linh Xà Huyễn Trận (Bạch Đà)', minLevel: 1, minReinc: 0, costLocked: 0 },
  { index: 12, key: 'thanh_hoa', orbs: [2880, 2880, 10610], aura: 10313, name: 'Quang Minh Thánh Hỏa Trận (Minh Giáo)', minLevel: 1, minReinc: 0, costLocked: 0 },
]);

const SECT_AURAS = Object.freeze({
  1: { party: 1, sectName: 'Thiếu Lâm', name: 'Phật Quang Kim Cang Trận', aura: 2882, orbs: [2880, 10610, 2880], presetIndex: 7 },
  2: { party: 2, sectName: 'Toàn Chân', name: 'Thái Cực Bát Quái Kiếm Trận', aura: 2879, orbs: [10610, 10610, 10610], presetIndex: 8 },
  3: { party: 3, sectName: 'Cổ Mộ', name: 'Ngọc Nữ Hàn Băng Quang', aura: 10309, orbs: [10610, 2881], presetIndex: 9 },
  4: { party: 4, sectName: 'Đào Hoa', name: 'Bích Hải Lạc Anh Trận', aura: 10314, orbs: [2880, 2881], presetIndex: 10 },
  5: { party: 5, sectName: 'Bạch Đà', name: 'Tây Vực Linh Xà Huyễn Trận', aura: 10170, orbs: [2881, 10610, 2881], presetIndex: 11 },
  6: { party: 6, sectName: 'Minh Giáo', name: 'Quang Minh Thánh Hỏa Trận', aura: 10313, orbs: [2880, 2880, 10610], presetIndex: 12 },
});

const CATEGORIES = Object.freeze({
  costume: { field: 'costume', label: 'Cẩm Y Thời Trang', cmd: 'ao', list: COSTUMES },
  weapon: { field: 'weapon', label: 'Ảo Hóa Thần Binh', cmd: 'vk', list: WEAPONS },
  back: { field: 'back', label: 'Cung Tiêu Đeo Lưng', cmd: 'lung', list: BACKS },
  orbs: { field: 'orbs', label: 'Linh Châu Hộ Thể 360°', cmd: 'chau', list: ORB_PRESETS },
});

function ensureWardrobe(role) {
  role.wardrobe ||= {
    costume: 0,
    weapon: 0,
    back: 0,
    orbs: -1, // -1 = auto theo tầng Chuyển Sinh; 0 = tắt; 1..5 = preset
    unlocked: [],
  };
  if (!Array.isArray(role.wardrobe.unlocked)) role.wardrobe.unlocked = [];
  if (typeof role.wardrobe.orbs !== 'number') role.wardrobe.orbs = -1;
  return role.wardrobe;
}

function isUnlocked(role, catKey, row) {
  if (!row || row.index === 0) return true;
  const lv = role.level || 1;
  const reinc = role.reincarnation || 0;
  const token = `${catKey}:${row.index}`;
  if (role.wardrobe?.unlocked?.includes(token)) return true;
  if (row.minReinc > 0 && reinc >= row.minReinc) return true;
  if (row.costLocked === 0 && lv >= row.minLevel) return true;
  if (row.minReinc === 0 && lv >= row.minLevel && row.costLocked === 0) return true;
  return false;
}

function setLook(look, kind, avatar) {
  if (!avatar || avatar <= 0) return;
  if (kind === 1 && HOA_SON_CARRIER_MODELS.has(avatar)) return;
  const idx = look.findIndex(e => e.kind === kind);
  if (idx >= 0) look[idx] = { kind, avatar };
  else look.push({ kind, avatar });
}

// Applies wardrobe overrides and Reincarnation 360° orbiting Linh Châu orbs to S116 `look` array.
// Pure and non-invasive: plain test roles without `role.wardrobe` or `role.reincarnation` are untouched!
function applyLooks(role, look) {
  if (!role || (!role.wardrobe && !(role.reincarnation > 0))) return look;
  const w = role.wardrobe;
  const carryingHuashanSword = !!(role.huashan?.sword > 0);

  if (w) {
    const cRow = COSTUMES[w.costume | 0];
    if (cRow && cRow.model > 0) setLook(look, 8, cRow.model);

    const wRow = WEAPONS[w.weapon | 0];
    if (wRow && wRow.model > 0 && !carryingHuashanSword && !HOA_SON_CARRIER_MODELS.has(wRow.model)) {
      setLook(look, 11, wRow.model);
      setLook(look, 1, wRow.model);
    }

    const bRow = BACKS[w.back | 0];
    if (bRow && bRow.model > 0) setLook(look, 5, bRow.model);
  }

  // Resolve 360° orbiting Linh Châu orbs (kinds 41, 42, 43) + optional aura (kind 6)
  const orbMode = w && typeof w.orbs === 'number' ? w.orbs : -1;
  let orbs = [];
  let aura = 0;
  let forceAuraOverride = false;
  if (orbMode > 0 && ORB_PRESETS[orbMode]) {
    const preset = ORB_PRESETS[orbMode];
    if (preset.sectDynamic) {
      const sa = SECT_AURAS[role.party | 0] || SECT_AURAS[1];
      orbs = sa.orbs;
      aura = sa.aura;
      forceAuraOverride = true;
    } else {
      orbs = preset.orbs;
      aura = preset.aura;
      forceAuraOverride = orbMode >= 6;
    }
  } else if (orbMode === -1 && (role.reincarnation | 0) > 0) {
    const rc = role.reincarnation | 0;
    if (rc >= 6) {
      orbs = [10610, 2880, 10610];
      aura = 2882;
    } else if (rc >= 3) {
      orbs = [10610, 10610];
    } else {
      orbs = [10610];
    }
  }

  const orbKinds = [41, 42, 43];
  for (let i = 0; i < orbs.length && i < 3; i++) {
    setLook(look, orbKinds[i], orbs[i]);
  }
  if (aura > 0 && (forceAuraOverride || !look.some(e => e.kind === 6))) {
    setLook(look, 6, aura);
  }
  return look;
}

function selectOption(role, catKey, rawChoice) {
  const cat = CATEGORIES[catKey];
  if (!cat) return { ok: false, message: 'Danh mục ngoại trang không hợp lệ.' };
  const w = ensureWardrobe(role);
  const q = String(rawChoice ?? '').trim().toLowerCase();
  const row = /^\d+$/.test(q)
    ? cat.list.find(x => x.index === Number(q))
    : cat.list.find(x => x.key === q || x.name.toLowerCase().includes(q));
  if (!row) {
    return {
      ok: false,
      message: `Không tìm thấy mẫu [${rawChoice}] trong ${cat.label}. Gõ /ngoaitrang để xem danh sách mã số!`,
    };
  }
  if (!isUnlocked(role, catKey, row)) {
    const locked = role.wallet?.locked || 0;
    const gold = role.wallet?.gold || 0;
    if (row.costLocked > 0 && locked + gold >= row.costLocked) {
      role.wallet ||= { gold: 0, locked: 0 };
      const fromLocked = Math.min(role.wallet.locked || 0, row.costLocked);
      const fromGold = row.costLocked - fromLocked;
      role.wallet.locked = (role.wallet.locked || 0) - fromLocked;
      role.wallet.gold = (role.wallet.gold || 0) - fromGold;
      const token = `${catKey}:${row.index}`;
      if (!w.unlocked.includes(token)) w.unlocked.push(token);
      w[cat.field] = row.index;
      return {
        ok: true,
        unlockedNow: true,
        cost: row.costLocked,
        row,
        message: `✨ Đã mở khóa vĩnh viễn & khoác ngay ${cat.label} 【${row.name}】 (-${row.costLocked} TP Khóa/TP)!`,
      };
    }
    const conds = [];
    if (row.minLevel > 1) conds.push(`Cấp ${row.minLevel}+`);
    if (row.minReinc > 0) conds.push(`Chuyển Sinh Tầng ${row.minReinc}+`);
    if (row.costLocked > 0) conds.push(`hoặc ${row.costLocked} TP Khóa để mở khóa tức thì`);
    return {
      ok: false,
      message: `Mẫu 【${row.name}】 yêu cầu ${conds.join(' / ')}.`,
    };
  }
  w[cat.field] = row.index;
  return {
    ok: true,
    unlockedNow: false,
    cost: 0,
    row,
    message: row.index === 0
      ? `Đã chuyển ${cat.label} về mặc định theo trang bị.`
      : `✨ Đã khoác ${cat.label}: 【${row.name}】!`,
  };
}

function randomize(role) {
  const w = ensureWardrobe(role);
  const pickUnlocked = (catKey, list) => {
    const avail = list.filter(r => r.index > 0 && isUnlocked(role, catKey, r));
    return avail.length ? avail[Math.floor(Math.random() * avail.length)] : list[1] || list[0];
  };
  const c = pickUnlocked('costume', COSTUMES);
  const wp = pickUnlocked('weapon', WEAPONS);
  const b = pickUnlocked('back', BACKS);
  const oAvail = ORB_PRESETS.filter(r => r.index > 0 && isUnlocked(role, 'orbs', r));
  const o = oAvail.length ? oAvail[Math.floor(Math.random() * oAvail.length)] : null;
  w.costume = c.index;
  w.weapon = wp.index;
  w.back = b.index;
  if (o) w.orbs = o.index;
  return { costume: c, weapon: wp, back: b, orbs: o };
}

function resetAll(role) {
  const w = ensureWardrobe(role);
  w.costume = 0;
  w.weapon = 0;
  w.back = 0;
  w.orbs = (role.reincarnation | 0) > 0 ? -1 : 0;
  return w;
}

function describeSummary(role) {
  const w = ensureWardrobe(role);
  const fmtList = (catKey, list, activeIdx) =>
    list
      .map(r => {
        const active = r.index === activeIdx ? '★' : '';
        const open = isUnlocked(role, catKey, r);
        const tag = open ? '' : r.costLocked ? `[${r.costLocked}TP]` : `[Cấp ${r.minLevel}]`;
        return `${active}${r.index}:${r.name}${tag}`;
      })
      .join(' · ');
  const orbActive = w.orbs === -1 ? ((role.reincarnation | 0) > 0 ? 'Tự động Chuyển Sinh' : '0') : w.orbs;
  return [
    `👑 【Tủ Ngoại Trang & Linh Châu 360°】 (Không ảnh hưởng chỉ số trang bị chiến đấu):`,
    ` • Áo Cẩm Y (/ngoaitrang ao <0..8>): ${fmtList('costume', COSTUMES, w.costume)}`,
    ` • Thần Binh (/ngoaitrang vk <0..5>): ${fmtList('weapon', WEAPONS, w.weapon)}`,
    ` • Đeo Lưng (/ngoaitrang lung <0..5>): ${fmtList('back', BACKS, w.back)}`,
    ` • Linh Châu & Hào Quang Phái (/ngoaitrang chau <0..12> hoặc /haoquang [phai|1..6|tat], đang bật: ${orbActive}): ${fmtList('orbs', ORB_PRESETS, w.orbs)}`,
    ` • Phối nhanh: /ngoaitrang ngau (Phối ngẫu nhiên cực phẩm) · /ngoaitrang macdinh (Về trang bị gốc)`,
  ];
}

module.exports = {
  COSTUMES,
  WEAPONS,
  BACKS,
  ORB_PRESETS,
  SECT_AURAS,
  CATEGORIES,
  HOA_SON_CARRIER_MODELS,
  ensureWardrobe,
  isUnlocked,
  applyLooks,
  selectOption,
  randomize,
  resetAll,
  describeSummary,
};
