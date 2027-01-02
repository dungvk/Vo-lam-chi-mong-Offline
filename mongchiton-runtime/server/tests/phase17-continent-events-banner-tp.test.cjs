const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const createWorldEvents = require('../src/gameplay/world-events.cjs');
const createChatCommands = require('../src/gameplay/chat-commands.cjs');
const { PATCHES, createPatcher } = require('../src/client-patches.cjs');
const worldEventsCfg = require('../data/world-events.json');

const ROOT = path.resolve(__dirname, '../..');

test('Phase 17: Scheduled continent events (Thiên Kiếp Bảo Rương & Tinh Hà Thần Thú) run on 20315..20326 with live coords & hourly trigger', () => {
  const thienKiep = worldEventsCfg.events.find(e => e.key === 'thien_kiep_ruong');
  const tinhHa = worldEventsCfg.events.find(e => e.key === 'tinh_ha_than_thu');
  assert.ok(thienKiep, 'missing thien_kiep_ruong event');
  assert.ok(tinhHa, 'missing tinh_ha_than_thu event');
  assert.deepEqual([...thienKiep.scenes].sort((a, b) => a - b), [20315, 20316, 20317, 20318]);
  assert.deepEqual([...tinhHa.scenes].sort((a, b) => a - b), [20323, 20324, 20325, 20326]);
  assert.ok(thienKiep.scheduleHours.length >= 4 && tinhHa.scheduleHours.length >= 4);

  const broadcasts = [];
  const scenes = new Map([
    [20315, { id: 20315, name: 'Tây Vực Lâu Lan', w: 320, h: 320 }],
    [20316, { id: 20316, name: 'Trường Bạch Tuyết Lĩnh', w: 320, h: 320 }],
    [20317, { id: 20317, name: 'Nhạn Môn Thảo Nguyên', w: 320, h: 320 }],
    [20318, { id: 20318, name: 'Cửu Châu Vân Mộng', w: 320, h: 320 }],
    [20323, { id: 20323, name: 'Cửu Thiên Tinh Hà', w: 320, h: 320 }],
    [20324, { id: 20324, name: 'Thái Cổ Bất Chu Sơn', w: 360, h: 360 }],
    [20325, { id: 20325, name: 'Thiên Địa Huyền Hoàng', w: 320, h: 320 }],
    [20326, { id: 20326, name: 'Hỗn Độn Khai Thiên', w: 360, h: 360 }],
  ]);
  const actorsByScene = new Map([...scenes.keys()].map(id => [id, new Map()]));
  let fakeNow = new Date(2027, 0, 2, 10, 5, 0).getTime(); // 10:05 local -> thien_kiep_ruong slot

  const we = createWorldEvents({
    enabled: true,
    send() {},
    clients: new Set(),
    world: { add() {}, remove() {}, observers: () => [] },
    collision: { maps: new Map() },
    scenes,
    actorsOf: (id) => actorsByScene.get(id),
    broadcast: (m) => broadcasts.push(m),
    now: () => fakeNow,
  });

  // Auto-tick at 10:05 launches thien_kiep_ruong with exact coordinates in broadcast & status
  we.tick();
  const st1 = we.status();
  assert.equal(st1.activeEvent?.key, 'thien_kiep_ruong');
  assert.equal(st1.activeEvent.primaryScene, 20318);
  assert.ok(Number.isFinite(st1.activeEvent.primaryX) && Number.isFinite(st1.activeEvent.primaryY));
  assert.match(broadcasts[0], new RegExp(`\\(${st1.activeEvent.primaryX}:${st1.activeEvent.primaryY}\\)`));
  assert.match(broadcasts[0], /\/sukien tp/);

  // Re-ticking within the same hour does not re-trigger the scheduled slot
  const countBefore = broadcasts.length;
  we.stopMapEvent(true);
  we.tick();
  assert.notEqual(we.status().activeEvent?.key, 'thien_kiep_ruong', 'same hour slot must not double-fire');
  assert.ok(broadcasts.length >= countBefore);

  // Advance to 12:05 -> tinh_ha_than_thu launches automatically on 20323..20326
  fakeNow = new Date(2027, 0, 2, 12, 5, 0).getTime();
  we.tick();
  const st2 = we.status();
  assert.equal(st2.activeEvent?.key, 'tinh_ha_than_thu');
  assert.equal(st2.activeEvent.primaryScene, 20323);
  assert.ok(st2.activeEvent.scheduleHours.includes(12));
  assert.ok(Number.isFinite(st2.activeEvent.primaryX) && Number.isFinite(st2.activeEvent.primaryY));
});

test('Phase 17: /sukien tp lands next to active event coordinates and HUD banner supports click-to-fly', () => {
  const sent = [];
  const scenes = new Map([[20323, { id: 20323, name: 'Cửu Thiên Tinh Hà', w: 320, h: 320 }]]);
  const ws = {
    ready: true,
    isBot: false,
    entity: { x: 10, y: 10, scene: 20323 },
    role: { id: 77, name: 'HiệpKhách', scene: 20323, x: 10, y: 10 },
  };
  const chat = createChatCommands({
    send: (_ws, op, fn) => {
      const vals = [];
      const w = {
        i32(v) { vals.push(['i32', v]); return w; },
        i16(v) { vals.push(['i16', v]); return w; },
        u8(v) { vals.push(['u8', v]); return w; },
        u32(v) { vals.push(['u32', v]); return w; },
        str(v) { vals.push(['str', v]); return w; },
      };
      if (typeof fn === 'function') fn(w);
      sent.push({ op, vals });
    },
    clients: new Set([ws]),
    scenes,
    collision: { maps: new Map([[20323, { solid: () => false }]]) },
    gameplay: {
      duel: { inDuel: () => false, logout() {} },
      meditation: { stop() {} },
      auto: { stop() {} },
      jump: { stop() {} },
      worldEvents: {
        status: () => ({
          activeEvent: {
            key: 'tinh_ha_than_thu',
            name: 'Tinh Hà Thần Thú',
            primaryScene: 20323,
            primaryMap: 'Cửu Thiên Tinh Hà',
            primaryX: 160,
            primaryY: 156,
            expBonus: 3.5,
            secondsLeft: 600,
          },
          goldenBosses: [],
        }),
      },
    },
    transfer: (peer, sceneId) => { peer.role.scene = sceneId; return true; },
    save() {},
  });

  const handled = chat.handle(ws, '/sukien tp');
  assert.equal(handled, true);
  assert.equal(ws.role.scene, 20323);
  assert.ok(Math.abs(ws.role.x - 160) <= 2 && Math.abs(ws.role.y - 156) <= 2, 'teleports right next to event coords');
  const posPkt = sent.find(s => s.op === 102);
  assert.ok(posPkt, 'sends S102 position update');
  assert.equal(posPkt.vals[1][1], ws.role.x);
  assert.equal(posPkt.vals[2][1], ws.role.y);

  // Verify client-patches banner shows (X:Y) and makes evText clickable to send /sukien tp
  const warnings = [];
  const patcher = createPatcher({ warn: m => warnings.push(m) });
  const mainRel = PATCHES.find(p => p.id === 'hd-graphics-studio').file;
  const mainOut = patcher.apply(mainRel, fs.readFileSync(path.join(ROOT, 'client-readable', mainRel), 'utf8'), 'readable');
  assert.deepEqual(warnings, []);
  assert.match(mainOut.text, /evText\.addEventListener\("click", \(\) => sendCmd\("\/sukien tp"\)\)/);
  assert.match(mainOut.text, /ev\.primaryX \+ ":" \+ ev\.primaryY/);
  assert.match(mainOut.text, /evJoinBtn\.title = "Click bay ngay tới "/);
});
