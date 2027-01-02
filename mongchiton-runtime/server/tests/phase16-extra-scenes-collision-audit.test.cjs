const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadScenes } = require('../src/world/scene-layers.cjs');
const { CollisionMaps } = require('../src/map/collision.cjs');
const extraMaps = require('../src/gameplay/extra-maps.cjs');
const worldEventsCfg = require('../data/world-events.json');

const ROOT = path.resolve(__dirname, '../..');
const EXTRA_DIR = path.join(ROOT, 'server/data/extra-scenes');
// 20307 (hushuitiaoyue) is intentionally a multi-island khinh-công lake-jumping map.
const JUMP_ISLAND_SCENES = new Set([20307]);

function mainComponent(grid) {
  const total = grid.w * grid.h;
  const comp = new Int32Array(total).fill(-1);
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  let bestId = -1;
  let bestSize = 0;
  let nextId = 0;
  for (let y = 0; y < grid.h; y++) {
    for (let x = 0; x < grid.w; x++) {
      const idx = y * grid.w + x;
      if (grid.solid(x, y) || comp[idx] !== -1) continue;
      const cid = nextId++;
      const q = [idx];
      comp[idx] = cid;
      let head = 0;
      while (head < q.length) {
        const cur = q[head++];
        const cx = cur % grid.w;
        const cy = (cur / grid.w) | 0;
        for (const [dx, dy] of dirs) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= grid.w || ny >= grid.h) continue;
          const nidx = ny * grid.w + nx;
          if (comp[nidx] !== -1 || !grid.canStep(cx, cy, nx, ny)) continue;
          comp[nidx] = cid;
          q.push(nidx);
        }
      }
      if (q.length > bestSize) {
        bestSize = q.length;
        bestId = cid;
      }
    }
  }
  return { comp, bestId, bestSize };
}

test('Phase 16: All 26 extra scenes (20301..20326) keep 100% NPCs, portals, monsters & decorations off solid tiles', () => {
  const { scenes } = loadScenes(
    path.join(ROOT, 'resolved-data/scene'),
    [path.join(ROOT, 'resolved-data/scene-29ee050459b0'), EXTRA_DIR].filter((d) => fs.existsSync(d)),
  );
  const collision = new CollisionMaps(
    scenes,
    path.join(ROOT, 'resolved-data/map'),
    [path.join(ROOT, 'resolved-data/map-29ee050459b0')].filter((d) => fs.existsSync(d)),
  );

  let npcCount = 0;
  let transCount = 0;
  let monsterCount = 0;
  let decorCount = 0;
  const failures = [];

  for (let id = 20301; id <= 20326; id++) {
    const file = path.join(EXTRA_DIR, `${id}.json`);
    assert.ok(fs.existsSync(file), `missing extra-scene JSON ${id}.json`);
    const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
    const sc = scenes.get(id);
    const grid = collision.maps.get(id);
    assert.ok(sc && grid, `missing scene/grid for ${id}`);
    assert.equal(grid.w, doc.w, `${id} width mismatch`);
    assert.equal(grid.h, doc.h, `${id} height mismatch`);

    const mc = JUMP_ISLAND_SCENES.has(id) ? null : mainComponent(grid);

    for (const npc of doc.npcs || []) {
      npcCount++;
      if (!Number.isInteger(npc.x) || !Number.isInteger(npc.y) || grid.solid(npc.x, npc.y)) {
        failures.push(`NPC solid: ${id} ${npc.name} (${npc.x},${npc.y})`);
      } else if (mc && mc.comp[npc.y * grid.w + npc.x] !== mc.bestId) {
        failures.push(`NPC disconnected: ${id} ${npc.name} (${npc.x},${npc.y})`);
      }
    }

    for (const tr of doc.trans || []) {
      transCount++;
      if (!scenes.has(tr.target)) {
        failures.push(`Portal bad target: ${id} ${tr.targetName} -> ${tr.target}`);
      }
      if (!Number.isInteger(tr.x) || !Number.isInteger(tr.y) || grid.solid(tr.x, tr.y)) {
        failures.push(`Portal solid: ${id} ${tr.targetName} (${tr.x},${tr.y})`);
      } else if (mc && mc.comp[tr.y * grid.w + tr.x] !== mc.bestId) {
        failures.push(`Portal disconnected: ${id} ${tr.targetName} (${tr.x},${tr.y})`);
      }
    }

    for (const mob of extraMaps.spawns(id, grid)) {
      monsterCount++;
      if (!Number.isInteger(mob.x) || !Number.isInteger(mob.y) || grid.solid(mob.x, mob.y)) {
        failures.push(`Monster solid: ${id} ${mob.name} (${mob.x},${mob.y})`);
      }
    }

    for (const dec of extraMaps.decorations(id, grid)) {
      decorCount++;
      if (!Number.isInteger(dec.x) || !Number.isInteger(dec.y) || grid.solid(dec.x, dec.y)) {
        failures.push(`Decor solid: ${id} ${dec.label || dec.model} (${dec.x},${dec.y})`);
      }
    }
  }

  assert.ok(npcCount >= 140 && transCount >= 100 && monsterCount >= 1500 && decorCount >= 240);
  assert.deepEqual(failures, [], failures.join('\n'));
});

test('Phase 16: All world-events banners, spawns & bonfires sit on main-component walkable tiles without stray CJK typos', () => {
  const { scenes } = loadScenes(
    path.join(ROOT, 'resolved-data/scene'),
    [path.join(ROOT, 'resolved-data/scene-29ee050459b0'), EXTRA_DIR].filter((d) => fs.existsSync(d)),
  );
  const collision = new CollisionMaps(
    scenes,
    path.join(ROOT, 'resolved-data/map'),
    [path.join(ROOT, 'resolved-data/map-29ee050459b0')].filter((d) => fs.existsSync(d)),
  );
  const mcCache = new Map();
  const getMc = (id) => {
    if (!mcCache.has(id)) mcCache.set(id, mainComponent(collision.maps.get(id)));
    return mcCache.get(id);
  };

  const failures = [];
  for (const ev of worldEventsCfg.events || []) {
    for (const [grp, list] of [
      ['banner', ev.banners || []],
      ['spawn', ev.spawns || []],
      ['bonfire', ev.bonfire ? [ev.bonfire] : []],
    ]) {
      for (const it of list) {
        const label = it.name || ev.key;
        if (/[\u4e00-\u9fff]/.test(label)) {
          failures.push(`CJK typo: ${ev.key} ${grp} ${label}`);
        }
        const g = collision.maps.get(it.scene);
        if (!g) {
          failures.push(`Missing grid: ${ev.key} ${grp} scene=${it.scene}`);
          continue;
        }
        if (!Number.isInteger(it.x) || !Number.isInteger(it.y) || g.solid(it.x, it.y)) {
          failures.push(`Solid event coord: ${ev.key} ${grp} ${it.scene} ${label} (${it.x},${it.y})`);
          continue;
        }
        const mc = getMc(it.scene);
        if (mc.comp[it.y * g.w + it.x] !== mc.bestId) {
          failures.push(`Disconnected event coord: ${ev.key} ${grp} ${it.scene} ${label} (${it.x},${it.y})`);
        }
      }
    }
  }
  assert.deepEqual(failures, [], failures.join('\n'));
});
