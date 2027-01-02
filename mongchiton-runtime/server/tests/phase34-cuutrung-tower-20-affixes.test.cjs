// Phase 34 — Kiểm định hệ thống Cửu Trùng Tháp 20 Tầng & Chúc Phúc Chiến Trường (Affix) ([ACTIVITY-DEPTH]):
//   1. Kiểm toán định nghĩa S240/S1442 & icon 0 lỗi 404 cho Rương Thần Khí Cửu Trùng (912301) và 4 icon Linh Phù HUD (3145/4725/3149/4721).
//   2. Thực chiến đủ 4 Linh Phù trợ chiến trong lôi đài S675 (20 Tầng): Hút Máu (hồi HP mỗi đòn), Cuồng Lôi (giật sét lan 3 quái),
//      Phản Đòn (giảm 30% sát thương & phản chấn ngược quái), Bạo Kích (+35% sát thương kèm cờ CRIT).
//   3. Chinh phục trọn vẹn Tầng 1 -> Tầng 20: tự động mở khóa cộng dồn đủ 4 Linh Phù qua các mốc 5 tầng,
//      phát thưởng 11 × Rương Thần Khí Cửu Trùng qua Phi Cáp Truyền Thư (Tầng 5/10/15/20), mở rương C260 nhận vật liệu Binh Khí,
//      và ghi kỷ lục Tầng 20/20 lên Bảng Xếp Hạng #9 (ranking.cjs C500/501/502 -> S510/511/512 & /cuutrung top).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { World } = require('../src/world/world.cjs');
const { Writer } = require('../src/network/codec.cjs');
const { CollisionMaps } = require('../src/map/collision.cjs');
const { FLAG: HIT, readAttack } = require('../src/combat/attack-packet.cjs');
const wire = require('../src/data/item-def-wire.cjs');
const { Reader } = wire;
const itemAssets = require('../src/data/items.cjs');
const createInventory = require('../src/gameplay/inventory.cjs');
const createRanking = require('../src/gameplay/ranking.cjs');
const createChatCommands = require('../src/gameplay/chat-commands.cjs');
const WaveTrial = require('../src/gameplay/wave-trial.cjs');

const ROOT = path.resolve(__dirname, '../..');
const H5 = path.join(ROOT, 'client/cdn-mct.tepaylink.vn/h5');

const SHARED_SCENES = new Map([
  [20002, require('../../resolved-data/scene/20002.json')],
  [20215, require('../../resolved-data/scene/20215.json')],
]);
const SHARED_COLLISION = new CollisionMaps(
  SHARED_SCENES,
  path.join(ROOT, 'resolved-data/map'),
  [path.join(ROOT, 'resolved-data/map-29ee050459b0')].filter((d) => fs.existsSync(d)),
);

function parseS675(buf) {
  const r = new Reader(buf);
  const id = r.i32();
  if (id === 0) return { id: 0, left: r.left };
  const out = {
    id,
    name: r.str(),
    elapsedMs: r.i32(),
    lifeMs: r.i32(),
    flags: r.u8(),
    round: r.u16(),
    rounds: r.u16(),
    killed: r.i32(),
    total: r.i32(),
    goal: r.str(),
    hint: r.str(),
    left: r.left,
  };
  return out;
}

function createHarness() {
  let clock = 1_785_000_000_000;
  const packets = [];
  const world = new World({ enter: () => {}, leave: () => {} });
  const ws = {
    ready: true,
    isLocal: true,
    role: {
      id: 340001,
      name: 'ThápChủVôSong',
      party: 4,
      sex: 1,
      head: 11,
      level: 220,
      reincarnation: 2,
      scene: 20002,
      x: 70,
      y: 72,
      copper: 5_000_000,
      wallet: { gold: 500, locked: 300 },
      zhenqi: { now: 80_000, max: 1_000_000 },
      points: [180, 120, 120, 150],
      known: { 50000: { level: 1, slot: 1 } },
      inventory: { pages: 4, slots: [] },
    },
  };
  const rivalRole = {
    id: 340002,
    name: 'CaoThủTầng12',
    party: 1,
    level: 200,
    waveTrialBest: 12,
    inventory: { pages: 4, slots: [] },
  };
  const clients = new Set([ws]);
  const allRoles = [ws.role, rivalRole];
  const send = (peer, id, fn) => {
    const w = new Writer();
    fn(w);
    packets.push({ peer, id, b: w.bytes() });
  };
  const transfer = (peer, targetScene) => {
    if (!SHARED_SCENES.has(targetScene)) return false;
    peer.role.scene = targetScene;
    return true;
  };
  const game = require('../src/gameplay/gameplay.cjs')({
    send,
    save: () => {},
    world,
    clients,
    roles: () => allRoles,
    scenes: SHARED_SCENES,
    collision: SHARED_COLLISION,
    transfer,
    enableSystemEvents: true,
    now: () => clock,
  });
  game.init(ws.role);
  ws.entity = { id: ws.role.id, scene: 20002, place: 20002, x: 70, y: 72, peer: ws };
  world.add(ws.entity);

  const chat = createChatCommands({
    send,
    clients,
    scenes: SHARED_SCENES,
    collision: SHARED_COLLISION,
    gameplay: game,
    transfer,
    save: () => {},
    now: () => clock,
  });
  const ranking = createRanking({
    send,
    roles: () => allRoles,
    clients,
    writeItem: game.inventory.writeItem,
    power: (r) => game.power(r),
  });

  function enterReadyInPlace() {
    ws.ready = true;
    ws.entity = {
      id: ws.role.id,
      scene: ws.role.scene,
      place: ws.place ? ws.place.key : ws.role.scene,
      x: ws.role.x,
      y: ws.role.y,
      peer: ws,
    };
    world.add(ws.entity);
  }

  return {
    packets,
    world,
    ws,
    rivalRole,
    game,
    chat,
    ranking,
    enterReadyInPlace,
    advanceMs: (ms) => {
      clock += ms;
    },
  };
}

test('Phase 34.1: Định nghĩa S240/S1442 cho Rương Thần Khí Cửu Trùng (912301) & 4 icon Linh Phù Chúc Phúc tồn tại 100% (0 lỗi 404)', () => {
  assert.equal(WaveTrial.TOTAL_ROUNDS, 20, 'Cửu Trùng Tháp phải có đúng 20 tầng');
  assert.deepEqual(WaveTrial.AFFIX_ORDER, ['hutmau', 'cuongloi', 'phandon', 'baokich']);

  for (const spec of Object.values(WaveTrial.AFFIX_SPECS)) {
    assert.equal(
      fs.existsSync(path.join(H5, `res/data/ico_jpg/icon_${spec.icon}.jpg`)),
      true,
      `icon_${spec.icon}.jpg của Linh Phù ${spec.key} phải tồn tại`,
    );
  }

  const defById = new Map(createInventory.itemDefinitions.map((d) => [d.id, d]));
  const chestDef = defById.get(WaveTrial.ITEM_IDS.SACRED_WEAPON_CHEST);
  assert.ok(chestDef, 'phải đăng ký Rương Thần Khí Cửu Trùng (912301) trong itemDefinitions');
  const sm = itemAssets.resolveIconSmall(chestDef);
  const bg = itemAssets.resolveIconBig(chestDef);
  assert.equal(fs.existsSync(path.join(H5, `res/data/ico_jpg/icon_${sm}.jpg`)), true);
  assert.equal(fs.existsSync(path.join(H5, `res/data/ico_big/ico${bg}.png`)), true);

  const { packets, ws, game } = createHarness();
  packets.length = 0;
  assert.equal(game.inventory.handle(ws, wire.DEF_ASK, wire.defAsk([WaveTrial.ITEM_IDS.SACRED_WEAPON_CHEST])), true);
  const s240 = packets.find((p) => p.id === wire.DEFS);
  const s1442 = packets.find((p) => p.id === wire.DEF_MORE);
  assert.ok(s240 && s1442, 'C1663 DefAsk trả đủ S240 + S1442 cho 912301');
  const defs = wire.parseDefs(s240.b);
  const more = wire.parseDefMore(s1442.b);
  assert.equal(defs[0].id, WaveTrial.ITEM_IDS.SACRED_WEAPON_CHEST);
  assert.equal(more[0].id, WaveTrial.ITEM_IDS.SACRED_WEAPON_CHEST);
  assert.equal(more[0].quality, 5);
});

test('Phase 34.2: Thực chiến đủ 4 Linh Phù trợ chiến (Hút Máu · Cuồng Lôi · Bạo Kích · Phản Đòn) trong Cửu Trùng Tháp S675', () => {
  const { packets, world, ws, game, chat, enterReadyInPlace } = createHarness();

  assert.equal(chat.handle(ws, '/cuutrung'), true);
  assert.ok(ws.place?.waveTrial, 'vào không gian riêng Cửu Trùng Tháp');
  enterReadyInPlace();
  game.tick(ws);

  const last675 = packets.filter((p) => p.id === 675).at(-1);
  assert.ok(last675, 'phát gói HUD S675');
  const hud = parseS675(last675.b);
  assert.equal(hud.left, 0, 'S675 đúng chuẩn reader client 100%');
  assert.equal(hud.round, 1);
  assert.equal(hud.rounds, 20);

  const session = game.waveTrial.sessions.get(ws.role.id);
  const getAliveMobs = () =>
    [...(world.instances.get(ws.place.key)?.entities.values() || [])]
      .map((e) => e.actor)
      .filter((a) => a && a.hp > 0 && !a.respawning);

  // 1. Chọn Linh Phù Hút Máu -> đánh 1 đòn hồi Sinh Lực thực tế
  assert.equal(chat.handle(ws, '/cuutrung phu hutmau'), true);
  assert.deepEqual(session.affixes, ['hutmau']);
  const maxHp = game.stats(ws.role).hp;
  ws.role.combat.hp = Math.floor(maxHp * 0.35);
  const hpBeforeHit = ws.role.combat.hp;
  const mob0 = getAliveMobs()[0];
  mob0.hp = 500_000;
  mob0.maxHp = 500_000;
  ws.role.x = mob0.x;
  ws.role.y = mob0.y;
  world.move(ws.entity, mob0.x, mob0.y);
  ws.role.combat.castUntil = 0;
  delete ws.role.combat.cooldowns[50000];
  assert.equal(game.handle(ws, 6, new Writer().u32(mob0.id).bytes()), true);
  assert.ok(ws.role.combat.hp > hpBeforeHit, 'Linh Phù Hút Máu hồi máu trực tiếp sau đòn đánh');

  // 2. Đổi sang Linh Phù Cuồng Lôi + Bạo Kích (mở rộng qua selectAffix) -> đánh 1 mục tiêu giật sét lan sang các quái xung quanh kèm cờ CRIT
  assert.equal(chat.handle(ws, '/cuutrung phu cuongloi'), true);
  const mobs = getAliveMobs();
  assert.ok(mobs.length >= 3);
  for (const m of mobs) {
    m.hp = 500_000;
    m.maxHp = 500_000;
  }
  packets.length = 0;
  ws.role.x = mobs[0].x;
  ws.role.y = mobs[0].y;
  world.move(ws.entity, mobs[0].x, mobs[0].y);
  ws.role.combat.castUntil = 0;
  delete ws.role.combat.cooldowns[50000];
  assert.equal(game.handle(ws, 6, new Writer().u32(mobs[0].id).bytes()), true);
  const s109Targets = packets
    .filter((p) => p.id === 109)
    .map((p) => readAttack(p.b));
  const distinctHitIds = new Set(s109Targets.map((x) => x.target));
  assert.ok(distinctHitIds.size >= 3, 'Linh Phù Cuồng Lôi giật sét lan sang >= 2 quái phụ xung quanh');

  // 3. Đổi sang Linh Phù Bạo Kích -> đòn đánh gắn cờ HIT.CRIT và sát thương cao hơn 35%
  const plainDmg = game.waveTrial.modifyPlayerHit(ws, mobs[0], 1000);
  assert.equal(plainDmg.crit, false);
  assert.equal(chat.handle(ws, '/cuutrung phu baokich'), true);
  const critDmg = game.waveTrial.modifyPlayerHit(ws, mobs[0], 1000);
  assert.equal(critDmg.crit, true);
  assert.equal(critDmg.damage, 1350);
  packets.length = 0;
  ws.role.combat.castUntil = 0;
  delete ws.role.combat.cooldowns[50000];
  assert.equal(game.handle(ws, 6, new Writer().u32(mobs[0].id).bytes()), true);
  const mainHitPkt = packets.map((p) => (p.id === 109 ? readAttack(p.b) : null)).find((a) => a && a.target === mobs[0].id);
  assert.ok(mainHitPkt && (mainHitPkt.flags & HIT.CRIT) !== 0, 'S109 gắn cờ Bạo Kích (FLAG.CRIT)');

  // 4. Đổi sang Linh Phù Phản Đòn -> giảm 30% sát thương nhận vào & phản chấn ngược quái
  assert.equal(chat.handle(ws, '/cuutrung phu phandon'), true);
  const thorns = game.waveTrial.onMonsterAttack(ws, mobs[0], 1000);
  assert.equal(thorns.damage, 700, 'giảm 30% sát thương nhận vào');
  assert.ok(thorns.reflect > 100, 'phản chấn sát thương ngược lại quái tấn công');
});

test('Phase 34.3: Chinh phục Tầng 1 -> 20 tự kích hoạt đủ 4 Linh Phù, gửi 11 Rương Thần Khí qua Thư, mở rương C260 & vinh danh Bảng Xếp Hạng #9', () => {
  const { packets, world, ws, game, chat, ranking, enterReadyInPlace, advanceMs } = createHarness();

  assert.equal(chat.handle(ws, '/thiluyen'), true);
  enterReadyInPlace();
  game.tick(ws);

  const session = game.waveTrial.sessions.get(ws.role.id);
  assert.ok(session);

  // Chinh phục liên tiếp từ Tầng 1 tới Tầng 20
  for (let floor = 1; floor <= 20; floor++) {
    assert.equal(session.round, floor, `đang ở Tầng ${floor}/20`);
    advanceMs(4500);
    const mobs = [...(world.instances.get(ws.place.key)?.entities.values() || [])]
      .map((e) => e.actor)
      .filter((a) => a && !a.respawning && a.hp > 0);
    assert.ok(mobs.length >= 3, `Tầng ${floor} sinh đủ quái`);
    if (floor % 5 === 0) {
      assert.ok(mobs.some((m) => m.isBoss), `Tầng mốc ${floor} phải có BOSS trấn tầng`);
    }
    for (const m of mobs) {
      m.hp = 0;
      game.waveTrial.killed(m, ws);
    }
    if (floor === 5) assert.equal(session.affixes.length >= 1, true, 'Tầng 5 tự kích hoạt Linh Phù #1');
    if (floor === 10) assert.equal(session.affixes.length >= 2, true, 'Tầng 10 tự kích hoạt Linh Phù #2');
    if (floor === 15) assert.equal(session.affixes.length >= 3, true, 'Tầng 15 tự kích hoạt Linh Phù #3');
  }

  assert.equal(session.done, true, 'hoàn tất Tầng 20/20');
  assert.equal(session.affixes.length, 4, 'tới Tầng 20 cộng hưởng đủ 4 Linh Phù');
  assert.equal(ws.role.waveTrialBest, 20, 'ghi kỷ lục Tầng 20/20');
  assert.ok(ws.role.waveTrialBestMs > 0, 'lưu thời gian vượt tháp nhanh nhất');

  // Kiểm tra 4 bức thư thưởng mốc (Tầng 5: 1, Tầng 10: 2, Tầng 15: 3, Tầng 20: 5 -> tổng 11 Rương Thần Khí Cửu Trùng)
  const mails = (ws.role.mails || ws.role.mail?.inbox || ws.role.mail || []);
  const mailList = Array.isArray(mails) ? mails : (mails.list || []);
  const towerMails = mailList.filter((m) => String(m.from || '').includes('Cửu Trùng Tháp'));
  assert.equal(towerMails.length, 4, 'nhận đủ 4 thư thưởng mốc tại Tầng 5 · 10 · 15 · 20');
  const totalChestsInMail = towerMails.reduce(
    (sum, m) =>
      sum +
      (m.items || [])
        .filter((it) => it.id === WaveTrial.ITEM_IDS.SACRED_WEAPON_CHEST)
        .reduce((s, it) => s + (it.count || 0), 0),
    0,
  );
  assert.equal(totalChestsInMail, 11, 'tổng 1 + 2 + 3 + 5 = 11 Rương Thần Khí Cửu Trùng gửi qua Thư');

  // Rời tháp an toàn & mở Rương Thần Khí Cửu Trùng (912301) bằng gói C260
  game.waveTrial.leave(ws);
  enterReadyInPlace();
  assert.equal(game.inventory.grant(ws.role, WaveTrial.ITEM_IDS.SACRED_WEAPON_CHEST, 1), true);
  const chestSlot = ws.role.inventory.slots.find((it) => it.id === WaveTrial.ITEM_IDS.SACRED_WEAPON_CHEST && it.slot >= 100);
  assert.ok(chestSlot, 'rương nằm trong túi');
  const zqBefore = ws.role.zhenqi.now;
  const lockedBefore = ws.role.wallet.locked;
  const c260 = Buffer.alloc(10);
  c260.writeInt32BE(chestSlot.id, 0);
  c260.writeInt16BE(chestSlot.slot, 4);
  c260.writeInt32BE(1, 6);
  assert.equal(game.inventory.handle(ws, 260, c260), true);
  assert.ok(ws.role.zhenqi.now - zqBefore >= 35_000, 'mở rương nhận +35.000 Chân Khí');
  assert.ok(ws.role.wallet.locked - lockedBefore >= 400, 'mở rương nhận +400 TP Khóa');
  assert.ok(ws.role.inventory.slots.some((it) => it.id === 9654), 'nhận Đá Mở Khóa Ám Khí (9654)');
  assert.ok(ws.role.inventory.slots.some((it) => it.id === 9393), 'nhận Long Thú Cân Thần (9393)');
  assert.ok(ws.role.inventory.slots.some((it) => it.id === 9142), 'nhận Thăng Đoạn Thạch (9142)');

  // Kiểm tra Bảng Xếp Hạng #9 (ranking.cjs C500 -> S510, C501 -> S511) & /cuutrung top
  packets.length = 0;
  assert.equal(ranking(ws, 500, Buffer.alloc(4)), true);
  const s510 = packets.find((p) => p.id === 510);
  assert.ok(s510 && s510.b.toString('utf8').includes('Cửu Trùng Tháp'), 'S510 quảng bá bảng Cửu Trùng Tháp');

  packets.length = 0;
  const req501 = Buffer.alloc(10);
  req501[0] = 9; // board 9 = Cửu Trùng Tháp
  req501[2] = 1; // page 1
  assert.equal(ranking(ws, 501, req501), true);
  const s511 = packets.find((p) => p.id === 511);
  assert.ok(s511);
  const r511 = new Reader(s511.b);
  assert.equal(r511.u8(), 9);
  r511.u8(); r511.i32(); r511.u8(); r511.u8(); r511.i32(); r511.u8(); r511.u8();
  const myRank = r511.u16();
  const rowCount = r511.u8();
  const top1 = { id: r511.i32(), name: r511.str(), value: r511.f64(), rank: r511.u16(), guild: r511.str() };
  assert.equal(myRank, 1, 'người chơi đạt Tầng 20 đứng Hạng #1');
  assert.equal(rowCount, 2);
  assert.equal(top1.name, 'ThápChủVôSong');
  assert.equal(top1.value, 20);

  const topTxt = game.waveTrial.topLines().join('\n');
  assert.ok(topTxt.includes('ThápChủVôSong') && topTxt.includes('20/20'));
});
