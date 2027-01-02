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
    textContent: '',
    title: '',
    type: '',
    dataset: {},
    style: {},
    offsetWidth: 1,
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

test('Phase 18: Golden Boss & Breakthrough HUD shockwave aura + 60fps golden lotus rain', async () => {
  const warnings = [];
  const patcher = createPatcher({ enabled: true, warn: (m) => warnings.push(m) });

  const cssRel = 'v/7c1bebf98598/css/game.css';
  const cssOut = patcher.apply(cssRel, fs.readFileSync(path.join(ROOT, 'client/cdn-mct.tepaylink.vn/h5', cssRel), 'utf8'));
  assert.match(cssOut.text, /#vl-epic-aura\.is-boss\{/);
  assert.match(cssOut.text, /#vl-epic-aura\.is-break\{/);
  assert.match(cssOut.text, /@keyframes vl-epic-shake/);
  assert.match(cssOut.text, /prefers-reduced-motion:reduce/);

  const mainRel = PATCHES.find((p) => p.id === 'hd-graphics-studio').file;
  const mainOut = patcher.apply(mainRel, fs.readFileSync(path.join(READABLE_ROOT, mainRel), 'utf8'), 'readable');
  assert.deepEqual(warnings, []);

  const marker = ';(function initVlcmHdStudio()';
  const startIdx = mainOut.text.indexOf(marker);
  const endMarkerIdx = mainOut.text.indexOf('setTimeout(pollLiveEvent, 1800);', startIdx);
  const closeIdx = mainOut.text.indexOf('})();', endMarkerIdx);
  const studioJs = mainOut.text.slice(startIdx, closeIdx + '})();'.length);

  let rafCb = null;
  let arcCalls = 0;
  let ellipseCalls = 0;
  let fakeNow = 1000;
  const busHandlers = new Map();
  const createdElements = [];
  const pendingTimeouts = [];
  let livePayload = { ok: true, spectacleSeq: 1, activeEvent: null, goldenBosses: [{ id: 1, name: 'Hỏa Kỳ Lân', map: 'Tương Dương', x: 70, y: 74 }] };

  const gameCanvas = makeElement('canvas');
  const uiRoot = makeElement('div');
  const hud = makeElement('div');
  hud.className = 'hud';
  uiRoot.appendChild(hud);
  uiRoot.__hud = hud;
  uiRoot.__sceneName = 'Tương Dương';

  const mockCtx = {
    clearRect() {}, setTransform() {}, save() {}, restore() {}, translate() {}, rotate() {},
    beginPath() {}, arc() { arcCalls++; }, ellipse() { ellipseCalls++; },
    moveTo() {}, lineTo() {}, quadraticCurveTo() {}, closePath() {}, fill() {}, stroke() {},
    createLinearGradient() { return { addColorStop() {} }; },
    set fillStyle(_) {}, set strokeStyle(_) {}, set lineWidth(_) {},
  };

  const docEl = makeElement('html');
  const windowObj = {
    innerWidth: 1280,
    innerHeight: 720,
    devicePixelRatio: 1,
    __vlcmGlRenderer: { setGrade() {}, setFx() {}, setViewScale() { return false; } },
    vlcm: {
      game: { self: { party: 6 } },
      bus: {
        on(ev, fn) { if (!busHandlers.has(ev)) busHandlers.set(ev, []); busHandlers.get(ev).push(fn); },
        emit(ev, payload) { for (const fn of busHandlers.get(ev) || []) fn(payload); },
      },
    },
    addEventListener() {},
  };

  const sandbox = {
    window: windowObj,
    document: {
      documentElement: docEl,
      visibilityState: 'visible',
      getElementById: (id) => (id === 'game' ? gameCanvas : id === 'ui' ? uiRoot : null),
      createElement: (tag) => {
        const el = makeElement(tag);
        if (tag === 'canvas') el.__ctx = mockCtx;
        createdElements.push(el);
        return el;
      },
    },
    performance: { now: () => fakeNow },
    localStorage: { getItem: () => null, setItem() {} },
    requestAnimationFrame: (fn) => { rafCb = fn; return 1; },
    setTimeout: (fn, ms) => { pendingTimeouts.push({ fn, ms }); return pendingTimeouts.length; },
    clearTimeout() {},
    setInterval: () => 1,
    fetch: async () => ({ ok: true, json: async () => livePayload }),
    Math, Number, String, Array, Map, Set, Object, Date, RegExp,
  };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(studioJs, sandbox);

  const auraEl = createdElements.find((e) => e.id === 'vl-epic-aura');
  const ribbonEl = createdElements.find((e) => e.className.includes('vl-epic-ribbon'));
  assert.ok(auraEl && ribbonEl && windowObj.__vlcmEpicFx, 'epic HUD elements and API created');

  // 1. Initial login poll seeds seen boss IDs without firing shockwave
  const initPoll = pendingTimeouts.find((t) => t.ms === 1800);
  assert.ok(initPoll, 'initial live-event poll scheduled');
  await initPoll.fn();
  assert.equal(windowObj.__vlcmEpicFx.getState().count, 0, 'login baseline does not spam shockwave');

  // 2. Subsequent poll with a brand-new golden boss fires boss aura + shake + golden lotus rain
  fakeNow += 5000;
  livePayload = {
    ok: true,
    spectacleSeq: 1,
    activeEvent: null,
    goldenBosses: [
      { id: 1, name: 'Hỏa Kỳ Lân', map: 'Tương Dương', x: 70, y: 74 },
      { id: 2, name: '【BOSS Hoàng Kim】Tử Vi Thần Long', map: 'Cửu Thiên Tinh Hà', x: 160, y: 156 },
    ],
  };
  await initPoll.fn();
  assert.equal(windowObj.__vlcmEpicFx.getState().kind, 'boss');
  assert.equal(auraEl.classList.contains('is-boss'), true);
  assert.equal(ribbonEl.classList.contains('is-show'), true);
  assert.equal(gameCanvas.classList.contains('vl-shake-active'), true);

  // Render one frame with weather off to confirm golden lotus rain draws ellipses + arcs
  const offBtns = createdElements.filter((e) => e.tagName === 'BUTTON' && e.textContent === 'Tắt');
  offBtns[1].click(); // weather = off
  windowObj.__vlcmDayNight.setMode('noon');
  arcCalls = 0;
  ellipseCalls = 0;
  fakeNow += 100;
  rafCb(fakeNow);
  assert.ok(ellipseCalls >= 50 && arcCalls >= 30, `expected golden lotus petals (ellipses>=50, arcs>=30), got ${ellipseCalls}/${arcCalls}`);

  // 3. Notice bus breakthrough triggers golden breakthrough aura + debounces rapid duplicates
  fakeNow += 5000;
  windowObj.vlcm.bus.emit('notice', { type: 0, text: '【Phi Thăng】Chúc mừng đại hiệp đột phá Phi Thăng Tầng 2!' });
  assert.equal(windowObj.__vlcmEpicFx.getState().kind, 'breakthrough');
  assert.equal(auraEl.classList.contains('is-break'), true);
  assert.equal(windowObj.__vlcmEpicFx.getState().count, 2);
  windowObj.vlcm.bus.emit('notice', { type: 0, text: '【Đột Phá】Trùng lặp ngay lập tức!' });
  assert.equal(windowObj.__vlcmEpicFx.getState().count, 2, 'debounces duplicate breakthrough within 2.5s');

  // 4. cpu-soft pauses golden lotus canvas draws while still showing ribbon
  fakeNow += 5000;
  docEl.classList.add('cpu-soft');
  auraEl.classList.remove('is-break', 'is-boss');
  gameCanvas.classList.remove('vl-shake-active');
  windowObj.__vlcmEpicFx.trigger('boss', 'BOSS TEST', 'Sub', 8000);
  assert.equal(auraEl.classList.contains('is-boss'), false, 'cpu-soft skips heavy glow animation');
  assert.equal(gameCanvas.classList.contains('vl-shake-active'), false, 'cpu-soft skips shake');
  assert.equal(ribbonEl.classList.contains('is-show'), true, 'cpu-soft keeps crisp text ribbon');
  arcCalls = 0;
  ellipseCalls = 0;
  fakeNow += 100;
  rafCb(fakeNow);
  assert.equal(arcCalls + ellipseCalls, 0, 'cpu-soft pauses golden lotus canvas particles');
});
