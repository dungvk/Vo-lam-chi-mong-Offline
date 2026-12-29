// Hệ thống Lệnh Chat Giang Hồ & Lệnh GM Trực Tiếp Trong Khung Chat (C4 -> S108 / S112).
// Không đụng giao thức nhị phân gốc của client H5 (build 7c1bebf98598):
//   - Mọi người chơi dùng được: /help, /tyvo [tên], /chapnhan, /tuchoi, /boss, /vip, /code <mã>, /unstuck, /donetui
//   - Máy chủ Localhost / GM dùng thêm: /gm, /nap <tp>, /item <id|tên> [sl], /level <cấp>, /tp <map> [x] [y], /x2 [phút], /clone <sl|gather|off>, /summonboss [sl]
const { itemDefinitions, qualityOf } = require('./inventory.cjs');
const { fold } = require('./economy-wire.cjs');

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
    echo(ws, '【Đặc Quyền VIP】', [
      `Nhân vật ${r.name}: VIP ${vipLv} (Tổng nạp: ${totalPaid.toLocaleString('vi-VN')} TPoint${nextNeed > 0 ? ` · Còn ${nextNeed.toLocaleString('vi-VN')} TP lên VIP ${vipLv + 1}` : ' · Đạt Đỉnh Phong VIP 12'})`,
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
        '📜 Lệnh Giang Hồ: /tyvo [tên] (Tỷ võ 1v1 với người chơi/Clone AI) · /chapnhan · /tuchoi',
        '📜 Tiện ích: /boss (Tọa độ BOSS) · /vip (Mốc VIP & Thẻ Tuần/Tháng) · /code <mã> · /donetui · /unstuck',
      ];
      if (isGm) lines.push('⚡ Máy chủ Local/GM: gõ /gm để xem bộ lệnh GM (/nap, /item, /level, /tp, /x2, /clone, /summonboss).');
      echo(ws, '【Cẩm Nang】', lines);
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
