// Cân bằng sát thương, hiệu ứng combo môn phái & tỷ lệ rơi thần trang cấp 220–500 cho đủ 6 phái:
//   1: Thiếu Lâm  2: Toàn Chân  3: Cổ Mộ  4: Đào Hoa  5: Bạch Đà  6: Minh Giáo
// Thiết kế ADD-SAFE: giữ nguyên trải nghiệm Lv 1–249 và mở khóa hiệu ứng bứt phá/thần trang rõ nét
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
 * Evaluates sect-specific damage multiplier & combo buffs for a cast.
 * Mutates only `caster.combat.sectCombo` when casting a matching sect skill.
 */
function evaluateHit({ caster, target, skill, skillLevel = 0, hasPoison = false, now = Date.now(), advanceCombo = true }) {
  const party = Number(caster?.party) || 0;
  const sect = SECT_BALANCE[party];
  if (!sect || !skill || skill.party !== party) {
    return { multiplier: 1, comboTag: '', applyPoison: false };
  }

  const order = Number(skill.showOrder) || 0;
  const lv = Number(caster?.level) || 1;
  const inc = skillIncById.get(skill.id) || 0;
  const skillScale = Math.min(1.85, 1 + Math.max(0, Number(skillLevel) || 0) * inc * 0.5);
  let mult = orderMultiplier(sect, order) * skillScale * tierScale(lv);

  const isBossTarget = !!(target?.isBoss || target?.boss || (target?.maxHp || 0) >= 1_000_000);
  if (isBossTarget) mult *= sect.boss;

  let comboTag = '';
  let applyPoison = false;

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
      // Minh Giáo — Thánh Hỏa Bộc Phát: every 3rd consecutive sect cast detonates sacred fire
      if (nextCount % 3 === 0) {
        const fireBonus = lv >= 400 ? 0.26 : lv >= 250 ? 0.22 : 0.16;
        mult *= 1 + fireBonus;
        comboTag = 'thanh_hoa_boc_phat';
      }
    }
  }

  return { multiplier: Math.min(3.5, mult), comboTag, applyPoison };
}

/**
 * Rolls high-level divine gear & sect materials for Lv 220–500 monsters/bosses.
 * Plugs straight into `drops.cjs` extraDrops pipeline.
 */
function rollHighTierGearDrops(role, monster, _sceneId = 0, random = Math.random) {
  const mLv = Number(monster?.level) || 1;
  if (mLv < 220) return [];
  const party = Number(role?.party) || 1;
  const sect = SECT_BALANCE[party] || SECT_BALANCE[1];
  const isBoss = !!(monster?.isBoss || monster?.boss || (monster?.maxHp || 0) >= 1_000_000);
  const cosmic = mLv >= 350;
  const chance = isBoss ? (cosmic ? 0.6 : 0.35) : (cosmic ? 0.06 : 0.035);
  if (random() >= chance) return [];

  const out = [];
  // 1. Roll sect-matched Lv 120 weapon/armor (higher weight on bosses & Lv 400+ encounters)
  const gearChance = isBoss ? (mLv >= 400 ? 0.72 : 0.48) : (cosmic ? 0.22 : 0.14);
  if (random() < gearChance) {
    const pickId = random() < 0.55 ? sect.weapon : sect.armor;
    out.push({
      itemId: pickId,
      count: 1,
      quality: 4,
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
  COMBO_WINDOW_MS,
  HIGH_TIER_MATERIALS,
  tierScale,
  evaluateHit,
  rollHighTierGearDrops,
};
