const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createPatcher } = require('../src/client-patches.cjs');
const { loadScenes } = require('../src/world/scene-layers.cjs');
const extraMaps = require('../src/gameplay/extra-maps.cjs');
const { createVirtualMapAssets, resAssetFileName } = require('../src/world/virtual-map-assets.cjs');

const ROOT = path.resolve(__dirname, '../..');
const READABLE_ROOT = path.join(ROOT, 'client-readable');

test('Phase 13: WebGL2 GLSL ES 3.00 5-tap CAS + Filmic HDR + Torchlight shader compiles valid source & integer camera snap', () => {
  const warnings = [];
  const patcher = createPatcher({ enabled: true, warn: (m) => warnings.push(m) });
  const glFile = 'v/7c1bebf98598/src/chunk-ORW3IGBX.js';
  const raw = fs.readFileSync(path.join(READABLE_ROOT, glFile), 'utf8');
  const patched = patcher.apply(glFile, raw, 'readable');
  assert.deepEqual(warnings, []);

  assert.match(patched.text, /uniform vec4 u_fx;/);
  assert.match(patched.text, /uniform vec2 u_res;/);
  assert.match(patched.text, /vec4 vlSample\(int idx, vec2 p\)/);
  assert.match(patched.text, /\["setFx"\]\(c, d, f, g = 0\)/);
  assert.match(patched.text, /this\._camX = Math\.round\(c\)/);

  // Extract Q(c) shader generator and execute Q(16) to verify valid GLSL structure & balanced braces
  const qStart = patched.text.indexOf('function Q(c)');
  const oStart = patched.text.indexOf('function O(c, d, f)');
  assert.ok(qStart > 0 && oStart > qStart, 'found Q(c) in chunk-ORW3IGBX.js');
  const fnSrc = patched.text.slice(qStart, oStart) + '\n;Q(16);';
  const glsl = vm.runInNewContext(fnSrc);
  assert.match(glsl, /^#version 300 es\n/);
  assert.match(glsl, /vec4 vlSample\(int idx, vec2 p\) \{\n    if \(idx == 0\) return texture\(u_tex\[0\], p\);/);
  assert.match(glsl, /else if \(idx == 15\) return texture\(u_tex\[15\], p\);/);
  assert.match(glsl, /vec3 wCas = -sqrt\(amp\)/);
  assert.match(glsl, /col = clamp\(norm, 0\.0, 1\.0\) \* a;/);
  const opens = (glsl.match(/\{/g) || []).length;
  const closes = (glsl.match(/\}/g) || []).length;
  assert.equal(opens, closes, 'GLSL fragment shader braces are strictly balanced');
});

test('Phase 13: Modern 6-Sect Retina sprites, Portal web-face AVIF/WebP, Minimap & Modern WorldMap fixes', () => {
  const warnings = [];
  const patcher = createPatcher({ enabled: true, warn: (m) => warnings.push(m) });

  for (const [rel, pattern] of [
    ['v/7c1bebf98598/src/chunk-L26IDQ3S.js', /"nv-p-mingjiao"/],
    ['v/7c1bebf98598/src/chunk-YGQD45YV.js', /!\s*\/\^\(custom_\|mega_\)\/\.test\(ay\.pathName\)/],
    ['v/7c1bebf98598/src/m-bando-PEA54QVI.js', /a5\.offsetWidth \|\| 812/],
    ['v/7c1bebf98598/src/main.js', /4K CAS\+HDR/],
  ]) {
    const src = fs.readFileSync(path.join(READABLE_ROOT, rel), 'utf8');
    const out = patcher.apply(rel, src, 'readable');
    assert.match(out.text, pattern, `expected patch pattern in ${rel}`);
  }
  assert.deepEqual(warnings, []);

  const { scenes } = loadScenes(
    path.join(ROOT, 'resolved-data/scene'),
    [
      path.join(ROOT, 'resolved-data/scene-29ee050459b0'),
      path.join(ROOT, 'server/data/extra-scenes'),
    ].filter((d) => fs.existsSync(d)),
  );
  const vma = createVirtualMapAssets({ scenes, extraMapSpecs: extraMaps.EXTRA_MAP_SPECS });

  // All 6 sects' web-face WebP + new AVIF portraits & @2x Retina buttons must resolve with proper Content-Type
  for (const sect of ['gumu', 'taohua', 'baituoshan', 'mingjiao']) {
    const avif = vma.serve(`v/7c1bebf98598/img/brand/web-face-${sect}.avif`, null);
    assert.ok(avif && avif.data.length > 500, `missing web-face-${sect}.avif`);
    assert.equal(avif.contentType, 'image/avif');

    const webp = vma.serve(`v/7c1bebf98598/img/brand/web-face-${sect}.webp`, null);
    assert.ok(webp && webp.data.length > 500, `missing web-face-${sect}.webp`);
    assert.equal(webp.contentType, 'image/webp');

    const vresWebp = vma.serve(resAssetFileName(vma.key, `img/brand/web-face-${sect}.webp`), null);
    assert.ok(vresWebp && vresWebp.data.length > 500, `missing .vres for web-face-${sect}.webp`);
  }

  for (const btn of [
    'img/brand/m-nv-p-baituoshan.webp',
    'img/brand/m-nv-ps-baituoshan.webp',
    'img/brand/m-nv-p-mingjiao.webp',
    'img/brand/m-nv-ps-mingjiao.webp',
    'img/brand/m-nv-ps-gumu.webp',
  ]) {
    const hit = vma.serve(`v/7c1bebf98598/${btn}`, null);
    assert.ok(hit && hit.data.length > 2000, `missing @2x Retina button ${btn}`);
    assert.equal(hit.contentType, 'image/webp');
  }

  const ico = vma.serve('res/data/ico_big/ico2166.png', null);
  assert.ok(ico && ico.data.length > 500, 'ico2166.png fallback served');
  assert.equal(ico.contentType, 'image/png');

  const customMbd = vma.serve('v/7c1bebf98598/img/brand/m-bd-custom_vutru_tamthaptamthien.webp', null);
  assert.ok(customMbd && customMbd.data.length > 5000, 'modern minimap fallback m-bd-custom_* served');
});
