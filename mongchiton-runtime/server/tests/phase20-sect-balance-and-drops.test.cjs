const { test } = require('node:test');
const assert = require('node:assert/strict');
const sectBalance = require('../src/combat/sect-balance.cjs');
const { itemDefinitions } = require('../src/gameplay/inventory.cjs');

test('Phase 20: All 6 sects have balanced multipliers, valid Lv120 gear drops, and high-level 250-500 scaling', () => {
  const byId = new Map(itemDefinitions.map((d) => [d.id, d]));

  for (let p = 1; p <= 6; p++) {
    const spec = sectBalance.SECT_BALANCE[p];
    assert.ok(spec, `missing balance entry for party ${p}`);
    assert.ok(spec.single >= 1.0 && spec.single <= 1.15);
    assert.ok(spec.ranged >= 1.0 && spec.ranged <= 1.15);
    assert.ok(spec.aoe >= 1.0 && spec.aoe <= 1.15);
    assert.ok(spec.boss >= 1.0 && spec.boss <= 1.12);
    assert.ok(byId.has(spec.weapon), `party ${p} weapon ${spec.weapon} missing in catalog`);
    assert.ok(byId.has(spec.armor), `party ${p} armor ${spec.armor} missing in catalog`);
    assert.equal(byId.get(spec.weapon).party, p);
    assert.equal(byId.get(spec.armor).party, p);
  }

  for (const m of sectBalance.HIGH_TIER_MATERIALS) {
    assert.ok(byId.has(m.id), `material ${m.id} missing in catalog`);
  }

  // Lv 1..249 tierScale stays 1.0; Lv 250..500 scales smoothly up to 1.25
  assert.equal(sectBalance.tierScale(1), 1.0);
  assert.equal(sectBalance.tierScale(249), 1.0);
  assert.ok(sectBalance.tierScale(250) >= 1.08 && sectBalance.tierScale(250) <= 1.09);
  assert.ok(sectBalance.tierScale(400) >= 1.16 && sectBalance.tierScale(400) <= 1.17);
  assert.equal(sectBalance.tierScale(500), 1.25);

  // Verify no sect massively out-DPSes the others at Lv 300 on the same skill order
  const dps = [];
  for (let p = 1; p <= 6; p++) {
    const res = sectBalance.evaluateHit({
      caster: { party: p, level: 300, combat: {} },
      target: { maxHp: 5_000_000, isBoss: true },
      skill: { id: 51000 + p * 10 + 3, party: p, showOrder: 3 },
      skillLevel: 120,
      now: 1000,
      advanceCombo: false,
    });
    dps.push(res.multiplier);
  }
  const spread = Math.max(...dps) / Math.min(...dps);
  assert.ok(spread <= 1.15, `6-sect base AoE boss DPS spread too wide: ${spread.toFixed(3)} (${dps.join(',')})`);
});

test('Phase 20: Bạch Đà Linh Xà combo & Minh Giáo Thánh Hỏa burst scale cleanly at Lv 250-500', () => {
  // Bạch Đà (party=5): chaining 51051 -> 51052 triggers Linh Xà Độc synergy + poison refresh
  const bdRole = { party: 5, level: 320, combat: {} };
  const h1 = sectBalance.evaluateHit({
    caster: bdRole,
    target: { maxHp: 2_000_000, isBoss: true },
    skill: { id: 51051, party: 5, showOrder: 1 },
    skillLevel: 120,
    hasPoison: false,
    now: 1000,
  });
  assert.equal(h1.comboTag, '');
  const h2 = sectBalance.evaluateHit({
    caster: bdRole,
    target: { maxHp: 2_000_000, isBoss: true },
    skill: { id: 51052, party: 5, showOrder: 2 },
    skillLevel: 120,
    hasPoison: true,
    now: 2500,
  });
  assert.equal(h2.comboTag, 'linh_xa_doc');
  assert.equal(h2.applyPoison, true);
  assert.ok(h2.multiplier > h1.multiplier, 'venom combo boosts Bạch Đà output');

  // Minh Giáo (party=6): every 3rd consecutive sect cast detonates Thánh Hỏa Bộc Phát
  const mgRole = { party: 6, level: 450, combat: {} };
  const m1 = sectBalance.evaluateHit({
    caster: mgRole,
    target: { maxHp: 8_000_000, isBoss: true },
    skill: { id: 51061, party: 6, showOrder: 1 },
    skillLevel: 150,
    now: 1000,
  });
  const m2 = sectBalance.evaluateHit({
    caster: mgRole,
    target: { maxHp: 8_000_000, isBoss: true },
    skill: { id: 51062, party: 6, showOrder: 2 },
    skillLevel: 150,
    now: 2000,
  });
  const m3Base = sectBalance.evaluateHit({
    caster: { party: 6, level: 450, combat: {} },
    target: { maxHp: 8_000_000, isBoss: true },
    skill: { id: 51063, party: 6, showOrder: 3 },
    skillLevel: 150,
    now: 3000,
    advanceCombo: false,
  });
  const m3 = sectBalance.evaluateHit({
    caster: mgRole,
    target: { maxHp: 8_000_000, isBoss: true },
    skill: { id: 51063, party: 6, showOrder: 3 },
    skillLevel: 150,
    now: 3000,
  });
  assert.equal(m1.comboTag, '');
  assert.equal(m2.comboTag, '');
  assert.equal(m3.comboTag, 'thanh_hoa_boc_phat');
  assert.ok(Math.abs(m3.multiplier / m3Base.multiplier - 1.26) < 0.001, `expected exact +26% sacred fire surge, got ${(m3.multiplier / m3Base.multiplier).toFixed(4)}`);

  // Expired combo window resets safely
  const m4 = sectBalance.evaluateHit({
    caster: mgRole,
    target: { maxHp: 8_000_000, isBoss: true },
    skill: { id: 51061, party: 6, showOrder: 1 },
    skillLevel: 150,
    now: 20000,
  });
  assert.equal(m4.comboTag, '');
  assert.equal(mgRole.combat.sectCombo.count, 1);
});

test('Phase 20: High-level divine gear extra drops stay dormant below Lv 220 and match player sect at Lv 220-500', () => {
  // Below Lv 220 -> zero extra drops
  assert.deepEqual(
    sectBalance.rollHighTierGearDrops({ party: 5 }, { level: 219, maxHp: 5000000, isBoss: true }, 20310, () => 0.01),
    [],
  );

  // Lv 450–500 boss with guaranteed low RNG drops sect-specific Hong Hoang Divine Weapon (Bạch Đà 101975, Minh Giáo 101976)
  const bdDrop = sectBalance.rollHighTierGearDrops({ party: 5 }, { level: 450, maxHp: 8_000_000, isBoss: true }, 20325, () => 0.05);
  assert.equal(bdDrop.length, 1);
  assert.equal(bdDrop[0].itemId, 101975);
  assert.equal(bdDrop[0].rare, true);

  const mgDrop = sectBalance.rollHighTierGearDrops({ party: 6 }, { level: 500, maxHp: 9_800_000, isBoss: true }, 20326, () => 0.05);
  assert.equal(mgDrop.length, 1);
  assert.equal(mgDrop[0].itemId, 101976);
  assert.equal(mgDrop[0].quality, 6);

  // High RNG produces no drop even on Lv 500 boss
  assert.deepEqual(
    sectBalance.rollHighTierGearDrops({ party: 6 }, { level: 500, maxHp: 9_800_000, isBoss: true }, 20326, () => 0.99),
    [],
  );
});
