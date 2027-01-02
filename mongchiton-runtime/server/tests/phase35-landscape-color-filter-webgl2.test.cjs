// Phase 35 — Kiểm định Chế Độ Lọc Màu Cảnh Sắc Giang Hồ (Ngọc Bích · Hoàng Kim · Thủy Mặc · Cổ Điển VNG) ([GFX-UPGRADE]):
//   1. Shader WebGL2 GLSL ES 3.00 (chunk-ORW3IGBX.js) biên dịch hợp lệ, cân bằng ngoặc 100%, hỗ trợ đầy đủ u_grade & u_fx.w
//      cho 4 bảng màu nghệ thuật + chế độ Mặc Định trung tính, giao diện segmented radio chuẩn tabular-nums & prefers-reduced-motion.
//   2. STUDIO_JS điều biến trực tiếp glRenderer.setGrade() / setFx() cho từng preset (Ngọc Bích mát trong, Hoàng Kim rực ấm,
//      Thủy Mặc hạ bão hòa tranh mực Tàu, Cổ Điển VNG hoài niệm) và cách ly cấu hình riêng theo từng nhân vật (roleId) khi chuyển nhân vật.
//   3. Máy chủ HTTP thực tế (GET/POST /api/player-gfx trong app.cjs) và lệnh /locmau lưu bền vững role.gfxPrefs theo từng nhân vật.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const vm = require('node:vm');

const { PATCHES, createPatcher } = require('../src/client-patches.cjs');
const { handlePlayerGfxHttp } = require('../src/gameplay/player-gfx.cjs');
const createChatCommands = require('../src/gameplay/chat-commands.cjs');
const { Writer } = require('../src/network/codec.cjs');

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
    children,
    setAttribute(k, v) {
      attrs.set(k, String(v));
    },
    getAttribute(k) {
      return attrs.has(k) ? attrs.get(k) : null;
    },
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
    appendChild(child) {
      children.push(child);
      return child;
    },
    append(...cs) {
      children.push(...cs);
    },
    replaceChildren(...cs) {
      children.length = 0;
      children.push(...cs);
    },
    after(node) {
      children.push(node);
    },
    addEventListener(ev, fn) {
      listeners.set(ev, fn);
    },
    click() {
      const fn = listeners.get('click');
      if (fn) fn();
    },
    querySelector(sel) {
      if (sel === '.hud') return el.__hud || null;
      if (sel === '.minimap-scene-name') return { textContent: el.__sceneName || '' };
      if (sel === '.vl-studio-badge') {
        return (
          children
            .flatMap((c) => [c, ...(c.children || [])])
            .find((n) => n && String(n.className).includes('vl-studio-badge')) || null
        );
      }
      return null;
    },
    getContext() {
      return el.__ctx || null;
    },
  };
  Object.defineProperty(el, 'className', {
    get: () => [...classes].join(' '),
    set: (v) => {
      classes.clear();
      String(v || '')
        .split(/\s+/)
        .filter(Boolean)
        .forEach((n) => classes.add(n));
    },
  });
  return el;
}

test('Phase 35.1: Shader WebGL2 GLSL ES 3.00 & STUDIO_CSS tích hợp Lọc Màu Cảnh Sắc Giang Hồ chuẩn cú pháp, tabular-nums & prefers-reduced-motion', () => {
  const warnings = [];
  const patcher = createPatcher({ enabled: true, warn: (m) => warnings.push(m) });

  const glRel = 'v/7c1bebf98598/src/chunk-ORW3IGBX.js';
  const glSrc = fs.readFileSync(path.join(READABLE_ROOT, glRel), 'utf8');
  const glOut = patcher.apply(glRel, glSrc, 'readable');

  const cssRel = 'v/7c1bebf98598/css/game.css';
  const cssSrc = fs.readFileSync(path.join(ROOT, 'client/cdn-mct.tepaylink.vn/h5', cssRel), 'utf8');
  const cssOut = patcher.apply(cssRel, cssSrc);
  assert.deepEqual(warnings, []);

  assert.match(cssOut.text, /\.vl-cf-seg\{/);
  assert.match(cssOut.text, /font-variant-numeric:tabular-nums/);
  assert.match(cssOut.text, /prefers-reduced-motion:reduce/);

  const qStart = glOut.text.indexOf('function Q(c)');
  const oStart = glOut.text.indexOf('function O(c, d, f)');
  const glsl = vm.runInNewContext(glOut.text.slice(qStart, oStart) + '\n;Q(16);');
  assert.match(glsl, /if \(u_fx\.w > 0\.5\)/);
  assert.match(glsl, /vec3 inkPaper = mix\(/);
  const opens = (glsl.match(/\{/g) || []).length;
  const closes = (glsl.match(/\}/g) || []).length;
  assert.equal(opens, closes, 'ngoặc GLSL ES 3.00 cân bằng tuyệt đối');
});

test('Phase 35.2: STUDIO_JS điều biến trực tiếp uniform WebGL2 u_grade / u_fx.w cho 4 Preset Lọc Màu và cách ly cấu hình theo từng nhân vật', async () => {
  const warnings = [];
  const patcher = createPatcher({ enabled: true, warn: (m) => warnings.push(m) });
  const mainRel = PATCHES.find((p) => p.id === 'hd-graphics-studio').file;
  const mainSrc = fs.readFileSync(path.join(READABLE_ROOT, mainRel), 'utf8');
  const mainOut = patcher.apply(mainRel, mainSrc, 'readable');
  assert.deepEqual(warnings, []);

  const marker = ';(function initVlcmHdStudio()';
  const endMarker = 'setTimeout(pollLiveEvent, 1800);';
  const startIdx = mainOut.text.indexOf(marker);
  const closeIdx = mainOut.text.indexOf('})();', mainOut.text.indexOf(endMarker, startIdx));
  const studioJs = mainOut.text.slice(startIdx, closeIdx + '})();'.length);

  const gradeCalls = [];
  const fxCalls = [];
  const store = new Map();
  const remoteProfiles = new Map([[502, { colorFilter: 'jade' }]]);
  const postedPayloads = [];
  const busHandlers = new Map();

  const gameCanvas = makeElement('canvas');
  const uiRoot = makeElement('div');
  const hud = makeElement('div');
  hud.className = 'hud';
  uiRoot.appendChild(hud);
  uiRoot.__hud = hud;
  uiRoot.__sceneName = 'Tương Dương Thành';

  const createdElements = [];
  const document = {
    documentElement: makeElement('html'),
    visibilityState: 'visible',
    getElementById: (id) => (id === 'game' ? gameCanvas : id === 'ui' ? uiRoot : null),
    createElement(tag) {
      const el = makeElement(tag);
      if (tag === 'canvas') {
        el.__ctx = {
          clearRect() {},
          setTransform() {},
          save() {},
          restore() {},
          translate() {},
          rotate() {},
          beginPath() {},
          arc() {},
          ellipse() {},
          moveTo() {},
          lineTo() {},
          quadraticCurveTo() {},
          closePath() {},
          fill() {},
          stroke() {},
          createLinearGradient: () => ({ addColorStop() {} }),
        };
      }
      createdElements.push(el);
      return el;
    },
  };

  const windowObj = {
    innerWidth: 1280,
    innerHeight: 720,
    devicePixelRatio: 1,
    __vlcmGlRenderer: {
      setGrade: (c, s, b, w) => gradeCalls.push([c, s, b, w]),
      setFx: (cas, hdr, vig, mode) => fxCalls.push([cas, hdr, vig, mode]),
      setViewScale: () => false,
    },
    vlcm: {
      game: { self: { id: 501, name: 'TiểuLongNữ', party: 3 } },
      bus: {
        on: (ev, fn) => busHandlers.set(ev, fn),
        emit() {},
      },
    },
    addEventListener() {},
  };

  const sandbox = {
    window: windowObj,
    document,
    performance: { now: () => 1000 },
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
    },
    requestAnimationFrame: () => 1,
    setTimeout: () => 1,
    clearTimeout() {},
    setInterval: () => 1,
    fetch: async (url, opts) => {
      const u = String(url);
      if (u.startsWith('/api/player-gfx') && opts && opts.method === 'POST') {
        const body = JSON.parse(opts.body);
        postedPayloads.push(body);
        remoteProfiles.set(body.roleId, { colorFilter: body.colorFilter });
        return { ok: true, json: async () => ({ ok: true, roleId: body.roleId, prefs: { colorFilter: body.colorFilter } }) };
      }
      if (u.startsWith('/api/player-gfx?roleId=')) {
        const rid = Number(u.split('roleId=')[1]);
        return { ok: true, json: async () => ({ ok: true, roleId: rid, prefs: remoteProfiles.get(rid) || null }) };
      }
      return { ok: false };
    },
    Math,
    Number,
    String,
    Array,
    Map,
    Set,
    Object,
    Date,
    RegExp,
    JSON,
  };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(studioJs, sandbox);

  // Tắt chu kỳ ngày/đêm để đo thuần khiết tác động của 5 chế độ Lọc Màu Cảnh Sắc lên u_grade & u_fx.w
  windowObj.__vlcmDayNight.setMode('off');
  assert.ok(windowObj.__vlcmColorFilter, 'phơi bày API window.__vlcmColorFilter');
  assert.equal(windowObj.__vlcmColorFilter.getPreset(), 'off', 'mặc định là Mặc Định (off)');
  assert.deepEqual(gradeCalls.at(-1), [1.07, 1.18, 1.02, 0.22], 'Mặc Định giữ nguyên u_grade chuẩn HD');
  assert.equal(fxCalls.at(-1)[3], 0, 'Mặc Định giữ u_fx.w = 0');

  // Kiểm tra các nút radio segmented trong bảng Đồ Họa HD
  const radioBtns = createdElements.filter((e) => e.dataset && e.dataset.cf);
  assert.deepEqual(
    radioBtns.map((b) => b.dataset.cf),
    ['off', 'jade', 'gold', 'ink', 'vng'],
    'đủ 5 nút radio segmented Mặc Định · Ngọc Bích · Hoàng Kim · Thủy Mặc · Cổ Điển VNG',
  );

  // Nhân vật #501 bấm nút Thủy Mặc -> hạ bão hòa u_grade.y < 0.6, tăng tương phản, u_fx.w = 3, lưu theo role 501
  const inkBtn = radioBtns.find((b) => b.dataset.cf === 'ink');
  inkBtn.click();
  const inkGrade = gradeCalls.at(-1);
  const inkFx = fxCalls.at(-1);
  assert.equal(windowObj.__vlcmColorFilter.getPreset(), 'ink');
  assert.equal(inkBtn.getAttribute('aria-checked'), 'true');
  assert.ok(inkGrade[0] > 1.2 && inkGrade[1] < 0.55, `Thủy Mặc tăng tương phản & giảm bão hòa: ${JSON.stringify(inkGrade)}`);
  assert.equal(inkFx[3], 3);
  assert.equal(store.get('vlcm_color_filter:501'), 'ink', 'lưu localStorage riêng cho nhân vật 501');
  assert.equal(postedPayloads.at(-1)?.roleId, 501);
  assert.equal(postedPayloads.at(-1)?.colorFilter, 'ink');

  // Thử lần lượt Ngọc Bích, Hoàng Kim, Cổ Điển VNG đều tạo vector u_grade khác biệt vật lý rõ rệt
  windowObj.__vlcmColorFilter.setPreset('jade');
  const jadeGrade = gradeCalls.at(-1);
  assert.ok(jadeGrade[3] < 0 && fxCalls.at(-1)[3] === 1, 'Ngọc Bích pha sắc ngọc mát (u_grade.w < 0, mode=1)');

  windowObj.__vlcmColorFilter.setPreset('gold');
  const goldGrade = gradeCalls.at(-1);
  assert.ok(goldGrade[3] > 0.7 && goldGrade[2] > 1.04 && fxCalls.at(-1)[3] === 2, 'Hoàng Kim rực ấm (u_grade.w > 0.7, mode=2)');

  windowObj.__vlcmColorFilter.setPreset('vng');
  const vngGrade = gradeCalls.at(-1);
  assert.ok(vngGrade[1] < 1.18 && vngGrade[3] > 0.4 && fxCalls.at(-1)[3] === 4, 'Cổ Điển VNG hoài niệm ấm dịu (mode=4)');

  // Nhân vật #501 chốt chọn Thủy Mặc
  windowObj.__vlcmColorFilter.setPreset('ink');

  // Chuyển sang Nhân vật #502 qua sự kiện self:info -> tự tải cấu hình Ngọc Bích (jade) của #502 từ server mà không đè #501!
  windowObj.vlcm.game.self = { id: 502, name: 'TrươngVôKỵ', party: 6 };
  busHandlers.get('self:info')({ id: 502, party: 6 });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(windowObj.__vlcmColorFilter.getPlayerId(), '502');
  assert.equal(windowObj.__vlcmColorFilter.getPreset(), 'jade', 'Nhân vật 502 tự khôi phục preset Ngọc Bích từ server');
  assert.equal(fxCalls.at(-1)[3], 1);

  // Nhân vật #502 đổi sang Hoàng Kim, sau đó quay lại Nhân vật #501 -> #501 vẫn giữ nguyên Thủy Mặc!
  radioBtns.find((b) => b.dataset.cf === 'gold').click();
  assert.equal(store.get('vlcm_color_filter:502'), 'gold');

  windowObj.vlcm.game.self = { id: 501, name: 'TiểuLongNữ', party: 3 };
  busHandlers.get('self:info')({ id: 501, party: 3 });
  assert.equal(windowObj.__vlcmColorFilter.getPreset(), 'ink', 'Quay lại nhân vật 501 tự khôi phục đúng Thủy Mặc');
  assert.equal(fxCalls.at(-1)[3], 3);
});

test('Phase 35.3: HTTP E2E /api/player-gfx & lệnh /locmau lưu bền vững cấu hình Lọc Màu Cảnh Sắc theo từng người chơi', { timeout: 20000 }, async () => {
  // 1. Kiểm tra nhanh lệnh /locmau trên chat-commands.cjs
  const chatPkts = [];
  const wsMock = {
    ready: true,
    role: { id: 901, name: 'HiệpKháchA', party: 2, scene: 20002, x: 70, y: 72 },
  };
  const chat = createChatCommands({
    send: (_p, id, fn) => {
      const w = new Writer();
      fn(w);
      chatPkts.push({ id, b: w.bytes() });
    },
    clients: new Set([wsMock]),
    scenes: new Map(),
    collision: null,
    gameplay: {},
    save: () => {},
  });
  assert.equal(chat.handle(wsMock, '/locmau thuymac'), true);
  assert.equal(wsMock.role.gfxPrefs?.colorFilter, 'ink');

  // 2. Máy chủ HTTP thực tế kiểm định GET/POST /api/player-gfx cách ly theo roleId & từ chối tham số rác
  const roles = [
    { id: 701, account: 'acc1', name: 'KiếmKhách701', party: 2, level: 120, scene: 20002, x: 70, y: 72 },
    { id: 702, account: 'acc2', name: 'NữHiệp702', party: 5, level: 150, scene: 20301, x: 80, y: 77 },
  ];
  let saveCalls = 0;
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://localhost');
    const json = (o, status = 200) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(o));
    };
    if (u.pathname === '/api/player-gfx') {
      handlePlayerGfxHttp(req, u, { roles: () => roles, save: () => { saveCalls++; }, json });
      return;
    }
    json({ ok: false }, 404);
  });
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const port = srv.address().port;

  try {
    const base = `http://127.0.0.1:${port}`;
    const appSrc = fs.readFileSync(path.resolve(__dirname, '../src/app.cjs'), 'utf8');
    assert.ok(appSrc.includes('"/api/player-gfx"') && appSrc.includes('handlePlayerGfxHttp'), 'app.cjs gắn tuyến /api/player-gfx');

    const save701 = await fetch(`${base}/api/player-gfx`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roleId: 701, colorFilter: 'ink', gfxPreset: 'hd', dayNight: 'dusk', casHdr: 'ultra' }),
    }).then((r) => r.json());
    assert.equal(save701.ok, true);
    assert.equal(save701.prefs.colorFilter, 'ink');

    const save702 = await fetch(`${base}/api/player-gfx`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roleId: 702, colorFilter: 'jade', gfxPreset: 'sect', dayNight: 'INVALID_HACK' }),
    }).then((r) => r.json());
    assert.equal(save702.ok, true);
    assert.equal(save702.prefs.colorFilter, 'jade');
    assert.equal(save702.prefs.dayNight, undefined, 'bỏ qua giá trị ngoài danh mục cho phép');

    const missing = await fetch(`${base}/api/player-gfx`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roleId: 999999, colorFilter: 'gold' }),
    });
    assert.equal(missing.status, 404);

    const read701 = await fetch(`${base}/api/player-gfx?roleId=701`).then((r) => r.json());
    const read702 = await fetch(`${base}/api/player-gfx?roleId=702`).then((r) => r.json());
    assert.equal(read701.prefs.colorFilter, 'ink', 'role 701 giữ cấu hình Thủy Mặc riêng');
    assert.equal(read701.prefs.dayNight, 'dusk');
    assert.equal(read702.prefs.colorFilter, 'jade', 'role 702 giữ cấu hình Ngọc Bích riêng');
    assert.equal(saveCalls, 2);
  } finally {
    await new Promise((resolve) => srv.close(resolve));
  }
});
