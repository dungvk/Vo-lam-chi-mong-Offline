// Shipped client: S.PveCombo (0x94c), decoded/main.js G$ / pvemore.
// The 10-second chaining window is a local gameplay rule, not a captured table.
// Body: u32 count, u8 level, u32 window ms, u32 remain ms, u8 batch, u8 n×u32 victims. The client
// stores `level` but nothing reads it. Every 10th kill one-shots an ordinary monster (damage() below),
// and real players earn server-side Combo Streak Milestone rewards at 50 / 100 / 200 / 350 / 500 / 1000.
const monsterModels = require('../../../resolved-data/volamcm/monster-models.json');
const WINDOW_MS = 10000;
const MILESTONES = Object.freeze({
  50:   { expMult: 350,  copper: 150_000,   zhenqi: 1500,  lockedGold: 30,  broadcast: false },
  100:  { expMult: 800,  copper: 350_000,   zhenqi: 3500,  lockedGold: 80,  broadcast: false },
  200:  { expMult: 1800, copper: 800_000,   zhenqi: 8000,  lockedGold: 180, broadcast: true  },
  350:  { expMult: 3200, copper: 1_500_000, zhenqi: 15000, lockedGold: 320, broadcast: true  },
  500:  { expMult: 5500, copper: 3_000_000, zhenqi: 28000, lockedGold: 600, broadcast: true  },
  1000: { expMult: 12000, copper: 8_000_000, zhenqi: 65000, lockedGold: 1500, broadcast: true },
});

function createCombo({send, now = Date.now, changed = () => {}, onMilestone = null}) {
  function packet(ws, state, victim) {
    const remaining = state ? Math.max(0, state.until - now()) : 0;
    send(ws, 0x94c, w => {
      w.u32(state?.count || 0).u8(0).u32(WINDOW_MS).u32(remaining)
        .u8(victim ? 1 : 0).u8(victim ? 1 : 0);
      if (victim) w.u32(victim);
    });
  }
  function reset(ws, force = false) {
    if (!ws.pveCombo && !force) return;
    delete ws.pveCombo;
    if (ws.role) delete ws.role.pveComboUntil;
    packet(ws, null);
    changed(ws);
  }
  function tick(ws) {
    const state = ws.pveCombo;
    if (state && (now() >= state.until || state.scene !== ws.role.scene ||
        (ws.role.combat?.hp ?? 1) <= 0)) reset(ws);
  }
  function kill(ws, victim) {
    tick(ws);
    if ((ws.role.combat?.hp ?? 1) <= 0) return;
    const state = ws.pveCombo ||= {count: 0, scene: ws.role.scene, until: 0};
    state.count = Math.min(0xffffffff, state.count + 1);
    state.until = now() + WINDOW_MS;
    const first = !ws.role.pveComboUntil || ws.role.pveComboUntil <= now();
    ws.role.pveComboUntil = state.until;
    ws.role.pveBestCombo = Math.max(ws.role.pveBestCombo || 0, state.count);
    packet(ws, state, victim);
    if (first) changed(ws);
    const spec = MILESTONES[state.count];
    if (spec && onMilestone && !ws.isBot) {
      onMilestone(ws, state.count, spec);
    }
  }
  function damage(ws, victim, normal) {
    tick(ws);
    // Every tenth eligible kill finishes an ordinary monster on a successful
    // attack. Bosses, guards and training dummies never receive this bonus.
    const model = monsterModels[victim.cfgId];
    return normal > 0 && ws.pveCombo?.count % 10 === 9 && victim.exp > 0 &&
      victim.cfgId > 0 && ![2456,2457].includes(victim.cfgId) &&
      !victim.boss && model?.type === 1 ? Math.max(normal, victim.hp) : normal;
  }
  return {kill, tick, reset, damage};
}
module.exports = {createCombo, WINDOW_MS, MILESTONES};
