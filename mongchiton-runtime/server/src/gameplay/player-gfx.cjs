// Lưu & truy xuất cấu hình Đồ Họa HD & Lọc Màu Cảnh Sắc Giang Hồ riêng theo từng nhân vật (role.gfxPrefs).
// Dùng chung cho:
//   - GET / POST /api/player-gfx trong app.cjs
//   - Lệnh chat /locmau trong chat-commands.cjs
const VALID_COLOR_FILTERS = new Set(['off', 'jade', 'gold', 'ink', 'vng']);
const VALID_GFX_PRESETS = new Set(['orig', 'hd', 'map', 'sect', 'gold', 'moon']);
const VALID_DAY_NIGHT = new Set(['off', 'auto', 'dawn', 'noon', 'dusk', 'night']);
const VALID_CAS_HDR = new Set(['off', 'hd', 'ultra']);

const COLOR_FILTER_LABELS = Object.freeze({
  off: 'Mặc Định',
  jade: 'Ngọc Bích',
  gold: 'Hoàng Kim',
  ink: 'Thủy Mặc',
  vng: 'Cổ Điển VNG',
});

function updateRoleGfxPrefs(role, patch = {}, nowMs = Date.now()) {
  if (!role || typeof role !== 'object') return null;
  const next = { ...(role.gfxPrefs || {}) };
  if (VALID_COLOR_FILTERS.has(patch.colorFilter)) next.colorFilter = patch.colorFilter;
  if (VALID_GFX_PRESETS.has(patch.gfxPreset)) next.gfxPreset = patch.gfxPreset;
  if (VALID_DAY_NIGHT.has(patch.dayNight)) next.dayNight = patch.dayNight;
  if (VALID_CAS_HDR.has(patch.casHdr)) next.casHdr = patch.casHdr;
  next.updatedAt = nowMs;
  role.gfxPrefs = next;
  return next;
}

async function handlePlayerGfxHttp(req, urlObj, { roles = () => [], save = () => {}, json, now = Date.now } = {}) {
  if (req.method === 'GET') {
    const rid = Number(urlObj.searchParams.get('roleId')) || 0;
    const list = typeof roles === 'function' ? roles() : roles;
    const role = rid > 0 ? list.find((r) => r && !r.isClone && r.id === rid) : null;
    return json({ ok: true, roleId: rid, prefs: role?.gfxPrefs || null });
  }
  if (req.method === 'POST') {
    let raw = '';
    for await (const c of req) {
      raw += c;
      if (raw.length > 4096) return json({ ok: false }, 413);
    }
    let body = {};
    try {
      body = raw ? JSON.parse(raw) : {};
    } catch {
      return json({ ok: false, error: 'json' }, 400);
    }
    const rid = Number(body?.roleId) || 0;
    const list = typeof roles === 'function' ? roles() : roles;
    const role = rid > 0 ? list.find((r) => r && !r.isClone && r.id === rid) : null;
    if (!role) return json({ ok: false, error: 'role_not_found' }, 404);
    const prefs = updateRoleGfxPrefs(role, body, now());
    save();
    return json({ ok: true, roleId: rid, prefs });
  }
  return json({ ok: false, error: 'method' }, 405);
}

module.exports = {
  VALID_COLOR_FILTERS,
  VALID_GFX_PRESETS,
  VALID_DAY_NIGHT,
  VALID_CAS_HDR,
  COLOR_FILTER_LABELS,
  updateRoleGfxPrefs,
  handlePlayerGfxHttp,
};
