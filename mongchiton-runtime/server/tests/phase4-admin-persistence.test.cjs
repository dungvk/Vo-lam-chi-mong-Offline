const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs/promises');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { ACTIONS, AdminError } = require('../src/admin/actions.cjs');
const skills = require('../data/skills.json');

const ROOT = path.resolve(__dirname, '../..');
const TOKEN = 'phase4-admin-token-0123456789';

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => resolve(p));
    });
  });
}

async function bootServer(stateFile, extraEnv = {}) {
  const port = await freePort();
  const child = spawn(process.execPath, ['server/index.cjs'], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      STATE_FILE: stateFile,
      ADMIN_TOKEN: TOKEN,
      ADMIN_LOCAL: '',
      ADMIN_REMOTE: '',
      OPEN_LOGIN: '1',
      MYSQL_URL: '',
      REDIS_URL: '',
      OFFLINE: '1',
      ...extraEnv,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/healthz`);
      if (r.ok) break;
    } catch {}
    await new Promise(r => setTimeout(r, 120));
  }
  const adminApi = async (route, body) => {
    const res = await fetch(`http://127.0.0.1:${port}/admin-api/${route}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        Authorization: 'Bearer ' + TOKEN,
        'X-VLCM-Admin': '1',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const isJson = (res.headers.get('content-type') || '').includes('application/json') && !route.startsWith('backups/download');
    return { status: res.status, headers: res.headers, body: isJson ? await res.json() : await res.text() };
  };
  const stop = async () => {
    if (child.exitCode === null) {
      const exited = once(child, 'exit');
      child.kill();
      await exited;
    }
  };
  return { port, child, adminApi, stop };
}

test('Admin sect action converts learned sect skills across all 6 sects (including Bạch Đà & Minh Giáo) and rejects invalid sects', () => {
  const p1 = skills.filter(s => s.party === 1).sort((a, b) => a.needLevel - b.needLevel || a.mode - b.mode);
  const p3 = skills.filter(s => s.party === 3).sort((a, b) => a.needLevel - b.needLevel || a.mode - b.mode);
  const p5 = skills.filter(s => s.party === 5).sort((a, b) => a.needLevel - b.needLevel || a.mode - b.mode);
  const p6 = skills.filter(s => s.party === 6).sort((a, b) => a.needLevel - b.needLevel || a.mode - b.mode);

  const role = {
    id: 1,
    name: 'ChuyểnPháiTest',
    party: 1,
    sex: 0,
    head: 12,
    known: {
      [p1[0].id]: { level: 85, slot: 1 },
      [p1[2].id]: { level: 60, slot: 3 },
      50000: { level: 1, slot: 0 },
    },
  };

  assert.throws(() => ACTIONS.sect.run(role, { party: 0 }), AdminError, 'invalid sect 0 must be rejected');
  assert.throws(() => ACTIONS.sect.run(role, { party: 7 }), AdminError, 'invalid sect 7 must be rejected');
  assert.equal(role.party, 1);

  const msg = ACTIONS.sect.run(role, { party: 3 });
  assert.match(msg, /Cổ Mộ/);
  assert.equal(role.party, 3);
  assert.equal(role.sex, 1);
  assert.equal(role.known[p1[0].id], undefined, 'old Thiếu Lâm skill removed');
  assert.deepEqual(role.known[p3[0].id], { level: 85, slot: 1 }, 'mapped to Cổ Mộ slot 0 skill');
  assert.deepEqual(role.known[p3[2].id], { level: 60, slot: 3 }, 'mapped to Cổ Mộ slot 2 skill');
  assert.equal(role.known[50000].level, 1, 'shared skill preserved');

  const msg5 = ACTIONS.sect.run(role, { party: 5 });
  assert.match(msg5, /Bạch Đà/);
  assert.equal(role.party, 5);
  assert.equal(role.sex, 1);
  assert.deepEqual(role.known[p5[0].id], { level: 85, slot: 1 }, 'mapped to Bạch Đà Linh Xà Phiến Pháp');
  assert.deepEqual(role.known[p5[2].id], { level: 60, slot: 3 }, 'mapped to Bạch Đà Vạn Xà Phệ Hồn');

  const msg6 = ACTIONS.sect.run(role, { party: 6 });
  assert.match(msg6, /Minh Giáo/);
  assert.equal(role.party, 6);
  assert.equal(role.sex, 0);
  assert.deepEqual(role.known[p6[0].id], { level: 85, slot: 1 }, 'mapped to Minh Giáo Thánh Hỏa Đao Pháp');
  assert.deepEqual(role.known[p6[2].id], { level: 60, slot: 3 }, 'mapped to Minh Giáo Quang Minh Thánh Hỏa Trận');
});

test('Admin Forge, Amulet/Biguan/Passes, Server Config Persistence across restart & Snapshot Backup/Restore', { timeout: 30000 }, async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'vlcm-phase4-'));
  const stateFile = path.join(tmpDir, 'state.json');

  let srv = await bootServer(stateFile);
  let createdRoleId = 0;
  let snapshotName = '';
  try {
    // 1. Verify catalog exposes forge metadata
    const cat = await srv.adminApi('catalog');
    assert.equal(cat.status, 200);
    assert.equal(cat.body.forge.maxStars, 15);
    assert.ok(cat.body.forge.gems.length >= 6);

    // 2. Create character, equip Chí Tôn Thần Kiếm (101999) and forge +15 + gems + opts
    const created = await srv.adminApi('role-create', {
      account: 'forgeacc',
      password: 'password123',
      name: 'ThầnRènChíTôn',
      party: 1,
      preset: 'normal',
      autoRegister: true,
    });
    assert.equal(created.status, 200, created.body?.error);
    createdRoleId = created.body.role.id;

    assert.equal((await srv.adminApi(`roles/${createdRoleId}/item-add`, { itemId: 101999, equip: true })).status, 200);
    const forged = await srv.adminApi(`roles/${createdRoleId}/equip-forge`, {
      slot: 1,
      stars: 15,
      innate: 10,
      ascend: 5,
      gems: [6101, 6102, 6104],
      opts: [{ type: 1, val: 3500 }, { type: 5, val: 18000 }],
    });
    assert.equal(forged.status, 200, forged.body?.error);
    const sword = forged.body.role.worn.find(w => w.slot === 1);
    assert.equal(sword.stars, 15);
    assert.equal(sword.innate, 10);
    assert.equal(sword.ascend, 5);
    assert.equal(sword.gems.length, 3);
    assert.equal(sword.opts.length, 2);

    // 3. Amulet, Biguan & Weekly Pass via Admin API
    const amRes = await srv.adminApi(`roles/${createdRoleId}/amulet`, { grade: 8, legend: true, relics: 5 });
    assert.equal(amRes.status, 200);
    assert.deepEqual(amRes.body.role.amulet, { grade: 8, max: 8, legend: true, relics: 5 });

    const bgRes = await srv.adminApi(`roles/${createdRoleId}/biguan`, { full: true });
    assert.equal(bgRes.status, 200);
    assert.equal(bgRes.body.role.biguan.max, 43200);
    assert.ok(bgRes.body.role.biguan.seconds >= 43195);

    const passRes = await srv.adminApi(`roles/${createdRoleId}/vng-event`, { kind: 'pass', passKind: 'weekly', days: 7 });
    assert.equal(passRes.status, 200);
    assert.equal(passRes.body.role.passes.weeklyActive, true);
    assert.equal(passRes.body.role.passes.weeklyDaysLeft, 7);

    // 4. Modify server-wide shops & event configurations
    assert.equal((await srv.adminApi('shops', { action: 'mall-add', itemId: 1213, tab: 5, price: 77, origin: 200, effect: 'Persist VIP Mall' })).status, 200);
    assert.equal((await srv.adminApi('shops', { action: 'flash-add', itemId: 3015, money: 1, price: 123, origin: 300, total: 20, perRole: 2 })).status, 200);
    assert.equal((await srv.adminApi('events', { action: 'season-mode', mode: 'Q2' })).status, 200);
    assert.equal((await srv.adminApi('events', { action: 'month-mode', mode: 8 })).status, 200);
    assert.equal((await srv.adminApi('events', { action: 'tet-toggle', enabled: false })).status, 200);
    assert.equal((await srv.adminApi('world-events', { action: 'options', rotateMinutes: 25, maxContinuousBosses: 12 })).status, 200);

    // 5. Create a Snapshot Backup & verify path-traversal protection
    const bkCreate = await srv.adminApi('backups', { action: 'create', label: 'before-delete' });
    assert.equal(bkCreate.status, 200, bkCreate.body?.error);
    assert.equal(bkCreate.body.backups.length, 1);
    snapshotName = bkCreate.body.backups[0].name;

    const dl = await srv.adminApi(`backups/download?name=${encodeURIComponent(snapshotName)}`);
    assert.equal(dl.status, 200);
    const dlParsed = JSON.parse(dl.body);
    assert.ok(Array.isArray(dlParsed.roles) && dlParsed.roles.some(r => r.id === createdRoleId));

    // Path traversal attempts must fail with 400
    assert.equal((await srv.adminApi('backups/download?name=../state.json')).status, 400);
    assert.equal((await srv.adminApi('backups', { action: 'delete', name: '../state.json' })).status, 400);

    // 6. Restart server completely and verify db.serverConfig hydrated all operator settings!
    await srv.stop();
    srv = await bootServer(stateFile);

    const evAfterRestart = await srv.adminApi('events');
    assert.equal(evAfterRestart.status, 200);
    assert.equal(evAfterRestart.body.vng.seasonMode, 'Q2', 'seasonMode persisted across restart');
    assert.equal(evAfterRestart.body.vng.monthMode, 8, 'monthMode persisted across restart');
    assert.equal(evAfterRestart.body.tet.enabled, false, 'tet enabled=false persisted across restart');
    assert.equal(evAfterRestart.body.worldEvents.rotateMinutes, 25, 'worldEvents rotateMinutes persisted across restart');
    assert.equal(evAfterRestart.body.worldEvents.maxContinuousBosses, 12);
    assert.ok(evAfterRestart.body.vipMall.some(r => r.itemId === 1213 && r.price === 77), 'custom vipMall row persisted across restart');
    assert.ok(evAfterRestart.body.flashshop.items.some(r => r.item === 3015 && r.price === 123), 'custom flashshop row persisted across restart');

    // 7. Delete character, verify 404, then restore Snapshot Backup live without restarting!
    const delRes = await srv.adminApi(`roles/${createdRoleId}/delete`, { confirmName: 'ThầnRènChíTôn' });
    assert.equal(delRes.status, 200);
    assert.equal((await srv.adminApi(`roles/${createdRoleId}`)).status, 404);

    const restoreRes = await srv.adminApi('backups', { action: 'restore', name: snapshotName });
    assert.equal(restoreRes.status, 200, restoreRes.body?.error);
    assert.ok(restoreRes.body.backups.some(b => b.name.includes('truoc-khoi-phuc')), 'auto safety backup created before restore');

    const restoredRole = await srv.adminApi(`roles/${createdRoleId}`);
    assert.equal(restoredRole.status, 200);
    assert.equal(restoredRole.body.role.name, 'ThầnRènChíTôn');
    assert.equal(restoredRole.body.role.worn.find(w => w.slot === 1).stars, 15, 'forged +15 sword restored');
    assert.equal(restoredRole.body.role.passes.weeklyActive, true, 'weekly pass restored');
  } finally {
    await srv.stop();
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
