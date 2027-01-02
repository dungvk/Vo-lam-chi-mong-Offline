// Hệ thống Lò Luyện Đan & Linh Dược Chiến Đấu Đặc Chế ([ITEM-EVENT]):
//   • 3 Thảo Dược / Nội Đan thu thập từ quái, Tinh Anh & BOSS trên 28 bản đồ mở rộng (20301..20328):
//       - 912501 Thiên Sơn Tuyết Liên (icon 4891 / iconBig 4929)
//       - 912502 Cửu Diệp Linh Chi    (icon 2325 / iconBig 2352)
//       - 912503 Yêu Thú Nội Đan      (icon 3932 / iconBig 3954)
//   • 3 Linh Dược Chiến Đấu Đặc Chế (kích hoạt Buff HUD S610/S611/S613 & lưu thời hạn tuyệt đối `until` qua đăng nhập):
//       1. 912504 Cửu Chuyển Kim Đan   (icon 4847 / iconBig 4848) — 60 phút: +50% EXP đánh quái (nhân chồng X2), +100% Chân Khí đánh quái & nhận nóng +25.000 Chân Khí
//       2. 912505 Cuồng Bạo Chiến Phù  (icon 23551 / iconBig 23526) — 45 phút: +18% Tấn Công, +22% Bạo Kích trực tiếp vào stats()
//       3. 912506 Bích Ngọc Hộ Tâm Đan (icon 4748 / iconBig 4753) — 45 phút: +22% Sinh Lực tối đa, +18% Phòng Thủ, +12% Né Tránh & +15% Kháng Sát Thương thực chiến PVE/PVP
//   • Tương tác qua NPC Thần Y (1655, Tương Dương 81:36) S320 (func 1067/1068 -> C1246), nhấp đúp vật phẩm C260 và lệnh /luyendan.

const ITEM_IDS = Object.freeze({
  SNOW_LOTUS: 912501,      // Thiên Sơn Tuyết Liên
  NINE_LEAF_GANO: 912502,  // Cửu Diệp Linh Chi
  BEAST_CORE: 912503,      // Yêu Thú Nội Đan
  KIM_DAN: 912504,         // Cửu Chuyển Kim Đan
  CHIEN_PHU: 912505,       // Cuồng Bạo Chiến Phù
  HO_TAM_DAN: 912506,      // Bích Ngọc Hộ Tâm Đan
});

// 100% icon & iconBig đã xác minh tồn tại thật trên client/cdn-mct.tepaylink.vn/h5/res/data/{ico_jpg,ico_big} (0 lỗi 404).
const ITEMS = Object.freeze([
  {
    id: ITEM_IDS.SNOW_LOTUS,
    name: 'Thiên Sơn Tuyết Liên',
    desc: '<font color="#55e0ff">【Linh Thảo Luyện Đan Thượng Phẩm】</font><br>Đóa tuyết liên nghìn năm hấp thụ tinh hoa băng sơn trên các đại lục mở rộng (20301..20328).<br><font color="#08ff19">Công dụng:</font> Nhấp đúp sử dụng, gặp <b>Thần Y</b> (Tương Dương 81:36) hoặc gõ <b>/luyendan</b> để luyện chế Cửu Chuyển Kim Đan, Cuồng Bạo Chiến Phù & Bích Ngọc Hộ Tâm Đan.',
    kind: 9,
    position: 0,
    limitGrade: 1,
    party: 0,
    stack: 999,
    icon: 4891,
    iconBig: 4929,
    buyPrice: 0,
    salePrice: 5000,
    flags: 3,
    quality: 4,
    grade: 180,
  },
  {
    id: ITEM_IDS.NINE_LEAF_GANO,
    name: 'Cửu Diệp Linh Chi',
    desc: '<font color="#55e0ff">【Tiên Thảo Luyện Đan Thượng Phẩm】</font><br>Linh chi chín lá ngưng tụ linh khí thiên địa, rơi từ quái & Tinh Anh trên các bản đồ mới (20301..20328).<br><font color="#08ff19">Công dụng:</font> Nguyên liệu chủ dược trong Lò Luyện Đan của <b>Thần Y</b> (Tương Dương 81:36) hoặc lệnh <b>/luyendan</b>.',
    kind: 9,
    position: 0,
    limitGrade: 1,
    party: 0,
    stack: 999,
    icon: 2325,
    iconBig: 2352,
    buyPrice: 0,
    salePrice: 6000,
    flags: 3,
    quality: 4,
    grade: 220,
  },
  {
    id: ITEM_IDS.BEAST_CORE,
    name: 'Yêu Thú Nội Đan',
    desc: '<font color="#ffd700">【Tinh Hoa Nội Đan Linh Thú】</font><br>Nội đan nguyên khí thu được khi tiêu diệt Tinh Anh, Linh Thú & BOSS trên 28 bản đồ mở rộng.<br><font color="#08ff19">Công dụng:</font> Dẫn hỏa kết đan tại Lò Luyện Đan Thần Y (81:36) để luyện xuất Linh Dược Chiến Đấu Đặc Chế!',
    kind: 9,
    position: 0,
    limitGrade: 1,
    party: 0,
    stack: 999,
    icon: 3932,
    iconBig: 3954,
    buyPrice: 0,
    salePrice: 12000,
    flags: 3,
    quality: 5,
    grade: 300,
  },
  {
    id: ITEM_IDS.KIM_DAN,
    name: 'Cửu Chuyển Kim Đan',
    desc: '<font color="#ffd700">【Linh Dược Đặc Chế · Tu Luyện Đột Phá】</font><br>Tuyệt phẩm kim đan chín lần chuyển hỏa từ Tuyết Liên, Linh Chi & Yêu Thú Nội Đan.<br><font color="#08ff19">Hiệu quả (60 phút, bảo lưu qua đăng nhập):</font> Nhận ngay <b>+25.000 Chân Khí</b>, tăng <b>+50% Kinh Nghiệm</b> đánh quái (nhân chồng cùng Kinh Nghiệm Đơn X2) và <b>+100% Chân Khí</b> thu hoạch khi săn quái!',
    kind: 1,
    position: 0,
    limitGrade: 1,
    party: 0,
    stack: 99,
    icon: 4847,
    iconBig: 4848,
    buyPrice: 0,
    salePrice: 35000,
    flags: 3,
    quality: 5,
    grade: 320,
  },
  {
    id: ITEM_IDS.CHIEN_PHU,
    name: 'Cuồng Bạo Chiến Phù',
    desc: '<font color="#ff6a33">【Linh Dược Đặc Chế · Sát Phạt Tranh Hùng】</font><br>Chiến phù tẩm huyết khí Yêu Thú Nội Đan & Cửu Diệp Linh Chi, kích phát chiến ý cuồng bạo.<br><font color="#08ff19">Hiệu quả (45 phút, bảo lưu qua đăng nhập):</font> Tăng <b>+18% Tấn Công</b> và <b>+22% Bạo Kích</b> toàn diện trong cả PVE lẫn PVP!',
    kind: 1,
    position: 0,
    limitGrade: 1,
    party: 0,
    stack: 99,
    icon: 23551,
    iconBig: 23526,
    buyPrice: 0,
    salePrice: 35000,
    flags: 3,
    quality: 5,
    grade: 320,
  },
  {
    id: ITEM_IDS.HO_TAM_DAN,
    name: 'Bích Ngọc Hộ Tâm Đan',
    desc: '<font color="#08ff19">【Linh Dược Đặc Chế · Kim Cang Hộ Thể】</font><br>Bảo đan bích ngọc ôn dưỡng tâm mạch, kết tinh linh khí hộ thể bất hoại.<br><font color="#08ff19">Hiệu quả (45 phút, bảo lưu qua đăng nhập):</font> Tăng <b>+22% Sinh Lực tối đa</b>, <b>+18% Phòng Thủ</b>, <b>+12% Né Tránh</b> và <b>+15% Kháng Sát Thương</b> nhận vào từ Quái/BOSS & PK!',
    kind: 1,
    position: 0,
    limitGrade: 1,
    party: 0,
    stack: 99,
    icon: 4748,
    iconBig: 4753,
    buyPrice: 0,
    salePrice: 35000,
    flags: 3,
    quality: 5,
    grade: 320,
  },
]);

const ALCHEMY_NPC = Object.freeze({
  scene: 20002,
  npcId: 1655,
  name: 'Thần Y',
  x: 81,
  y: 36,
});

const NPC_FUNCS = Object.freeze({
  REFINE: 1067,
  DAILY_HERBS: 1068,
});

const RECIPES = Object.freeze([
  {
    order: 1,
    key: 'kimdan',
    aliases: ['1', 'kimdan', 'cuuchuyen', 'exp', 'chankhi'],
    rewardId: ITEM_IDS.KIM_DAN,
    name: 'Cửu Chuyển Kim Đan',
    summary: '+25.000 Chân Khí tức thì · +50% EXP & +100% Chân Khí đánh quái (60 phút)',
    copper: 50_000,
    costs: [
      { id: ITEM_IDS.SNOW_LOTUS, name: 'Thiên Sơn Tuyết Liên', count: 3 },
      { id: ITEM_IDS.NINE_LEAF_GANO, name: 'Cửu Diệp Linh Chi', count: 2 },
      { id: ITEM_IDS.BEAST_CORE, name: 'Yêu Thú Nội Đan', count: 1 },
    ],
  },
  {
    order: 2,
    key: 'chienphu',
    aliases: ['2', 'chienphu', 'cuongbao', 'cong', 'atk', 'baokich'],
    rewardId: ITEM_IDS.CHIEN_PHU,
    name: 'Cuồng Bạo Chiến Phù',
    summary: '+18% Tấn Công · +22% Bạo Kích (45 phút)',
    copper: 50_000,
    costs: [
      { id: ITEM_IDS.SNOW_LOTUS, name: 'Thiên Sơn Tuyết Liên', count: 2 },
      { id: ITEM_IDS.NINE_LEAF_GANO, name: 'Cửu Diệp Linh Chi', count: 3 },
      { id: ITEM_IDS.BEAST_CORE, name: 'Yêu Thú Nội Đan', count: 1 },
    ],
  },
  {
    order: 3,
    key: 'hotam',
    aliases: ['3', 'hotam', 'hotamdan', 'bichngoc', 'mau', 'khang', 'def'],
    rewardId: ITEM_IDS.HO_TAM_DAN,
    name: 'Bích Ngọc Hộ Tâm Đan',
    summary: '+22% Sinh Lực · +18% Phòng Thủ · +12% Né Tránh · +15% Kháng Sát Thương (45 phút)',
    copper: 50_000,
    costs: [
      { id: ITEM_IDS.SNOW_LOTUS, name: 'Thiên Sơn Tuyết Liên', count: 3 },
      { id: ITEM_IDS.NINE_LEAF_GANO, name: 'Cửu Diệp Linh Chi', count: 3 },
      { id: ITEM_IDS.BEAST_CORE, name: 'Yêu Thú Nội Đan', count: 1 },
    ],
  },
]);

const HERB_IDS = new Set([ITEM_IDS.SNOW_LOTUS, ITEM_IDS.NINE_LEAF_GANO, ITEM_IDS.BEAST_CORE]);
const ELIXIR_IDS = new Set([ITEM_IDS.KIM_DAN, ITEM_IDS.CHIEN_PHU, ITEM_IDS.HO_TAM_DAN]);

function normalizeToken(raw) {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function resolveRecipe(query) {
  const tok = normalizeToken(query);
  if (!tok) return null;
  return RECIPES.find((rc) => rc.aliases.includes(tok) || String(rc.rewardId) === tok) || null;
}

function bagCount(role, itemId) {
  let n = 0;
  for (const it of role?.inventory?.slots || []) {
    if (it && (it.slot || 0) >= 100 && it.id === itemId && (it.count || 0) > 0) {
      n += it.count;
    }
  }
  return n;
}

function spendBagItem(role, itemId, need) {
  if (need <= 0) return true;
  if (bagCount(role, itemId) < need) return false;
  let left = need;
  for (const it of role?.inventory?.slots || []) {
    if (!it || (it.slot || 0) < 100 || it.id !== itemId || (it.count || 0) <= 0) continue;
    const take = Math.min(left, it.count);
    it.count -= take;
    left -= take;
    if (left <= 0) break;
  }
  if (role?.inventory) {
    role.inventory.slots = role.inventory.slots.filter((it) => it && (it.count || 0) > 0);
  }
  return true;
}

function maxCraftableBatches(role, recipe) {
  if (!role || !recipe) return 0;
  let cap = recipe.copper > 0 ? Math.floor((role.copper || 0) / recipe.copper) : 999;
  for (const c of recipe.costs) {
    cap = Math.min(cap, Math.floor(bagCount(role, c.id) / c.count));
  }
  return Math.max(0, cap);
}

function formatRecipeProgress(role, recipe) {
  return recipe.costs.map((c) => `${c.name} ${bagCount(role, c.id)}/${c.count}`).join(' · ');
}

function dayKey(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Rơi thảo dược & Yêu Thú Nội Đan trên toàn bộ 28 bản đồ mở rộng (20301..20328) + Bí Cảnh.
function rollMonsterDrops(_role, monster, sceneId = 0, random = Math.random) {
  const sc = Number(sceneId) || 0;
  const mLv = Number(monster?.level) || 1;
  if (sc < 20301 && mLv < 120) return [];

  const isBoss = !!(monster?.isBoss || monster?.boss || (monster?.maxHp || 0) >= 1_000_000);
  const isElite = !isBoss && !!(monster?.spiritBeast || monster?.elite || (monster?.maxHp || 0) >= 160_000 || mLv >= 220);
  const out = [];

  if (isBoss) {
    out.push({ itemId: ITEM_IDS.BEAST_CORE, count: mLv >= 320 ? 2 : 1, quality: 5, rare: true, category: 'material' });
    out.push({
      itemId: random() < 0.5 ? ITEM_IDS.SNOW_LOTUS : ITEM_IDS.NINE_LEAF_GANO,
      count: 2 + Math.floor(random() * 2),
      quality: 4,
      rare: false,
      category: 'material',
    });
    return out;
  }

  if (isElite) {
    const r1 = random();
    if (r1 < 0.20) out.push({ itemId: ITEM_IDS.SNOW_LOTUS, count: 1 + (random() < 0.35 ? 1 : 0), quality: 4, rare: false, category: 'material' });
    else if (r1 < 0.40) out.push({ itemId: ITEM_IDS.NINE_LEAF_GANO, count: 1 + (random() < 0.35 ? 1 : 0), quality: 4, rare: false, category: 'material' });
    if (random() < 0.16) out.push({ itemId: ITEM_IDS.BEAST_CORE, count: 1, quality: 5, rare: true, category: 'material' });
    return out;
  }

  // Quái thường trên bản đồ mới 20301..20328
  const roll = random();
  if (roll < 0.13) {
    out.push({ itemId: ITEM_IDS.SNOW_LOTUS, count: 1, quality: 4, rare: false, category: 'material' });
  } else if (roll < 0.25) {
    out.push({ itemId: ITEM_IDS.NINE_LEAF_GANO, count: 1, quality: 4, rare: false, category: 'material' });
  } else if (roll < 0.295) {
    out.push({ itemId: ITEM_IDS.BEAST_CORE, count: 1, quality: 5, rare: true, category: 'material' });
  }
  return out;
}

function createAlchemyFurnace({
  send,
  save = () => {},
  now = () => Date.now(),
  random = Math.random,
  inventory = null,
  itemBuffRules = null,
  transfer = null,
  moveEntity = null,
  canTeleport = () => true,
  openNpcMenu = null,
  deliverMail = null,
  onChange = () => {},
  broadcast = () => {},
}) {
  const notice = (ws, text) => send(ws, 112, (w) => w.u8(1).str(text));
  const chatSys = (ws, tag, lines) => {
    const list = Array.isArray(lines) ? lines : [lines];
    for (const line of list) {
      if (!line) continue;
      send(ws, 904, (w) => w.u8(7).u32(0).str(tag).u8(0).str(String(line)));
    }
  };

  function nearAlchemistNpc(role) {
    return (
      role?.scene === ALCHEMY_NPC.scene &&
      Math.max(Math.abs((role.x || 0) - ALCHEMY_NPC.x), Math.abs((role.y || 0) - ALCHEMY_NPC.y)) <= 10
    );
  }

  function pickAutoRecipe(role, preferredHerbId = 0) {
    const t = now();
    const craftable = RECIPES.filter((rc) => maxCraftableBatches(role, rc) >= 1);
    if (!craftable.length) return null;
    // Ưu tiên đan dược chưa có buff đang kích hoạt trên người
    const inactive = craftable.find((rc) => !itemBuffRules?.active?.(role, rc.rewardId, t));
    if (inactive) return inactive;
    if (preferredHerbId === ITEM_IDS.NINE_LEAF_GANO) {
      const cp = craftable.find((rc) => rc.rewardId === ITEM_IDS.CHIEN_PHU);
      if (cp) return cp;
    }
    return craftable[0];
  }

  function claimDailyHerbPack(ws, t = now()) {
    const r = ws.role;
    r.alchemyState ||= {};
    const today = dayKey(t);
    if (r.alchemyState.dailyClaimDay === today) {
      const msg = 'Hôm nay đại hiệp đã nhận [Túi Dược Thảo Luyện Đan Ngày] của Thần Y rồi! Hãy săn thêm trên bản đồ 20301..20328 hoặc quay lại vào ngày mai.';
      notice(ws, msg);
      return { ok: false, alreadyClaimed: true, message: msg };
    }

    const pack = [
      { id: ITEM_IDS.SNOW_LOTUS, count: 3 },
      { id: ITEM_IDS.NINE_LEAF_GANO, count: 3 },
      { id: ITEM_IDS.BEAST_CORE, count: 1 },
    ];
    inventory?.held?.(ws, pack);

    const snap = (r.inventory?.slots || []).map((x) => ({ ...x }));
    let baggedAll = true;
    for (const rw of pack) {
      if (!inventory?.grant?.(r, rw.id, rw.count)) {
        baggedAll = false;
        break;
      }
    }

    if (!baggedAll) {
      r.inventory.slots = snap;
      if (deliverMail) {
        deliverMail(r, {
          from: 'Thần Y Tương Dương',
          title: 'Túi Dược Thảo Luyện Đan Ngày',
          body: 'Túi đồ của đại hiệp đã đầy, Thần Y gửi Thiên Sơn Tuyết Liên ×3, Cửu Diệp Linh Chi ×3 & Yêu Thú Nội Đan ×1 qua Phi Cáp Truyền Thư!',
          items: pack.map((x) => ({ id: x.id, count: x.count, bind: true })),
        });
      } else {
        const msg = 'Túi đồ đã đầy, hãy dọn trống ít nhất 3 ô để nhận Túi Dược Thảo Luyện Đan Ngày.';
        notice(ws, msg);
        return { ok: false, message: msg };
      }
    }

    r.alchemyState.dailyClaimDay = today;
    save();
    onChange(ws);
    const msg = baggedAll
      ? '🌿 Nhận thành công [Túi Dược Thảo Luyện Đan Ngày]: Thiên Sơn Tuyết Liên ×3, Cửu Diệp Linh Chi ×3, Yêu Thú Nội Đan ×1 (đủ khai lò luyện ngay 1 viên Linh Dược Đặc Chế)!'
      : '🌿 Túi đầy — đã gửi [Túi Dược Thảo Luyện Đan Ngày] vào Phi Cáp Truyền Thư (phím H)!';
    notice(ws, msg);
    chatSys(ws, '【Lò Luyện Đan】', msg);
    return { ok: true, mailed: !baggedAll, message: msg };
  }

  function refineElixir(ws, query = 'auto', rawBatches = 1) {
    const r = ws.role;
    const isAuto = !query || normalizeToken(query) === 'auto';
    const recipe = isAuto ? pickAutoRecipe(r) : resolveRecipe(query);

    if (!recipe) {
      if (isAuto) {
        const msg = 'Chưa đủ thảo dược/nội đan để khai lò luyện đan. Gõ /luyendan nhan để nhận Túi Dược Thảo Ngày miễn phí hoặc săn quái bản đồ 20301..20328!';
        notice(ws, msg);
        chatSys(ws, '【Lò Luyện Đan】', statusLines(ws));
        return { ok: false, message: msg };
      }
      const msg = 'Công thức không hợp lệ. Chọn: 1 (kimdan — Cửu Chuyển Kim Đan), 2 (chienphu — Cuồng Bạo Chiến Phù), 3 (hotam — Bích Ngọc Hộ Tâm Đan).';
      notice(ws, msg);
      return { ok: false, message: msg };
    }

    const avail = maxCraftableBatches(r, recipe);
    if (avail < 1) {
      const needCopper = (r.copper || 0) < recipe.copper ? ` (thiếu ${(recipe.copper - (r.copper || 0)).toLocaleString('vi-VN')} Đồng)` : '';
      const msg = `Chưa đủ nguyên liệu luyện [${recipe.name}]: ${formatRecipeProgress(r, recipe)} · ${recipe.copper.toLocaleString('vi-VN')} Đồng${needCopper}.`;
      notice(ws, msg);
      return { ok: false, message: msg };
    }

    const req = rawBatches === 'all' ? avail : Math.max(1, Math.min(99, Math.floor(Number(rawBatches) || 1)));
    const batches = Math.min(req, avail);

    // Đứng cạnh Đan Lô của Thần Y (Tương Dương 81:36) được trợ hỏa: 20% xác suất Đại Thành Luyện Đan ra thêm đan dược!
    const atFurnace = nearAlchemistNpc(r);
    let bonusPills = 0;
    if (atFurnace) {
      for (let i = 0; i < batches; i++) {
        if (random() < 0.20) bonusPills++;
      }
    }
    const totalMade = batches + bonusPills;

    inventory?.held?.(ws, [{ id: recipe.rewardId }]);
    const snap = (r.inventory?.slots || []).map((x) => ({ ...x }));
    for (const c of recipe.costs) {
      spendBagItem(r, c.id, c.count * batches);
    }
    if (!inventory?.grant?.(r, recipe.rewardId, totalMade)) {
      r.inventory.slots = snap;
      const msg = 'Túi đồ đã đầy, hãy dọn trống ít nhất 1 ô trước khi khai lò luyện đan.';
      notice(ws, msg);
      return { ok: false, message: msg };
    }
    r.copper = (r.copper || 0) - recipe.copper * batches;
    r.alchemyState ||= {};
    r.alchemyState.totalCrafted = (r.alchemyState.totalCrafted || 0) + totalMade;

    save();
    onChange(ws);

    const bonusTag = bonusPills > 0 ? ` (Thần Y trợ hỏa Đại Thành +${bonusPills} viên!)` : '';
    const msg = `🔥 Khai lò thành công! Đã luyện chế ${totalMade} × 【${recipe.name}】${bonusTag} — ${recipe.summary}. Nhấp đúp trong túi hoặc gõ /luyendan dung ${recipe.key} để phục dụng!`;
    notice(ws, msg);
    chatSys(ws, '【Lò Luyện Đan】', msg);
    if (totalMade >= 3 || bonusPills > 0) {
      broadcast(`【Đan Hương Chấn Động】Đại hiệp [${r.name}] tại Đan Lô Thần Y Tương Dương đã luyện xuất ${totalMade} viên 【${recipe.name}】, hương đan tỏa khắp thành!`);
    }
    return { ok: true, recipe, batches, bonusPills, totalMade, message: msg };
  }

  function consumeElixirByCommand(ws, query = 'all') {
    const r = ws.role;
    const tok = normalizeToken(query);
    const targets = (!tok || tok === 'all' || tok === 'tatca')
      ? RECIPES
      : [resolveRecipe(tok)].filter(Boolean);

    if (!targets.length) {
      const msg = 'Hãy chọn linh dược muốn dùng: /luyendan dung <kimdan|chienphu|hotam|all>.';
      notice(ws, msg);
      return { ok: false, message: msg };
    }

    let usedCount = 0;
    const usedNames = [];
    for (const rc of targets) {
      const slotIt = (r.inventory?.slots || []).find((it) => it && it.slot >= 100 && it.id === rc.rewardId && it.count > 0);
      if (!slotIt) continue;
      const before = slotIt.count;
      const pkt = Buffer.alloc(10);
      pkt.writeInt32BE(slotIt.id, 0);
      pkt.writeInt16BE(slotIt.slot, 4);
      pkt.writeInt32BE(1, 6);
      inventory?.handle?.(ws, 260, pkt);
      const after = bagCount(r, rc.rewardId);
      if (slotIt.count < before || !r.inventory.slots.includes(slotIt)) {
        usedCount++;
        usedNames.push(rc.name);
      } else {
        void after;
      }
    }

    if (usedCount === 0) {
      const msg = 'Trong túi chưa có Linh Dược tương ứng hoặc thời hạn buff đã đạt trần tối đa.';
      notice(ws, msg);
      return { ok: false, message: msg };
    }
    const msg = `💊 Đã phục dụng: ${usedNames.join(', ')}! Kiểm tra biểu tượng đếm ngược trên thanh Buff nhân vật.`;
    return { ok: true, usedCount, usedNames, message: msg };
  }

  function formatRemaining(ms) {
    const totalSec = Math.max(0, Math.ceil(ms / 1000));
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${m}p${String(s).padStart(2, '0')}s`;
  }

  function statusLines(ws) {
    const r = ws.role;
    const t = now();
    const activeTags = [];
    for (const rc of RECIPES) {
      const eff = r.combat?.effects?.[rc.rewardId];
      if (eff && eff.until > t) {
        activeTags.push(`🟢 ${rc.name} (còn ${formatRemaining(eff.until - t)})`);
      }
    }
    const lines = [
      `⚗️ 【Lò Luyện Đan & Linh Dược Chiến Đấu — Thần Y Tương Dương (81:36)】`,
      `🌿 Thảo dược trong túi: Thiên Sơn Tuyết Liên ×${bagCount(r, ITEM_IDS.SNOW_LOTUS)} · Cửu Diệp Linh Chi ×${bagCount(r, ITEM_IDS.NINE_LEAF_GANO)} · Yêu Thú Nội Đan ×${bagCount(r, ITEM_IDS.BEAST_CORE)}`,
      `💊 Đan dược hiện có: Cửu Chuyển Kim Đan ×${bagCount(r, ITEM_IDS.KIM_DAN)} · Cuồng Bạo Chiến Phù ×${bagCount(r, ITEM_IDS.CHIEN_PHU)} · Bích Ngọc Hộ Tâm Đan ×${bagCount(r, ITEM_IDS.HO_TAM_DAN)}`,
      `✨ Buff Linh Dược đang hiệu lực (bảo lưu qua đăng nhập): ${activeTags.length ? activeTags.join(' · ') : 'Chưa kích hoạt'}`,
      ...RECIPES.map((rc) => {
        const can = maxCraftableBatches(r, rc);
        return `   #${rc.order} [${rc.name}] (${rc.summary}) — Cần: ${formatRecipeProgress(r, rc)}, ${rc.copper.toLocaleString('vi-VN')} Đồng ${can > 0 ? `✅ (Luyện được ${can} viên)` : ''}`;
      }),
      '👉 Lệnh nhanh: /luyendan nhan (Túi thảo dược ngày) · /luyendan luyen <1|2|3> [sl] · /luyendan dung <1|2|3|all> · /luyendan bay',
    ];
    return lines;
  }

  function flyToAlchemist(ws) {
    if (!canTeleport(ws)) return { ok: false };
    const r = ws.role;
    if (r.scene !== ALCHEMY_NPC.scene) {
      if (!transfer || !transfer(ws, ALCHEMY_NPC.scene)) {
        notice(ws, 'Không thể truyền tống về Tương Dương lúc này.');
        return { ok: false };
      }
    }
    r.x = ALCHEMY_NPC.x;
    r.y = ALCHEMY_NPC.y;
    if (ws.entity) moveEntity?.(ws.entity, r.x, r.y);
    send(ws, 102, (w) => w.u32(r.scene).u16(r.x).u16(r.y));
    openNpcMenu?.(ws, ALCHEMY_NPC.npcId);
    save();
    const msg = `Đã truyền tống tới Đan Lô [${ALCHEMY_NPC.name}] tại Tương Dương (${ALCHEMY_NPC.x}:${ALCHEMY_NPC.y})! (Luyện đan cạnh Thần Y hưởng +20% cơ hội Đại Thành ×2 đan dược)`;
    notice(ws, msg);
    return { ok: true, message: msg };
  }

  function handleNpcClaim(ws, npcId, func, t = now()) {
    if ((Number(npcId) || 0) !== ALCHEMY_NPC.npcId) return false;
    const fn = Number(func) || 0;
    if (fn === NPC_FUNCS.DAILY_HERBS) {
      claimDailyHerbPack(ws, t);
      return true;
    }
    if (fn === NPC_FUNCS.REFINE) {
      refineElixir(ws, 'auto', 1);
      return true;
    }
    return false;
  }

  // Nhấp đúp thảo dược/nội đan (912501..912503) trong túi: nếu đủ nguyên liệu thì khai lò luyện ngay,
  // nếu chưa đủ thì hiển thị bảng tiến độ Lò Luyện Đan mà không làm mất thảo dược!
  function use(ws, item) {
    if (!ws?.ready || !item || !HERB_IDS.has(item.id)) return false;
    const pick = pickAutoRecipe(ws.role, item.id);
    if (pick) {
      refineElixir(ws, pick.key, 1);
      return true;
    }
    chatSys(ws, '【Lò Luyện Đan】', statusLines(ws));
    notice(ws, 'Chưa đủ nguyên liệu kết đan — đã hiển thị công thức Lò Luyện Đan trên khung chat (gõ /luyendan nhan để nhận Túi Dược Thảo Ngày!).');
    return true;
  }

  return {
    use,
    claimDailyHerbPack,
    refineElixir,
    consumeElixirByCommand,
    statusLines,
    flyToAlchemist,
    handleNpcClaim,
    nearAlchemistNpc,
  };
}

module.exports = createAlchemyFurnace;
module.exports.ITEM_IDS = ITEM_IDS;
module.exports.ITEMS = ITEMS;
module.exports.ALCHEMY_NPC = ALCHEMY_NPC;
module.exports.NPC_FUNCS = NPC_FUNCS;
module.exports.RECIPES = RECIPES;
module.exports.HERB_IDS = HERB_IDS;
module.exports.ELIXIR_IDS = ELIXIR_IDS;
module.exports.resolveRecipe = resolveRecipe;
module.exports.bagCount = bagCount;
module.exports.maxCraftableBatches = maxCraftableBatches;
module.exports.rollMonsterDrops = rollMonsterDrops;
