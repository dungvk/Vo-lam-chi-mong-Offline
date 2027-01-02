// Hệ thống Lệnh Chat Giang Hồ & Lệnh GM Trực Tiếp Trong Khung Chat (C4 -> S108 / S112).
// Không đụng giao thức nhị phân gốc của client H5 (build 7c1bebf98598):
//   - Mọi người chơi dùng được: /help, /tyvo [tên], /chapnhan, /tuchoi, /boss, /vip, /code <mã>, /unstuck, /donetui
//   - Máy chủ Localhost / GM dùng thêm: /gm, /nap <tp>, /item <id|tên> [sl], /level <cấp>, /tp <map> [x] [y], /x2 [phút], /clone <sl|gather|off>, /summonboss [sl]
const { itemDefinitions, qualityOf } = require('./inventory.cjs');
const { fold } = require('./economy-wire.cjs');
const wardrobe = require('./wardrobe.cjs');
const appearance = require('./appearance.cjs');
const extraMaps = require('./extra-maps.cjs');

const DUEL_GREETINGS = [
  'Hảo hán có nhã hứng tỷ thí, tại hạ xin lĩnh giáo cao chiêu!',
  'Đao kiếm vô tình nhưng tỷ võ hữu tình, mời đại hiệp xuất chiêu!',
  'Hay lắm! Đang ngứa tay chân, chúng ta phân tài cao thấp một phen!',
  'Cung kính không bằng tuân mệnh, xin thỉnh giáo tuyệt học của đại hiệp!',
];

const plainJunkGear = (it, def) => {
  if (!it || !def || it.slot < 100 || def.kind !== 2) return false;
  // Never touch mount gear, bows/flutes (pos 19), wedding jades (pos 15/16), special relics (pos >= 12), or quality > 1
  if (def.position < 1 || def.position > 11) return false;
  if ((qualityOf(it) || def.quality || 0) > 1) return false;
  if (Array.isArray(it.stars) && it.stars.some(s => s > 0)) return false;
  if (Array.isArray(it.opts) && it.opts.length > 0) return false;
  if (Array.isArray(it.gems) && it.gems.length > 0) return false;
  if (it.innate || it.ascend || it.cvType || it.cvVal) return false;
  return true;
};

module.exports = function createChatCommands({
  send,
  clients,
  scenes,
  collision,
  gameplay,
  cloneBots = null,
  titles = null,
  transfer = null,
  landing = null,
  save = () => {},
  flush = null,
  now = () => Date.now(),
}) {
  const defById = new Map(itemDefinitions.map(d => [d.id, d]));

  function echo(ws, sender, lines) {
    const list = Array.isArray(lines) ? lines : [lines];
    for (const line of list) {
      if (!line) continue;
      send(ws, 108, w => w.u8(0).u32(0).str(sender).str(String(line)));
    }
    if (list[0]) send(ws, 112, w => w.u8(1).str(String(list[0]).slice(0, 180)));
  }

  function samePlacePeers(ws) {
    const r = ws.role;
    const myPlace = ws.entity?.place ?? r.scene;
    const out = [];
    for (const p of clients) {
      if (p === ws || !p.ready || !p.role || p.role.scene !== r.scene) continue;
      if ((p.entity?.place ?? p.role.scene) !== myPlace) continue;
      out.push(p);
    }
    return out;
  }

  function findDuelTarget(ws, query) {
    const peers = samePlacePeers(ws);
    if (!peers.length) return null;
    const q = fold(String(query || '').trim());
    if (q) {
      return (
        peers.find(p => fold(p.role.name) === q) ||
        peers.find(p => fold(p.role.name).includes(q)) ||
        null
      );
    }
    // Without name: pick nearest alive player or Clone AI within 18 tiles
    const r = ws.role;
    return peers
      .filter(p => !gameplay.duel.inDuel(p) && (p.role.combat?.hp ?? 1) > 0)
      .map(p => ({ p, dist: Math.hypot((p.role.x || 0) - r.x, (p.role.y || 0) - r.y) }))
      .filter(x => x.dist <= 18)
      .sort((a, b) => a.dist - b.dist)[0]?.p || null;
  }

  function handleDuelCommand(ws, arg) {
    const target = findDuelTarget(ws, arg);
    if (!target) {
      echo(ws, '【Tỷ Võ】', arg
        ? `Không tìm thấy cao thủ "${arg}" ở cùng khu vực để thách đấu.`
        : 'Không có người chơi hoặc cao thủ Clone AI nào đứng gần (≤18 ô). Gõ /tyvo <tên> để chỉ định!');
      return;
    }
    if (target.isBot) {
      gameplay.auto.stop(target);
      gameplay.meditation.stop(target);
      if (target.role.mounts) target.role.mounts.rideId = 0;
    }
    const err = gameplay.duel.invite(ws, target.role.id);
    if (err) return;
    if (target.isBot) {
      const line = DUEL_GREETINGS[Math.floor(Math.random() * DUEL_GREETINGS.length)];
      send(ws, 108, w => w.u8(1).u32(target.role.id).str(target.role.name).str(line));
      const acceptTimer = setTimeout(() => {
        if (!ws.ready || ws.detached || !target.ready || target.detached) return;
        gameplay.duel.respond(target, true);
      }, 350);
      acceptTimer.unref?.();
    } else {
      echo(target, '【Tỷ Võ】', `${ws.role.name} mời bạn Tỷ Võ 1v1! Gõ /chapnhan để giao đấu hoặc /tuchoi để từ chối.`);
    }
  }

  function handleBossCommand(ws) {
    const we = gameplay.worldEvents?.status?.();
    const golden = we?.goldenBosses || [];
    const worldBosses = (gameplay.activity?.bossStatus?.() || []).filter(b => b.alive || b.percent > 0);
    const lines = [];
    if (golden.length > 0) {
      lines.push(`🔥 BOSS Hoàng Kim đang giáng thế (${golden.length}):`);
      for (const b of golden.slice(0, 6)) {
        lines.push(` • ${b.name} (Cấp ${b.level}) tại ${b.map || '#' + b.sceneId} (${b.x}:${b.y}) — Máu ${b.percent}%`);
      }
    } else {
      lines.push('Hiện chưa có BOSS Hoàng Kim đột kích trên bản đồ.');
    }
    if (we?.activeEvent) {
      const mins = Math.ceil((we.activeEvent.secondsLeft || 0) / 60);
      lines.push(`⚔ Sự kiện bản đồ: [${we.activeEvent.name}] — còn ${mins} phút (${we.activeEvent.aliveCount} mục tiêu).`);
    }
    const nextWave = gameplay.systemEvents?.status?.()?.worldBoss;
    lines.push(`🐉 BOSS Thế Giới dã ngoại: ${worldBosses.length} con sẵn sàng${nextWave?.nextText ? ` · Đợt hồi sinh kế: ${nextWave.nextText}` : ''}.`);
    echo(ws, '【Tình Báo BOSS】', lines);
  }

  function handleVipCommand(ws) {
    const r = ws.role;
    const t = now();
    const vng = gameplay.vngEvents;
    const totalPaid = Math.floor(Number(r.vngEvents?.totalPaid || 0));
    const thresholds = vng?.vipThresholds?.() || [100, 500, 1000, 2500, 5000, 10000, 18000, 30000, 50000, 75000, 100000, 150000];
    let vipLv = 0;
    let nextNeed = 0;
    for (const thr of thresholds) {
      if (totalPaid >= thr) vipLv++;
      else { nextNeed = thr - totalPaid; break; }
    }
    const passes = vng?.passSummary?.(r, t) || { weeklyDaysLeft: 0, monthlyDaysLeft: 0 };
    const x2 = gameplay.systemEvents?.expMultiplier?.() || 1;
    const mapMult = gameplay.worldEvents?.expMultiplierForScene?.(r.scene) || 1;
    const totalMult = Number((x2 * mapMult).toFixed(2));
    const passText = [
      passes.weeklyDaysLeft > 0 ? `Thẻ Tuần còn ${passes.weeklyDaysLeft} ngày` : 'Thẻ Tuần: Chưa mở',
      passes.monthlyDaysLeft > 0 ? `Thẻ Tháng còn ${passes.monthlyDaysLeft} ngày` : 'Thẻ Tháng: Chưa mở',
    ].join(' · ');
    const reincTag = r.reincarnation ? ` · Chuyển Sinh Tầng ${r.reincarnation}/9` : '';
    const ascTag = r.ascension ? ` · Phi Thăng Tầng ${r.ascension}/6` : '';
    const trialTag = r.waveTrialBest ? ` · Cửu Trùng Tháp Tầng ${r.waveTrialBest}/20` : '';
    echo(ws, '【Đặc Quyền VIP】', [
      `Nhân vật ${r.name}: VIP ${vipLv}${reincTag}${ascTag}${trialTag} (Tổng nạp: ${totalPaid.toLocaleString('vi-VN')} TPoint${nextNeed > 0 ? ` · Còn ${nextNeed.toLocaleString('vi-VN')} TP lên VIP ${vipLv + 1}` : ' · Đạt Đỉnh Phong VIP 12'})`,
      `Ví hiện có: ${(r.wallet?.gold || 0).toLocaleString('vi-VN')} TPoint · ${(r.wallet?.locked || 0).toLocaleString('vi-VN')} TP Khóa · Hệ số EXP bản đồ: X${totalMult}`,
      `Đặc quyền thẻ: ${passText} (Nạp miễn phí tại /nap-tien/)`,
    ]);
  }

  function handleUnstuckCommand(ws) {
    const r = ws.role;
    const t = now();
    if ((r.combat?.hp ?? 1) <= 0) {
      echo(ws, '【Hỗ Trợ】', 'Nhân vật đang tử vong — hãy chọn Hồi sinh trước khi gỡ kẹt.');
      return;
    }
    if ((r.combat?.pvpUntil || 0) > t && !gameplay.duel.inDuel(ws)) {
      echo(ws, '【Hỗ Trợ】', 'Đang trong giao tranh PK, không thể dùng /unstuck lúc này.');
      return;
    }
    if (gameplay.waveTrial?.inTrial?.(ws)) {
      gameplay.waveTrial.leave(ws, { reason: 'Đã rời Thí Luyện Sinh Tử và đưa đại hiệp về bản đồ cũ an toàn!' });
      return;
    }
    if (gameplay.duel.inDuel(ws)) gameplay.duel.logout(ws);
    gameplay.economy?.logout?.(ws);
    gameplay.meditation.stop(ws);
    gameplay.auto.stop(ws);
    gameplay.jump.stop(ws);
    if (ws.entity) gameplay.effects.clear(ws.entity);
    if (transfer && transfer(ws, 20002)) {
      save();
      echo(ws, '【Hỗ Trợ】', 'Đã gỡ kẹt trạng thái và đưa đại hiệp về thành Tương Dương an toàn!');
    } else {
      echo(ws, '【Hỗ Trợ】', 'Đã làm mới trạng thái hành động của nhân vật.');
    }
  }

  function handleCleanBagCommand(ws) {
    const r = ws.role;
    gameplay.init(r);
    const before = r.inventory.slots.length;
    r.inventory.slots = r.inventory.slots.filter(it => !plainJunkGear(it, defById.get(it.id)));
    const removed = before - r.inventory.slots.length;
    if (removed > 0) {
      save();
      gameplay.inventory.snapshot(ws);
      echo(ws, '【Hành Trang】', `Đã dọn sạch ${removed} trang bị trắng/thường rác khỏi túi đồ! (Trang bị hiếm, cường hóa và đạo cụ được bảo toàn 100%).`);
    } else {
      echo(ws, '【Hành Trang】', 'Trong túi không có trang bị trắng/thường rác nào cần dọn.');
    }
  }

  function handleNewbieMailCommand(ws) {
    const r = ws.role;
    if (r.welcomeMailDelivered) {
      echo(ws, '【Phúc Lợi Tân Thủ】', 'Đại hiệp đã nhận Thư Lễ Bao Tân Thủ qua Phi Cáp Truyền Thư rồi! Hãy mở Hộp Thư (phím H) để kiểm tra.');
      return;
    }
    r.welcomeMailDelivered = true;
    gameplay.economy.mail.deliver(r, {
      from: 'Võ Lâm Minh Chủ',
      title: 'Đại Lễ Bao Tân Thủ Giang Hồ',
      body: 'Chào mừng đại hiệp bước chân vào Võ Lâm Chí Mộng! Các lệnh cẩm nang đặc sắc: /truyna (Truy Nã 10 vòng), /thiluyen (Cửu Trùng Tháp 20 tầng), /chuyensinh (Cửu Chuyển Luân Hồi), /maxskill, /automua, /autodon!',
      copper: 500000,
      locked: 500,
      items: [
        { id: 900001, count: 99, bind: true },
        { id: 900002, count: 99, bind: true },
        { id: 1213, count: 10, bind: true },
      ],
    });
    save();
    echo(ws, '【Phúc Lợi Tân Thủ】', 'Đã gửi 【Đại Lễ Bao Tân Thủ Giang Hồ】 (+500.000 Đồng, +500 TP Khóa, Thuốc & Long Châu) vào Phi Cáp Truyền Thư (phím H)!');
  }

  function handleMaxSkillCommand(ws) {
    const r = ws.role;
    gameplay.init(r);
    const maxLv = Math.max(1, r.level || 1);
    const chuongSkills = new Set([88001, 88002, 88003]);
    let totalUpgrades = 0;
    let totalCost = 0;
    for (const [idStr, k] of Object.entries(r.known || {})) {
      const sid = Number(idStr);
      if (!k || sid === 50000 || chuongSkills.has(sid)) continue;
      while ((k.level || 1) < maxLv) {
        const stepCost = 100 * (k.level || 1);
        if ((r.copper || 0) < stepCost) break;
        r.copper -= stepCost;
        k.level = (k.level || 1) + 1;
        totalCost += stepCost;
        totalUpgrades++;
      }
    }
    if (totalUpgrades > 0) {
      gameplay.invalidateRoleCache?.(r);
      gameplay.state(ws);
      gameplay.self(ws);
      gameplay.sheet(ws);
      save();
      echo(ws, '【Võ Học】', `Đã lĩnh ngộ nhanh +${totalUpgrades} tầng kỹ năng lên tối đa Cấp ${maxLv} (-${totalCost.toLocaleString('vi-VN')} Đồng)!`);
    } else {
      const needMoreCopper = Object.entries(r.known || {}).some(
        ([idStr, k]) => Number(idStr) !== 50000 && !chuongSkills.has(Number(idStr)) && (k?.level || 1) < maxLv,
      );
      echo(ws, '【Võ Học】', needMoreCopper
        ? `Không đủ Đồng để tiếp tục nâng kỹ năng lên Cấp ${maxLv} (hiện có ${(r.copper || 0).toLocaleString('vi-VN')} Đồng).`
        : `Toàn bộ kỹ năng đã học đều đã đạt đỉnh phong theo Cấp ${maxLv}!`);
    }
  }

  function handleAutoBuyCommand(ws, arg) {
    const r = ws.role;
    const sub = String(arg || '').toLowerCase();
    if (sub === 'on' || sub === 'bat' || sub === '1') r.autoBuyPotion = true;
    else if (sub === 'off' || sub === 'tat' || sub === '0') r.autoBuyPotion = false;
    else r.autoBuyPotion = r.autoBuyPotion === false;
    save();
    echo(
      ws,
      '【Treo Máy】',
      r.autoBuyPotion !== false
        ? 'Đã BẬT 【Tự Mua Thuốc Thông Minh】: khi treo máy cạn bình máu/mana sẽ tự dùng Đồng mua tiếp 20 bình và bơm ngay!'
        : 'Đã TẮT 【Tự Mua Thuốc Thông Minh】.',
    );
  }

  function handleAutoRecycleCommand(ws, arg) {
    const r = ws.role;
    const sub = String(arg || '').toLowerCase();
    if (sub === 'on' || sub === 'bat' || sub === '1') r.autoRecycleJunk = true;
    else if (sub === 'off' || sub === 'tat' || sub === '0') r.autoRecycleJunk = false;
    else r.autoRecycleJunk = !r.autoRecycleJunk;
    save();
    if (r.autoRecycleJunk && gameplay.recycleJunkGear) {
      const res = gameplay.recycleJunkGear(ws, { notify: false });
      echo(
        ws,
        '【Treo Máy】',
        `Đã BẬT 【Tự Thu Hồi Đồ Trắng Rác】 khi treo máy nhặt đồ!` +
          (res.sold > 0 ? ` (Vừa bán nhanh ${res.sold} món rác thu về +${res.copper.toLocaleString('vi-VN')} Đồng)` : ''),
      );
    } else {
      echo(ws, '【Treo Máy】', r.autoRecycleJunk ? 'Đã BẬT 【Tự Thu Hồi Đồ Trắng Rác】!' : 'Đã TẮT 【Tự Thu Hồi Đồ Trắng Rác】.');
    }
  }

  function handleReincarnationCommand(ws, arg) {
    if (!gameplay.reincarnation) {
      echo(ws, '【Chuyển Sinh】', 'Hệ thống Chuyển Sinh chưa được kích hoạt.');
      return;
    }
    const sub = String(arg || '').toLowerCase();
    if (sub === 'info' || sub === 'xem') {
      echo(ws, '【Cửu Chuyển Luân Hồi】', gameplay.reincarnation.infoLines(ws.role));
      return;
    }
    const cur = gameplay.reincarnation.tierOf(ws.role);
    const next = gameplay.reincarnation.specOf(cur + 1);
    // Nếu gõ /chuyensinh (không tham số): nếu đủ điều kiện đột phá thì đột phá luôn, chưa đủ thì hiển thị bảng tiến độ chi tiết!
    if (!sub && (!next || (ws.role.level || 1) < next.needLevel || (ws.role.copper || 0) < next.copper || (ws.role.zhenqi?.now || 0) < next.zhenqi)) {
      echo(ws, '【Cửu Chuyển Luân Hồi】', gameplay.reincarnation.infoLines(ws.role));
      return;
    }
    const res = gameplay.reincarnation.attemptBreakthrough(ws);
    if (res.ok) titles?.sync?.();
    echo(ws, '【Cửu Chuyển Luân Hồi】', res.lines);
  }

  function handleAscensionCommand(ws, arg) {
    if (!gameplay.ascension) {
      echo(ws, '【Phi Thăng Tam Giới】', 'Hệ thống Phi Thăng Tam Giới chưa được kích hoạt.');
      return;
    }
    const r = ws.role;
    const sub = String(arg || '').toLowerCase();
    if (sub === 'info' || sub === 'xem') {
      echo(ws, '【Phi Thăng Tam Giới & Hồng Hoang】', gameplay.ascension.infoLines(r));
      return;
    }
    if (['bay', 'tp', 'go', 'canhgioi'].includes(sub)) {
      const cur = gameplay.ascension.tierOf(r);
      const spec = gameplay.ascension.specOf(Math.max(1, cur)) || gameplay.ascension.specOf(1);
      const sc = spec ? scenes.get(spec.homeScene) : null;
      if (!sc || !canSafeTeleport(ws, '【Phi Thăng Tam Giới】') || !transfer || !transfer(ws, sc.id)) {
        echo(ws, '【Phi Thăng Tam Giới】', 'Không thể truyền tống tới bản đồ bản mệnh lúc này.');
        return;
      }
      save();
      send(ws, 117, (w) => w.u32(r.id));
      echo(ws, '【Phi Thăng Tam Giới】', `🌌 Đã phi thăng truyền tống tới cõi bản mệnh 【${sc.name}】 (${spec.realmTag})!`);
      return;
    }
    const cur = gameplay.ascension.tierOf(r);
    const next = gameplay.ascension.specOf(cur + 1);
    if (
      !sub &&
      (!next ||
        (r.level || 1) < next.needLevel ||
        (r.reincarnation || 0) < next.needReinc ||
        (r.copper || 0) < next.copper ||
        (r.zhenqi?.now || 0) < next.zhenqi)
    ) {
      echo(ws, '【Phi Thăng Tam Giới & Hồng Hoang】', gameplay.ascension.infoLines(r));
      return;
    }
    const res = gameplay.ascension.attemptAscension(ws);
    if (res.ok) titles?.sync?.();
    echo(ws, '【Phi Thăng Tam Giới & Hồng Hoang】', res.lines);
  }

  function handleBountyCommand(ws, args) {
    if (!gameplay.bounty) {
      echo(ws, '【Truy Nã】', 'Hệ thống Truy Nã chưa khả dụng.');
      return;
    }
    const list = Array.isArray(args) ? args : [args];
    const sub = String(list[0] || '').toLowerCase();
    const rest = list.slice(1).join(' ').trim();
    if (['tp', 'go', 'bay'].includes(sub)) {
      echo(ws, '【Lục Phiến Môn】', gameplay.bounty.teleportToTarget(ws));
    } else if (['doi', 'reroll', 'new'].includes(sub)) {
      if (rest) {
        echo(ws, '【Bảo Khố Hiệp Nghĩa】', gameplay.bounty.exchangeChivalry(ws, rest));
      } else {
        echo(ws, '【Lục Phiến Môn】', gameplay.bounty.rerollTarget(ws));
      }
    } else if (['5sao', '5*', 'tangsao', 'acba', 'fivestar'].includes(sub)) {
      echo(ws, '【Lục Phiến Môn】', gameplay.bounty.elevateToFiveStar(ws));
    } else if (['todoi', 'vaydanh', 'clone', 'squad', 'pt'].includes(sub)) {
      echo(ws, '【Lục Phiến Môn】', gameplay.bounty.rallySquadCommand(ws));
    } else if (['nhan', 'lenh', 'daily'].includes(sub)) {
      echo(ws, '【Lục Phiến Môn】', gameplay.bounty.claimDailyWarrant(ws));
    } else if (['shop', 'kho', 'hiep', 'hiepnghia', 'baokho'].includes(sub)) {
      if (rest) {
        echo(ws, '【Bảo Khố Hiệp Nghĩa】', gameplay.bounty.exchangeChivalry(ws, rest));
      } else {
        echo(ws, '【Bảo Khố Hiệp Nghĩa】', gameplay.bounty.shopLines(ws));
      }
    } else if (['doiqua', 'thuong', 'exchange', 'buy'].includes(sub)) {
      echo(ws, '【Bảo Khố Hiệp Nghĩa】', gameplay.bounty.exchangeChivalry(ws, rest));
    } else if (['moruong', 'mo', 'open'].includes(sub)) {
      const lines = gameplay.bounty.openBagChestsCommand(ws);
      if (lines.length) echo(ws, '【Bảo Khố Hiệp Nghĩa】', lines);
    } else if (['npc', 'bodau', 'lucphienmon'].includes(sub)) {
      echo(ws, '【Lục Phiến Môn】', gameplay.bounty.teleportToNpc(ws));
    } else {
      echo(ws, '【Lục Phiến Môn】', gameplay.bounty.statusLines(ws));
    }
  }

  function broadcastLook(ws) {
    const r = ws.role;
    const writeLook = w => {
      w.u32(r.id);
      appearance.write(w, r);
    };
    if (ws.entity && gameplay.effects?.world?.observers) {
      for (const peer of gameplay.effects.world.observers(ws.entity)) send(peer, 116, writeLook);
    } else {
      gameplay.state(ws);
      send(ws, 116, writeLook);
    }
  }

  function handleWardrobeCommand(ws, args) {
    const r = ws.role;
    const sub = String(args[0] || '').toLowerCase();
    if (!sub || sub === 'xem' || sub === 'list' || sub === 'info') {
      echo(ws, '【Tủ Ngoại Trang】', wardrobe.describeSummary(r));
      return;
    }
    if (['macdinh', 'reset', 'goc', 'off'].includes(sub)) {
      wardrobe.resetAll(r);
      save();
      broadcastLook(ws);
      echo(ws, '【Tủ Ngoại Trang】', 'Đã khôi phục toàn bộ diện mạo nhân vật về trang bị gốc!');
      return;
    }
    if (['ngau', 'random', 'dep'].includes(sub)) {
      const picked = wardrobe.randomize(r);
      save();
      broadcastLook(ws);
      echo(
        ws,
        '【Tủ Ngoại Trang】',
        `✨ Đã phối bộ ngoại trang ngẫu nhiên: 【${picked.costume.name}】 + 【${picked.weapon.name}】 + 【${picked.back.name}】${picked.orbs ? ` + 【${picked.orbs.name}】` : ''}!`,
      );
      return;
    }
    const catMap = {
      ao: 'costume', camy: 'costume', giap: 'costume',
      vk: 'weapon', vukhi: 'weapon', thanbinh: 'weapon',
      lung: 'back', cung: 'back', tieu: 'back',
      chau: 'orbs', linhchau: 'orbs', haoquang: 'orbs',
    };
    const catKey = catMap[sub];
    if (!catKey || args.length < 2) {
      echo(ws, '【Tủ Ngoại Trang】', wardrobe.describeSummary(r));
      return;
    }
    const res = wardrobe.selectOption(r, catKey, args.slice(1).join(' '));
    if (res.ok) {
      if (res.unlockedNow) gameplay.inventory.wallet(ws);
      save();
      broadcastLook(ws);
    }
    echo(ws, '【Tủ Ngoại Trang】', res.message);
  }

  function canSafeTeleport(ws, tag = '【Truyền Tống】') {
    const r = ws.role;
    const t = now();
    if ((r.combat?.hp ?? 1) <= 0) {
      echo(ws, tag, 'Nhân vật đang tử vong — hãy Hồi sinh trước khi truyền tống bản đồ.');
      return false;
    }
    if ((r.combat?.pvpUntil || 0) > t && !gameplay.duel.inDuel(ws)) {
      echo(ws, tag, 'Đang trong giao tranh PK, không thể truyền tống bản đồ lúc này.');
      return false;
    }
    if (gameplay.waveTrial?.inTrial?.(ws)) gameplay.waveTrial.leave(ws, { silent: true });
    if (gameplay.duel.inDuel(ws)) gameplay.duel.logout(ws);
    gameplay.meditation.stop(ws);
    gameplay.auto.stop(ws);
    gameplay.jump.stop(ws);
    return true;
  }

  function handleBandoCommand(ws, arg) {
    const r = ws.role;
    const raw = String(arg || '').trim();
    if (!raw || ['list', 'xem', 'info', 'ds'].includes(raw.toLowerCase())) {
      echo(ws, '【Bản Đồ & Thánh Địa】', extraMaps.describeMaps(r.scene));
      return;
    }
    const dest = extraMaps.resolveDestination(raw);
    const sc = dest ? scenes.get(dest.id) : findSceneByArg(raw);
    if (!sc) {
      echo(ws, '【Bản Đồ & Thánh Địa】', [
        `Không tìm thấy thánh địa hoặc bản đồ "${raw}".`,
        ...extraMaps.describeMaps(r.scene),
      ]);
      return;
    }
    if (!canSafeTeleport(ws, '【Bản Đồ & Thánh Địa】')) return;
    if (!transfer || !transfer(ws, sc.id)) {
      echo(ws, '【Bản Đồ & Thánh Địa】', `Không thể truyền tống tới ${sc.name} lúc này.`);
      return;
    }
    save();
    send(ws, 117, w => w.u32(r.id));
    echo(
      ws,
      '【Bản Đồ & Thánh Địa】',
      dest
        ? `⚡ Đã phi thân tới 【${dest.name}】 (${dest.sectLabel} · Cấp ${dest.recLevel} · ${dest.theme})!`
        : `⚡ Đã truyền tống tới bản đồ 【${sc.name}】 (#${sc.id})!`,
    );
  }

  function handleHaoQuangCommand(ws, args) {
    const r = ws.role;
    const sub = fold(String(args.join(' ') || '').trim()).replace(/\s+/g, '');
    let targetIdx = 6; // Mặc định: Hào Quang Bản Mệnh 6 Phái (tự đổi theo môn phái hiện tại)
    if (['tat', 'off', '0', 'macdinh', 'reset'].includes(sub)) {
      targetIdx = 0;
    } else if (!sub || ['phai', 'monphai', 'banmenh', 'bat', 'on', 'auto'].includes(sub)) {
      targetIdx = 6;
    } else if (['1', 'thieulam', 'tl', 'phatquang'].includes(sub)) {
      targetIdx = 7;
    } else if (['2', 'toanchan', 'tc', 'thaicuc'].includes(sub)) {
      targetIdx = 8;
    } else if (['3', 'como', 'cm', 'hanbang'].includes(sub)) {
      targetIdx = 9;
    } else if (['4', 'daohoa', 'dh', 'lacanh'].includes(sub)) {
      targetIdx = 10;
    } else if (['5', 'bachda', 'bd', 'linhxa'].includes(sub)) {
      targetIdx = 11;
    } else if (['6', 'minhgiao', 'mg', 'thanhhoa'].includes(sub)) {
      targetIdx = 12;
    } else {
      const direct = wardrobe.selectOption(r, 'orbs', args.join(' '));
      if (direct.ok) {
        if (direct.unlockedNow) gameplay.inventory.wallet(ws);
        save();
        broadcastLook(ws);
        send(ws, 117, w => w.u32(r.id));
      }
      echo(ws, '【Hào Quang Môn Phái】', direct.message);
      return;
    }
    const res = wardrobe.selectOption(r, 'orbs', String(targetIdx));
    if (res.ok) {
      save();
      broadcastLook(ws);
      if (targetIdx > 0) send(ws, 117, w => w.u32(r.id));
    }
    const sa = wardrobe.SECT_AURAS[r.party | 0] || wardrobe.SECT_AURAS[1];
    echo(
      ws,
      '【Hào Quang Môn Phái】',
      targetIdx === 6
        ? `☯️ Đã kích hoạt 【Hào Quang Bản Mệnh — ${sa.name}】 (${sa.sectName})! Khi đổi phái hào quang sẽ tự động biến hóa theo môn phái mới.`
        : res.message,
    );
  }

  function handleLenCapCommand(ws, arg) {
    const r = ws.role;
    const rec = extraMaps.recommendTrainingMap(r, (id) => collision?.maps?.get(id));
    const sp = rec.spec;
    const x2 = gameplay.systemEvents?.expMultiplier?.() || 1;
    const mapMult = gameplay.worldEvents?.expMultiplierForScene?.(sp.id) || 1;
    const liveMult = Number((x2 * mapMult).toFixed(2));
    const effExp = Math.round(rec.avgExp * liveMult);
    const effKills = Math.max(1, Math.ceil(rec.killsForLevel / Math.max(1, liveMult)));
    const sub = String(arg || '').trim().toLowerCase();

    if (['bay', 'tp', 'go', 'ngay', 'auto'].includes(sub)) {
      if (!canSafeTeleport(ws, '【Cố Vấn Luyện Cấp】')) return;
      if (!transfer || !transfer(ws, sp.id)) {
        echo(ws, '【Cố Vấn Luyện Cấp】', `Không thể truyền tống tới ${sp.name} lúc này.`);
        return;
      }
      if (rec.trainSpot) {
        const sc = scenes.get(sp.id);
        const grid = collision?.maps?.get(sp.id);
        const tx = Math.max(2, Math.min((sc?.w || 160) - 3, rec.trainSpot.x));
        const ty = Math.max(2, Math.min((sc?.h || 160) - 3, rec.trainSpot.y));
        if (!grid || !grid.solid(tx, ty)) {
          r.x = tx;
          r.y = ty;
          if (ws.entity) gameplay.effects?.world?.move?.(ws.entity, tx, ty);
          send(ws, 102, (w) => w.i32(r.scene).i16(r.x).i16(r.y).u8(0));
        }
      }
      if (r.autoBuyPotion === undefined) r.autoBuyPotion = true;
      save();
      send(ws, 117, (w) => w.u32(r.id));
      echo(ws, '【Cố Vấn Luyện Cấp】', [
        `⚡ Đã đưa ${r.name} tới tâm bãi quái Siêu EXP 【${sp.name}】 (${r.x}:${r.y}) — ${sp.expTag}!`,
        `🔥 Trung bình ~${effExp.toLocaleString('vi-VN')} EXP + Chân Khí mỗi quái (chỉ ~${effKills} quái là lên cấp, hồi sinh 2.2s)! Bấm phím Z để Treo Máy ngay!`,
      ]);
      return;
    }

    const reincStr = r.reincarnation ? ` · CS ${r.reincarnation}/9` : '';
    const ascStr = r.ascension ? ` · Phi Thăng ${r.ascension}/6` : '';
    echo(ws, '【Cố Vấn Luyện Cấp】', [
      `📈 Nhân vật ${r.name} (Cấp ${r.level || 1}${reincStr}${ascStr}): Bãi luyện tối ưu nhất hiện tại là 【${sp.name}】 (#${sp.id} · ${sp.expTag}).`,
      `⚔ Quái cấp ${sp.monsters[0].level}–${sp.monsters.at(-1).level} (có Linh Thú EXP & Thần Ma): ~${effExp.toLocaleString('vi-VN')} EXP/quái (Hệ số hiện tại X${liveMult}) → chỉ cần ~${effKills} quái/cấp!`,
      r.level >= 200
        ? '🌌 Đã đạt Cấp 200 Đỉnh Phong — gõ /chuyensinh (CS 1–9) hoặc /phithang (Phi Thăng Tam Giới & Hồng Hoang Tầng 1–6, không giảm cấp) để đột phá!'
        : '👉 Gõ /lencap bay (hoặc bấm nút 🚀 Cày Cấp trên HUD) để bay thẳng ra giữa bãi quái!',
    ]);
  }

  function handleSuKienCommand(ws, arg) {
    const r = ws.role;
    const we = gameplay.worldEvents?.status?.();
    const sub = String(arg || '').trim().toLowerCase();
    const ev = we?.activeEvent;
    const golden = we?.goldenBosses || [];
    if (['tp', 'go', 'bay', 'thamchien', 'join'].includes(sub)) {
      const targetScene = ev?.primaryScene || golden[0]?.sceneId || 20305;
      const sc = scenes.get(targetScene);
      if (!sc) {
        echo(ws, '【Sự Kiện Giang Hồ】', 'Hiện chưa xác định được tọa độ chiến trường sự kiện.');
        return;
      }
      if (!canSafeTeleport(ws, '【Sự Kiện Giang Hồ】')) return;
      if (!transfer || !transfer(ws, sc.id)) {
        echo(ws, '【Sự Kiện Giang Hồ】', `Không thể dịch chuyển tới ${sc.name} lúc này.`);
        return;
      }
      const targetSpot = ev && Number.isFinite(ev.primaryX) && Number.isFinite(ev.primaryY)
        ? { x: ev.primaryX, y: ev.primaryY }
        : (golden.length > 0 && golden[0].sceneId === sc.id ? { x: golden[0].x, y: golden[0].y } : null);
      if (targetSpot) {
        const grid = collision?.maps?.get(sc.id);
        let land = null;
        for (const [ox, oy] of [[2, 2], [-2, 2], [2, -2], [-2, -2], [0, 2], [2, 0], [0, -2], [-2, 0], [0, 0]]) {
          const gx = Math.max(2, Math.min(sc.w - 3, Math.round(targetSpot.x) + ox));
          const gy = Math.max(2, Math.min(sc.h - 3, Math.round(targetSpot.y) + oy));
          if (!grid || !grid.solid(gx, gy)) { land = { x: gx, y: gy }; break; }
        }
        if (land) {
          r.x = land.x;
          r.y = land.y;
          if (ws.entity) gameplay.effects?.world?.move?.(ws.entity, land.x, land.y);
          send(ws, 102, w => w.i32(r.scene).i16(r.x).i16(r.y).u8(0));
        }
      }
      save();
      send(ws, 117, w => w.u32(r.id));
      echo(
        ws,
        '【Sự Kiện Giang Hồ】',
        ev
          ? `🎆 Đã phi thân tham chiến 【${ev.name}】 tại [${sc.name} (${r.x}:${r.y})] (+${Math.round((ev.expBonus || 0) * 100)}% EXP · còn ${Math.ceil((ev.secondsLeft || 0) / 60)} phút)!`
          : `🔥 Đã phi thân săn BOSS Hoàng Kim tại [${sc.name} (${r.x}:${r.y})]!`,
      );
      return;
    }

    const lines = [];
    if (ev) {
      const mins = Math.max(1, Math.ceil((ev.secondsLeft || 0) / 60));
      const mapList = (ev.scenes || []).map(s => s.name).join(', ') || ev.primaryMap;
      lines.push(`🎆 【${ev.badge}】 ${ev.name} — Bản đồ: ${mapList} · +${Math.round((ev.expBonus || 0) * 100)}% EXP · Còn ${mins} phút (${ev.aliveCount} mục tiêu).`);
      lines.push(`   ${ev.desc}`);
    } else {
      lines.push('🎆 Hiện đang giữa hai đợt Sự Kiện Thế Giới — gõ /bando 5 để tới Hoàng Thành Lễ Hội Đài ngắm pháo hoa!');
    }
    if (golden.length > 0) {
      lines.push(`🔥 BOSS Hoàng Kim đang giáng thế (${golden.length}): ` +
        golden.slice(0, 4).map(b => `${b.name} tại ${b.map || '#' + b.sceneId} (${b.x}:${b.y})`).join(' · '));
    }
    lines.push('👉 Gõ /sukien tp để truyền tống tức thì tới tâm điểm Sự Kiện / BOSS Hoàng Kim!');
    echo(ws, '【Sự Kiện Giang Hồ】', lines);
  }

  function handleLiantiCommand(ws) {
    if (!gameplay.lianti) {
      echo(ws, '【Rèn Luyện】', 'Hệ thống Rèn Luyện Nhục Thân chưa khả dụng.');
      return;
    }
    echo(ws, '【Rèn Luyện Nhục Thân】', gameplay.lianti.statusLines(ws.role));
  }

  function handleCurioCommand(ws, arg) {
    if (!gameplay.curios) {
      echo(ws, '【Sưu Tầm Đồ Cổ】', 'Hệ thống Sưu Tầm Đồ Cổ chưa khả dụng.');
      return;
    }
    const sub = String(arg || '').toLowerCase();
    if (['npc', 'tp', 'go', 'bay'].includes(sub)) {
      echo(ws, '【Sưu Tầm Đồ Cổ】', gameplay.curios.teleportToNpc(ws));
      return;
    }
    if (['nop', 'submit', 'all'].includes(sub)) {
      const res = gameplay.curios.submitAllFromBag(ws);
      echo(
        ws,
        '【Sưu Tầm Đồ Cổ】',
        res.totalItems > 0
          ? `🏺 Đã nộp nhanh +${res.totalItems} món đồ cổ từ túi vào bộ sưu tập!${res.newlyReady > 0 ? ` Có ${res.newlyReady} bộ vừa đạt 100% — mở bảng Đồ Cổ nhận thưởng Tiềm Năng ngay!` : ''}`
          : 'Trong hành trang hiện không có món đồ cổ nào chưa nộp.',
      );
      return;
    }
    echo(ws, '【Sưu Tầm Đồ Cổ】', gameplay.curios.statusLines(ws.role));
  }

  function handleWaveTrialCommand(ws, args = []) {
    if (!gameplay.waveTrial) {
      echo(ws, '【Cửu Trùng Tháp】', 'Hệ thống Cửu Trùng Tháp chưa khả dụng.');
      return;
    }
    const sub = String(args[0] || '').toLowerCase();
    if (['roi', 'leave', 'exit', 'thoat'].includes(sub)) {
      if (!gameplay.waveTrial.leave(ws)) {
        echo(ws, '【Cửu Trùng Tháp】', 'Đại hiệp hiện không ở trong Cửu Trùng Tháp.');
      }
      return;
    }
    if (['top', 'rank', 'bxh'].includes(sub)) {
      echo(ws, '【Cửu Trùng Tháp】', gameplay.waveTrial.topLines());
      return;
    }
    if (['phu', 'linhphu', 'affix', 'buff', 'chucphuc'].includes(sub)) {
      const res = gameplay.waveTrial.selectAffix(ws, args[1]);
      echo(ws, '【Cửu Trùng Tháp】', res.lines || res.message);
      return;
    }
    echo(ws, '【Cửu Trùng Tháp】', gameplay.waveTrial.start(ws, sub));
  }

  function findItemByArg(arg) {
    const id = Number(arg);
    if (Number.isInteger(id) && defById.has(id)) return defById.get(id);
    const q = fold(String(arg || '').trim());
    if (!q) return null;
    return (
      itemDefinitions.find(d => fold(d.name) === q) ||
      itemDefinitions.find(d => fold(d.name).includes(q)) ||
      null
    );
  }

  function findSceneByArg(arg) {
    const id = Number(arg);
    if (Number.isInteger(id) && scenes.has(id)) return scenes.get(id);
    const q = fold(String(arg || '').trim());
    if (!q) return null;
    const all = [...scenes.values()];
    return all.find(s => fold(s.name) === q) || all.find(s => fold(s.name).includes(q)) || null;
  }

  function refreshLiveRole(ws) {
    const r = ws.role;
    gameplay.invalidateRoleCache?.(r);
    gameplay.self(ws);
    gameplay.sheet(ws);
    gameplay.resources(ws);
    gameplay.state(ws);
    gameplay.inventory.snapshot(ws);
    gameplay.inventory.wallet(ws);
    titles?.sync?.();
  }

  function handleGmCommand(ws, cmd, args) {
    const r = ws.role;
    if (cmd === 'gm') {
      echo(ws, '【Lệnh GM】', [
        'Lệnh GM nhanh: /nap <tp> · /item <id|tên> [sl] · /level <1..200> · /tp <id|tên_map> [x] [y]',
        'Điều hành thế giới: /x2 [phút] · /clone <số_lượng|gather|off> · /summonboss [sl]',
      ]);
      return true;
    }
    if (cmd === 'nap') {
      const amt = Math.max(1, Math.min(5_000_000, Math.floor(Number(args[0]) || 0)));
      if (!Number.isFinite(Number(args[0])) || Number(args[0]) <= 0) {
        echo(ws, '【GM】', 'Cú pháp: /nap <số_tpoint> (VD: /nap 10000)');
        return true;
      }
      gameplay.vngEvents.recordTopup(ws, amt, { creditWallet: true, source: 'Lệnh GM /nap' });
      save();
      flush?.();
      echo(ws, '【GM Nạp】', `Đã nạp nóng +${amt.toLocaleString('vi-VN')} TPoint và cập nhật toàn bộ mốc Nạp VNG cho ${r.name}!`);
      return true;
    }
    if (cmd === 'item') {
      if (!args.length) {
        echo(ws, '【GM】', 'Cú pháp: /item <id_hoặc_tên> [số_lượng] (VD: /item 1213 50 hoặc /item Long Châu 50)');
        return true;
      }
      let qty = 1;
      let itemQuery = args.join(' ');
      if (args.length >= 2 && /^\d+$/.test(args[args.length - 1])) {
        qty = Math.max(1, Math.min(9999, Number(args[args.length - 1])));
        itemQuery = args.slice(0, -1).join(' ');
      }
      const def = findItemByArg(itemQuery);
      if (!def) {
        echo(ws, '【GM】', `Không tìm thấy vật phẩm khớp với "${itemQuery}".`);
        return true;
      }
      if (gameplay.inventory.grant(r, def.id, qty)) {
        gameplay.inventory.snapshot(ws);
        save();
        echo(ws, '【GM Vật Phẩm】', `Đã trao +${qty} [${def.name}] (#${def.id}) vào túi đồ!`);
      } else {
        gameplay.economy.mail.deliver(r, {
          from: 'GM Chí Tôn',
          title: `Vật phẩm GM: ${def.name.slice(0, 40)}`,
          body: `Túi đồ đầy nên GM gửi [${def.name}] x${qty} qua Phi Cáp Truyền Thư.`,
          items: [{ id: def.id, count: qty, bind: false }],
        });
        save();
        echo(ws, '【GM Vật Phẩm】', `Túi đầy — đã gửi +${qty} [${def.name}] (#${def.id}) vào Phi Cáp Truyền Thư!`);
      }
      return true;
    }
    if (cmd === 'level' || cmd === 'lv') {
      const lv = Math.max(1, Math.min(200, Math.floor(Number(args[0]) || 0)));
      if (!Number.isFinite(Number(args[0])) || Number(args[0]) < 1) {
        echo(ws, '【GM】', 'Cú pháp: /level <1..200> (VD: /level 150)');
        return true;
      }
      r.level = lv;
      r.exp = 0;
      const allowance = 10 + (lv - 1) * 5;
      const spent = (r.points || [0, 0, 0, 0]).reduce((a, b) => a + b, 0);
      if (spent > allowance) {
        r.points = [0, 0, 0, 0];
        r.free = allowance;
      } else {
        r.free = allowance - spent;
      }
      const st = gameplay.stats(r);
      r.combat.hp = st.hp;
      r.combat.mp = st.mp;
      r.combat.pp = st.pp;
      refreshLiveRole(ws);
      save();
      echo(ws, '【GM Đẳng Cấp】', `Đã đặt cấp độ của ${r.name} lên Cấp ${lv} và hồi đầy Sinh Lực / Nội Lực!`);
      return true;
    }
    if (cmd === 'tp') {
      if (!args.length) {
        echo(ws, '【GM】', 'Cú pháp: /tp <id_hoặc_tên_map> [x] [y] (VD: /tp 20002 hoặc /tp Tương Dương 70 72)');
        return true;
      }
      let tx = null, ty = null, mapArg = args.join(' ');
      if (args.length >= 3 && /^\d+$/.test(args[args.length - 2]) && /^\d+$/.test(args[args.length - 1])) {
        tx = Number(args[args.length - 2]);
        ty = Number(args[args.length - 1]);
        mapArg = args.slice(0, -2).join(' ');
      }
      const sc = findSceneByArg(mapArg);
      if (!sc) {
        echo(ws, '【GM】', `Không tìm thấy bản đồ "${mapArg}".`);
        return true;
      }
      gameplay.meditation.stop(ws);
      gameplay.auto.stop(ws);
      gameplay.jump.stop(ws);
      if (!transfer || !transfer(ws, sc.id)) {
        echo(ws, '【GM】', `Không thể dịch chuyển tới ${sc.name} lúc này.`);
        return true;
      }
      if (tx !== null && ty !== null) {
        const grid = collision?.maps?.get(sc.id);
        const cx = Math.max(1, Math.min(sc.w - 2, tx));
        const cy = Math.max(1, Math.min(sc.h - 2, ty));
        if (!grid || !grid.solid(cx, cy)) {
          r.x = cx;
          r.y = cy;
          if (ws.entity) gameplay.effects?.world?.move?.(ws.entity, cx, cy);
          send(ws, 102, w => w.i32(r.scene).i16(r.x).i16(r.y).u8(0));
        }
      }
      save();
      echo(ws, '【GM Dịch Chuyển】', `Đã dịch chuyển tới ${sc.name} (${r.x}:${r.y})!`);
      return true;
    }
    if (cmd === 'x2') {
      const mins = args.length ? Math.floor(Number(args[0]) || 0) : 60;
      if (mins <= 0) {
        gameplay.systemEvents.setOverride('x2Exp', 'auto', 60);
        echo(ws, '【GM Sự Kiện】', 'Đã trả Giờ Nhân Đôi EXP về lịch tự động.');
      } else {
        const dur = Math.min(10080, mins);
        gameplay.systemEvents.setOverride('x2Exp', 'open', dur);
        gameplay.systemEvents.broadcast(`【Phúc Lợi GM】GM vừa khai mở Giờ Nhân Đôi Kinh Nghiệm toàn máy chủ trong ${dur} phút!`);
        echo(ws, '【GM Sự Kiện】', `Đã bật X2 EXP toàn máy chủ trong ${dur} phút!`);
      }
      return true;
    }
    if (cmd === 'clone' && cloneBots) {
      const sub = String(args[0] || '').toLowerCase();
      if (sub === 'off' || sub === '0') {
        cloneBots.disconnectAll();
        echo(ws, '【GM Clone】', 'Đã tạm ẩn toàn bộ Acc Clone AI khỏi máy chủ.');
      } else if (sub === 'gather' || sub === 'here') {
        if (cloneBots.status().onlineClones === 0) cloneBots.spawnCount(30);
        const st = cloneBots.gatherAll(r.scene, r.x, r.y);
        echo(ws, '【GM Clone】', `Đã triệu tập ${st.onlineClones} Acc Clone AI về quanh ${r.name} (${r.x}:${r.y})!`);
      } else {
        const count = Math.max(1, Math.min(600, Math.floor(Number(sub) || 100)));
        const st = cloneBots.spawnCount(count);
        echo(ws, '【GM Clone】', `Đã thả ${st.onlineClones} Acc Clone AI sống động khắp ${st.mapCount || st.scenes.length} bản đồ!`);
      }
      save();
      return true;
    }
    if (cmd === 'summonboss') {
      const count = Math.max(1, Math.min(10, Math.floor(Number(args[0]) || 1)));
      let spawned = 0;
      for (let i = 0; i < count; i++) {
        if (gameplay.worldEvents?.spawnGoldenBoss?.({
          scene: r.scene,
          x: r.x + 3 + (i % 3) * 2,
          y: r.y + 2 + Math.floor(i / 3) * 2,
        })) spawned++;
      }
      echo(ws, '【GM BOSS】', `Đã triệu hồi ${spawned} BOSS Hoàng Kim giáng thế ngay cạnh ${r.name}!`);
      return true;
    }
    return false;
  }

  function handle(ws, rawText, { isGm = false } = {}) {
    const trimmed = String(rawText || '').trim();
    if (!trimmed.startsWith('/')) return false;
    const parts = trimmed.slice(1).trim().split(/\s+/).filter(Boolean);
    const cmd = (parts[0] || 'help').toLowerCase();
    const args = parts.slice(1);

    if (['help', '?', 'lenh'].includes(cmd)) {
      const lines = [
        '🌌 26 Map Mở Rộng (Tam Giới · 33 Thiên · Vũ Trụ · Hồng Hoang · Thiên Địa): /bando [1..30|diaphu|thiendinh|tamthaptamthien|tinhha|batchuson|thiendia|khaitien] · /hovuc [bay|mo] · /lencap [bay] · /sukien [tp]',
        '🎨 Đồ họa & Ngoại trang: /haoquang [phai|1..6|tat] · /ngoaitrang [ao|vk|lung|chau|ngau|macdinh] · /tanghoa <tên> [sl] · /doiten <tên_mới>',
        '☯️ Môn phái, Luân Hồi & Phi Thăng: /doiphai [1..6] · /chuyensinh [ok] · /phithang [ok|bay] · /phoban [thienquan|tkc|mecung] [anhhung|honghoang] · /renbinhkhi [thangbac|duchon|ghep|bay] · /binhkhi [thuctinh|cheten|napten] · /thanbinh · /luyenthe · /doco · /truyna [tp|5sao|todoi|shop|doiqua] · /thiluyen',
        '📜 Luyện công & PK: /luyendan [nhan|luyen|dung|bay] · /tambao [nhan|mo|bay|dao] · /hopthanh · /maxskill · /automua · /autodon · /donetui · /tyvo [tên] · /chapnhan · /tuchoi · /tanthu · /boss · /vip · /code · /unstuck',
      ];
      if (isGm) lines.push('⚡ Máy chủ Local/GM: gõ /gm để xem bộ lệnh GM (/nap, /item, /level, /tp, /x2, /clone, /summonboss).');
      echo(ws, '【Cẩm Nang】', lines);
      return true;
    }
    if (['lencap', 'train', 'bailuyen', 'caycap'].includes(cmd)) {
      handleLenCapCommand(ws, args[0]);
      return true;
    }
    if (['bando', 'map', 'maps', 'thanhdia', 'dichchuyen'].includes(cmd)) {
      handleBandoCommand(ws, args.join(' '));
      return true;
    }
    if (['haoquang', 'quanghoan', 'aura'].includes(cmd)) {
      handleHaoQuangCommand(ws, args);
      return true;
    }
    if (['locmau', 'colorfilter', 'presetmau'].includes(cmd)) {
      const ALIAS = {
        off: 'off', macdinh: 'off', default: 'off',
        jade: 'jade', ngocbich: 'jade', ngoc: 'jade',
        gold: 'gold', hoangkim: 'gold', kim: 'gold',
        ink: 'ink', thuymac: 'ink', muc: 'ink',
        vng: 'vng', codien: 'vng', codienvng: 'vng',
      };
      const LABELS = {
        off: 'Mặc Định',
        jade: 'Ngọc Bích',
        gold: 'Hoàng Kim',
        ink: 'Thủy Mặc',
        vng: 'Cổ Điển VNG',
      };
      const q = String(args[0] || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!q || !ALIAS[q]) {
        const cur = ws.role?.gfxPrefs?.colorFilter || 'off';
        echo(ws, '【Lọc Màu Cảnh Sắc】', [
          `🎨 Chế độ Lọc Màu Cảnh Sắc hiện lưu cho [${ws.role?.name || 'Nhân vật'}]: 【${LABELS[cur] || 'Mặc Định'}】`,
          '👉 Chọn trực tiếp trong nút ✨ Đồ Họa & Lối Chơi (mục Lọc Màu Cảnh Sắc Giang Hồ) hoặc gõ: /locmau <macdinh | ngocbich | hoangkim | thuymac | codien>',
        ]);
        return true;
      }
      const picked = ALIAS[q];
      ws.role.gfxPrefs = { ...(ws.role.gfxPrefs || {}), colorFilter: picked, updatedAt: now() };
      save();
      echo(ws, '【Lọc Màu Cảnh Sắc】', `🎨 Đã lưu cấu hình Lọc Màu 【${LABELS[picked]}】 cho nhân vật [${ws.role.name}]! Mở ✨ Đồ Họa & Lối Chơi để trải nghiệm ngay trên WebGL2.`);
      return true;
    }
    if (['sukien', 'event', 'lehoi'].includes(cmd)) {
      handleSuKienCommand(ws, args[0]);
      return true;
    }
    if (['tanthu', 'quatanthu', 'newbie'].includes(cmd)) {
      handleNewbieMailCommand(ws);
      return true;
    }
    if (['maxskill', 'nangchieu'].includes(cmd)) {
      handleMaxSkillCommand(ws);
      return true;
    }
    if (['automua', 'autobuy'].includes(cmd)) {
      handleAutoBuyCommand(ws, args[0]);
      return true;
    }
    if (['autodon', 'autorecycle'].includes(cmd)) {
      handleAutoRecycleCommand(ws, args[0]);
      return true;
    }
    if (['ngoaitrang', 'thoitrang', 'skin', 'wardrobe'].includes(cmd)) {
      handleWardrobeCommand(ws, args);
      return true;
    }
    if (['doiten', 'rename', 'caidanh'].includes(cmd)) {
      const nextName = args.join(' ').trim();
      if (!nextName) {
        echo(ws, '【Cải Danh】', 'Cú pháp: /doiten <tên_nhân_vật_mới> (hoặc gặp NPC Thu Hương ở Tương Dương / nút Đổi Tên trong bảng ✨ Đồ Họa & Lối Chơi).');
        return true;
      }
      gameplay.bagpass?.rename?.(ws, nextName, true);
      return true;
    }
    if (['doiphai', 'chuyenphai', 'monphai', 'sect'].includes(cmd)) {
      const res = gameplay.doiPhai?.changeByCommand?.(ws, args.join(' '));
      if (res?.info && Array.isArray(res.lines)) echo(ws, '【Đổi Môn Phái】', res.lines);
      else if (res?.message) echo(ws, '【Đổi Môn Phái】', res.message);
      return true;
    }
    if (['tanghoa', 'hoa', 'flower'].includes(cmd)) {
      if (!args.length) {
        echo(ws, '【Tặng Hoa】', 'Cú pháp: /tanghoa <tên_nhân_vật> [số_lượng] (VD: /tanghoa TiểuLongNữ 99 để tạo Mưa Hoa Hồng toàn màn hình!).');
        return true;
      }
      const lastArg = args.length > 1 && /^\d+$/.test(args.at(-1)) ? Number(args.at(-1)) : 9;
      const nameArg = args.length > 1 && /^\d+$/.test(args.at(-1)) ? args.slice(0, -1).join(' ') : args.join(' ');
      gameplay.social?.giftFlowersByName?.(ws, nameArg, lastArg);
      return true;
    }
    if (['luyenthe', 'renluyen', 'nhucthan', 'lianti'].includes(cmd)) {
      handleLiantiCommand(ws);
      return true;
    }
    if (['doco', 'suutam', 'curio', 'shouji'].includes(cmd)) {
      handleCurioCommand(ws, args[0]);
      return true;
    }
    if (['chuyensinh', 'cs', 'reborn'].includes(cmd)) {
      handleReincarnationCommand(ws, args[0]);
      return true;
    }
    if (['phithang', 'pt', 'ascend', 'dokiep', 'tamgioi'].includes(cmd)) {
      handleAscensionCommand(ws, args[0]);
      return true;
    }
    if (['truyna', 'bounty', 'santhuong', 'hiepnghia'].includes(cmd)) {
      handleBountyCommand(ws, args);
      return true;
    }
    if (['thiluyen', 'cuutrung', 'cuutrungthap', 'thap', 'loidai', 'trial'].includes(cmd)) {
      handleWaveTrialCommand(ws, args);
      return true;
    }
    if (['phoban', 'fuben', 'instance', 'pb'].includes(cmd)) {
      if (!gameplay.instances) {
        echo(ws, '【Phó Bản】', 'Hệ thống Phó Bản hiện chưa khả dụng.');
        return true;
      }
      const sub = String(args[0] || '').toLowerCase();
      if (!sub || ['xem', 'info', 'list'].includes(sub)) {
        echo(ws, '【Phó Bản Đa Tầng】', gameplay.instances.describeStatus(ws));
        return true;
      }
      if (['roi', 'thoat', 'leave', 'exit'].includes(sub)) {
        if (!gameplay.instances.leaveInstance(ws)) {
          echo(ws, '【Phó Bản Đa Tầng】', 'Đại hiệp hiện không ở trong phó bản nào.');
        }
        return true;
      }
      if (['auto', 'tudong'].includes(sub)) {
        const mode = String(args[1] || '').toLowerCase();
        if (['on', 'bat', '1'].includes(mode)) ws.role.instanceAutoTier = true;
        else if (['off', 'tat', '0'].includes(mode)) ws.role.instanceAutoTier = false;
        else ws.role.instanceAutoTier = !ws.role.instanceAutoTier;
        save();
        echo(
          ws,
          '【Phó Bản Đa Tầng】',
          ws.role.instanceAutoTier
            ? 'Đã BẬT 【Tự Động Scale Độ Khó Phó Bản】: khi bấm Vào tại NPC Truyền Tống (1656) mức Thường sẽ tự nâng lên bậc cao nhất đã mở khóa (Anh Hùng Lv 120–320 / Hồng Hoang Lv 220–500)!'
            : 'Đã TẮT 【Tự Động Scale Độ Khó Phó Bản】 (chọn trực tiếp Thường / Anh Hùng / Hồng Hoang trên bảng Phó Bản hoặc qua /phoban).',
        );
        return true;
      }
      if (['npc', 'bay', 'go', 'tp'].includes(sub)) {
        if (!canSafeTeleport(ws, '【Phó Bản Đa Tầng】')) return true;
        if (transfer && ws.role.scene !== 20002) transfer(ws, 20002);
        ws.role.scene = 20002;
        ws.role.x = 59;
        ws.role.y = 69;
        if (ws.entity) gameplay.effects?.world?.move?.(ws.entity, 59, 69);
        send(ws, 102, (w) => w.i32(20002).i16(59).i16(69).u8(0));
        gameplay.instances.openAtNpc(ws);
        save();
        echo(ws, '【Phó Bản Đa Tầng】', 'Đã truyền tống tới NPC Truyền Tống (59:67) tại Tương Dương và mở bảng chọn Độ Khó Phó Bản!');
        return true;
      }
      if (!canSafeTeleport(ws, '【Phó Bản Đa Tầng】')) return true;
      const res = gameplay.instances.enterByCommand(ws, args[0], args[1]);
      echo(ws, '【Phó Bản Đa Tầng】', res.message);
      return true;
    }
    if (['tyvo', 'duel', 'pk'].includes(cmd)) {
      handleDuelCommand(ws, args.join(' '));
      return true;
    }
    if (['chapnhan', 'accept', 'ok'].includes(cmd)) {
      if (!gameplay.duel.respond(ws, true)) {
        echo(ws, '【Tỷ Võ】', 'Hiện không có lời mời tỷ võ nào đang chờ bạn chấp nhận.');
      }
      return true;
    }
    if (['tuchoi', 'deny', 'decline'].includes(cmd)) {
      gameplay.duel.respond(ws, false);
      echo(ws, '【Tỷ Võ】', 'Đã từ chối lời mời tỷ võ.');
      return true;
    }
    if (['hovuc', 'bosshovuc', 'ruongphong'].includes(cmd)) {
      const dboss = gameplay.domainBosses;
      if (!dboss) {
        echo(ws, '【BOSS Hộ Vực】', 'Hệ sinh thái BOSS Hộ Vực & Rương Phong Ấn hiện chưa sẵn sàng.');
        return true;
      }
      const sub = String(args[0] || '').toLowerCase();
      if (['bay', 'tp', 'san', 'go'].includes(sub)) {
        if (!canSafeTeleport(ws, '【BOSS Hộ Vực】')) return true;
        dboss.flyToDomainBoss(ws, args.slice(1).join(' '));
        return true;
      }
      if (['mo', 'open', 'ruong'].includes(sub) || (cmd === 'ruongphong' && !sub)) {
        dboss.openFromBagCommand(ws, args[1] || (sub === 'all' ? 'all' : '1'));
        return true;
      }
      echo(ws, '【BOSS Hộ Vực】', dboss.statusLines(ws));
      return true;
    }
    if (['kyngo', 'kiembia', 'linhtuyen', 'tamma'].includes(cmd)) {
      const te = gameplay.terrainEncounter;
      if (!te) {
        echo(ws, '【Kỳ Ngộ Địa Hình】', 'Hệ thống Kỳ Ngộ Kiếm Bia & Linh Tuyền hiện chưa sẵn sàng.');
        return true;
      }
      const sub = String(args[0] || '').toLowerCase();
      if (cmd === 'tamma' || ['tamma', 'khieuchien', 'demon', 'boss'].includes(sub)) {
        te.startHeartDemonTrial(ws);
        return true;
      }
      if (['bay', 'tp', 'go'].includes(sub)) {
        if (!canSafeTeleport(ws, '【Kỳ Ngộ Địa Hình】')) return true;
        te.flyToShrine(ws, args.slice(1).join(' '));
        return true;
      }
      if (['linhngo', 'thamngo', 'tam', 'nhan', 'buff'].includes(sub)) {
        const pref = cmd === 'linhtuyen' || sub === 'tam' ? 'linhtuyen' : cmd === 'kiembia' ? 'kiembia' : null;
        te.enlightenAtShrine(ws, null, { preferredKind: pref });
        return true;
      }
      if ((cmd === 'kiembia' || cmd === 'linhtuyen') && !sub) {
        te.enlightenAtShrine(ws, null, { preferredKind: cmd });
        return true;
      }
      echo(ws, '【Kỳ Ngộ Địa Hình】', te.statusLines(ws));
      return true;
    }
    if (['luyendan', 'danduoc', 'linhduoc', 'lo'].includes(cmd)) {
      const af = gameplay.alchemyFurnace;
      if (!af) {
        echo(ws, '【Lò Luyện Đan】', 'Hệ thống Lò Luyện Đan & Linh Dược hiện chưa sẵn sàng.');
        return true;
      }
      const sub = String(args[0] || '').toLowerCase();
      if (['bay', 'tp', 'npc', 'go'].includes(sub)) {
        if (!canSafeTeleport(ws, '【Lò Luyện Đan】')) return true;
        af.flyToAlchemist(ws);
        return true;
      }
      if (['nhan', 'daily', 'loc', 'free'].includes(sub)) {
        af.claimDailyHerbPack(ws);
        return true;
      }
      if (['luyen', 'che', 'refine', 'craft'].includes(sub)) {
        af.refineElixir(ws, args[1] || 'auto', args[2] || 1);
        return true;
      }
      if (['dung', 'uong', 'use', 'eat'].includes(sub)) {
        const res = af.consumeElixirByCommand(ws, args[1] || 'all');
        echo(ws, '【Lò Luyện Đan】', res.message);
        return true;
      }
      if (sub) {
        const AF = require('./alchemy-furnace.cjs');
        if (AF.resolveRecipe(sub) || sub === 'auto') {
          af.refineElixir(ws, sub, args[1] || 1);
          return true;
        }
      }
      echo(ws, '【Lò Luyện Đan】', af.statusLines(ws));
      return true;
    }
    if (['tambao', 'baodo', 'laban', 'khaiquat'].includes(cmd)) {
      const th = gameplay.treasureHunt;
      if (!th) {
        echo(ws, '【Tầm Bảo Cổ Đồ】', 'Hệ thống Tầm Bảo Cổ Đồ hiện chưa sẵn sàng.');
        return true;
      }
      const sub = String(args[0] || '').toLowerCase();
      if (['nhan', 'daily', 'loc', 'free'].includes(sub)) {
        th.claimDailyExplorerPack(ws);
        return true;
      }
      if (['mo', 'dinhvi', 'xem', 'locate'].includes(sub)) {
        const TH = require('./treasure-hunt.cjs');
        const mapIt = (ws.role.inventory?.slots || []).find(
          (it) => it && it.slot >= 100 && (it.id === TH.ITEM_IDS.TREASURE_MAP || it.id === TH.ITEM_IDS.LEGACY_MAP) && it.count > 0,
        );
        if (!mapIt && !ws.role.treasureHunt?.active) {
          echo(ws, '【Tầm Bảo Cổ Đồ】', 'Trong túi chưa có [Tầm Bảo Đồ Cổ]. Gõ /tambao nhan để nhận miễn phí Hành Trang Tầm Bảo Ngày!');
          return true;
        }
        if (!ws.role.treasureHunt?.active) th.locateTarget(ws);
        else echo(ws, '【Tầm Bảo Cổ Đồ】', th.statusLines(ws));
        return true;
      }
      if (['bay', 'tp', 'go', 'laban'].includes(sub)) {
        if (!canSafeTeleport(ws, '【La Bàn Khai Quật】')) return true;
        th.useCompass(ws);
        return true;
      }
      if (['dao', 'dig', 'khaiquat'].includes(sub)) {
        th.excavate(ws, null);
        return true;
      }
      if (['doi', 'reroll'].includes(sub)) {
        const TH = require('./treasure-hunt.cjs');
        const hasMap = (ws.role.inventory?.slots || []).some(
          (it) => it && it.slot >= 100 && (it.id === TH.ITEM_IDS.TREASURE_MAP || it.id === TH.ITEM_IDS.LEGACY_MAP) && it.count > 0,
        );
        if (!hasMap) {
          echo(ws, '【Tầm Bảo Cổ Đồ】', 'Cần có [Tầm Bảo Đồ Cổ] trong túi mới có thể đổi tọa độ long mạch.');
          return true;
        }
        if ((ws.role.copper || 0) < 50_000) {
          echo(ws, '【Tầm Bảo Cổ Đồ】', 'Cần 50.000 Đồng để xoay La Bàn định vị lại tọa độ kho báu mới.');
          return true;
        }
        ws.role.copper -= 50_000;
        gameplay.self?.(ws);
        th.locateTarget(ws, { reroll: true });
        return true;
      }
      echo(ws, '【Tầm Bảo Cổ Đồ】', th.statusLines(ws));
      return true;
    }
    if (['hopthanh', 'baovat', 'ghepsukien'].includes(cmd)) {
      const jt = require('./jianghu-treasure.cjs');
      const r = ws.role;
      if (args[0] && gameplay.jianghuTreasure) {
        if (['loc', 'daily', 'nhan'].includes(String(args[0]).toLowerCase())) {
          gameplay.jianghuTreasure.claimDailyStarter(ws);
          return true;
        }
        const res = gameplay.jianghuTreasure.craftByKey(ws, args[0]);
        if (res) return true;
      }
      const lines = [
        `🎁 【Hợp Thành Bảo Vật Giang Hồ VNG】 — Nguyên liệu hiện có: Mảnh Thần Thiết ×${jt.bagCount(r, 912101)} · Túi Gấm Giang Hồ ×${jt.bagCount(r, 912102)} · Lệnh Bài Võ Lâm ×${jt.bagCount(r, 912103)}`,
        ...jt.RECIPES.filter((rc) => !rc.view).map((rc) => `   ${rc.order}. [${rc.name}] — Tiến độ: ${jt.formatProgress(r, rc.costs)} ${jt.hasCosts(r, rc.costs) ? '✅ (Đủ ghép!)' : ''}`),
        '👉 Gõ /hopthanh <1|2|3> (hoặc nhấp đúp nguyên liệu trong túi / gặp Sứ Giả Hoạt Động Tương Dương 71:71 / mở bảng Nhận Quà #28) để hợp thành!',
      ];
      echo(ws, '【Sự Kiện Bảo Vật】', lines);
      return true;
    }
    if (['binhkhi', 'amkhi', 'cung', 'ongtieu', 'muitten'].includes(cmd)) {
      const Weapon = require('./weapon.cjs');
      const r = ws.role;
      const wp = Weapon.init(r);
      const sub = String(args[0] || '').toLowerCase();
      if (['thuctinh', 'awaken', 'khaitinh'].includes(sub)) {
        const res = gameplay.weapon?.awaken?.(ws, args[1]);
        echo(ws, '【Binh Khí Thức Tỉnh】', res?.message || 'Cú pháp: /binhkhi thuctinh <amkhi|cung|tieu>.');
        return true;
      }
      if (['cheten', 'craft', 'che'].includes(sub)) {
        const res = gameplay.weapon?.craftSpecialArrow?.(ws, args[1], args[2] || 1);
        echo(ws, '【Chế Tạo Mũi Tên】', res?.message || 'Cú pháp: /binhkhi cheten <bang|hoa|doc> [số_lần].');
        return true;
      }
      if (['napten', 'equip', 'lap'].includes(sub)) {
        const res = gameplay.weapon?.equipSpecialArrow?.(ws, args[1], Number(args[2]) || 0);
        echo(ws, '【Bao Tiễn Cung】', res?.message || 'Cú pháp: /binhkhi napten <bang|hoa|doc>.');
        return true;
      }
      const hiddenName = Weapon.table.hidden.find(x => x.id === wp.hidden.id)?.name || 'Chưa mở (Nhiệm vụ 508)';
      const bowName = Weapon.table.bow.find(x => x.id === wp.bow.id)?.name || 'Chưa mở (Nhiệm vụ 509)';
      const xiaoRow = Weapon.table.dongxiao.find(x => x.id === wp.xiao.id);
      const xiaoName = xiaoRow ? (xiaoRow.grade >= 7 ? 'Bạch Kim / Bích Ngọc Linh Tiêu' : xiaoRow.name) : 'Chưa mở (Cấp 68+)';
      const slotsTxt = wp.bow.slots.map((sl, i) => `Ô${i + 1}: ${sl.item ? `${defById.get(sl.item)?.name || sl.item} ×${sl.count}` : 'Trống'}`).join(' · ');
      const bagCnt = (id) => (r.inventory?.slots || []).filter(it => it.slot >= 100 && it.id === id).reduce((n, it) => n + it.count, 0);
      echo(ws, '【Binh Khí — Ám Khí · Cung · Tiêu】', [
        `🗡 Ám Khí (780): 【${hiddenName}】 (Tầng ${wp.hidden.id}) · Mở khóa 9654: ${wp.hidden.unsealed ? '✅' : 'Chưa'} · Thức Tỉnh: Tầng ${wp.awakening?.hidden || 0}/3`,
        `🏹 Cung Tiễn (784): 【${bowName}】 (Bậc ${wp.bow.id}) · Bí Kíp: ${wp.bow.books.length}/7 · Thức Tỉnh: Tầng ${wp.awakening?.bow || 0}/3 · ${slotsTxt}`,
        `🪈 Ống Tiêu (788): 【${xiaoName}】 (Đoạn ${wp.xiao.id}) · Kháng tiễn: ${xiaoRow?.percentCounter || 0}% · Thức Tỉnh: Tầng ${wp.awakening?.xiao || 0}/3`,
        `📦 Kho: Đá Mở Khóa(9654)×${bagCnt(9654)} · Bia Thần Kỳ(9107)×${bagCnt(9107)} · Long Thú Cân Thần(9393)×${bagCnt(9393)} · Thăng Đoạn(9142)×${bagCnt(9142)} · Cao Cấp(9298)×${bagCnt(9298)}`,
        '👉 Dùng /binhkhi thuctinh <amkhi|cung|tieu> · /binhkhi cheten <bang|hoa|doc> [sl] · /binhkhi napten <bang|hoa|doc>',
      ]);
      return true;
    }
    if (['renbinhkhi', 'doantao', 'thangbac', 'thoren'].includes(cmd)) {
      const lf = gameplay.legendaryForge;
      if (!lf) {
        echo(ws, '【Thợ Rèn Thần Binh】', 'Lò Đoán Tạo Thần Binh Truyền Thuyết hiện chưa sẵn sàng.');
        return true;
      }
      const sub = String(args[0] || '').toLowerCase();
      if (['bay', 'tp', 'npc', 'go'].includes(sub)) {
        if (!canSafeTeleport(ws, '【Thợ Rèn Thần Binh】')) return true;
        lf.flyToBlacksmith(ws);
        return true;
      }
      if (['thangbac', 'ren', 'duc', 'up', 'ok'].includes(sub)) {
        const slotArg = args[1] !== undefined ? Number(args[1]) : null;
        lf.ascendWeapon(ws, { slot: Number.isInteger(slotArg) ? slotArg : null });
        return true;
      }
      if (['duchon', 'hon', 'soul', 'temper'].includes(sub)) {
        const slotArg = args[1] !== undefined ? Number(args[1]) : null;
        lf.temperSoul(ws, { slot: Number.isInteger(slotArg) ? slotArg : null });
        return true;
      }
      if (['ghep', 'tinhluyen', 'thanthet', 'iron'].includes(sub)) {
        const res = lf.refineDivineIron(ws, args[1] || 1);
        echo(ws, '【Thợ Rèn Thần Binh】', res.message);
        return true;
      }
      if (cmd === 'thangbac' && !sub) {
        lf.ascendWeapon(ws);
        return true;
      }
      const slotOpt = sub && Number.isInteger(Number(sub)) ? Number(sub) : null;
      echo(ws, '【Thợ Rèn Thần Binh】', lf.statusLines(ws, slotOpt));
      return true;
    }
    if (['thanbinh', 'honghoang', 'divine'].includes(cmd)) {
      const sectBal = require('../combat/sect-balance.cjs');
      const r = ws.role;
      const party = Number(r.party) || 1;
      const sectName = sectBal.SECT_BALANCE[party]?.name || `Phái ${party}`;
      const equipped = sectBal.getEquippedDivineWeapon(r);
      const wornIt = (r.inventory?.slots || []).find((it) => it && it.slot === 1);
      const soulRank = wornIt?.forgeSoul ? ` · Đúc Hồn ${wornIt.forgeSoul}/5★ (+${wornIt.forgeSoul * 12}% dòng ẩn)` : '';
      const ladder = sectBal.DIVINE_WEAPONS_BY_SECT.get(party) || [];
      const lines = [
        equipped
          ? `⚔ Đang cầm Thần Binh: 【${equipped.name}】 (Bậc ${equipped.grade}${soulRank} · +${Math.round(equipped.dmgBonus * 100)}% uy lực phái · Kiếm Khí [${equipped.passiveName}] mỗi ${equipped.cadence} chiêu chém thêm +${Math.round(equipped.swordQiShare * 100)}% sát thương)!`
          : `⚔ Chưa trang bị Thần Binh Hồng Hoang môn phái ${sectName} ở ô Vũ Khí (slot 1).`,
        `📜 Lộ trình Thần Binh Trấn Phái ${sectName} (Đoán Tạo bảo toàn 100% cường hóa/ngọc qua /renbinhkhi thangbac hoặc NPC Lôi Đại Thiết 26:97):`,
        ...ladder.map((w) => `   • [Bậc ${w.grade}] ${w.name} (#${w.id}) — Nội tại [${w.passiveName}]: +${Math.round(w.dmgBonus * 100)}% sát thương, Kiếm Khí +${Math.round(w.swordQiShare * 100)}% mỗi ${w.cadence} đòn${w.healPct > 0 ? `, hồi ${Math.round(w.healPct * 100)}% HP` : ''}${w.forcePoison ? ', tất trung Ngũ Độc' : ''}${w.fastSacredFire ? ', Thánh Hỏa mỗi 2 chiêu' : ''}.`),
      ];
      echo(ws, '【Thần Binh Hồng Hoang】', lines);
      return true;
    }
    if (cmd === 'boss') {
      handleBossCommand(ws);
      return true;
    }
    if (cmd === 'vip') {
      handleVipCommand(ws);
      return true;
    }
    if (['code', 'giftcode'].includes(cmd)) {
      const code = args[0] || '';
      if (!code) {
        echo(ws, '【Giftcode】', 'Cú pháp: /code <mã_quà_tặng> (VD: /code TANTHU hoặc mở bảng Phúc Lợi -> Thẻ quà).');
        return true;
      }
      gameplay.welfare.redeemCode(ws, code);
      return true;
    }
    if (['unstuck', 'autofix', 'vethanh'].includes(cmd)) {
      handleUnstuckCommand(ws);
      return true;
    }
    if (['donetui', 'cleanbag'].includes(cmd)) {
      handleCleanBagCommand(ws);
      return true;
    }

    if (isGm && handleGmCommand(ws, cmd, args)) return true;

    if (['gm', 'nap', 'item', 'level', 'lv', 'tp', 'x2', 'clone', 'summonboss'].includes(cmd) && !isGm) {
      echo(ws, '【Hệ Thống】', 'Lệnh GM chỉ dành cho Quản trị viên hoặc máy chủ Localhost.');
      return true;
    }
    echo(ws, '【Cẩm Nang】', `Lệnh "/${cmd}" không hợp lệ. Gõ /help để xem danh sách lệnh hỗ trợ.`);
    return true;
  }

  return { handle };
};
