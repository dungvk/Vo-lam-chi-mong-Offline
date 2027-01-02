// Sự kiện Thu Thập & Hợp Thành Bảo Vật Giang Hồ VNG (build 7c1bebf98598).
// Kết nối đồng bộ cả 4 kênh trải nghiệm chuẩn VNG mà KHÔNG sửa 1 byte client gốc:
//   1. Đánh Quái / Tinh Anh / BOSS rơi: Mảnh Thần Thiết (912101), Túi Gấm Giang Hồ (912102), Lệnh Bài Võ Lâm (912103).
//   2. Nhấp đúp trực tiếp vật phẩm trong túi (C260): tự động ghép khi đủ nguyên liệu hoặc báo tiến độ X/Y;
//      nhấp đúp Rương Thần Binh Lục Phái (912104), Lễ Bao Chân Khí & TP Khóa (912105), Trứng Thần Thú Giang Hồ (912106)
//      để mở nhận Thần Binh Bậc 220 đúng phái, Chân Khí/TP Khóa/TPoint mốc Nạp và ấp nở Thần Thú Đỉnh Phong vào chuồng!
//   3. Bảng Sự Kiện VNG "Nhận quà" (Event #28: [Hot] Hợp Thành Bảo Vật): hiển thị tiến độ X/Y, chấm đỏ S1265,
//      đổi lặp lại không giới hạn và tầng Tự Chọn Thần Binh Thái Cổ Bậc 220 cho cả 6 môn phái (view=9).
//   4. NPC Sứ Giả Hoạt Động Tương Dương (1727, 71:71, S320):
//      - Func 1137 ("Hợp Thành Bảo Vật Giang Hồ"): mở thẳng bảng Sự Kiện #28 qua ánh xạ S1260 npcEvents!
//      - Func 1067 ("Nhận Túi Lộc Bảo Vật Ngày"): gửi C1246 NpcClaim nhận miễn phí bộ nguyên liệu khởi đầu mỗi ngày!
const mountModels = require('../../data/mount-models.json');
const sectBalance = require('../combat/sect-balance.cjs');

const COLLECTION_EVENT_ID = 28;
const NPC_EVENT_ID = 1727;
const NPC_FUNC_OPEN = 1137;  // main.js `Oot` -> opens S1260 npcEvents.get(1727) === 28
const NPC_FUNC_DAILY = 1067; // main.js `Not` -> sends C1246 NpcClaim(1727, 1067)

const ITEM_IDS = Object.freeze({
  DIVINE_IRON: 912101,   // Mảnh Thần Thiết
  BROCADE_BAG: 912102,   // Túi Gấm Giang Hồ
  MARTIAL_TOKEN: 912103, // Lệnh Bài Võ Lâm
  WEAPON_CHEST: 912104,  // Rương Thần Binh Lục Phái
  ZHENQI_GIFT: 912105,   // Lễ Bao Chân Khí & TP Khóa
  BEAST_EGG: 912106,     // Trứng Thần Thú Giang Hồ
});

// 100% verified on-disk small (ico_jpg/icon_<sm>.jpg) & big (ico_big/ico<bg>.png) icons; model=0, party=0.
const ITEMS = Object.freeze([
  {
    id: ITEM_IDS.DIVINE_IRON,
    name: 'Mảnh Thần Thiết',
    desc: '<font color="#ffd700">【Bảo Vật Sự Kiện Giang Hồ】</font><br>Tinh thiết rèn đúc từ thiên thạch ngoại vực, rơi khi tiêu diệt Quái & BOSS.<br><font color="#08ff19">Cách dùng:</font> Gom đủ <b>12 Mảnh Thần Thiết + 4 Lệnh Bài Võ Lâm</b> nhấp đúp sử dụng ngay trong túi (hoặc gặp Sứ Giả Hoạt Động Tương Dương 71:71 / bảng Nhận Quà) để hợp thành <b>[Rương Thần Binh Lục Phái]</b>!',
    kind: 1,
    position: 0,
    limitGrade: 1,
    party: 0,
    stack: 999,
    icon: 11345,
    iconBig: 11340,
    model: 0,
    durability: 0,
    buyPrice: 0,
    salePrice: 1000,
    flags: 11,
    drugType: 0,
    value: 0,
    optMax: [0, 0, 0, 0, 0, 0, 0],
    quality: 4,
  },
  {
    id: ITEM_IDS.BROCADE_BAG,
    name: 'Túi Gấm Giang Hồ',
    desc: '<font color="#ffd700">【Bảo Vật Sự Kiện Giang Hồ】</font><br>Túi gấm thêu chỉ kim tuyến cất giữ linh khí võ lâm.<br><font color="#08ff19">Cách dùng:</font> Gom đủ <b>8 Túi Gấm Giang Hồ</b> nhấp đúp sử dụng ngay trong túi (hoặc tại bảng Nhận Quà / Sứ Giả Hoạt Động) để hợp thành <b>[Lễ Bao Chân Khí & TP Khóa]</b>!',
    kind: 1,
    position: 0,
    limitGrade: 1,
    party: 0,
    stack: 999,
    icon: 3825,
    iconBig: 3832,
    model: 0,
    durability: 0,
    buyPrice: 0,
    salePrice: 1000,
    flags: 11,
    drugType: 0,
    value: 0,
    optMax: [0, 0, 0, 0, 0, 0, 0],
    quality: 4,
  },
  {
    id: ITEM_IDS.MARTIAL_TOKEN,
    name: 'Lệnh Bài Võ Lâm',
    desc: '<font color="#ffd700">【Thánh Lệnh Sự Kiện VNG】</font><br>Hoàng kim lệnh bài rơi từ Tinh Anh, Linh Thú EXP & BOSS Hoàng Kim.<br><font color="#08ff19">Cách dùng:</font> Gom đủ <b>6 Lệnh Bài Võ Lâm + 6 Túi Gấm Giang Hồ</b> nhấp đúp trong túi để kết tinh <b>[Trứng Thần Thú Giang Hồ]</b>, hoặc phối hợp cùng Mảnh Thần Thiết rèn Thần Binh 6 Phái!',
    kind: 1,
    position: 0,
    limitGrade: 1,
    party: 0,
    stack: 999,
    icon: 5337,
    iconBig: 5336,
    model: 0,
    durability: 0,
    buyPrice: 0,
    salePrice: 2500,
    flags: 11,
    drugType: 0,
    value: 0,
    optMax: [0, 0, 0, 0, 0, 0, 0],
    quality: 5,
  },
  {
    id: ITEM_IDS.WEAPON_CHEST,
    name: 'Rương Thần Binh Lục Phái',
    desc: '<font color="#ffd700">【Bảo Rương Hợp Thành Hoàng Kim】</font><br>Nhấp đúp mở rương nhận ngay <b>1 × Thần Binh Thái Cổ Bậc 220</b> khớp môn phái hiện tại (Thiếu Lâm · Toàn Chân · Cổ Mộ · Đào Hoa · Bạch Đà · Minh Giáo, kích hoạt sẵn dòng ẩn & Kiếm Khí Trấn Phái) kèm <b>8 Đá Thăng Cấp + 1 Tinh Phù</b>!',
    kind: 1,
    position: 0,
    limitGrade: 1,
    party: 0,
    stack: 99,
    icon: 11375,
    iconBig: 11357,
    model: 0,
    durability: 0,
    buyPrice: 0,
    salePrice: 0,
    flags: 11,
    drugType: 0,
    value: 0,
    optMax: [0, 0, 0, 0, 0, 0, 0],
    quality: 5,
  },
  {
    id: ITEM_IDS.ZHENQI_GIFT,
    name: 'Lễ Bao Chân Khí & TP Khóa',
    desc: '<font color="#ffd700">【Lễ Hợp Phúc Lợi Giang Hồ】</font><br>Nhấp đúp mở nhận ngay <b>+80.000 Chân Khí, +600 TPoint Khóa, +1.500.000 Đồng, +150 TPoint tính mốc Nạp Sự Kiện VNG</b> và <b>3 Đá Huyền Hoàng</b>!',
    kind: 1,
    position: 0,
    limitGrade: 1,
    party: 0,
    stack: 99,
    icon: 3820,
    iconBig: 3827,
    model: 0,
    durability: 0,
    buyPrice: 0,
    salePrice: 0,
    flags: 11,
    drugType: 0,
    value: 0,
    optMax: [0, 0, 0, 0, 0, 0, 0],
    quality: 5,
  },
  {
    id: ITEM_IDS.BEAST_EGG,
    name: 'Trứng Thần Thú Giang Hồ',
    desc: '<font color="#ffd700">【Thần Trứng Thượng Cổ · Phẩm Truyền Thuyết】</font><br>Nhấp đúp ấp nở mở khóa ngẫu nhiên 1 <b>Thần Thú Đỉnh Phong</b> chưa sở hữu vào Chuồng Thú (Long Lân, Hàn Băng Mộng Huyễn, Thao Thiết, Tất Phương Điểu, Vọng Thiên Hống, Bạch Trạch) kèm <b>+500 TP Khóa & 5 Mộng Huyễn Đơn</b>!',
    kind: 1,
    position: 0,
    limitGrade: 1,
    party: 0,
    stack: 99,
    icon: 5001,
    iconBig: 5005,
    model: 0,
    durability: 0,
    buyPrice: 0,
    salePrice: 0,
    flags: 11,
    drugType: 0,
    value: 0,
    optMax: [0, 0, 0, 0, 0, 0, 0],
    quality: 6,
  },
]);

// Verified on-disk rare/peak mounts (checked against mount-models.json & local .vres assets).
const EGG_MOUNT_POOL = Object.freeze([12662, 20069, 20070, 20071, 20072, 20076]);

const RECIPES = Object.freeze([
  {
    order: 1,
    key: 'lebao',
    triggerItem: ITEM_IDS.BROCADE_BAG,
    name: 'Hợp Thành Lễ Bao Chân Khí & TP Khóa',
    costs: [{ id: ITEM_IDS.BROCADE_BAG, count: 8, name: 'Túi Gấm Giang Hồ' }],
    rewards: [
      { id: ITEM_IDS.ZHENQI_GIFT, count: 1, bind: 1 },
      { id: 9150, count: 2, bind: 1 },
    ],
  },
  {
    order: 2,
    key: 'thanbinh',
    triggerItem: ITEM_IDS.DIVINE_IRON,
    name: 'Rèn Rương Thần Binh Lục Phái',
    costs: [
      { id: ITEM_IDS.DIVINE_IRON, count: 12, name: 'Mảnh Thần Thiết' },
      { id: ITEM_IDS.MARTIAL_TOKEN, count: 4, name: 'Lệnh Bài Võ Lâm' },
    ],
    rewards: [
      { id: ITEM_IDS.WEAPON_CHEST, count: 1, bind: 1 },
      { id: 1004, count: 5, bind: 1 },
    ],
  },
  {
    order: 3,
    key: 'thanthu',
    triggerItem: ITEM_IDS.MARTIAL_TOKEN,
    name: 'Kết Tinh Trứng Thần Thú Giang Hồ',
    costs: [
      { id: ITEM_IDS.MARTIAL_TOKEN, count: 6, name: 'Lệnh Bài Võ Lâm' },
      { id: ITEM_IDS.BROCADE_BAG, count: 6, name: 'Túi Gấm Giang Hồ' },
    ],
    rewards: [
      { id: ITEM_IDS.BEAST_EGG, count: 1, bind: 1 },
      { id: 9120, count: 3, bind: 1 },
    ],
  },
  {
    order: 4,
    key: 'tuchon',
    view: 9,
    name: 'Tự Chọn Thần Binh Thái Cổ Bậc 220 (6 Phái)',
    costs: [
      { id: ITEM_IDS.DIVINE_IRON, count: 20, name: 'Mảnh Thần Thiết' },
      { id: ITEM_IDS.MARTIAL_TOKEN, count: 8, name: 'Lệnh Bài Võ Lâm' },
    ],
    rewards: [101811, 101821, 101831, 101841, 101851, 101861].map((id) => ({ id, count: 1, bind: 1 })),
  },
]);

const DAILY_STARTER_ITEMS = Object.freeze([
  { id: ITEM_IDS.DIVINE_IRON, count: 4, name: 'Mảnh Thần Thiết' },
  { id: ITEM_IDS.BROCADE_BAG, count: 3, name: 'Túi Gấm Giang Hồ' },
  { id: ITEM_IDS.MARTIAL_TOKEN, count: 2, name: 'Lệnh Bài Võ Lâm' },
]);

const pad2 = (n) => String(n).padStart(2, '0');
function dayKey(t) {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function bagCount(role, itemId) {
  return (role?.inventory?.slots || [])
    .filter((it) => it && it.slot >= 100 && it.id === itemId)
    .reduce((sum, it) => sum + (it.count || 0), 0);
}

function hasCosts(role, costs) {
  return Array.isArray(costs) && costs.every((c) => bagCount(role, c.id) >= c.count);
}

function formatProgress(role, costs) {
  return (costs || [])
    .map((c) => `${bagCount(role, c.id)}/${c.count} ${c.name}`)
    .join(' · ');
}

function consumeFromSlots(slots, costs) {
  for (const c of costs) {
    let left = c.count;
    for (const it of slots) {
      if (it.slot >= 100 && it.id === c.id && it.count > 0 && left > 0) {
        const take = Math.min(it.count, left);
        it.count -= take;
        left -= take;
      }
    }
    if (left > 0) return false;
  }
  return true;
}

/**
 * Monster & BOSS drop hook for `gameplay.cjs` extraDrops.
 */
function rollMonsterDrops(_role, monster, sceneId = 0, random = Math.random) {
  if (!monster) return [];
  const maxHp = Number(monster.maxHp) || 0;
  const lv = Number(monster.level) || 1;
  const name = String(monster.name || '');
  const isBoss = !!(monster.isBoss || monster.boss || maxHp >= 500_000);
  const isElite = !isBoss && (maxHp >= 38_000 || /Tinh Anh|Linh Thú|Thủ Lĩnh|Hộ Pháp/i.test(name));
  const highMap = Number(sceneId) >= 20301;

  const out = [];
  if (isBoss) {
    const ironCnt = 2 + Math.floor(random() * 3); // 2..4
    const bagCnt = 1 + Math.floor(random() * 3);  // 1..3
    const tokCnt = 1 + Math.floor(random() * 2);  // 1..2
    out.push({ itemId: ITEM_IDS.DIVINE_IRON, count: ironCnt, quality: 4, rare: true, category: 'event' });
    out.push({ itemId: ITEM_IDS.BROCADE_BAG, count: bagCnt, quality: 4, rare: false, category: 'event' });
    out.push({ itemId: ITEM_IDS.MARTIAL_TOKEN, count: tokCnt, quality: 5, rare: true, category: 'event' });
    return out;
  }

  if (isElite) {
    if (random() < 0.65) out.push({ itemId: ITEM_IDS.DIVINE_IRON, count: 1 + (random() < 0.35 ? 1 : 0), quality: 4, rare: false, category: 'event' });
    if (random() < 0.50) out.push({ itemId: ITEM_IDS.BROCADE_BAG, count: 1, quality: 4, rare: false, category: 'event' });
    if (random() < 0.40) out.push({ itemId: ITEM_IDS.MARTIAL_TOKEN, count: 1, quality: 5, rare: true, category: 'event' });
    return out;
  }

  const baseChance = highMap ? 0.24 : 0.16;
  const roll = random();
  if (roll < baseChance * 0.58) {
    out.push({ itemId: ITEM_IDS.DIVINE_IRON, count: 1, quality: 4, rare: false, category: 'event' });
  } else if (roll < baseChance) {
    out.push({ itemId: ITEM_IDS.BROCADE_BAG, count: 1, quality: 4, rare: false, category: 'event' });
  }
  if (lv >= 100 && random() < (highMap ? 0.06 : 0.035)) {
    out.push({ itemId: ITEM_IDS.MARTIAL_TOKEN, count: 1, quality: 5, rare: true, category: 'event' });
  }
  return out;
}

function createJianghuTreasure({
  send,
  save = () => {},
  inventory,
  deliverMail = null,
  onTopupBonus = () => {},
  onChange = () => {},
  onMountUnlocked = () => {},
  broadcast = () => {},
  now = () => Date.now(),
} = {}) {
  const notice = (ws, text) => send(ws, 112, (w) => w.u8(1).str(text));

  function stageRoleBag(r) {
    return {
      ...r,
      inventory: {
        ...r.inventory,
        slots: (r.inventory?.slots || []).map((it) => ({ ...it })),
      },
    };
  }

  function executeRecipe(ws, recipe, chosenItemId = 0) {
    const r = ws?.role;
    if (!r || !recipe) return { ok: false, reason: 'invalid' };
    if (!hasCosts(r, recipe.costs)) {
      const msg = `【Hợp Thành Bảo Vật】Chưa đủ nguyên liệu để [${recipe.name}] — Hiện có: ${formatProgress(r, recipe.costs)} (Gặp Sứ Giả Hoạt Động Tương Dương 71:71 hoặc mở bảng Nhận Quà để xem chi tiết).`;
      notice(ws, msg);
      return { ok: false, reason: 'missing_materials', message: msg };
    }

    let rewards = recipe.rewards;
    if (recipe.view === 9) {
      const pick = rewards.find((rw) => rw.id === chosenItemId) || rewards[0];
      rewards = [pick];
    }

    const staged = stageRoleBag(r);
    if (!consumeFromSlots(staged.inventory.slots, recipe.costs)) {
      return { ok: false, reason: 'missing_materials' };
    }
    staged.inventory.slots = staged.inventory.slots.filter((it) => (it.count || 0) > 0);

    inventory?.held?.(ws, rewards.map((rw) => ({ id: rw.id })));
    for (const rw of rewards) {
      if (!inventory.grant(staged, rw.id, rw.count)) {
        notice(ws, 'Túi đồ đã đầy, vui lòng dọn trống ít nhất 2 ô trước khi hợp thành bảo vật!');
        return { ok: false, reason: 'bag_full' };
      }
    }

    r.inventory = staged.inventory;
    save();
    onChange(ws);
    const mainDef = inventory.itemDefinitions?.find?.((d) => d.id === rewards[0].id);
    const rewardName = mainDef?.name || `#${rewards[0].id}`;
    notice(ws, `【Hợp Thành Thành Công】Đã chế tạo [${rewardName}] ×${rewards[0].count}! Hãy mở trong túi đồ để nhận đại lễ!`);
    if (recipe.order >= 2) {
      broadcast(`【Bảo Vật Giang Hồ】Đại hiệp [${r.name}] thu thập đủ kỳ trân, hợp thành thành công [${rewardName}]!`);
    }
    return { ok: true, rewardId: rewards[0].id, rewardName };
  }

  function openWeaponChest(ws, item) {
    const r = ws.role;
    const party = Number(r.party) >= 1 && Number(r.party) <= 6 ? Number(r.party) : 1;
    const ladder = sectBalance.DIVINE_WEAPONS_BY_SECT.get(party) || sectBalance.DIVINE_WEAPONS_BY_SECT.get(1);
    const divine220 = ladder[0]; // Thần Binh Thái Cổ Bậc 220 đúng phái!
    const staged = stageRoleBag(r);
    const targetSlot = staged.inventory.slots.find((it) => it.slot === item.slot && it.id === item.id);
    if (!targetSlot || targetSlot.count < 1) return true;
    targetSlot.count -= 1;
    staged.inventory.slots = staged.inventory.slots.filter((it) => (it.count || 0) > 0);

    const grants = [
      { id: divine220.id, count: 1 },
      { id: 1004, count: 8 },
      { id: 1005, count: 1 },
    ];
    inventory?.held?.(ws, grants);
    for (const g of grants) {
      if (!inventory.grant(staged, g.id, g.count)) {
        notice(ws, 'Túi đồ không đủ chỗ trống (cần trống 3 ô) để mở Rương Thần Binh Lục Phái.');
        return true;
      }
    }
    // Mutate `item.count` in sync before replacing `r.inventory` so caller filters cleanly
    item.count = Math.max(0, targetSlot.count);
    r.inventory = staged.inventory;
    save();
    onChange(ws);
    notice(ws, `【Rương Thần Binh Lục Phái】Khải mở kim quang! Nhận Thần Binh Bậc 220 【${divine220.name}】 (kích hoạt sẵn dòng ẩn & [${divine220.passiveName}]), +8 Đá Thăng Cấp & +1 Tinh Phù!`);
    broadcast(`【Thần Binh Xuất Thế】Đại hiệp [${r.name}] mở Rương Thần Binh Lục Phái, đoạt được 【${divine220.name}】!`);
    return true;
  }

  function openZhenqiGift(ws, item) {
    const r = ws.role;
    const staged = stageRoleBag(r);
    const targetSlot = staged.inventory.slots.find((it) => it.slot === item.slot && it.id === item.id);
    if (!targetSlot || targetSlot.count < 1) return true;
    targetSlot.count -= 1;
    staged.inventory.slots = staged.inventory.slots.filter((it) => (it.count || 0) > 0);

    inventory?.held?.(ws, [{ id: 9150 }]);
    if (!inventory.grant(staged, 9150, 3)) {
      notice(ws, 'Túi đồ đã đầy, hãy chừa ít nhất 1 ô trống trước khi mở Lễ Bao!');
      return true;
    }

    item.count = Math.max(0, targetSlot.count);
    r.inventory = staged.inventory;
    r.zhenqi ||= { now: 0, max: 1_000_000 };
    const zqCap = Math.max(1_000_000, r.zhenqi.max || 1_000_000);
    r.zhenqi.max = zqCap;
    r.zhenqi.now = Math.min(zqCap, (r.zhenqi.now || 0) + 80_000);
    r.wallet ||= { gold: 0, locked: 0 };
    r.wallet.locked = (r.wallet.locked || 0) + 600;
    if (Number.isSafeInteger((r.copper || 0) + 1_500_000)) {
      r.copper = (r.copper || 0) + 1_500_000;
    }
    onTopupBonus(ws, 150, 'Lễ Bao Chân Khí & TP Khóa');
    save();
    onChange(ws);
    notice(ws, '【Lễ Bao Chân Khí & TP Khóa】Nhận +80.000 Chân Khí, +600 TP Khóa, +1.500.000 Đồng, +3 Đá Huyền Hoàng & +150 TPoint tính mốc Nạp Sự Kiện!');
    return true;
  }

  function unlockEggMount(role) {
    const { growMount } = require('../admin/vip.cjs');
    role.mounts ||= { maxSlot: 6, rideId: 0, fightId: 0, nextId: 1, list: [] };
    const owned = new Set((role.mounts.list || []).map((m) => m.horseId));
    const candidate = EGG_MOUNT_POOL.find((hid) => mountModels[hid] && !owned.has(hid));
    if (!candidate) return null;
    const nextId = Math.max(1, role.mounts.nextId || 1, ...(role.mounts.list || []).map((m) => (m.id || 0) + 1));
    const mount = growMount({ id: nextId, horseId: candidate, grade: 1 });
    role.mounts.list.push(mount);
    role.mounts.nextId = nextId + 1;
    role.mounts.maxSlot = Math.max(role.mounts.maxSlot || 6, role.mounts.list.length + 1);
    role.mounts.skins ||= {};
    role.mounts.skins[candidate] = true;
    if (!role.mounts.rideId) role.mounts.rideId = mount.id;
    return { horseId: candidate, name: mountModels[candidate]?.[0] || `Thần Thú #${candidate}`, mount };
  }

  function openBeastEgg(ws, item) {
    const r = ws.role;
    const staged = stageRoleBag(r);
    const targetSlot = staged.inventory.slots.find((it) => it.slot === item.slot && it.id === item.id);
    if (!targetSlot || targetSlot.count < 1) return true;
    targetSlot.count -= 1;
    staged.inventory.slots = staged.inventory.slots.filter((it) => (it.count || 0) > 0);

    const alreadyAllOwned = EGG_MOUNT_POOL.every((hid) => (r.mounts?.list || []).some((m) => m.horseId === hid));
    const pillCount = alreadyAllOwned ? 15 : 5;
    inventory?.held?.(ws, [{ id: 9120 }]);
    if (!inventory.grant(staged, 9120, pillCount)) {
      notice(ws, 'Túi đồ đã đầy, hãy dọn trống ít nhất 1 ô trước khi ấp Trứng Thần Thú!');
      return true;
    }

    item.count = Math.max(0, targetSlot.count);
    r.inventory = staged.inventory;
    const unlocked = unlockEggMount(r);
    r.wallet ||= { gold: 0, locked: 0 };
    const lockedGain = unlocked ? 500 : 1500;
    r.wallet.locked = (r.wallet.locked || 0) + lockedGain;
    save();
    onChange(ws);
    if (unlocked) onMountUnlocked(ws);

    if (unlocked) {
      notice(ws, `【Trứng Thần Thú Giang Hồ】Ấp nở thành công Thần Thú 【${unlocked.name}】 vào Chuồng Thú, nhận thêm +500 TP Khóa & +5 Mộng Huyễn Đơn!`);
      broadcast(`【Thần Thú Giáng Thế】Đại hiệp [${r.name}] ấp nở Trứng Thần Thú Giang Hồ, thu phục 【${unlocked.name}】!`);
    } else {
      notice(ws, '【Trứng Thần Thú Giang Hồ】Đại hiệp đã thu phục trọn bộ 6 Thần Thú Sự Kiện — linh lực chuyển hóa thành +1.500 TP Khóa & +15 Mộng Huyễn Đơn!');
    }
    return true;
  }

  /**
   * Bag double-click hook (`C260` via `useMount` in `gameplay.cjs`).
   */
  function use(ws, item) {
    if (!ws?.role || !item) return false;
    if (item.id === ITEM_IDS.DIVINE_IRON || item.id === ITEM_IDS.BROCADE_BAG || item.id === ITEM_IDS.MARTIAL_TOKEN) {
      const recipe = RECIPES.find((rc) => rc.triggerItem === item.id);
      executeRecipe(ws, recipe);
      return true;
    }
    if (item.id === ITEM_IDS.WEAPON_CHEST) return openWeaponChest(ws, item);
    if (item.id === ITEM_IDS.ZHENQI_GIFT) return openZhenqiGift(ws, item);
    if (item.id === ITEM_IDS.BEAST_EGG) return openBeastEgg(ws, item);
    return false;
  }

  function craftByKey(ws, rawKey) {
    const clean = String(rawKey || '').trim().toLowerCase();
    const rec = RECIPES.find((r) => !r.view && (String(r.order) === clean || r.key === clean));
    if (!rec) return null;
    return executeRecipe(ws, rec);
  }

  function claimDailyStarter(ws, t = now()) {
    const r = ws?.role;
    if (!r) return { ok: false };
    r.jianghuTreasure ||= { dailyClaimDay: '' };
    const dk = dayKey(t);
    if (r.jianghuTreasure.dailyClaimDay === dk) {
      notice(ws, '【Sứ Giả Hoạt Động】Hôm nay đại hiệp đã nhận Túi Lộc Bảo Vật Ngày rồi. Hãy đánh Quái & BOSS để thu thập thêm nguyên liệu!');
      return { ok: false, already: true };
    }
    r.jianghuTreasure.dailyClaimDay = dk;
    inventory?.held?.(ws, DAILY_STARTER_ITEMS.map((x) => ({ id: x.id })));
    const staged = stageRoleBag(r);
    let bagged = true;
    for (const it of DAILY_STARTER_ITEMS) {
      if (!inventory.grant(staged, it.id, it.count)) {
        bagged = false;
        break;
      }
    }
    if (bagged) {
      r.inventory = staged.inventory;
      onChange(ws);
    } else if (deliverMail) {
      deliverMail(r, {
        from: 'Sứ Giả Hoạt Động',
        title: 'Túi Lộc Bảo Vật Giang Hồ Ngày',
        body: 'Túi đồ đầy nên Sứ Giả gửi bộ nguyên liệu Hợp Thành Bảo Vật Giang Hồ hôm nay qua Phi Cáp Truyền Thư!',
        items: DAILY_STARTER_ITEMS.map((x) => ({ id: x.id, count: x.count, bind: true })),
      });
    }
    save();
    notice(
      ws,
      `【Sứ Giả Hoạt Động】Nhận Túi Lộc Bảo Vật Ngày: +4 Mảnh Thần Thiết, +3 Túi Gấm Giang Hồ, +2 Lệnh Bài Võ Lâm${!bagged && deliverMail ? ' (gửi qua Thư)' : ''}!`,
    );
    return { ok: true, bagged };
  }

  return {
    use,
    executeRecipe,
    craftByKey,
    claimDailyStarter,
  };
}

module.exports = createJianghuTreasure;
module.exports.ITEMS = ITEMS;
module.exports.ITEM_IDS = ITEM_IDS;
module.exports.EGG_MOUNT_POOL = EGG_MOUNT_POOL;
module.exports.RECIPES = RECIPES;
module.exports.DAILY_STARTER_ITEMS = DAILY_STARTER_ITEMS;
module.exports.COLLECTION_EVENT_ID = COLLECTION_EVENT_ID;
module.exports.NPC_EVENT_ID = NPC_EVENT_ID;
module.exports.NPC_FUNC_OPEN = NPC_FUNC_OPEN;
module.exports.NPC_FUNC_DAILY = NPC_FUNC_DAILY;
module.exports.bagCount = bagCount;
module.exports.hasCosts = hasCosts;
module.exports.formatProgress = formatProgress;
module.exports.consumeFromSlots = consumeFromSlots;
module.exports.rollMonsterDrops = rollMonsterDrops;
