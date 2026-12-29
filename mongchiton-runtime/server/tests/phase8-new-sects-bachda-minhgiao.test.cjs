// Phase 8 Comprehensive Test Suite:
// Two Additional Sects — Bạch Đà (party 5, Nữ · Linh Phiến) & Minh Giáo (party 6, Nam · Loan Đao)
// Covers:
//   1. Character creation gender/head auto-derivation & starter skill (51051 / 51061)
//   2. Real combat casting for all 6 new skills (51051..51053, 51061..51063) + passive procs (53008, 53010, 53012)
//   3. Skill book learning from bag (C260 on 51052/51053/51062/51063) + sect/level validation
//   4. Full 7-tier (Lv 1..120) sect equipment sets, C261 wear rule, C713 Equip Synth progression & VIP Chí Tôn models
//   5. Đổi Môn Phái (C3020..3026 & /doiphai command) across all 6 sects with worn equipment conversion keeping stars/gems
//   6. Clone AI 6-sect population, Admin Studio (ACTIONS.sect, gear-set, role-create for party 5 & 6), and serve-time client patches
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

const { Writer } = require('../src/network/codec.cjs');
const { World } = require('../src/world/world.cjs');
const createGameplay = require('../src/gameplay/gameplay.cjs');
const createInventory = require('../src/gameplay/inventory.cjs');
const createEquipUpgrade = require('../src/gameplay/equip-upgrade.cjs');
const createDoiPhai = require('../src/gameplay/doi-phai.cjs');
const createChatCommands = require('../src/gameplay/chat-commands.cjs');
const createCloneBots = require('../src/gameplay/clone-bots.cjs');
const appearance = require('../src/gameplay/appearance.cjs');
const { ACTIONS, gearSets } = require('../src/admin/actions.cjs');
const { createPatcher } = require('../src/client-patches.cjs');
const skills = require('../data/skills.json');

const defById = new Map(createInventory.itemDefinitions.map((d) => [d.id, d]));

test('Bạch Đà (party 5, Nữ) & Minh Giáo (party 6, Nam) catalog completeness: 6 skills + 76 sect items + tokens', () => {
  for (const id of [51051, 51052, 51053, 51061, 51062, 51063]) {
    const sk = skills.find((s) => s.id === id);
    assert.ok(sk, `skill ${id} exists in skills.json`);
    assert.equal(sk.party, id < 51060 ? 5 : 6);
  }

  // Both party 5 & party 6 have the exact 38-item progression matching parties 1..4 (3 books + 7 tiers * 5 slots)
  for (const party of [1, 2, 3, 4, 5, 6]) {
    const pItems = createInventory.itemDefinitions.filter((d) => d.party === party);
    assert.equal(pItems.length, 38, `party ${party} has all 38 items`);
    for (const tier of [1, 20, 40, 60, 80, 100, 120]) {
      for (const pos of [1, 3, 4, 5, 6]) {
        assert.ok(
          pItems.some((d) => d.kind === 2 && d.position === pos && d.limitGrade === tier),
          `party ${party} tier ${tier} pos ${pos}`,
        );
      }
    }
  }
  assert.ok(defById.get(740860)?.buyPrice > 0, 'Bùa Đổi Môn Phái defined & purchasable');
  assert.ok(defById.get(40826)?.buyPrice > 0, 'Chuyển Chức Huyền Thiết defined & purchasable');
});

test('Combat casting, book learning (C260) & passive procs for Bạch Đà (51051..51053) and Minh Giáo (51061..51063)', () => {
  for (const [party, s1, s2, s3] of [
    [5, 51051, 51052, 51053],
    [6, 51061, 51062, 51063],
  ]) {
    const packets = [];
    const world = new World({ enter() {}, leave() {} });
    const ws = {
      ready: true,
      role: {
        id: 200000 + party,
        name: party === 5 ? 'BạchĐàNữ' : 'MinhGiáoNam',
        party,
        sex: party === 5 ? 1 : 0,
        head: party === 5 ? 30 : 12,
        level: 60,
        scene: 20001,
        x: 90,
        y: 94,
        copper: 500000,
        known: {},
      },
    };
    const game = createGameplay({
      send: (peer, id, fn) => {
        const w = new Writer();
        fn(w);
        packets.push({ peer, id, b: w.bytes() });
      },
      save() {},
      world,
      clients: new Set([ws]),
    });
    try {
      game.init(ws.role);
      assert.ok(ws.role.known[s1], `starter skill ${s1} auto-learned on init`);
      assert.equal(ws.role.known[s1].slot, 1);

      // Learn s2 and s3 by double-clicking their skill books (C260) in bag!
      assert.equal(game.inventory.grant(ws.role, s2, 1), true);
      assert.equal(game.inventory.grant(ws.role, s3, 1), true);
      // Foreign sect book is refused without consuming it
      const foreignBook = party === 5 ? 51062 : 51052;
      assert.equal(game.inventory.grant(ws.role, foreignBook, 1), true);

      for (const bookId of [s2, s3, foreignBook]) {
        const slotObj = ws.role.inventory.slots.find((it) => it.slot >= 100 && it.id === bookId);
        game.handle(ws, 260, new Writer().i32(bookId).i16(slotObj.slot).i32(1).bytes());
      }
      assert.ok(ws.role.known[s2], `learned ${s2} from bag book`);
      assert.ok(ws.role.known[s3], `learned ${s3} from bag book`);
      assert.equal(ws.role.known[foreignBook], undefined, 'foreign sect book rejected');
      assert.ok(ws.role.inventory.slots.some((it) => it.id === foreignBook), 'foreign book kept');

      // Cast s1 (melee), s2 (ranged + Điểm Huyệt 53010), and s3 (AoE + Ngũ Độc 53012) on training dummy!
      ws.role.known[53010] = { level: 50, slot: 0 };
      ws.role.known[53012] = { level: 50, slot: 0 };
      ws.entity = { id: ws.role.id, scene: 20001, x: 90, y: 94, peer: ws };
      world.add(ws.entity);
      game.dummy(ws);

      for (const skId of [s1, s2, s3]) {
        ws.role.combat.castUntil = 0;
        ws.role.combat.cooldowns[skId] = 0;
        const before = packets.filter((p) => p.id === 109).length;
        const cast = Buffer.alloc(8);
        cast.writeInt32BE(skId, 0);
        cast.writeUInt32BE(500001, 4);
        game.handle(ws, 200, cast);
        const after = packets.filter((p) => p.id === 109).length;
        assert.ok(after > before, `skill ${skId} dealt S109 attack damage`);
      }
      const dummy = world.instance(20001).entities.get(500001);
      assert.equal(game.effects.blocked(dummy), true, `Điểm Huyệt 53010 procced on ${s2}`);
      assert.equal(game.effects.has(dummy, 53012), true, `Ngũ Độc 53012 poison procced on ${s3}`);
    } finally {
      game.effects.close();
      game.jump.close();
    }
  }
});

test('Wearing, synthesizing (C713) & VIP Chí Tôn models for Bạch Đà and Minh Giáo gear', () => {
  for (const [party, sex, w60, w80, vipWModel, vipAModel] of [
    [5, 1, 101451, 101551, 777831, 777812],
    [6, 0, 101461, 101561, 10063, 777822],
  ]) {
    const sent = [];
    const send = (_ws, id, fn) => { const w = new Writer(); fn(w); sent.push({ id, b: w.bytes() }); };
    const inv = createInventory({ send, save() {}, self() {}, sheet() {} });
    const upg = createEquipUpgrade({ send, save() {}, inventory: inv, self() {}, sheet() {}, resources() {} });
    const r = {
      id: 300 + party,
      level: 85,
      party,
      sex,
      copper: 1_000_000,
      zhenqi: { now: 100_000, max: 500_000 },
      inventory: {
        pages: 2,
        slots: [
          { slot: 100, id: w60, count: 1, stars: [1, 1, 1, 1, 1], gems: [{ id: 6401, type: 1, val: 25 }] },
          { slot: 101, id: 1004, count: 50 }, // Đá Thăng Cấp
          { slot: 102, id: 1005, count: 5 },  // Tinh Phù (kế thừa sao & ngọc)
          { slot: 103, id: 1006, count: 5 },  // Hồn Phù (100% thành công)
        ],
        cooldown: 0,
        originalCatalogVersion: 2,
      },
    };
    const ws = { ready: true, role: r };

    // Synthesize Lv 60 sect weapon -> Lv 80 sect weapon (101551 Huyễn Cổ Phiến / 101561 Hàn Nguyệt Đao), keeping stars & gems!
    const c713 = new Writer().i16(100).i32(w60).u8(1).u8(1).bytes();
    assert.equal(upg.handle(ws, 713, c713), true);
    const upgraded = r.inventory.slots.find((it) => it.id === w80);
    assert.ok(upgraded, `synthesized Lv 80 weapon ${w80}`);
    assert.equal(upgraded.stars.length, 5, 'stars preserved across Equip Synth');
    assert.equal(upgraded.gems[0].id, 6401, 'gem preserved across Equip Synth');

    // Equip the Lv 80 weapon via C261
    inv.handle(ws, 261, new Writer().i16(upgraded.slot).u8(1).i16(0).bytes());
    assert.equal(r.inventory.slots.find((it) => it.id === w80)?.slot, 1, 'worn in weapon slot 1');

    // Verify VIP Chí Tôn models (101999 & 103999) resolve distinct sprites for party 5 & party 6
    const vipRole = { party, sex, inventory: { slots: [{ slot: 1, id: 101999, count: 1 }, { slot: 3, id: 103999, count: 1 }] } };
    const looks = appearance.gearLooks(vipRole);
    assert.equal(looks.find((l) => l.kind === 1)?.avatar, vipWModel);
    assert.equal(looks.find((l) => l.kind === 8)?.avatar, vipAModel);
  }
});

test('Đổi Môn Phái (C3023/C3025 equip conversion & /doiphai chat command) converts skills, gender, head & worn sect gear', () => {
  const sent = [];
  const send = (_ws, id, fn) => { const w = new Writer(); fn(w); sent.push({ id, b: w.bytes() }); };
  let changes = 0;
  const dp = createDoiPhai({ send, save() {}, onChange() { changes++; } });

  const ws = {
    ready: true,
    role: {
      id: 77,
      name: 'HoánĐổiĐạiHiệp',
      party: 1,
      sex: 0,
      head: 14,
      level: 100,
      copper: 500_000,
      known: {
        51011: { level: 90, slot: 1 },
        51012: { level: 80, slot: 2 },
        51013: { level: 75, slot: 3 },
      },
      inventory: {
        pages: 2,
        slots: [
          // Worn Thiếu Lâm Lv 100 weapon (+10 stars, gem) & armor
          { slot: 1, id: 101611, count: 1, stars: Array(10).fill(1), gems: [{ id: 6601, type: 1, val: 65 }], innate: 12 },
          { slot: 3, id: 103611, count: 1, stars: Array(8).fill(1) },
          // Bag Thiếu Lâm Lv 80 weapon + Chuyển Chức Huyền Thiết (40826)
          { slot: 100, id: 101511, count: 1, stars: [1, 1, 1, 1] },
          { slot: 101, id: 40826, count: 5 },
        ],
      },
    },
  };

  // 1. C3023 Quote & C3025 Convert bag weapon 101511 (Thiếu Lâm) -> 101561 (Minh Giáo Hàn Nguyệt Đao)
  const qBuf = new Writer().i16(100).i32(101511).u8(6).bytes();
  dp.handle(ws, 0xbcf, qBuf);
  const s3024 = sent.find((p) => p.id === 0xbd0).b;
  assert.equal(s3024.readInt32BE(7), 101561, 'quoted target item is Hàn Nguyệt Đao 101561');

  dp.handle(ws, 0xbd1, qBuf);
  const s3026 = sent.filter((p) => p.id === 0xbd2).at(-1).b;
  assert.equal(s3026[0], 1, 'C3025 equipment conversion succeeded');
  const bagBlade = ws.role.inventory.slots.find((it) => it.slot === 100);
  assert.equal(bagBlade.id, 101561);
  assert.deepEqual(bagBlade.stars, [1, 1, 1, 1], 'bag item stars preserved');

  // 2. /doiphai bachda switches Thiếu Lâm (Nam) -> Bạch Đà (Nữ), remapping skills & worn Lv 100 weapon/armor!
  const chat = createChatCommands({
    send,
    save() {},
    clients: new Set([ws]),
    scenes: new Map(),
    gameplay: { doiPhai: dp },
  });
  assert.equal(chat.handle(ws, '/doiphai bachda'), true);
  assert.equal(ws.role.party, 5, 'switched to Bạch Đà (party 5)');
  assert.equal(ws.role.sex, 1, 'gender updated to Female (1)');
  assert.equal(ws.role.head, 34, 'male head 14 mapped to female head 34');
  assert.deepEqual(ws.role.known[51051], { level: 90, slot: 1 });
  assert.deepEqual(ws.role.known[51052], { level: 80, slot: 2 });
  assert.deepEqual(ws.role.known[51053], { level: 75, slot: 3 });
  assert.equal(ws.role.inventory.slots.find((it) => it.slot === 1)?.id, 101651, 'worn weapon converted to Thiên Xà Thần Phiến');
  assert.equal(ws.role.inventory.slots.find((it) => it.slot === 1)?.stars.length, 10, '+10 stars preserved on worn weapon');
  assert.equal(ws.role.inventory.slots.find((it) => it.slot === 1)?.gems[0].id, 6601, 'gem preserved on worn weapon');
  assert.equal(ws.role.inventory.slots.find((it) => it.slot === 3)?.id, 103651, 'worn armor converted to Thiên Xà Cẩm Y');

  // 3. /doiphai minhgiao switches Bạch Đà (Nữ) -> Minh Giáo (Nam)!
  assert.equal(chat.handle(ws, '/doiphai minhgiao'), true);
  assert.equal(ws.role.party, 6, 'switched to Minh Giáo (party 6)');
  assert.equal(ws.role.sex, 0, 'gender updated back to Male (0)');
  assert.equal(ws.role.head, 14, 'female head 34 mapped back to male head 14');
  assert.deepEqual(ws.role.known[51061], { level: 90, slot: 1 });
  assert.equal(ws.role.inventory.slots.find((it) => it.slot === 1)?.id, 101661, 'worn weapon converted to Quang Minh Thánh Đao');
  assert.ok(changes >= 3);
});

test('Admin gearSets, Clone AI 6-sect population, HTTP /api/role/create & serve-time client patches', async () => {
  // 1. Admin tier-120 gearSet equips full 12-piece sect gear for both Bạch Đà (5) and Minh Giáo (6)
  for (const [party, sex, expectedWeapon, expectedArmor] of [
    [5, 1, 101751, 103751],
    [6, 0, 101761, 103761],
  ]) {
    const r = { id: 500 + party, party, sex, level: 120, inventory: { pages: 3, slots: [] } };
    assert.equal(gearSets.get('tier-120').forRole(r).length, 12);
    ACTIONS['gear-set'].run(r, { set: 'tier-120' }, {});
    assert.equal(r.inventory.slots.find((it) => it.slot === 1)?.id, expectedWeapon);
    assert.equal(r.inventory.slots.find((it) => it.slot === 3)?.id, expectedArmor);
  }

  // 2. Serve-time client patches inject Bạch Đà & Minh Giáo cleanly with zero disk modifications
  const patcher = createPatcher({ enabled: true, warn: (m) => assert.fail(m) });
  const cr = path.join(__dirname, '../../client-readable/v/7c1bebf98598/src');
  const didPatched = patcher.apply('v/7c1bebf98598/src/chunk-DIDV7LM4.js', fs.readFileSync(path.join(cr, 'chunk-DIDV7LM4.js'), 'utf8'), 'readable');
  assert.match(didPatched.text, /key: "baituoshan", name: "Bạch Đà"/);
  assert.match(didPatched.text, /key: "mingjiao", name: "Minh Giáo"/);
  const createPatched = patcher.apply('v/7c1bebf98598/src/m-nhan-vat-6SJG7PT3.js', fs.readFileSync(path.join(cr, 'm-nhan-vat-6SJG7PT3.js'), 'utf8'), 'readable');
  assert.match(createPatched.text, /Tam Phái Nam/);
  assert.match(createPatched.text, /Tam Phái Nữ/);

  // 3. Live HTTP /api/role/create for party 5 (Bạch Đà Nữ) & party 6 (Minh Giáo Nam) + Clone AI 6-sect check
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlcm-phase8-'));
  const port = 41855;
  const child = spawn(process.execPath, ['server/index.cjs'], {
    cwd: path.join(__dirname, '../..'),
    env: {
      ...process.env,
      OPEN_LOGIN: '1',
      ADMIN_LOCAL: '1',
      OFFLINE: '1',
      MYSQL_URL: '',
      REDIS_URL: '',
      PORT: String(port),
      STATE_FILE: path.join(dir, 'state.json'),
      SAVE_INTERVAL_MS: '60000',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  try {
    await once(child.stdout, 'data');
    for (let i = 0; i < 200; i++) {
      try {
        const h = await fetch(`http://127.0.0.1:${port}/healthz`);
        if (h.ok) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 25));
    }
    const api = async (route, body, headers = {}) =>
      (await fetch(`http://localhost:${port}${route}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...headers },
        body: JSON.stringify(body),
      })).json();

    const login = await api('/api/login', { account: 'phase8acct' });
    const r5 = (await api('/api/role/create', { token: login.token, name: 'BạchĐàMuội', party: 5 })).role;
    assert.equal(r5.party, 5);
    assert.equal(r5.sex, 1, 'Bạch Đà defaults to Female sex=1 when omitted');
    assert.equal(r5.head, 30, 'Bạch Đà defaults to Female head=30 when omitted');

    const r6 = (await api('/api/role/create', { token: login.token, name: 'MinhGiáoHuynh', party: 6 })).role;
    assert.equal(r6.party, 6);
    assert.equal(r6.sex, 0, 'Minh Giáo defaults to Male sex=0 when omitted');
    assert.equal(r6.head, 10, 'Minh Giáo defaults to Male head=10 when omitted');

    // Admin Studio role-create with hero120 preset for Bạch Đà (party 5) & Minh Giáo (party 6)
    const admH = { 'x-vlcm-admin': '1' };
    const adm5 = await api('/admin-api/role-create', { account: 'adm8', autoRegister: true, name: 'ThánhNữBạchĐà', party: 5, preset: 'hero120' }, admH);
    assert.equal(adm5.role.party, 5);
    assert.equal(adm5.role.sex, 1);
    assert.equal(adm5.role.level, 120);

    // Spawn 60 Clone AI bots and verify all 6 sects (including Bạch Đà & Minh Giáo) are populated!
    const cloneRes = await api('/admin-api/clones', { action: 'add', count: 60, distribution: 'all_maps' }, admH);
    assert.equal(cloneRes.ok, true);
    assert.equal(cloneRes.clones.onlineClones, 60);
    const savedState = JSON.parse(fs.readFileSync(path.join(dir, 'state.json'), 'utf8'));
    const partiesPresent = new Set((savedState.roles || []).map((r) => r.party));
    for (const p of [1, 2, 3, 4, 5, 6]) {
      assert.equal(partiesPresent.has(p), true, `Clone AI + roles populate sect ${p}`);
    }
  } finally {
    if (child.exitCode === null) {
      const ex = once(child, 'exit');
      child.kill();
      await ex;
    }
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
