// Thẻ Sắc Danh VIP (main.js `tenmau`):
//   C2771 (u8 color 1..8, u8 useCard 0/1)
//   S2770 (u8 open 0/1, u8 color 1..8, u32 leftSecs, i32 icon, u32 cards)
// 8 màu tên khung chat: 1 Kim Hoàng, 2 Hồng Liên, 3 Thanh Lam, 4 Lục Bích, 5 Tử Điện, 6 Chu Sa, 7 Băng Tuyết, 8 Cầu Vồng.

const CARD_ITEM_ID = 991402; // Thẻ Sắc Danh (icon 5591)
const CARD_ICON = 5591;
const ADD_SECONDS = 7 * 86400;
const COLORS = [
  'Kim Hoàng', 'Hồng Liên', 'Thanh Lam', 'Lục Bích',
  'Tử Điện', 'Chu Sa', 'Băng Tuyết', 'Cầu Vồng',
];

module.exports = function createTenMau({
  send,
  save,
  inventory,
  now = () => Date.now(),
}) {
  function ensure(role) {
    role.tenmau ||= { color: 1, until: 0 };
    return role.tenmau;
  }

  function bagCards(role) {
    return (role.inventory?.slots || [])
      .filter(it => it.slot >= 100 && it.id === CARD_ITEM_ID)
      .reduce((sum, it) => sum + (it.count || 0), 0);
  }

  function consumeOneCard(role) {
    const slots = role.inventory?.slots || [];
    const row = slots.find(it => it.slot >= 100 && it.id === CARD_ITEM_ID && (it.count || 0) > 0);
    if (!row) return false;
    row.count -= 1;
    role.inventory.slots = slots.filter(it => (it.count || 0) > 0);
    return true;
  }

  function leftSeconds(role, t = now()) {
    const st = ensure(role);
    return st.until > t ? Math.max(1, Math.ceil((st.until - t) / 1000)) : 0;
  }

  function sync(ws, open = false) {
    if (!ws?.role) return;
    const t = now();
    const st = ensure(ws.role);
    const left = leftSeconds(ws.role, t);
    const cards = bagCards(ws.role);
    send(ws, 2770, w =>
      w.u8(open ? 1 : 0)
        .u8(Math.max(1, Math.min(8, st.color || 1)))
        .u32(left)
        .i32(CARD_ICON)
        .u32(cards),
    );
  }

  function login(ws) {
    if (!ws?.role) return;
    // Ensure client has definition of 991402 Thẻ Sắc Danh if held
    sync(ws, false);
  }

  // Called when double-clicking 991402 Thẻ Sắc Danh in the bag: opens the 8-color VIP picker dialog!
  function use(ws, item) {
    if (!item || item.id !== CARD_ITEM_ID) return false;
    sync(ws, true);
    return true;
  }

  // Grant VIP colored name days directly (e.g., from VNG Pay recharge packages or Admin).
  function grantDays(wsOrRole, days = 7, color = 8) {
    const role = wsOrRole?.role || wsOrRole;
    if (!role) return;
    const t = now();
    const st = ensure(role);
    st.color = Math.max(1, Math.min(8, color || st.color || 8));
    st.until = Math.max(t, st.until || 0) + Math.max(1, days) * 86400 * 1000;
    save();
    if (wsOrRole?.role) sync(wsOrRole, false);
  }

  function handle(ws, id, b) {
    if (id !== 2771) return false;
    if (!ws?.ready || !ws.role || b.length < 2) return true;
    const color = Math.max(1, Math.min(8, b.readUInt8(0) || 1));
    const useCard = b.readUInt8(1) === 1;
    const t = now();
    const st = ensure(ws.role);

    if (useCard) {
      if (!consumeOneCard(ws.role)) {
        send(ws, 112, w => w.u8(1).str('Trong túi không có Thẻ Sắc Danh.'));
        sync(ws, false);
        return true;
      }
      st.color = color;
      st.until = Math.max(t, st.until || 0) + ADD_SECONDS * 1000;
      inventory?.snapshot(ws);
      save();
      sync(ws, false);
      send(ws, 112, w => w.u8(1).str(`Đã kích hoạt Thẻ Sắc Danh màu 【${COLORS[color - 1]}】 (+7 ngày)!`));
      return true;
    }

    if (leftSeconds(ws.role, t) <= 0) {
      send(ws, 112, w => w.u8(1).str('Thẻ Sắc Danh đã hết hạn, hãy dùng thẻ để gia hạn.'));
      sync(ws, false);
      return true;
    }
    st.color = color;
    save();
    sync(ws, false);
    send(ws, 112, w => w.u8(1).str(`Đã đổi màu tên sang 【${COLORS[color - 1]}】!`));
    return true;
  }

  return { login, sync, use, handle, grantDays, CARD_ITEM_ID, COLORS };
};
