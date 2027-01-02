// Cân bằng sát thương, hiệu ứng combo môn phái, bộ Thần Binh Hồng Hoang Trấn Phái (Bậc 220 · 320 · 450)
// & tỷ lệ rơi thần trang cấp 220–500 cho đủ 6 phái:
//   1: Thiếu Lâm  2: Toàn Chân  3: Cổ Mộ  4: Đào Hoa  5: Bạch Đà  6: Minh Giáo
// Thiết kế ADD-SAFE: giữ nguyên trải nghiệm Lv 1–249 và mở khóa hiệu ứng bứt phá/kiếm khí thần binh rõ nét
// cho các bản đồ Đại Lục, Tam Giới, 33 Thiên, Vũ Trụ & Hỗn Độn (Lv 220–500).
const skillEffects = require('../../config/skill-effects.json');

const skillIncById = new Map(
  (skillEffects.skills || [])
    .filter((s) => s.effect === 'faction_attack')
    .map((s) => [s.id, Number(s.parameters?.damage_increment_per_level) || 0]),
);

const COMBO_WINDOW_MS = 6000;

const SECT_BALANCE = Object.freeze({
  1: { name: 'Thiếu Lâm', single: 1.04, ranged: 1.02, aoe: 1.08, boss: 1.04, weapon: 101711, armor: 103711 },
  2: { name: 'Toàn Chân', single: 1.06, ranged: 1.07, aoe: 1.04, boss: 1.05, weapon: 101721, armor: 103721 },
  3: { name: 'Cổ Mộ',     single: 1.05, ranged: 1.10, aoe: 1.04, boss: 1.05, weapon: 101731, armor: 103731 },
  4: { name: 'Đào Hoa',   single: 1.03, ranged: 1.08, aoe: 1.09, boss: 1.04, weapon: 101741, armor: 103741 },
  5: { name: 'Bạch Đà',   single: 1.05, ranged: 1.11, aoe: 1.10, boss: 1.06, weapon: 101751, armor: 103751 },
  6: { name: 'Minh Giáo', single: 1.11, ranged: 1.08, aoe: 1.12, boss: 1.08, weapon: 101761, armor: 103761 },
});

// 18 Thần Binh Hồng Hoang Trấn Phái (6 phái × 3 bậc: 220 Thái Cổ · 320 Tiên Thiên · 450 Hồng Hoang Chí Tôn).
const DIVINE_WEAPON_LIST = Object.freeze([
  // Bậc 220 — Thái Cổ Trấn Phái (quality 5, kích hoạt Kiếm Khí mỗi đòn thứ 3)
  { id: 101811, party: 1, tier: 1, grade: 220, quality: 5, name: 'Đạt Ma Phục Ma Trượng', passiveKey: 'kim_cang_phat_no', passiveName: 'Kim Cang Phật Nộ', dmgBonus: 0.10, cadence: 3, swordQiShare: 0.24, healPct: 0.02, forcePoison: false, fastSacredFire: false },
  { id: 101821, party: 2, tier: 1, grade: 220, quality: 5, name: 'Thái Cực Chân Vũ Kiếm', passiveKey: 'that_tinh_kiem_khi', passiveName: 'Thất Tinh Kiếm Khí', dmgBonus: 0.11, cadence: 3, swordQiShare: 0.26, healPct: 0, forcePoison: false, fastSacredFire: false },
  { id: 101831, party: 3, tier: 1, grade: 220, quality: 5, name: 'Băng Phách Hàn Ngọc Hoàn', passiveKey: 'ngoc_nu_han_suong', passiveName: 'Ngọc Nữ Hàn Sương', dmgBonus: 0.11, cadence: 3, swordQiShare: 0.26, healPct: 0, forcePoison: false, fastSacredFire: false },
  { id: 101841, party: 4, tier: 1, grade: 220, quality: 5, name: 'Bích Hải Triều Sinh Thích', passiveKey: 'lac_anh_kiem_vu', passiveName: 'Lạc Anh Kiếm Vũ', dmgBonus: 0.11, cadence: 3, swordQiShare: 0.26, healPct: 0, forcePoison: false, fastSacredFire: false },
  { id: 101851, party: 5, tier: 1, grade: 220, quality: 5, name: 'Vạn Độc Linh Xà Phiến', passiveKey: 'huyet_xa_thuc_tam', passiveName: 'Huyết Xà Thực Tâm', dmgBonus: 0.11, cadence: 3, swordQiShare: 0.26, healPct: 0, forcePoison: true, fastSacredFire: false },
  { id: 101861, party: 6, tier: 1, grade: 220, quality: 5, name: 'Cửu Dương Liệt Diễm Đao', passiveKey: 'can_khon_liet_hoa', passiveName: 'Càn Khôn Liệt Hỏa', dmgBonus: 0.11, cadence: 3, swordQiShare: 0.27, healPct: 0, forcePoison: false, fastSacredFire: false },

  // Bậc 320 — Tiên Thiên Thần Binh (quality 5, kích hoạt Kiếm Khí mỗi đòn thứ 3)
  { id: 101911, party: 1, tier: 2, grade: 320, quality: 5, name: 'Đại Nhật Như Lai Thần Trượng', passiveKey: 'dai_nhat_kim_cang', passiveName: 'Đại Nhật Kim Cang Khí', dmgBonus: 0.17, cadence: 3, swordQiShare: 0.34, healPct: 0.03, forcePoison: false, fastSacredFire: false },
  { id: 101921, party: 2, tier: 2, grade: 320, quality: 5, name: 'Thuần Dương Tiên Thiên Thần Kiếm', passiveKey: 'van_kiem_quy_tong', passiveName: 'Vạn Kiếm Quy Tông', dmgBonus: 0.18, cadence: 3, swordQiShare: 0.36, healPct: 0, forcePoison: false, fastSacredFire: false },
  { id: 101931, party: 3, tier: 2, grade: 320, quality: 5, name: 'Cửu Âm Huyền Thiên Thần Hoàn', passiveKey: 'cuu_am_tuyet_anh', passiveName: 'Cửu Âm Tuyệt Ảnh Khí', dmgBonus: 0.18, cadence: 3, swordQiShare: 0.36, healPct: 0, forcePoison: false, fastSacredFire: false },
  { id: 101941, party: 4, tier: 2, grade: 320, quality: 5, name: 'Đông Tà Tinh Hà Thần Thích', passiveKey: 'tinh_ha_ky_mon', passiveName: 'Tinh Hà Kỳ Môn Vũ', dmgBonus: 0.18, cadence: 3, swordQiShare: 0.36, healPct: 0, forcePoison: false, fastSacredFire: false },
  { id: 101951, party: 5, tier: 2, grade: 320, quality: 5, name: 'Tây Độc Thiên Yêu Thần Phiến', passiveKey: 'thien_yeu_doc_long', passiveName: 'Thiên Yêu Độc Long Khí', dmgBonus: 0.18, cadence: 3, swordQiShare: 0.36, healPct: 0, forcePoison: true, fastSacredFire: false },
  { id: 101961, party: 6, tier: 2, grade: 320, quality: 5, name: 'Quang Minh Càn Khôn Thần Đao', passiveKey: 'quang_minh_phan_thien', passiveName: 'Quang Minh Phần Thiên Trảm', dmgBonus: 0.18, cadence: 3, swordQiShare: 0.37, healPct: 0, forcePoison: false, fastSacredFire: false },

  // Bậc 450 — Hồng Hoang Chí Tôn Thần Binh (quality 6, kích hoạt Kiếm Khí mỗi đòn thứ 2!)
  { id: 101971, party: 1, tier: 3, grade: 450, quality: 6, name: 'Hồng Hoang Hỗn Độn Phật Hoàng Trượng', passiveKey: 'van_phat_trieu_tong', passiveName: 'Hồng Hoang Vạn Phật Triều Tông', dmgBonus: 0.26, cadence: 2, swordQiShare: 0.45, healPct: 0.04, forcePoison: false, fastSacredFire: false },
  { id: 101972, party: 2, tier: 3, grade: 450, quality: 6, name: 'Hồng Hoang Khai Thiên Thái Thượng Kiếm', passiveKey: 'thai_thuong_khai_thien', passiveName: 'Thái Thượng Khai Thiên Kiếm', dmgBonus: 0.27, cadence: 2, swordQiShare: 0.48, healPct: 0, forcePoison: false, fastSacredFire: false },
  { id: 101973, party: 3, tier: 3, grade: 450, quality: 6, name: 'Hồng Hoang Thái Âm Tuyệt Thần Hoàn', passiveKey: 'thai_am_tuyet_than', passiveName: 'Thái Âm Tuyệt Thần Khí', dmgBonus: 0.27, cadence: 2, swordQiShare: 0.48, healPct: 0.02, forcePoison: false, fastSacredFire: false },
  { id: 101974, party: 4, tier: 3, grade: 450, quality: 6, name: 'Hồng Hoang Chu Thiên Tinh Đấu Thích', passiveKey: 'chu_thien_tinh_dau', passiveName: 'Chu Thiên Tinh Đấu Sát', dmgBonus: 0.27, cadence: 2, swordQiShare: 0.48, healPct: 0, forcePoison: false, fastSacredFire: false },
  { id: 101975, party: 5, tier: 3, grade: 450, quality: 6, name: 'Hồng Hoang Vạn Cổ Tổ Xà Thần Phiến', passiveKey: 'to_xa_phe_thien', passiveName: 'Hồng Hoang Tổ Xà Phệ Thiên', dmgBonus: 0.28, cadence: 2, swordQiShare: 0.48, healPct: 0, forcePoison: true, fastSacredFire: false },
  { id: 101976, party: 6, tier: 3, grade: 450, quality: 6, name: 'Hồng Hoang Bất Diệt Thánh Hỏa Thần Đao', passiveKey: 'bat_diet_thanh_viem', passiveName: 'Bất Diệt Thánh Viêm', dmgBonus: 0.28, cadence: 2, swordQiShare: 0.50, healPct: 0, forcePoison: false, fastSacredFire: true },
]);

const DIVINE_WEAPONS = new Map(DIVINE_WEAPON_LIST.map((w) => [w.id, w]));
const DIVINE_WEAPONS_BY_SECT = new Map([1, 2, 3, 4, 5, 6].map((p) => [
  p,
  DIVINE_WEAPON_LIST.filter((w) => w.party === p).sort((a, b) => a.grade - b.grade),
]));

function getEquippedDivineWeapon(role) {
  const party = Number(role?.party) || 0;
  const worn = (role?.inventory?.slots || []).find((it) => it && it.slot === 1);
  if (!worn) return null;
  const spec = DIVINE_WEAPONS.get(worn.id);
  return spec && spec.party === party ? spec : null;
}

const HIGH_TIER_MATERIALS = Object.freeze([
  { id: 9150, count: [2, 5], quality: 2, rare: false, weight: 4 }, // Đá Huyền Hoàng
  { id: 1213, count: [2, 4], quality: 2, rare: false, weight: 4 }, // Long Châu
  { id: 9221, count: [1, 1], quality: 3, rare: true,  weight: 2 }, // Rương Tử Kim
  { id: 9222, count: [1, 1], quality: 4, rare: true,  weight: 1 }, // Rương Kim Cương
  { id: 40826, count: [1, 2], quality: 4, rare: true, weight: 1 }, // Chuyển Chức Huyền Thiết
]);

function tierScale(level) {
  const lv = Math.max(1, Number(level) || 1);
  if (lv < 250) return 1.0;
  if (lv < 400) return 1.0 + 0.08 + ((lv - 250) / 150) * 0.08; // 1.08 -> 1.16
  return 1.0 + 0.16 + Math.min(1, (lv - 400) / 100) * 0.09;   // 1.16 -> 1.25
}

function orderMultiplier(sect, showOrder) {
  if (showOrder === 1) return sect.single;
  if (showOrder === 2) return sect.ranged;
  if (showOrder === 3) return sect.aoe;
  return 1.0;
}

/**
 * Evaluates sect-specific damage multiplier, combo buffs & Hong Hoang Divine Weapon sword-qi procs.
 * Mutates only `caster.combat.sectCombo` when casting a matching sect skill.
 */
function evaluateHit({ caster, target, skill, skillLevel = 0, hasPoison = false, now = Date.now(), advanceCombo = true }) {
  const party = Number(caster?.party) || 0;
  const sect = SECT_BALANCE[party];
  if (!sect || !skill || skill.party !== party) {
    return { multiplier: 1, comboTag: '', applyPoison: false, weaponProc: null };
  }

  const order = Number(skill.showOrder) || 0;
  const lv = Number(caster?.level) || 1;
  const inc = skillIncById.get(skill.id) || 0;
  const skillScale = Math.min(1.85, 1 + Math.max(0, Number(skillLevel) || 0) * inc * 0.5);
  let mult = orderMultiplier(sect, order) * skillScale * tierScale(lv);

  const isBossTarget = !!(target?.isBoss || target?.boss || (target?.maxHp || 0) >= 1_000_000);
  if (isBossTarget) mult *= sect.boss;

  const divine = getEquippedDivineWeapon(caster);
  if (divine) {
    mult *= 1 + divine.dmgBonus;
  }

  let comboTag = '';
  let applyPoison = false;
  let weaponProc = null;

  if (advanceCombo) {
    caster.combat ||= {};
    const prev = caster.combat.sectCombo;
    const within = prev && now - prev.at <= COMBO_WINDOW_MS && prev.party === party;
    const nextCount = within ? prev.count + 1 : 1;
    const lastSkillId = within ? prev.lastSkillId : 0;
    caster.combat.sectCombo = { party, count: nextCount, lastSkillId: skill.id, at: now };

    if (party === 5) {
      // Bạch Đà — Linh Xà Huyễn Độc combo: hitting a poisoned target or chaining distinct sect skills
      const chained = lastSkillId > 0 && lastSkillId !== skill.id;
      if (hasPoison || chained) {
        const venomBonus = lv >= 400 ? 0.22 : lv >= 250 ? 0.18 : 0.12;
        mult *= 1 + venomBonus;
        comboTag = 'linh_xa_doc';
        applyPoison = order === 2 || order === 3;
      }
    } else if (party === 6) {
      // Minh Giáo — Thánh Hỏa Bộc Phát: every 3rd consecutive sect cast (or every 2nd with Bậc 450 Hồng Hoang Thần Đao!)
      const fireCadence = divine?.fastSacredFire ? 2 : 3;
      if (nextCount % fireCadence === 0) {
        const fireBonus = lv >= 400 ? 0.26 : lv >= 250 ? 0.22 : 0.16;
        mult *= 1 + fireBonus;
        comboTag = 'thanh_hoa_boc_phat';
      }
    }

    if (divine && nextCount % divine.cadence === 0) {
      if (divine.forcePoison) applyPoison = true;
      if (!comboTag) comboTag = divine.passiveKey;
      weaponProc = {
        weaponId: divine.id,
        tier: divine.tier,
        grade: divine.grade,
        passiveKey: divine.passiveKey,
        passiveName: divine.passiveName,
        burst: true,
        swordQiShare: divine.swordQiShare,
        healPct: divine.healPct,
      };
    }
  } else if (divine) {
    // Secondary AoE victims of the same cast still benefit from active burst state on caster.combat.sectCombo
    const curCount = caster?.combat?.sectCombo?.count || 0;
    if (curCount > 0 && curCount % divine.cadence === 0) {
      if (divine.forcePoison) applyPoison = true;
      weaponProc = {
        weaponId: divine.id,
        tier: divine.tier,
        grade: divine.grade,
        passiveKey: divine.passiveKey,
        passiveName: divine.passiveName,
        burst: true,
        swordQiShare: divine.swordQiShare,
        healPct: 0,
      };
    }
  }

  return { multiplier: Math.min(4.2, mult), comboTag, applyPoison, weaponProc };
}

/**
 * Rolls high-level divine gear, Hong Hoang Divine Weapons (Grades 220/320/450) & sect materials
 * for Lv 220–500 monsters/bosses. Plugs straight into `drops.cjs` extraDrops pipeline.
 */
function rollHighTierGearDrops(role, monster, _sceneId = 0, random = Math.random) {
  const mLv = Number(monster?.level) || 1;
  if (mLv < 220) return [];
  const party = Number(role?.party) || 1;
  const sect = SECT_BALANCE[party] || SECT_BALANCE[1];
  const sectDivine = DIVINE_WEAPONS_BY_SECT.get(party) || DIVINE_WEAPONS_BY_SECT.get(1);
  const isBoss = !!(monster?.isBoss || monster?.boss || (monster?.maxHp || 0) >= 1_000_000);
  const cosmic = mLv >= 350;
  const chance = isBoss ? (cosmic ? 0.6 : 0.35) : (cosmic ? 0.06 : 0.035);
  if (random() >= chance) return [];

  const out = [];
  const gearChance = isBoss ? (mLv >= 400 ? 0.72 : 0.48) : (cosmic ? 0.22 : 0.14);
  if (random() < gearChance) {
    // Select Divine Weapon tier based on monster level & boss encounter
    let pickId = sect.weapon;
    let pickQuality = 4;
    if (random() < 0.58) {
      if (isBoss && mLv >= 450 && sectDivine[2]) {
        pickId = sectDivine[2].id;      // Bậc 450 Hồng Hoang Chí Tôn
        pickQuality = 6;
      } else if ((isBoss && mLv >= 320) || (mLv >= 380 && random() < 0.45)) {
        pickId = sectDivine[1].id;      // Bậc 320 Tiên Thiên Thần Binh
        pickQuality = 5;
      } else if (mLv >= 220 && (isBoss || random() < 0.65)) {
        pickId = sectDivine[0].id;      // Bậc 220 Thái Cổ Thần Binh
        pickQuality = 5;
      }
    } else {
      pickId = sect.armor;
    }
    out.push({
      itemId: pickId,
      count: 1,
      quality: pickQuality,
      rare: true,
      category: 'equip',
    });
  } else {
    const total = HIGH_TIER_MATERIALS.reduce((s, e) => s + e.weight, 0);
    let r = random() * total;
    let chosen = HIGH_TIER_MATERIALS[0];
    for (const entry of HIGH_TIER_MATERIALS) {
      if ((r -= entry.weight) < 0) { chosen = entry; break; }
    }
    const [lo, hi] = chosen.count;
    out.push({
      itemId: chosen.id,
      count: lo + Math.floor(random() * (hi - lo + 1)),
      quality: chosen.quality,
      rare: chosen.rare,
      category: 'material',
    });
  }
  return out;
}

module.exports = {
  SECT_BALANCE,
  DIVINE_WEAPON_LIST,
  DIVINE_WEAPONS,
  DIVINE_WEAPONS_BY_SECT,
  COMBO_WINDOW_MS,
  HIGH_TIER_MATERIALS,
  getEquippedDivineWeapon,
  tierScale,
  evaluateHit,
  rollHighTierGearDrops,
};
