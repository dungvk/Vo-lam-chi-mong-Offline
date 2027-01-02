const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { PATCHES, createPatcher } = require('../src/client-patches.cjs');

const ROOT = path.resolve(__dirname, '../..');
const READABLE_ROOT = path.join(ROOT, 'client-readable');

function makeElement(tag = 'div') {
  const classes = new Set();
  const children = [];
  const listeners = new Map();
  const el = {
    tagName: tag.toUpperCase(),
    id: '',
    className: '',
    textContent: '',
    title: '',
    type: '',
    dataset: {},
    style: {},
    children,
    classList: {
      add: (...ns) => ns.forEach((n) => classes.add(n)),
      remove: (...ns) => ns.forEach((n) => classes.delete(n)),
      toggle: (n, force) => {
        const next = force === undefined ? !classes.has(n) : !!force;
        if (next) classes.add(n);
        else classes.delete(n);
        return next;
      },
      contains: (n) => classes.has(n),
    },
    set classNameValue(v) {
      classes.clear();
      String(v || '').split(/\s+/).filter(Boolean).forEach((n) => classes.add(n));
    },
    appendChild(child) { children.push(child); return child; },
    append(...cs) { children.push(...cs); },
    replaceChildren(...cs) { children.length = 0; children.push(...cs); },
    after(node) { children.push(node); },
    addEventListener(ev, fn) { listeners.set(ev, fn); },
    click() { const fn = listeners.get('click'); if (fn) fn(); },
    querySelector(sel) {
      if (sel === '.hud') return el.__hud || null;
      if (sel === '.minimap-scene-name') return { textContent: el.__sceneName || '' };
      if (sel === '.vl-studio-badge') {
        return children.flatMap((c) => [c, ...(c.children || [])]).find((n) => n && String(n.className).includes('vl-studio-badge')) || null;
      }
      return null;
    },
    getContext() { return el.__ctx || null; },
  };
  Object.defineProperty(el, 'className', {
    get: () => [...classes].join(' '),
    set: (v) => {
      classes.clear();
      String(v || '').split(/\s+/).filter(Boolean).forEach((n) => classes.add(n));
    },
  });
  return el;
}

test('Phase 15: Dynamic Day/Night Cycle patches apply cleanly and blend WebGL2 u_grade + night fireflies', () => {
  const warnings = [];
  const patcher = createPatcher({ enabled: true, warn: (m) => warnings.push(m) });

  const cssRel = 'v/7c1bebf98598/css/game.css';
  const cssSrc = fs.readFileSync(path.join(ROOT, 'client/cdn-mct.tepaylink.vn/h5', cssRel), 'utf8');
  const cssOut = patcher.apply(cssRel, cssSrc);
  assert.match(cssOut.text, /#vl-daynight-tint\{/);

  const mainRel = PATCHES.find((p) => p.id === 'hd-graphics-studio').file;
  const mainSrc = fs.readFileSync(path.join(READABLE_ROOT, mainRel), 'utf8');
  const mainOut = patcher.apply(mainRel, mainSrc, 'readable');
  assert.deepEqual(warnings, []);

  // Extract STUDIO_JS IIFE cleanly and execute inside a minimal DOM + WebGL2 + Canvas harness
  const marker = ';(function initVlcmHdStudio()';
  const endMarker = 'setTimeout(pollLiveEvent, 1800);';
  const startIdx = mainOut.text.indexOf(marker);
  const endMarkerIdx = mainOut.text.indexOf(endMarker, startIdx);
  assert.ok(startIdx > 0 && endMarkerIdx > startIdx, 'STUDIO_JS start/end markers present');
  const closeIdx = mainOut.text.indexOf('})();', endMarkerIdx);
  assert.ok(closeIdx > endMarkerIdx, 'STUDIO_JS closing IIFE present');
  const studioJs = mainOut.text.slice(startIdx, closeIdx + '})();'.length);

  let rafCb = null;
  let arcCalls = 0;
  let gradeCalls = [];
  let fxCalls = [];
  let fakeNow = 0;
  const store = new Map();

  const gameCanvas = makeElement('canvas');
  const uiRoot = makeElement('div');
  const hud = makeElement('div');
  hud.className = 'hud';
  uiRoot.appendChild(hud);
  uiRoot.__hud = hud;
  uiRoot.__sceneName = 'Tương Dương Thành';

  const mockCtx = {
    clearRect() {},
    setTransform() {},
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    beginPath() {},
    arc() { arcCalls++; },
    ellipse() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    closePath() {},
    fill() {},
    stroke() {},
    createLinearGradient() { return { addColorStop() {} }; },
    set fillStyle(_) {},
    set strokeStyle(_) {},
    set lineWidth(_) {},
  };

  const docEl = makeElement('html');
  const createdElements = [];
  const document = {
    documentElement: docEl,
    visibilityState: 'visible',
    getElementById(id) {
      if (id === 'game') return gameCanvas;
      if (id === 'ui') return uiRoot;
      return null;
    },
    createElement(tag) {
      const el = makeElement(tag);
      if (tag === 'canvas') el.__ctx = mockCtx;
      createdElements.push(el);
      return el;
    },
  };

  const glRenderer = {
    setGrade(c, s, b, w) { gradeCalls.push([c, s, b, w]); },
    setFx(cas, hdr, vig, resv) { fxCalls.push([cas, hdr, vig, resv]); },
    setViewScale() { return false; },
  };

  const windowObj = {
    innerWidth: 1280,
    innerHeight: 720,
    devicePixelRatio: 1,
    __vlcmGlRenderer: glRenderer,
    vlcm: { game: { self: { party: 1 } }, bus: { on() {}, emit() {} } },
    addEventListener() {},
  };

  const sandbox = {
    window: windowObj,
    document,
    performance: { now: () => fakeNow },
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
    },
    requestAnimationFrame(fn) { rafCb = fn; return 1; },
    setTimeout: () => 1,
    clearTimeout() {},
    setInterval: () => 1,
    fetch: async () => ({ ok: false }),
    Math,
    Number,
    String,
    Array,
    Map,
    Set,
    Object,
    Date,
    RegExp,
  };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(studioJs, sandbox);

  assert.ok(windowObj.__vlcmDayNight, 'exposes window.__vlcmDayNight API');
  assert.equal(windowObj.__vlcmDayNight.getMode(), 'auto', 'defaults to auto cycle');

  // Verify each fixed phase produces distinct physically sensible WebGL2 grade & vignette uniforms
  windowObj.__vlcmDayNight.setMode('noon');
  const noonGrade = gradeCalls.at(-1);
  const noonFx = fxCalls.at(-1);

  windowObj.__vlcmDayNight.setMode('dawn');
  const dawnGrade = gradeCalls.at(-1);

  windowObj.__vlcmDayNight.setMode('dusk');
  const duskGrade = gradeCalls.at(-1);
  const duskFx = fxCalls.at(-1);

  windowObj.__vlcmDayNight.setMode('night');
  const nightGrade = gradeCalls.at(-1);
  const nightFx = fxCalls.at(-1);

  assert.ok(duskGrade[3] > noonGrade[3], 'dusk is warmer than noon');
  assert.ok(dawnGrade[3] > noonGrade[3], 'dawn is warmer than noon');
  assert.ok(nightGrade[3] < noonGrade[3], 'night is cooler than noon');
  assert.ok(nightGrade[2] < noonGrade[2], 'night is darker than noon');
  assert.ok(nightFx[2] > duskFx[2] && duskFx[2] > noonFx[2], 'torchlight vignette deepens from noon -> dusk -> night');
  assert.ok(nightFx[2] <= 0.65, 'vignette stays strictly clamped');

  // Verify night tint overlay was created and active during night
  const tintEl = createdElements.find((e) => e.id === 'vl-daynight-tint');
  assert.ok(tintEl, '#vl-daynight-tint overlay created');
  assert.match(String(tintEl.style.background || ''), /radial-gradient/);

  // Verify smooth auto-cycle interpolation changes uniforms over time (0 -> 240s)
  windowObj.__vlcmDayNight.setMode('auto');
  fakeNow = 0;
  rafCb(fakeNow);
  const gStart = gradeCalls.at(-1);
  fakeNow = 360000;
  rafCb(fakeNow);
  const gNightAuto = gradeCalls.at(-1);
  assert.notDeepEqual(gStart, gNightAuto, 'auto cycle smoothly shifts u_grade across phases');

  // Verify off mode resets tint overlay and uses exact base HD grade
  windowObj.__vlcmDayNight.setMode('off');
  assert.deepEqual(gradeCalls.at(-1), [1.07, 1.18, 1.02, 0.22]);
  assert.equal(tintEl.style.background, 'none');
  assert.equal(tintEl.style.opacity, '0');

  // Verify night fireflies draw on canvas in night mode when weather is off, and stop in noon/off
  store.set('vlcm_weather_mode', 'off');
  const weatherOffBtn = createdElements.find((e) => e.textContent === 'Tắt' && e.className.includes('vl-studio-btn'));
  assert.ok(weatherOffBtn);

  // Use last 'Tắt' button (weather off) -> verify via clicking weather mode button after locating section
  const allBtns = createdElements.filter((e) => e.tagName === 'BUTTON' && e.textContent === 'Tắt');
  assert.ok(allBtns.length >= 2, 'found day/night Tắt and weather Tắt buttons');
  allBtns[1].click(); // weather = off

  windowObj.__vlcmDayNight.setMode('night');
  arcCalls = 0;
  fakeNow += 500;
  rafCb(fakeNow);
  assert.ok(arcCalls >= 40, `expected night fireflies (halo + core arcs >= 40), got ${arcCalls}`);

  // Switch to cpu-soft -> night fireflies pause cleanly for low-end devices
  docEl.classList.add('cpu-soft');
  arcCalls = 0;
  fakeNow += 500;
  rafCb(fakeNow);
  assert.equal(arcCalls, 0, 'night fireflies pause cleanly under cpu-soft');
  docEl.classList.remove('cpu-soft');

  // Switch to noon with weather=off -> zero firefly arcs drawn
  windowObj.__vlcmDayNight.setMode('noon');
  arcCalls = 0;
  fakeNow += 500;
  rafCb(fakeNow);
  assert.equal(arcCalls, 0, 'noon draws zero night fireflies');
});
