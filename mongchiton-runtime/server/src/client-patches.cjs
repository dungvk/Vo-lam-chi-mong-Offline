// Serve-time patches for the mirrored client. The files under client/ are never edited: the static
// handler in app.cjs passes each text response through apply() after the domain rewrite.
//
// Every patch is an exact-string replacement keyed by the file's path under the CDN root, and its
// `find` must occur exactly once in that file. If any patch of a file does not (another client
// build, a re-mirrored chunk), the whole file is served unpatched and a warning is logged once,
// rather than serving a half-patched chunk. CLIENT_PATCHES=0 turns the layer off.
const crypto = require('crypto');

const BUILD = 'v/7c1bebf98598/src/';
const DUGU = 'Độc Cô Cửu Kiếm', GL18 = 'Giáng Long Thập Bát Chưởng';

const STUDIO_CSS = [
  'body,#ui{ -webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility }',
  '#game{ transition:filter .35s ease }',
  '#vl-map-atmo{ position:fixed;inset:0;pointer-events:none;z-index:4;transition:background .8s ease,opacity .8s ease;opacity:.85 }',
  '#vl-daynight-tint{ position:fixed;inset:0;pointer-events:none;z-index:4;transition:background 1.2s ease,opacity 1.2s ease;opacity:0 }',
  '#vl-weather-canvas{ position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:5 }',
  '#vl-epic-aura{ position:fixed;inset:0;pointer-events:none;z-index:24;opacity:0;box-sizing:border-box }',
  '#vl-epic-aura.is-break{ box-shadow:inset 0 0 88px rgba(255,204,72,.58),inset 0 0 22px rgba(255,240,175,.82);animation:vl-epic-pulse 2.2s ease-out 2 forwards }',
  '#vl-epic-aura.is-boss{ box-shadow:inset 0 0 96px rgba(235,68,36,.58),inset 0 0 24px rgba(255,212,92,.85);animation:vl-epic-pulse 2s ease-out 2 forwards }',
  '@keyframes vl-epic-pulse{ 0%{opacity:0} 18%{opacity:.95} 48%{opacity:.42} 76%{opacity:.78} 100%{opacity:0} }',
  '@keyframes vl-epic-shake{ 0%,100%{transform:translate3d(0,0,0)} 18%{transform:translate3d(-2px,1px,0)} 36%{transform:translate3d(2px,-1px,0)} 54%{transform:translate3d(-1px,-2px,0)} 74%{transform:translate3d(2px,1px,0)} }',
  '#game.vl-shake-active{ animation:vl-epic-shake .52s cubic-bezier(.36,.07,.19,.97) both }',
  '.vl-epic-ribbon{ position:fixed;top:52px;left:50%;transform:translateX(-50%) translateY(-10px);z-index:29;min-width:300px;max-width:min(540px,88vw);padding:8px 24px 9px;border-top:1.5px solid rgba(255,222,126,.9);border-bottom:1.5px solid rgba(255,222,126,.9);border-radius:4px;background:linear-gradient(90deg,rgba(22,12,4,0),rgba(54,32,8,.94) 16%,rgba(82,48,10,.96) 50%,rgba(54,32,8,.94) 84%,rgba(22,12,4,0));text-align:center;pointer-events:none;opacity:0;transition:opacity .38s ease,transform .38s ease;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;box-shadow:0 6px 26px rgba(0,0,0,.68) }',
  '.vl-epic-ribbon.is-boss{ border-color:rgba(255,148,76,.92);background:linear-gradient(90deg,rgba(24,6,4,0),rgba(78,18,12,.94) 16%,rgba(112,26,14,.96) 50%,rgba(78,18,12,.94) 84%,rgba(24,6,4,0)) }',
  '.vl-epic-ribbon.is-show{ opacity:1;transform:translateX(-50%) translateY(0) }',
  '.vl-er-title{ font-size:14px;font-weight:900;letter-spacing:.07em;color:#ffe9a4;text-shadow:0 2px 10px rgba(0,0,0,.95),0 0 16px rgba(255,204,72,.55) }',
  '.vl-er-sub{ margin-top:2px;font-size:11px;font-weight:700;color:#fff4d4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 1px 6px rgba(0,0,0,.95) }',
  '.vl-treasure-toast{ position:fixed;bottom:108px;left:50%;transform:translateX(-50%) translateY(8px);z-index:29;max-width:min(460px,88vw);padding:7px 20px 8px;border-top:1px solid rgba(255,222,126,.88);border-bottom:1px solid rgba(66,227,180,.62);border-radius:4px;background:linear-gradient(90deg,rgba(8,22,18,0),rgba(12,34,28,.93) 18%,rgba(44,30,10,.95) 50%,rgba(12,34,28,.93) 82%,rgba(8,22,18,0));color:#fff3cc;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;font-size:13px;font-weight:700;font-variant-numeric:tabular-nums;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 1px 8px rgba(0,0,0,.95);pointer-events:none;opacity:0;transition:opacity .2s cubic-bezier(.22,1,.36,1),transform .2s cubic-bezier(.22,1,.36,1) }',
  '.vl-treasure-toast.is-divine{ border-bottom-color:rgba(255,214,98,.92);color:#ffe99e }',
  '.vl-treasure-toast.is-show{ opacity:1;transform:translateX(-50%) translateY(0) }',
  '@media (prefers-reduced-motion:reduce){ #game.vl-shake-active,#vl-epic-aura.is-break,#vl-epic-aura.is-boss,.vl-studio-pill,.vl-studio-btn,.vl-cf-seg-btn,.vl-treasure-toast{ animation:none !important;transition:none !important } }',
  '.vl-studio-wrap{ position:absolute;right:8px;top:184px;z-index:28;pointer-events:auto;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;user-select:none;transition:top .2s ease }',
  'html.vl-mm-large .minimap-panel:not(.is-collapsed){ transform:scale(1.34);transform-origin:top right }',
  'html.vl-mm-large .minimap-panel:not(.is-collapsed)~.vl-studio-wrap{ top:246px }',
  '.minimap-panel.is-collapsed~.vl-studio-wrap{ top:30px }',
  '.vl-mm-tools{ position:absolute;left:44px;top:151px;z-index:6;display:flex;align-items:center;gap:2px;pointer-events:auto;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif }',
  '.minimap-panel.is-collapsed .vl-mm-tools{ display:none }',
  '.vl-mm-tbtn{ height:17px;min-width:19px;padding:0 4px;border:1px solid rgba(245,214,128,.6);border-radius:4px;background:rgba(18,12,6,.9);color:#ffe79e;font-size:10px;font-weight:800;line-height:15px;cursor:pointer;box-shadow:0 1px 4px rgba(0,0,0,.7) }',
  '.vl-mm-tbtn:hover{ background:#6e490e;color:#fff;border-color:#fff0b3 }',
  '.vl-mm-tbtn.is-on{ background:linear-gradient(180deg,#8c5e12,#4d3106);border-color:#ffe49c;color:#fff }',
  '.vl-studio-pill{ display:flex;align-items:center;gap:5px;height:24px;padding:0 10px;border:1px solid rgba(245,214,128,.65);border-radius:12px;background:linear-gradient(180deg,rgba(32,20,8,.92),rgba(14,9,4,.95));color:#f5d680;font-size:11px;font-weight:700;letter-spacing:.02em;box-shadow:0 2px 10px rgba(0,0,0,.65),inset 0 1px 0 rgba(255,235,170,.25);cursor:pointer;transition:transform .15s ease,border-color .15s ease }',
  '.vl-studio-pill:hover{ border-color:#ffe799;transform:translateY(-1px);color:#fff3c4 }',
  '.vl-studio-panel{ margin-top:5px;width:248px;max-height:calc(100vh - 220px);overflow-y:auto;padding:9px 10px;border:1px solid rgba(212,168,67,.6);border-radius:9px;background:linear-gradient(180deg,rgba(20,14,7,.96),rgba(10,7,4,.97));box-shadow:0 10px 28px rgba(0,0,0,.85),inset 0 1px 0 rgba(255,220,130,.18);color:#e8dcc0;font-size:11px;font-variant-numeric:tabular-nums }',
  '.vl-studio-sec{ margin-top:7px;padding-top:6px;border-top:1px solid rgba(212,168,67,.2) }',
  '.vl-studio-sec:first-child{ margin-top:0;padding-top:0;border-top:0 }',
  '.vl-studio-lbl{ display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;color:#f5d680;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.05em }',
  '.vl-studio-badge{ padding:1px 5px;border-radius:4px;background:rgba(245,214,128,.16);color:#ffe799;font-size:9px;font-weight:700 }',
  '.vl-studio-grid{ display:grid;grid-template-columns:1fr 1fr;gap:4px }',
  '.vl-studio-grid3{ display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px }',
  '.vl-studio-btn{ height:23px;padding:0 5px;border:1px solid rgba(190,148,58,.38);border-radius:5px;background:rgba(38,26,11,.85);color:#e8dcc0;font-size:11px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;transition:background .15s,border-color .15s,color .15s }',
  '.vl-studio-btn:hover{ background:rgba(82,55,18,.92);border-color:#f5d680;color:#fff }',
  '.vl-studio-btn.is-on{ background:linear-gradient(180deg,#7a5310,#4a3006);border-color:#ffe08a;color:#fff6d6;box-shadow:0 0 8px rgba(245,214,128,.28) }',
  '.vl-studio-btn-wide{ grid-column:1/-1;height:25px;background:linear-gradient(180deg,rgba(110,68,14,.92),rgba(58,34,6,.95));border-color:rgba(255,215,120,.65);color:#fff2c2 }',
  '.vl-cf-seg{ display:grid;grid-template-columns:repeat(3,1fr);gap:3px;padding:3px;border:1px solid rgba(66,227,180,.28);border-radius:7px;background:rgba(8,20,17,.78) }',
  '.vl-cf-seg-btn{ display:inline-flex;align-items:center;justify-content:center;gap:4px;height:23px;padding:0 5px;border:1px solid transparent;border-radius:5px;background:transparent;color:#d8e8e2;font-size:11px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;transition:background .16s cubic-bezier(.22,1,.36,1),border-color .16s cubic-bezier(.22,1,.36,1),color .16s cubic-bezier(.22,1,.36,1) }',
  '.vl-cf-seg-btn:hover{ background:rgba(24,58,48,.75);color:#fff6d8 }',
  '.vl-cf-seg-btn.is-on{ background:linear-gradient(180deg,rgba(18,74,58,.95),rgba(10,42,34,.96));border-color:rgba(245,214,128,.78);color:#ffe9a4;box-shadow:inset 0 1px 0 rgba(255,238,182,.22) }',
  '.vl-cf-seg-btn[data-cf="off"]{ grid-column:span 1 }',
  '.vl-cf-seg-btn[data-cf="vng"]{ grid-column:span 2 }',
  '.vl-cf-dot{ width:6px;height:6px;border-radius:50%;flex:0 0 6px;box-shadow:0 0 5px currentColor }',
  '.vl-wardrobe-modal{ position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(520px,94vw);max-height:86vh;display:flex;flex-direction:column;z-index:88;pointer-events:auto;border:1px solid rgba(235,190,92,.75);border-radius:11px;background:linear-gradient(180deg,rgba(24,16,8,.97),rgba(11,8,4,.98));box-shadow:0 18px 48px rgba(0,0,0,.88),inset 0 1px 0 rgba(255,230,155,.25);color:#efe3c6;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif }',
  '.vl-wardrobe-modal.hidden{ display:none }',
  '.vl-wm-head{ display:flex;align-items:center;justify-content:space-between;padding:9px 13px;border-bottom:1px solid rgba(212,168,67,.3);background:linear-gradient(90deg,rgba(82,52,14,.55),rgba(28,18,8,.3)) }',
  '.vl-wm-title{ font-size:13px;font-weight:800;color:#ffe294;letter-spacing:.03em }',
  '.vl-wm-close{ width:24px;height:24px;border:1px solid rgba(212,168,67,.45);border-radius:6px;background:rgba(45,28,12,.85);color:#f5d680;font-size:13px;font-weight:700;cursor:pointer }',
  '.vl-wm-close:hover{ background:#7a3b18;color:#fff }',
  '.vl-wm-tabs{ display:grid;grid-template-columns:repeat(6,1fr);gap:4px;padding:8px 12px 6px }',
  '.vl-wm-tab{ height:27px;padding:0 3px;border:1px solid rgba(190,148,58,.4);border-radius:6px;background:rgba(34,23,10,.85);color:#d8c7a0;font-size:10.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer }',
  '.vl-wm-tab.is-on{ background:linear-gradient(180deg,#8c5e12,#523507);border-color:#ffe49c;color:#fff8e0;box-shadow:0 0 10px rgba(245,214,128,.25) }',
  '.vl-wm-grid{ display:grid;grid-template-columns:1fr 1fr;gap:7px;padding:6px 12px 10px;overflow-y:auto;max-height:52vh }',
  '.vl-wm-card{ display:flex;flex-direction:column;justify-content:space-between;gap:5px;padding:8px 9px;border:1px solid rgba(190,148,58,.32);border-radius:8px;background:rgba(32,22,11,.78);transition:border-color .15s,background .15s,transform .12s }',
  '.vl-wm-card:hover{ border-color:#f5d680;background:rgba(58,39,16,.88);transform:translateY(-1px) }',
  '.vl-wm-cname{ font-size:12px;font-weight:700;color:#fff0c4 }',
  '.vl-wm-cmeta{ display:flex;align-items:center;justify-content:space-between;gap:4px;font-size:10px;color:#cbb88d }',
  '.vl-wm-tag{ padding:1px 6px;border-radius:4px;background:rgba(245,214,128,.14);color:#ffd97d;font-weight:600 }',
  '.vl-wm-wear{ height:22px;padding:0 9px;border:1px solid rgba(235,190,92,.6);border-radius:5px;background:linear-gradient(180deg,#7a5310,#492f06);color:#fff5d6;font-size:11px;font-weight:700;cursor:pointer }',
  '.vl-wm-wear:hover{ background:linear-gradient(180deg,#9c6b16,#613f09);border-color:#fff0b3 }',
  '.vl-wm-foot{ display:flex;align-items:center;justify-content:space-between;gap:6px;padding:8px 12px 10px;border-top:1px solid rgba(212,168,67,.25);background:rgba(16,11,5,.7) }',
  '.vl-sect-hud{ position:absolute;left:4px;top:74px;z-index:26;display:flex;align-items:center;gap:3px;pointer-events:auto;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif }',
  '.vl-sect-chip{ display:inline-flex;align-items:center;gap:4px;height:20px;padding:0 8px;border-radius:10px;border:1px solid rgba(245,214,128,.65);background:linear-gradient(180deg,rgba(28,18,8,.92),rgba(12,8,4,.95));color:#ffe8a3;font-size:10.5px;font-weight:800;letter-spacing:.02em;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.65);transition:transform .14s,filter .14s }',
  '.vl-sect-chip:hover{ transform:translateY(-1px);filter:brightness(1.12) }',
  '.vl-sect-chip[data-p="1"]{ border-color:#f5c249;color:#ffe699;box-shadow:0 0 10px rgba(245,194,73,.32) }',
  '.vl-sect-chip[data-p="2"]{ border-color:#5cc8ff;color:#ccf0ff;box-shadow:0 0 10px rgba(92,200,255,.32) }',
  '.vl-sect-chip[data-p="3"]{ border-color:#b8d8ff;color:#eef6ff;box-shadow:0 0 10px rgba(184,216,255,.34) }',
  '.vl-sect-chip[data-p="4"]{ border-color:#ff85b3;color:#ffd6e6;box-shadow:0 0 10px rgba(255,133,179,.34) }',
  '.vl-sect-chip[data-p="5"]{ border-color:#42e3b4;background:linear-gradient(180deg,rgba(10,44,38,.94),rgba(5,22,19,.96));color:#bfffe9;box-shadow:0 0 11px rgba(66,227,180,.38) }',
  '.vl-sect-chip[data-p="6"]{ border-color:#ff7b39;background:linear-gradient(180deg,rgba(62,16,8,.94),rgba(26,6,3,.96));color:#ffd7b8;box-shadow:0 0 11px rgba(255,110,42,.42) }',
  '.vl-sect-aura-btn{ height:20px;padding:0 6px;border-radius:10px;border:1px solid rgba(245,214,128,.5);background:rgba(30,20,9,.9);color:#ffd97d;font-size:10px;font-weight:700;cursor:pointer }',
  '.vl-sect-aura-btn:hover{ border-color:#ffe8a3;color:#fff }',
  '.vl-event-banner{ position:absolute;top:6px;left:50%;transform:translateX(-50%);z-index:27;display:flex;align-items:center;gap:7px;max-width:min(640px,calc(100vw - 440px));padding:4px 10px;border:1px solid rgba(255,210,102,.72);border-radius:16px;background:linear-gradient(90deg,rgba(46,16,8,.92),rgba(26,17,7,.94),rgba(46,16,8,.92));box-shadow:0 4px 16px rgba(0,0,0,.72),0 0 14px rgba(255,180,60,.22);color:#fff1c7;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;font-size:11px;pointer-events:auto }',
  '.vl-event-banner.hidden{ display:none }',
  '.vl-ev-tag{ padding:1px 7px;border-radius:9px;background:linear-gradient(180deg,#c94b16,#7d2408);border:1px solid rgba(255,216,130,.65);color:#fff7dc;font-size:9.5px;font-weight:800;white-space:nowrap;letter-spacing:.03em }',
  '.vl-ev-text{ white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:700;color:#ffeab3 }',
  '.vl-ev-act{ height:20px;padding:0 8px;border-radius:10px;border:1px solid rgba(255,222,130,.75);background:linear-gradient(180deg,#966312,#573706);color:#fff8e2;font-size:10.5px;font-weight:800;white-space:nowrap;cursor:pointer }',
  '.vl-ev-act:hover{ filter:brightness(1.15) }',
  '.vl-ev-mini{ width:19px;height:19px;border-radius:50%;border:1px solid rgba(212,168,67,.45);background:rgba(28,18,8,.85);color:#e8cfa0;font-size:11px;line-height:17px;text-align:center;cursor:pointer }',
  '.vl-map-scroll{ position:absolute;top:42px;left:50%;transform:translateX(-50%) translateY(-8px);z-index:25;min-width:290px;max-width:460px;padding:7px 22px 8px;border-top:1.5px solid rgba(255,219,128,.8);border-bottom:1.5px solid rgba(255,219,128,.8);border-radius:4px;background:linear-gradient(90deg,rgba(12,8,4,0),rgba(22,14,6,.92) 16%,rgba(34,20,8,.95) 50%,rgba(22,14,6,.92) 84%,rgba(12,8,4,0));text-align:center;pointer-events:none;opacity:0;transition:opacity .45s ease,transform .45s ease;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif }',
  '.vl-map-scroll.is-show{ opacity:1;transform:translateX(-50%) translateY(0) }',
  '.vl-ms-title{ font-size:15px;font-weight:900;letter-spacing:.08em;color:#ffe79e;text-shadow:0 2px 10px rgba(0,0,0,.95),0 0 14px rgba(255,195,70,.45) }',
  '.vl-ms-meta{ margin-top:2px;font-size:11px;font-weight:800;color:#8ff7d4;text-shadow:0 1px 6px rgba(0,0,0,.95) }',
  '.vl-ms-sub{ margin-top:1px;font-size:10px;color:#dfd0ad;opacity:.92 }',
].join('');

const STUDIO_JS = `
;(function initVlcmHdStudio() {
  if (typeof window === "undefined" || typeof document === "undefined" || window.__vlcmHdStudio) return;
  window.__vlcmHdStudio = true;
  const vl = window.vlcm || {};
  const gameCanvas = document.getElementById("game");
  const uiRoot = document.getElementById("ui");
  if (!gameCanvas || !uiRoot) return;

  const SECT_META = {
    1: { id: 1, icon: "🪷", name: "Thiếu Lâm", weapon: "Thiền Côn", aura: "Phật Quang Kim Cang", grade: [1.09, 1.22, 1.03, 0.56], filter: "contrast(1.08) saturate(1.2) sepia(0.06)" },
    2: { id: 2, icon: "⚔️", name: "Toàn Chân", weapon: "Trường Kiếm", aura: "Thái Cực Bát Quái", grade: [1.09, 1.18, 1.01, -0.42], filter: "contrast(1.08) saturate(1.16) hue-rotate(-6deg)" },
    3: { id: 3, icon: "🌙", name: "Cổ Mộ", weapon: "Song Hoàn", aura: "Ngọc Nữ Hàn Băng", grade: [1.11, 1.12, 1.00, -0.58], filter: "contrast(1.1) saturate(1.12) hue-rotate(-10deg)" },
    4: { id: 4, icon: "🌸", name: "Đào Hoa", weapon: "Song Thích", aura: "Bích Hải Lạc Anh", grade: [1.08, 1.24, 1.03, 0.34], filter: "contrast(1.07) saturate(1.22)" },
    5: { id: 5, icon: "🐍", name: "Bạch Đà", weapon: "Linh Phiến", aura: "Tây Vực Linh Xà", grade: [1.09, 1.25, 1.02, -0.32], filter: "contrast(1.08) saturate(1.22) hue-rotate(6deg)" },
    6: { id: 6, icon: "🔥", name: "Minh Giáo", weapon: "Thánh Hỏa Đao", aura: "Quang Minh Thánh Hỏa", grade: [1.12, 1.28, 1.04, 0.76], filter: "contrast(1.11) saturate(1.26) sepia(0.08)" },
  };

  function detectSelfParty() {
    const p = Number(vl.game && vl.game.self && vl.game.self.party);
    return SECT_META[p] ? p : (currentParty || 1);
  }

  const MAP_VISUALS = [
    { sceneId: 20328, re: /cửu u long mạch|tổ long địa cung/, icon: "🐉", title: "CỬU U LONG MẠCH · TỔ LONG ĐỊA CUNG", meta: "BÍ CẢNH ĐẠI LỤC 320×320 · Tổ Long Cấp 398–500 · Long Mạch Thần Binh", sub: "Long Cốt Cửu U · Hàn Ngọc Trì & Tế Đàn Tổ Long Huyền Thiết", weather: "dragon_mist", grade: [1.12, 1.26, 1.03, -0.32], atmo: "radial-gradient(circle at 50% 45%,rgba(0,0,0,0) 56%,rgba(66,227,180,.18) 84%,rgba(8,36,42,.36) 100%)" },
    { sceneId: 20327, re: /kiếm mộ độc cô|tuyệt đỉnh kiếm trủng/, icon: "⚔️", title: "KIẾM MỘ ĐỘC CÔ · TUYỆT ĐỈNH KIẾM TRỦNG", meta: "BÍ CẢNH ĐẠI LỤC 320×320 · Kiếm Linh Cấp 268–395 · Độc Cô Cửu Kiếm", sub: "Vạn Kiếm Quy Tông · Trọng Kiếm Vô Phong & Thạch Thất Huyền Điêu", weather: "sword_qi", grade: [1.12, 1.22, 1.03, -0.18], atmo: "radial-gradient(circle at 50% 45%,rgba(0,0,0,0) 56%,rgba(165,222,255,.18) 84%,rgba(18,32,56,.36) 100%)" },
    { sceneId: 20326, re: /hỗn độn khai thiên|bàn cổ/, icon: "🪐", title: "HỖN ĐỘN KHAI THIÊN · BÀN CỔ THÁNH VỰC", meta: "SIÊU VŨ TRỤ 360×360 (9000×9000px) · 120 Thần Ma Cấp 450–500 · X20.0 EXP", sub: "Khai Thiên Thần Phủ Bàn Cổ · Hỗn Độn Thanh Liên 36 Cánh & Đại Đạo Tinh Vân", weather: "primordial_chaos", grade: [1.13, 1.30, 1.05, 0.56], atmo: "radial-gradient(circle at 50% 45%,rgba(0,0,0,0) 56%,rgba(255,205,86,.18) 84%,rgba(48,18,76,.36) 100%)" },
    { sceneId: 20325, re: /thiên địa huyền hoàng|càn khôn giới/, icon: "☯️", title: "THIÊN ĐỊA HUYỀN HOÀNG · CÀN KHÔN GIỚI", meta: "ĐẠI LỤC THIÊN ĐỊA 320×320 · 104 Quái Cấp 412–460 · X17.5 EXP", sub: "Thác Huyền Hoàng Mẫu Khí Từ Chín Tầng Trời · Lưỡng Giới Âm Dương Thái Sơ", weather: "primordial_chaos", grade: [1.12, 1.28, 1.04, 0.48], atmo: "radial-gradient(circle at 50% 45%,rgba(0,0,0,0) 58%,rgba(255,214,96,.17) 86%,rgba(24,52,64,.32) 100%)" },
    { sceneId: 20324, re: /thái cổ hồng hoang|bất chu sơn/, icon: "🌋", title: "THÁI CỔ HỒNG HOANG · BẤT CHU SƠN", meta: "SIÊU ĐẠI LỤC 360×360 (9000×9000px) · 114 Cự Thần Cấp 382–425 · X15.0 EXP", sub: "Trụ Trời Bất Chu Sơn · Thần Thụ Phù Tang · Cầu Xương Tổ Long & Bộ Lạc Vu Yêu", weather: "primordial_chaos", grade: [1.12, 1.27, 1.04, 0.52], atmo: "radial-gradient(circle at 50% 45%,rgba(0,0,0,0) 58%,rgba(255,176,72,.17) 86%,rgba(56,28,10,.34) 100%)" },
    { sceneId: 20323, re: /cửu thiên tinh hà|vũ trụ tinh đấu/, icon: "🌌", title: "CỬU THIÊN TINH HÀ · VŨ TRỤ TINH ĐẤU", meta: "ĐẠI VŨ TRỤ 320×320 · 100 Tinh Linh Cấp 352–390 · X13.0 EXP", sub: "Dải Ngân Hà Tinh Lộ · Di Tích Hỗn Thiên Nghi & Bắc Đẩu Thất Tinh Đài", weather: "cosmic_nebula", grade: [1.13, 1.26, 1.04, -0.44], atmo: "radial-gradient(circle at 50% 45%,rgba(0,0,0,0) 56%,rgba(96,195,255,.18) 84%,rgba(16,12,56,.38) 100%)" },
    { sceneId: 20322, re: /tam thập tam thiên|đâu suất|tử tiêu/, icon: "✨", title: "TAM THẬP TAM THIÊN · ĐÂU SUẤT TỬ TIÊU", meta: "CHƯ THIÊN 320×320 · 98 Chân Tiên Cấp 328–365 · X11.5 EXP", sub: "33 Tầng Đảo Ngọc Treo Tinh Hà · Lò Bát Quái Đâu Suất & Tử Tiêu Đạo Cung", weather: "cosmic_nebula", grade: [1.11, 1.26, 1.04, -0.22], atmo: "radial-gradient(circle at 50% 45%,rgba(0,0,0,0) 58%,rgba(196,148,255,.17) 86%,rgba(28,16,64,.34) 100%)" },
    { sceneId: 20321, re: /tu la huyết hải|ma giới chiến trường/, icon: "🩸", title: "TU LA HUYẾT HẢI · MA GIỚI CHIẾN TRƯỜNG", meta: "TAM GIỚI MA VỰC 320×320 · 96 Chiến Ma Cấp 308–345 · X10.0 EXP", sub: "Sông Dung Nham Huyết Hải · Vòm Xương Cổ Long · Cự Kiếm Trận & Thành Hắc Thiết", weather: "sacred_fire", grade: [1.14, 1.28, 1.02, 0.58], atmo: "radial-gradient(circle at 50% 45%,rgba(0,0,0,0) 55%,rgba(235,58,96,.18) 85%,rgba(48,8,24,.38) 100%)" },
    { sceneId: 20320, re: /nam thiên môn|linh tiêu thiên đình/, icon: "👑", title: "NAM THIÊN MÔN · LINH TIÊU THIÊN ĐÌNH", meta: "TAM GIỚI THIÊN ĐÌNH 240×240 · 58 Thiên Binh Cấp 288–325 · X9.2 EXP", sub: "Nam Thiên Môn Cầu Bạch Ngọc · Vườn Bàn Đào Tiên & Dao Trì Linh Tiêu Điện", weather: "lotus", grade: [1.10, 1.25, 1.05, 0.46], atmo: "radial-gradient(circle at 50% 45%,rgba(0,0,0,0) 60%,rgba(255,222,120,.17) 88%,rgba(64,44,12,.28) 100%)" },
    { sceneId: 20319, re: /u minh địa phủ|hoàng tuyền/, icon: "🏮", title: "U MINH ĐỊA PHỦ · HOÀNG TUYỀN NẠI HÀ", meta: "TAM GIỚI MINH GIỚI 240×240 · 55 Minh Tướng Cấp 268–305 · X8.5 EXP", sub: "Sông Hoàng Tuyền Cầu Nại Hà · Hoa Bỉ Ngạn Đỏ · Tam Sinh Thạch & Diêm La Điện", weather: "underworld_soul", grade: [1.13, 1.24, 1.01, -0.48], atmo: "radial-gradient(circle at 50% 45%,rgba(0,0,0,0) 55%,rgba(56,232,205,.17) 85%,rgba(8,28,34,.38) 100%)" },
    { sceneId: 20318, re: /vân mộng tiên cảnh|cửu châu vân mộng/, icon: "🌍", title: "CỬU CHÂU VÂN MỘNG TIÊN CẢNH", meta: "ĐẠI LỤC 320×320 (86.862 Ô Mở) · 92 Quái Tứ Linh Cấp 272–300 · X8.0 EXP", sub: "Thác Đôi Suối Sen Cầu Tre · Rừng Ngân Hạnh Vàng & Đạo Quán Cổ", weather: "lotus", grade: [1.10, 1.24, 1.04, 0.36], atmo: "radial-gradient(circle at 50% 45%,rgba(0,0,0,0) 60%,rgba(255,212,92,.15) 88%,rgba(32,58,24,.28) 100%)" },
    { sceneId: 20317, re: /nhạn môn quan|biên tái thảo nguyên/, icon: "🌍", title: "NHẠN MÔN QUAN BIÊN TÁI THẢO NGUYÊN", meta: "ĐẠI LỤC 320×320 (91.441 Ô Mở) · 88 Quái Cấp 248–286 · X7.2 EXP", sub: "Vạn Lý Trường Thành · Thảo Nguyên Bát Ngát & Trại Lều Du Mục", weather: "sword_qi", grade: [1.09, 1.22, 1.03, 0.28], atmo: "radial-gradient(circle at 50% 45%,rgba(0,0,0,0) 60%,rgba(225,188,92,.14) 88%,rgba(48,42,16,.28) 100%)" },
    { sceneId: 20316, re: /trường bạch thiên trì|tuyết lĩnh/, icon: "🌍", title: "TRƯỜNG BẠCH THIÊN TRÌ TUYẾT LĨNH", meta: "ĐẠI LỤC 320×320 (75.291 Ô Mở) · 85 Quái Cấp 225–268 · X6.5 EXP", sub: "Hồ Thiên Trì Đỉnh Tuyết · Suối Khoáng Bậc Thang & Nhà Gỗ Ấm Đèn", weather: "snow", grade: [1.09, 1.18, 1.03, -0.34], atmo: "radial-gradient(circle at 50% 45%,rgba(0,0,0,0) 60%,rgba(145,225,255,.16) 88%,rgba(18,44,68,.30) 100%)" },
    { sceneId: 20315, re: /lâu lan sa châu|tây vực lâu lan/, icon: "🌍", title: "TÂY VỰC LÂU LAN SA CHÂU", meta: "ĐẠI LỤC 320×320 (87.985 Ô Mở) · 82 Quái Cấp 170–222 · X4.8 EXP", sub: "Cổng Vòm Đá Đỏ Cổ Thành · Cồn Cát Vàng & Hồ Ốc Đảo Ngọc Bích", weather: "ember", grade: [1.10, 1.25, 1.03, 0.52], atmo: "radial-gradient(circle at 50% 45%,rgba(0,0,0,0) 60%,rgba(255,192,88,.16) 88%,rgba(78,44,12,.30) 100%)" },
    { sceneId: 20314, re: /kiếm các thục đạo/, icon: "🍁", title: "KIẾM CÁC THỤC ĐẠO QUAN", meta: "Quái Cấp 225–258 · Liên Trảm X5.8 EXP · 42 Tinh Binh Biên Ải", sub: "Cửa Ải Thành Đá Cổ · Rừng Phong Thu Đỏ & Tửu Quán Giang Hồ", weather: "peach", grade: [1.10, 1.24, 1.03, 0.44], atmo: "radial-gradient(circle at 50% 45%,rgba(0,0,0,0) 58%,rgba(255,142,68,.15) 88%,rgba(62,26,10,.30) 100%)" },
    { sceneId: 20313, re: /vạn độc miêu cương/, icon: "🍄", title: "VẠN ĐỘC MIÊU CƯƠNG CỐC", meta: "Quái Cấp 205–242 · Siêu EXP X5.3 · Rừng Cổ Thụ & Bản Nhà Sàn", sub: "Đàn Đá Rắn Rêu Phong · Cầu Ván Gỗ & Đầm Nấm Phát Sáng", weather: "venom", grade: [1.10, 1.25, 1.02, -0.28], atmo: "radial-gradient(circle at 50% 45%,rgba(0,0,0,0) 58%,rgba(62,235,175,.16) 88%,rgba(10,42,32,.32) 100%)" },
    { sceneId: 20312, re: /bồng lai đông hải/, icon: "🏝️", title: "BỒNG LAI ĐÔNG HẢI ĐẢO", meta: "Quái Cấp 182–220 · Siêu EXP X4.6 · Vịnh Biển San Hô & Rừng Đào", sub: "Bến Thuyền Cát Vàng · Rạn San Hô Đa Sắc & Thác Nước Ngọt", weather: "dragon_mist", grade: [1.08, 1.24, 1.03, 0.16], atmo: "radial-gradient(circle at 50% 45%,rgba(0,0,0,0) 60%,rgba(78,232,225,.15) 88%,rgba(10,48,58,.28) 100%)" },
    { sceneId: 20311, re: /giang nam yên vũ/, icon: "🌿", title: "GIANG NAM YÊN VŨ TRẤN", meta: "Quái Cấp 145–180 · Linh Khí X3.4 EXP · Thủy Hương Cổ Trấn", sub: "Bến Thuyền Sông Xanh · Cầu Đá Vòm · Cối Xay Nước & Đồi Chè", weather: "firefly", grade: [1.08, 1.22, 1.03, 0.18], atmo: "radial-gradient(circle at 50% 45%,rgba(0,0,0,0) 60%,rgba(125,235,180,.14) 88%,rgba(14,46,34,.26) 100%)" },
    { sceneId: 20310, re: /thiên đế|vạn thần điện/, icon: "⚡", title: "THIÊN ĐẾ VẠN THẦN ĐIỆN", meta: "Quái Cấp 235–260 · Đỉnh Phong X6.0 EXP · Linh Thú & Thần Phạt", sub: "Cửu Thiên Thần Lôi · Hào Quang Vạn Thần", weather: "divine_thunder", grade: [1.12, 1.28, 1.05, 0.62], atmo: "radial-gradient(circle at 50% 45%,rgba(0,0,0,0) 56%,rgba(255,195,65,.18) 86%,rgba(95,52,10,.34) 100%)" },
    { sceneId: 20309, re: /hoàng lăng|địa cung/, icon: "🔮", title: "HOÀNG LĂNG ĐỊA CUNG", meta: "Quái Cấp 215–248 · Siêu EXP X5.5 · Linh Thú & Minh Hoàng", sub: "U Minh Thần Lôi · Thượng Cổ Đế Lăng", weather: "divine_thunder", grade: [1.13, 1.22, 1.01, -0.46], atmo: "radial-gradient(circle at 50% 45%,rgba(0,0,0,0) 54%,rgba(148,82,255,.18) 86%,rgba(28,10,56,.38) 100%)" },
    { sceneId: 20308, re: /hoa sơn tuyệt đỉnh/, icon: "⚔️", title: "HOA SƠN TUYỆT ĐỈNH", meta: "Quái Cấp 196–230 · Siêu EXP X5.0 · Linh Thú & Kiếm Ảnh", sub: "Kiếm Khí Tuyệt Đỉnh · Vân Hải Ngũ Tuyệt", weather: "sword_qi", grade: [1.11, 1.20, 1.03, -0.22], atmo: "radial-gradient(circle at 50% 45%,rgba(0,0,0,0) 56%,rgba(165,220,255,.17) 86%,rgba(24,48,78,.32) 100%)" },
    { sceneId: 20307, re: /tàng long|bích thủy/, icon: "🐉", title: "TÀNG LONG BÍCH THỦY ĐÀM", meta: "Quái Cấp 178–216 · Siêu EXP X4.5 · Ngọc Long Lân", sub: "Sương Rồng Bích Thủy · Nguyệt Chiếu Long Đàm", weather: "dragon_mist", grade: [1.09, 1.24, 1.02, -0.38], atmo: "radial-gradient(circle at 50% 45%,rgba(0,0,0,0) 56%,rgba(48,225,210,.17) 86%,rgba(8,48,54,.34) 100%)" },
    { sceneId: 20306, re: /lưỡng nghi|thái cực/, icon: "☯️", title: "THÁI CỰC LƯỠNG NGHI TRẬN", meta: "Quái Cấp 165–202 · Siêu EXP X4.0 · Thánh Kỳ Lân", sub: "Tinh Hà Bát Quái · Lưỡng Nghi Kiếm Trận", weather: "taiji_stars", grade: [1.10, 1.22, 1.02, -0.26], atmo: "radial-gradient(circle at 50% 45%,rgba(0,0,0,0) 56%,rgba(92,195,255,.16) 86%,rgba(18,34,68,.32) 100%)" },
    { sceneId: 20305, re: /lễ hội đài|hoàng thành/, icon: "🎆", title: "HOÀNG THÀNH LỄ HỘI ĐÀI", meta: "Quái Cấp 155–195 · Linh Khí X3.6 EXP · Đại Hội Lục Phái", sub: "Pháo Hoa Hoàng Cung · Đèn Trời Khổng Minh", weather: "fireworks", grade: [1.11, 1.26, 1.04, 0.58], atmo: "radial-gradient(circle at 50% 45%,rgba(0,0,0,0) 58%,rgba(255,172,56,.16) 88%,rgba(74,28,8,.30) 100%)" },
    { sceneId: 20304, re: /côn luân|băng tuyết/, icon: "❄️", title: "CÔN LUÂN BĂNG TUYẾT CỐC", meta: "Quái Cấp 140–185 · Linh Khí X3.3 EXP · Cực Quang Tuyết Lộc", sub: "Băng Tuyết Cực Quang · Đỉnh Côn Luân", weather: "snow", grade: [1.10, 1.15, 1.02, -0.52], atmo: "radial-gradient(circle at 50% 45%,rgba(0,0,0,0) 56%,rgba(145,225,255,.17) 86%,rgba(16,42,68,.32) 100%)" },
    { sceneId: 20303, re: /đạt ma viện|thiếu lâm/, icon: "🪷", title: "THIẾU LÂM ĐẠT MA VIỆN", meta: "Quái Cấp 125–168 · Linh Khí X3.0 EXP · Phật Quang Kim Sư", sub: "Phật Quang Kim Liên · Tàng Kinh Cổ Tự", weather: "lotus", grade: [1.09, 1.22, 1.03, 0.50], atmo: "radial-gradient(circle at 50% 45%,rgba(0,0,0,0) 58%,rgba(255,202,80,.15) 88%,rgba(62,38,8,.28) 100%)" },
    { sceneId: 20302, re: /quang minh đỉnh|minh giáo/, icon: "🔥", title: "QUANG MINH ĐỈNH", meta: "Quái Cấp 108–152 · Linh Khí X2.8 EXP · Tổng Đàn Minh Giáo", sub: "Thánh Hỏa Lưu Tinh · Quang Minh Thánh Hỏa", weather: "sacred_fire", grade: [1.12, 1.27, 1.04, 0.72], atmo: "radial-gradient(circle at 50% 45%,rgba(0,0,0,0) 56%,rgba(255,98,36,.17) 86%,rgba(68,16,6,.34) 100%)" },
    { sceneId: 20301, re: /bạch đà/, icon: "🐍", title: "BẠCH ĐÀ SƠN TRANG", meta: "Quái Cấp 95–138 · Linh Khí X2.5 EXP · Thánh Địa Bạch Đà", sub: "Độc Vụ Lục Bảo · Tây Vực Linh Xà", weather: "venom", grade: [1.09, 1.25, 1.02, -0.32], atmo: "radial-gradient(circle at 50% 45%,rgba(0,0,0,0) 56%,rgba(48,232,172,.16) 86%,rgba(6,44,34,.34) 100%)" },
  ];

  let activeSceneId = 0;
  function currentSceneId() {
    const direct = Number(
      activeSceneId ||
      (vl.game && (vl.game.sceneId || (vl.game.scene && vl.game.scene.id))) ||
      (vl.scene && vl.scene.id) ||
      0,
    );
    if (direct > 0) return direct;
    const mv = matchMapVisual(currentSceneName());
    return mv && mv.sceneId ? mv.sceneId : 0;
  }

  function currentSceneName() {
    const scEl = uiRoot.querySelector(".minimap-scene-name");
    return scEl && scEl.textContent ? scEl.textContent.trim() : "";
  }

  function matchMapVisual(rawName) {
    const low = String(rawName || "").toLowerCase();
    if (!low) return null;
    return MAP_VISUALS.find((m) => m.re.test(low)) || null;
  }

  // GPU WebGL2 GLSL ES 3.00 Color-Grading & Specular Bloom uniforms: [contrast, saturation, brightness, warmTint]
  const GFX_PRESETS = [
    { key: "orig", label: "Nguyên Bản", grade: [1.0, 1.0, 1.0, 0.0], filter: "none" },
    { key: "hd", label: "Kiếm Hiệp HD", grade: [1.07, 1.18, 1.02, 0.22], filter: "contrast(1.06) saturate(1.16) brightness(1.02)" },
    { key: "map", label: "🗺️ Theo Map", grade: [1.09, 1.22, 1.03, 0.28], filter: "contrast(1.08) saturate(1.2)" },
    { key: "sect", label: "☯️ Theo Phái", grade: [1.09, 1.22, 1.02, 0.30], filter: "contrast(1.08) saturate(1.2)" },
    { key: "gold", label: "Hoàng Kim", grade: [1.11, 1.26, 1.04, 0.68], filter: "contrast(1.1) saturate(1.24) sepia(0.08) brightness(1.03)" },
    { key: "moon", label: "Ánh Trăng", grade: [1.12, 1.10, 0.98, -0.62], filter: "contrast(1.12) saturate(1.1) hue-rotate(-8deg) brightness(0.97)" },
  ];
  const WEATHER_MODES = [
    { key: "auto", label: "Tự Động" },
    { key: "azure_mist", label: "🌫️ Sương Lam" },
    { key: "primordial_stardust", label: "✨ Bụi Sao" },
    { key: "cosmic_nebula", label: "🌌 Tinh Vân" },
    { key: "primordial_chaos", label: "🪐 Hồng Hoang" },
    { key: "underworld_soul", label: "🏮 Bỉ Ngạn" },
    { key: "fireworks", label: "🎆 Pháo Hoa" },
    { key: "divine_thunder", label: "⚡ Thần Lôi" },
    { key: "sword_qi", label: "⚔️ Kiếm Khí" },
    { key: "sacred_fire", label: "🔥 Thánh Hỏa" },
    { key: "off", label: "Tắt" },
  ];

  const WARDROBE_CATS = [
    {
      key: "ao", label: "👘 Cẩm Y",
      items: [
        { idx: 0, icon: "🛡️", name: "Mặc theo Giáp trang bị", req: "Mặc định" },
        { idx: 1, icon: "👑", name: "Hoàng Kim Chiến Bào", req: "Miễn phí" },
        { idx: 2, icon: "🤍", name: "Bạch Ngọc Cẩm Y", req: "Cấp 60+" },
        { idx: 3, icon: "🐉", name: "Huyết Long Thánh Giáp", req: "Cấp 100+" },
        { idx: 4, icon: "🔮", name: "Tử Hà Tiên Y", req: "Cấp 120+" },
        { idx: 5, icon: "🦚", name: "Phượng Vũ Nghê Thường", req: "Cấp 150+" },
        { idx: 6, icon: "🔥", name: "Thiên Ma Bá Vương Giáp", req: "CS 1 / 300 TP" },
        { idx: 7, icon: "⚡", name: "Chí Tôn Thần Long Y", req: "CS 3 / 500 TP" },
        { idx: 8, icon: "🌟", name: "Cửu Thiên Đế Vương Bào", req: "CS 5 / 1000 TP" },
      ],
    },
    {
      key: "vk", label: "⚔️ Vũ Khí",
      items: [
        { idx: 0, icon: "🗡️", name: "Mặc theo Vũ Khí trang bị", req: "Mặc định" },
        { idx: 1, icon: "🔪", name: "Du Long Bảo Đao", req: "Miễn phí" },
        { idx: 2, icon: "🐯", name: "Hổ Dực Thần Khí", req: "Cấp 80+" },
        { idx: 3, icon: "🐺", name: "Thần Khuyển Chiến Binh", req: "Cấp 120+" },
        { idx: 4, icon: "🐲", name: "Long Nha Tuyệt Kiếm", req: "CS 1 / 400 TP" },
        { idx: 5, icon: "⚜️", name: "Bá Vương Thần Binh", req: "CS 3 / 800 TP" },
      ],
    },
    {
      key: "lung", label: "🏹 Đeo Lưng",
      items: [
        { idx: 0, icon: "🎯", name: "Mặc theo Cung/Tiêu đeo", req: "Mặc định" },
        { idx: 1, icon: "🏹", name: "Vạn Thạch Bảo Cung", req: "Miễn phí" },
        { idx: 2, icon: "⚡", name: "Hiên Viên Thần Cung", req: "Cấp 90+" },
        { idx: 3, icon: "🪈", name: "Bạch Kim Trường Tiêu", req: "Cấp 100+" },
        { idx: 4, icon: "☀️", name: "Hậu Nghệ Thần Cung", req: "CS 1 / 300 TP" },
        { idx: 5, icon: "🔥", name: "Phượng Hoàng Ngọc Tiêu", req: "CS 2 / 500 TP" },
      ],
    },
    {
      key: "chau", label: "💫 Hào Quang",
      items: [
        { idx: 0, icon: "⭕", name: "Tắt Linh Châu & Hào Quang", req: "Mặc định" },
        { idx: 6, icon: "☯️", name: "Hào Quang Bản Mệnh 6 Phái (Tự đổi)", req: "Miễn phí · Hot", cmd: "/haoquang phai" },
        { idx: 7, icon: "🪷", name: "Phật Quang Kim Cang Trận (Thiếu Lâm)", req: "Phái Thiếu Lâm", cmd: "/haoquang 1" },
        { idx: 8, icon: "⚔️", name: "Thái Cực Bát Quái Kiếm Trận (Toàn Chân)", req: "Phái Toàn Chân", cmd: "/haoquang 2" },
        { idx: 9, icon: "🌙", name: "Ngọc Nữ Hàn Băng Quang (Cổ Mộ)", req: "Phái Cổ Mộ", cmd: "/haoquang 3" },
        { idx: 10, icon: "🌸", name: "Bích Hải Lạc Anh Trận (Đào Hoa)", req: "Phái Đào Hoa", cmd: "/haoquang 4" },
        { idx: 11, icon: "🐍", name: "Tây Vực Linh Xà Huyễn Trận (Bạch Đà)", req: "Phái Bạch Đà", cmd: "/haoquang 5" },
        { idx: 12, icon: "🔥", name: "Quang Minh Thánh Hỏa Trận (Minh Giáo)", req: "Phái Minh Giáo", cmd: "/haoquang 6" },
        { idx: 1, icon: "💫", name: "Đơn Châu Hộ Thể (1 Châu 360°)", req: "Cấp 50+" },
        { idx: 2, icon: "🌓", name: "Song Châu Nhật Nguyệt (2 Châu)", req: "Cấp 100+" },
        { idx: 4, icon: "🐉", name: "Tam Châu + Chân Long Quang", req: "CS 2 / 600 TP" },
        { idx: 5, icon: "✨", name: "Tam Châu + Trận Pháp Hoàng Kim", req: "CS 4 / 900 TP" },
      ],
    },
    {
      key: "phai", label: "☯️ 6 Phái",
      items: [
        { idx: 1, icon: "🪷", name: "Thiếu Lâm (Nam · Côn Pháp)", req: "Phái Nam · Côn", cmd: "/doiphai 1", actionLabel: "Chuyển Phái" },
        { idx: 2, icon: "⚔️", name: "Toàn Chân (Nam · Kiếm Quyết)", req: "Phái Nam · Kiếm", cmd: "/doiphai 2", actionLabel: "Chuyển Phái" },
        { idx: 6, icon: "🔥", name: "Minh Giáo (Nam · Thánh Hỏa Đao)", req: "Phái Mới · Nam", cmd: "/doiphai 6", actionLabel: "Chuyển Phái" },
        { idx: 3, icon: "🌙", name: "Cổ Mộ (Nữ · Song Hoàn)", req: "Phái Nữ · Hoàn", cmd: "/doiphai 3", actionLabel: "Chuyển Phái" },
        { idx: 4, icon: "🌸", name: "Đào Hoa (Nữ · Song Thích)", req: "Phái Nữ · Thích", cmd: "/doiphai 4", actionLabel: "Chuyển Phái" },
        { idx: 5, icon: "🐍", name: "Bạch Đà (Nữ · Linh Xà Phiến)", req: "Phái Mới · Nữ", cmd: "/doiphai 5", actionLabel: "Chuyển Phái" },
      ],
    },
    {
      key: "bando", label: "🌌 26 Map Mới",
      items: [
        { idx: 0, icon: "🚀", name: "Bãi Quái Lên Cấp Nhanh Nhất Theo Cảnh Giới", req: "Tự chọn bãi tối ưu", cmd: "/lencap bay", actionLabel: "Cày Ngay" },
        { idx: 26, icon: "🪐", name: "[360×360] Hỗn Độn Khai Thiên · Bàn Cổ", req: "Quái 450–500 · X20.0 EXP", cmd: "/bando 26", actionLabel: "Phi Thăng" },
        { idx: 25, icon: "☯️", name: "[320×320] Thiên Địa Huyền Hoàng Giới", req: "Quái 412–460 · X17.5 EXP", cmd: "/bando 25", actionLabel: "Phi Thăng" },
        { idx: 24, icon: "🌋", name: "[360×360] Thái Cổ Hồng Hoang · Bất Chu Sơn", req: "Quái 382–425 · X15.0 EXP", cmd: "/bando 24", actionLabel: "Phi Thăng" },
        { idx: 23, icon: "🌌", name: "[320×320] Cửu Thiên Tinh Hà · Vũ Trụ", req: "Quái 352–390 · X13.0 EXP", cmd: "/bando 23", actionLabel: "Phi Thăng" },
        { idx: 22, icon: "✨", name: "[320×320] Tam Thập Tam Thiên · Tử Tiêu Cung", req: "Quái 328–365 · X11.5 EXP", cmd: "/bando 22", actionLabel: "Phi Thăng" },
        { idx: 21, icon: "🩸", name: "[320×320] Tu La Huyết Hải · Ma Giới", req: "Quái 308–345 · X10.0 EXP", cmd: "/bando 21", actionLabel: "Bay Tới" },
        { idx: 20, icon: "👑", name: "[240×240] Nam Thiên Môn · Linh Tiêu Thiên Đình", req: "Quái 288–325 · X9.2 EXP", cmd: "/bando 20", actionLabel: "Bay Tới" },
        { idx: 19, icon: "🏮", name: "[240×240] U Minh Địa Phủ · Hoàng Tuyền", req: "Quái 268–305 · X8.5 EXP", cmd: "/bando 19", actionLabel: "Bay Tới" },
        { idx: 18, icon: "🌍", name: "[320×320] Cửu Châu Vân Mộng Tiên Cảnh", req: "Thác Sen Ngân Hạnh · X8.0 EXP", cmd: "/bando 18", actionLabel: "Bay Tới" },
        { idx: 17, icon: "🌍", name: "[320×320] Nhạn Môn Quan Thảo Nguyên", req: "Trường Thành Du Mục · X7.2 EXP", cmd: "/bando 17", actionLabel: "Bay Tới" },
        { idx: 16, icon: "🌍", name: "[320×320] Trường Bạch Thiên Trì Tuyết Lĩnh", req: "Hồ Tuyết Suối Khoáng · X6.5 EXP", cmd: "/bando 16", actionLabel: "Bay Tới" },
        { idx: 15, icon: "🌍", name: "[320×320] Tây Vực Lâu Lan Sa Châu", req: "Sa Mạc Ốc Đảo · X4.8 EXP", cmd: "/bando 15", actionLabel: "Bay Tới" },
        { idx: 10, icon: "⚡", name: "Thiên Đế Vạn Thần Điện (Quái 235–260)", req: "X6.0 EXP · Đỉnh Phong", cmd: "/bando 10", actionLabel: "Bay Tới" },
        { idx: 14, icon: "🍁", name: "Kiếm Các Thục Đạo Quan (Quái 225–258)", req: "Ải Đá Rừng Phong · X5.8 EXP", cmd: "/bando 14", actionLabel: "Bay Tới" },
        { idx: 9, icon: "🔮", name: "Hoàng Lăng Địa Cung (Quái 215–248)", req: "X5.5 EXP · CS 2–6", cmd: "/bando 9", actionLabel: "Bay Tới" },
        { idx: 13, icon: "🍄", name: "Vạn Độc Miêu Cương Cốc (Quái 205–242)", req: "Cổ Thụ Nhà Sàn · X5.3 EXP", cmd: "/bando 13", actionLabel: "Bay Tới" },
        { idx: 8, icon: "🏔️", name: "Hoa Sơn Tuyệt Đỉnh (Quái 196–230)", req: "X5.0 EXP · CS 1–3", cmd: "/bando 8", actionLabel: "Bay Tới" },
        { idx: 12, icon: "🏝️", name: "Bồng Lai Đông Hải Đảo (Quái 182–220)", req: "Biển San Hô · X4.6 EXP", cmd: "/bando 12", actionLabel: "Bay Tới" },
        { idx: 7, icon: "🐉", name: "Tàng Long Bích Thủy Đàm (Quái 178–216)", req: "X4.5 EXP · Cấp 168+", cmd: "/bando 7", actionLabel: "Bay Tới" },
        { idx: 6, icon: "☯️", name: "Thái Cực Lưỡng Nghi Trận (Quái 165–202)", req: "X4.0 EXP · Cấp 155+", cmd: "/bando 6", actionLabel: "Bay Tới" },
        { idx: 5, icon: "🎆", name: "Hoàng Thành Lễ Hội Đài (Quái 155–195)", req: "X3.6 EXP · Đại Hội 6 Phái", cmd: "/bando 5", actionLabel: "Bay Tới" },
        { idx: 11, icon: "🌿", name: "Giang Nam Yên Vũ Trấn (Quái 145–180)", req: "Thủy Hương Đồi Chè · X3.4 EXP", cmd: "/bando 11", actionLabel: "Bay Tới" },
        { idx: 4, icon: "❄️", name: "Côn Luân Băng Tuyết Cốc (Quái 140–185)", req: "X3.3 EXP · Cấp 130+", cmd: "/bando 4", actionLabel: "Bay Tới" },
        { idx: 3, icon: "🪷", name: "Thiếu Lâm Đạt Ma Viện (Quái 125–168)", req: "X3.0 EXP · Cấp 115+", cmd: "/bando 3", actionLabel: "Bay Tới" },
        { idx: 2, icon: "🔥", name: "Quang Minh Đỉnh (Quái 108–152)", req: "X2.8 EXP · Minh Giáo", cmd: "/bando 2", actionLabel: "Bay Tới" },
        { idx: 1, icon: "🐍", name: "Bạch Đà Sơn Trang (Quái 95–138)", req: "X2.5 EXP · Bạch Đà", cmd: "/bando 1", actionLabel: "Bay Tới" },
        { idx: 30, icon: "🏰", name: "Kinh Thành Tương Dương", req: "Trung Tâm Giao Thương", cmd: "/bando tuongduong", actionLabel: "Bay Tới" },
      ],
    },
  ];

  const readStore = (k, def) => { try { return localStorage.getItem(k) || def; } catch { return def; } };
  const writeStore = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

  let currentParty = 1;
  let gfxKey = readStore("vlcm_gfx_preset", "hd");
  let weatherMode = readStore("vlcm_weather_mode", "auto");
  let camZoom = Math.max(0.55, Math.min(1.2, Number(readStore("vlcm_cam_zoom", "0.84")) || 0.84));
  let mmLarge = readStore("vlcm_mm_large", "1") !== "0";
  let mmCompass = readStore("vlcm_mm_compass", "1") !== "0";
  window.__vlcmMmZoom = mmLarge ? 0.68 : 0.84;
  window.__vlcmMmCompass = mmCompass;
  document.documentElement.classList.toggle("vl-mm-large", mmLarge);
  let roseBurstUntil = 0;
  let fireworkBurstUntil = 0;
  let goldenLotusUntil = 0;
  let treasureRayStart = 0;
  let treasureRayUntil = 0;
  let treasureRayTier = "treasure";
  let treasureRayLabel = "";
  let treasureRayCount = 0;
  let lastTreasureRayAt = 0;
  let liveEventKey = "";

  function isReducedMotion() {
    try {
      return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch {
      return false;
    }
  }

  const CAM_PRESETS = [
    { val: 0.62, label: "Đại Cảnh 62%" },
    { val: 0.74, label: "Rộng 74%" },
    { val: 0.84, label: "Thoáng 84%" },
    { val: 1.00, label: "Chuẩn 100%" },
    { val: 1.12, label: "Gần 112%" },
  ];

  function applyCamZoom(nextVal) {
    const z = Math.max(0.55, Math.min(1.2, Math.round(Number(nextVal) * 100) / 100 || 0.84));
    camZoom = z;
    writeStore("vlcm_cam_zoom", String(camZoom));
    const glRenderer = window.__vlcmGlRenderer;
    if (glRenderer && typeof glRenderer.setViewScale === "function") {
      if (glRenderer.setViewScale(camZoom) && vl.scene && typeof vl.scene.snapCamera === "function") {
        vl.scene.snapCamera();
      }
    }
    syncButtons();
  }

  function applyMinimapLarge(on) {
    mmLarge = !!on;
    writeStore("vlcm_mm_large", mmLarge ? "1" : "0");
    document.documentElement.classList.toggle("vl-mm-large", mmLarge);
    window.__vlcmMmZoom = mmLarge ? 0.68 : 0.84;
    if (typeof window.__vlcmRedrawMinimap === "function") window.__vlcmRedrawMinimap();
    syncButtons();
  }

  function applyMinimapCompass(flag) {
    mmCompass = !!flag;
    writeStore("vlcm_mm_compass", mmCompass ? "1" : "0");
    window.__vlcmMmCompass = mmCompass;
    if (typeof window.__vlcmRedrawMinimap === "function") window.__vlcmRedrawMinimap();
    syncButtons();
  }

  gameCanvas.addEventListener("wheel", (ev) => {
    if (!ev.altKey) return;
    ev.preventDefault();
    applyCamZoom(camZoom + (ev.deltaY > 0 ? -0.06 : 0.06));
  }, { passive: false });

  const CAS_PRESETS = [
    { key: "off", label: "Gốc (Tắt)", fx: [0.0, 0.0, 0.0, 0.0] },
    { key: "hd", label: "Sắc Nét HD", fx: [0.42, 0.20, 0.14, 0.0] },
    { key: "ultra", label: "4K CAS+HDR", fx: [0.72, 0.34, 0.24, 0.0] },
  ];
  let casKey = readStore("vlcm_cas_hdr", "ultra");

  // Chế độ Lọc Màu Cảnh Sắc Giang Hồ (điều biến trực tiếp WebGL2 u_grade & u_fx.w + lưu riêng theo từng nhân vật)
  const COLOR_FILTER_PRESETS = [
    { key: "off", label: "Mặc Định", swatch: "#cbb88d", cMul: 1.00, sMul: 1.00, bMul: 1.00, wAdd: 0.00, shaderMode: 0.0, cssFilter: "" },
    { key: "jade", label: "Ngọc Bích", swatch: "#3be3b0", cMul: 1.04, sMul: 1.07, bMul: 1.01, wAdd: -0.44, shaderMode: 1.0, cssFilter: "contrast(1.04) saturate(1.12) hue-rotate(-10deg)" },
    { key: "gold", label: "Hoàng Kim", swatch: "#f5c451", cMul: 1.06, sMul: 1.10, bMul: 1.03, wAdd: 0.54, shaderMode: 2.0, cssFilter: "contrast(1.06) saturate(1.16) sepia(0.12) brightness(1.03)" },
    { key: "ink", label: "Thủy Mặc", swatch: "#9fb4c7", cMul: 1.14, sMul: 0.42, bMul: 0.99, wAdd: -0.20, shaderMode: 3.0, cssFilter: "contrast(1.14) saturate(0.42) brightness(0.99)" },
    { key: "vng", label: "Cổ Điển VNG", swatch: "#e59a54", cMul: 1.03, sMul: 0.94, bMul: 1.00, wAdd: 0.26, shaderMode: 4.0, cssFilter: "contrast(1.03) saturate(0.94) sepia(0.09)" },
  ];

  let activePlayerId = "";
  function detectPlayerStoreKey() {
    const selfObj = vl.game && vl.game.self;
    const pid = (selfObj && (selfObj.id || selfObj.name)) || activePlayerId || "";
    return pid ? String(pid) : "";
  }
  function readPlayerColorFilter(pid) {
    const cleanPid = pid ? String(pid) : detectPlayerStoreKey();
    if (cleanPid) {
      const perRole = readStore("vlcm_color_filter:" + cleanPid, "");
      if (perRole && COLOR_FILTER_PRESETS.some((p) => p.key === perRole)) return perRole;
    }
    const globalVal = readStore("vlcm_color_filter", "off");
    return COLOR_FILTER_PRESETS.some((p) => p.key === globalVal) ? globalVal : "off";
  }
  function writePlayerColorFilter(nextKey, pid) {
    const cleanPid = pid ? String(pid) : detectPlayerStoreKey();
    if (cleanPid) writeStore("vlcm_color_filter:" + cleanPid, nextKey);
    writeStore("vlcm_color_filter", nextKey);
  }

  let colorFilterKey = readPlayerColorFilter("");
  let cfBadgeEl = null;
  const cfBtns = new Map();
  let lastPushedGrade = [1.07, 1.18, 1.02, 0.22];
  let lastPushedFx = [0.72, 0.34, 0.24, 0.0];
  const syncedRemoteRoles = new Set();

  const DAY_NIGHT_MODES = [
    { key: "off", label: "Tắt" },
    { key: "auto", label: "🔄 Tự Động" },
    { key: "dawn", label: "🌅 Bình Minh" },
    { key: "noon", label: "☀️ Chính Ngọ" },
    { key: "dusk", label: "🌇 Hoàng Hôn" },
    { key: "night", label: "🌙 Nguyệt Dạ" },
  ];
  const DAY_NIGHT_PHASES = [
    { key: "dawn", icon: "🌅", label: "Bình Minh", cMul: 1.02, sMul: 1.04, bMul: 1.02, wAdd: 0.26, torchAdd: 0.05, firefly: 0.24, tint: "linear-gradient(180deg,rgba(255,168,120,.15),rgba(255,214,170,.05) 45%,rgba(120,84,132,.10))" },
    { key: "noon", icon: "☀️", label: "Chính Ngọ", cMul: 1.00, sMul: 1.02, bMul: 1.04, wAdd: 0.04, torchAdd: 0.00, firefly: 0.00, tint: "none" },
    { key: "dusk", icon: "🌇", label: "Hoàng Hôn", cMul: 1.05, sMul: 1.08, bMul: 0.95, wAdd: 0.44, torchAdd: 0.12, firefly: 0.48, tint: "linear-gradient(180deg,rgba(255,110,48,.18),rgba(245,156,74,.07) 52%,rgba(54,18,46,.18))" },
    { key: "night", icon: "🌙", label: "Nguyệt Dạ", cMul: 1.08, sMul: 0.93, bMul: 0.84, wAdd: -0.58, torchAdd: 0.20, firefly: 1.00, tint: "radial-gradient(circle at 50% 44%,rgba(16,32,68,.04) 40%,rgba(10,20,52,.28) 100%)" },
  ];
  const DN_CYCLE_MS = 480000;
  const dnPhaseByKey = {
    dawn: DAY_NIGHT_PHASES[0],
    noon: DAY_NIGHT_PHASES[1],
    dusk: DAY_NIGHT_PHASES[2],
    night: DAY_NIGHT_PHASES[3],
  };
  let dayNightMode = readStore("vlcm_day_night", "auto");
  if (!DAY_NIGHT_MODES.some((m) => m.key === dayNightMode)) dayNightMode = "auto";
  let lastDnPushAt = 0;
  let lastDnTintKey = "";
  let lastDnState = { mode: dayNightMode, phaseKey: "noon", label: "Chính Ngọ", icon: "☀️", cMul: 1, sMul: 1, bMul: 1, wAdd: 0, torchAdd: 0, firefly: 0, tint: "none" };
  let dnBadgeEl = null;
  const dnBtns = new Map();

  function sampleDayNight(nowMs) {
    if (dayNightMode === "off") {
      return { mode: "off", phaseKey: "off", icon: "⏸️", label: "Tắt", cMul: 1, sMul: 1, bMul: 1, wAdd: 0, torchAdd: 0, firefly: 0, tint: "none" };
    }
    if (dnPhaseByKey[dayNightMode]) {
      const ph = dnPhaseByKey[dayNightMode];
      return { mode: dayNightMode, phaseKey: ph.key, icon: ph.icon, label: ph.label, cMul: ph.cMul, sMul: ph.sMul, bMul: ph.bMul, wAdd: ph.wAdd, torchAdd: ph.torchAdd, firefly: ph.firefly, tint: ph.tint };
    }
    const cyclePos = (((nowMs % DN_CYCLE_MS) + DN_CYCLE_MS) % DN_CYCLE_MS) / DN_CYCLE_MS * DAY_NIGHT_PHASES.length;
    const i0 = Math.floor(cyclePos) % DAY_NIGHT_PHASES.length;
    const i1 = (i0 + 1) % DAY_NIGHT_PHASES.length;
    const f = cyclePos - Math.floor(cyclePos);
    const u = f * f * (3 - 2 * f);
    const a = DAY_NIGHT_PHASES[i0];
    const b = DAY_NIGHT_PHASES[i1];
    const dom = u < 0.5 ? a : b;
    return {
      mode: "auto",
      phaseKey: dom.key,
      icon: dom.icon,
      label: dom.label,
      cMul: a.cMul + (b.cMul - a.cMul) * u,
      sMul: a.sMul + (b.sMul - a.sMul) * u,
      bMul: a.bMul + (b.bMul - a.bMul) * u,
      wAdd: a.wAdd + (b.wAdd - a.wAdd) * u,
      torchAdd: a.torchAdd + (b.torchAdd - a.torchAdd) * u,
      firefly: a.firefly + (b.firefly - a.firefly) * u,
      tint: dom.tint,
    };
  }

  function resolveBaseGfx() {
    const p = GFX_PRESETS.find((x) => x.key === gfxKey) || GFX_PRESETS[1];
    const sm = SECT_META[detectSelfParty()] || SECT_META[1];
    const mv = matchMapVisual(currentSceneName());
    const grade = p.key === "sect" ? sm.grade : (p.key === "map" && mv ? mv.grade : p.grade);
    const cp = CAS_PRESETS.find((x) => x.key === casKey) || CAS_PRESETS[2];
    const fx = p.key === "orig" ? [0, 0, 0, 0] : cp.fx;
    return { p, sm, grade, fx };
  }

  function pushWebglGradeAndFx(nowMs, force) {
    if (!force && nowMs - lastDnPushAt < 120) return lastDnState;
    lastDnPushAt = nowMs;
    const { p, sm, grade, fx } = resolveBaseGfx();
    const cf = COLOR_FILTER_PRESETS.find((x) => x.key === colorFilterKey) || COLOR_FILTER_PRESETS[0];
    const dn = sampleDayNight(nowMs);
    lastDnState = dn;
    const useDn = p.key !== "orig" && dn.mode !== "off";
    const useCf = cf.key !== "off";
    let g0 = useDn ? grade[0] * dn.cMul : grade[0];
    let g1 = useDn ? grade[1] * dn.sMul : grade[1];
    let g2 = useDn ? grade[2] * dn.bMul : grade[2];
    let g3 = useDn ? grade[3] + dn.wAdd : grade[3];
    if (useCf) {
      g0 *= cf.cMul;
      g1 *= cf.sMul;
      g2 *= cf.bMul;
      g3 += cf.wAdd;
    }
    g0 = Math.max(0.85, Math.min(1.34, g0));
    g1 = Math.max(0.28, Math.min(1.45, g1));
    g2 = Math.max(0.72, Math.min(1.18, g2));
    g3 = Math.max(-1.0, Math.min(1.0, g3));
    const vBoost = useDn ? Math.max(0.0, Math.min(0.65, fx[2] + dn.torchAdd)) : fx[2];
    const shaderMode = useCf ? cf.shaderMode : fx[3];

    lastPushedGrade = [
      Math.round(g0 * 1000) / 1000,
      Math.round(g1 * 1000) / 1000,
      Math.round(g2 * 1000) / 1000,
      Math.round(g3 * 1000) / 1000,
    ];
    lastPushedFx = [fx[0], fx[1], Math.round(vBoost * 1000) / 1000, shaderMode];

    const glRenderer = window.__vlcmGlRenderer;
    if (glRenderer && typeof glRenderer.setGrade === "function") {
      glRenderer.setGrade(lastPushedGrade[0], lastPushedGrade[1], lastPushedGrade[2], lastPushedGrade[3]);
      if (typeof glRenderer.setFx === "function") {
        glRenderer.setFx(lastPushedFx[0], lastPushedFx[1], lastPushedFx[2], lastPushedFx[3]);
      }
      gameCanvas.style.filter = "";
    } else {
      const baseFilter = p.key === "sect" ? sm.filter : p.filter;
      const combined = [baseFilter === "none" ? "" : baseFilter, useCf ? cf.cssFilter : ""].filter(Boolean).join(" ");
      gameCanvas.style.filter = combined;
    }

    const hud = uiRoot.querySelector(".hud");
    const hudActive = !!(hud && !hud.classList.contains("hidden"));
    const nextTintKey = hudActive && useDn ? dn.phaseKey : "none";
    if (nextTintKey !== lastDnTintKey) {
      lastDnTintKey = nextTintKey;
      if (nextTintKey === "none" || dn.tint === "none") {
        dnTintEl.style.background = "none";
        dnTintEl.style.opacity = "0";
      } else {
        dnTintEl.style.background = dn.tint;
        dnTintEl.style.opacity = "0.9";
      }
    }
    if (dnBadgeEl) {
      const badgeTxt = dn.mode === "off" ? "Tắt" : (dn.mode === "auto" ? "Tự Động · " + dn.label : dn.icon + " " + dn.label);
      if (dnBadgeEl.textContent !== badgeTxt) dnBadgeEl.textContent = badgeTxt;
    }
    if (cfBadgeEl) {
      if (cfBadgeEl.textContent !== cf.label) cfBadgeEl.textContent = cf.label;
    }
    return dn;
  }

  function syncPlayerColorFilterToServer(roleId, filterKey) {
    const rid = Number(roleId);
    if (!rid || rid <= 0 || typeof fetch !== "function") return;
    try {
      fetch("/api/player-gfx", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roleId: rid,
          colorFilter: filterKey,
          gfxPreset: gfxKey,
          dayNight: dayNightMode,
          casHdr: casKey,
        }),
      }).catch(() => {});
    } catch {}
  }

  async function loadPlayerColorFilterFromServer(roleId) {
    const rid = Number(roleId);
    if (!rid || rid <= 0 || syncedRemoteRoles.has(rid) || typeof fetch !== "function") return;
    syncedRemoteRoles.add(rid);
    try {
      const res = await fetch("/api/player-gfx?roleId=" + rid, { cache: "no-store" });
      if (!res || !res.ok) return;
      const data = await res.json();
      const remoteCf = data && data.prefs && data.prefs.colorFilter;
      if (remoteCf && COLOR_FILTER_PRESETS.some((p) => p.key === remoteCf)) {
        const localPerRole = readStore("vlcm_color_filter:" + rid, "");
        if (!localPerRole) {
          applyColorFilter(remoteCf, { skipRemote: true, playerId: String(rid) });
        }
      }
    } catch {}
  }

  function applyColorFilter(key, opts) {
    const options = opts || {};
    const cf = COLOR_FILTER_PRESETS.find((x) => x.key === key) || COLOR_FILTER_PRESETS[0];
    if (options.playerId !== undefined) activePlayerId = String(options.playerId || "");
    colorFilterKey = cf.key;
    writePlayerColorFilter(colorFilterKey, activePlayerId);
    pushWebglGradeAndFx(performance.now(), true);
    syncButtons();
    if (!options.skipRemote) {
      const rid = Number((vl.game && vl.game.self && vl.game.self.id) || activePlayerId || 0);
      if (rid > 0) syncPlayerColorFilterToServer(rid, colorFilterKey);
    }
    return cf;
  }

  function switchPlayerGfxProfile(playerId) {
    const pid = playerId ? String(playerId) : "";
    if (!pid) return colorFilterKey;
    activePlayerId = pid;
    const saved = readStore("vlcm_color_filter:" + pid, "");
    if (saved && COLOR_FILTER_PRESETS.some((p) => p.key === saved)) {
      colorFilterKey = saved;
    } else {
      colorFilterKey = "off";
      loadPlayerColorFilterFromServer(pid);
    }
    pushWebglGradeAndFx(performance.now(), true);
    syncButtons();
    return colorFilterKey;
  }

  function applyDayNight(key) {
    dayNightMode = DAY_NIGHT_MODES.some((m) => m.key === key) ? key : "auto";
    writeStore("vlcm_day_night", dayNightMode);
    pushWebglGradeAndFx(performance.now(), true);
    syncButtons();
  }

  function applyCasHdr(key) {
    const cp = CAS_PRESETS.find((x) => x.key === key) || CAS_PRESETS[2];
    casKey = cp.key;
    writeStore("vlcm_cas_hdr", casKey);
    pushWebglGradeAndFx(performance.now(), true);
    syncButtons();
  }

  function applyGfx(key) {
    const p = GFX_PRESETS.find((x) => x.key === key) || GFX_PRESETS[1];
    gfxKey = p.key;
    writeStore("vlcm_gfx_preset", gfxKey);
    pushWebglGradeAndFx(performance.now(), true);
    syncButtons();
  }

  // Per-map Atmospheric Vignette Overlay, Dynamic Day/Night Tint & 60fps Weather Canvas
  const atmoEl = document.createElement("div");
  atmoEl.id = "vl-map-atmo";
  gameCanvas.after(atmoEl);
  const dnTintEl = document.createElement("div");
  dnTintEl.id = "vl-daynight-tint";
  atmoEl.after(dnTintEl);
  const wCanvas = document.createElement("canvas");
  wCanvas.id = "vl-weather-canvas";
  dnTintEl.after(wCanvas);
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

  function resolveWeatherKind(nowMs) {
    if (nowMs < fireworkBurstUntil && nowMs < roseBurstUntil) return "rose_storm";
    if (nowMs < fireworkBurstUntil) return "fireworks";
    if (nowMs < roseBurstUntil) return "rose_storm";
    if (weatherMode !== "auto") return weatherMode;
    const raw = currentSceneName();
    const scId = currentSceneId();
    if (!raw && !(scId >= 20315 && scId <= 20328)) return "off";
    const mv = matchMapVisual(raw) || (scId ? MAP_VISUALS.find((m) => m.sceneId === scId) : null);
    if (mv && mv.weather) return mv.weather;
    const name = raw.toLowerCase();
    if (/hoa sơn|tuyết|băng|hàn/.test(name)) return "snow";
    if (/tương dương/.test(name) && (liveEventKey === "bonfire_feast" || liveEventKey === "sect_tournament")) return "fireworks";
    if (/chiến|lôi đài|thí luyện|tỷ võ/.test(name)) return "sacred_fire";
    if (/chung nam|cổ mộ|tuyệt tình|thần điêu|trúc|rừng/.test(name)) return "firefly";
    if (/đào hoa|tương dương|ngưu gia|biện kinh|lâm an/.test(name)) return "peach";
    return "firefly";
  }

  const MAX_P = 68;
  const parts = Array.from({ length: MAX_P }, () => ({ x: 0, y: 0, vx: 0, vy: 0, r: 3, a: 0.6, rot: 0, vr: 0, ph: 0, tone: 0 }));
  const NIGHT_FF_COUNT = 22;
  const nightFlies = Array.from({ length: NIGHT_FF_COUNT }, (_, idx) => ({
    x: Math.random() * 1280,
    y: Math.random() * 720,
    vx: -0.28 + Math.random() * 0.56,
    vy: -0.24 + Math.random() * 0.48,
    r: 1.5 + Math.random() * 2.1,
    ph: idx * 0.73 + Math.random() * 2.0,
    tone: idx % 3 === 0 ? 1 : 0,
  }));
  const fwSparks = [];
  let nextFwLaunchAt = 0;
  const GL_COUNT = 34;
  const goldenLotuses = Array.from({ length: GL_COUNT }, (_, idx) => ({
    x: Math.random() * 1280,
    y: -Math.random() * 480,
    vx: -0.55 + Math.random() * 1.1,
    vy: idx % 3 === 2 ? -(0.75 + Math.random() * 0.95) : (1.15 + Math.random() * 1.45),
    r: idx % 3 === 2 ? (1.8 + Math.random() * 2.2) : (4.4 + Math.random() * 3.8),
    a: 0.72 + Math.random() * 0.25,
    rot: Math.random() * Math.PI * 2,
    vr: -0.04 + Math.random() * 0.08,
    ph: idx * 0.57 + Math.random() * 2.4,
    tone: idx % 3,
  }));

  // Pre-allocated 60fps Sương Lam Tiên Cảnh (16 mist ribbons) & Bụi Sao Hồng Hoang (38 cosmic star motes)
  // tự động kích hoạt trên 12 bản đồ Tiên Giới / Vũ Trụ / Hồng Hoang (20315..20326) + Tia Sáng Hoàng Kim khi nhặt Thần Binh & Kho Báu (0 GC).
  const REALM_MIST_COUNT = 16;
  const realmMists = Array.from({ length: REALM_MIST_COUNT }, (_, idx) => ({
    x: (idx / REALM_MIST_COUNT) * 1280 + Math.random() * 90,
    y: 70 + ((idx * 137) % 580),
    vx: (idx % 2 === 0 ? 1 : -1) * (0.28 + (idx % 5) * 0.08),
    vy: -0.06 + (idx % 3) * 0.06,
    rx: 72 + (idx % 5) * 26,
    ry: 16 + (idx % 4) * 7,
    a: 0.12 + (idx % 4) * 0.035,
    ph: idx * 0.81,
    tone: idx % 3,
  }));

  const STARDUST_COUNT = 38;
  const stardustPool = Array.from({ length: STARDUST_COUNT }, (_, idx) => ({
    x: ((idx * 173) % 1280) + Math.random() * 40,
    y: ((idx * 97) % 720) + Math.random() * 30,
    vx: idx % 7 === 0 ? -(1.9 + (idx % 3) * 0.55) : (-0.24 + (idx % 5) * 0.12),
    vy: idx % 7 === 0 ? (1.05 + (idx % 3) * 0.35) : -(0.28 + (idx % 4) * 0.18),
    r: idx % 7 === 0 ? (13 + (idx % 4) * 4) : (1.7 + (idx % 4) * 0.75),
    a: 0.48 + (idx % 4) * 0.12,
    rot: (idx * 0.62) % (Math.PI * 2),
    vr: (idx % 2 === 0 ? 1 : -1) * 0.018,
    ph: idx * 0.67,
    tone: idx % 4,
    isComet: idx % 7 === 0,
  }));

  const TREASURE_SPARK_COUNT = 32;
  const treasureSparks = Array.from({ length: TREASURE_SPARK_COUNT }, (_, idx) => ({
    x: 640,
    y: 380,
    vx: 0,
    vy: 0,
    r: 2.2 + (idx % 4) * 0.85,
    a: 0.85,
    rot: (idx * 0.45) % (Math.PI * 2),
    ph: idx * 0.53,
    tone: idx % 3,
  }));

  let lastRealmAtmosphere = { active: false, sceneId: 0, tier: "off", mist: 0, stardust: 0 };

  function resolveRealmAtmosphere() {
    const scId = currentSceneId();
    if (weatherMode === "off") {
      lastRealmAtmosphere = { active: false, sceneId: scId, tier: "off", mist: 0, stardust: 0 };
      return lastRealmAtmosphere;
    }
    if (weatherMode === "azure_mist") {
      lastRealmAtmosphere = { active: true, sceneId: scId, tier: "immortal", mist: 1.0, stardust: 0.42 };
      return lastRealmAtmosphere;
    }
    if (weatherMode === "primordial_stardust") {
      lastRealmAtmosphere = { active: true, sceneId: scId, tier: "primordial", mist: 0.68, stardust: 1.0 };
      return lastRealmAtmosphere;
    }
    if (weatherMode === "auto" && scId >= 20315 && scId <= 20326) {
      if (scId <= 20320) {
        lastRealmAtmosphere = { active: true, sceneId: scId, tier: "immortal", mist: 1.0, stardust: 0.54 };
      } else {
        lastRealmAtmosphere = { active: true, sceneId: scId, tier: "primordial", mist: 0.76, stardust: 1.0 };
      }
      return lastRealmAtmosphere;
    }
    lastRealmAtmosphere = { active: false, sceneId: scId, tier: "off", mist: 0, stardust: 0 };
    return lastRealmAtmosphere;
  }

  function drawAzureImmortalMist(nowMs, intensity) {
    if (!ctx || intensity <= 0.04) return;
    const maxW = vw || 1280;
    const maxH = vh || 720;
    const count = Math.max(6, Math.round(REALM_MIST_COUNT * Math.min(1, intensity)));
    for (let i = 0; i < count; i++) {
      const m = realmMists[i];
      m.x += m.vx + Math.sin(nowMs * 0.0009 + m.ph) * 0.22;
      m.y += m.vy + Math.cos(nowMs * 0.0011 + m.ph) * 0.14;
      if (m.x < -m.rx - 20) m.x = maxW + m.rx + 10;
      if (m.x > maxW + m.rx + 20) m.x = -m.rx - 10;
      if (m.y < 36) m.y = maxH - 42;
      if (m.y > maxH - 24) m.y = 44;
      const breath = intensity * m.a * (0.62 + 0.38 * (0.5 + 0.5 * Math.sin(nowMs * 0.0018 + m.ph)));
      const outerCol = m.tone === 0
        ? "rgba(74,212,248," + (breath * 0.85).toFixed(3) + ")"
        : (m.tone === 1
            ? "rgba(62,230,196," + (breath * 0.82).toFixed(3) + ")"
            : "rgba(132,196,255," + (breath * 0.76).toFixed(3) + ")");
      const coreCol = m.tone === 1
        ? "rgba(186,255,238," + Math.min(0.45, breath * 1.28).toFixed(3) + ")"
        : "rgba(195,244,255," + Math.min(0.45, breath * 1.25).toFixed(3) + ")";
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.fillStyle = outerCol;
      ctx.beginPath();
      ctx.ellipse(0, 0, m.rx, m.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = coreCol;
      ctx.beginPath();
      ctx.ellipse(0, -m.ry * 0.12, m.rx * 0.54, m.ry * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawPrimordialStardust(nowMs, intensity) {
    if (!ctx || intensity <= 0.04) return;
    const maxW = vw || 1280;
    const maxH = vh || 720;
    const count = Math.max(10, Math.round(STARDUST_COUNT * Math.min(1, intensity)));
    for (let i = 0; i < count; i++) {
      const s = stardustPool[i];
      s.x += s.vx + (s.isComet ? 0 : Math.sin(nowMs * 0.0019 + s.ph) * 0.28);
      s.y += s.vy;
      s.rot += s.vr;
      if (s.isComet) {
        if (s.x < -40 || s.y > maxH + 36) {
          s.x = maxW * (0.35 + Math.random() * 0.65) + 30;
          s.y = -20 - Math.random() * 80;
        }
      } else {
        if (s.x < -18) s.x = maxW + 14;
        if (s.x > maxW + 18) s.x = -14;
        if (s.y < -18) s.y = maxH + 14;
        if (s.y > maxH + 18) s.y = -14;
      }
      ctx.save();
      ctx.translate(s.x, s.y);
      const twinkle = intensity * s.a * (0.38 + 0.62 * (0.5 + 0.5 * Math.sin(nowMs * 0.0054 + s.ph)));
      if (s.isComet) {
        ctx.rotate(Math.atan2(s.vy, s.vx));
        const grad = ctx.createLinearGradient(-s.r, 0, s.r, 0);
        grad.addColorStop(0, "rgba(110,218,255,0)");
        grad.addColorStop(0.58, "rgba(142,232,255," + (twinkle * 0.78).toFixed(2) + ")");
        grad.addColorStop(1, "rgba(255,236,162," + Math.min(0.96, twinkle * 1.1).toFixed(2) + ")");
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-s.r, 0);
        ctx.lineTo(s.r, 0);
        ctx.stroke();
      } else {
        const rgb = s.tone === 0 ? "255,220,112" : (s.tone === 1 ? "118,234,255" : "202,164,255");
        ctx.fillStyle = "rgba(" + rgb + "," + (twinkle * 0.28).toFixed(2) + ")";
        ctx.beginPath();
        ctx.arc(0, 0, s.r * 2.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.rotate(s.rot);
        ctx.fillStyle = "rgba(" + rgb + "," + Math.min(0.96, twinkle).toFixed(2) + ")";
        ctx.beginPath();
        ctx.moveTo(0, -s.r * 1.35);
        ctx.lineTo(s.r * 0.38, -s.r * 0.38);
        ctx.lineTo(s.r * 1.35, 0);
        ctx.lineTo(s.r * 0.38, s.r * 0.38);
        ctx.lineTo(0, s.r * 1.35);
        ctx.lineTo(-s.r * 0.38, s.r * 0.38);
        ctx.lineTo(-s.r * 1.35, 0);
        ctx.lineTo(-s.r * 0.38, -s.r * 0.38);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function resetTreasureSparks(cx, cy, isDivine) {
    for (let i = 0; i < TREASURE_SPARK_COUNT; i++) {
      const sp = treasureSparks[i];
      const ang = (Math.PI * 2 * i) / TREASURE_SPARK_COUNT + (i % 3) * 0.09;
      const speed = (isDivine ? 1.8 : 1.35) + (i % 5) * 0.52;
      sp.x = cx + Math.cos(ang) * 10;
      sp.y = cy + Math.sin(ang) * 8;
      sp.vx = Math.cos(ang) * speed;
      sp.vy = Math.sin(ang) * speed * 0.72 - (0.65 + (i % 4) * 0.32);
      sp.a = 0.88;
      sp.tone = isDivine ? (i % 3 === 2 ? 1 : 0) : (i % 3);
    }
  }

  function drawGoldenTreasureRays(nowMs) {
    if (!ctx || nowMs >= treasureRayUntil) return;
    const total = Math.max(400, treasureRayUntil - treasureRayStart);
    const elapsed = Math.max(0, nowMs - treasureRayStart);
    const prog = Math.min(1, elapsed / total);
    const fadeIn = Math.min(1, Math.max(0.18, elapsed / 200));
    const fadeOut = Math.min(1, (treasureRayUntil - nowMs) / 780);
    const alpha = fadeIn * fadeOut;
    if (alpha <= 0.03) return;

    const maxW = vw || 1280;
    const maxH = vh || 720;
    const cx = maxW * 0.5;
    const cy = maxH * 0.54;
    const isDivine = treasureRayTier === "divine_weapon";
    const rayCount = isDivine ? 14 : 10;
    const rayLen = (isDivine ? 250 : 195) * (0.68 + 0.32 * Math.sin(prog * Math.PI * 0.85));

    // 1. Cột Quang Trụ Hoàng Kim Xuyên Vân (Vertical Celestial Loot Pillar)
    ctx.save();
    const pillarH = Math.min(cy + 40, isDivine ? 440 : 340);
    const pillarW = (isDivine ? 36 : 26) * (0.72 + 0.28 * fadeOut);
    const pGrad = ctx.createLinearGradient(cx, cy + 16, cx, cy - pillarH);
    pGrad.addColorStop(0, "rgba(255,232,142," + (alpha * 0.78).toFixed(2) + ")");
    pGrad.addColorStop(0.45, isDivine ? "rgba(255,196,74," + (alpha * 0.44).toFixed(2) + ")" : "rgba(66,227,180," + (alpha * 0.36).toFixed(2) + ")");
    pGrad.addColorStop(1, "rgba(255,224,120,0)");
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.moveTo(cx - pillarW, cy + 14);
    ctx.lineTo(cx + pillarW, cy + 14);
    ctx.lineTo(cx + pillarW * 0.32, cy - pillarH);
    ctx.lineTo(cx - pillarW * 0.32, cy - pillarH);
    ctx.closePath();
    ctx.fill();

    // 2. Chùm Tia Sáng Hoàng Kim Xoay Tỏa 360° (Rotating Golden Sunburst Rays)
    ctx.translate(cx, cy);
    const baseRot = nowMs * 0.00085;
    for (let i = 0; i < rayCount; i++) {
      const ang = baseRot + (Math.PI * 2 * i) / rayCount;
      const len = rayLen * (i % 2 === 0 ? 1.0 : 0.72);
      const halfSpread = isDivine ? 0.085 : 0.068;
      ctx.save();
      ctx.rotate(ang);
      const rGrad = ctx.createLinearGradient(0, 0, len, 0);
      rGrad.addColorStop(0, "rgba(255,248,205," + (alpha * 0.85).toFixed(2) + ")");
      rGrad.addColorStop(0.55, i % 3 === 1 ? "rgba(92,240,204," + (alpha * 0.42).toFixed(2) + ")" : "rgba(255,204,76," + (alpha * 0.48).toFixed(2) + ")");
      rGrad.addColorStop(1, "rgba(255,204,76,0)");
      ctx.fillStyle = rGrad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(len, -len * halfSpread);
      ctx.lineTo(len, len * halfSpread);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 3. Vòng Kim Quang Khuếch Tán (Expanding Golden-Jade Shockwave Halos)
    const ringR1 = 22 + prog * (isDivine ? 168 : 128);
    ctx.strokeStyle = "rgba(255,224,116," + (alpha * 0.72).toFixed(2) + ")";
    ctx.lineWidth = isDivine ? 2.2 : 1.7;
    ctx.beginPath();
    ctx.arc(0, 0, ringR1, 0, Math.PI * 2);
    ctx.stroke();

    const ringR2 = 12 + prog * (isDivine ? 104 : 80);
    ctx.strokeStyle = "rgba(86,238,196," + (alpha * 0.56).toFixed(2) + ")";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, ringR2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 4. Hạt Kim Tinh Bắn Tỏa (32 Rising Golden-Jade Star Sparks)
    for (let i = 0; i < TREASURE_SPARK_COUNT; i++) {
      const sp = treasureSparks[i];
      sp.x += sp.vx;
      sp.y += sp.vy;
      sp.vx *= 0.968;
      sp.vy = sp.vy * 0.972 - 0.016;
      const spAlpha = alpha * (0.5 + 0.5 * Math.sin(nowMs * 0.012 + sp.ph));
      const rgb = sp.tone === 0 ? "255,224,104" : (sp.tone === 1 ? "94,242,202" : "255,248,214");
      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.rotate(sp.rot + nowMs * 0.003);
      ctx.fillStyle = "rgba(" + rgb + "," + Math.max(0.05, spAlpha).toFixed(2) + ")";
      ctx.beginPath();
      ctx.moveTo(0, -sp.r * 1.4);
      ctx.lineTo(sp.r * 0.42, -sp.r * 0.42);
      ctx.lineTo(sp.r * 1.4, 0);
      ctx.lineTo(sp.r * 0.42, sp.r * 0.42);
      ctx.lineTo(0, sp.r * 1.4);
      ctx.lineTo(-sp.r * 0.42, sp.r * 0.42);
      ctx.lineTo(-sp.r * 1.4, 0);
      ctx.lineTo(-sp.r * 0.42, -sp.r * 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function resetGoldenLotusPool() {
    const maxW = vw || 1280;
    const maxH = vh || 720;
    for (let i = 0; i < GL_COUNT; i++) {
      const p = goldenLotuses[i];
      p.x = Math.random() * maxW;
      p.y = p.tone === 2 ? (maxH * (0.45 + Math.random() * 0.55)) : (-Math.random() * maxH * 0.7);
      p.rot = Math.random() * Math.PI * 2;
    }
  }

  function drawGoldenLotusRain(nowMs, fade) {
    if (!ctx || fade <= 0.04) return;
    const maxW = vw || 1280;
    const maxH = vh || 720;
    for (let i = 0; i < GL_COUNT; i++) {
      const p = goldenLotuses[i];
      p.x += p.vx + Math.sin(nowMs * 0.0022 + p.ph) * 0.55;
      p.y += p.vy;
      p.rot += p.vr;
      if (p.tone === 2) {
        if (p.y < -18 || p.x < -20 || p.x > maxW + 20) {
          p.x = Math.random() * maxW;
          p.y = maxH + 14;
        }
      } else if (p.y > maxH + 24 || p.x < -30 || p.x > maxW + 30) {
        p.x = Math.random() * maxW;
        p.y = -20 - Math.random() * 60;
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      const alpha = p.a * fade;
      if (p.tone === 2) {
        ctx.fillStyle = "rgba(255,216,96," + (alpha * 0.42).toFixed(2) + ")";
        ctx.beginPath();
        ctx.arc(0, 0, p.r * 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255,250,214," + alpha.toFixed(2) + ")";
        ctx.beginPath();
        ctx.arc(0, 0, p.r * 0.72, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.rotate(p.rot);
        const col = p.tone === 0
          ? "rgba(255,214,82," + (alpha * 0.90).toFixed(2) + ")"
          : "rgba(255,190,118," + (alpha * 0.86).toFixed(2) + ")";
        ctx.fillStyle = col;
        for (let k = 0; k < 5; k++) {
          ctx.save();
          ctx.rotate((Math.PI * 2 * k) / 5);
          ctx.beginPath();
          ctx.ellipse(0, -p.r * 0.68, p.r * 0.36, p.r * 0.74, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = "rgba(255,252,218," + Math.min(1, alpha * 1.05).toFixed(2) + ")";
        ctx.beginPath();
        ctx.arc(0, 0, p.r * 0.32, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawNightFireflies(nowMs, intensity) {
    if (!ctx || intensity <= 0.04) return;
    const drawCount = Math.max(4, Math.round(NIGHT_FF_COUNT * intensity));
    const maxW = vw || 1280;
    const maxH = vh || 720;
    for (let i = 0; i < drawCount; i++) {
      const f = nightFlies[i];
      f.x += f.vx + Math.sin(nowMs * 0.0014 + f.ph) * 0.34;
      f.y += f.vy + Math.cos(nowMs * 0.0011 + f.ph) * 0.22;
      if (f.x < -16) f.x = maxW + 14;
      if (f.x > maxW + 16) f.x = -14;
      if (f.y < -16) f.y = maxH + 14;
      if (f.y > maxH + 16) f.y = -14;
      const pulse = intensity * (0.28 + 0.72 * (0.5 + 0.5 * Math.sin(nowMs * 0.0038 + f.ph)));
      const outer = f.tone === 0 ? "rgba(182,255,140," : "rgba(255,224,126,";
      const core = f.tone === 0 ? "rgba(244,255,210," : "rgba(255,250,224,";
      ctx.fillStyle = outer + (pulse * 0.34).toFixed(2) + ")";
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r * 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = core + Math.min(0.95, pulse * 0.92).toFixed(2) + ")";
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r * 0.72, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function spawnFireworkBurst() {
    const cx = (0.14 + Math.random() * 0.72) * (vw || 1280);
    const cy = (0.10 + Math.random() * 0.36) * (vh || 720);
    const palette = [
      "255,214,92",
      "255,94,126",
      "72,240,188",
      "125,198,255",
      "255,148,56",
    ];
    const col = palette[Math.floor(Math.random() * palette.length)];
    const count = 22;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.18;
      const spd = 1.4 + Math.random() * 2.6;
      fwSparks.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 1.0,
        decay: 0.014 + Math.random() * 0.012,
        r: 1.8 + Math.random() * 1.8,
        col,
      });
    }
    if (fwSparks.length > 180) fwSparks.splice(0, fwSparks.length - 180);
  }

  function seedParticle(p, kind, randomY) {
    p.x = Math.random() * (vw || 1280);
    const rising = kind === "ember" || kind === "sacred_fire" || kind === "lotus" || kind === "fireworks" || kind === "dragon_mist" || kind === "divine_thunder" || kind === "primordial_chaos" || kind === "underworld_soul";
    p.y = randomY ? Math.random() * (vh || 720) : (rising ? (vh || 720) + 14 : -16);
    p.rot = Math.random() * Math.PI * 2;
    p.ph = Math.random() * Math.PI * 2;
    p.tone = Math.floor(Math.random() * 3);
    if (kind === "snow") {
      p.vx = -0.35 + Math.random() * 0.7;
      p.vy = 0.7 + Math.random() * 1.1;
      p.r = 1.6 + Math.random() * 2.2;
      p.a = 0.45 + Math.random() * 0.45;
      p.vr = 0.01;
    } else if (kind === "sword_qi") {
      p.x = randomY ? Math.random() * (vw || 1280) : (Math.random() * (vw || 1280) + 160);
      p.y = randomY ? Math.random() * (vh || 720) : -30;
      p.vx = -(2.4 + Math.random() * 2.2);
      p.vy = 1.7 + Math.random() * 1.6;
      p.r = 14 + Math.random() * 18;
      p.a = 0.36 + Math.random() * 0.42;
      p.vr = 0;
    } else if (kind === "dragon_mist") {
      p.vx = -0.3 + Math.random() * 0.6;
      p.vy = -(0.4 + Math.random() * 0.75);
      p.r = 2.6 + Math.random() * 4.0;
      p.a = 0.35 + Math.random() * 0.45;
      p.vr = 0.015;
    } else if (kind === "taiji_stars") {
      p.y = Math.random() * (vh || 720);
      p.vx = -0.35 + Math.random() * 0.7;
      p.vy = -0.35 + Math.random() * 0.7;
      p.r = 1.8 + Math.random() * 2.4;
      p.a = 0.45 + Math.random() * 0.48;
      p.vr = 0.025;
    } else if (kind === "divine_thunder") {
      p.vx = -0.4 + Math.random() * 0.8;
      p.vy = -(0.75 + Math.random() * 1.35);
      p.r = 2.2 + Math.random() * 2.8;
      p.a = 0.5 + Math.random() * 0.45;
      p.vr = 0.04;
    } else if (kind === "fireworks") {
      // Khổng Minh Sky Lanterns gently floating upward
      p.vx = -0.22 + Math.random() * 0.44;
      p.vy = -(0.45 + Math.random() * 0.75);
      p.r = 3.8 + Math.random() * 3.4;
      p.a = 0.55 + Math.random() * 0.38;
      p.vr = -0.008 + Math.random() * 0.016;
    } else if (kind === "sacred_fire" || kind === "ember") {
      p.vx = -0.55 + Math.random() * 1.1;
      p.vy = -(1.1 + Math.random() * 1.85);
      p.r = 1.8 + Math.random() * 2.6;
      p.a = 0.55 + Math.random() * 0.42;
      p.vr = 0.03;
    } else if (kind === "lotus") {
      p.vx = -0.3 + Math.random() * 0.6;
      p.vy = -(0.55 + Math.random() * 0.9);
      p.r = 2.4 + Math.random() * 2.4;
      p.a = 0.5 + Math.random() * 0.42;
      p.vr = 0.02;
    } else if (kind === "venom") {
      p.y = Math.random() * (vh || 720);
      p.vx = -0.45 + Math.random() * 0.9;
      p.vy = -0.45 + Math.random() * 0.7;
      p.r = 2.2 + Math.random() * 2.8;
      p.a = 0.38 + Math.random() * 0.5;
      p.vr = 0.035;
    } else if (kind === "firefly") {
      p.y = Math.random() * (vh || 720);
      p.vx = -0.35 + Math.random() * 0.7;
      p.vy = -0.3 + Math.random() * 0.6;
      p.r = 1.8 + Math.random() * 1.8;
      p.a = 0.35 + Math.random() * 0.55;
      p.vr = 0.03;
    } else if (kind === "cosmic_nebula") {
      p.y = randomY ? Math.random() * (vh || 720) : (p.tone === 2 ? -24 : Math.random() * (vh || 720));
      p.vx = p.tone === 2 ? -(3.2 + Math.random() * 2.6) : (-0.28 + Math.random() * 0.56);
      p.vy = p.tone === 2 ? (1.9 + Math.random() * 1.6) : (-0.25 + Math.random() * 0.5);
      p.r = p.tone === 2 ? (16 + Math.random() * 20) : (1.8 + Math.random() * 2.8);
      p.a = 0.48 + Math.random() * 0.46;
      p.vr = 0.022;
    } else if (kind === "primordial_chaos") {
      p.vx = -0.45 + Math.random() * 0.9;
      p.vy = -(0.65 + Math.random() * 1.25);
      p.r = 2.4 + Math.random() * 3.2;
      p.a = 0.52 + Math.random() * 0.42;
      p.vr = 0.032;
    } else if (kind === "underworld_soul") {
      p.vx = -0.4 + Math.random() * 0.8;
      p.vy = -(0.5 + Math.random() * 0.95);
      p.r = 2.2 + Math.random() * 3.0;
      p.a = 0.46 + Math.random() * 0.46;
      p.vr = 0.026;
    } else if (kind === "rose" || kind === "rose_storm") {
      p.vx = -1.1 + Math.random() * 1.4;
      p.vy = 1.15 + Math.random() * 1.65;
      p.r = 4.5 + Math.random() * 3.8;
      p.a = 0.72 + Math.random() * 0.26;
      p.vr = -0.045 + Math.random() * 0.09;
    } else {
      p.vx = -0.8 - Math.random() * 0.8;
      p.vy = 0.75 + Math.random() * 0.95;
      p.r = 3.2 + Math.random() * 2.4;
      p.a = 0.55 + Math.random() * 0.35;
      p.vr = -0.03 + Math.random() * 0.06;
    }
  }

  function triggerRoseRain(durationMs = 11000) {
    roseBurstUntil = performance.now() + durationMs;
    curKind = "rose_storm";
    for (let i = 0; i < MAX_P; i++) seedParticle(parts[i], "rose_storm", true);
  }

  function triggerFireworks(durationMs = 14000) {
    fireworkBurstUntil = performance.now() + durationMs;
    curKind = "fireworks";
    for (let i = 0; i < 26; i++) seedParticle(parts[i], "fireworks", true);
    spawnFireworkBurst();
    spawnFireworkBurst();
  }

  let curKind = "";
  function tickWeather(nowMs) {
    requestAnimationFrame(tickWeather);
    if (!ctx || document.visibilityState === "hidden") return;
    const dn = pushWebglGradeAndFx(nowMs, false);
    const cpuSoft = document.documentElement.classList.contains("cpu-soft");
    const reducedMotion = isReducedMotion();
    const pauseParticles = cpuSoft || reducedMotion;
    const kind = pauseParticles && nowMs >= roseBurstUntil && nowMs >= fireworkBurstUntil ? "off" : resolveWeatherKind(nowMs);
    const hud = uiRoot.querySelector(".hud");
    const hudActive = !!(hud && !hud.classList.contains("hidden"));
    const realmAtmo = hudActive && !pauseParticles ? resolveRealmAtmosphere() : { active: false, sceneId: currentSceneId(), tier: "off", mist: 0, stardust: 0 };
    if (!hudActive || pauseParticles) lastRealmAtmosphere = realmAtmo;
    const drawRealmOverlay = realmAtmo.active && (realmAtmo.mist > 0.04 || realmAtmo.stardust > 0.04);
    const drawTreasureRays = hudActive && !pauseParticles && nowMs < treasureRayUntil;
    const drawNightFlies = hudActive && !pauseParticles && gfxKey !== "orig" && dn.firefly > 0.04 && kind !== "rose_storm" && kind !== "firefly";
    const glRem = goldenLotusUntil - nowMs;
    const drawGoldenLotus = hudActive && !pauseParticles && glRem > 0;
    const glFade = drawGoldenLotus ? Math.min(1, glRem / 1400) : 0;
    if (kind === "off") {
      if (!drawNightFlies && !drawGoldenLotus && !drawRealmOverlay && !drawTreasureRays) {
        if (curKind !== "off") {
          ctx.clearRect(0, 0, vw, vh);
          curKind = "off";
        }
        return;
      }
      ctx.clearRect(0, 0, vw, vh);
      curKind = drawTreasureRays ? "treasure_rays" : (drawGoldenLotus ? "golden_lotus" : (drawRealmOverlay ? "realm_atmo" : "night_ff"));
      if (drawRealmOverlay) {
        drawAzureImmortalMist(nowMs, realmAtmo.mist);
        drawPrimordialStardust(nowMs, realmAtmo.stardust);
      }
      if (drawNightFlies) drawNightFireflies(nowMs, dn.firefly);
      if (drawGoldenLotus) drawGoldenLotusRain(nowMs, glFade);
      if (drawTreasureRays) drawGoldenTreasureRays(nowMs);
      return;
    }
    const dedicatedRealmMode = kind === "azure_mist" || kind === "primordial_stardust";
    if (kind !== curKind) {
      curKind = kind;
      if (!dedicatedRealmMode) {
        const limit = kind === "rose_storm" ? MAX_P : (kind === "fireworks" ? 24 : 38);
        for (let i = 0; i < limit; i++) seedParticle(parts[i], kind, true);
      }
    }
    const activeCount = dedicatedRealmMode ? 0 : (kind === "rose_storm" ? MAX_P : (kind === "rose" ? 48 : (kind === "fireworks" ? 24 : 38)));
    ctx.clearRect(0, 0, vw, vh);
    if (drawRealmOverlay) {
      drawAzureImmortalMist(nowMs, realmAtmo.mist);
      drawPrimordialStardust(nowMs, realmAtmo.stardust);
    }
    if (drawNightFlies) drawNightFireflies(nowMs, dn.firefly);
    if (drawGoldenLotus) drawGoldenLotusRain(nowMs, glFade);

    const showFwSparks = kind === "fireworks" || (nowMs < fireworkBurstUntil && nowMs < roseBurstUntil);
    if (showFwSparks) {
      if (nowMs >= nextFwLaunchAt) {
        nextFwLaunchAt = nowMs + 650 + Math.random() * 850;
        spawnFireworkBurst();
      }
      for (let s = fwSparks.length - 1; s >= 0; s--) {
        const sp = fwSparks[s];
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.vy += 0.032;
        sp.vx *= 0.985;
        sp.life -= sp.decay;
        if (sp.life <= 0) {
          fwSparks.splice(s, 1);
          continue;
        }
        ctx.fillStyle = "rgba(" + sp.col + "," + Math.max(0, sp.life).toFixed(2) + ")";
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r * (0.5 + 0.5 * sp.life), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (let i = 0; i < activeCount; i++) {
      const p = parts[i];
      p.x += p.vx + Math.sin(nowMs * 0.002 + p.ph) * (kind === "rose_storm" ? 0.85 : 0.35);
      p.y += p.vy;
      p.rot += p.vr;
      if (kind === "ember" || kind === "sacred_fire" || kind === "lotus" || kind === "fireworks" || kind === "dragon_mist" || kind === "divine_thunder" || kind === "primordial_chaos" || kind === "underworld_soul") {
        if (p.y < -18 || p.x < -24 || p.x > vw + 24) seedParticle(p, kind, false);
      } else if (kind === "cosmic_nebula") {
        if (p.tone === 2) {
          if (p.y > vh + 35 || p.x < -55) seedParticle(p, kind, false);
        } else {
          if (p.x < -20) p.x = vw + 15;
          if (p.x > vw + 20) p.x = -15;
          if (p.y < -20) p.y = vh + 15;
          if (p.y > vh + 20) p.y = -15;
        }
      } else if (kind === "sword_qi") {
        if (p.y > vh + 35 || p.x < -45) seedParticle(p, kind, false);
      } else if (kind === "firefly" || kind === "venom" || kind === "taiji_stars") {
        if (p.x < -20) p.x = vw + 15;
        if (p.x > vw + 20) p.x = -15;
        if (p.y < -20) p.y = vh + 15;
        if (p.y > vh + 20) p.y = -15;
      } else if (p.y > vh + 18 || p.x < -28 || p.x > vw + 28) {
        seedParticle(p, kind, false);
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      if (kind === "sword_qi") {
        ctx.rotate(Math.atan2(p.vy, p.vx));
        const grad = ctx.createLinearGradient(-p.r, 0, p.r, 0);
        grad.addColorStop(0, "rgba(180,235,255,0)");
        grad.addColorStop(0.65, p.tone === 0 ? "rgba(255,235,150," + p.a.toFixed(2) + ")" : "rgba(185,238,255," + p.a.toFixed(2) + ")");
        grad.addColorStop(1, "rgba(255,255,255,0.92)");
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.moveTo(-p.r, 0);
        ctx.lineTo(p.r, 0);
        ctx.stroke();
      } else if (kind === "dragon_mist") {
        const pulse = p.a * (0.55 + 0.45 * Math.sin(nowMs * 0.004 + p.ph));
        ctx.strokeStyle = "rgba(84,245,225," + (pulse * 0.7).toFixed(2) + ")";
        ctx.fillStyle = "rgba(165,255,244," + (pulse * 0.42).toFixed(2) + ")";
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(0, 0, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (kind === "taiji_stars") {
        const pulse = p.a * (0.5 + 0.5 * Math.sin(nowMs * 0.006 + p.ph));
        ctx.rotate(p.rot);
        ctx.fillStyle = p.tone % 2 === 0
          ? "rgba(255,222,120," + pulse.toFixed(2) + ")"
          : "rgba(110,220,255," + pulse.toFixed(2) + ")";
        ctx.beginPath();
        ctx.moveTo(0, -p.r * 1.3);
        ctx.lineTo(p.r * 0.45, -p.r * 0.45);
        ctx.lineTo(p.r * 1.3, 0);
        ctx.lineTo(p.r * 0.45, p.r * 0.45);
        ctx.lineTo(0, p.r * 1.3);
        ctx.lineTo(-p.r * 0.45, p.r * 0.45);
        ctx.lineTo(-p.r * 1.3, 0);
        ctx.lineTo(-p.r * 0.45, -p.r * 0.45);
        ctx.closePath();
        ctx.fill();
      } else if (kind === "divine_thunder") {
        const pulse = p.a * (0.6 + 0.4 * Math.sin(nowMs * 0.012 + p.ph));
        ctx.rotate(p.rot);
        ctx.fillStyle = p.tone === 0
          ? "rgba(255,216,96," + pulse.toFixed(2) + ")"
          : "rgba(186,128,255," + pulse.toFixed(2) + ")";
        ctx.beginPath();
        ctx.moveTo(-p.r * 0.4, -p.r * 1.2);
        ctx.lineTo(p.r * 0.5, -p.r * 0.15);
        ctx.lineTo(-p.r * 0.1, -p.r * 0.15);
        ctx.lineTo(p.r * 0.4, p.r * 1.2);
        ctx.lineTo(-p.r * 0.5, p.r * 0.15);
        ctx.lineTo(p.r * 0.1, p.r * 0.15);
        ctx.closePath();
        ctx.fill();
      } else if (kind === "rose" || kind === "rose_storm") {
        ctx.rotate(p.rot);
        const colors = [
          "rgba(235,38,82," + p.a.toFixed(2) + ")",
          "rgba(255,105,155," + p.a.toFixed(2) + ")",
          "rgba(255,205,112," + (p.a * 0.9).toFixed(2) + ")",
        ];
        ctx.fillStyle = colors[p.tone] || colors[0];
        ctx.beginPath();
        ctx.moveTo(0, -p.r * 0.8);
        ctx.bezierCurveTo(p.r, -p.r * 0.9, p.r * 1.05, p.r * 0.5, 0, p.r);
        ctx.bezierCurveTo(-p.r * 1.05, p.r * 0.5, -p.r, -p.r * 0.9, 0, -p.r * 0.8);
        ctx.fill();
      } else if (kind === "fireworks") {
        // Warm glowing Khổng Minh sky lantern
        const glow = p.a * (0.78 + 0.22 * Math.sin(nowMs * 0.005 + p.ph));
        ctx.rotate(p.rot * 0.25);
        ctx.fillStyle = "rgba(255,168,58," + (glow * 0.88).toFixed(2) + ")";
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(-p.r * 0.65, -p.r * 0.85, p.r * 1.3, p.r * 1.7, 2.5) : ctx.rect(-p.r * 0.65, -p.r * 0.85, p.r * 1.3, p.r * 1.7);
        ctx.fill();
        ctx.fillStyle = "rgba(255,244,185," + glow.toFixed(2) + ")";
        ctx.beginPath();
        ctx.arc(0, p.r * 0.25, p.r * 0.36, 0, Math.PI * 2);
        ctx.fill();
      } else if (kind === "sacred_fire") {
        const pulse = p.a * (0.68 + 0.32 * Math.sin(nowMs * 0.01 + p.ph));
        const fCols = [
          "rgba(255,96,28," + pulse.toFixed(2) + ")",
          "rgba(255,182,56," + pulse.toFixed(2) + ")",
          "rgba(255,58,36," + pulse.toFixed(2) + ")",
        ];
        ctx.fillStyle = fCols[p.tone] || fCols[0];
        ctx.beginPath();
        ctx.moveTo(0, -p.r * 1.45);
        ctx.quadraticCurveTo(p.r, 0, 0, p.r);
        ctx.quadraticCurveTo(-p.r, 0, 0, -p.r * 1.45);
        ctx.fill();
      } else if (kind === "venom") {
        const pulse = p.a * (0.5 + 0.5 * Math.sin(nowMs * 0.005 + p.ph));
        ctx.rotate(p.rot);
        ctx.fillStyle = p.tone === 0
          ? "rgba(52,238,178," + pulse.toFixed(2) + ")"
          : "rgba(148,255,216," + (pulse * 0.85).toFixed(2) + ")";
        ctx.beginPath();
        ctx.moveTo(0, -p.r);
        ctx.lineTo(p.r * 0.75, 0);
        ctx.lineTo(0, p.r);
        ctx.lineTo(-p.r * 0.75, 0);
        ctx.closePath();
        ctx.fill();
      } else if (kind === "lotus") {
        const pulse = p.a * (0.68 + 0.32 * Math.sin(nowMs * 0.006 + p.ph));
        ctx.rotate(p.rot);
        const petalCol = p.tone === 0
          ? "rgba(255,214,102," + (pulse * 0.88).toFixed(2) + ")"
          : "rgba(255,168,204," + (pulse * 0.86).toFixed(2) + ")";
        ctx.fillStyle = petalCol;
        for (let k = 0; k < 5; k++) {
          ctx.save();
          ctx.rotate((Math.PI * 2 * k) / 5);
          ctx.beginPath();
          ctx.ellipse(0, -p.r * 0.72, p.r * 0.42, p.r * 0.78, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = "rgba(255,248,196," + Math.min(1, pulse * 1.1).toFixed(2) + ")";
        ctx.beginPath();
        ctx.arc(0, 0, p.r * 0.34, 0, Math.PI * 2);
        ctx.fill();
      } else if (kind === "peach") {
        ctx.rotate(p.rot);
        ctx.fillStyle = "rgba(255,182,205," + p.a.toFixed(2) + ")";
        ctx.beginPath();
        ctx.ellipse(0, 0, p.r, p.r * 0.58, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (kind === "snow") {
        if (p.tone === 0 && p.r >= 2.3) {
          ctx.rotate(p.rot);
          ctx.strokeStyle = "rgba(235,248,255," + (p.a * 0.92).toFixed(2) + ")";
          ctx.lineWidth = 1.05;
          for (let k = 0; k < 3; k++) {
            const ang = (Math.PI * k) / 3;
            const dx = Math.cos(ang) * p.r * 1.35, dy = Math.sin(ang) * p.r * 1.35;
            ctx.beginPath();
            ctx.moveTo(-dx, -dy);
            ctx.lineTo(dx, dy);
            ctx.stroke();
          }
        } else {
          ctx.fillStyle = "rgba(240,248,255," + p.a.toFixed(2) + ")";
          ctx.beginPath();
          ctx.arc(0, 0, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (kind === "cosmic_nebula") {
        if (p.tone === 2) {
          ctx.rotate(Math.atan2(p.vy, p.vx));
          const grad = ctx.createLinearGradient(-p.r, 0, p.r, 0);
          grad.addColorStop(0, "rgba(120,195,255,0)");
          grad.addColorStop(0.6, "rgba(165,220,255," + (p.a * 0.85).toFixed(2) + ")");
          grad.addColorStop(1, "rgba(255,248,210,0.96)");
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.9;
          ctx.beginPath();
          ctx.moveTo(-p.r, 0);
          ctx.lineTo(p.r, 0);
          ctx.stroke();
        } else {
          const pulse = p.a * (0.45 + 0.55 * Math.sin(nowMs * 0.006 + p.ph));
          ctx.rotate(p.rot);
          ctx.fillStyle = p.tone === 0 ? "rgba(130,220,255," + pulse.toFixed(2) + ")" : "rgba(230,185,255," + pulse.toFixed(2) + ")";
          ctx.beginPath();
          ctx.moveTo(0, -p.r * 1.4);
          ctx.lineTo(p.r * 0.4, -p.r * 0.4);
          ctx.lineTo(p.r * 1.4, 0);
          ctx.lineTo(p.r * 0.4, p.r * 0.4);
          ctx.lineTo(0, p.r * 1.4);
          ctx.lineTo(-p.r * 0.4, p.r * 0.4);
          ctx.lineTo(-p.r * 1.4, 0);
          ctx.lineTo(-p.r * 0.4, -p.r * 0.4);
          ctx.closePath();
          ctx.fill();
        }
      } else if (kind === "primordial_chaos") {
        const pulse = p.a * (0.55 + 0.45 * Math.sin(nowMs * 0.007 + p.ph));
        ctx.rotate(p.rot);
        ctx.fillStyle = p.tone === 0 ? "rgba(255,215,92," + pulse.toFixed(2) + ")" : (p.tone === 1 ? "rgba(195,135,255," + pulse.toFixed(2) + ")" : "rgba(95,245,212," + pulse.toFixed(2) + ")");
        ctx.beginPath();
        ctx.moveTo(0, -p.r * 1.25);
        ctx.lineTo(p.r * 0.9, 0);
        ctx.lineTo(0, p.r * 1.25);
        ctx.lineTo(-p.r * 0.9, 0);
        ctx.closePath();
        ctx.fill();
      } else if (kind === "underworld_soul") {
        const pulse = p.a * (0.55 + 0.45 * Math.sin(nowMs * 0.006 + p.ph));
        const rgb = p.tone === 0 ? "64,245,215" : "245,56,88";
        ctx.fillStyle = "rgba(" + rgb + "," + (pulse * 0.32).toFixed(2) + ")";
        ctx.beginPath();
        ctx.ellipse(-p.vx * 2.2, -p.vy * 3.4, p.r * 0.72, p.r * 1.9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(" + rgb + "," + pulse.toFixed(2) + ")";
        ctx.beginPath();
        ctx.arc(0, 0, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255,252,240," + (pulse * 0.85).toFixed(2) + ")";
        ctx.beginPath();
        ctx.arc(0, 0, p.r * 0.42, 0, Math.PI * 2);
        ctx.fill();
      } else if (kind === "ember") {
        const pulse = p.a * (0.65 + 0.35 * Math.sin(nowMs * 0.008 + p.ph));
        ctx.fillStyle = "rgba(255,112,28," + (pulse * 0.36).toFixed(2) + ")";
        ctx.beginPath();
        ctx.ellipse(-p.vx * 1.8, -p.vy * 2.6, p.r * 0.65, p.r * 1.65, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255,186,64," + pulse.toFixed(2) + ")";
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
    if (drawTreasureRays) drawGoldenTreasureRays(nowMs);
  }
  requestAnimationFrame(tickWeather);

  function sendCmd(cmd) {
    if (vl.socket && typeof vl.socket.send === "function") {
      vl.socket.send(4, (w) => w.u8(1).str(cmd));
    }
  }

  function emitNpcFunc(funcId, fallbackCmd) {
    if (vl.bus && typeof vl.bus.emit === "function") {
      const ev = { func: funcId, npcId: 0, handled: false };
      vl.bus.emit("npc:function", ev);
      if (ev.handled) return;
    }
    if (fallbackCmd) sendCmd(fallbackCmd);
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

  function openResetAttrWindow() {
    if (vl.bus && typeof vl.bus.emit === "function") {
      vl.bus.emit("attr:reset-open");
    }
  }

  function openBagLockWindow() {
    if (vl.bus && typeof vl.bus.emit === "function") {
      vl.bus.emit("bagpass:open");
    }
  }

  // Interactive Visual Wardrobe Modal (4 Tabs: Áo Cẩm Y, Thần Binh, Đeo Lưng, Linh Châu 360°)
  const wModal = document.createElement("div");
  wModal.className = "vl-wardrobe-modal hidden";
  let activeWTab = 0;
  const wmHead = document.createElement("div");
  wmHead.className = "vl-wm-head";
  const wmTitle = document.createElement("div");
  wmTitle.className = "vl-wm-title";
  wmTitle.textContent = "👑 Tủ Ngoại Trang Cẩm Y & Linh Châu 360°";
  const wmClose = document.createElement("button");
  wmClose.type = "button";
  wmClose.className = "vl-wm-close";
  wmClose.textContent = "✕";
  wmClose.addEventListener("click", () => wModal.classList.add("hidden"));
  wmHead.append(wmTitle, wmClose);

  const wmTabs = document.createElement("div");
  wmTabs.className = "vl-wm-tabs";
  const wmGrid = document.createElement("div");
  wmGrid.className = "vl-wm-grid";
  const wmFoot = document.createElement("div");
  wmFoot.className = "vl-wm-foot";

  function renderWardrobeModal() {
    wmTabs.replaceChildren();
    WARDROBE_CATS.forEach((cat, idx) => {
      const tb = document.createElement("button");
      tb.type = "button";
      tb.className = "vl-wm-tab" + (idx === activeWTab ? " is-on" : "");
      tb.textContent = cat.label;
      tb.addEventListener("click", () => { activeWTab = idx; renderWardrobeModal(); });
      wmTabs.appendChild(tb);
    });
    wmGrid.replaceChildren();
    const curCat = WARDROBE_CATS[activeWTab] || WARDROBE_CATS[0];
    for (const item of curCat.items) {
      const card = document.createElement("div");
      card.className = "vl-wm-card";
      const top = document.createElement("div");
      top.className = "vl-wm-cname";
      top.textContent = item.icon + " " + item.name;
      const meta = document.createElement("div");
      meta.className = "vl-wm-cmeta";
      const tag = document.createElement("span");
      tag.className = "vl-wm-tag";
      tag.textContent = item.req;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "vl-wm-wear";
      btn.textContent = item.actionLabel || (item.cmd ? "Kích Hoạt" : (item.idx === 0 ? "Mặc Định" : "Khoác Ngay"));
      btn.addEventListener("click", () => sendCmd(item.cmd || ("/ngoaitrang " + curCat.key + " " + item.idx)));
      meta.append(tag, btn);
      card.append(top, meta);
      wmGrid.appendChild(card);
    }
  }

  const randBtn = document.createElement("button");
  randBtn.type = "button";
  randBtn.className = "vl-studio-btn";
  randBtn.style.padding = "0 10px";
  randBtn.textContent = "🎲 Phối Ngẫu Nhiên Cực Phẩm";
  randBtn.addEventListener("click", () => sendCmd("/ngoaitrang ngau"));

  const resetWBtn = document.createElement("button");
  resetWBtn.type = "button";
  resetWBtn.className = "vl-studio-btn";
  resetWBtn.style.padding = "0 10px";
  resetWBtn.textContent = "↺ Về Trang Bị Gốc";
  resetWBtn.addEventListener("click", () => sendCmd("/ngoaitrang macdinh"));

  wmFoot.append(randBtn, resetWBtn);
  wModal.append(wmHead, wmTabs, wmGrid, wmFoot);
  uiRoot.appendChild(wModal);
  renderWardrobeModal();

  function toggleWardrobeModal(tabIdx) {
    if (typeof tabIdx === "number") {
      activeWTab = tabIdx;
      wModal.classList.remove("hidden");
      renderWardrobeModal();
      return;
    }
    wModal.classList.toggle("hidden");
    if (!wModal.classList.contains("hidden")) renderWardrobeModal();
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
  const casBtns = new Map();
  const weatherBtns = new Map();
  const zoomBtns = new Map();
  let mmSizeBtn = null;
  let mmZoomReadout = null;
  let mmExpandBtn = null;
  let mmCompassBtn = null;
  let mmCompassMiniBtn = null;

  function makeSec(title, badgeText) {
    const sec = document.createElement("div");
    sec.className = "vl-studio-sec";
    const lbl = document.createElement("div");
    lbl.className = "vl-studio-lbl";
    const tSpan = document.createElement("span");
    tSpan.textContent = title;
    lbl.appendChild(tSpan);
    if (badgeText) {
      const bSpan = document.createElement("span");
      bSpan.className = "vl-studio-badge";
      bSpan.textContent = badgeText;
      lbl.appendChild(bSpan);
    }
    sec.appendChild(lbl);
    panel.appendChild(sec);
    return sec;
  }

  const s0 = makeSec("Tầm Nhìn Bản Đồ Rộng & Minimap", "Alt+Lăn Chuột");
  const g0 = document.createElement("div");
  g0.className = "vl-studio-grid3";
  for (const zp of CAM_PRESETS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "vl-studio-btn";
    b.textContent = zp.label;
    b.addEventListener("click", () => applyCamZoom(zp.val));
    zoomBtns.set(zp.val, b);
    g0.appendChild(b);
  }
  mmSizeBtn = document.createElement("button");
  mmSizeBtn.type = "button";
  mmSizeBtn.className = "vl-studio-btn";
  mmSizeBtn.textContent = "⤢ Minimap To";
  mmSizeBtn.addEventListener("click", () => applyMinimapLarge(!mmLarge));
  g0.appendChild(mmSizeBtn);
  mmCompassBtn = document.createElement("button");
  mmCompassBtn.type = "button";
  mmCompassBtn.className = "vl-studio-btn vl-studio-btn-wide";
  mmCompassBtn.textContent = "🧭 Hào Quang Chân & La Bàn BOSS Radar";
  mmCompassBtn.addEventListener("click", () => applyMinimapCompass(!mmCompass));
  g0.appendChild(mmCompassBtn);
  s0.appendChild(g0);

  const s1 = makeSec("Shader WebGL2 Ultra-HD", "GPU GLSL");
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

  const s1b = makeSec("Độ Sắc Nét CAS & Đèn HDR", "FidelityFX");
  const g1b = document.createElement("div");
  g1b.className = "vl-studio-grid3";
  for (const cp of CAS_PRESETS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "vl-studio-btn";
    b.textContent = cp.label;
    b.addEventListener("click", () => applyCasHdr(cp.key));
    casBtns.set(cp.key, b);
    g1b.appendChild(b);
  }
  s1b.appendChild(g1b);

  const s1c = makeSec("Chu Kỳ Ngày / Đêm Động", "Tự Động");
  dnBadgeEl = s1c.querySelector(".vl-studio-badge");
  const g1c = document.createElement("div");
  g1c.className = "vl-studio-grid3";
  for (const dm of DAY_NIGHT_MODES) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "vl-studio-btn";
    b.textContent = dm.label;
    b.addEventListener("click", () => applyDayNight(dm.key));
    dnBtns.set(dm.key, b);
    g1c.appendChild(b);
  }
  s1c.appendChild(g1c);

  const s1d = makeSec("Lọc Màu Cảnh Sắc Giang Hồ", "Mặc Định");
  cfBadgeEl = s1d.querySelector(".vl-studio-badge");
  const g1d = document.createElement("div");
  g1d.className = "vl-cf-seg";
  if (typeof g1d.setAttribute === "function") g1d.setAttribute("role", "radiogroup");
  for (const cf of COLOR_FILTER_PRESETS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "vl-cf-seg-btn";
    b.dataset.cf = cf.key;
    if (typeof b.setAttribute === "function") {
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", cf.key === colorFilterKey ? "true" : "false");
    }
    const dot = document.createElement("span");
    dot.className = "vl-cf-dot";
    dot.style.background = cf.swatch;
    dot.style.color = cf.swatch;
    const txt = document.createElement("span");
    txt.textContent = cf.label;
    b.append(dot, txt);
    b.addEventListener("click", () => applyColorFilter(cf.key));
    cfBtns.set(cf.key, b);
    g1d.appendChild(b);
  }
  s1d.appendChild(g1d);

  const s2 = makeSec("Thời Tiết Động & Mưa Hoa");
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

  const s3 = makeSec("Tủ Ngoại Trang & Tiện Ích Nhanh");
  const g3 = document.createElement("div");
  g3.className = "vl-studio-grid";
  const fastLvBtn = document.createElement("button");
  fastLvBtn.type = "button";
  fastLvBtn.className = "vl-studio-btn vl-studio-btn-wide";
  fastLvBtn.textContent = "🚀 Bay Tới Bãi Quái Lên Cấp Nhanh Nhất (/lencap)";
  fastLvBtn.addEventListener("click", () => sendCmd("/lencap bay"));
  g3.appendChild(fastLvBtn);
  const openMapBtn = document.createElement("button");
  openMapBtn.type = "button";
  openMapBtn.className = "vl-studio-btn vl-studio-btn-wide";
  openMapBtn.textContent = "🌌 26 Map Mới: Tam Giới · 33 Thiên · Vũ Trụ · Hồng Hoang";
  openMapBtn.addEventListener("click", () => toggleWardrobeModal(5));
  g3.appendChild(openMapBtn);
  const openWBtn = document.createElement("button");
  openWBtn.type = "button";
  openWBtn.className = "vl-studio-btn vl-studio-btn-wide";
  openWBtn.textContent = "👑 Tủ Ngoại Trang & Hào Quang 6 Phái";
  openWBtn.addEventListener("click", () => toggleWardrobeModal(0));
  g3.appendChild(openWBtn);
  const openSectBtn = document.createElement("button");
  openSectBtn.type = "button";
  openSectBtn.className = "vl-studio-btn vl-studio-btn-wide";
  openSectBtn.textContent = "☯️ Đổi Môn Phái (6 Phái: Bạch Đà & Minh Giáo)";
  openSectBtn.addEventListener("click", () => toggleWardrobeModal(4));
  g3.appendChild(openSectBtn);
  [
    ["✨ Hào Quang Phái", () => sendCmd("/haoquang phai")],
    ["🎆 Bắn Pháo Hoa", () => triggerFireworks(14000)],
    ["💎 Hợp & Khảm Đá", () => emitNpcFunc(19)],
    ["⚒️ Ghép Đồ & Hộp KN", () => emitNpcFunc(5)],
    ["🔥 Cường Hóa Rèn", () => emitNpcFunc(6)],
    ["📿 Xá Lợi Hộ Phù", () => emitNpcFunc(20)],
    ["🧘 Tẩy Điểm TN", openResetAttrWindow],
    ["✏️ Đổi Tên NV", () => emitNpcFunc(1007)],
    ["🔒 Khóa Rương", openBagLockWindow],
    ["🌸 Thử Mưa Hoa", () => triggerRoseRain(9000)],
    ["🪷 Mưa Kim Liên", () => triggerEpicMoment("breakthrough", "✨ KIM LIÊN KHAI HOA", "Hiệu ứng Đột Phá Cảnh Giới & Phi Thăng 60fps", 9500)],
    ["🌟 Tia Hoàng Kim", () => triggerTreasureRays("divine_weapon", "Thần Binh Hồng Hoang Xuất Thế", { force: true, durationMs: 4200 })],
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
    ["🏺 Sưu Tầm Đồ Cổ", () => emitNpcFunc(17, "/doco")],
    ["🔥 Chuyển Sinh", () => sendCmd("/chuyensinh")],
    ["🌌 Phi Thăng", () => sendCmd("/phithang")],
    ["🎯 Truy Nã Ngày", () => sendCmd("/truyna")],
    ["⚔ Cửu Trùng 20 Tầng", () => sendCmd("/thiluyen")],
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
    for (const [k, b] of casBtns) b.classList.toggle("is-on", k === casKey);
    for (const [k, b] of dnBtns) b.classList.toggle("is-on", k === dayNightMode);
    for (const [k, b] of cfBtns) {
      const on = k === colorFilterKey;
      b.classList.toggle("is-on", on);
      if (typeof b.setAttribute === "function") b.setAttribute("aria-checked", on ? "true" : "false");
    }
    for (const [k, b] of weatherBtns) b.classList.toggle("is-on", k === weatherMode);
    for (const [z, b] of zoomBtns) b.classList.toggle("is-on", Math.abs(z - camZoom) < 0.03);
    if (mmSizeBtn) mmSizeBtn.classList.toggle("is-on", mmLarge);
    if (mmCompassBtn) mmCompassBtn.classList.toggle("is-on", mmCompass);
    if (mmZoomReadout) mmZoomReadout.textContent = "🔍" + Math.round(camZoom * 100) + "%";
    if (mmExpandBtn) mmExpandBtn.classList.toggle("is-on", mmLarge);
    if (mmCompassMiniBtn) mmCompassMiniBtn.classList.toggle("is-on", mmCompass);
  }

  function ensureMinimapTools() {
    const mmPanel = uiRoot.querySelector(".minimap-panel");
    if (!mmPanel || mmPanel.querySelector(".vl-mm-tools")) return;
    const bar = document.createElement("div");
    bar.className = "vl-mm-tools";
    const bOut = document.createElement("button");
    bOut.type = "button";
    bOut.className = "vl-mm-tbtn";
    bOut.textContent = "−";
    bOut.title = "Mở rộng tầm nhìn bản đồ (nhìn xa & nhiều hơn)";
    bOut.addEventListener("click", () => applyCamZoom(camZoom - 0.1));
    mmZoomReadout = document.createElement("button");
    mmZoomReadout.type = "button";
    mmZoomReadout.className = "vl-mm-tbtn";
    mmZoomReadout.title = "Đổi nhanh chế độ Tầm Nhìn Camera (hoặc giữ Alt + Lăn Chuột)";
    mmZoomReadout.addEventListener("click", () => {
      const idx = CAM_PRESETS.findIndex((p) => Math.abs(p.val - camZoom) < 0.04);
      const next = CAM_PRESETS[(idx + 1) % CAM_PRESETS.length];
      applyCamZoom(next.val);
    });
    const bIn = document.createElement("button");
    bIn.type = "button";
    bIn.className = "vl-mm-tbtn";
    bIn.textContent = "+";
    bIn.title = "Thu gần tầm nhìn camera";
    bIn.addEventListener("click", () => applyCamZoom(camZoom + 0.1));
    mmExpandBtn = document.createElement("button");
    mmExpandBtn.type = "button";
    mmExpandBtn.className = "vl-mm-tbtn";
    mmExpandBtn.textContent = "⤢";
    mmExpandBtn.title = "Phóng to / Thu gọn Minimap Radar góc phải";
    mmExpandBtn.addEventListener("click", () => applyMinimapLarge(!mmLarge));
    mmCompassMiniBtn = document.createElement("button");
    mmCompassMiniBtn.type = "button";
    mmCompassMiniBtn.className = "vl-mm-tbtn";
    mmCompassMiniBtn.textContent = "🧭";
    mmCompassMiniBtn.title = "Bật / Tắt Hào Quang Chân Nhân Vật & La Bàn BOSS trên Minimap Radar";
    mmCompassMiniBtn.addEventListener("click", () => applyMinimapCompass(!mmCompass));
    bar.append(bOut, mmZoomReadout, bIn, mmExpandBtn, mmCompassMiniBtn);
    mmPanel.appendChild(bar);
    syncButtons();
  }

  wrap.append(pill, panel);
  uiRoot.appendChild(wrap);

  // 6-Sect HUD Emblem Badge under top-left character portrait
  const sectHud = document.createElement("div");
  sectHud.className = "vl-sect-hud hidden";
  const sectChip = document.createElement("button");
  sectChip.type = "button";
  sectChip.className = "vl-sect-chip";
  sectChip.title = "Mở bảng 6 Môn Phái & Đổi Phái";
  sectChip.addEventListener("click", () => toggleWardrobeModal(4));
  const sectAuraBtn = document.createElement("button");
  sectAuraBtn.type = "button";
  sectAuraBtn.className = "vl-sect-aura-btn";
  sectAuraBtn.textContent = "✨ Hào Quang";
  sectAuraBtn.title = "Bật Hào Quang Bản Mệnh Môn Phái";
  sectAuraBtn.addEventListener("click", () => sendCmd("/haoquang phai"));
  const fastTrainChip = document.createElement("button");
  fastTrainChip.type = "button";
  fastTrainChip.className = "vl-sect-aura-btn";
  fastTrainChip.textContent = "🚀 Cày Cấp";
  fastTrainChip.title = "Bay thẳng tới Bãi Quái Siêu EXP phù hợp cấp độ nhất";
  fastTrainChip.addEventListener("click", () => sendCmd("/lencap bay"));
  sectHud.append(sectChip, sectAuraBtn, fastTrainChip);
  uiRoot.appendChild(sectHud);

  // Cinematic Wuxia Map Entry Scroll Banner
  const mapScroll = document.createElement("div");
  mapScroll.className = "vl-map-scroll";
  const msTitle = document.createElement("div");
  msTitle.className = "vl-ms-title";
  const msMeta = document.createElement("div");
  msMeta.className = "vl-ms-meta";
  const msSub = document.createElement("div");
  msSub.className = "vl-ms-sub";
  mapScroll.append(msTitle, msMeta, msSub);
  uiRoot.appendChild(mapScroll);

  let lastAnnouncedMap = "";
  let mapScrollTimer = 0;
  function syncMapAtmosphere() {
    const raw = currentSceneName();
    if (!raw || raw === lastAnnouncedMap) return;
    lastAnnouncedMap = raw;
    const mv = matchMapVisual(raw);
    atmoEl.style.background = mv && mv.atmo ? mv.atmo : "none";
    if (gfxKey === "map") applyGfx("map");
    if (mv) {
      msTitle.textContent = mv.icon + " " + mv.title + " " + mv.icon;
      msMeta.textContent = mv.meta;
      msSub.textContent = mv.sub;
      mapScroll.classList.add("is-show");
      if (mapScrollTimer) clearTimeout(mapScrollTimer);
      mapScrollTimer = setTimeout(() => mapScroll.classList.remove("is-show"), 4400);
    } else {
      mapScroll.classList.remove("is-show");
    }
  }

  function syncSectBadge(partyHint) {
    const p = SECT_META[partyHint] ? partyHint : detectSelfParty();
    const changed = p !== currentParty;
    currentParty = p;
    const sm = SECT_META[p] || SECT_META[1];
    sectChip.dataset.p = String(p);
    sectChip.textContent = sm.icon + " " + sm.name + " · " + sm.weapon;
    if (changed && gfxKey === "sect") applyGfx("sect");
  }

  // Live World Event & Golden Boss Top HUD Banner
  const evBanner = document.createElement("div");
  evBanner.className = "vl-event-banner hidden";
  const evTag = document.createElement("span");
  evTag.className = "vl-ev-tag";
  const evText = document.createElement("span");
  evText.className = "vl-ev-text";
  evText.style.cursor = "pointer";
  evText.title = "Click bay ngay tới tọa độ sự kiện";
  evText.addEventListener("click", () => sendCmd("/sukien tp"));
  const evJoinBtn = document.createElement("button");
  evJoinBtn.type = "button";
  evJoinBtn.className = "vl-ev-act";
  evJoinBtn.textContent = "⚡ Tham Chiến";
  evJoinBtn.addEventListener("click", () => sendCmd("/sukien tp"));
  const evFwBtn = document.createElement("button");
  evFwBtn.type = "button";
  evFwBtn.className = "vl-ev-act";
  evFwBtn.textContent = "🎆";
  evFwBtn.title = "Bắn Pháo Hoa & Đèn Trời Lễ Hội";
  evFwBtn.addEventListener("click", () => triggerFireworks(14000));
  const evMiniBtn = document.createElement("button");
  evMiniBtn.type = "button";
  evMiniBtn.className = "vl-ev-mini";
  evMiniBtn.textContent = "–";
  evMiniBtn.title = "Thu gọn / Mở rộng thanh Sự Kiện";
  let evCollapsed = false;
  evMiniBtn.addEventListener("click", () => {
    evCollapsed = !evCollapsed;
    evText.style.display = evCollapsed ? "none" : "";
    evFwBtn.style.display = evCollapsed ? "none" : "";
    evMiniBtn.textContent = evCollapsed ? "+" : "–";
  });
  evBanner.append(evTag, evText, evJoinBtn, evFwBtn, evMiniBtn);
  uiRoot.appendChild(evBanner);

  // Epic HUD Golden Aura Shockwave & Proclamation Ribbon (Golden Boss / Breakthrough / Ascension)
  const epicAura = document.createElement("div");
  epicAura.id = "vl-epic-aura";
  const epicRibbon = document.createElement("div");
  epicRibbon.className = "vl-epic-ribbon";
  const erTitle = document.createElement("div");
  erTitle.className = "vl-er-title";
  const erSub = document.createElement("div");
  erSub.className = "vl-er-sub";
  epicRibbon.append(erTitle, erSub);
  const treasureToast = document.createElement("div");
  treasureToast.className = "vl-treasure-toast";
  uiRoot.append(epicAura, epicRibbon, treasureToast);

  let treasureToastTimer = 0;
  const TREASURE_ITEM_IDS = new Set([
    9221, 9222,
    912104, 912105, 912106,
    912201, 912202, 912203,
    912301,
    912401, 912402, 912403,
    912504, 912505, 912506,
    912601,
    912701, 912703,
  ]);

  function classifyTreasureItem(itemId, quality, name, position) {
    const id = Number(itemId) || 0;
    const q = Number(quality) || 0;
    const nm = String(name || "");
    if ((id >= 101811 && id <= 101863) || (Number(position) === 1 && (q >= 5 || /Thần Binh|Hồng Hoang|Tiên Thiên|Thái Cổ/i.test(nm)))) {
      return "divine_weapon";
    }
    if (TREASURE_ITEM_IDS.has(id) || (id >= 6701 && id <= 6899) || q >= 5 || /Rương Phong Ấn|Rương Cổ Vật|Rương Thần|Tinh Hồn Thần Binh|Đúc Hồn Thạch|Thần Thiết Tinh Luyện/i.test(nm)) {
      return "treasure";
    }
    return "";
  }

  function triggerTreasureRays(tier, label, opts) {
    const options = opts || {};
    const nowMs = performance.now();
    if (!options.force && nowMs - lastTreasureRayAt < 850) return false;
    lastTreasureRayAt = nowMs;
    const isDivine = tier === "divine_weapon";
    const dur = Math.max(1800, Math.min(9000, Number(options.durationMs) || (isDivine ? 4200 : 3400)));
    treasureRayTier = isDivine ? "divine_weapon" : "treasure";
    treasureRayLabel = String(label || (isDivine ? "Thần Binh Xuất Thế" : "Khai Quật Kho Báu Hoàng Kim")).trim();
    treasureRayStart = nowMs;
    treasureRayUntil = nowMs + dur;
    treasureRayCount++;
    resetTreasureSparks((vw || 1280) * 0.5, (vh || 720) * 0.54, isDivine);

    treasureToast.textContent = (isDivine ? "⚔️ Thần binh kim quang: " : "✨ Bảo vật hoàng kim: ") + treasureRayLabel;
    treasureToast.classList.toggle("is-divine", isDivine);
    treasureToast.classList.add("is-show");
    if (treasureToastTimer) clearTimeout(treasureToastTimer);
    treasureToastTimer = setTimeout(() => treasureToast.classList.remove("is-show"), Math.min(3400, dur));
    return true;
  }

  let bagWatcherBound = false;
  function bindBagLootWatcher() {
    if (bagWatcherBound) return;
    const itemsApi = vl.game && vl.game.items;
    if (!itemsApi || typeof itemsApi.onChange !== "function") return;
    bagWatcherBound = true;
    itemsApi.onChange((changeKind, list) => {
      if (changeKind !== "added" || !Array.isArray(list)) return;
      let bestTier = "";
      let bestName = "";
      for (let i = 0; i < list.length; i++) {
        const it = list[i];
        if (!it) continue;
        const def = itemsApi.store && typeof itemsApi.store.def === "function" ? itemsApi.store.def(it.id) : null;
        const nm = (def && def.name) || it.name || "";
        const q = Math.max(Number(it.quality) || 0, Number(def && def.quality) || 0);
        const pos = def && def.position;
        const tier = classifyTreasureItem(it.id, q, nm, pos);
        if (tier === "divine_weapon") {
          bestTier = "divine_weapon";
          bestName = nm || "Thần Binh Hồng Hoang";
          break;
        }
        if (tier && !bestTier) {
          bestTier = tier;
          bestName = nm || "Kho Báu Hoàng Kim";
        }
      }
      if (bestTier) triggerTreasureRays(bestTier, bestName);
    });
  }

  let epicAuraTimer = 0;
  let epicRibbonTimer = 0;
  let epicShakeTimer = 0;
  let lastEpicAt = 0;
  let lastEpicKind = "";
  let lastEpicState = { kind: "", title: "", sub: "", at: 0, count: 0 };

  function triggerEpicMoment(kind, title, sub, durationMs) {
    const k = kind === "boss" ? "boss" : "breakthrough";
    const nowMs = performance.now();
    if (lastEpicKind === k && nowMs - lastEpicAt < 2500) return false;
    lastEpicAt = nowMs;
    lastEpicKind = k;
    const dur = Math.max(4500, Math.min(20000, Number(durationMs) || (k === "boss" ? 9500 : 10500)));
    lastEpicState = { kind: k, title: String(title || ""), sub: String(sub || ""), at: nowMs, count: (lastEpicState.count || 0) + 1 };

    const cpuSoft = document.documentElement.classList.contains("cpu-soft");
    goldenLotusUntil = nowMs + dur;
    resetGoldenLotusPool();

    erTitle.textContent = lastEpicState.title || (k === "boss" ? "🔥 BOSS HOÀNG KIM GIÁNG THẾ" : "✨ ĐỘT PHÁ CẢNH GIỚI");
    erSub.textContent = lastEpicState.sub;
    epicRibbon.classList.toggle("is-boss", k === "boss");
    epicRibbon.classList.add("is-show");
    if (epicRibbonTimer) clearTimeout(epicRibbonTimer);
    epicRibbonTimer = setTimeout(() => epicRibbon.classList.remove("is-show"), Math.min(6200, dur));

    if (!cpuSoft) {
      epicAura.classList.remove("is-boss", "is-break");
      void epicAura.offsetWidth;
      epicAura.classList.add(k === "boss" ? "is-boss" : "is-break");
      if (epicAuraTimer) clearTimeout(epicAuraTimer);
      epicAuraTimer = setTimeout(() => epicAura.classList.remove("is-boss", "is-break"), 4600);

      gameCanvas.classList.remove("vl-shake-active");
      void gameCanvas.offsetWidth;
      gameCanvas.classList.add("vl-shake-active");
      if (epicShakeTimer) clearTimeout(epicShakeTimer);
      epicShakeTimer = setTimeout(() => gameCanvas.classList.remove("vl-shake-active"), 580);
    }
    return true;
  }

  let lastSpectacleSeq = 0;
  let hasLiveEventData = false;
  let hasInitBossSnapshot = false;
  const seenGoldenBossIds = new Set();
  async function pollLiveEvent() {
    if (document.visibilityState === "hidden") return;
    const hud = uiRoot.querySelector(".hud");
    if (!hud || hud.classList.contains("hidden")) return;
    try {
      const res = await fetch("/api/live-event", { cache: "no-store" });
      if (!res.ok) return;
      const d = await res.json();
      if (!d || !d.ok) return;
      if (d.spectacleSeq && lastSpectacleSeq > 0 && d.spectacleSeq !== lastSpectacleSeq) {
        const fxDur = Math.max(5000, Math.min(60000, Number(d.spectacleDurationMs) || 13000));
        const fxKind = d.spectacleKind || "fireworks";
        if (fxKind === "rose_rain") {
          triggerRoseRain(fxDur);
        } else if (fxKind === "festival") {
          triggerRoseRain(fxDur);
          triggerFireworks(fxDur);
        } else {
          triggerFireworks(fxDur);
        }
      }
      if (d.spectacleSeq) lastSpectacleSeq = d.spectacleSeq;
      const ev = d.activeEvent;
      const bosses = d.goldenBosses || [];
      liveEventKey = ev ? ev.key : "";
      window.__vlcmRadarIntel = { activeEvent: ev || null, goldenBosses: bosses, updatedAt: Date.now() };
      if (typeof window.__vlcmRedrawMinimap === "function") window.__vlcmRedrawMinimap();
      if (!hasInitBossSnapshot) {
        for (const b of bosses) if (b && b.id !== undefined) seenGoldenBossIds.add(b.id);
        hasInitBossSnapshot = true;
      } else {
        let freshBoss = null;
        for (const b of bosses) {
          if (b && b.id !== undefined && !seenGoldenBossIds.has(b.id)) {
            seenGoldenBossIds.add(b.id);
            if (!freshBoss) freshBoss = b;
          }
        }
        if (freshBoss) {
          triggerEpicMoment(
            "boss",
            "🔥 BOSS HOÀNG KIM GIÁNG THẾ",
            freshBoss.name + " · " + (freshBoss.map || "#" + freshBoss.sceneId) + " (" + freshBoss.x + ":" + freshBoss.y + ")",
            9500,
          );
        }
      }
      if (ev) {
        hasLiveEventData = true;
        const mins = Math.max(1, Math.ceil((ev.secondsLeft || 0) / 60));
        const bonus = ev.expBonus ? " · +" + Math.round(ev.expBonus * 100) + "% EXP" : "";
        const coord = Number.isFinite(ev.primaryX) && Number.isFinite(ev.primaryY)
          ? " (" + ev.primaryX + ":" + ev.primaryY + ")"
          : "";
        evTag.textContent = "🎆 " + (ev.badge || "SỰ KIỆN");
        evText.textContent = ev.name + " [" + (ev.primaryMap || "Giang Hồ") + coord + "]" + bonus + " · " + mins + "p";
        evJoinBtn.title = "Click bay ngay tới " + (ev.primaryMap || "sự kiện") + coord;
        evBanner.classList.remove("hidden");
      } else if (bosses.length > 0) {
        hasLiveEventData = true;
        const b0 = bosses[0];
        const bCoord = " (" + b0.x + ":" + b0.y + ")";
        evTag.textContent = "🔥 BOSS HOÀNG KIM (" + bosses.length + ")";
        evText.textContent = b0.name + " tại " + (b0.map || "#" + b0.sceneId) + bCoord;
        evJoinBtn.title = "Click bay ngay tới BOSS " + (b0.map || "") + bCoord;
        evBanner.classList.remove("hidden");
      } else {
        hasLiveEventData = false;
        evBanner.classList.add("hidden");
      }
    } catch {}
  }

  applyGfx(gfxKey);
  if (vl.game && vl.game.self && (vl.game.self.id || vl.game.self.name)) {
    switchPlayerGfxProfile(vl.game.self.id || vl.game.self.name);
  }
  window.__vlcmDayNight = {
    getMode: () => dayNightMode,
    setMode: applyDayNight,
    getState: () => lastDnState,
  };
  window.__vlcmColorFilter = {
    getPreset: () => colorFilterKey,
    setPreset: (key, opts) => applyColorFilter(key, opts),
    getPresets: () => COLOR_FILTER_PRESETS.map((p) => ({ key: p.key, label: p.label, swatch: p.swatch })),
    getPlayerId: () => detectPlayerStoreKey(),
    switchPlayer: (pid) => switchPlayerGfxProfile(pid),
    getLastUniforms: () => ({ grade: lastPushedGrade.slice(), fx: lastPushedFx.slice() }),
  };
  window.__vlcmEpicFx = {
    trigger: triggerEpicMoment,
    getState: () => lastEpicState,
  };
  window.__vlcmRadarCompass = {
    isEnabled: () => mmCompass,
    setEnabled: applyMinimapCompass,
    getState: () => window.__vlcmLastRadarState || null,
    getIntel: () => window.__vlcmRadarIntel || null,
  };
  window.__vlcmRealmTreasureFx = {
    getSceneId: () => currentSceneId(),
    setSceneId: (id) => { activeSceneId = Number(id) || 0; return resolveRealmAtmosphere(); },
    getRealmState: () => resolveRealmAtmosphere(),
    triggerTreasureRays: (tier, label, opts) => triggerTreasureRays(tier, label, opts),
    classifyItem: classifyTreasureItem,
    getTreasureState: () => ({
      active: performance.now() < treasureRayUntil,
      tier: treasureRayTier,
      label: treasureRayLabel,
      start: treasureRayStart,
      until: treasureRayUntil,
      count: treasureRayCount,
    }),
  };

  // Only reveal the Studio pill & Sect HUD once the in-game HUD is active
  const checkHud = () => {
    bindBagLootWatcher();
    const hud = uiRoot.querySelector(".hud");
    const active = !!(hud && !hud.classList.contains("hidden"));
    wrap.classList.toggle("hidden", !active);
    sectHud.classList.toggle("hidden", !active);
    if (!active) {
      wModal.classList.add("hidden");
      evBanner.classList.add("hidden");
      mapScroll.classList.remove("is-show");
      epicAura.classList.remove("is-boss", "is-break");
      epicRibbon.classList.remove("is-show");
      treasureToast.classList.remove("is-show");
      atmoEl.style.background = "none";
      dnTintEl.style.background = "none";
      dnTintEl.style.opacity = "0";
      lastDnTintKey = "none";
    } else {
      syncSectBadge();
      syncMapAtmosphere();
      ensureMinimapTools();
      if (hasLiveEventData) evBanner.classList.remove("hidden");
      pushWebglGradeAndFx(performance.now(), true);
      if (window.__vlcmGlRenderer) {
        applyCamZoom(camZoom);
      }
    }
  };
  checkHud();
  if (vl.bus && typeof vl.bus.on === "function") {
    vl.bus.on("scene:enter", (sc) => {
      const nextId = Number((sc && sc.id) || sc || 0);
      if (nextId > 0) activeSceneId = nextId;
      lastAnnouncedMap = "";
      setTimeout(syncMapAtmosphere, 120);
      checkHud();
      pollLiveEvent();
    });
    vl.bus.on("self:info", (info) => {
      if (info && info.party) syncSectBadge(Number(info.party));
      const pid = (info && (info.id || info.name)) || (vl.game && vl.game.self && (vl.game.self.id || vl.game.self.name));
      if (pid && String(pid) !== activePlayerId) switchPlayerGfxProfile(pid);
      checkHud();
      pollLiveEvent();
    });
    // Automatic full-screen Rose Petal Rain whenever flowers are sent or received!
    vl.bus.on("social:flower", () => triggerRoseRain(12000));
    vl.bus.on("item:rare-drop", (ev) => {
      const nm = (ev && ev.name) || "";
      const q = Number(ev && ev.quality) || 0;
      const tier = classifyTreasureItem(0, q, nm, /Thần Binh|Kiếm|Đao|Côn|Hoàn|Thích|Phiến/i.test(nm) ? 1 : 0);
      if (tier) triggerTreasureRays(tier, nm || "Bảo Vật Xuất Hiện");
    });
    let lastKnownLv = 0;
    vl.bus.on("attr:info", (info) => {
      const lv = Number(info && info.level) || 0;
      if (lv > 0 && lastKnownLv > 0 && lv > lastKnownLv) {
        triggerEpicMoment("breakthrough", "✨ THĂNG CẤP ĐỘT PHÁ", "Chúc mừng đại hiệp đột phá lên Cấp " + lv + "!", 8500);
      }
      if (lv > lastKnownLv) lastKnownLv = lv;
    });
    vl.bus.on("notice", (msg) => {
      const txt = typeof msg === "string" ? msg : String((msg && msg.text) || "");
      if (!txt) return;
      if (/BOSS Hoàng Kim Giáng Thế|BOSS Thế Giới.*xuất hiện/i.test(txt)) {
        triggerEpicMoment("boss", "🔥 BOSS HOÀNG KIM GIÁNG THẾ", txt.replace(/【[^】]*】/g, "").trim(), 9500);
      } else if (/Đột Phá|Phi Thăng|Chuyển Sinh.*thành công|Cảnh Giới.*thăng/i.test(txt)) {
        triggerEpicMoment("breakthrough", "✨ ĐỘT PHÁ CẢNH GIỚI · PHI THĂNG", txt.replace(/【[^】]*】/g, "").trim(), 10500);
      } else if (/Thần Binh Xuất Thế|Rương Thần Binh|Thăng Bậc.*Thành Công|Đúc Hồn.*Thành Công|rước về Thần Binh|đoạt được 【/i.test(txt)) {
        triggerTreasureRays("divine_weapon", txt.replace(/【[^】]*】/g, "").trim().slice(0, 72));
      } else if (/Khai Quật|Kho Báu Cổ|Rương Cổ Vật Hoàng Kim|Rương Phong Ấn Hoàng Kim|Rương Thần Vật Hiệp Nghĩa|Rương Thần Khí Cửu Trùng|Đổi Thần Vật Thành Công/i.test(txt)) {
        triggerTreasureRays("treasure", txt.replace(/【[^】]*】/g, "").trim().slice(0, 72));
      }
    });
  }
  setInterval(() => {
    if (!mmCompass || document.visibilityState === "hidden") return;
    if (document.documentElement.classList.contains("cpu-soft")) return;
    const mmPanel = uiRoot.querySelector(".minimap-panel");
    if (!mmPanel || mmPanel.classList.contains("hidden") || mmPanel.classList.contains("is-collapsed")) return;
    if (typeof window.__vlcmRedrawMinimap === "function") window.__vlcmRedrawMinimap();
  }, 800);
  setInterval(checkHud, 1500);
  setInterval(pollLiveEvent, 12000);
  setTimeout(pollLiveEvent, 1800);
})();`;

const GLSL_FRAG_GRADE = [
  'if (u_fx.x > 0.005 && s.a > 0.65) {',
  '  vec2 casStep = clamp(duv * 0.68, vec2(0.00015), vec2(0.008));',
  '  vec3 nN = vlSample(v_texIdx, uv + vec2(0.0, -casStep.y)).rgb;',
  '  vec3 nS = vlSample(v_texIdx, uv + vec2(0.0,  casStep.y)).rgb;',
  '  vec3 nW = vlSample(v_texIdx, uv + vec2(-casStep.x, 0.0)).rgb;',
  '  vec3 nE = vlSample(v_texIdx, uv + vec2( casStep.x, 0.0)).rgb;',
  '  vec3 mnRGB = min(s.rgb, min(min(nN, nS), min(nW, nE)));',
  '  vec3 mxRGB = max(s.rgb, max(max(nN, nS), max(nW, nE)));',
  '  vec3 amp = clamp(min(mnRGB, max(vec3(s.a) - mxRGB, vec3(0.0))) / max(mxRGB, vec3(1e-4)), 0.0, 1.0);',
  '  vec3 wCas = -sqrt(amp) * (0.11 + 0.16 * u_fx.x);',
  '  s.rgb = clamp((s.rgb + (nN + nS + nW + nE) * wCas) / (1.0 + 4.0 * wCas), mnRGB, mxRGB);',
  '}',
  'float a = s.a * v_color.a;',
  'vec3 col = s.rgb * v_color.rgb;',
  'if (a > 0.0001) {',
  '  vec3 norm = clamp(col / a, 0.0, 1.0);',
  '  float luma = dot(norm, vec3(0.2126, 0.7152, 0.0722));',
  '  norm = mix(vec3(luma), norm, u_grade.y);',
  '  norm = clamp((norm - 0.5) * u_grade.x + 0.5, 0.0, 1.0);',
  '  if (u_fx.y > 0.005) {',
  '    vec3 filmic = norm * norm * (3.0 - 2.0 * norm);',
  '    norm = mix(norm, filmic, u_fx.y * 0.28);',
  '  }',
  '  norm *= u_grade.z;',
  '  float hi = smoothstep(0.52, 0.96, luma);',
  '  vec3 tint = u_grade.w >= 0.0 ? vec3(1.06, 0.97, 0.84) : vec3(0.86, 0.95, 1.10);',
  '  norm = mix(norm, norm * tint, abs(u_grade.w) * 0.42) + hi * (abs(u_grade.w) * 0.075 + u_fx.y * 0.055) * tint;',
  '  if (u_fx.w > 0.5) {',
  '    if (u_fx.w < 1.5) {',
  '      norm = mix(norm, norm * vec3(0.88, 1.07, 0.99), 0.34) + hi * vec3(0.01, 0.05, 0.035);',
  '    } else if (u_fx.w < 2.5) {',
  '      norm = mix(norm, norm * vec3(1.10, 0.99, 0.82), 0.36) + hi * vec3(0.055, 0.038, 0.008);',
  '    } else if (u_fx.w < 3.5) {',
  '      vec3 inkPaper = mix(vec3(luma * 0.94, luma * 0.97, luma * 1.01), norm, 0.32);',
  '      norm = clamp((inkPaper - 0.48) * 1.08 + 0.49, 0.0, 1.0);',
  '    } else {',
  '      norm = mix(norm, norm * vec3(1.05, 0.99, 0.89) + vec3(0.018, 0.012, 0.0), 0.32);',
  '    }',
  '  }',
  '  if (u_fx.z > 0.005 && u_res.x > 1.0) {',
  '    vec2 scr = gl_FragCoord.xy / u_res - vec2(0.5, 0.48);',
  '    float r2 = dot(scr * vec2(1.12, 1.0), scr * vec2(1.12, 1.0));',
  '    float torch = 1.0 + u_fx.z * (0.068 * exp(-r2 * 5.2) - 0.20 * smoothstep(0.18, 0.70, r2));',
  '    norm *= torch;',
  '  }',
  '  col = clamp(norm, 0.0, 1.0) * a;',
  '}',
  'fragColor = vec4(col, a);',
].join('\\n');

// Each entry: { id, file: BUILD + '<chunk>.js', find: "<exact text>", replace: "<text>", variant? }.
const MINIMAP_RADAR_HELPERS = [
  'function __vlcmDrawRadarUnder(b, E, A, $, P, S, O, ei, ap, aq, sx, sy, au, av, p) {',
  '  if (typeof window > "u" || window.__vlcmMmCompass === false || S < 0) return null;',
  '  const cpuSoft = typeof document < "u" && document.documentElement && document.documentElement.classList.contains("cpu-soft");',
  '  const sc = window.vlcm && window.vlcm.scene;',
  '  const main = sc && sc.main;',
  '  let walkDest = null;',
  '  if (main && Array.isArray(main.path) && main.path.length >= 4) {',
  '    const dtx = main.path[main.path.length - 2], dty = main.path[main.path.length - 1];',
  '    const wDist = Math.round(Math.hypot(dtx - S, dty - O));',
  '    if (wDist >= 3) {',
  '      const dpx = (dtx + 0.5) * p * ap - au, dpy = (dty + 0.5) * p * aq - av;',
  '      walkDest = { tx: dtx, ty: dty, px: dpx, py: dpy, dist: wDist, kind: "walk" };',
  '      b.save();',
  '      b.strokeStyle = "rgba(70, 225, 178, 0.72)";',
  '      b.lineWidth = 1.25;',
  '      if (typeof b.setLineDash === "function") b.setLineDash([3, 3]);',
  '      b.beginPath();',
  '      b.moveTo(sx, sy);',
  '      b.lineTo(Math.max(4, Math.min(E - 4, dpx)), Math.max(4, Math.min(A - 4, dpy)));',
  '      b.stroke();',
  '      if (dpx >= 4 && dpx <= E - 4 && dpy >= 4 && dpy <= A - 4) {',
  '        if (typeof b.setLineDash === "function") b.setLineDash([]);',
  '        b.fillStyle = "#46e1b2";',
  '        b.beginPath();',
  '        b.arc(dpx, dpy, 2.4, 0, Math.PI * 2);',
  '        b.fill();',
  '      }',
  '      b.restore();',
  '    }',
  '  }',
  '  const bigMap = $ >= 200 || P >= 200;',
  '  const nowMs = typeof performance < "u" ? performance.now() : 0;',
  '  const pulse = cpuSoft ? 0.5 : 0.5 + 0.5 * Math.sin(nowMs * 0.0042);',
  '  b.save();',
  '  b.translate(sx, sy);',
  '  if (!cpuSoft) {',
  '    b.strokeStyle = "rgba(255, 218, 112, " + (0.28 + pulse * 0.24).toFixed(2) + ")";',
  '    b.lineWidth = 1.35;',
  '    b.beginPath();',
  '    b.arc(0, 0, (bigMap ? 7.6 : 6.6) + pulse * 2.1, 0, Math.PI * 2);',
  '    b.stroke();',
  '  }',
  '  b.strokeStyle = "rgba(70, 225, 178, 0.9)";',
  '  b.lineWidth = 1.2;',
  '  b.beginPath();',
  '  b.arc(0, 0, bigMap ? 5.6 : 4.8, 0, Math.PI * 2);',
  '  b.stroke();',
  '  b.rotate(ei);',
  '  const coneR = bigMap ? 16.5 : 13.5;',
  '  if (!cpuSoft) {',
  '    b.fillStyle = "rgba(70, 225, 178, 0.20)";',
  '    b.beginPath();',
  '    b.moveTo(0, 0);',
  '    b.arc(0, 0, coneR, -Math.PI / 2 - 0.36, -Math.PI / 2 + 0.36);',
  '    b.closePath();',
  '    b.fill();',
  '  }',
  '  b.fillStyle = "#ffe596";',
  '  b.strokeStyle = "#1c1004";',
  '  b.lineWidth = 0.9;',
  '  b.beginPath();',
  '  b.moveTo(0, -(coneR - 0.5));',
  '  b.lineTo(-2.8, -(coneR - 5.2));',
  '  b.lineTo(2.8, -(coneR - 5.2));',
  '  b.closePath();',
  '  b.fill();',
  '  b.stroke();',
  '  b.restore();',
  '  return walkDest;',
  '}',
  'function __vlcmDrawRadarOver(b, E, A, $, P, S, O, ei, ii, ap, aq, sx, sy, au, av, p, walkDest) {',
  '  if (typeof window > "u" || window.__vlcmMmCompass === false || S < 0) {',
  '    if (typeof window < "u") window.__vlcmLastRadarState = null;',
  '    return;',
  '  }',
  '  const cpuSoft = typeof document < "u" && document.documentElement && document.documentElement.classList.contains("cpu-soft");',
  '  const sc = window.vlcm && window.vlcm.scene;',
  '  const ri = window.__vlcmRadarIntel;',
  '  const targets = [];',
  '  const addTarget = (tx, ty, kind) => {',
  '    if (!Number.isFinite(tx) || !Number.isFinite(ty)) return;',
  '    for (let i = 0; i < targets.length; i++) {',
  '      if (Math.abs(targets[i].tx - tx) <= 4 && Math.abs(targets[i].ty - ty) <= 4) return;',
  '    }',
  '    if (targets.length < 10) targets.push({ tx, ty, kind });',
  '  };',
  '  if (ri) {',
  '    const gbs = ri.goldenBosses || [];',
  '    for (let i = 0; i < gbs.length; i++) {',
  '      const gb = gbs[i];',
  '      if (gb && Number(gb.sceneId) === ii) addTarget(Number(gb.x), Number(gb.y), "boss");',
  '    }',
  '    const ev = ri.activeEvent;',
  '    if (ev && Number(ev.primaryScene) === ii && Number.isFinite(ev.primaryX) && Number.isFinite(ev.primaryY)) {',
  '      addTarget(Number(ev.primaryX), Number(ev.primaryY), "event");',
  '    }',
  '  }',
  '  if (sc && Array.isArray(sc.list)) {',
  '    for (let i = 0; i < sc.list.length; i++) {',
  '      const c = sc.list[i];',
  '      if (!c || c.kind !== 3 || c.dead || (Number.isFinite(c.hp) && c.hp <= 0)) continue;',
  '      if (c.mobType > 0 || c.maxHp >= 1200000 || /【|BOSS|Vương|Đế|Tôn|Tổ|Thánh|Thần Thú|Bảo Rương/i.test(c.name || "")) {',
  '        addTarget(c.tx, c.ty, "boss");',
  '      }',
  '    }',
  '  }',
  '  const locked = sc && sc.target && !sc.target.dead && !(Number.isFinite(sc.target.hp) && sc.target.hp <= 0) ? sc.target : null;',
  '  if (locked && Number.isFinite(locked.tx) && Number.isFinite(locked.ty)) {',
  '    const lpx = (locked.tx + 0.5) * p * ap - au, lpy = (locked.ty + 0.5) * p * aq - av;',
  '    if (lpx >= 4 && lpx <= E - 4 && lpy >= 4 && lpy <= A - 4) {',
  '      b.save();',
  '      b.strokeStyle = "#56f2ff";',
  '      b.lineWidth = 1.3;',
  '      b.beginPath();',
  '      b.arc(lpx, lpy, 5.2, 0, Math.PI * 2);',
  '      b.stroke();',
  '      b.restore();',
  '    }',
  '  }',
  '  let nearest = null;',
  '  for (let i = 0; i < targets.length; i++) {',
  '    const t = targets[i];',
  '    const px = (t.tx + 0.5) * p * ap - au, py = (t.ty + 0.5) * p * aq - av;',
  '    const dist = Math.round(Math.hypot(t.tx - S, t.ty - O));',
  '    const inBox = px >= 6 && px <= E - 6 && py >= 6 && py <= A - 6;',
  '    t.px = px; t.py = py; t.dist = dist; t.inBox = inBox;',
  '    if (!nearest || dist < nearest.dist) nearest = t;',
  '    if (inBox) {',
  '      b.save();',
  '      b.translate(px, py);',
  '      if (!cpuSoft) {',
  '        b.strokeStyle = t.kind === "boss" ? "rgba(255, 76, 52, 0.52)" : "rgba(255, 196, 72, 0.52)";',
  '        b.lineWidth = 1.1;',
  '        b.beginPath();',
  '        b.arc(0, 0, 5.8, 0, Math.PI * 2);',
  '        b.stroke();',
  '      }',
  '      b.rotate(Math.PI / 4);',
  '      b.fillStyle = t.kind === "boss" ? "#ff422e" : "#ffaa2b";',
  '      b.strokeStyle = "#fff1ad";',
  '      b.lineWidth = 1.0;',
  '      b.fillRect(-2.7, -2.7, 5.4, 5.4);',
  '      b.strokeRect(-2.7, -2.7, 5.4, 5.4);',
  '      b.restore();',
  '    }',
  '  }',
  '  let primary = nearest;',
  '  if (!primary && walkDest && walkDest.dist >= 14) {',
  '    primary = { tx: walkDest.tx, ty: walkDest.ty, px: walkDest.px, py: walkDest.py, dist: walkDest.dist, kind: "walk", inBox: walkDest.px >= 6 && walkDest.px <= E - 6 && walkDest.py >= 6 && walkDest.py <= A - 6 };',
  '  }',
  '  let compassInfo = null;',
  '  if (primary && (!primary.inBox || (($ >= 200 || P >= 200) && primary.dist >= 16))) {',
  '    const vx = primary.px - sx, vy = primary.py - sy;',
  '    const vlen = Math.hypot(vx, vy);',
  '    if (vlen > 1) {',
  '      const ang = Math.atan2(vy, vx);',
  '      const pad = 8;',
  '      let ex = primary.px, ey = primary.py;',
  '      if (!primary.inBox) {',
  '        const ux = vx / vlen, uy = vy / vlen;',
  '        const txHit = ux > 1e-4 ? (E - pad - sx) / ux : ux < -1e-4 ? (pad - sx) / ux : 1e9;',
  '        const tyHit = uy > 1e-4 ? (A - pad - sy) / uy : uy < -1e-4 ? (pad - sy) / uy : 1e9;',
  '        const tHit = Math.max(0, Math.min(txHit, tyHit));',
  '        ex = Math.max(pad, Math.min(E - pad, sx + ux * tHit));',
  '        ey = Math.max(pad, Math.min(A - pad, sy + uy * tHit));',
  '      }',
  '      b.save();',
  '      b.translate(ex, ey);',
  '      b.rotate(ang);',
  '      b.fillStyle = primary.kind === "boss" ? "#ff4d36" : primary.kind === "event" ? "#ffae2b" : "#46e1b2";',
  '      b.strokeStyle = "#fff3ba";',
  '      b.lineWidth = 1.0;',
  '      b.beginPath();',
  '      b.moveTo(5.2, 0);',
  '      b.lineTo(-3.6, -3.4);',
  '      b.lineTo(-1.8, 0);',
  '      b.lineTo(-3.6, 3.4);',
  '      b.closePath();',
  '      b.fill();',
  '      b.stroke();',
  '      b.restore();',
  '      if (typeof b.fillText === "function") {',
  '        const lbl = primary.dist + "m";',
  '        const lx = Math.max(15, Math.min(E - 15, ex - (vx / vlen) * 11));',
  '        const ly = Math.max(10, Math.min(A - 6, ey - (vy / vlen) * 10 + 3));',
  '        b.save();',
  '        b.font = "bold 8.5px system-ui, sans-serif";',
  '        b.textAlign = "center";',
  '        b.lineWidth = 2.2;',
  '        b.strokeStyle = "rgba(12, 8, 4, 0.92)";',
  '        b.fillStyle = primary.kind === "walk" ? "#a6ffdf" : "#ffe89e";',
  '        if (typeof b.strokeText === "function") b.strokeText(lbl, lx, ly);',
  '        b.fillText(lbl, lx, ly);',
  '        b.restore();',
  '      }',
  '      compassInfo = { tx: primary.tx, ty: primary.ty, kind: primary.kind, dist: primary.dist, offRadar: !primary.inBox, edgeX: Math.round(ex * 10) / 10, edgeY: Math.round(ey * 10) / 10, angleRad: ang };',
  '    }',
  '  }',
  '  window.__vlcmLastRadarState = {',
  '    sceneId: ii, mapW: $, mapH: P, tx: S, ty: O, headingRad: ei, sx, sy,',
  '    bossCount: targets.length, compass: compassInfo,',
  '  };',
  '}',
].join('\n');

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
    replace: '(this.maxDpr = 3), (this._grade = [1, 1, 1, 0]), (this._fx = [0.72, 0.34, 0.24, 0]), (typeof window < "u" && (window.__vlcmGlRenderer = this)),' },
  { id: 'webgl2-glsl-sampler-loop', file: BUILD + 'chunk-ORW3IGBX.js', variant: 'readable',
    find: '((d += h + " (v_texIdx == " + g + ") s = texture(u_tex[" + g + "], uv);\\n"),',
    replace: '((d += h + " (idx == " + g + ") return texture(u_tex[" + g + "], p);\\n"),' },
  { id: 'webgl2-glsl-shader', file: BUILD + 'chunk-ORW3IGBX.js', variant: 'readable',
    find: '"];\\nflat in int  v_texIdx;',
    replace: '"];\\nuniform vec4 u_grade;\\nuniform vec4 u_fx;\\nuniform vec2 u_res;\\nflat in int  v_texIdx;' },
  { id: 'webgl2-glsl-sampler-fn', file: BUILD + 'chunk-ORW3IGBX.js', variant: 'readable',
    find: 'out vec4 fragColor;\\nvoid main() {',
    replace: 'out vec4 fragColor;\\nvec4 vlSample(int idx, vec2 p) {\\n" + d + "    return vec4(0.0);\\n}\\nvoid main() {' },
  { id: 'webgl2-glsl-grade', file: BUILD + 'chunk-ORW3IGBX.js', variant: 'readable',
    find: 'vec4 s = vec4(0.0);\\n" +\n    d +\n    "\\nfragColor = vec4(s.rgb * v_color.rgb, s.a * v_color.a);\\n}\\n"',
    replace: `vec4 s = vlSample(v_texIdx, uv);\\n${GLSL_FRAG_GRADE}\\n}\\n"` },
  { id: 'webgl2-glsl-uniform', file: BUILD + 'chunk-ORW3IGBX.js', variant: 'readable',
    find: 'this._uScale = c.getUniformLocation(this._prog, "u_scale");',
    replace: '(this._uScale = c.getUniformLocation(this._prog, "u_scale")), (this._uGrade = c.getUniformLocation(this._prog, "u_grade")), (this._uFx = c.getUniformLocation(this._prog, "u_fx")), (this._uRes = c.getUniformLocation(this._prog, "u_res"));' },
  { id: 'webgl2-glsl-bind', file: BUILD + 'chunk-ORW3IGBX.js', variant: 'readable',
    find: '(g.uniform2f(this._uScale, 2 / (h / this.dpr), 2 / (i / this.dpr)),',
    replace: '(this._uGrade !== null && g.uniform4fv(this._uGrade, this._grade || [1, 1, 1, 0]), this._uFx !== null && g.uniform4fv(this._uFx, this._fx || [0.72, 0.34, 0.24, 0]), this._uRes !== null && g.uniform2f(this._uRes, h, i), g.uniform2f(this._uScale, 2 / (h / this.dpr), 2 / (i / this.dpr)),' },
  { id: 'webgl2-glsl-api', file: BUILD + 'chunk-ORW3IGBX.js', variant: 'readable',
    find: '  ["setCamera"](c, d) {\n    ((this._camX = c), (this._camY = d));\n  }',
    replace: '  ["setCamera"](c, d) {\n    ((this._camX = Math.round(c)), (this._camY = Math.round(d)));\n  }\n  ["setGrade"](c, d, f, g) {\n    this._grade = [c, d, f, g];\n  }\n  ["setFx"](c, d, f, g = 0) {\n    this._fx = [c, d, f, g];\n  }' },
  { id: 'hud-hd-css', file: 'v/7c1bebf98598/css/game.css',
    find: '.hud-exp>.hud-bar-num{display:none}',
    replace: '.hud-exp>.hud-bar-num{display:none}' + STUDIO_CSS },
  { id: 'hd-graphics-studio', file: BUILD + 'main.js', variant: 'readable',
    find: 'akc.info("boot", "client sẵn sàng"));',
    replace: 'akc.info("boot", "client sẵn sàng"));' + STUDIO_JS },
  // --- 6 Sects Expansion: Bạch Đà (party 5, Nữ) & Minh Giáo (party 6, Nam) ---
  { id: 'sect-login-defs', file: BUILD + 'chunk-DIDV7LM4.js', variant: 'readable',
    find: '    { id: 3, key: "gumu", name: "Cổ Mộ", headSet: 3, effect: 15, wenzi: { x: 304, y: 100 } },\n    { id: 4, key: "taohua", name: "Đào Hoa", headSet: 3, effect: 15, wenzi: { x: 304, y: 100 } },\n  ];',
    replace: '    { id: 3, key: "gumu", name: "Cổ Mộ", headSet: 3, effect: 15, wenzi: { x: 304, y: 100 } },\n    { id: 4, key: "taohua", name: "Đào Hoa", headSet: 3, effect: 15, wenzi: { x: 304, y: 100 } },\n    { id: 5, key: "baituoshan", name: "Bạch Đà", headSet: 3, effect: 15, wenzi: { x: 304, y: 100 } },\n    { id: 6, key: "mingjiao", name: "Minh Giáo", headSet: 1, effect: 15, wenzi: { x: 304, y: 100 } },\n  ];' },
  { id: 'sect-login-preview', file: BUILD + 'chunk-DIDV7LM4.js', variant: 'readable',
    find: 'function K(a3) {\n  return a2("/res/ui/xingxiang_" + a3 + ".png");\n}\nfunction W(a3) {\n  return a2("/res/ui/wenzi_" + a3 + ".png");\n}\nfunction Y(a3, a4) {\n  return a0("res/data/mc/denglu2/" + a3 + ".swf", a4 * 2 + 1);\n}',
    replace: 'function K(a3) {\n  return a2("/res/ui/xingxiang_" + a3 + ".png");\n}\nfunction W(a3) {\n  return a2("/res/ui/wenzi_" + a3 + ".png");\n}\nfunction Y(a3, a4) {\n  let fk = a3 === "baituoshan" ? "taohua" : a3 === "mingjiao" ? "quanzhen" : a3;\n  return a0("res/data/mc/denglu2/" + fk + ".swf", a4 * 2 + 1);\n}' },
  { id: 'sect-login-classic-rows', file: BUILD + 'chunk-DIDV7LM4.js', variant: 'readable',
    find: 'list: { x: 700, y: 39, rowH: 70, w: 260, h: 66 },',
    replace: 'list: { x: 700, y: 34, rowH: 58, w: 260, h: 56 },' },
  { id: 'sect-create-order', file: BUILD + 'm-nhan-vat-6SJG7PT3.js', variant: 'readable',
    find: 'var Z = ["shaolin", "quanzhen", "taohua", "gumu"],',
    replace: 'var Z = ["shaolin", "gumu", "quanzhen", "taohua", "mingjiao", "baituoshan"],' },
  { id: 'sect-create-grid', file: BUILD + 'm-nhan-vat-6SJG7PT3.js', variant: 'readable',
    find: '      (l("mv-tieu-phai", 928.5, 77, 251, 40, ac),\n        (this.dong = Z.map((af, ag) => {\n          let ah = a6.find((ak) => ak.key === af),\n            ai = J(924, 127 + ag * 76, ac),\n            aj = R(af, 924, 127 + ag * 76, ac, !1);\n          return (\n            aj.setAttribute("role", "button"),\n            aj.setAttribute("aria-label", ah.name),\n            aj.addEventListener("click", () => this.chonPhai(ah)),\n            { phai: ah, e: aj, g: ai }\n          );\n        })),',
    replace: '      (l("mv-tieu-phai", 928.5, 77, 251, 40, ac),\n        S("mv-dau", "♂ Tam Phái Nam", 842, 117, 204, ac),\n        S("mv-dau", "♀ Tam Phái Nữ", 1062, 117, 204, ac),\n        (this.dong = Z.map((af, ag) => {\n          let ah = a6.find((ak) => ak.key === af),\n            px = 842 + (ag % 2) * 220,\n            py = 148 + Math.floor(ag / 2) * 78,\n            ai = i(J(px, py, ac), { x: px - 2, y: py - 2, w: 208, h: 56 }),\n            aj = n(l("mv-phai mv-phai--" + af, px, py, 204, 52, ac), 204, 52);\n          return (\n            aj.setAttribute("role", "button"),\n            aj.setAttribute("aria-label", ah.name),\n            aj.addEventListener("click", () => this.chonPhai(ah)),\n            { phai: ah, e: aj, g: ai }\n          );\n        })),' },
  { id: 'sect-create-css', file: 'v/7c1bebf98598/css/m/nhan-vat.css',
    find: '.mv-phai--gumu.is-chon{background-image:var(--mk-i-nv-ps-gumu)}',
    replace: '.mv-phai--gumu.is-chon{background-image:var(--mk-i-nv-ps-gumu)}' +
      '.mv-phai--baituoshan{background-image:url("/cdn/art/program526/skin/loginui.tse/ui.login.role.baituoshan.up.png");background-size:100% 100%}' +
      '.mv-phai--baituoshan.is-chon,.mv-phai--baituoshan:hover{background-image:url("/cdn/art/program526/skin/loginui.tse/ui.login.role.baituoshan.over.png");background-size:100% 100%}' +
      '.mv-phai--mingjiao{background-image:url("/cdn/art/program526/skin/loginui.tse/ui.login.role.mingjiao.up.png");background-size:100% 100%}' +
      '.mv-phai--mingjiao.is-chon,.mv-phai--mingjiao:hover{background-image:url("/cdn/art/program526/skin/loginui.tse/ui.login.role.mingjiao.over.png");background-size:100% 100%}' +
      '.lg-fig-body{transition:filter .25s ease}.lg-fig-effect{transition:filter .25s ease}' +
      '.lg-fig-body[data-sect="shaolin"]{filter:drop-shadow(0 0 18px rgba(255,196,64,.55))}' +
      '.lg-fig-body[data-sect="quanzhen"]{filter:drop-shadow(0 0 18px rgba(96,215,255,.55))}' +
      '.lg-fig-body[data-sect="gumu"]{filter:drop-shadow(0 0 18px rgba(185,225,255,.62))}' +
      '.lg-fig-body[data-sect="taohua"]{filter:drop-shadow(0 0 18px rgba(255,128,178,.58))}' +
      '.lg-fig-body[data-sect="baituoshan"]{filter:hue-rotate(128deg) saturate(1.32) brightness(1.04) drop-shadow(0 0 22px rgba(52,235,178,.75))}' +
      '.lg-fig-effect[data-sect="baituoshan"]{filter:hue-rotate(135deg) saturate(1.5) brightness(1.1)}' +
      '.lg-fig-body[data-sect="mingjiao"]{filter:hue-rotate(-148deg) saturate(1.52) contrast(1.06) drop-shadow(0 0 24px rgba(255,96,32,.8))}' +
      '.lg-fig-effect[data-sect="mingjiao"]{filter:hue-rotate(-150deg) saturate(1.75) brightness(1.12)}' +
      '.lg-sect-crest{position:absolute;left:365px;top:495px;width:430px;padding:6px 14px;border-radius:14px;border:1px solid rgba(245,214,128,.65);background:linear-gradient(90deg,rgba(18,12,6,.82),rgba(42,26,10,.92),rgba(18,12,6,.82));color:#ffeab5;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;font-size:15px;font-weight:700;text-align:center;letter-spacing:.03em;box-shadow:0 4px 18px rgba(0,0,0,.75);pointer-events:none}' },
  { id: 'sect-figure-aura', file: BUILD + 'chunk-RHQ63NIH.js', variant: 'readable',
    find: '      (this.effect.src = v(ae.key, 0)),\n      this.effect.classList.remove("hidden"),\n      this.play());',
    replace: '      (this.body.dataset.sect = ae.key),\n      (this.effect.dataset.sect = ae.key),\n      (this.crest || ((this.crest = f("div", "lg-sect-crest", this.body.parentNode)))),\n      (this.crest.textContent = ({ shaolin: "🪷 THIẾU LÂM · Thiền Côn · Kim Cang Phục Ma", quanzhen: "⚔️ TOÀN CHÂN · Trường Kiếm · Vạn Kiếm Quy Tông", gumu: "🌙 CỔ MỘ · Song Hoàn · Ngọc Nữ Tố Tâm", taohua: "🌸 ĐÀO HOA · Song Thích · Bích Hải Triều Sinh", baituoshan: "🐍 BẠCH ĐÀ SƠN · Linh Xà Phiến · Vạn Xà Phệ Hồn", mingjiao: "🔥 MINH GIÁO · Thánh Hỏa Loan Đao · Quang Minh Thánh Hỏa" })[ae.key] || ae.name),\n      (this.effect.src = v(ae.key, 0)),\n      this.effect.classList.remove("hidden"),\n      this.play());' },
  { id: 'sect-main-names', file: BUILD + 'main.js', variant: 'readable',
    find: 'fj = { 1: "Thiếu Lâm", 2: "Toàn Chân", 3: "Cổ Mộ", 4: "Đào Hoa" };',
    replace: 'fj = { 1: "Thiếu Lâm", 2: "Toàn Chân", 3: "Cổ Mộ", 4: "Đào Hoa", 5: "Bạch Đà", 6: "Minh Giáo" };' },
  { id: 'sect-main-market', file: BUILD + 'main.js', variant: 'readable',
    find: '      { value: 3, show: aj7["古墓派"] },\n      { value: 4, show: aj7["桃花岛"] },\n    ]),',
    replace: '      { value: 3, show: aj7["古墓派"] },\n      { value: 4, show: aj7["桃花岛"] },\n      { value: 5, show: aj7["白驼山"] },\n      { value: 6, show: aj7["明教"] },\n    ]),' },
  { id: 'sect-tooltip-name', file: BUILD + 'chunk-JDZN5XQZ.js', variant: 'readable',
    find: 'Kt = ["", "Thiếu Lâm", "Toàn Chân", "Cổ Mộ", "Đào Hoa", "Bạch Thoát Sơn", "Minh Giáo"],',
    replace: 'Kt = ["", "Thiếu Lâm", "Toàn Chân", "Cổ Mộ", "Đào Hoa", "Bạch Đà", "Minh Giáo"],' },
  { id: 'sect-team-hud', file: BUILD + 'chunk-TTMNW7ZS.js', variant: 'readable',
    find: '    3: "ui.login.select.char.ico.gumu",\n    4: "ui.login.select.char.ico.taohua",\n  }),\n  h = Object.freeze({ 1: "Thiếu Lâm", 2: "Toàn Chân", 3: "Cổ Mộ", 4: "Đào Hoa" });',
    replace: '    3: "ui.login.select.char.ico.gumu",\n    4: "ui.login.select.char.ico.taohua",\n    5: "ui.login.select.char.ico.baituoshan",\n    6: "ui.login.select.char.ico.mingjiao",\n  }),\n  h = Object.freeze({ 1: "Thiếu Lâm", 2: "Toàn Chân", 3: "Cổ Mộ", 4: "Đào Hoa", 5: "Bạch Đà", 6: "Minh Giáo" });' },
  { id: 'sect-power-dict', file: BUILD + 'chunk-E7IVD3HZ.js', variant: 'readable',
    find: '    古墓: "Cổ Mộ",\n    桃花: "Đào Hoa",',
    replace: '    古墓: "Cổ Mộ",\n    桃花: "Đào Hoa",\n    白驼: "Bạch Đà",\n    明教: "Minh Giáo",' },
  { id: 'sect-power-list', file: BUILD + 'chunk-FWJWP3DG.js', variant: 'readable',
    find: 'var V = ["", "少林", "全真", "古墓", "桃花"],',
    replace: 'var V = ["", "少林", "全真", "古墓", "桃花", "白驼", "明教"],' },
  { id: 'sect-autofight-dict', file: BUILD + 'chunk-MVYY4DDK.js', variant: 'readable',
    find: '  古墓派: "Cổ Mộ",\n  桃花岛: "Đào Hoa",',
    replace: '  古墓派: "Cổ Mộ",\n  桃花岛: "Đào Hoa",\n  白驼山: "Bạch Đà",\n  明教: "Minh Giáo",' },
  { id: 'sect-autofight-opts', file: BUILD + 'm-treo-may-JO6HQT2V.js', variant: 'readable',
    find: '[w["全门派"], w["少林派"], w["全真教"], w["古墓派"], w["桃花岛"]].map((aG, aH) => ({',
    replace: '[w["全门派"], w["少林派"], w["全真教"], w["古墓派"], w["桃花岛"], w["白驼山"], w["明教"]].map((aG, aH) => ({' },
  { id: 'sect-guild-list', file: BUILD + 'chunk-TXRBR47T.js', variant: 'readable',
    find: 'var G = ["", "Thiếu Lâm", "Toàn Chân", "Cổ Mộ", "Đào Hoa"];',
    replace: 'var G = ["", "Thiếu Lâm", "Toàn Chân", "Cổ Mộ", "Đào Hoa", "Bạch Đà", "Minh Giáo"];' },
  { id: 'sect-search-player', file: BUILD + 'chunk-UJGHBMCD.js', variant: 'readable',
    find: 'var xt = Object.freeze({ 1: "Thiếu Lâm", 2: "Toàn Chân", 3: "Cổ Mộ", 4: "Đào Hoa" });',
    replace: 'var xt = Object.freeze({ 1: "Thiếu Lâm", 2: "Toàn Chân", 3: "Cổ Mộ", 4: "Đào Hoa", 5: "Bạch Đà", 6: "Minh Giáo" });' },
  { id: 'sect-arena-rank', file: BUILD + 'chunk-YGQD45YV.js', variant: 'readable',
    find: 'var oi = { 1: "Thiếu Lâm", 2: "Toàn Chân", 3: "Cổ Mộ", 4: "Đào Hoa" };',
    replace: 'var oi = { 1: "Thiếu Lâm", 2: "Toàn Chân", 3: "Cổ Mộ", 4: "Đào Hoa", 5: "Bạch Đà", 6: "Minh Giáo" };' },
  { id: 'sect-liendau', file: BUILD + 'm-lien-dau-VTYN6X4F.js', variant: 'readable',
    find: 'mt = { 1: "Thiếu Lâm", 2: "Toàn Chân", 3: "Cổ Mộ", 4: "Đào Hoa" },',
    replace: 'mt = { 1: "Thiếu Lâm", 2: "Toàn Chân", 3: "Cổ Mộ", 4: "Đào Hoa", 5: "Bạch Đà", 6: "Minh Giáo" },' },
  { id: 'sect-achievements', file: BUILD + 'm-thanh-tuu-TL37TIN7.js', variant: 'readable',
    find: 'vn = ["Thiếu Lâm", "Toàn Chân", "Cổ Mộ", "Đào Hoa"],',
    replace: 'vn = ["Thiếu Lâm", "Toàn Chân", "Cổ Mộ", "Đào Hoa", "Bạch Đà", "Minh Giáo"],' },
  { id: 'sect-ach-search', file: BUILD + 'chunk-OZKQYQFC.js', variant: 'readable',
    find: '  ee = Object.freeze(["Thiếu Lâm", "Toàn Chân", "Cổ Mộ", "Đào Hoa"]);',
    replace: '  ee = Object.freeze(["Thiếu Lâm", "Toàn Chân", "Cổ Mộ", "Đào Hoa", "Bạch Đà", "Minh Giáo"]);' },
  { id: 'sect-watch-match', file: BUILD + 'chunk-ZXMTYWOV.js', variant: 'readable',
    find: 'var c = Object.freeze({ 1: "shaolin", 2: "quanzhen", 3: "gumu", 4: "taohua" });',
    replace: 'var c = Object.freeze({ 1: "shaolin", 2: "quanzhen", 3: "gumu", 4: "taohua", 5: "baituoshan", 6: "mingjiao" });' },
  { id: 'sect-shop-tabs', file: BUILD + 'chunk-ZA7VZY6M.js', variant: 'readable',
    find: '  P = [1, 2, 3, 4],',
    replace: '  P = [1, 2, 3, 4, 5, 6],' },
  { id: 'sect-shop-default', file: BUILD + 'chunk-ZA7VZY6M.js', variant: 'readable',
    find: '      ((this.party = this.store.sex === 1 ? 3 : 1), this.buildTabs(), this.open(), this.render());',
    replace: '      ((this.party = P.includes(this.store.party) ? this.store.party : this.store.sex === 1 ? 3 : 1), this.buildTabs(), this.open(), this.render());' },
  { id: 'sect-modern-shop-layout', file: BUILD + 'm-cua-hang-AVLKB4NM.js', variant: 'readable',
    find: '        buoc: 147.3,\n        vao: a4.el,\n        chon: an,\n        onChon: (aq) => {\n          a0.shop && a0.shop.shopType === v && ((T.party = b[aq]), T.render(), a7.vs.setOffset(0));\n        },\n      })),\n      a5.nodes.forEach((aq) => {\n        aq.style.width = "146.3px";\n      })),',
    replace: '        buoc: am.length > 4 ? 98.2 : 147.3,\n        vao: a4.el,\n        chon: an,\n        onChon: (aq) => {\n          a0.shop && a0.shop.shopType === v && ((T.party = b[aq]), T.render(), a7.vs.setOffset(0));\n        },\n      })),\n      a5.nodes.forEach((aq) => {\n        aq.style.width = (am.length > 4 ? 97.2 : 146.3) + "px";\n      })),' },
  { id: 'sect-portal-hero-fallback', file: BUILD + 'portal-main.js', variant: 'readable',
    find: '    al = F.includes(af.party) ? af.party : "",',
    replace: '    al = F.includes(af.party) ? af.party : af.party === "baituoshan" ? "taohua" : af.party === "mingjiao" ? "quanzhen" : "",' },
  // --- Phase 11: Wide-Angle Camera Zoom, 2x2 Mega-Map Composite SmallMap, Large Minimap & Giant 35-Node World Map (M) ---
  { id: 'webgl2-wide-zoom', file: BUILD + 'chunk-ORW3IGBX.js', variant: 'readable',
    find: '  q = 0.5,\n  $ = 2,\n  H = 0.5,\n  k = 1.5,\n  W = 0.4,',
    replace: '  q = 0.35,\n  $ = 2,\n  H = 0.5,\n  k = 1.5,\n  W = 0.35,' },
  { id: 'modern-6sects-vars', file: BUILD + 'chunk-L26IDQ3S.js', variant: 'readable',
    find: '    "nv-p-gumu",\n    "nv-ps-gumu",',
    replace: '    "nv-p-gumu",\n    "nv-ps-gumu",\n    "nv-p-baituoshan",\n    "nv-ps-baituoshan",\n    "nv-p-mingjiao",\n    "nv-ps-mingjiao",' },
  { id: 'minimap-modern-fallback', file: BUILD + 'chunk-YGQD45YV.js', variant: 'readable',
    find: '        (ft.textContent = "[" + ay.name + "]"),\n        ab())\n      ) {\n        let az = ak("img/brand/m-bd-" + ay.pathName + ".webp");\n        qt(ay.pathName) ? tt(Xt(ay.pathName), !1, 4, az) : tt(az, !0);\n      } else tt("smallMap/" + ay.pathName + ".jpg", !1);',
    replace: '        (ft.textContent = "[" + ay.name + "]"),\n        ab() && !/^(custom_|mega_)/.test(ay.pathName))\n      ) {\n        let az = ak("img/brand/m-bd-" + ay.pathName + ".webp");\n        qt(ay.pathName) ? tt(Xt(ay.pathName), !1, 4, az) : tt(az, !0);\n      } else tt("smallMap/" + ay.pathName + ".jpg", !1);' },
  { id: 'modern-worldmap-zero-guard', file: BUILD + 'm-bando-PEA54QVI.js', variant: 'readable',
    find: '  let aE = () => {\n    let aK = Math.min(q.w / a5.offsetWidth, q.h / a5.offsetHeight);\n    ((a5.style.transform = "scale(" + aK + ")"),\n      (a5.style.transformOrigin = "0 0"),\n      (a5.style.position = "absolute"),\n      (a5.style.left = (q.w - a5.offsetWidth * aK) / 2 + "px"),\n      (a5.style.top = (q.h - a5.offsetHeight * aK) / 2 + "px"));\n  };',
    replace: '  let aE = () => {\n    let ow = a5.offsetWidth || 812, oh = a5.offsetHeight || 550,\n      aK = Math.min(q.w / ow, q.h / oh);\n    ((a5.style.transform = "scale(" + aK + ")"),\n      (a5.style.transformOrigin = "0 0"),\n      (a5.style.position = "absolute"),\n      (a5.style.left = (q.w - ow * aK) / 2 + "px"),\n      (a5.style.top = (q.h - oh * aK) / 2 + "px"));\n  };' },
  { id: 'mega-smallmap-stitch', file: BUILD + 'chunk-ZJQM76WU.js', variant: 'readable',
    find: 'async function pe(a1, a2 = {}) {\n  let a3 = await le(a1, a2);\n  return a3.ok ? new Blob([a3.data], { type: de(k(a1)) }) : null;\n}',
    replace: 'var __megaSmapQuads = { "smallmap/mega_tayvuc_dailuc.jpg": ["wanshoushanzhuang", "taohuadao", "jueqinggu", "shendiaogu"], "smallmap/mega_conluan_tienvuc.jpg": ["yuanyueshanzhuangdiyiceng", "yuanyueshanzhuangdierceng", "yuanyueshanzhuangdisanceng", "huashan"], "smallmap/mega_chienquoc_binhnguyen.jpg": ["xiangyangzhanchang", "dashengguan", "zhongnanshan", "niujiacun"], "smallmap/mega_cuuthien_thanhvuc.jpg": ["lunjiantai", "biwuleitai01", "yuanyueshanzhuangdierceng", "yuanyueshanzhuangdisanceng"], "smallmap/mega_kiemmo_docco.jpg": ["shendiaogu", "jueqingshenjian", "huashan", "zhongnanhoushan"], "smallmap/mega_cuuu_longmach.jpg": ["gumu", "kuafulunjiantai", "yuanyueshanzhuangdisanceng", "hushuitiaoyue"] }, __megaSmapBlobs = new Map();\nasync function pe(a1, a2 = {}) {\n  let mk = k(a1).toLowerCase(), mq = __megaSmapQuads[mk];\n  if (mq && typeof document < "u" && typeof createImageBitmap == "function") {\n    if (__megaSmapBlobs.has(mk)) return __megaSmapBlobs.get(mk);\n    try {\n      let bms = await Promise.all(mq.map(async (qn) => { let r = await le("smallMap/" + qn + ".jpg", a2); if (!r.ok) throw 0; return createImageBitmap(new Blob([r.data], { type: "image/jpeg" })); }));\n      let cv = document.createElement("canvas"); cv.width = 800; cv.height = 800;\n      let cx = cv.getContext("2d");\n      cx.drawImage(bms[0], 0, 0, 400, 400); cx.drawImage(bms[1], 400, 0, 400, 400); cx.drawImage(bms[2], 0, 400, 400, 400); cx.drawImage(bms[3], 400, 400, 400, 400);\n      bms.forEach((bm) => bm.close && bm.close());\n      let bl = await new Promise((res) => cv.toBlob(res, "image/jpeg", 0.92));\n      if (bl) { __megaSmapBlobs.set(mk, bl); return bl; }\n    } catch {}\n  }\n  let a3 = await le(a1, a2);\n  return a3.ok ? new Blob([a3.data], { type: de(k(a1)) }) : null;\n}' },
  { id: 'minimap-wide-radar', file: BUILD + 'chunk-YGQD45YV.js', variant: 'readable',
    find: '  let am = Jt,\n    an = am ? $ * p * Ut : k.naturalWidth / V,\n    ao = am ? P * p * Ut : k.naturalHeight / V;\n  x = wt(an, ao, $, P, S, O);\n  let { scaleX: ap, scaleY: aq, cx: ar, cy: as, offX: au, offY: av } = x;\n  am || V > 1\n    ? ((b.imageSmoothingEnabled = !0), b.drawImage(k, -Math.round(au), -Math.round(av), an, ao))\n    : b.drawImage(k, -Math.round(au), -Math.round(av));',
    replace: '  typeof window < "u" && (window.__vlcmRedrawMinimap = I);\n  let am = Jt,\n    mz = (typeof window < "u" && window.__vlcmMmZoom) || 0.72,\n    an0 = am ? $ * p * Ut : k.naturalWidth / V,\n    ao0 = am ? P * p * Ut : k.naturalHeight / V,\n    ms = Math.max(mz, E / Math.max(1, an0), A / Math.max(1, ao0)),\n    an = Math.round(an0 * ms),\n    ao = Math.round(ao0 * ms);\n  x = wt(an, ao, $, P, S, O);\n  let { scaleX: ap, scaleY: aq, cx: ar, cy: as, offX: au, offY: av } = x;\n  ((b.imageSmoothingEnabled = !0), b.drawImage(k, -Math.round(au), -Math.round(av), an, ao));' },
  { id: 'minimap-heading-fastmount', file: BUILD + 'chunk-YGQD45YV.js', variant: 'readable',
    find: '    aj.on("self:pos", ({ tx: ay, ty: az }) => {\n      (S >= 0 &&\n        (ay !== S || az !== O) &&\n        Math.abs(ay - S) <= 1 &&\n        Math.abs(az - O) <= 1 &&\n        (ei = Math.atan2(ay - S, O - az)),',
    replace: '    aj.on("self:pos", ({ tx: ay, ty: az }) => {\n      (S >= 0 &&\n        (ay !== S || az !== O) &&\n        Math.abs(ay - S) <= 18 &&\n        Math.abs(az - O) <= 18 &&\n        (ei = Math.atan2(ay - S, O - az)),' },
  { id: 'minimap-radar-compass-aura', file: BUILD + 'chunk-YGQD45YV.js', variant: 'readable',
    find: '  (aw && Z(ti, aw.x * p * ap - au, aw.y * p * aq - av),\n    S >= 0 &&\n      yt(X) &&\n      (b.save(),\n      b.translate(Math.round(ar - au), Math.round(as - av)),\n      b.rotate(ei),\n      b.drawImage(X, -X.naturalWidth / 2, -X.naturalHeight / 2),\n      b.restore()));\n}',
    replace: '  aw && Z(ti, aw.x * p * ap - au, aw.y * p * aq - av);\n  let __sx = Math.round(ar - au), __sy = Math.round(as - av),\n    __wd = __vlcmDrawRadarUnder(b, E, A, $, P, S, O, ei, ap, aq, __sx, __sy, au, av, p);\n  S >= 0 &&\n    yt(X) &&\n    (b.save(),\n    b.translate(__sx, __sy),\n    b.rotate(ei),\n    b.drawImage(X, -X.naturalWidth / 2, -X.naturalHeight / 2),\n    b.restore());\n  __vlcmDrawRadarOver(b, E, A, $, P, S, O, ei, ii, ap, aq, __sx, __sy, au, av, p, __wd);\n}\n' + MINIMAP_RADAR_HELPERS },
  { id: 'worldmap-canvas-540', file: BUILD + 'main.js', variant: 'readable',
    find: '  p0 = 400,\n  qY = 100,',
    replace: '  p0 = 540,\n  qY = 100,' },
  { id: 'worldmap-upscale-fit', file: BUILD + 'main.js', variant: 'readable',
    find: '    if (al5.imgReady && al5.img && al5.imgFor === am4.pathName)\n      ((al5.cw = Math.max(1, Math.min(p0, al5.img.naturalWidth))),\n        (al5.ch = Math.max(1, Math.min(p0, al5.img.naturalHeight))));',
    replace: '    if (al5.imgReady && al5.img && al5.imgFor === am4.pathName) {\n      let amS = Math.min(p0 / Math.max(1, al5.img.naturalWidth), p0 / Math.max(1, al5.img.naturalHeight));\n      ((al5.cw = Math.max(1, Math.round(al5.img.naturalWidth * amS))),\n        (al5.ch = Math.max(1, Math.round(al5.img.naturalHeight * amS))));\n    }' },
  { id: 'worldmap-atlas-teleport', file: BUILD + 'main.js', variant: 'readable',
    find: '      for (let [aly, alz] of al3.items) {\n        let alA = al3.places.get(aly);\n        if (!alz.node || !alA) continue;\n        let alB = j5(alA.art);\n        oi(alB.up, () => {\n          ((alz.art = alB), alz.node.classList.add("has-art"), ali(alz));\n        });\n      }\n    }\n  }\n  function all(aly) {\n    let alz = {\n      sceneId: aly,\n      scene: (al3.graph && al3.graph.scenes.get(aly)) || null,\n      handled: !1,\n    };\n    (al1.bus.emit("worldmap:place", alz), alz.handled || al2.travelTo({ sceneId: aly }));\n  }\n  function alm(aly, alz) {\n    let alA = Ri(\n        alz ? "wm-row wm-place-row is-sub" : "wm-row wm-place-row",\n        "",\n        alz ? () => al2.travelTo({ sceneId: aly.id }) : () => all(aly.id),\n      ),',
    replace: '      for (let [aly, alz] of al3.items) {\n        let alA = al3.places.get(aly);\n        if (!alz.node || !alA) continue;\n        if (aly >= 20301) alz.node.classList.add("is-wmlandmark");\n        if (!alA.art) continue;\n        let alB = j5(alA.art);\n        oi(alB.up, () => {\n          ((alz.art = alB), alz.node.classList.add("has-art"), ali(alz));\n        });\n      }\n    }\n  }\n  function all(aly) {\n    let curSc = al2.currentScene();\n    if (aly === curSc) { al2.notify && al2.notify("Bạn đã ở trong khu vực này", 5); return; }\n    if ((aly >= 20301 || curSc >= 20301) && al1.socket && typeof al1.socket.send == "function") {\n      al1.socket.send(2041, (w) => w.i32(aly));\n      typeof window < "u" && typeof window.__vlcmCloseWorldMap == "function" && window.__vlcmCloseWorldMap();\n      return;\n    }\n    let alz = {\n      sceneId: aly,\n      scene: (al3.graph && al3.graph.scenes.get(aly)) || null,\n      handled: !1,\n    };\n    (al1.bus.emit("worldmap:place", alz), alz.handled || al2.travelTo({ sceneId: aly }));\n  }\n  function alm(aly, alz) {\n    let alA = Ri(\n        alz ? "wm-row wm-place-row is-sub" : "wm-row wm-place-row",\n        "",\n        alz && aly.id < 20301 && al2.currentScene() < 20301 ? () => al2.travelTo({ sceneId: aly.id }) : () => all(aly.id),\n      ),' },
  { id: 'worldmap-free-graph-status', file: BUILD + 'main.js', variant: 'readable',
    find: '  function alh(aly) {\n    if (aly === al2.currentScene()) return { kind: "here" };\n    if (al3.hops.has(aly)) return { kind: "ok", hops: al3.hops.get(aly) };\n    if (al3.need.has(aly)) return { kind: "level", level: al3.need.get(aly) };\n    let alz = alg(aly);\n    return alz ? { kind: "npc", gate: alz } : { kind: "none" };\n  }',
    replace: '  function alh(aly) {\n    let curSc = al2.currentScene();\n    if (aly === curSc) return { kind: "here" };\n    if (al3.hops.has(aly)) return { kind: "ok", hops: al3.hops.get(aly) };\n    if (aly >= 20301 || curSc >= 20301) return { kind: "free" };\n    if (al3.need.has(aly)) return { kind: "level", level: al3.need.get(aly) };\n    let alz = alg(aly);\n    return alz ? { kind: "npc", gate: alz } : { kind: "none" };\n  }' },
  { id: 'worldmap-free-card-label', file: BUILD + 'main.js', variant: 'readable',
    find: '        alB.kind === "level"\n          ? (alC = "Cần đạt cấp " + alB.level + " mới chạy bộ tới được")\n          : alB.kind === "npc"\n            ? (alC =\n                "Không thể đi vào cảnh này, nhấn để tìm NPC truyền tống ở " + alf(alB.gate.sceneId))\n            : (alC = "Không thể đi vào cảnh này");',
    replace: '        alB.kind === "free"\n          ? (alC = "Truyền tống miễn phí 24/7 — nhấn vào địa danh để bay thẳng tới")\n          : alB.kind === "level"\n            ? (alC = "Cần đạt cấp " + alB.level + " mới chạy bộ tới được")\n            : alB.kind === "npc"\n              ? (alC =\n                  "Không thể đi vào cảnh này, nhấn để tìm NPC truyền tống ở " + alf(alB.gate.sceneId))\n              : (alC = "Không thể đi vào cảnh này");' },
  { id: 'worldmap-free-row-tag', file: BUILD + 'main.js', variant: 'readable',
    find: '            : alF.kind === "npc"\n              ? (alG = "truyền tống")\n              : (alG = "không có đường"),',
    replace: '            : alF.kind === "free" || alF.kind === "npc"\n              ? (alG = "truyền tống")\n              : (alG = "không có đường"),' },
  { id: 'worldmap-portal-close-on-fly', file: BUILD + 'main.js', variant: 'readable',
    find: '          (al7 = new fy(al1.ui, {\n            onFly: (ald) => al3.send(jc.Fly, (ale) => ale.i32(ald)),\n            onWalk: (ald) => al2.emit("travel:to", { sceneId: ald }),\n          })),',
    replace: '          (al7 = new fy(al1.ui, {\n            onFly: (ald) => { typeof window < "u" && typeof window.__vlcmCloseWorldMap == "function" && window.__vlcmCloseWorldMap(); al3.send(jc.Fly, (ale) => ale.i32(ald)); },\n            onWalk: (ald) => { typeof window < "u" && typeof window.__vlcmCloseWorldMap == "function" && window.__vlcmCloseWorldMap(); al2.emit("travel:to", { sceneId: ald }); },\n          })),' },
  { id: 'worldmap-5realms-switcher', file: BUILD + 'main.js', variant: 'readable',
    find: '  function alo() {\n    let aly = kd(alb.value.trim());\n    for (let alz of alc.children) Gn(alz, "hidden", aly !== "" && !alz.dataset.key.includes(aly));\n  }',
    replace: '  var __wmRealm = "nhangioi",\n    __wmUserPicked = !1,\n    __wmRealmOf = (sid) => ((sid >= 20324 && sid <= 20326) || sid === 20328) ? "honghoang" : (sid === 20322 || sid === 20323 || sid === 20306 || sid === 20327) ? "vutru" : ((sid >= 20319 && sid <= 20321) || sid === 20309 || sid === 20310) ? "tamgioi" : ((sid >= 20313 && sid <= 20318) || sid === 20305 || sid === 20307 || sid === 20308) ? "dailuc" : "nhangioi",\n    __wmBgOf = (rk) => \'/cdn/res/ui/world_\' + rk + \'.jpg\',\n    __wmZoomLayouts = {\n      nhangioi: {\n        20015: [284, 64, 87, 56, 327, 74], 20014: [131, 75, 87, 56, 197, 114], 20011: [248, 134, 87, 56, 269, 134],\n        20013: [35, 152, 87, 56, 116, 164], 20012: [176, 179, 87, 56, 169, 220], 20010: [267, 191, 87, 56, 330, 222],\n        20006: [435, 176, 87, 56, 453, 239], 20009: [543, 160, 87, 60, 604, 195], 20002: [336, 258, 87, 56, 379, 292],\n        20001: [208, 301, 87, 56, 261, 317], 20003: [481, 326, 87, 56, 481, 357], 20004: [421, 409, 87, 56, 420, 433],\n        20007: [119, 396, 87, 69, 224, 446], 20005: [281, 465, 87, 56, 318, 453], 20212: [452, 64, 87, 56, 500, 131],\n        20304: [38, 60, 114, 56, 92, 83], 20302: [27, 218, 114, 56, 81, 241], 20301: [88, 263, 114, 56, 142, 286],\n        20303: [358, 132, 116, 56, 413, 155], 20311: [557, 288, 116, 56, 612, 311], 20312: [639, 224, 118, 56, 695, 247]\n      },\n      dailuc: {\n        20315: [58, 104, 126, 58, 118, 127], 20316: [316, 76, 136, 58, 381, 99], 20317: [578, 104, 134, 58, 642, 127],\n        20314: [86, 256, 126, 58, 146, 279], 20308: [282, 224, 126, 58, 342, 247], 20305: [468, 232, 126, 58, 528, 255],\n        20318: [631, 272, 136, 58, 696, 295], 20313: [104, 414, 128, 58, 165, 437], 20307: [316, 422, 128, 58, 377, 445],\n        20002: [526, 414, 87, 56, 567, 437]\n      },\n      tamgioi: {\n        20320: [176, 100, 142, 58, 244, 123], 20310: [484, 100, 142, 58, 552, 123], 20002: [362, 254, 87, 56, 403, 277],\n        20309: [88, 270, 132, 58, 151, 293], 20319: [172, 420, 138, 58, 238, 443], 20321: [496, 416, 142, 58, 564, 439]\n      },\n      vutru: {\n        20322: [152, 112, 146, 58, 222, 135], 20323: [496, 112, 146, 58, 566, 135], 20306: [328, 260, 142, 58, 396, 283],\n        20320: [156, 416, 142, 58, 224, 439], 20327: [326, 416, 148, 58, 397, 439], 20318: [504, 416, 136, 58, 569, 439]\n      },\n      honghoang: {\n        20326: [326, 94, 156, 58, 401, 117], 20324: [118, 256, 148, 58, 189, 279], 20328: [326, 256, 152, 58, 399, 279], 20325: [536, 256, 148, 58, 607, 279],\n        20323: [166, 418, 146, 58, 236, 441], 20316: [496, 418, 136, 58, 561, 441]\n      }\n    },\n    __wmBar = Yt("div", "wm-realm-bar"),\n    __wmApplyRealm = (rk, fromUser) => {\n      __wmRealm = rk;\n      if (fromUser) __wmUserPicked = !0;\n      al5.dataset.realm = rk;\n      al3.bgAsked = !0;\n      al5.style.backgroundImage = \'url("\' + __wmBgOf(rk) + \'")\';\n      for (let c of __wmBar.children) Gn(c, "is-on", c.dataset.rk === rk);\n      alo();\n    };\n  al3.bgAsked = !0;\n  al5.style.backgroundImage = \'url("\' + __wmBgOf("nhangioi") + \'")\';\n  [["nhangioi", "🏯 Nhân Giới"], ["dailuc", "🌍 Biên Ải & Đại Lục"], ["tamgioi", "☯️ Tam Giới · U Minh"], ["vutru", "🌌 33 Thiên & Vũ Trụ"], ["honghoang", "🪐 Hồng Hoang · Khai Thiên"]].forEach(([rk, rl]) => {\n    let rb = Ri("wm-realm-btn" + (rk === "nhangioi" ? " is-on" : ""), rl, () => __wmApplyRealm(rk, !0));\n    rb.dataset.rk = rk;\n    __wmBar.append(rb);\n  });\n  al5.append(__wmBar);\n  function alo() {\n    let curSc = al2.currentScene();\n    if (!__wmUserPicked && curSc > 0) {\n      let wantR = __wmRealmOf(curSc);\n      if (wantR !== __wmRealm) { __wmRealm = wantR; for (let c of __wmBar.children) Gn(c, "is-on", c.dataset.rk === wantR); }\n    }\n    al3.bgAsked = !0;\n    al5.dataset.realm = __wmRealm;\n    al5.style.backgroundImage = \'url("\' + __wmBgOf(__wmRealm) + \'")\';\n    let aly = kd(alb.value.trim()), zl = __wmZoomLayouts[__wmRealm] || __wmZoomLayouts.nhangioi;\n    for (let [sid, it] of al3.items) {\n      let ownerId = al3.owner.get(sid) ?? sid;\n      let inR = !!(zl[sid] || zl[ownerId]);\n      if (it.node) {\n        let box = zl[sid];\n        Gn(it.node, "hidden", !box);\n        if (box) {\n          it.node.style.left = box[0] + "px";\n          it.node.style.top = box[1] + "px";\n          it.node.style.width = box[2] + "px";\n          it.node.style.height = box[3] + "px";\n        }\n      }\n      if (it.row) {\n        let mSearch = aly === "" ? inR : (it.row.dataset.key || "").includes(aly);\n        Gn(it.row, "hidden", !mSearch);\n      }\n    }\n    let curOwner = al3.owner.get(curSc) ?? curSc,\n      hereBox = zl[curSc] || zl[curOwner];\n    if (hereBox) {\n      al7.style.left = hereBox[4] + "px";\n      al7.style.top = hereBox[5] + "px";\n    }\n    Gn(al7, "hidden", !hereBox);\n  }' },
  { id: 'worldmap-here-preserve-realm', file: BUILD + 'main.js', variant: 'readable',
    find: '    let alB = al3.owner.get(alz),\n      alC = alB === void 0 ? void 0 : al3.places.get(alB);\n    (alC && ((al7.style.left = alC.markX + "px"), (al7.style.top = alC.markY + "px")),\n      Gn(al7, "hidden", !alC),\n      alw());',
    replace: '    (__wmUserPicked = !1, alo(), alw());' },
  { id: 'worldmap-gate-canvas-click', file: BUILD + 'main.js', variant: 'readable',
    find: 'if (am6 && am6.kind === "gate") alK(am6.gate.x, am6.gate.y);',
    replace: 'if (am6 && am6.kind === "gate") al2.travelTo({ sceneId: am6.gate.target });' },
  { id: 'worldmap-autoclose-hook', file: BUILD + 'main.js', variant: 'readable',
    find: '    function alv(alU) {\n      (alU && !al4.info) ||',
    replace: '    typeof window < "u" && (window.__vlcmCloseWorldMap = () => al8 && alv(!1));\n    function alv(alU) {\n      (alU && !al4.info) ||' },
  { id: 'map-zone-stream-boost', file: BUILD + 'main.js', variant: 'readable',
    find: '  hi = 200,\n  hdt = 6,\n  GW = 300,',
    replace: '  hi = 200,\n  hdt = 16,\n  GW = 640,' },
  { id: 'map-zone-cache-keepalive', file: BUILD + 'main.js', variant: 'readable',
    find: '      let alk = Math.max(0, ald - 1),\n        all = Math.max(0, ale - 1),\n        alm = Math.min(Math.ceil((this._mapW * 25) / hi) - 1, alf + 1),\n        aln = Math.min(Math.ceil((this._mapH * 25) / hi) - 1, alg + 1);\n      for (let [aly, alz] of this._zones)\n        (alz.zx < alk || alz.zx > alm || alz.zy < all || alz.zy > aln) &&\n          (alz.abort && alz.abort.abort(),\n          alz.tex && (alz.tex.destroy(), this.stats.zonesLoaded--),\n          this._zones.delete(aly));',
    replace: '      let alk = Math.max(0, ald - 2),\n        all = Math.max(0, ale - 2),\n        alm = Math.min(Math.ceil((this._mapW * 25) / hi) - 1, alf + 2),\n        aln = Math.min(Math.ceil((this._mapH * 25) / hi) - 1, alg + 2);\n      for (let [aly, alz] of this._zones)\n        (alz.zx < alk || alz.zx > alm || alz.zy < all || alz.zy > aln) &&\n          !alz.tex &&\n          (alz.abort && alz.abort.abort(), this._zones.delete(aly));' },
  { id: 'pathfinding-mega-radius', file: BUILD + 'chunk-JCWZ3BKM.js', variant: 'readable',
    find: '  ["nearestWalkable"](c, d, f = 12) {',
    replace: '  ["nearestWalkable"](c, d, f = 44) {' },
  { id: 'pathfinding-mega-reach', file: BUILD + 'chunk-JCWZ3BKM.js', variant: 'readable',
    find: '  ["reachableNear"](j, p, q, u, v = 12) {',
    replace: '  ["reachableNear"](j, p, q, u, v = 44) {' },
  { id: 'pathfinding-mega-cap', file: BUILD + 'chunk-JCWZ3BKM.js', variant: 'readable',
    find: '  ["findPath"](j, p, q, v, x = 200000) {',
    replace: '  ["findPath"](j, p, q, v, x = 420000) {' },
  { id: 'pathfinding-octile-heuristic', file: BUILD + 'chunk-JCWZ3BKM.js', variant: 'readable',
    find: 'function D(c, d) {\n  return ((c < 0 ? -c : c) + (d < 0 ? -d : d)) * 10;\n}',
    replace: 'function D(c, d) {\n  let ax = c < 0 ? -c : c, ay = d < 0 ? -d : d;\n  return ax > ay ? ax * 10 + ay * 4 : ay * 10 + ax * 4;\n}' },
  { id: 'worldmap-35-nodes', file: BUILD + 'chunk-NIOVY62M.js', variant: 'readable',
    find: 'var Pt = [\n    x(20015, "huashan", "huashan", 224, 50, 87, 56, 258, 57),\n    x(20014, "gumu", "gumu", 105, 58, 87, 56, 156, 87),\n    x(20011, "shendiaogu", "shendiaogu", 196, 102, 87, 56, 212, 102),\n    x(20013, "zhongnanhoushan", "zhongnanhoushan", 30, 115, 87, 56, 93, 124),\n    x(20012, "zhongnanshan", "zhongnanshan", 140, 135, 87, 56, 134, 166),\n    x(20010, "xiangyangzhanchang", "xiangyangzhanchang", 211, 138, 87, 56, 260, 167),\n    x(20006, "yuchun", "yuchun", 342, 133, 87, 56, 356, 180),\n    x(20009, "taohuadao", "taohuadao", 426, 121, 87, 60, 474, 147),\n    x(20002, "xiangyangcheng", "xiangyangcheng", 265, 194, 87, 56, 298, 219),\n    x(20001, "zhongnanshanxia", "zhongnanshanxia", 165, 226, 87, 56, 206, 238),\n    x(20003, "dashengguan", "dashengguan", 378, 245, 87, 56, 378, 268),\n    x(20004, "niujiachun", "nuijiachun", 331, 306, 87, 56, 330, 324),\n    x(20007, "jueqingshenjian", "queqingshenjian", 95, 297, 87, 69, 177, 334),\n    x(20005, "jueqinggu", "queqinggu", 222, 348, 87, 56, 251, 339),\n    x(20212, "yuanyueshanzhuang", "yuanyueshanzhuang", 355, 50, 87, 56, 393, 100),\n    x(20250, "diwangbaoku", "diwangbaoku", 433, 194, 76, 53, 439, 220),\n    x(20280, "baituoshanxia", "baituoshanxia", 30, 200, 87, 56, 113, 215),\n  ],',
    replace: 'var Pt = [\n    x(20015, "huashan", "huashan", 287, 67, 87, 56, 330, 77),\n    x(20014, "gumu", "gumu", 134, 78, 87, 56, 200, 117),\n    x(20011, "shendiaogu", "shendiaogu", 251, 137, 87, 56, 272, 137),\n    x(20013, "zhongnanhoushan", "zhongnanhoushan", 38, 155, 87, 56, 119, 167),\n    x(20012, "zhongnanshan", "zhongnanshan", 179, 182, 87, 56, 172, 223),\n    x(20010, "xiangyangzhanchang", "xiangyangzhanchang", 270, 194, 87, 56, 333, 225),\n    x(20006, "yuchun", "yuchun", 438, 179, 87, 56, 456, 242),\n    x(20009, "taohuadao", "taohuadao", 546, 163, 87, 60, 607, 198),\n    x(20002, "xiangyangcheng", "xiangyangcheng", 339, 261, 87, 56, 382, 295),\n    x(20001, "zhongnanshanxia", "zhongnanshanxia", 211, 304, 87, 56, 264, 320),\n    x(20003, "dashengguan", "dashengguan", 484, 329, 87, 56, 484, 360),\n    x(20004, "niujiachun", "nuijiachun", 424, 412, 87, 56, 423, 436),\n    x(20007, "jueqingshenjian", "queqingshenjian", 122, 399, 87, 69, 227, 449),\n    x(20005, "jueqinggu", "queqinggu", 284, 468, 87, 56, 321, 456),\n    x(20212, "yuanyueshanzhuang", "yuanyueshanzhuang", 455, 67, 87, 56, 503, 134),\n    x(20250, "diwangbaoku", "diwangbaoku", 554, 268, 76, 53, 562, 303),\n    x(20280, "baituoshanxia", "baituoshanxia", 136, 276, 87, 56, 184, 298),\n    x(20326, "khaitien_360", "wm_20326", 10, 36, 150, 24, 85, 48),\n    x(20324, "batchuson_360", "wm_20324", 166, 36, 148, 24, 240, 48),\n    x(20325, "thiendia_320", "wm_20325", 320, 36, 148, 24, 394, 48),\n    x(20323, "tinhha_320", "wm_20323", 474, 36, 144, 24, 546, 48),\n    x(20322, "33thien_320", "wm_20322", 624, 36, 178, 24, 713, 48),\n    x(20316, "mega_conluan", "wm_20316", 10, 64, 142, 23, 81, 75),\n    x(20320, "tamgioi_thiendinh", "wm_20320", 158, 64, 142, 23, 229, 75),\n    x(20310, "exp_vanthan", "wm_20310", 306, 64, 130, 23, 371, 75),\n    x(20318, "mega_honghoang", "wm_20318", 442, 64, 148, 23, 516, 75),\n    x(20308, "exp_tuyetdinh", "wm_20308", 674, 68, 130, 22, 739, 79),\n    x(20312, "exp_vannguyet", "wm_20312", 674, 104, 130, 22, 739, 115),\n    x(20311, "exp_viennguyet", "wm_20311", 674, 140, 130, 22, 739, 151),\n    x(20313, "exp_vosong", "wm_20313", 674, 176, 130, 22, 739, 187),\n    x(20306, "exp_luongnghi", "wm_20306", 674, 212, 130, 22, 739, 223),\n    x(20307, "exp_tanglong", "wm_20307", 674, 248, 130, 22, 739, 259),\n    x(20305, "exp_hoangthanh", "wm_20305", 674, 284, 130, 22, 739, 295),\n    x(20309, "exp_hoanglang", "wm_20309", 674, 320, 130, 22, 739, 331),\n    x(20314, "exp_lientram", "wm_20314", 674, 356, 130, 22, 739, 367),\n    x(20303, "exp_thieulam", "wm_20303", 674, 392, 130, 22, 739, 403),\n    x(20304, "exp_conluan", "wm_20304", 10, 124, 118, 22, 69, 135),\n    x(20302, "exp_quangminh", "wm_20302", 10, 224, 118, 22, 69, 235),\n    x(20301, "exp_bachda", "wm_20301", 10, 324, 118, 22, 69, 335),\n    x(20319, "tamgioi_diaphu", "wm_20319", 10, 388, 126, 23, 73, 399),\n    x(20321, "tamgioi_tula", "wm_20321", 10, 486, 144, 24, 82, 498),\n    x(20315, "mega_tayvuc", "wm_20315", 10, 516, 148, 24, 84, 528),\n    x(20327, "kiemmo_320", "wm_20327", 166, 516, 152, 24, 242, 528),\n    x(20328, "longmach_320", "wm_20328", 326, 516, 154, 24, 403, 528),\n    x(20317, "mega_chienquoc", "wm_20317", 650, 516, 154, 24, 727, 528),\n  ],' },
  { id: 'worldmap-large-css', file: 'v/7c1bebf98598/css/worldmap.css',
    find: '.wm-window{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:890px;',
    replace: '.wm-window{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:1080px;' },
  { id: 'worldmap-large-panels', file: 'v/7c1bebf98598/css/worldmap.css',
    find: '.wm-scene,.wm-world{display:flex;gap:8px;height:409px}',
    replace: '.wm-scene,.wm-world{display:flex;gap:8px;height:550px}' },
  { id: 'worldmap-large-mapbox', file: 'v/7c1bebf98598/css/worldmap.css',
    find: '.wm-map-box{flex:none;width:410px;height:409px;display:flex;align-items:center;justify-content:center;overflow:hidden}',
    replace: '.wm-map-box{flex:none;width:552px;height:550px;display:flex;align-items:center;justify-content:center;overflow:hidden}' },
  { id: 'worldmap-large-atlas', file: 'v/7c1bebf98598/css/worldmap.css',
    find: '.wm-col-world{flex:none;width:232px}',
    replace: '.wm-col-world{flex:none;width:244px}' },
  { id: 'worldmap-large-art', file: 'v/7c1bebf98598/css/worldmap.css',
    find: '.wm-art{position:relative;flex:none;width:634px;height:409px;background:no-repeat 0 0 / 100% 100%;overflow:hidden}',
    replace: '.wm-art{position:relative;flex:none;width:812px;height:550px;background:no-repeat 0 0 / 100% 100%;overflow:hidden}' },
  { id: 'worldmap-large-card', file: 'v/7c1bebf98598/css/worldmap.css',
    find: '.wm-card{flex:none;width:232px;height:168px;padding:6px 10px;overflow:hidden}.wm-card:before{border:none;background:url(../../../art/program526/skin/ui.tse/ui.map.portal.ui.png?Ver=3grje-dm5ix4ae3mds) no-repeat 0 0}',
    replace: '.wm-card{flex:none;width:244px;height:184px;padding:7px 11px;overflow:hidden}.wm-card:before{border:none;background:url(../../../art/program526/skin/ui.tse/ui.map.portal.ui.png?Ver=3grje-dm5ix4ae3mds) no-repeat 0 0 / 100% 100%}' +
      '.iu-portal{z-index:9999!important}' +
      '.wm-art{transition:background-image .18s ease}' +
      '.wm-node{background-position:50% 0!important;background-size:contain!important;transition:transform .14s ease,filter .14s ease}' +
      '.wm-node.is-wmlandmark:not(.has-art){display:flex;align-items:center;justify-content:center;padding:0 6px;border-radius:10px;border:1px solid rgba(245,214,128,.65);background:rgba(28,18,8,.82);color:#fff2c6;font-size:11px;font-weight:700}' +
      '.wm-node.has-art{background-color:transparent!important;border:none!important;box-shadow:none!important;padding:0!important}' +
      '.wm-node:hover{transform:translateY(-2px) scale(1.04);filter:brightness(1.08);z-index:4}' +
      '.wm-node.is-here{filter:drop-shadow(0 0 8px rgba(96,255,140,.85));z-index:4}' +
      '.wm-realm-bar{position:absolute;left:12px;top:6px;right:12px;z-index:6;display:flex;align-items:center;justify-content:center;gap:6px;pointer-events:auto;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}' +
      '.wm-realm-btn{height:24px;padding:0 11px;border-radius:12px;border:1px solid rgba(112,76,28,.85);background:linear-gradient(180deg,rgba(56,36,14,.92),rgba(26,16,6,.95));color:#eddab4;font-size:11px;font-weight:800;cursor:pointer;box-shadow:0 2px 7px rgba(0,0,0,.65),inset 0 1px 0 rgba(255,232,172,.22);transition:all .15s}' +
      '.wm-realm-btn:hover{border-color:#ffe596;color:#fff;transform:translateY(-1px)}' +
      '.wm-realm-btn.is-on{border-color:#ffe79e;background:linear-gradient(180deg,#9c6612,#523306);color:#fff9e6;box-shadow:0 2px 10px rgba(0,0,0,.75),0 0 12px rgba(255,208,96,.46)}' +
      '.wm-art .wm-here{z-index:5}' },
  { id: 'worldmap-large-media', file: 'v/7c1bebf98598/css/worldmap.css',
    find: '@media(max-width:920px),(max-height:520px){.wm-window{zoom:.82}}@media(max-width:760px),(max-height:430px){.wm-window{zoom:.66}}',
    replace: '@media(max-width:1120px),(max-height:640px){.wm-window{zoom:.84}}@media(max-width:900px),(max-height:510px){.wm-window{zoom:.68}}' },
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
  const cache = new Map();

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
