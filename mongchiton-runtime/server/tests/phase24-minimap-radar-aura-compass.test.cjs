'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { PATCHES, createPatcher } = require('../src/client-patches.cjs');

const ROOT = path.resolve(__dirname, '../..');

function createMockCanvasContext() {
  const calls = [];
  return {
    calls,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'start',
    imageSmoothingEnabled: true,
    save() { calls.push(['save']); },
    restore() { calls.push(['restore']); },
    translate(x, y) { calls.push(['translate', x, y]); },
    rotate(a) { calls.push(['rotate', a]); },
    beginPath() { calls.push(['beginPath']); },
    closePath() { calls.push(['closePath']); },
    moveTo(x, y) { calls.push(['moveTo', x, y]); },
    lineTo(x, y) { calls.push(['lineTo', x, y]); },
    arc(x, y, r, s, e) { calls.push(['arc', x, y, r, s, e]); },
    fill() { calls.push(['fill', this.fillStyle]); },
    stroke() { calls.push(['stroke', this.strokeStyle]); },
    fillRect(x, y, w, h) { calls.push(['fillRect', x, y, w, h, this.fillStyle]); },
    strokeRect(x, y, w, h) { calls.push(['strokeRect', x, y, w, h, this.strokeStyle]); },
    setLineDash(d) { calls.push(['setLineDash', d]); },
    strokeText(t, x, y) { calls.push(['strokeText', t, x, y]); },
    fillText(t, x, y) { calls.push(['fillText', t, x, y]); },
  };
}

test('Phase 24: Minimap Radar patches apply cleanly to chunk-YGQD45YV.js and main.js with 0 warnings', () => {
  const warnings = [];
  const patcher = createPatcher({ warn: (m) => warnings.push(m) });

  const mmRel = 'v/7c1bebf98598/src/chunk-YGQD45YV.js';
  const mmSrc = fs.readFileSync(path.join(ROOT, 'client-readable', mmRel), 'utf8');
  const mmRes = patcher.apply(mmRel, mmSrc, 'readable');
  assert.equal(warnings.length, 0, warnings.join('\n'));
  assert.ok(mmRes.applied.includes('minimap-heading-fastmount'));
  assert.ok(mmRes.applied.includes('minimap-radar-compass-aura'));
  assert.match(mmRes.text, /Math\.abs\(ay - S\) <= 18/);
  assert.match(mmRes.text, /function __vlcmDrawRadarUnder\(/);
  assert.match(mmRes.text, /function __vlcmDrawRadarOver\(/);

  const mainRel = PATCHES.find((p) => p.id === 'hd-graphics-studio').file;
  const mainSrc = fs.readFileSync(path.join(ROOT, 'client-readable', mainRel), 'utf8');
  const mainRes = patcher.apply(mainRel, mainSrc, 'readable');
  assert.equal(warnings.length, 0, warnings.join('\n'));
  assert.match(mainRes.text, /window\.__vlcmRadarCompass =/);
  assert.match(mainRes.text, /window\.__vlcmRadarIntel =/);
  assert.match(mainRes.text, /vlcm_mm_compass/);
});

test('Phase 24: Radar foot aura, directional cone, BOSS beacons, and off-radar edge compass render accurately on 320x320 & 360x360 continents', () => {
  const patcher = createPatcher();
  const mmRel = 'v/7c1bebf98598/src/chunk-YGQD45YV.js';
  const mmSrc = fs.readFileSync(path.join(ROOT, 'client-readable', mmRel), 'utf8');
  const mmText = patcher.apply(mmRel, mmSrc, 'readable').text;

  const helperStart = mmText.indexOf('function __vlcmDrawRadarUnder(');
  const helperEnd = mmText.indexOf('\nvar oi =', helperStart);
  assert.ok(helperStart > 0 && helperEnd > helperStart, 'extracted radar overlay functions cleanly');
  const helperCode = mmText.slice(helperStart, helperEnd);

  const classSet = new Set();
  const sandbox = {
    Math,
    Number,
    Array,
    RegExp,
    performance: { now: () => 2400 },
    document: {
      documentElement: {
        classList: {
          contains: (c) => classSet.has(c),
        },
      },
    },
    window: {
      __vlcmMmCompass: true,
      __vlcmRadarIntel: {
        goldenBosses: [
          // Distant Lv 500 Golden Boss at (310, 290) on 360x360 continent 20326 (off-radar from player at 60, 60!)
          { id: 75000101, name: '【Hỗn Độn】Bàn Cổ', sceneId: 20326, x: 310, y: 290 },
        ],
        activeEvent: {
          key: 'tinh_ha_than_thu',
          primaryScene: 20326,
          primaryX: 68,
          primaryY: 64, // Close event beacon inside radar viewport!
        },
      },
      vlcm: {
        scene: {
          main: { path: [60, 60, 75, 65, 92, 72] },
          list: [
            // In-AOI continent boss near (64, 56) + duplicate near (310, 290) to verify 4-tile deduplication
            { kind: 3, dead: false, hp: 5000000, maxHp: 5000000, mobType: 2, name: '【Thần Ma】Chúc Cửu Âm', tx: 64, ty: 56 },
            { kind: 3, dead: false, hp: 9000000, maxHp: 9000000, mobType: 2, name: '【Hỗn Độn】Bàn Cổ', tx: 311, ty: 291 },
          ],
          target: { dead: false, hp: 5000000, tx: 64, ty: 56 },
        },
      },
    },
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(
    `${helperCode}\nthis.drawUnder = __vlcmDrawRadarUnder; this.drawOver = __vlcmDrawRadarOver;`,
    sandbox,
  );

  const ctx = createMockCanvasContext();
  // Simulate 360x360 mega-continent (scene 20326), radar box 142x124, player at tile (60, 60)
  // Moving South-East on a fast mount (dx = +6, dy = +8 -> ei = Math.atan2(6, -8))
  const E = 142, A = 124, mapW = 360, mapH = 360, S = 60, O = 60;
  const ei = Math.atan2(6, -8);
  const scaleX = 0.08, scaleY = 0.08; // 1 tile = 25 * 0.08 = 2.0 radar px -> viewport covers ~71x62 tiles
  const cx = (S + 0.5) * 25 * scaleX; // 121
  const cy = (O + 0.5) * 25 * scaleY; // 121
  const offX = cx - E / 2; // 50
  const offY = cy - A / 2; // 59
  const sx = Math.round(cx - offX); // 71
  const sy = Math.round(cy - offY); // 62

  const walkDest = sandbox.drawUnder(ctx, E, A, mapW, mapH, S, O, ei, scaleX, scaleY, sx, sy, offX, offY, 25);
  assert.ok(walkDest && walkDest.tx === 92 && walkDest.ty === 72, 'captures active multi-tile walk destination');
  assert.ok(ctx.calls.some((c) => c[0] === 'rotate' && Math.abs(c[1] - ei) < 1e-6), 'rotates sight-cone to exact movement angle');

  sandbox.drawOver(ctx, E, A, mapW, mapH, S, O, ei, 20326, scaleX, scaleY, sx, sy, offX, offY, 25, walkDest);
  const st = sandbox.window.__vlcmLastRadarState;
  assert.ok(st, 'records __vlcmLastRadarState');
  assert.equal(st.sceneId, 20326);
  assert.equal(st.bossCount, 3, 'deduplicates overlapping AOI + live-event boss within 4 tiles (3 unique targets)');

  // Now leave only the distant off-radar Lv 500 Boss at (310, 290) to verify edge-clamped compass arrow & distance label
  sandbox.window.__vlcmRadarIntel.activeEvent = null;
  sandbox.window.vlcm.scene.list = [];
  sandbox.window.vlcm.scene.target = null;
  const ctxOff = createMockCanvasContext();
  const wd2 = sandbox.drawUnder(ctxOff, E, A, mapW, mapH, S, O, ei, scaleX, scaleY, sx, sy, offX, offY, 25);
  sandbox.drawOver(ctxOff, E, A, mapW, mapH, S, O, ei, 20326, scaleX, scaleY, sx, sy, offX, offY, 25, wd2);
  const stOff = sandbox.window.__vlcmLastRadarState;
  assert.equal(stOff.bossCount, 1);
  assert.ok(stOff.compass, 'creates off-radar edge compass pointer for distant boss on 360x360 continent');
  assert.equal(stOff.compass.offRadar, true);
  assert.equal(stOff.compass.kind, 'boss');
  assert.equal(stOff.compass.dist, Math.round(Math.hypot(310 - 60, 290 - 60))); // 340m
  assert.ok(
    stOff.compass.edgeX === E - 8 || stOff.compass.edgeY === A - 8,
    `compass arrow clamps cleanly to South/East radar border (${stOff.compass.edgeX}, ${stOff.compass.edgeY})`,
  );
  assert.ok(
    ctxOff.calls.some((c) => c[0] === 'fillText' && c[1] === `${stOff.compass.dist}m`),
    'renders compact tile distance label next to edge compass arrow',
  );

  // Disabling __vlcmMmCompass skips overlay cleanly
  sandbox.window.__vlcmMmCompass = false;
  const ctxDisabled = createMockCanvasContext();
  assert.equal(sandbox.drawUnder(ctxDisabled, E, A, mapW, mapH, S, O, ei, scaleX, scaleY, sx, sy, offX, offY, 25), null);
  sandbox.drawOver(ctxDisabled, E, A, mapW, mapH, S, O, ei, 20326, scaleX, scaleY, sx, sy, offX, offY, 25, null);
  assert.equal(ctxDisabled.calls.length, 0, 'zero draw calls when radar compass is toggled off');
  assert.equal(sandbox.window.__vlcmLastRadarState, null);
});
