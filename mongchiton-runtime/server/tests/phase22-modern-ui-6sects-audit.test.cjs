'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createPatcher } = require('../src/client-patches.cjs');
const { createVirtualMapAssets } = require('../src/world/virtual-map-assets.cjs');

const ROOT = path.resolve(__dirname, '../..');
const READABLE_SRC = path.join(ROOT, 'client-readable/v/7c1bebf98598/src');
const CLIENT_MIRROR = path.join(ROOT, 'client/cdn-mct.tepaylink.vn/h5');
const BUILD = 'v/7c1bebf98598/src/';

const EXPECTED_SECTS = Object.freeze({
  1: { name: 'Thiếu Lâm', key: 'shaolin', male: true },
  2: { name: 'Toàn Chân', key: 'quanzhen', male: true },
  3: { name: 'Cổ Mộ', key: 'gumu', male: false },
  4: { name: 'Đào Hoa', key: 'taohua', male: false },
  5: { name: 'Bạch Đà', key: 'baituoshan', male: false },
  6: { name: 'Minh Giáo', key: 'mingjiao', male: true },
});

function patchedChunk(patcher, fileName) {
  const raw = fs.readFileSync(path.join(READABLE_SRC, fileName), 'utf8');
  return patcher.apply(BUILD + fileName, raw, 'readable').text;
}

test('Phase 22: Modern UI chunks (m-bang-hoi, m-to-doi, m-hao-huu, m-xep-hang, m-so-sanh, m-cua-hang, m-xem-tran) resolve all 6 sects cleanly', () => {
  const warnings = [];
  const patcher = createPatcher({ warn: (m) => warnings.push(m) });
  const vma = createVirtualMapAssets({ scenes: new Map(), extraMapSpecs: [] });

  // 1. m-bang-hoi (m-bang-hoi-BOZY64WV.js -> chunk-TXRBR47T.js G / sn(party))
  const bangHoiSrc = patchedChunk(patcher, 'm-bang-hoi-BOZY64WV.js');
  assert.match(bangHoiSrc, /from "\.\/chunk-TXRBR47T\.js"/);
  const guildChunk = patchedChunk(patcher, 'chunk-TXRBR47T.js');
  const guildTableMatch = guildChunk.match(/var G = (\[[^\]]+\]);/);
  assert.ok(guildTableMatch, 'chunk-TXRBR47T.js defines guild sect table G');
  const guildSects = Function(`return ${guildTableMatch[1]}`)();
  for (const [id, meta] of Object.entries(EXPECTED_SECTS)) {
    assert.equal(guildSects[Number(id)], meta.name, `m-bang-hoi resolves party=${id}`);
  }

  // 2. m-to-doi (m-to-doi-OFXXVTK3.js -> chunk-TTMNW7ZS.js icons & names + chunk-JZXHKH7C.js / chunk-QNHFWYD3.js inspect)
  const toDoiSrc = patchedChunk(patcher, 'm-to-doi-OFXXVTK3.js');
  assert.match(toDoiSrc, /from "\.\/chunk-TTMNW7ZS\.js"/);
  assert.match(toDoiSrc, /from "\.\/chunk-JZXHKH7C\.js"/);
  const teamChunk = patchedChunk(patcher, 'chunk-TTMNW7ZS.js');
  const teamNamesMatch = teamChunk.match(/h = Object\.freeze\((\{[^}]+\})\)/);
  const teamIconsMatch = teamChunk.match(/d = Object\.freeze\((\{[\s\S]*?\})\),/);
  assert.ok(teamNamesMatch && teamIconsMatch, 'chunk-TTMNW7ZS.js defines team sect names & icons');
  const teamNames = Function(`return ${teamNamesMatch[1]}`)();
  const teamIcons = Function(`return ${teamIconsMatch[1]}`)();
  for (const [id, meta] of Object.entries(EXPECTED_SECTS)) {
    assert.equal(teamNames[Number(id)], meta.name, `m-to-doi resolves party=${id} name`);
    const icoName = teamIcons[Number(id)];
    assert.equal(icoName, `ui.login.select.char.ico.${meta.key}`);
    const assetRel = `art/program526/skin/loginui.tse/${icoName}.png`;
    const existsOnDisk = fs.existsSync(path.join(CLIENT_MIRROR, assetRel));
    const existsInVma = Boolean(vma.serve(assetRel, null));
    assert.ok(existsOnDisk || existsInVma, `m-to-doi icon ${assetRel} exists on disk or VMA`);
  }

  const formChunk = patchedChunk(patcher, 'chunk-JZXHKH7C.js');
  const charDictChunk = patchedChunk(patcher, 'chunk-QNHFWYD3.js');
  assert.match(formChunk, /en = \["无", "少林派", "全真教", "古墓派", "桃花岛", "白驼山", "明教"\]/);
  assert.match(charDictChunk, /白驼山:\s*"Bạch Đà"/);
  assert.match(charDictChunk, /明教:\s*"Minh Giáo"/);

  // 3. m-hao-huu (m-hao-huu-KETGBI5E.js -> chunk-UJGHBMCD.js xt / gt(party))
  const haoHuuSrc = patchedChunk(patcher, 'm-hao-huu-KETGBI5E.js');
  assert.match(haoHuuSrc, /from "\.\/chunk-UJGHBMCD\.js"/);
  const searchChunk = patchedChunk(patcher, 'chunk-UJGHBMCD.js');
  const searchMatch = searchChunk.match(/var xt = Object\.freeze\((\{[^}]+\})\)/);
  assert.ok(searchMatch, 'chunk-UJGHBMCD.js defines player search sect table xt');
  const searchSects = Function(`return ${searchMatch[1]}`)();
  for (const [id, meta] of Object.entries(EXPECTED_SECTS)) {
    assert.equal(searchSects[Number(id)], meta.name, `m-hao-huu search resolves party=${id}`);
  }

  // 4. m-xep-hang (m-xep-hang-S5VE7L24.js -> chunk-JDZN5XQZ.js equip fit + chunk-OZKQYQFC.js achievement compare search)
  const xepHangSrc = patchedChunk(patcher, 'm-xep-hang-S5VE7L24.js');
  assert.match(xepHangSrc, /from "\.\/chunk-JDZN5XQZ\.js"/);
  const achCompareChunk = patchedChunk(patcher, 'chunk-OZKQYQFC.js');
  const achMatch = achCompareChunk.match(/ee = Object\.freeze\((\[[^\]]+\])\)/);
  assert.ok(achMatch, 'chunk-OZKQYQFC.js defines achievement compare sect array ee');
  const achSects = Function(`return ${achMatch[1]}`)();
  for (const [id, meta] of Object.entries(EXPECTED_SECTS)) {
    assert.equal(achSects[Number(id) - 1], meta.name, `m-xep-hang / achievement compare resolves party=${id}`);
  }

  // 5. m-so-sanh (m-so-sanh-P6DP7BIZ.js -> main.js compare + chunk-JDZN5XQZ.js Kt & at + chunk-FWJWP3DG.js / chunk-E7IVD3HZ.js)
  const itemTipChunk = patchedChunk(patcher, 'chunk-JDZN5XQZ.js');
  const ktMatch = itemTipChunk.match(/Kt = (\[[^\]]+\]),/);
  const atMatch = itemTipChunk.match(/function at\(D\)\s*\{\s*return ([^;]+);\s*\}/);
  assert.ok(ktMatch && atMatch, 'chunk-JDZN5XQZ.js defines Kt and gender helper at(party)');
  const ktSects = Function(`return ${ktMatch[1]}`)();
  const isMaleSect = Function('D', `return ${atMatch[1]};`);
  for (const [id, meta] of Object.entries(EXPECTED_SECTS)) {
    assert.equal(ktSects[Number(id)], meta.name, `m-so-sanh header & item tooltip resolves party=${id}`);
    assert.equal(Boolean(isMaleSect(Number(id))), meta.male, `equip gender rule matches party=${id}`);
  }

  const powerListChunk = patchedChunk(patcher, 'chunk-FWJWP3DG.js');
  const powerDictChunk = patchedChunk(patcher, 'chunk-E7IVD3HZ.js');
  assert.match(powerListChunk, /var V = \["", "少林", "全真", "古墓", "桃花", "白驼", "明教"\]/);
  assert.match(powerDictChunk, /白驼:\s*"Bạch Đà"/);
  assert.match(powerDictChunk, /明教:\s*"Minh Giáo"/);

  // 6. Companion modern panels: m-cua-hang (6 sect shop tabs) & m-xem-tran (6 sect match emblems)
  const shopBaseChunk = patchedChunk(patcher, 'chunk-ZA7VZY6M.js');
  const modernShopChunk = patchedChunk(patcher, 'm-cua-hang-AVLKB4NM.js');
  assert.match(shopBaseChunk, /P = \[1, 2, 3, 4, 5, 6\],/);
  assert.match(shopBaseChunk, /P\.includes\(this\.store\.party\)/);
  assert.match(modernShopChunk, /buoc: am\.length > 4 \? 98\.2 : 147\.3/);

  const watchMatchChunk = patchedChunk(patcher, 'chunk-ZXMTYWOV.js');
  const watchMatchMap = watchMatchChunk.match(/var c = Object\.freeze\((\{[^}]+\})\)/);
  assert.ok(watchMatchMap, 'chunk-ZXMTYWOV.js defines watch-match sect map');
  const watchKeys = Function(`return ${watchMatchMap[1]}`)();
  for (const [id, meta] of Object.entries(EXPECTED_SECTS)) {
    assert.equal(watchKeys[Number(id)], meta.key, `m-xem-tran resolves party=${id} key`);
  }

  assert.equal(warnings.length, 0, 'zero patcher warnings');
});

test('Phase 22: Post-patch global audit ensures zero hardcoded 4-sect lookup tables remain across all client JS chunks', () => {
  const warnings = [];
  const patcher = createPatcher({ warn: (m) => warnings.push(m) });
  const files = fs.readdirSync(READABLE_SRC).filter((f) => f.endsWith('.js')).sort();

  const forbiddenFourSectLiterals = [
    /\["Thiếu Lâm",\s*"Toàn Chân",\s*"Cổ Mộ",\s*"Đào Hoa"\]/,
    /\["",\s*"Thiếu Lâm",\s*"Toàn Chân",\s*"Cổ Mộ",\s*"Đào Hoa"\]/,
    /\{\s*1:\s*"Thiếu Lâm",\s*2:\s*"Toàn Chân",\s*3:\s*"Cổ Mộ",\s*4:\s*"Đào Hoa"\s*\}/,
    /\{\s*1:\s*"shaolin",\s*2:\s*"quanzhen",\s*3:\s*"gumu",\s*4:\s*"taohua"\s*\}/,
    /\["",\s*"少林",\s*"全真",\s*"古墓",\s*"桃花"\]/,
    /"Bạch Thoát Sơn"/,
  ];

  for (const fileName of files) {
    const patched = patchedChunk(patcher, fileName);
    for (const badRe of forbiddenFourSectLiterals) {
      assert.doesNotMatch(
        patched,
        badRe,
        `${fileName} must not contain stale 4-sect table matching ${badRe}`,
      );
    }
  }
  assert.equal(warnings.length, 0, 'zero patcher warnings during full client scan');
});
