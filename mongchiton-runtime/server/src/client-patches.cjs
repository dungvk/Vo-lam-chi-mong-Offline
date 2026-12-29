// Serve-time patches for the mirrored client. The files under client/ are never edited: the static
// handler in app.cjs passes each text response through apply() after the domain rewrite.
//
// Every patch is an exact-string replacement keyed by the file's path under the CDN root, and its
// `find` must occur exactly once in that file. If any patch of a file does not (another client
// build, a re-mirrored chunk), the whole file is served unpatched and a warning is logged once,
// rather than serving a half-patched chunk. CLIENT_PATCHES=0 turns the layer off.
//
// A patch sees the text actually served: by default the readable client (client-readable/, plain
// string literals, prettier-formatted), or the obfuscated mirror with CLIENT_READABLE=0, where strings
// sit in an encoded table and a patch has to replace the decoder call at the use site (`d(0x424)`).
// Give such a patch `variant: 'readable'` or `'original'`; a patch without one applies to both. The
// key is always the mirror path. docs/CLIENT-CHUNKS.md.
//
// The five patches that rewrote the quest-gate copy (Ám khí, Cung tên, the Ám khí inspect text, the
// Đan điền tab tooltip and its guide step) were removed when those systems went back to the original
// Trưởng Lão quests (508, 509, 510), so the client shows its own text again (docs/FEATURE-UNLOCKS.md).
//
// Full kungfu names (user decision, 2026-12-11): the Mộng Chí Tôn client abbreviates Độc Cô Cửu Kiếm
// and Giáng Long Thập Bát Chưởng as "Độc Cô 9 Kiếm" / "GL 18 Chưởng" on the Công pháp tab buttons, the
// GL18 panel title and the two lực chiến lines; its own tips and notices use the full names. The tab
// buttons are 80 px wide with nowrap, which is why the client shortened them, so kungfu.css lets a
// button wrap to two lines (one-line buttons keep their 20 px height). Readable form only for the JS:
// with CLIENT_READABLE=0 the encoded strings are left as they are.
const crypto = require('crypto');

const BUILD = 'v/7c1bebf98598/src/';
const DUGU = 'Độc Cô Cửu Kiếm', GL18 = 'Giáng Long Thập Bát Chưởng';

const STUDIO_CSS = [
  'body,#ui{ -webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility }',
  '#game{ transition:filter .35s ease }',
  '#vl-weather-canvas{ position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:5 }',
  '.vl-studio-wrap{ position:absolute;right:8px;top:184px;z-index:28;pointer-events:auto;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;user-select:none }',
  '.minimap-panel.is-collapsed~.vl-studio-wrap{ top:30px }',
  '.vl-studio-pill{ display:flex;align-items:center;gap:5px;height:24px;padding:0 10px;border:1px solid rgba(245,214,128,.65);border-radius:12px;background:linear-gradient(180deg,rgba(32,20,8,.92),rgba(14,9,4,.95));color:#f5d680;font-size:11px;font-weight:700;letter-spacing:.02em;box-shadow:0 2px 10px rgba(0,0,0,.65),inset 0 1px 0 rgba(255,235,170,.25);cursor:pointer;transition:transform .15s ease,border-color .15s ease }',
  '.vl-studio-pill:hover{ border-color:#ffe799;transform:translateY(-1px);color:#fff3c4 }',
  '.vl-studio-panel{ margin-top:5px;width:236px;padding:9px 10px;border:1px solid rgba(212,168,67,.6);border-radius:9px;background:linear-gradient(180deg,rgba(20,14,7,.95),rgba(10,7,4,.96));box-shadow:0 10px 28px rgba(0,0,0,.8),inset 0 1px 0 rgba(255,220,130,.18);color:#e8dcc0;font-size:11px }',
  '.vl-studio-sec{ margin-top:7px;padding-top:6px;border-top:1px solid rgba(212,168,67,.2) }',
  '.vl-studio-sec:first-child{ margin-top:0;padding-top:0;border-top:0 }',
  '.vl-studio-lbl{ display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;color:#f5d680;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.05em }',
  '.vl-studio-grid{ display:grid;grid-template-columns:1fr 1fr;gap:4px }',
  '.vl-studio-grid3{ display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px }',
  '.vl-studio-btn{ height:23px;padding:0 5px;border:1px solid rgba(190,148,58,.38);border-radius:5px;background:rgba(38,26,11,.85);color:#e8dcc0;font-size:11px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;transition:background .15s,border-color .15s,color .15s }',
  '.vl-studio-btn:hover{ background:rgba(82,55,18,.92);border-color:#f5d680;color:#fff }',
  '.vl-studio-btn.is-on{ background:linear-gradient(180deg,#7a5310,#4a3006);border-color:#ffe08a;color:#fff6d6;box-shadow:0 0 8px rgba(245,214,128,.28) }',
].join('');

const STUDIO_JS = `
;(function initVlcmHdStudio() {
  if (typeof window === "undefined" || typeof document === "undefined" || window.__vlcmHdStudio) return;
  window.__vlcmHdStudio = true;
  const vl = window.vlcm || {};
  const gameCanvas = document.getElementById("game");
  const uiRoot = document.getElementById("ui");
  if (!gameCanvas || !uiRoot) return;

  const GFX_PRESETS = [
    { key: "orig", label: "Nguyên Bản", filter: "none" },
    { key: "hd", label: "Kiếm Hiệp HD", filter: "contrast(1.06) saturate(1.16) brightness(1.02)" },
    { key: "gold", label: "Hoàng Kim", filter: "contrast(1.1) saturate(1.24) sepia(0.08) brightness(1.03)" },
    { key: "moon", label: "Ánh Trăng", filter: "contrast(1.12) saturate(1.1) hue-rotate(-8deg) brightness(0.97)" },
  ];
  const WEATHER_MODES = [
    { key: "auto", label: "Tự Động" },
    { key: "peach", label: "Hoa Đào" },
    { key: "snow", label: "Tuyết Rơi" },
    { key: "firefly", label: "Đom Đóm" },
    { key: "ember", label: "Lửa Chiến" },
    { key: "off", label: "Tắt" },
  ];

  const readStore = (k, def) => { try { return localStorage.getItem(k) || def; } catch { return def; } };
  const writeStore = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

  let gfxKey = readStore("vlcm_gfx_preset", "hd");
  let weatherMode = readStore("vlcm_weather_mode", "auto");
  let orbCycle = 1;

  function applyGfx(key) {
    const p = GFX_PRESETS.find((x) => x.key === key) || GFX_PRESETS[1];
    gfxKey = p.key;
    writeStore("vlcm_gfx_preset", gfxKey);
    gameCanvas.style.filter = p.filter === "none" ? "" : p.filter;
    syncButtons();
  }

  // Dynamic 60fps Map Weather Canvas (between #game and #ui)
  const wCanvas = document.createElement("canvas");
  wCanvas.id = "vl-weather-canvas";
  gameCanvas.after(wCanvas);
  const ctx = wCanvas.getContext("2d");
  let vw = 0, vh = 0;
  function resizeWeather() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    vw = window.innerWidth || 1280;
    vh = window.innerHeight || 720;
    wCanvas.width = Math.max(1, Math.floor(vw * dpr));
    wCanvas.height = Math.max(1, Math.floor(vh * dpr));
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizeWeather();
  window.addEventListener("resize", resizeWeather, { passive: true });

  function resolveWeatherKind() {
    if (weatherMode !== "auto") return weatherMode;
    const scEl = uiRoot.querySelector(".minimap-scene-name");
    const name = (scEl && scEl.textContent ? scEl.textContent : "").toLowerCase();
    if (!name) return "off";
    if (/hoa sơn|tuyết|băng|hàn/.test(name)) return "snow";
    if (/chiến|lôi đài|thí luyện|hoàng lăng|địa cung|tỷ võ/.test(name)) return "ember";
    if (/chung nam|cổ mộ|tuyệt tình|thần điêu|trúc|rừng/.test(name)) return "firefly";
    if (/đào hoa|tương dương|ngưu gia|biện kinh|lâm an/.test(name)) return "peach";
    return "firefly";
  }

  const MAX_P = 38;
  const parts = Array.from({ length: MAX_P }, () => ({ x: 0, y: 0, vx: 0, vy: 0, r: 3, a: 0.6, rot: 0, vr: 0, ph: 0 }));
  function seedParticle(p, kind, randomY) {
    p.x = Math.random() * (vw || 1280);
    p.y = randomY ? Math.random() * (vh || 720) : (kind === "ember" ? (vh || 720) + 10 : -12);
    p.rot = Math.random() * Math.PI * 2;
    p.ph = Math.random() * Math.PI * 2;
    if (kind === "snow") {
      p.vx = -0.35 + Math.random() * 0.7;
      p.vy = 0.7 + Math.random() * 1.1;
      p.r = 1.6 + Math.random() * 2.2;
      p.a = 0.45 + Math.random() * 0.45;
      p.vr = 0.01;
    } else if (kind === "ember") {
      p.vx = -0.5 + Math.random() * 1.0;
      p.vy = -(0.9 + Math.random() * 1.5);
      p.r = 1.4 + Math.random() * 2.0;
      p.a = 0.5 + Math.random() * 0.45;
      p.vr = 0.02;
    } else if (kind === "firefly") {
      p.y = Math.random() * (vh || 720);
      p.vx = -0.35 + Math.random() * 0.7;
      p.vy = -0.3 + Math.random() * 0.6;
      p.r = 1.8 + Math.random() * 1.8;
      p.a = 0.35 + Math.random() * 0.55;
      p.vr = 0.03;
    } else {
      p.vx = -0.8 - Math.random() * 0.8;
      p.vy = 0.75 + Math.random() * 0.95;
      p.r = 3.2 + Math.random() * 2.4;
      p.a = 0.55 + Math.random() * 0.35;
      p.vr = -0.03 + Math.random() * 0.06;
    }
  }
  let curKind = "";
  function tickWeather(nowMs) {
    requestAnimationFrame(tickWeather);
    if (!ctx || document.visibilityState === "hidden") return;
    const cpuSoft = document.documentElement.classList.contains("cpu-soft");
    const kind = cpuSoft ? "off" : resolveWeatherKind();
    if (kind === "off") {
      if (curKind !== "off") {
        ctx.clearRect(0, 0, vw, vh);
        curKind = "off";
      }
      return;
    }
    if (kind !== curKind) {
      curKind = kind;
      for (let i = 0; i < MAX_P; i++) seedParticle(parts[i], kind, true);
    }
    ctx.clearRect(0, 0, vw, vh);
    for (let i = 0; i < MAX_P; i++) {
      const p = parts[i];
      p.x += p.vx + Math.sin(nowMs * 0.0015 + p.ph) * 0.3;
      p.y += p.vy;
      p.rot += p.vr;
      if (kind === "ember") {
        if (p.y < -15 || p.x < -20 || p.x > vw + 20) seedParticle(p, kind, false);
      } else if (kind === "firefly") {
        if (p.x < -20) p.x = vw + 15;
        if (p.x > vw + 20) p.x = -15;
        if (p.y < -20) p.y = vh + 15;
        if (p.y > vh + 20) p.y = -15;
      } else if (p.y > vh + 15 || p.x < -25 || p.x > vw + 25) {
        seedParticle(p, kind, false);
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      if (kind === "peach") {
        ctx.rotate(p.rot);
        ctx.fillStyle = "rgba(255,182,205," + p.a.toFixed(2) + ")";
        ctx.beginPath();
        ctx.ellipse(0, 0, p.r, p.r * 0.58, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (kind === "snow") {
        ctx.fillStyle = "rgba(240,248,255," + p.a.toFixed(2) + ")";
        ctx.beginPath();
        ctx.arc(0, 0, p.r, 0, Math.PI * 2);
        ctx.fill();
      } else if (kind === "ember") {
        const pulse = p.a * (0.65 + 0.35 * Math.sin(nowMs * 0.008 + p.ph));
        ctx.fillStyle = "rgba(255,165,52," + pulse.toFixed(2) + ")";
        ctx.beginPath();
        ctx.arc(0, 0, p.r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const pulse = p.a * (0.45 + 0.55 * Math.sin(nowMs * 0.004 + p.ph));
        ctx.fillStyle = "rgba(190,255,150," + pulse.toFixed(2) + ")";
        ctx.beginPath();
        ctx.arc(0, 0, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
  requestAnimationFrame(tickWeather);

  function sendCmd(cmd) {
    if (vl.socket && typeof vl.socket.send === "function") {
      vl.socket.send(4, (w) => w.u8(1).str(cmd));
    }
  }

  function openLiantiTab() {
    const charBtn = uiRoot.querySelector(".hud-fn-char");
    const cp = uiRoot.querySelector(".cp-char");
    if (charBtn && (!cp || cp.classList.contains("hidden"))) charBtn.click();
    setTimeout(() => {
      const tab = uiRoot.querySelector('.cp-menu-btn[data-key="lianti"]');
      if (tab) tab.click();
    }, 60);
  }

  function openCurioWindow() {
    if (vl.bus && typeof vl.bus.emit === "function") {
      const ev = { func: 17, handled: false };
      vl.bus.emit("npc:function", ev);
      if (ev.handled) return;
    }
    sendCmd("/doco");
  }

  // Build Collapsible Studio HUD below Minimap
  const wrap = document.createElement("div");
  wrap.className = "vl-studio-wrap hidden";
  const pill = document.createElement("button");
  pill.type = "button";
  pill.className = "vl-studio-pill";
  pill.textContent = "✨ Đồ Họa & Lối Chơi";
  const panel = document.createElement("div");
  panel.className = "vl-studio-panel hidden";
  pill.addEventListener("click", () => panel.classList.toggle("hidden"));

  const gfxBtns = new Map();
  const weatherBtns = new Map();

  function makeSec(title) {
    const sec = document.createElement("div");
    sec.className = "vl-studio-sec";
    const lbl = document.createElement("div");
    lbl.className = "vl-studio-lbl";
    lbl.textContent = title;
    sec.appendChild(lbl);
    panel.appendChild(sec);
    return sec;
  }

  const s1 = makeSec("Đồ Họa WebGL2 Ultra-HD");
  const g1 = document.createElement("div");
  g1.className = "vl-studio-grid";
  for (const p of GFX_PRESETS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "vl-studio-btn";
    b.textContent = p.label;
    b.addEventListener("click", () => applyGfx(p.key));
    gfxBtns.set(p.key, b);
    g1.appendChild(b);
  }
  s1.appendChild(g1);

  const s2 = makeSec("Thời Tiết Động Theo Map");
  const g2 = document.createElement("div");
  g2.className = "vl-studio-grid3";
  for (const m of WEATHER_MODES) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "vl-studio-btn";
    b.textContent = m.label;
    b.addEventListener("click", () => {
      weatherMode = m.key;
      writeStore("vlcm_weather_mode", weatherMode);
      syncButtons();
    });
    weatherBtns.set(m.key, b);
    g2.appendChild(b);
  }
  s2.appendChild(g2);

  const s3 = makeSec("Tủ Ngoại Trang & Linh Châu 360°");
  const g3 = document.createElement("div");
  g3.className = "vl-studio-grid3";
  [
    ["👑 Phối Đẹp", () => sendCmd("/ngoaitrang ngau")],
    ["💫 Châu 360°", () => { sendCmd("/ngoaitrang chau " + orbCycle); orbCycle = (orbCycle % 5) + 1; }],
    ["📋 Tủ Đồ", () => sendCmd("/ngoaitrang")],
  ].forEach(([txt, fn]) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "vl-studio-btn";
    b.textContent = txt;
    b.addEventListener("click", fn);
    g3.appendChild(b);
  });
  s3.appendChild(g3);

  const s4 = makeSec("Cảnh Giới & Hoạt Động Mới");
  const g4 = document.createElement("div");
  g4.className = "vl-studio-grid";
  [
    ["🐉 Rèn Luyện Thể", openLiantiTab],
    ["🏺 Sưu Tầm Đồ Cổ", openCurioWindow],
    ["🔥 Chuyển Sinh", () => sendCmd("/chuyensinh")],
    ["🎯 Truy Nã Ngày", () => sendCmd("/truyna")],
    ["⚔ Lôi Đài 10 Đợt", () => sendCmd("/thiluyen")],
    ["🐉 Tình Báo BOSS", () => sendCmd("/boss")],
    ["⚡ Max Kỹ Năng", () => sendCmd("/maxskill")],
    ["🧹 Dọn Rác Túi", () => sendCmd("/donetui")],
  ].forEach(([txt, fn]) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "vl-studio-btn";
    b.textContent = txt;
    b.addEventListener("click", fn);
    g4.appendChild(b);
  });
  s4.appendChild(g4);

  function syncButtons() {
    for (const [k, b] of gfxBtns) b.classList.toggle("is-on", k === gfxKey);
    for (const [k, b] of weatherBtns) b.classList.toggle("is-on", k === weatherMode);
  }

  wrap.append(pill, panel);
  uiRoot.appendChild(wrap);
  applyGfx(gfxKey);

  // Only reveal the Studio pill once the in-game HUD is active
  const checkHud = () => {
    const hud = uiRoot.querySelector(".hud");
    const active = !!(hud && !hud.classList.contains("hidden"));
    wrap.classList.toggle("hidden", !active);
  };
  checkHud();
  if (vl.bus && typeof vl.bus.on === "function") {
    vl.bus.on("scene:enter", checkHud);
    vl.bus.on("self:info", checkHud);
  }
  setInterval(checkHud, 1500);
})();`;

// Each entry: { id, file: BUILD + '<chunk>.js', find: "<exact text>", replace: "<text>", variant? }.
const PATCHES = Object.freeze([
  { id: 'kf-tab-dugu', file: BUILD + 'main.js', variant: 'readable',
    find: 'label: "Độc Cô 9 Kiếm",', replace: `label: "${DUGU}",` },
  { id: 'kf-tab-gl18', file: BUILD + 'main.js', variant: 'readable',
    find: 'label: "GL 18 Chưởng",', replace: `label: "${GL18}",` },
  { id: 'gl18-title', file: BUILD + 'chunk-TT4VHDC7.js', variant: 'readable',
    find: 'title: "GL 18 Chưởng",', replace: `title: "${GL18}",` },
  { id: 'power-gl18', file: BUILD + 'chunk-E7IVD3HZ.js', variant: 'readable',
    find: '"GL 18 Chưởng cộng:  "', replace: `"${GL18} cộng: "` },
  { id: 'power-dugu', file: BUILD + 'chunk-E7IVD3HZ.js', variant: 'readable',
    find: '"Độc Cô 9 Kiếm cộng: "', replace: `"${DUGU} cộng: "` },
  { id: 'kf-tab-wrap', file: 'v/7c1bebf98598/css/kungfu.css',
    find: '.kf-menu-btn{position:relative;isolation:isolate;width:80px;height:20px;padding:0;border:0;background:none;color:var(--c-blue50);text-align:center;line-height:19px;white-space:nowrap;cursor:pointer}',
    replace: '.kf-menu-btn{position:relative;isolation:isolate;width:80px;min-height:20px;height:auto;padding:3px 2px;border:0;background:none;color:var(--c-blue50);text-align:center;line-height:14px;white-space:normal;cursor:pointer}' },
  { id: 'topup-portal', file: BUILD + 'chunk-PDHAXXNK.js', variant: 'readable',
    find: '{ name: "Tự nạp tại trang thanh toán", host: "pay.tpl.vn", url: "https://pay.tpl.vn/" },\n    { name: "Nạp qua CTV chính thức", host: "ctv.tepaylink.vn", url: "https://ctv.tepaylink.vn/" },',
    replace: '{ name: "Cổng Nạp TPoint & Gói VIP VNG", host: "Cổng Nạp Trực Tiếp", url: "/nap-tien/" },\n    { name: "Trung Tâm GM Studio & Phát Quà", host: "Quản Trị Máy Chủ", url: "/admin/" },' },
  { id: 'webgl2-ultra-hd', file: BUILD + 'chunk-ORW3IGBX.js', variant: 'readable',
    find: '(this.maxDpr = 2),',
    replace: '(this.maxDpr = 3),' },
  { id: 'hud-hd-css', file: 'v/7c1bebf98598/css/game.css',
    find: '.hud-exp>.hud-bar-num{display:none}',
    replace: '.hud-exp>.hud-bar-num{display:none}' + STUDIO_CSS },
  { id: 'hd-graphics-studio', file: BUILD + 'main.js', variant: 'readable',
    find: 'akc.info("boot", "client sẵn sàng"));',
    replace: 'akc.info("boot", "client sẵn sàng"));' + STUDIO_JS },
]);

function count(text, find) {
  let n = 0;
  for (let i = text.indexOf(find); i >= 0; i = text.indexOf(find, i + find.length)) n++;
  return n;
}

function createPatcher({ enabled = process.env.CLIENT_PATCHES !== '0', patches = PATCHES, warn = console.warn } = {}) {
  const byFile = new Map();
  for (const p of patches) {
    if (!p.find || p.find === p.replace) throw Error('client patch ' + p.id + ': empty or no-op');
    if (p.variant && p.variant !== 'readable' && p.variant !== 'original') throw Error('client patch ' + p.id + ': unknown variant ' + p.variant);
    if (!byFile.has(p.file)) byFile.set(p.file, []);
    byFile.get(p.file).push(p);
  }
  const warned = new Set();
  // file -> {key, text, etag}: the last result, so a 1.9 MB main.js is patched once per content.
  const cache = new Map();

  // Returns { text, applied: [ids], etag } where etag is set only when the file was patched.
  // `variant` ('readable' | 'original') selects the patches written for that form of the file.
  function apply(file, text, variant) {
    const all = enabled ? byFile.get(file) : undefined;
    const list = all && variant ? all.filter((p) => !p.variant || p.variant === variant) : all;
    if (!list || !list.length) return { text, applied: [], etag: null };
    const key = crypto.createHash('sha1').update(text).digest('hex');
    const hit = cache.get(file);
    if (hit && hit.key === key) return hit.result;
    const bad = list.filter((p) => count(text, p.find) !== 1);
    let result;
    if (bad.length) {
      if (!warned.has(file + key)) {
        warned.add(file + key);
        warn(
          `[client-patches] ${file}: ${bad.map((p) => `${p.id} (khớp ${count(text, p.find)} lần, cần đúng 1)`).join(', ')}` +
            ' — phục vụ file gốc không vá. Bản client khác build 7c1bebf98598? Cập nhật server/src/client-patches.cjs.',
        );
      }
      result = { text, applied: [], etag: null };
    } else {
      let out = text;
      for (const p of list) out = out.replace(p.find, () => p.replace);
      const etag = '"vlcm-' + crypto.createHash('sha1').update(out).digest('hex').slice(0, 20) + '"';
      result = { text: out, applied: list.map((p) => p.id), etag };
    }
    cache.set(file, { key, result });
    return result;
  }
  return { apply, enabled, files: [...byFile.keys()] };
}

module.exports = { createPatcher, PATCHES, count };
