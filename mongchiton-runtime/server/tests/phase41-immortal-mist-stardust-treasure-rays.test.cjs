// Phase 41 Test Suite:
// [GFX-UPGRADE] Hạt Sương Lam Tiên Cảnh & Bụi Sao Hồng Hoang 60fps trên #vl-weather-canvas (20315..20326)
//               + Hiệu Ứng Tia Sáng Hoàng Kim Khi Nhặt / Khai Quật Thần Binh & Kho Báu:
//   1. Bản vá STUDIO_CSS & STUDIO_JS áp dụng sạch (0 cảnh báo), .vl-treasure-toast chuẩn ngọc bích – hoàng kim,
//      tabular-nums, transition tường minh (không transition: all) và tôn trọng prefers-reduced-motion / cpu-soft.
//   2. Tự động nhận diện và kích hoạt lớp hạt 60fps (0 cấp phát rác) trên toàn bộ 12 bản đồ Tiên Giới / Vũ Trụ / Hồng Hoang (20315..20326):
//      - 20315..20320: chế độ Sương Lam Tiên Cảnh (tier="immortal", 16 dải sương lam ngọc bích + bụi sao nhấp nháy)
//      - 20321..20326: chế độ Bụi Sao Hồng Hoang (tier="primordial", 38 tinh tú 4 cánh + sao băng kim quang + sương tinh vân)
//      - Hoạt động chuẩn cả qua sự kiện scene:enter ({ id: 20315..20326 }), tên bản đồ trên Minimap lẫn nút chọn tay trong Thời Tiết Động.
//   3. Tự động bùng nổ Tia Sáng Hoàng Kim 60fps (quang trụ xuyên vân + 10–14 tia kim quang xoay 360° + 2 vòng xung kích + 32 hạt kim tinh)
//      khi nhặt Thần Binh Hồng Hoang / Kho Báu vào túi (vl.game.items.onChange), rơi bảo vật hiếm (item:rare-drop) hoặc thông báo Khai Quật Kho Báu / Mở Rương.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const vm = require('node:vm');

const { PATCHES, createPatcher } = require('../src/client-patches.cjs');
const extraMaps = require('../src/gameplay/extra-maps.cjs');

const ROOT = path.resolve(__dirname, '../..');
const READABLE_ROOT = path.join(ROOT, 'client-readable');

function makeElement(tag = 'div') {
  const classes = new Set();
  const attrs = new Map();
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
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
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

function bootStudioSandbox({ reducedMotion = false } = {}) {
  const warnings = [];
  const patcher = createPatcher({ enabled: true, warn: (m) => warnings.push(m) });
  const mainRel = PATCHES.find((p) => p.id === 'hd-graphics-studio').file;
  const mainOut = patcher.apply(mainRel, fs.readFileSync(path.join(READABLE_ROOT, mainRel), 'utf8'), 'readable');
  assert.deepEqual(warnings, []);

  const marker = ';(function initVlcmHdStudio()';
  const startIdx = mainOut.text.indexOf(marker);
  const endMarkerIdx = mainOut.text.indexOf('setTimeout(pollLiveEvent, 1800);', startIdx);
  const closeIdx = mainOut.text.indexOf('})();', endMarkerIdx);
  const studioJs = mainOut.text.slice(startIdx, closeIdx + '})();'.length);

  const stats = {
    clearRect: 0,
    arc: 0,
    ellipse: 0,
    fill: 0,
    stroke: 0,
    grad: 0,
  };
  const resetDrawStats = () => {
    stats.clearRect = 0;
    stats.arc = 0;
    stats.ellipse = 0;
    stats.fill = 0;
    stats.stroke = 0;
    stats.grad = 0;
  };

  const mockCtx = {
    clearRect() { stats.clearRect++; },
    setTransform() {},
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    beginPath() {},
    arc() { stats.arc++; },
    ellipse() { stats.ellipse++; },
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    closePath() {},
    fill() { stats.fill++; },
    stroke() { stats.stroke++; },
    createLinearGradient() { stats.grad++; return { addColorStop() {} }; },
    set fillStyle(_) {},
    set strokeStyle(_) {},
    set lineWidth(_) {},
  };

  let rafCb = null;
  let fakeNow = 2000;
  let rmFlag = reducedMotion;
  let bagChangeCb = null;
  const busHandlers = new Map();
  const createdElements = [];
  const store = new Map();
  const itemDefs = new Map([
    [101863, { id: 101863, name: 'Càn Khôn Thánh Hỏa Thần Đao', kind: 2, position: 1, quality: 6 }],
    [912203, { id: 912203, name: 'Rương Cổ Vật Hoàng Kim', kind: 1, position: 0, quality: 5 }],
    [912601, { id: 912601, name: 'Rương Phong Ấn Hoàng Kim', kind: 1, position: 0, quality: 6 }],
    [1001,   { id: 1001,   name: 'Tục Mệnh Đơn', kind: 1, position: 0, quality: 1 }],
  ]);

  const gameCanvas = makeElement('canvas');
  const uiRoot = makeElement('div');
  const hud = makeElement('div');
  hud.className = 'hud';
  uiRoot.appendChild(hud);
  uiRoot.__hud = hud;
  uiRoot.__sceneName = 'Tương Dương';

  const docEl = makeElement('html');
  const windowObj = {
    innerWidth: 1280,
    innerHeight: 720,
    devicePixelRatio: 1,
    matchMedia: (q) => ({ matches: q.includes('prefers-reduced-motion') ? rmFlag : false }),
    __vlcmGlRenderer: { setGrade() {}, setFx() {}, setViewScale() { return false; } },
    vlcm: {
      game: {
        self: { id: 901, name: 'KiếmTiênHồngHoang', party: 2 },
        items: {
          onChange(fn) { bagChangeCb = fn; },
          store: { def: (id) => itemDefs.get(id) || null },
        },
      },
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
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
    },
    requestAnimationFrame: (fn) => { rafCb = fn; return 1; },
    setTimeout: () => 1,
    clearTimeout() {},
    setInterval: () => 1,
    fetch: async () => ({ ok: true, json: async () => ({ ok: true, goldenBosses: [] }) }),
    Math, Number, String, Array, Map, Set, Object, Date, RegExp, JSON,
  };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(studioJs, sandbox);

  return {
    windowObj,
    uiRoot,
    docEl,
    createdElements,
    stats,
    resetDrawStats,
    stepFrame(dt = 16) {
      fakeNow += dt;
      rafCb(fakeNow);
    },
    advance(dt) { fakeNow += dt; },
    setReducedMotion(v) { rmFlag = !!v; },
    emitBagAdd(items) { assert.ok(bagChangeCb, 'bag watcher bound'); bagChangeCb('added', items); },
  };
}

test('Phase 41.1: STUDIO_CSS & STUDIO_JS patches apply cleanly (0 warnings) with Jade-Gold tabular-nums toast & prefers-reduced-motion', () => {
  const warnings = [];
  const patcher = createPatcher({ enabled: true, warn: (m) => warnings.push(m) });

  const cssRel = 'v/7c1bebf98598/css/game.css';
  const cssOut = patcher.apply(cssRel, fs.readFileSync(path.join(ROOT, 'client/cdn-mct.tepaylink.vn/h5', cssRel), 'utf8'));
  assert.deepEqual(warnings, []);
  assert.match(cssOut.text, /#vl-weather-canvas\{/);
  assert.match(cssOut.text, /\.vl-treasure-toast\{[^}]*font-variant-numeric:tabular-nums/);
  assert.doesNotMatch(cssOut.text.match(/\.vl-treasure-toast\{[^}]*\}/)[0], /transition:all/);
  assert.match(cssOut.text, /@media \(prefers-reduced-motion:reduce\)\{[^}]*\.vl-treasure-toast/);
});

test('Phase 41.2: 60fps Sương Lam Tiên Cảnh & Bụi Sao Hồng Hoang auto-activate across all 12 realms (20315..20326) & manual modes', () => {
  const h = bootStudioSandbox();
  const fx = h.windowObj.__vlcmRealmTreasureFx;
  assert.ok(fx, 'exposes window.__vlcmRealmTreasureFx');
  h.windowObj.__vlcmDayNight.setMode('noon');

  // 1. Classic town Tương Dương (20002): realm overlay stays dormant
  h.windowObj.vlcm.bus.emit('scene:enter', { id: 20002 });
  h.uiRoot.__sceneName = 'Tương Dương';
  assert.equal(fx.getRealmState().active, false, 'Tương Dương does not activate immortal/primordial realm overlay');

  // 2. Verify all 12 target maps 20315..20326 auto-activate Sương Lam Tiên Cảnh (20315..20320) & Bụi Sao Hồng Hoang (20321..20326)
  for (let sceneId = 20315; sceneId <= 20326; sceneId++) {
    const spec = extraMaps.EXTRA_MAP_SPECS.find((m) => m.id === sceneId);
    assert.ok(spec, `found spec for ${sceneId}`);
    h.uiRoot.__sceneName = spec.name;
    h.windowObj.vlcm.bus.emit('scene:enter', { id: sceneId });

    const st = fx.getRealmState();
    assert.equal(st.active, true, `realm overlay auto-activated on ${sceneId} (${spec.name})`);
    assert.equal(st.sceneId, sceneId);
    if (sceneId <= 20320) {
      assert.equal(st.tier, 'immortal', `${sceneId} uses Sương Lam Tiên Cảnh tier`);
      assert.equal(st.mist, 1.0);
      assert.ok(st.stardust > 0.4);
    } else {
      assert.equal(st.tier, 'primordial', `${sceneId} uses Bụi Sao Hồng Hoang tier`);
      assert.equal(st.stardust, 1.0);
      assert.ok(st.mist > 0.7);
    }

    h.resetDrawStats();
    h.stepFrame(16);
    assert.ok(h.stats.ellipse >= 24, `scene ${sceneId} drew layered azure mist ribbons (ellipses=${h.stats.ellipse})`);
    assert.ok(h.stats.arc >= 16 && h.stats.fill >= 40, `scene ${sceneId} drew 60fps stardust stars & halos (arcs=${h.stats.arc}, fills=${h.stats.fill})`);
  }

  // 3. Also verify fallback name-only detection when activeSceneId is cleared
  fx.setSceneId(0);
  h.uiRoot.__sceneName = 'Thái Cổ Hồng Hoang · Bất Chu Sơn';
  assert.equal(fx.getSceneId(), 20324, 'resolved sceneId 20324 directly from Vietnamese map title');
  assert.equal(fx.getRealmState().tier, 'primordial');

  // 4. Manual weather buttons: Sương Lam, Bụi Sao, and Tắt
  h.uiRoot.__sceneName = 'Tương Dương';
  fx.setSceneId(20002);
  const mistBtn = h.createdElements.find((e) => e.tagName === 'BUTTON' && e.textContent.includes('Sương Lam'));
  const dustBtn = h.createdElements.find((e) => e.tagName === 'BUTTON' && e.textContent.includes('Bụi Sao'));
  const offBtns = h.createdElements.filter((e) => e.tagName === 'BUTTON' && e.textContent === 'Tắt');
  assert.ok(mistBtn && dustBtn && offBtns.length === 2, 'kept exact 2 "Tắt" buttons while adding Sương Lam & Bụi Sao');

  mistBtn.click();
  h.resetDrawStats();
  h.stepFrame(16);
  assert.equal(fx.getRealmState().tier, 'immortal');
  assert.equal( h.stats.ellipse, 32, '16 mist ribbons × 2 layered ellipses = 32 ellipses per 60fps frame');

  dustBtn.click();
  h.resetDrawStats();
  h.stepFrame(16);
  assert.equal(fx.getRealmState().tier, 'primordial');
  assert.ok(h.stats.grad >= 5 && h.stats.arc >= 30, 'primordial_stardust drew star halos & golden comets');

  offBtns[1].click(); // weather = off
  h.resetDrawStats();
  h.stepFrame(16);
  assert.equal(h.stats.ellipse + h.stats.arc + h.stats.fill, 0, 'weather=off pauses all ambient realm particles');
});

test('Phase 41.3: 60fps Golden Treasure & Divine Weapon Ray Burst triggers on bag pickup, rare drop & excavation notices + respects reduced-motion', () => {
  const h = bootStudioSandbox();
  const fx = h.windowObj.__vlcmRealmTreasureFx;
  h.windowObj.__vlcmDayNight.setMode('noon');
  const offBtns = h.createdElements.filter((e) => e.tagName === 'BUTTON' && e.textContent === 'Tắt');
  offBtns[1].click(); // turn off ambient weather so we measure ONLY Golden Ray Burst draws!

  const toastEl = h.createdElements.find((e) => e.className.includes('vl-treasure-toast'));
  assert.ok(toastEl, 'Jade-Gold treasure toast element mounted');

  // 1. Picking up a common potion (1001, quality 1) does NOT fire golden rays
  h.emitBagAdd([{ id: 1001, quality: 1 }]);
  assert.equal(fx.getTreasureState().count, 0, 'common potion ignored');

  // 2. Picking up a Hong Hoang Divine Weapon (101863, quality 6) fires divine_weapon Golden Ray Burst!
  h.emitBagAdd([{ id: 101863, quality: 6 }]);
  const st1 = fx.getTreasureState();
  assert.equal(st1.active, true);
  assert.equal(st1.tier, 'divine_weapon');
  assert.match(st1.label, /Càn Khôn Thánh Hỏa Thần Đao/);
  assert.equal(toastEl.classList.contains('is-show'), true);
  assert.equal(toastEl.classList.contains('is-divine'), true);

  h.resetDrawStats();
  h.stepFrame(80);
  // 1 sky pillar gradient + 14 sunburst ray gradients = 15 gradients; 2 expanding shockwave rings; 32 sparks + 15 fills = 47 fills
  assert.equal(h.stats.grad, 15, 'drew vertical sky pillar + 14 rotating golden sunburst rays');
  assert.equal(h.stats.stroke, 2, 'drew dual expanding golden-jade shockwave rings');
  assert.equal(h.stats.fill, 1 + 14 + 32, 'drew pillar + 14 rays + 32 golden star sparks');

  // Immediate duplicate notice within 850ms is cleanly debounced
  h.windowObj.vlcm.bus.emit('notice', { type: 1, text: '【Thần Binh Xuất Thế】Đoạt được 【Càn Khôn Thánh Hỏa Thần Đao】!' });
  assert.equal(fx.getTreasureState().count, 1, 'debounced simultaneous duplicate trigger within 850ms');

  // 3. Treasure excavation notice after 1.5s triggers "treasure" tier Golden Ray Burst!
  h.advance(1500);
  h.windowObj.vlcm.bus.emit('notice', {
    type: 1,
    text: '【Khai Quật Kho Báu Cổ】Chúc mừng đại hiệp đào được 1 × [Rương Cổ Vật Hoàng Kim]!',
  });
  const st2 = fx.getTreasureState();
  assert.equal(st2.count, 2);
  assert.equal(st2.tier, 'treasure');
  assert.equal(toastEl.classList.contains('is-divine'), false);

  h.resetDrawStats();
  h.stepFrame(60);
  assert.equal(h.stats.grad, 11, 'treasure tier drew sky pillar + 10 golden sunburst rays');

  // 4. Ground rare-drop event for Rương Phong Ấn Hoàng Kim also triggers Golden Ray Burst
  h.advance(1500);
  h.windowObj.vlcm.bus.emit('item:rare-drop', { name: 'Rương Phong Ấn Hoàng Kim', quality: 6 });
  assert.equal(fx.getTreasureState().count, 3);

  // 5. Reduced-motion & cpu-soft pause 100% of canvas ray/spark rendering
  h.setReducedMotion(true);
  h.resetDrawStats();
  h.stepFrame(60);
  assert.equal(h.stats.grad + h.stats.fill + h.stats.stroke, 0, 'prefers-reduced-motion pauses 60fps canvas ray burst');

  h.setReducedMotion(false);
  h.docEl.classList.add('cpu-soft');
  h.resetDrawStats();
  h.stepFrame(60);
  assert.equal(h.stats.grad + h.stats.fill + h.stats.stroke, 0, 'cpu-soft pauses 60fps canvas ray burst');
});

test('Phase 41.4: Live HTTP serve-time patch delivery serves #vl-weather-canvas realm mist, stardust & golden rays cleanly (200 OK)', async () => {
  const warnings = [];
  const patcher = createPatcher({ enabled: true, warn: (m) => warnings.push(m) });
  const mainRel = PATCHES.find((p) => p.id === 'hd-graphics-studio').file;
  const cssRel = 'v/7c1bebf98598/css/game.css';

  const srv = http.createServer((req, res) => {
    const rel = req.url.replace(/^\//, '');
    if (rel === mainRel) {
      const out = patcher.apply(mainRel, fs.readFileSync(path.join(READABLE_ROOT, mainRel), 'utf8'), 'readable');
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
      res.end(out.text);
      return;
    }
    if (rel === cssRel) {
      const out = patcher.apply(cssRel, fs.readFileSync(path.join(ROOT, 'client/cdn-mct.tepaylink.vn/h5', cssRel), 'utf8'));
      res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' });
      res.end(out.text);
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  try {
    const port = srv.address().port;
    const [jsRes, cssRes] = await Promise.all([
      fetch(`http://127.0.0.1:${port}/${mainRel}`),
      fetch(`http://127.0.0.1:${port}/${cssRel}`),
    ]);
    assert.equal(jsRes.status, 200);
    assert.equal(cssRes.status, 200);
    const [jsBody, cssBody] = await Promise.all([jsRes.text(), cssRes.text()]);
    assert.match(jsBody, /__vlcmRealmTreasureFx/);
    assert.match(jsBody, /drawAzureImmortalMist/);
    assert.match(jsBody, /drawPrimordialStardust/);
    assert.match(jsBody, /drawGoldenTreasureRays/);
    assert.match(cssBody, /\.vl-treasure-toast/);
    assert.deepEqual(warnings, []);
  } finally {
    await new Promise((resolve) => srv.close(resolve));
  }
});
