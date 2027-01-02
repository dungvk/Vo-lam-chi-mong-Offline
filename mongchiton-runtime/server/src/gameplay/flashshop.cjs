// Cửa Hàng Hạn Giờ — Trân Phẩm Giờ Vàng (chunk-XBLYFBR6.js & m-tran-pham-CF5NSZHJ.js, build 7c1bebf98598).
//   C 2840 List (0B)                  -> S 2850 List
//   C 2841 Buy  (i32 rowId, u16 qty)  -> S 2850 List + S 112 notice + S 850 wallet + S 241 bag
//   S 2851 On   (u8 show)             -> bật biểu tượng HUD "Trân Phẩm" (ev-flashshop)
const defaultConfig = require('../../data/flashshop.json');
const itemAssets = require('../data/items.cjs');

const C = Object.freeze({ List: 2840, Buy: 2841 });
const S = Object.freeze({ List: 2850, On: 2851 });

const pad2 = n => String(n).padStart(2, '0');
function dayKey(t) {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
function secondsToMidnight(t) {
  const d = new Date(t);
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 0, 0, 0);
  return Math.max(1, Math.ceil((next.getTime() - t) / 1000));
}

module.exports = function createFlashShop({
  send,
  save = () => {},
  grant = () => false,
  onSpend = () => {},
  onChange = () => {},
  broadcast = () => {},
  heldDefs = null,
  itemDefs = require('./inventory.cjs').itemDefinitions,
  config = defaultConfig,
  now = () => Date.now(),
  showOnLogin = true,
} = {}) {
  const defs = new Map(itemDefs.map(d => [d.id, d]));
  const rows = (config.rows || config.items || []).map(r => ({ ...r }));
  let nextRowId = Math.max(100, ...rows.map(r => (r.id || 0) + 1));
  let enabled = showOnLogin;
  // Server-wide daily sold counter (resets at 00:00 server time or via Admin reset)
  let serverDay = '';
  let serverSold = {};

  const notice = (ws, text) => send(ws, 112, w => w.u8(1).str(text));

  function ensureDay(r, t) {
    const dk = dayKey(t);
    if (serverDay !== dk) {
      serverDay = dk;
      serverSold = {};
    }
    if (r) {
      if (!r.flashShop || r.flashShop.day !== dk) {
        r.flashShop = { day: dk, bought: {} };
      }
    }
    return dk;
  }

  function sendOn(ws) {
    if (!ws?.role) return;
    send(ws, S.On, w => w.u8(enabled ? 1 : 0));
  }

  function sendList(ws, t = now()) {
    if (!ws?.role) return;
    ensureDay(ws.role, t);
    if (heldDefs && rows.length) heldDefs(ws, rows.map(r => r.item));
    const bought = ws.role.flashShop.bought;
    const resetIn = secondsToMidnight(t);
    send(ws, S.List, w => {
      w.u32(resetIn);
      w.u16(rows.length);
      for (const row of rows) {
        const d = defs.get(row.item);
        const total = row.total || 0;
        const left = total > 0 ? Math.max(0, total - (serverSold[row.id] || 0)) : 9999;
        const perRole = row.perRole || 0;
        const roleLeft = perRole > 0 ? Math.max(0, perRole - (bought[row.id] || 0)) : 9999;
        w.i32(row.id)
          .i32(row.item)
          .str(d?.name || `#${row.item}`)
          .i32(itemAssets.resolveIconBig(d))
          .u8(row.money === 2 ? 2 : 1)
          .i32(row.price)
          .i32(total)
          .i32(left)
          .i32(row.hours || 0)
          .i32(perRole)
          .i32(roleLeft)
          .u8(row.bind !== 0 ? 1 : 0)
          .i32(row.origin || row.price)
          .i32(0)
          .i32(0);
      }
      w.u16(0); // hidden ids
    });
  }

  function buy(ws, rowId, count, t = now()) {
    const r = ws.role;
    ensureDay(r, t);
    const row = rows.find(x => x.id === rowId);
    if (!enabled || !row || !Number.isInteger(count) || count < 1 || count > 999) {
      notice(ws, 'Vật phẩm Trân Phẩm không hợp lệ hoặc cửa hàng đang tạm đóng.');
      sendList(ws, t);
      return;
    }
    const total = row.total || 0;
    const left = total > 0 ? Math.max(0, total - (serverSold[row.id] || 0)) : 9999;
    if (count > left) {
      notice(ws, 'Trân Phẩm này đã bán hết số lượng giới hạn toàn máy chủ hôm nay!');
      sendList(ws, t);
      return;
    }
    const bought = r.flashShop.bought;
    const perRole = row.perRole || 0;
    const roleLeft = perRole > 0 ? Math.max(0, perRole - (bought[row.id] || 0)) : 9999;
    if (count > roleLeft) {
      notice(ws, `Đại hiệp đã đạt giới hạn mua hôm nay (${perRole} lần/ngày) cho vật phẩm này.`);
      sendList(ws, t);
      return;
    }
    const moneyKind = row.money === 2 ? 2 : 1;
    const walletKey = moneyKind === 2 ? 'locked' : 'gold';
    const cost = row.price * count;
    r.wallet ||= { gold: 0, locked: 0 };
    if ((r.wallet[walletKey] || 0) < cost) {
      notice(ws, `Không đủ ${moneyKind === 2 ? 'TPoint khóa' : 'TPoint'} để mua Trân Phẩm.`);
      sendList(ws, t);
      return;
    }
    if (!grant(r, row.item, count)) {
      notice(ws, 'Túi đồ không đủ chỗ trống, hãy dọn túi trước khi mua Trân Phẩm!');
      sendList(ws, t);
      return;
    }
    r.wallet[walletKey] -= cost;
    serverSold[row.id] = (serverSold[row.id] || 0) + count;
    bought[row.id] = (bought[row.id] || 0) + count;
    if (moneyKind === 1) onSpend(ws, cost);
    save();
    onChange(ws);
    const d = defs.get(row.item);
    notice(ws, `Mua Trân Phẩm thành công: +${count} ${d?.name || row.item}!`);
    if (row.price >= 150) {
      broadcast(`【Trân Phẩm Giờ Vàng】Đại hiệp [${r.name}] vừa nhanh tay sở hữu [${d?.name || row.item}] ×${count} với giá ưu đãi đặc biệt!`);
    }
    sendList(ws, t);
  }

  function resetStock(clients = []) {
    serverSold = {};
    for (const peer of clients) {
      if (peer.role?.flashShop) peer.role.flashShop.bought = {};
      if (peer.isBot) continue;
      if (peer.ready && peer.readyState === 1 && peer.role) sendList(peer);
    }
  }

  function setEnabled(on, clients = []) {
    enabled = !!on;
    for (const peer of clients) {
      if (peer.isBot) continue;
      if (peer.ready && peer.readyState === 1 && peer.role) sendOn(peer);
    }
    return enabled;
  }

  function addItem({ item, itemId, money = 1, price = 100, origin = 200, total = 50, perRole = 5, bind = 1 } = {}, clients = []) {
    const d = defs.get(Number(item ?? itemId));
    if (!d) return null;
    const row = {
      id: nextRowId++,
      item: d.id,
      money: money === 2 ? 2 : 1,
      price: Math.max(1, Math.floor(Number(price) || 100)),
      origin: Math.max(1, Math.floor(Number(origin) || price || 200)),
      total: Math.max(0, Math.floor(Number(total) || 0)),
      perRole: Math.max(0, Math.floor(Number(perRole) || 0)),
      bind: bind ? 1 : 0,
    };
    rows.unshift(row);
    for (const peer of clients) {
      if (peer.isBot) continue;
      if (peer.ready && peer.readyState === 1 && peer.role) sendList(peer);
    }
    return row;
  }

  function removeItem(rowId, clients = []) {
    const idx = rows.findIndex(r => r.id === Number(rowId));
    if (idx < 0) return false;
    rows.splice(idx, 1);
    for (const peer of clients) {
      if (peer.isBot) continue;
      if (peer.ready && peer.readyState === 1 && peer.role) sendList(peer);
    }
    return true;
  }

  function status(t = now()) {
    ensureDay(null, t);
    return {
      enabled,
      resetInSeconds: secondsToMidnight(t),
      totalItems: rows.length,
      soldToday: Object.values(serverSold).reduce((a, b) => a + b, 0),
      items: rows.map(r => {
        const d = defs.get(r.item);
        return {
          ...r,
          name: d?.name || `#${r.item}`,
          sold: serverSold[r.id] || 0,
        };
      }),
    };
  }

  function login(ws) {
    if (!ws?.role) return;
    ensureDay(ws.role, now());
    if (enabled) sendOn(ws);
  }

  function handle(ws, id, b) {
    if (id !== C.List && id !== C.Buy) return false;
    if (!ws.ready || !ws.role) return true;
    if (id === C.List) {
      if (b.length !== 0) throw Error('flashshop length');
      sendList(ws);
      return true;
    }
    if (b.length !== 6) throw Error('flashshop length');
    buy(ws, b.readInt32BE(0), b.readUInt16BE(4));
    return true;
  }

  function exportConfig() {
    return { enabled, rows: rows.map(r => ({ ...r })) };
  }

  function importConfig(cfg) {
    if (!cfg || typeof cfg !== 'object') return false;
    if (cfg.enabled !== undefined) enabled = !!cfg.enabled;
    if (Array.isArray(cfg.rows)) {
      rows.length = 0;
      for (const raw of cfg.rows) {
        const itemId = Number(raw?.item ?? raw?.itemId);
        if (!defs.has(itemId)) continue;
        rows.push({
          id: Number(raw.id) || nextRowId++,
          item: itemId,
          money: Number(raw.money) === 2 ? 2 : 1,
          price: Math.max(1, Math.floor(Number(raw.price) || 100)),
          origin: Math.max(1, Math.floor(Number(raw.origin) || raw.price || 200)),
          total: Math.max(0, Math.floor(Number(raw.total) || 0)),
          perRole: Math.max(0, Math.floor(Number(raw.perRole) || 0)),
          hours: Number(raw.hours) || 0,
          bind: raw.bind !== 0 ? 1 : 0,
        });
      }
      nextRowId = Math.max(100, ...rows.map(r => (r.id || 0) + 1));
    }
    return true;
  }

  return { login, handle, sendList, sendOn, resetStock, setEnabled, addItem, removeItem, status, exportConfig, importConfig, C, S };
};

module.exports.packets = { sizes: { 2840: 0, 2841: 6 } };
module.exports.C = C;
module.exports.S = S;
