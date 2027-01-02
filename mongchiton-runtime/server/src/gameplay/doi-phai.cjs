// Đổi phái (change sect / môn phái) — supports all 6 sects:
//   1: Thiếu Lâm (Nam) · 2: Toàn Chân (Nam) · 3: Cổ Mộ (Nữ) · 4: Đào Hoa (Nữ) · 5: Bạch Đà (Nữ) · 6: Minh Giáo (Nam)
//   C 0xbcd (3021) PartyChange:       u8 party
//   C 0xbcf (3023) PartyEquipInfo:    i16 slot, i32 id, u8 party
//   C 0xbd1 (3025) PartyEquipChange:  i16 slot, i32 id, u8 party
//   S 0xbcc (3020) PartyChangeOpen:   u8 current, u8 count, count*(u8 party, u8 open)
//   S 0xbce (3022) PartyChangeResult: u8 ok, u8 party
//   S 0xbd0 (3024) PartyEquipInfo:    i16 slot, i32 id, u8 party, i32 next, i32 material, i32 count, u32 copper, u16 rate
//   S 0xbd2 (3026) PartyEquipResult:  u8 ok
const rules = require('../../data/party-change.json');
const skills = require('../../data/skills.json');
const { itemDefinitions } = require('./inventory.cjs');
const { computeHiddenWithSoul } = require('./legendary-forge.cjs');

const C_CHANGE = 0xbcd;       // 3021
const C_EQUIP_INFO = 0xbcf;   // 3023
const C_EQUIP_CHANGE = 0xbd1; // 3025
const S_OPEN = 0xbcc;         // 3020
const S_RESULT = 0xbce;       // 3022
const S_EQUIP_INFO = 0xbd0;   // 3024
const S_EQUIP_RESULT = 0xbd2; // 3026

const COMMAND_COPPER_COST = 50000;
const FEMALE_PARTIES = new Set([3, 4, 5]);

// Party-specific skill lists, keyed by party, each sorted by (needLevel, mode) so a change remaps
// every learned sect skill to the target party's skill in the same slot. party 0 skills stay untouched.
const PARTY_SKILLS = (() => {
  const byParty = new Map();
  for (const s of skills) {
    if (!s.party) continue;
    if (!byParty.has(s.party)) byParty.set(s.party, []);
    byParty.get(s.party).push(s);
  }
  for (const list of byParty.values()) {
    list.sort((a, b) => a.needLevel - b.needLevel || a.mode - b.mode);
  }
  return byParty;
})();

const itemById = new Map(itemDefinitions.map((d) => [d.id, d]));
const sectEquipByKey = new Map();
for (const d of itemDefinitions) {
  if (d.kind === 2 && d.party >= 1 && d.party <= 6 && d.position >= 1 && d.position <= 12) {
    const key = `${d.party}:${d.position}:${d.limitGrade || 1}`;
    if (!sectEquipByKey.has(key)) sectEquipByKey.set(key, d);
  }
}

const partyRule = (p) => rules.parties.find((r) => r.party === p);
const bag = (r) => (r.inventory?.slots || []).filter((it) => (it.slot || 0) >= 100);
const count = (r, id) =>
  id ? bag(r).reduce((n, it) => (it.id === id ? n + (it.count || 0) : n), 0) : 0;

function spendBagItem(r, id, need) {
  let left = need;
  for (const it of bag(r)) {
    if (it.id !== id || !(it.count > 0)) continue;
    const take = Math.min(left, it.count);
    it.count -= take;
    left -= take;
    if (left <= 0) break;
  }
  if (r.inventory) r.inventory.slots = r.inventory.slots.filter((it) => (it.count || 0) > 0);
}

function syncGenderAndHead(r, targetParty) {
  const nextSex = FEMALE_PARTIES.has(targetParty) ? 1 : 0;
  if (r.sex !== undefined) r.sex = nextSex;
  if (r.head !== undefined) {
    const h = r.head | 0;
    if (nextSex === 1) {
      if (h >= 10 && h <= 19) r.head = h + 20;
      else if (h >= 110 && h <= 119) r.head = h + 20;
      else if (!((h >= 20 && h <= 39) || (h >= 130 && h <= 139))) r.head = 30;
    } else {
      if (h >= 30 && h <= 39) r.head = h - 20;
      else if (h >= 130 && h <= 139) r.head = h - 20;
      else if (h >= 20 && h <= 29) r.head = h - 10;
      else if (!((h >= 10 && h <= 19) || (h >= 110 && h <= 119))) r.head = 10;
    }
  }
}

function resolveCrossPartyEquip(itemId, targetParty) {
  const rule = partyRule(targetParty);
  if (!rule || !rule.open) return null;
  const src = itemById.get(itemId);
  if (!src || src.kind !== 2 || !(src.party >= 1 && src.party <= 6) || src.party === targetParty) return null;
  const dst = sectEquipByKey.get(`${targetParty}:${src.position}:${src.limitGrade || 1}`);
  if (!dst) return null;
  const matCount = (src.limitGrade || 1) >= 150 ? 5 : (src.limitGrade || 1) >= 120 ? 3 : (src.limitGrade || 1) >= 80 ? 2 : 1;
  return { src, dst, matCount, copper: rules.equip.copper || 100000, rate: rules.equip.rate || 10000 };
}

function syncConvertedHidden(it, dst) {
  if (dst?.quality > (it.quality || 0)) it.quality = dst.quality;
  if (Array.isArray(dst?.presetHidden) && dst.presetHidden.length) {
    it.hidden = computeHiddenWithSoul(dst, it.forgeSoul || 0);
  }
}

function convertWornSectGear(r, targetParty) {
  if (!Array.isArray(r.inventory?.slots)) return 0;
  let converted = 0;
  for (const it of r.inventory.slots) {
    if ((it.slot || 0) >= 100 || (it.slot || 0) <= 0) continue;
    const match = resolveCrossPartyEquip(it.id, targetParty);
    if (match) {
      it.id = match.dst.id;
      syncConvertedHidden(it, match.dst);
      converted++;
    }
  }
  return converted;
}

const SECT_ALIASES = new Map([
  ['1', 1], ['thieulam', 1], ['thếu lâm', 1], ['thieulamphai', 1], ['tl', 1], ['shaolin', 1],
  ['2', 2], ['toanchan', 2], ['toangiao', 2], ['tc', 2], ['quanzhen', 2],
  ['3', 3], ['como', 3], ['cm', 3], ['gumu', 3],
  ['4', 4], ['daohoa', 4], ['daohoadao', 4], ['dh', 4], ['taohua', 4],
  ['5', 5], ['bachda', 5], ['bachdason', 5], ['bachthoat', 5], ['bd', 5], ['baituoshan', 5],
  ['6', 6], ['minhgiao', 6], ['quangminh', 6], ['mg', 6], ['mingjiao', 6],
]);

function parseSectQuery(raw) {
  const clean = String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  return SECT_ALIASES.get(clean) || 0;
}

module.exports = function createDoiPhai({ send, save = () => {}, onChange = () => {} }) {
  const notice = (ws, text) => send(ws, 112, (w) => w.u8(1).str(text));

  function open(ws) {
    const current = ws.role.party | 0;
    const list = rules.parties;
    send(ws, S_OPEN, (w) => {
      w.u8(current).u8(Math.min(255, list.length));
      for (const p of list) w.u8(p.party).u8(p.open ? 1 : 0);
    });
  }

  function convertSkills(r, from, to) {
    const src = PARTY_SKILLS.get(from) || [];
    const dst = PARTY_SKILLS.get(to) || [];
    if (!r.known) return 0;
    let converted = 0;
    for (let i = 0; i < src.length; i++) {
      const owned = r.known[src[i].id];
      if (!owned) continue;
      delete r.known[src[i].id];
      if (dst[i]) {
        r.known[dst[i].id] = { level: owned.level, slot: owned.slot };
        converted++;
      }
    }
    for (const id of Object.keys(r.known)) {
      const sk = skills.find((s) => s.id === Number(id));
      if (sk && sk.party && sk.party !== to) delete r.known[id];
    }
    return converted;
  }

  function change(ws, party) {
    const r = ws.role;
    const rule = partyRule(party);
    if (!rule || !rule.open) {
      notice(ws, 'Môn phái này chưa mở.');
      send(ws, S_RESULT, (w) => w.u8(0).u8(r.party | 0));
      return false;
    }
    if ((r.party | 0) === party) {
      notice(ws, 'Chú ý: Không thể đổi cùng 1 môn phái.');
      send(ws, S_RESULT, (w) => w.u8(0).u8(party));
      return false;
    }
    if (count(r, rules.token) < 1) {
      notice(ws, 'Cần 1 Bùa Đổi Môn Phái để đổi môn phái.');
      send(ws, S_RESULT, (w) => w.u8(0).u8(r.party | 0));
      return false;
    }
    spendBagItem(r, rules.token, 1);
    const from = r.party | 0;
    r.party = party;
    syncGenderAndHead(r, party);
    convertSkills(r, from, party);
    convertWornSectGear(r, party);
    save();
    send(ws, S_RESULT, (w) => w.u8(1).u8(party));
    onChange(ws);
    return true;
  }

  // Equipment-sect conversion quote & execution across all 6 sects (1PPTS1).
  // Unknown or non-sect items reply next=0 (documented safe no-op).
  function equipInfo(ws, slot, id, party) {
    const q = resolveCrossPartyEquip(id, party);
    if (!q) {
      send(ws, S_EQUIP_INFO, (w) =>
        w.i16(slot).i32(id).u8(party).i32(0).i32(rules.equip.material).i32(0).u32(0).u16(0),
      );
      return;
    }
    send(ws, S_EQUIP_INFO, (w) =>
      w.i16(slot).i32(id).u8(party).i32(q.dst.id).i32(rules.equip.material).i32(q.matCount).u32(q.copper).u16(q.rate),
    );
  }

  function equipChange(ws, slot, itemId, party) {
    const r = ws.role;
    const q = resolveCrossPartyEquip(itemId, party);
    const it = (r.inventory?.slots || []).find((s) => s.slot === slot && s.id === itemId);
    if (!q || !it) {
      notice(ws, 'Trang bị này không thể chuyển đổi sang môn phái đã chọn.');
      send(ws, S_EQUIP_RESULT, (w) => w.u8(0));
      return false;
    }
    if (count(r, rules.equip.material) < q.matCount) {
      notice(ws, `Cần ${q.matCount} Chuyển Chức Huyền Thiết để chuyển môn phái trang bị.`);
      send(ws, S_EQUIP_RESULT, (w) => w.u8(0));
      return false;
    }
    if ((r.copper ?? 0) < q.copper) {
      notice(ws, `Cần ${q.copper.toLocaleString('vi-VN')} Đồng để chuyển môn phái trang bị.`);
      send(ws, S_EQUIP_RESULT, (w) => w.u8(0));
      return false;
    }
    spendBagItem(r, rules.equip.material, q.matCount);
    r.copper = (r.copper || 0) - q.copper;
    it.id = q.dst.id;
    syncConvertedHidden(it, q.dst);
    save();
    send(ws, S_EQUIP_RESULT, (w) => w.u8(1));
    notice(ws, `Đã chuyển hóa [${q.src.name}] → [${q.dst.name}] (giữ nguyên 100% cường hóa & ngọc)!`);
    onChange(ws);
    return true;
  }

  function changeByCommand(ws, rawArg) {
    const r = ws.role;
    const curRule = partyRule(r.party | 0);
    if (!rawArg || !String(rawArg).trim()) {
      const tokenCnt = count(r, rules.token);
      return {
        ok: false,
        info: true,
        lines: [
          `Môn phái hiện tại: ${curRule ? curRule.name : `Phái ${r.party}`} (${FEMALE_PARTIES.has(r.party) ? 'Nữ' : 'Nam'} · ${curRule?.weapon || ''})`,
          'Danh sách 6 đại môn phái mở khóa toàn diện:',
          '  1. Thiếu Lâm (Nam · Côn) · 2. Toàn Chân (Nam · Kiếm) · 6. Minh Giáo (Nam · Loan Đao)',
          '  3. Cổ Mộ (Nữ · Hoàn) · 4. Đào Hoa (Nữ · Thích) · 5. Bạch Đà (Nữ · Linh Phiến)',
          `Chi phí: 1 Bùa Đổi Môn Phái (đang có: ${tokenCnt}) hoặc ${COMMAND_COPPER_COST.toLocaleString('vi-VN')} Đồng — tự động chuyển hóa toàn bộ cấp kỹ năng & trang bị môn phái đang mặc!`,
          'Cú pháp: /doiphai <1..6 | thieulam | toanchan | como | daohoa | bachda | minhgiao>',
        ],
      };
    }
    const target = parseSectQuery(rawArg);
    const rule = partyRule(target);
    if (!rule || !rule.open) {
      return { ok: false, message: 'Không tìm thấy môn phái! Gõ /doiphai 1..6 (1: Thiếu Lâm, 2: Toàn Chân, 3: Cổ Mộ, 4: Đào Hoa, 5: Bạch Đà, 6: Minh Giáo).' };
    }
    if ((r.party | 0) === target) {
      return { ok: false, message: `Đại hiệp hiện đã là đệ tử phái ${rule.name} rồi!` };
    }
    const hasToken = count(r, rules.token) >= 1;
    if (!hasToken && (r.copper || 0) < COMMAND_COPPER_COST) {
      return { ok: false, message: `Cần 1 Bùa Đổi Môn Phái hoặc ${COMMAND_COPPER_COST.toLocaleString('vi-VN')} Đồng để cải đầu hoán diện sang phái ${rule.name}!` };
    }
    if (hasToken) spendBagItem(r, rules.token, 1);
    else r.copper = (r.copper || 0) - COMMAND_COPPER_COST;

    const from = r.party | 0;
    const fromName = partyRule(from)?.name || `Phái ${from}`;
    r.party = target;
    syncGenderAndHead(r, target);
    r.known ||= {};
    let skillCnt = convertSkills(r, from, target);
    const dstSkills = PARTY_SKILLS.get(target) || [];
    if (dstSkills[0] && !r.known[dstSkills[0].id]) {
      r.known[dstSkills[0].id] = { level: 1, slot: 1 };
      skillCnt++;
    }
    const gearCnt = convertWornSectGear(r, target);
    save();
    send(ws, S_RESULT, (w) => w.u8(1).u8(target));
    onChange(ws);
    const msg = `Chúc mừng đại hiệp chuyển phái [${fromName}] → [${rule.name}] (${FEMALE_PARTIES.has(target) ? 'Nữ' : 'Nam'})! Kế thừa ${skillCnt} tuyệt kỹ` +
      (gearCnt > 0 ? ` & chuyển hóa ${gearCnt} trang bị môn phái đang mặc!` : '!');
    notice(ws, msg);
    return { ok: true, party: target, name: rule.name, skillCnt, gearCnt, message: msg };
  }

  function handle(ws, id, b) {
    if (id === C_CHANGE) {
      if (b.length !== 1) throw Error('doiphai change length');
      if (ws.ready) change(ws, b[0]);
      return true;
    }
    if (id === C_EQUIP_INFO || id === C_EQUIP_CHANGE) {
      if (b.length !== 7) throw Error('doiphai equip length');
      if (ws.ready) {
        const slot = b.readInt16BE(0), itemId = b.readInt32BE(2), party = b[6];
        if (id === C_EQUIP_INFO) equipInfo(ws, slot, itemId, party);
        else equipChange(ws, slot, itemId, party);
      }
      return true;
    }
    return false;
  }

  function login() {}

  return {
    handle,
    login,
    open,
    change,
    equipInfo,
    equipChange,
    changeByCommand,
    packets: {
      C_CHANGE, C_EQUIP_INFO, C_EQUIP_CHANGE, S_OPEN, S_RESULT, S_EQUIP_INFO, S_EQUIP_RESULT,
      sizes: { [C_CHANGE]: 1, [C_EQUIP_INFO]: 7, [C_EQUIP_CHANGE]: 7 },
    },
  };
};
module.exports.packets = {
  C_CHANGE, C_EQUIP_INFO, C_EQUIP_CHANGE, S_OPEN, S_RESULT, S_EQUIP_INFO, S_EQUIP_RESULT,
  sizes: { [C_CHANGE]: 1, [C_EQUIP_INFO]: 7, [C_EQUIP_CHANGE]: 7 },
};
module.exports.parties = rules.parties;
module.exports.resolveCrossPartyEquip = resolveCrossPartyEquip;
module.exports.convertWornSectGear = convertWornSectGear;
module.exports.syncGenderAndHead = syncGenderAndHead;
module.exports.parseSectQuery = parseSectQuery;
