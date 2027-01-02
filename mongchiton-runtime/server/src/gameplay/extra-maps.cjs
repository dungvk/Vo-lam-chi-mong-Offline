// Hệ thống 10 Bản Đồ Thế Giới Mở Cấp Cao & Thánh Địa Lục Phái (20301..20310).
// Cung cấp:
//   1. 10 bản đồ mở rộng offline 100% (Lv 80 -> Lv 200 & Cửu Chuyển Luân Hồi CS 1..9) với quái mới tới Cấp 260,
//      bao gồm Quái Thường, 【Linh Thú Kinh Nghiệm】 (máu thấp, EXP gấp 2.2 lần) và 【Tinh Anh Thủ Lĩnh】 (+TP Khóa & Chân Khí).
//   2. Tối ưu tốc độ cày cấp: lượng EXP/quái cân bằng theo đường cong requiredExp(level) = 100 * level^1.6
//      (chỉ 3–8 quái/cấp, hồi sinh siêu tốc 2.2 giây, cộng thêm Chân Khí mỗi quái và thưởng Vượt Cấp tới +100% EXP).
//   3. Kiến trúc cảnh quan trang trí bản đồ (Thần Kiếm Trấn Phái & Long Phụng Đại Kỳ quanh đài trung tâm và cổng dịch chuyển).
//   4. Bộ định tuyến `/bando` (14 điểm đến) và cố vấn cày cấp thông minh `/lencap [bay]`.
const fs = require('node:fs');
const path = require('node:path');
const { requiredExp } = require('./progression.cjs');

const EXTRA_SCENE_DIR = path.join(__dirname, '../../data/extra-scenes');

const EXTRA_MAP_SPECS = Object.freeze([
  {
    id: 20301,
    code: 'bachda',
    aliases: ['1', '20301', 'bachda', 'bachdason', 'bachdasontrang', 'bd'],
    name: 'Bạch Đà Sơn Trang',
    sect: 5,
    sectLabel: 'Thánh Địa Bạch Đà (Nữ)',
    minRecLv: 80,
    recLevel: '80–130',
    expTag: 'Linh Khí X2.5 EXP',
    theme: 'Độc Vụ Lục Bảo · Tây Vực Linh Xà',
    shrineTitle: 'Linh Xà Trấn Sơn Kiếm',
    monsters: [
      { cfgId: 930101, name: 'Linh Xà Độc Vệ', model: 185, level: 95, maxHp: 14000, exp: 26000, copper: 3800, zhenqi: 80, count: 11 },
      { cfgId: 930102, name: 'Bạch Đà Thị Nữ Kiếm', model: 305, level: 110, maxHp: 19000, exp: 34000, copper: 4800, zhenqi: 100, count: 10 },
      { cfgId: 930103, name: 'Tây Vực Kim Xà Tướng', model: 10030, level: 125, maxHp: 26000, exp: 45000, copper: 6200, zhenqi: 130, count: 7 },
      { cfgId: 930104, name: '【Linh Thú EXP】Ngọc Xà Kỳ Lân', model: 345, level: 130, maxHp: 15000, exp: 68000, copper: 9500, zhenqi: 220, locked: 4, count: 3 },
      { cfgId: 930105, name: '【Tinh Anh】Bạch Đà Huyễn Độc Trưởng Lão', model: 777782, level: 138, maxHp: 42000, exp: 82000, copper: 14000, zhenqi: 280, locked: 6, count: 2 },
    ],
  },
  {
    id: 20302,
    code: 'quangminh',
    aliases: ['2', '20302', 'quangminh', 'quangminhdinh', 'minhgiao', 'qmd', 'mg'],
    name: 'Quang Minh Đỉnh',
    sect: 6,
    sectLabel: 'Tổng Đàn Minh Giáo (Nam)',
    minRecLv: 95,
    recLevel: '95–145',
    expTag: 'Linh Khí X2.8 EXP',
    theme: 'Thánh Hỏa Lưu Tinh · Quang Minh Đỉnh',
    shrineTitle: 'Thánh Hỏa Trấn Đỉnh Trụ',
    monsters: [
      { cfgId: 930201, name: 'Thánh Hỏa Giáo Đồ', model: 162, level: 108, maxHp: 18000, exp: 34000, copper: 4600, zhenqi: 95, count: 10 },
      { cfgId: 930202, name: 'Ngũ Hành Liệt Hỏa Sứ', model: 10010, level: 125, maxHp: 25000, exp: 46000, copper: 6000, zhenqi: 125, count: 9 },
      { cfgId: 930203, name: 'Quang Minh Hộ Pháp Vương', model: 10026, level: 140, maxHp: 34000, exp: 60000, copper: 7800, zhenqi: 160, count: 7 },
      { cfgId: 930204, name: '【Linh Thú EXP】Xích Viêm Thánh Báo', model: 341, level: 145, maxHp: 18000, exp: 88000, copper: 11500, zhenqi: 260, locked: 5, count: 3 },
      { cfgId: 930205, name: '【Tinh Anh】Quang Minh Thánh Hỏa Pháp Vương', model: 10081, level: 152, maxHp: 52000, exp: 105000, copper: 16500, zhenqi: 320, locked: 7, count: 2 },
    ],
  },
  {
    id: 20303,
    code: 'thieulam',
    aliases: ['3', '20303', 'thieulam', 'datmavien', 'thieulamdatmavien', 'dmv', 'tl'],
    name: 'Thiếu Lâm Đạt Ma Viện',
    sect: 1,
    sectLabel: 'Thánh Địa Thiếu Lâm (Nam)',
    minRecLv: 115,
    recLevel: '115–160',
    expTag: 'Linh Khí X3.0 EXP',
    theme: 'Phật Quang Kim Liên · Tàng Kinh Cổ Tự',
    shrineTitle: 'Kim Cang Trấn Tự Bảo Kiếm',
    monsters: [
      { cfgId: 930301, name: 'Thập Bát Đồng Nhân', model: 310, level: 125, maxHp: 24000, exp: 48000, copper: 5800, zhenqi: 120, count: 10 },
      { cfgId: 930302, name: 'Đạt Ma Võ Tăng', model: 10009, level: 142, maxHp: 33000, exp: 64000, copper: 7500, zhenqi: 155, count: 9 },
      { cfgId: 930303, name: 'Kim Cang Hộ Tự Thiền Sư', model: 311, level: 158, maxHp: 44000, exp: 82000, copper: 9800, zhenqi: 195, count: 7 },
      { cfgId: 930304, name: '【Linh Thú EXP】Phật Quang Kim Sư', model: 348, level: 162, maxHp: 24000, exp: 118000, copper: 14500, zhenqi: 300, locked: 6, count: 3 },
      { cfgId: 930305, name: '【Tinh Anh】La Hán Thủ Kinh Thần Tăng', model: 10005, level: 168, maxHp: 64000, exp: 140000, copper: 20000, zhenqi: 360, locked: 8, count: 2 },
    ],
  },
  {
    id: 20304,
    code: 'conluan',
    aliases: ['4', '20304', 'conluan', 'bangtuyetcoc', 'conluanbangtuyet', 'cl'],
    name: 'Côn Luân Băng Tuyết Cốc',
    sect: 0,
    sectLabel: 'Bí Cảnh Luyện Thể & Săn Cổ Vật',
    minRecLv: 130,
    recLevel: '130–175',
    expTag: 'Linh Khí X3.3 EXP',
    theme: 'Băng Tuyết Cực Quang · Đỉnh Côn Luân',
    shrineTitle: 'Hàn Băng Trấn Cốc Thần Kiếm',
    monsters: [
      { cfgId: 930401, name: 'Tuyết Sơn Bạch Hổ', model: 188, level: 140, maxHp: 30000, exp: 65000, copper: 7200, zhenqi: 150, count: 11 },
      { cfgId: 930402, name: 'Côn Luân Hàn Băng Khách', model: 10019, level: 158, maxHp: 40000, exp: 84000, copper: 9500, zhenqi: 190, count: 9 },
      { cfgId: 930403, name: 'Huyền Băng Cổ Thú', model: 10023, level: 174, maxHp: 52000, exp: 108000, copper: 12500, zhenqi: 230, count: 7 },
      { cfgId: 930404, name: '【Linh Thú EXP】Cực Quang Tuyết Lộc', model: 309, level: 178, maxHp: 28000, exp: 155000, copper: 18000, zhenqi: 340, locked: 7, count: 3 },
      { cfgId: 930405, name: '【Tinh Anh】Côn Luân Băng Hà Lĩnh Chủ', model: 303, level: 185, maxHp: 76000, exp: 185000, copper: 24000, zhenqi: 420, locked: 10, count: 2 },
    ],
  },
  {
    id: 20305,
    code: 'hoangthanh',
    aliases: ['5', '20305', 'hoangthanh', 'lehoidai', 'hoangthanhlehoidai', 'ht'],
    name: 'Hoàng Thành Lễ Hội Đài',
    sect: 0,
    sectLabel: 'Đấu Trường Lục Phái & Đại Yến Pháo Hoa',
    minRecLv: 145,
    recLevel: '145–185',
    expTag: 'Linh Khí X3.6 EXP',
    theme: 'Pháo Hoa Hoàng Cung · Đèn Trời Lễ Hội',
    shrineTitle: 'Hoàng Cực Long Phụng Kiếm Đài',
    monsters: [
      { cfgId: 930501, name: 'Hoàng Cung Cấm Vệ Tinh Anh', model: 10083, level: 155, maxHp: 36000, exp: 82000, copper: 9000, zhenqi: 180, count: 11 },
      { cfgId: 930502, name: 'Ngự Tiền Thiết Kỵ Thống Lĩnh', model: 10095, level: 170, maxHp: 48000, exp: 105000, copper: 12000, zhenqi: 220, count: 9 },
      { cfgId: 930503, name: 'Kim Giáp Thiên Tướng', model: 10089, level: 185, maxHp: 62000, exp: 135000, copper: 15500, zhenqi: 270, count: 7 },
      { cfgId: 930504, name: '【Linh Thú EXP】Thần Lộc Phát Tài Hoàng Gia', model: 309, level: 188, maxHp: 32000, exp: 195000, copper: 24000, zhenqi: 400, locked: 8, count: 4 },
      { cfgId: 930505, name: '【Tinh Anh】Hoàng Thành Trấn Quốc Đại Tướng', model: 10080, level: 195, maxHp: 88000, exp: 230000, copper: 30000, zhenqi: 480, locked: 12, count: 2 },
    ],
  },
  {
    id: 20306,
    code: 'luongnghi',
    aliases: ['6', '20306', 'luongnghi', 'thaicuc', 'luongnghitran', 'batquai', 'ln'],
    name: 'Thái Cực Lưỡng Nghi Trận',
    sect: 2,
    sectLabel: 'Bí Cảnh Bát Quái Đạo Tông',
    minRecLv: 155,
    recLevel: '155–195',
    expTag: 'Siêu EXP X4.0',
    theme: 'Tinh Hà Bát Quái · Lưỡng Nghi Kiếm Trận',
    shrineTitle: 'Thái Cực Lưỡng Nghi Thần Kiếm',
    monsters: [
      { cfgId: 930601, name: 'Bát Quái Cơ Quan Khán Thủ', model: 10033, level: 165, maxHp: 42000, exp: 102000, copper: 11500, zhenqi: 210, count: 11 },
      { cfgId: 930602, name: 'Lưỡng Nghi Trọng Kiếm Thủ', model: 777787, level: 180, maxHp: 54000, exp: 132000, copper: 14800, zhenqi: 260, count: 9 },
      { cfgId: 930603, name: 'Huyền Thiên Trận Pháp Sư', model: 10039, level: 192, maxHp: 68000, exp: 168000, copper: 18500, zhenqi: 310, count: 7 },
      { cfgId: 930604, name: '【Linh Thú EXP】Thái Cực Thánh Kỳ Lân', model: 345, level: 196, maxHp: 36000, exp: 240000, copper: 28000, zhenqi: 450, locked: 9, count: 3 },
      { cfgId: 930605, name: '【Tinh Anh】Huyền Thiên Bát Quái Tôn Giả', model: 10031, level: 202, maxHp: 96000, exp: 285000, copper: 35000, zhenqi: 540, locked: 13, count: 2 },
    ],
  },
  {
    id: 20307,
    code: 'tanglong',
    aliases: ['7', '20307', 'tanglong', 'bichthuy', 'tanglongdam', 'bichthuydam', 'tld'],
    name: 'Tàng Long Bích Thủy Đàm',
    sect: 3,
    sectLabel: 'Long Mạch Nguyệt Hồ Bí Cảnh',
    minRecLv: 168,
    recLevel: '168–200 (CS 1+)',
    expTag: 'Siêu EXP X4.5',
    theme: 'Sương Rồng Bích Thủy · Nguyệt Chiếu Long Đàm',
    shrineTitle: 'Tàng Long Trấn Đàm Bảo Kiếm',
    monsters: [
      { cfgId: 930701, name: 'Nguyệt Đàm Sơn Trang Ảnh Vệ', model: 777782, level: 178, maxHp: 48000, exp: 128000, copper: 14000, zhenqi: 250, count: 10 },
      { cfgId: 930702, name: 'Bích Thủy Giao Long Vệ', model: 10091, level: 194, maxHp: 62000, exp: 165000, copper: 18000, zhenqi: 300, count: 9 },
      { cfgId: 930703, name: 'Thủy Mặc Huyền Cầm Sứ', model: 10024, level: 206, maxHp: 76000, exp: 205000, copper: 22500, zhenqi: 360, count: 7 },
      { cfgId: 930704, name: '【Linh Thú EXP】Bích Thủy Ngọc Long Lân', model: 351, level: 210, maxHp: 40000, exp: 295000, copper: 34000, zhenqi: 520, locked: 10, count: 3 },
      { cfgId: 930705, name: '【Tinh Anh】Tàng Long Thủy Mặc Kiếm Tôn', model: 10035, level: 216, maxHp: 108000, exp: 345000, copper: 42000, zhenqi: 620, locked: 15, count: 2 },
    ],
  },
  {
    id: 20308,
    code: 'tuyetdinh',
    aliases: ['8', '20308', 'tuyetdinh', 'hoasontuyetdinh', 'hstd', 'ngutuyet'],
    name: 'Hoa Sơn Tuyệt Đỉnh',
    sect: 4,
    sectLabel: 'Ngũ Tuyệt Luận Kiếm Vân Đỉnh',
    minRecLv: 180,
    recLevel: '180–200 (CS 1–3)',
    expTag: 'Siêu EXP X5.0',
    theme: 'Kiếm Khí Tuyệt Đỉnh · Vân Hải Ngũ Tuyệt',
    shrineTitle: 'Hiên Viên Ngũ Tuyệt Thần Kiếm',
    monsters: [
      { cfgId: 930801, name: 'Tuyệt Đỉnh Trọng Kiếm Hộ Vệ', model: 777787, level: 196, maxHp: 56000, exp: 162000, copper: 17500, zhenqi: 300, count: 10 },
      { cfgId: 930802, name: 'Thiên Sơn Tuyết Báo Vương', model: 777786, level: 210, maxHp: 72000, exp: 210000, copper: 22500, zhenqi: 360, count: 9 },
      { cfgId: 930803, name: 'Vân Đỉnh Kim Giáp Thần Tướng', model: 10081, level: 222, maxHp: 88000, exp: 255000, copper: 27500, zhenqi: 430, count: 6 },
      { cfgId: 930804, name: '【Linh Thú EXP】Vân Hải Thánh Bạch Hổ', model: 343, level: 225, maxHp: 45000, exp: 360000, copper: 40000, zhenqi: 600, locked: 12, count: 3 },
      { cfgId: 930805, name: '【Tinh Anh】Ngũ Tuyệt Độc Cô Kiếm Ảnh', model: 10089, level: 230, maxHp: 122000, exp: 420000, copper: 50000, zhenqi: 720, locked: 16, count: 2 },
    ],
  },
  {
    id: 20309,
    code: 'hoanglang',
    aliases: ['9', '20309', 'hoanglang', 'diacung', 'hoanglangdiacung', 'hldc'],
    name: 'Hoàng Lăng Địa Cung',
    sect: 0,
    sectLabel: 'Thượng Cổ Đế Lăng Huyền Cung',
    minRecLv: 188,
    recLevel: '188–200 (CS 2–6)',
    expTag: 'Siêu EXP X5.5',
    theme: 'U Minh Thần Lôi · Thượng Cổ Đế Lăng',
    shrineTitle: 'Trấn Lăng Tịch Tà Thần Kiếm',
    monsters: [
      { cfgId: 930901, name: 'Hoàng Lăng Kim Giáp Hộ Vệ', model: 77783335, level: 215, maxHp: 65000, exp: 205000, copper: 22000, zhenqi: 360, count: 11 },
      { cfgId: 930902, name: 'Thượng Cổ Huyết Thi Vương', model: 777778, level: 228, maxHp: 82000, exp: 260000, copper: 28000, zhenqi: 430, count: 9 },
      { cfgId: 930903, name: 'U Minh Quỷ Đạo Nhân', model: 777784, level: 240, maxHp: 98000, exp: 315000, copper: 34000, zhenqi: 510, count: 7 },
      { cfgId: 930904, name: '【Linh Thú EXP】Đế Lăng Hoàng Kim Ngưu', model: 349, level: 242, maxHp: 50000, exp: 440000, copper: 48000, zhenqi: 700, locked: 14, count: 3 },
      { cfgId: 930905, name: '【Tinh Anh】Cửu U Minh Hoàng Ma Quân', model: 777781, level: 248, maxHp: 138000, exp: 510000, copper: 58000, zhenqi: 840, locked: 18, count: 2 },
    ],
  },
  {
    id: 20310,
    code: 'vanthan',
    aliases: ['10', '20310', 'vanthan', 'thiende', 'vanthandien', 'thiendevanthandien', 'vtd'],
    name: 'Thiên Đế Vạn Thần Điện',
    sect: 0,
    sectLabel: 'Cửu Thiên Thần Vực Đỉnh Phong',
    minRecLv: 195,
    recLevel: '195–200 (CS 3–9)',
    expTag: 'Đỉnh Phong X6.0 EXP',
    theme: 'Cửu Thiên Thần Lôi · Hào Quang Vạn Thần',
    shrineTitle: 'Cửu Thiên Huyền Đế Thần Kiếm',
    monsters: [
      { cfgId: 931001, name: 'Thiên Vực Long Kỵ Thống Lĩnh', model: 10096, level: 235, maxHp: 75000, exp: 260000, copper: 28000, zhenqi: 440, count: 11 },
      { cfgId: 931002, name: 'Cửu Thiên Thần Cơ Cự Thú', model: 10023, level: 246, maxHp: 92000, exp: 325000, copper: 35000, zhenqi: 530, count: 9 },
      { cfgId: 931003, name: 'Vạn Thần Thiên Phạt Chiến Tướng', model: 10080, level: 255, maxHp: 112000, exp: 395000, copper: 42000, zhenqi: 620, count: 7 },
      { cfgId: 931004, name: '【Linh Thú EXP】Cửu Thiên Thần Lộc Vương', model: 309, level: 258, maxHp: 56000, exp: 520000, copper: 58000, zhenqi: 860, locked: 16, count: 4 },
      { cfgId: 931005, name: '【Thần Phạt】Cửu Thiên Huyền Đế Chiến Hồn', model: 311, level: 260, maxHp: 155000, exp: 620000, copper: 72000, zhenqi: 1050, locked: 22, count: 3 },
    ],
  },
  {
    id: 20311,
    code: 'giangnam',
    aliases: ['11', '20311', 'giangnam', 'yenvu', 'giangnamyenvutran', 'viennguyet'],
    name: 'Giang Nam Yên Vũ Trấn',
    sect: 0,
    sectLabel: 'Thủy Hương Cổ Trấn · Cầu Đá Đồi Chè & Hoa Cải Vàng',
    minRecLv: 138,
    recLevel: '135–175',
    expTag: 'Linh Khí X3.4 EXP',
    theme: 'Bến Thuyền Sông Xanh · Cầu Đá Cối Xay Nước & Đồi Chè',
    shrineTitle: 'Yên Vũ Giang Nam Trấn Thủy Kiếm',
    monsters: [
      { cfgId: 931101, name: 'Giang Nam Thủy Trại Lãng Khách', model: 10019, level: 145, maxHp: 32000, exp: 72000, copper: 8200, zhenqi: 165, count: 12 },
      { cfgId: 931102, name: 'Yên Vũ Trúc Lâm Kiếm Thủ', model: 777782, level: 160, maxHp: 42000, exp: 92000, copper: 10500, zhenqi: 205, count: 10 },
      { cfgId: 931103, name: 'Thủy Hương Thiết Kỵ Hộ Trấn', model: 10083, level: 172, maxHp: 54000, exp: 118000, copper: 13500, zhenqi: 250, count: 8 },
      { cfgId: 931104, name: '【Linh Thú EXP】Giang Nam Kim Thử Phú Quý', model: 10079, level: 175, maxHp: 28000, exp: 175000, copper: 20000, zhenqi: 380, locked: 8, count: 3 },
      { cfgId: 931105, name: '【Tinh Anh】Giang Nam Yên Vũ Tổng Tiêu Đầu', model: 10089, level: 180, maxHp: 82000, exp: 205000, copper: 26000, zhenqi: 450, locked: 11, count: 2 },
    ],
  },
  {
    id: 20312,
    code: 'bonglai',
    aliases: ['12', '20312', 'bonglai', 'donghai', 'bonglaidonghaidao', 'vannguyet'],
    name: 'Bồng Lai Đông Hải Đảo',
    sect: 0,
    sectLabel: 'Vịnh Biển San Hô · Bến Thuyền Cát Vàng & Rừng Đào',
    minRecLv: 174,
    recLevel: '175–215 (CS 1+)',
    expTag: 'Siêu EXP X4.6',
    theme: 'Bãi Biển Cát Vàng · Rạn San Hô & Thác Ngọt Đông Hải',
    shrineTitle: 'Đông Hải Định Ba Thần Kiếm',
    monsters: [
      { cfgId: 931201, name: 'Đông Hải Tuần Đảo Võ Sĩ', model: 10095, level: 182, maxHp: 50000, exp: 142000, copper: 15500, zhenqi: 270, count: 12 },
      { cfgId: 931202, name: 'Bồng Lai Hải Tinh Kiếm Sứ', model: 10035, level: 196, maxHp: 64000, exp: 182000, copper: 19500, zhenqi: 325, count: 10 },
      { cfgId: 931203, name: 'San Hô Hải Vực Thần Tướng', model: 10081, level: 210, maxHp: 80000, exp: 225000, copper: 24500, zhenqi: 390, count: 8 },
      { cfgId: 931204, name: '【Linh Thú EXP】Bồng Lai Chu Tước Hải Điểu', model: 10120, level: 214, maxHp: 42000, exp: 325000, copper: 36000, zhenqi: 560, locked: 11, count: 4 },
      { cfgId: 931205, name: '【Tinh Anh】Đông Hải Bồng Lai Đảo Chủ', model: 10031, level: 220, maxHp: 112000, exp: 380000, copper: 45000, zhenqi: 660, locked: 16, count: 2 },
    ],
  },
  {
    id: 20313,
    code: 'mieucuong',
    aliases: ['13', '20313', 'mieucuong', 'vandoc', 'vandocmieucuong', 'vosong'],
    name: 'Vạn Độc Miêu Cương Cốc',
    sect: 0,
    sectLabel: 'Rừng Cổ Thụ Nhà Sàn · Đàn Rắn Cổ & Đầm Nấm Phát Sáng',
    minRecLv: 184,
    recLevel: '185–200 (CS 2–5)',
    expTag: 'Siêu EXP X5.3',
    theme: 'Cổ Thụ Rễ Bện · Bản Nhà Sàn & Đầm Lầy Linh Quang',
    shrineTitle: 'Miêu Cương Vạn Cổ Trấn Độc Trụ',
    monsters: [
      { cfgId: 931301, name: 'Miêu Cương Cổ Độc Vệ Sĩ', model: 777787, level: 205, maxHp: 60000, exp: 185000, copper: 20000, zhenqi: 330, count: 12 },
      { cfgId: 931302, name: 'Vạn Độc Cổ Thụ Hành Giả', model: 10080, level: 220, maxHp: 76000, exp: 235000, copper: 25500, zhenqi: 400, count: 10 },
      { cfgId: 931303, name: 'Huyền Xà Tế Đàn Pháp Sư', model: 10089, level: 235, maxHp: 94000, exp: 290000, copper: 31500, zhenqi: 480, count: 9 },
      { cfgId: 931304, name: '【Linh Thú EXP】Miêu Cương Thanh Long Linh Thú', model: 10119, level: 238, maxHp: 48000, exp: 410000, copper: 45000, zhenqi: 670, locked: 13, count: 4 },
      { cfgId: 931305, name: '【Tinh Anh】Vạn Độc Miêu Vương Tộc Trưởng', model: 311, level: 242, maxHp: 132000, exp: 480000, copper: 55000, zhenqi: 800, locked: 18, count: 3 },
    ],
  },
  {
    id: 20314,
    code: 'kiemcac',
    aliases: ['14', '20314', 'kiemcac', 'thucdao', 'kiemcacthucdao', 'lientram'],
    name: 'Kiếm Các Thục Đạo Quan',
    sect: 0,
    sectLabel: 'Ải Đá Rừng Phong Đỏ · Đường Cổ & Tửu Quán Giang Hồ',
    minRecLv: 191,
    recLevel: '190–200 (CS 3–7)',
    expTag: 'Liên Trảm X5.8 EXP',
    theme: 'Cửa Ải Đá Cổ · Rừng Phong Thu Đỏ & Tửu Quán Bên Đường',
    shrineTitle: 'Kiếm Các Hùng Quan Trấn Thục Đao',
    monsters: [
      { cfgId: 931401, name: 'Thục Đạo Tuần Quan Thiết Kỵ', model: 10096, level: 225, maxHp: 68000, exp: 235000, copper: 25000, zhenqi: 400, count: 14 },
      { cfgId: 931402, name: 'Kiếm Các Phong Diệp Đao Khách', model: 77783335, level: 240, maxHp: 86000, exp: 295000, copper: 32000, zhenqi: 490, count: 12 },
      { cfgId: 931403, name: 'Trấn Quan Hắc Giáp Đô Thống', model: 777781, level: 252, maxHp: 104000, exp: 365000, copper: 39000, zhenqi: 580, locked: 5, count: 9 },
      { cfgId: 931404, name: '【Linh Thú EXP】Thục Sơn Bạch Hổ Vương', model: 10103, level: 255, maxHp: 52000, exp: 490000, copper: 54000, zhenqi: 820, locked: 15, count: 4 },
      { cfgId: 931405, name: '【Tinh Anh】Kiếm Các Thiên Hiểm Đại Tướng Quân', model: 10080, level: 258, maxHp: 148000, exp: 580000, copper: 68000, zhenqi: 980, locked: 20, count: 3 },
    ],
  },
  {
    id: 20315,
    code: 'tayvuc',
    isMega: true,
    sizeLabel: '320×320 Đại Lục',
    aliases: ['15', '20315', 'tayvuc', 'laulan', 'tayvuclaulan', 'sachau'],
    name: 'Tây Vực Lâu Lan Sa Châu',
    sect: 0,
    sectLabel: 'Đại Lục Sa Mạc Ốc Đảo 320×320 (87.985 Ô Mở · 82 Quái)',
    minRecLv: 162,
    recLevel: '160–200 (CS 1–4)',
    expTag: 'Đại Lục X4.8 EXP',
    theme: 'Cổng Vòm Đá Đỏ Lâu Lan · Cồn Cát Vàng & Hồ Ốc Đảo Ngọc Bích',
    shrineTitle: 'Lâu Lan Trấn Sa Hoàng Kim Đao',
    monsters: [
      { cfgId: 931501, name: 'Lâu Lan Hoàng Sa Thiết Kỵ', model: 10030, level: 170, maxHp: 46000, exp: 135000, copper: 15000, zhenqi: 260, count: 26 },
      { cfgId: 931502, name: 'Ốc Đảo Hồ Đao Thương Khách', model: 10091, level: 190, maxHp: 60000, exp: 175000, copper: 19500, zhenqi: 320, count: 24 },
      { cfgId: 931503, name: 'Tây Vực Cổ Thành Pháp Vương', model: 10026, level: 208, maxHp: 76000, exp: 225000, copper: 24500, zhenqi: 390, count: 18 },
      { cfgId: 931504, name: '【Linh Thú EXP】Ốc Đảo Kim Thử Kho Báu', model: 10079, level: 215, maxHp: 38000, exp: 340000, copper: 38000, zhenqi: 580, locked: 12, count: 8 },
      { cfgId: 931505, name: '【Đại Lục Bá Chủ】Lâu Lan Hoàng Kim Quốc Vương', model: 10130, level: 222, maxHp: 118000, exp: 410000, copper: 48000, zhenqi: 720, locked: 18, count: 6 },
    ],
  },
  {
    id: 20316,
    code: 'tienvuc',
    isMega: true,
    sizeLabel: '320×320 Đại Lục',
    aliases: ['16', '20316', 'tienvuc', 'truongbach', 'thientri', 'tuyetlinh'],
    name: 'Trường Bạch Thiên Trì Tuyết Lĩnh',
    sect: 0,
    sectLabel: 'Đại Lục Hồ Tuyết & Suối Khoáng 320×320 (75.291 Ô Mở · 85 Quái)',
    minRecLv: 266,
    recLevel: '190–200 (CS 4–7)',
    expTag: 'Đại Lục X6.5 EXP',
    theme: 'Hồ Thiên Trì Đỉnh Tuyết · Suối Khoáng Bậc Thang & Nhà Gỗ Ấm Đèn',
    shrineTitle: 'Trường Bạch Thiên Trì Hàn Ngọc Kiếm',
    monsters: [
      { cfgId: 931601, name: 'Trường Bạch Tuyết Lâm Võ Sĩ', model: 10095, level: 225, maxHp: 72000, exp: 280000, copper: 30000, zhenqi: 480, count: 26 },
      { cfgId: 931602, name: 'Thiên Trì Hàn Băng Đạo Nhân', model: 10039, level: 242, maxHp: 90000, exp: 355000, copper: 38000, zhenqi: 580, count: 25 },
      { cfgId: 931603, name: 'Ôn Tuyền Huyền Vũ Linh Thú', model: 10102, level: 256, maxHp: 110000, exp: 435000, copper: 46000, zhenqi: 700, locked: 8, count: 20 },
      { cfgId: 931604, name: '【Linh Thú EXP】Thiên Trì Cửu Sắc Tuyết Kỳ Lân', model: 345, level: 262, maxHp: 54000, exp: 590000, copper: 65000, zhenqi: 960, locked: 18, count: 8 },
      { cfgId: 931605, name: '【Tuyết Đế】Trường Bạch Thiên Trì Sơn Thần', model: 10089, level: 268, maxHp: 162000, exp: 700000, copper: 80000, zhenqi: 1180, locked: 25, count: 6 },
    ],
  },
  {
    id: 20317,
    code: 'chienquoc',
    isMega: true,
    sizeLabel: '320×320 Đại Lục',
    aliases: ['17', '20317', 'chienquoc', 'nhanmon', 'nhanmonquan', 'thaonguyen'],
    name: 'Nhạn Môn Quan Biên Tái Thảo Nguyên',
    sect: 0,
    sectLabel: 'Đại Lục Thảo Nguyên & Trường Thành 320×320 (91.441 Ô Mở · 88 Quái)',
    minRecLv: 282,
    recLevel: '195–200 (CS 5–8)',
    expTag: 'Đại Lục X7.2 EXP',
    theme: 'Vạn Lý Trường Thành · Thảo Nguyên Bát Ngát & Trại Lều Du Mục',
    shrineTitle: 'Nhạn Môn Trấn Biên Hiên Viên Đao',
    monsters: [
      { cfgId: 931701, name: 'Biên Tái Thiết Giáp Kỵ Binh', model: 10096, level: 248, maxHp: 88000, exp: 370000, copper: 40000, zhenqi: 620, count: 28 },
      { cfgId: 931702, name: 'Nhạn Môn Thủ Thành Thần Tướng', model: 77783335, level: 264, maxHp: 108000, exp: 460000, copper: 50000, zhenqi: 760, locked: 8, count: 26 },
      { cfgId: 931703, name: 'Thảo Nguyên Bạch Hổ Chiến Linh', model: 10103, level: 276, maxHp: 132000, exp: 560000, copper: 60000, zhenqi: 900, locked: 12, count: 20 },
      { cfgId: 931704, name: '【Linh Thú EXP】Thảo Nguyên Hoàng Kim Thần Lộc', model: 309, level: 282, maxHp: 64000, exp: 760000, copper: 82000, zhenqi: 1250, locked: 22, count: 8 },
      { cfgId: 931705, name: '【Bá Vương】Nhạn Môn Thiên Hạ Đại Nguyên Soái', model: 10080, level: 286, maxHp: 188000, exp: 890000, copper: 98000, zhenqi: 1480, locked: 30, count: 6 },
    ],
  },
  {
    id: 20318,
    code: 'honghoang',
    isMega: true,
    sizeLabel: '320×320 Đại Lục',
    aliases: ['18', '20318', 'honghoang', 'vanmong', 'cuuchauvanmong', 'tiencanh'],
    name: 'Cửu Châu Vân Mộng Tiên Cảnh',
    sect: 0,
    sectLabel: 'Đại Lục Sơn Thủy Đỉnh Phong 320×320 (86.862 Ô Mở · 92 Quái Tứ Linh Cấp 300)',
    minRecLv: 300,
    recLevel: '195–200 (CS 6–9 Đỉnh Phong)',
    expTag: 'Đỉnh Phong X8.0 EXP',
    theme: 'Thác Đôi Suối Sen Cầu Tre · Rừng Ngân Hạnh Vàng & Đạo Quán Cổ',
    shrineTitle: 'Vân Mộng Cửu Châu Sáng Thế Thần Trụ',
    monsters: [
      { cfgId: 931801, name: 'Vân Mộng Thanh Long Thánh Thú', model: 10119, level: 272, maxHp: 105000, exp: 480000, copper: 52000, zhenqi: 820, locked: 10, count: 26 },
      { cfgId: 931802, name: 'Vân Mộng Bạch Hổ Chiến Thần', model: 10103, level: 282, maxHp: 125000, exp: 590000, copper: 64000, zhenqi: 980, locked: 14, count: 24 },
      { cfgId: 931803, name: 'Ngân Hạnh Chu Tước Viêm Đế', model: 10120, level: 292, maxHp: 148000, exp: 720000, copper: 78000, zhenqi: 1180, locked: 18, count: 24 },
      { cfgId: 931804, name: '【Linh Thú EXP】Vân Mộng Tổ Long Kỳ Lân', model: 351, level: 298, maxHp: 74000, exp: 980000, copper: 108000, zhenqi: 1650, locked: 28, count: 10 },
      { cfgId: 931805, name: '【Thái Cổ Thần Vương】Cửu Châu Vân Mộng Đế Tôn', model: 10102, level: 300, maxHp: 225000, exp: 1200000, copper: 135000, zhenqi: 2100, locked: 38, count: 8 },
    ],
  },
  // --- Phase 12: Tam Giới (Địa Phủ · Thiên Đình · Tu La Giới), Tam Thập Tam Thiên, Cửu Thiên Tinh Hà Vũ Trụ, Thái Cổ Hồng Hoang, Thiên Địa Huyền Hoàng & Hỗn Độn Khai Thiên (20319..20326) ---
  {
    id: 20319,
    code: 'diaphu',
    realmGroup: 'tamgioi',
    realmGroupLabel: 'Tam Giới · Minh Giới',
    sizeLabel: '240×240 Đại Giới',
    aliases: ['19', '20319', 'diaphu', 'uminh', 'hoangtuyen', 'naiha', 'minhgioi'],
    name: 'U Minh Địa Phủ · Hoàng Tuyền',
    sect: 0,
    sectLabel: 'Tam Giới Minh Giới 240×240 · Sông Hoàng Tuyền Cầu Nại Hà & Hoa Bỉ Ngạn',
    minRecLv: 320,
    recLevel: '195–200 (CS 7+ / Phi Thăng 1)',
    expTag: 'Tam Giới X8.5 EXP',
    theme: 'Sông Hoàng Tuyền Cầu Nại Hà · Hoa Bỉ Ngạn Đỏ & Diêm La Minh Điện',
    shrineTitle: 'U Minh Lục Đạo Phán Sinh Tử Kiếm',
    monsters: [
      { cfgId: 931901, name: 'Hoàng Tuyền Hắc Bạch Vô Thường', model: 777784, level: 268, maxHp: 112000, exp: 520000, copper: 58000, zhenqi: 900, locked: 10, count: 16 },
      { cfgId: 931902, name: 'U Minh Ngưu Đầu Mã Diện Tướng', model: 777778, level: 282, maxHp: 134000, exp: 640000, copper: 70000, zhenqi: 1080, locked: 14, count: 15 },
      { cfgId: 931903, name: 'Bỉ Ngạn Vong Xuyên Yêu Linh', model: 10036, level: 294, maxHp: 158000, exp: 780000, copper: 84000, zhenqi: 1280, locked: 18, count: 14 },
      { cfgId: 931904, name: '【Linh Thú EXP】U Minh Đề Thính Thần Thú', model: 349, level: 300, maxHp: 80000, exp: 1100000, copper: 120000, zhenqi: 1850, locked: 30, count: 6 },
      { cfgId: 931905, name: '【Thập Điện Diêm Vương】Tần Quảng Minh Đế', model: 777781, level: 305, maxHp: 245000, exp: 1360000, copper: 150000, zhenqi: 2350, locked: 42, count: 4 },
    ],
  },
  {
    id: 20320,
    code: 'thiendinh',
    realmGroup: 'tamgioi',
    realmGroupLabel: 'Tam Giới · Thiên Giới',
    sizeLabel: '240×240 Đại Giới',
    aliases: ['20', '20320', 'thiendinh', 'namthienmon', 'linhtieu', 'thiengioi', 'daotri'],
    name: 'Nam Thiên Môn · Linh Tiêu Thiên Đình',
    sect: 0,
    sectLabel: 'Tam Giới Thiên Giới 240×240 · Nam Thiên Môn Bàn Đào Viên & Dao Trì',
    minRecLv: 342,
    recLevel: '195–200 (CS 8+ / Phi Thăng 1–2)',
    expTag: 'Tam Giới X9.2 EXP',
    theme: 'Nam Thiên Môn Cầu Bạch Ngọc · Vườn Bàn Đào Tiên & Linh Tiêu Bảo Điện',
    shrineTitle: 'Linh Tiêu Trấn Thiên Hiên Viên Thần Kiếm',
    monsters: [
      { cfgId: 932001, name: 'Nam Thiên Môn Kim Giáp Thiên Binh', model: 10096, level: 288, maxHp: 126000, exp: 610000, copper: 66000, zhenqi: 1020, locked: 12, count: 17 },
      { cfgId: 932002, name: 'Dao Trì Tiên Nga Kiếm Sứ', model: 10024, level: 302, maxHp: 148000, exp: 750000, copper: 80000, zhenqi: 1220, locked: 16, count: 16 },
      { cfgId: 932003, name: 'Linh Tiêu Cự Linh Thần Tướng', model: 10081, level: 315, maxHp: 176000, exp: 910000, copper: 98000, zhenqi: 1460, locked: 20, count: 15 },
      { cfgId: 932004, name: '【Linh Thú EXP】Bàn Đào Thụy Thái Kỳ Lân', model: 345, level: 320, maxHp: 88000, exp: 1280000, copper: 140000, zhenqi: 2100, locked: 34, count: 6 },
      { cfgId: 932005, name: '【Thiên Đình Đế Quân】Linh Tiêu Thánh Hoàng Pháp Ảnh', model: 10031, level: 325, maxHp: 275000, exp: 1580000, copper: 175000, zhenqi: 2700, locked: 48, count: 4 },
    ],
  },
  {
    id: 20321,
    code: 'tulagioi',
    isMega: true,
    realmGroup: 'tamgioi',
    realmGroupLabel: 'Tam Giới · Tu La Ma Giới',
    sizeLabel: '320×320 Đại Giới',
    aliases: ['21', '20321', 'tulagioi', 'tula', 'magioi', 'huyethai', 'tulahuyethai'],
    name: 'Tu La Huyết Hải · Ma Giới Chiến Trường',
    sect: 0,
    sectLabel: 'Đại Giới Tu La Ma Vực 320×320 · Sông Dung Nham Cốt Long & Thành Hắc Thiết',
    minRecLv: 368,
    recLevel: '198–200 (CS 9 / Phi Thăng 1–3)',
    expTag: 'Tam Giới X10.0 EXP',
    theme: 'Huyết Hải Nghiệp Hỏa · Vòm Xương Cổ Long · Cự Kiếm Trận & Ma Thành Hắc Thiết',
    shrineTitle: 'Tu La Phá Giới Nghiệp Hỏa Ma Đao',
    monsters: [
      { cfgId: 932101, name: 'Tu La Huyết Giáp Chiến Ma', model: 77783335, level: 308, maxHp: 142000, exp: 720000, copper: 78000, zhenqi: 1200, locked: 14, count: 28 },
      { cfgId: 932102, name: 'La Sát Dạ Xoa Cuồng Đao Vương', model: 10010, level: 322, maxHp: 168000, exp: 880000, copper: 95000, zhenqi: 1440, locked: 18, count: 26 },
      { cfgId: 932103, name: 'Nghiệp Hỏa Hồng Liên Pháp Tôn', model: 10026, level: 335, maxHp: 198000, exp: 1080000, copper: 115000, zhenqi: 1750, locked: 24, count: 24 },
      { cfgId: 932104, name: '【Linh Thú EXP】Huyết Hải Nghiệp Hỏa Huyết Báo', model: 341, level: 340, maxHp: 96000, exp: 1520000, copper: 165000, zhenqi: 2500, locked: 38, count: 10 },
      { cfgId: 932105, name: '【Ma Tôn Tam Giới】A Tu La Thủy Tổ Ma Hoàng', model: 777781, level: 345, maxHp: 315000, exp: 1880000, copper: 205000, zhenqi: 3150, locked: 54, count: 8 },
    ],
  },
  {
    id: 20322,
    code: 'tamthaptamthien',
    isMega: true,
    realmGroup: 'vutru',
    realmGroupLabel: 'Tam Thập Tam Thiên',
    sizeLabel: '320×320 Chư Thiên',
    aliases: ['22', '20322', 'tamthaptamthien', '33thien', 'dausuat', 'tutieucung', 'chuthien'],
    name: 'Tam Thập Tam Thiên · Đâu Suất Tử Tiêu',
    sect: 0,
    sectLabel: 'Chư Thiên 33 Tầng Trời 320×320 · Đâu Suất Đan Lô & Tử Tiêu Đạo Cung',
    minRecLv: 398,
    recLevel: '200 (Phi Thăng 2–4)',
    expTag: 'Chư Thiên X11.5 EXP',
    theme: '33 Tầng Đảo Ngọc Treo Mây · Lò Bát Quái Đâu Suất & Tử Tiêu Đạo Cung',
    shrineTitle: 'Tam Thập Tam Thiên Thái Thượng Đạo Kiếm',
    monsters: [
      { cfgId: 932201, name: 'Đâu Suất Kim Đan Hộ Lô Tiên Đồng', model: 10039, level: 328, maxHp: 162000, exp: 860000, copper: 92000, zhenqi: 1420, locked: 16, count: 28 },
      { cfgId: 932202, name: 'Tam Thập Tam Thiên Hộ Đạo Chân Tiên', model: 10009, level: 342, maxHp: 192000, exp: 1060000, copper: 112000, zhenqi: 1720, locked: 22, count: 26 },
      { cfgId: 932203, name: 'Tử Tiêu Thần Lôi Thiên Tôn', model: 10035, level: 356, maxHp: 228000, exp: 1290000, copper: 138000, zhenqi: 2080, locked: 28, count: 26 },
      { cfgId: 932204, name: '【Linh Thú EXP】Tử Khí Đông Lai Bản Mệnh Thanh Ngưu', model: 349, level: 360, maxHp: 110000, exp: 1820000, copper: 195000, zhenqi: 2950, locked: 45, count: 10 },
      { cfgId: 932205, name: '【Chưởng Giáo Chư Thiên】Tử Tiêu Huyền Đô Đạo Tổ', model: 10005, level: 365, maxHp: 365000, exp: 2250000, copper: 245000, zhenqi: 3750, locked: 65, count: 8 },
    ],
  },
  {
    id: 20323,
    code: 'tinhha',
    isMega: true,
    realmGroup: 'vutru',
    realmGroupLabel: 'Vũ Trụ Tinh Hà',
    sizeLabel: '320×320 Đại Vũ Trụ',
    aliases: ['23', '20323', 'tinhha', 'vutru', 'cuuthientinhha', 'tinhdau', 'nganha'],
    name: 'Cửu Thiên Tinh Hà · Vũ Trụ Tinh Đấu',
    sect: 0,
    sectLabel: 'Đại Vũ Trụ Tinh Hà 320×320 · Cầu Ngân Hà · Hỗn Thiên Nghi & Bắc Đẩu Đài',
    minRecLv: 432,
    recLevel: '200 (Phi Thăng 3–5)',
    expTag: 'Vũ Trụ X13.0 EXP',
    theme: 'Dải Ngân Hà Tinh Lộ · Di Tích Hỗn Thiên Nghi · Thiên Thạch Tinh Vân & Bắc Đẩu Đài',
    shrineTitle: 'Chu Thiên Tinh Đấu Trấn Vũ Trụ Kiếm',
    monsters: [
      { cfgId: 932301, name: 'Chu Thiên Tinh Thần Khôi Lỗi Vệ', model: 10033, level: 352, maxHp: 188000, exp: 1050000, copper: 112000, zhenqi: 1700, locked: 20, count: 30 },
      { cfgId: 932302, name: 'Ngân Hà Phi Tinh Kiếm Tiên', model: 777787, level: 368, maxHp: 224000, exp: 1280000, copper: 136000, zhenqi: 2050, locked: 26, count: 28 },
      { cfgId: 932303, name: 'Thái Dương Kim Ô Viêm Thần', model: 10120, level: 382, maxHp: 265000, exp: 1560000, copper: 168000, zhenqi: 2480, locked: 34, count: 24 },
      { cfgId: 932304, name: '【Linh Thú EXP】Tinh Hà Cửu Tiêu Thần Lộc', model: 309, level: 386, maxHp: 126000, exp: 2200000, copper: 235000, zhenqi: 3500, locked: 54, count: 10 },
      { cfgId: 932305, name: '【Tinh Không Chúa Tể】Chu Thiên Tinh Đấu Đại Đế', model: 10089, level: 390, maxHp: 420000, exp: 2750000, copper: 295000, zhenqi: 4400, locked: 78, count: 8 },
    ],
  },
  {
    id: 20324,
    code: 'batchuson',
    isMega: true,
    realmGroup: 'honghoang',
    realmGroupLabel: 'Thái Cổ Hồng Hoang',
    sizeLabel: '360×360 Siêu Đại Lục',
    aliases: ['24', '20324', 'batchuson', 'thaicohonghoang', 'thaico', 'vutoc', 'yeudinh'],
    name: 'Thái Cổ Hồng Hoang · Bất Chu Sơn',
    sect: 0,
    sectLabel: 'Siêu Đại Lục 360×360 (9000×9000px · 129.600 Ô) · Trụ Trời Bất Chu & Thần Thụ Phù Tang',
    minRecLv: 468,
    recLevel: '200 (Phi Thăng 4–6)',
    expTag: 'Hồng Hoang X15.0 EXP',
    theme: 'Trụ Trời Bất Chu Sơn · Thần Thụ Phù Tang · Cầu Xương Tổ Long & Bộ Lạc Vu Yêu',
    shrineTitle: 'Bất Chu Sơn Chống Trời Hồng Hoang Thần Trụ',
    monsters: [
      { cfgId: 932401, name: 'Hồng Hoang Vu Tộc Cự Thần Binh', model: 310, level: 382, maxHp: 225000, exp: 1320000, copper: 142000, zhenqi: 2150, locked: 24, count: 34 },
      { cfgId: 932402, name: 'Thái Cổ Yêu Đình Bạch Hổ Đại Thánh', model: 10103, level: 398, maxHp: 268000, exp: 1620000, copper: 172000, zhenqi: 2600, locked: 32, count: 32 },
      { cfgId: 932403, name: 'Bất Chu Sơn Cộng Công Thần Thú', model: 10023, level: 412, maxHp: 315000, exp: 1980000, copper: 210000, zhenqi: 3150, locked: 40, count: 28 },
      { cfgId: 932404, name: '【Linh Thú EXP】Phù Tang Kim Ô Thánh Cầm', model: 10120, level: 420, maxHp: 148000, exp: 2800000, copper: 295000, zhenqi: 4400, locked: 65, count: 12 },
      { cfgId: 932405, name: '【Hồng Hoang Bá Chủ】Thái Cổ Đông Hoàng Thái Nhất', model: 10130, level: 425, maxHp: 510000, exp: 3450000, copper: 365000, zhenqi: 5500, locked: 92, count: 8 },
    ],
  },
  {
    id: 20325,
    code: 'thiendia',
    isMega: true,
    realmGroup: 'honghoang',
    realmGroupLabel: 'Thiên Địa Huyền Hoàng',
    sizeLabel: '320×320 Thiên Địa',
    aliases: ['25', '20325', 'thiendia', 'huyenhoang', 'thiendiahuyenhoang', 'luonggioi', 'cankhon'],
    name: 'Thiên Địa Huyền Hoàng · Càn Khôn Giới',
    sect: 0,
    sectLabel: 'Đại Lục Thiên Địa 320×320 · Thác Huyền Hoàng Mẫu Khí & Càn Khôn Lưỡng Giới Sơn',
    minRecLv: 504,
    recLevel: '200 (Phi Thăng 5–6)',
    expTag: 'Thiên Địa X17.5 EXP',
    theme: 'Thác Huyền Hoàng Mẫu Khí Từ Chín Tầng Trời · Lưỡng Giới Âm Dương & Cầu Đá Thái Sơ',
    shrineTitle: 'Thiên Địa Huyền Hoàng Càn Khôn Định Giới Kiếm',
    monsters: [
      { cfgId: 932501, name: 'Huyền Hoàng Mẫu Khí Thần Giáp Vệ', model: 10095, level: 412, maxHp: 265000, exp: 1650000, copper: 175000, zhenqi: 2650, locked: 28, count: 30 },
      { cfgId: 932502, name: 'Thiên Địa Càn Khôn Trấn Giới Tướng', model: 10080, level: 430, maxHp: 318000, exp: 2020000, copper: 215000, zhenqi: 3250, locked: 36, count: 28 },
      { cfgId: 932503, name: 'Âm Dương Tạo Hóa Huyền Vũ Vương', model: 10102, level: 446, maxHp: 375000, exp: 2450000, copper: 260000, zhenqi: 3900, locked: 46, count: 26 },
      { cfgId: 932504, name: '【Linh Thú EXP】Thiên Địa Huyền Hoàng Thụy Kỳ Lân', model: 345, level: 455, maxHp: 175000, exp: 3450000, copper: 360000, zhenqi: 5400, locked: 78, count: 12 },
      { cfgId: 932505, name: '【Thiên Địa Chí Tôn】Huyền Hoàng Vạn Vật Thánh Hoàng', model: 311, level: 460, maxHp: 620000, exp: 4250000, copper: 450000, zhenqi: 6800, locked: 110, count: 8 },
    ],
  },
  {
    id: 20326,
    code: 'khaitien',
    isMega: true,
    realmGroup: 'honghoang',
    realmGroupLabel: 'Hỗn Độn Khai Thiên',
    sizeLabel: '360×360 Siêu Vũ Trụ',
    aliases: ['26', '20326', 'khaitien', 'hondon', 'banco', 'sangthe', 'hondonkhaitien'],
    name: 'Hỗn Độn Khai Thiên · Bàn Cổ Thánh Vực',
    sect: 0,
    sectLabel: 'Siêu Vũ Trụ Đỉnh Phong 360×360 (9000×9000px · 120 Thần Ma Cấp 450–500)',
    minRecLv: 540,
    recLevel: '200 (Phi Thăng 6 Đỉnh Phong)',
    expTag: 'Khai Thiên X20.0 EXP',
    theme: 'Khai Thiên Thần Phủ Bàn Cổ · Hỗn Độn Thanh Liên 36 Cánh & Đại Đạo Tinh Vân',
    shrineTitle: 'Bàn Cổ Khai Thiên Lập Địa Sáng Thế Thần Phủ',
    monsters: [
      { cfgId: 932601, name: 'Hỗn Độn Khai Thiên Tổ Long Thần Vệ', model: 10119, level: 450, maxHp: 320000, exp: 2150000, copper: 225000, zhenqi: 3400, locked: 35, count: 34 },
      { cfgId: 932602, name: 'Tam Thiên Đại Đạo Sát Phạt Ma Thần', model: 10103, level: 468, maxHp: 385000, exp: 2650000, copper: 280000, zhenqi: 4200, locked: 45, count: 34 },
      { cfgId: 932603, name: 'Tạo Hóa Thanh Liên Chu Tước Đế Quân', model: 10120, level: 485, maxHp: 455000, exp: 3250000, copper: 340000, zhenqi: 5100, locked: 58, count: 30 },
      { cfgId: 932604, name: '【Linh Thú EXP】Hỗn Độn Sáng Thế Hồng Mông Kỳ Lân', model: 351, level: 495, maxHp: 210000, exp: 4600000, copper: 480000, zhenqi: 7200, locked: 96, count: 12 },
      { cfgId: 932605, name: '【Sáng Thế Thần Đế】Bàn Cổ Khai Thiên Đạo Tổ', model: 10130, level: 500, maxHp: 780000, exp: 5800000, copper: 600000, zhenqi: 9200, locked: 145, isBoss: true, count: 10 },
    ],
  },
  {
    id: 20327,
    code: 'kiemmo',
    isMega: true,
    isSecretRealm: true,
    realmGroup: 'vutru',
    realmGroupLabel: 'Bí Cảnh Kiếm Đạo',
    sizeLabel: '320×320 Bí Cảnh',
    aliases: ['27', '20327', 'kiemmo', 'docco', 'kiemmodocco', 'cuukiem', 'doccocuukiem'],
    name: 'Kiếm Mộ Độc Cô · Tuyệt Đỉnh Kiếm Trủng',
    sect: 0,
    sectLabel: 'Bí Cảnh Kiếm Đạo 320×320 · Kiếm Trủng Trọng Kiếm · Hoa Sơn Đỉnh & Thần Điêu Cốc',
    minRecLv: 418,
    recLevel: '200 (Phi Thăng 2–5)',
    expTag: 'Kiếm Mộ X14.5 EXP',
    theme: 'Kiếm Trủng Tử Vi · Huyền Thiết Trọng Kiếm · Mộc Kiếm Vô Phong & Tổng Quyết Thức',
    shrineTitle: 'Độc Cô Cầu Bại Huyền Thiết Trọng Kiếm',
    monsters: [
      { cfgId: 932701, name: 'Kiếm Mộ Hộ Trủng Kiếm Linh', model: 10024, level: 268, maxHp: 172000, exp: 1120000, copper: 118000, zhenqi: 1850, locked: 22, count: 28 },
      { cfgId: 932702, name: 'Tử Vi Huyền Thiết Trọng Kiếm Vệ', model: 10033, level: 312, maxHp: 218000, exp: 1420000, copper: 148000, zhenqi: 2280, locked: 28, count: 26 },
      { cfgId: 932703, name: 'Phá Khí Thức Vô Ảnh Kiếm Tôn', model: 777787, level: 356, maxHp: 268000, exp: 1780000, copper: 185000, zhenqi: 2760, locked: 36, count: 24 },
      { cfgId: 932704, name: '【Linh Thú EXP】Thái Cổ Thần Điêu Kiếm Bằng', model: 10120, level: 382, maxHp: 132000, exp: 2480000, copper: 260000, zhenqi: 3850, locked: 58, count: 12 },
      { cfgId: 932705, name: '【Kiếm Ma Trấn Mộ】Độc Cô Cầu Bại Pháp Ảnh', model: 10005, level: 395, maxHp: 460000, exp: 3150000, copper: 325000, zhenqi: 4950, locked: 88, isBoss: true, count: 8 },
    ],
  },
  {
    id: 20328,
    code: 'longmach',
    isMega: true,
    isSecretRealm: true,
    realmGroup: 'honghoang',
    realmGroupLabel: 'Bí Cảnh Long Mạch',
    sizeLabel: '320×320 Long Mạch',
    aliases: ['28', '20328', 'longmach', 'cuuulongmach', 'cuuu', 'tolong', 'diamach'],
    name: 'Cửu U Long Mạch · Tổ Long Địa Cung',
    sect: 0,
    sectLabel: 'Bí Cảnh Tổ Long 320×320 · Hàn Ngọc Cổ Mộ · Luận Kiếm Long Đài & Bích Nguyệt Hàn Đàm',
    minRecLv: 522,
    recLevel: '200 (Phi Thăng 5–6)',
    expTag: 'Long Mạch X19.0 EXP',
    theme: 'Chín Mạch Tổ Long Hội Tụ · Hàn Ngọc Cổ Mộ · Long Đài Chư Thiên & Hàn Đàm Hóa Long',
    shrineTitle: 'Cửu U Trấn Thế Tổ Long Thần Trụ',
    monsters: [
      { cfgId: 932801, name: 'Cửu U Huyền Minh Long Giáp Vệ', model: 10095, level: 398, maxHp: 278000, exp: 1850000, copper: 195000, zhenqi: 2950, locked: 32, count: 30 },
      { cfgId: 932802, name: 'Địa Mạch Nghịch Lân Cuồng Long Tướng', model: 10119, level: 438, maxHp: 338000, exp: 2320000, copper: 245000, zhenqi: 3650, locked: 42, count: 28 },
      { cfgId: 932803, name: 'Thái Âm Hàn Uyên Chúc Long Vương', model: 10102, level: 474, maxHp: 412000, exp: 2880000, copper: 305000, zhenqi: 4600, locked: 54, count: 26 },
      { cfgId: 932804, name: '【Linh Thú EXP】Cửu U Tổ Long Thụy Thánh Lân', model: 351, level: 492, maxHp: 198000, exp: 4250000, copper: 445000, zhenqi: 6800, locked: 92, count: 12 },
      { cfgId: 932805, name: '【Trấn Mạch Thần Đế】Cửu U Tổ Long Đế Quân', model: 10130, level: 500, maxHp: 760000, exp: 5600000, copper: 580000, zhenqi: 8900, locked: 140, isBoss: true, count: 8 },
    ],
  },
]);

const SANCTUARY_DESTINATIONS = Object.freeze([
  ...EXTRA_MAP_SPECS,
  {
    id: 20026,
    code: 'toanchan',
    aliases: ['29', '20026', 'toanchan', 'trungduong', 'trungduongcung'],
    name: 'Trùng Dương Cung-Điện',
    sect: 2,
    sectLabel: 'Thánh Địa Toàn Chân (Nam)',
    recLevel: '60–160',
    expTag: 'Thánh Địa Cổ Điển',
    theme: 'Thái Cực Đạo Cung · Chung Nam Đỉnh',
  },
  {
    id: 20014,
    code: 'como',
    aliases: ['30', '20014', 'como', 'hoatuminh'],
    name: 'Cổ Mộ',
    sect: 3,
    sectLabel: 'Thánh Địa Cổ Mộ (Nữ)',
    recLevel: '50–150',
    expTag: 'Thánh Địa Cổ Điển',
    theme: 'U Lâm Đom Đóm · Ngọc Nữ Tâm Kinh',
  },
  {
    id: 20009,
    code: 'daohoa',
    aliases: ['31', '20009', 'daohoa', 'daohoadao'],
    name: 'Đào Hoa',
    sect: 4,
    sectLabel: 'Thánh Địa Đào Hoa Đảo (Nữ)',
    recLevel: '60–150',
    expTag: 'Thánh Địa Cổ Điển',
    theme: 'Mưa Hoa Đào · Bích Hải Triều Sinh',
  },
  {
    id: 20002,
    code: 'tuongduong',
    aliases: ['32', '20002', 'tuongduong', 'kinhthanh', 'td'],
    name: 'Tương Dương',
    sect: 0,
    sectLabel: 'Kinh Thành Giao Thương Trung Tâm',
    recLevel: '1–200',
    expTag: 'Trung Tâm Kinh Thành',
    theme: 'Kinh Thành Phồn Hoa',
  },
]);

const specByScene = new Map(EXTRA_MAP_SPECS.map((s) => [s.id, s]));
const sceneDocCache = new Map();

function getExtraSceneDoc(sceneId) {
  if (sceneDocCache.has(sceneId)) return sceneDocCache.get(sceneId);
  const p = path.join(EXTRA_SCENE_DIR, `${sceneId}.json`);
  const doc = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null;
  sceneDocCache.set(sceneId, doc);
  return doc;
}

function walkNear(grid, tx, ty) {
  const cx = Math.max(4, Math.min(grid.w - 5, Math.round(tx)));
  const cy = Math.max(4, Math.min(grid.h - 5, Math.round(ty)));
  if (!grid.solid(cx, cy)) return { x: cx, y: cy };
  for (let r = 1; r <= 28; r++) {
    for (let dx = -r; dx <= r; dx++) {
      for (let dy = -r; dy <= r; dy++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const nx = cx + dx, ny = cy + dy;
        if (nx >= 4 && ny >= 4 && nx < grid.w - 4 && ny < grid.h - 4 && !grid.solid(nx, ny)) {
          return { x: nx, y: ny };
        }
      }
    }
  }
  return null;
}

function candidateWalkableTiles(sceneId, grid) {
  const doc = getExtraSceneDoc(sceneId);
  const anchors = [...(doc?.npcs || []), ...(doc?.trans || [])];
  const cx = Math.floor(grid.w / 2), cy = Math.floor(grid.h / 2);
  const stride = grid.w >= 300 ? 5 : 3;
  const candidates = [];
  for (let y = 8; y < grid.h - 8; y += stride) {
    for (let x = 8; x < grid.w - 8; x += stride) {
      if (grid.solid(x, y)) continue;
      if (Math.hypot(x - cx, y - cy) < 8) continue;
      if (anchors.some((a) => Math.max(Math.abs(a.x - x), Math.abs(a.y - y)) < 5)) continue;
      candidates.push({ x, y });
    }
  }
  return candidates;
}

function spawns(sceneId, grid, rewardFn = (r) => r) {
  const spec = specByScene.get(sceneId);
  if (!spec || !grid) return [];
  const candidates = candidateWalkableTiles(sceneId, grid);
  if (!candidates.length) return [];

  const out = [];
  const totalNeeded = spec.monsters.reduce((s, m) => s + m.count, 0);
  const step = Math.max(1, Math.floor(candidates.length / Math.max(1, totalNeeded)));
  let idx = 0;
  const apexTier = spec.monsters[spec.monsters.length - 1];
  const guardTier = spec.monsters[Math.max(0, spec.monsters.length - 3)] || spec.monsters[0];
  for (const m of spec.monsters) {
    for (let c = 0; c < m.count; c++) {
      const pt = candidates[(idx * step + c * 7) % candidates.length];
      idx++;
      if (!pt) continue;
      // Mỗi bản đồ mở rộng 20301..20328 có 1 BOSS Hộ Vực trấn cảnh (c === 0 của bậc thủ lĩnh cao nhất trên bản đồ)
      const isDomainBoss = m === apexTier && c === 0;
      const cleanTitle = String(m.name || '').replace(/^【[^】]+】\s*/, '');
      const displayName = isDomainBoss ? `【BOSS Hộ Vực】${cleanTitle}` : m.name;
      out.push(
        rewardFn({
          id: 10000000 + sceneId * 1000 + out.length,
          cfgId: m.cfgId,
          name: displayName,
          model: m.model,
          level: m.level,
          maxHp: isDomainBoss ? Math.round(m.maxHp * 2.4) : m.maxHp,
          exp: isDomainBoss ? Math.round(m.exp * 2.0) : m.exp,
          copper: isDomainBoss ? Math.round(m.copper * 2.0) : m.copper,
          zhenqiBonus: isDomainBoss ? Math.round((m.zhenqi || 0) * 2.4) : (m.zhenqi || 0),
          lockedBonus: isDomainBoss ? Math.round((m.locked || 0) * 2 + 10) : (m.locked || 0),
          isBoss: Boolean(m.isBoss || isDomainBoss),
          domainBoss: isDomainBoss,
          domainScene: isDomainBoss ? sceneId : 0,
          guardTemplate: isDomainBoss
            ? { cfgId: guardTier.cfgId, name: guardTier.name, model: guardTier.model, level: guardTier.level }
            : undefined,
          respawnMs: sceneId <= 20310 ? 2200 : (m.isBoss || isDomainBoss ? 8000 : 2200),
          extraMap: true,
          x: pt.x,
          y: pt.y,
          direction: (out.length * 3) % 8,
          placement: 'extra-scene-walkable',
        }),
      );
    }
  }
  return out;
}

// Decorative in-world visual monuments (Thần Kiếm Trấn Cảnh & Long Phụng Chiến Kỳ) around hubs & portals.
function decorations(sceneId, grid) {
  const spec = specByScene.get(sceneId);
  if (!spec || !grid) return [];
  const doc = getExtraSceneDoc(sceneId);
  const cx = doc?.npcs?.[0]?.x ?? Math.floor(grid.w / 2);
  const cy = doc?.npcs?.[0]?.y ?? Math.floor(grid.h / 2);
  const rawList = [
    { x: cx - 5, y: cy - 4, name: `✦ ${spec.shrineTitle} (Đông)`, model: 4778 },
    { x: cx + 5, y: cy - 4, name: `✦ ${spec.shrineTitle} (Tây)`, model: 4777 },
    { x: cx, y: cy - 6, name: `💧 ${TERRAIN_SPRING_TITLES[sceneId] || 'Linh Tuyền Cổ Mạch'}`, model: 10056 },
  ];
  if (spec.isMega || grid.w >= 240) {
    const mx = Math.floor(grid.w / 2);
    const my = Math.floor(grid.h / 2);
    const q1x = Math.round(grid.w * 0.26);
    const q2x = Math.round(grid.w * 0.74);
    const q1y = Math.round(grid.h * 0.24);
    const q2y = Math.round(grid.h * 0.74);
    rawList.push(
      { x: mx, y: my - 8, name: `🌳 Thần Thụ Trấn Giới · ${spec.name}`, model: 777835031 },
      { x: mx - 8, y: my - 4, name: '⚜️ Đại Tượng Thần Đế Trấn Giới', model: 77783386 },
      { x: mx + 8, y: my - 4, name: '⚜️ Đại Tượng Thánh Nữ Trấn Giới', model: 77783385 },
      { x: mx, y: my + 8, name: '🗡️ Khai Thiên Thần Binh Trấn Giới', model: 10062 },
      { x: q1x, y: q1y, name: '⚑ Thánh Kỳ Trấn Phương Tây Bắc', model: 10052 },
      { x: q2x, y: q1y, name: '⚑ Thánh Kỳ Trấn Phương Đông Bắc', model: 10053 },
      { x: q1x, y: q2y, name: '⚑ Thánh Kỳ Trấn Phương Tây Nam', model: 10054 },
      { x: q2x, y: q2y, name: '⚑ Thánh Kỳ Trấn Phương Đông Nam', model: 10055 },
    );
  }
  const bannerModels = [10056, 10057, 10058, 10059];
  (doc?.trans || []).slice(0, 5).forEach((tr, idx) => {
    rawList.push({
      x: tr.x + (idx % 2 === 0 ? 2 : -2),
      y: tr.y - 2,
      name: `⚑ Linh Trụ Truyền Tống → ${tr.targetName}`,
      model: bannerModels[idx % bannerModels.length],
    });
  });
  const out = [];
  rawList.forEach((item, i) => {
    const pt = walkNear(grid, item.x, item.y);
    if (!pt) return;
    const id = 74_000_000 + (sceneId - 20300) * 100 + i + 1;
    out.push({
      id,
      scene: sceneId,
      place: sceneId,
      x: pt.x,
      y: pt.y,
      decorative: true,
      write: (w) =>
        w
          .u32(id)
          .u8(3)
          .str(item.name)
          .i32(0)
          .i32(item.model)
          .u8(0)
          .u16(200)
          .i16(pt.x)
          .i16(pt.y)
          .u8(0)
          .i32(9999999)
          .i32(9999999)
          .u8(0)
          .u8(0)
          .u16(0),
    });
  });
  return out;
}

// Smart leveling advisor for `/lencap`: chooses the highest-efficiency expansion map for the player's level & reincarnation!
function recommendTrainingMap(role, gridLookup = null) {
  const lv = Math.max(1, role?.level || 1);
  const reinc = Math.max(0, role?.reincarnation || 0);
  const asc = Math.max(0, role?.ascension || 0);
  const effLv = lv + reinc * 16 + asc * 38;
  const ordered = [...EXTRA_MAP_SPECS].sort((a, b) => a.minRecLv - b.minRecLv || a.id - b.id);
  let picked = ordered[0];
  for (const sp of ordered) {
    if (effLv >= sp.minRecLv - 15) picked = sp;
  }
  const avgExp = Math.round(
    picked.monsters.reduce((s, m) => s + m.exp * m.count, 0) /
      Math.max(1, picked.monsters.reduce((s, m) => s + m.count, 0)),
  );
  const need = requiredExp(Math.min(199, lv));
  const overMult = picked.monsters[0].level > lv
    ? 1 + Math.min(1.0, (picked.monsters[0].level - lv) * 0.015)
    : 1;
  const effExpPerMob = Math.round(avgExp * overMult);
  const killsForLevel = Math.max(1, Math.ceil(need / Math.max(1, effExpPerMob)));

  let trainSpot = null;
  const grid = typeof gridLookup === 'function' ? gridLookup(picked.id) : null;
  if (grid) {
    const cands = candidateWalkableTiles(picked.id, grid);
    if (cands.length) trainSpot = cands[Math.floor(cands.length * 0.35)];
  }
  return {
    spec: picked,
    avgExp: effExpPerMob,
    killsForLevel,
    trainSpot,
  };
}

function normalizeQuery(raw) {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function resolveDestination(raw) {
  const q = normalizeQuery(raw);
  if (!q) return null;
  return (
    SANCTUARY_DESTINATIONS.find((d) => d.aliases.includes(q)) ||
    SANCTUARY_DESTINATIONS.find((d) => normalizeQuery(d.name).includes(q)) ||
    null
  );
}

function describeMaps(currentSceneId) {
  const lines = [
    '🌌 【28 Bản Đồ Mở Rộng & Bí Cảnh: Nhân Giới · Tam Giới · 33 Thiên · Vũ Trụ · Hồng Hoang · Kiếm Mộ · Long Mạch (Quái Cấp 95–500, X2.5–X20.0 EXP)】:',
  ];
  SANCTUARY_DESTINATIONS.forEach((d, idx) => {
    const here = d.id === currentSceneId ? ' ★ [Đang đứng]' : '';
    const tag = d.isSecretRealm
      ? `🗡️ ${d.sizeLabel || 'BÍ CẢNH'}`
      : d.realmGroup === 'honghoang'
        ? `🪐 ${d.sizeLabel || 'HỒNG HOANG'}`
        : d.realmGroup === 'vutru'
          ? `🌌 ${d.sizeLabel || 'VŨ TRỤ 33 THIÊN'}`
          : d.realmGroup === 'tamgioi'
            ? `☯️ ${d.sizeLabel || 'TAM GIỚI'}`
            : d.isMega
              ? '🌍 ĐẠI LỤC 320×320'
              : d.id >= 20306
                ? '⚡ ĐỈNH PHONG'
                : d.id >= 20301
                  ? '🔥 MAP MỚI'
                  : '🏯 Thánh Địa';
    lines.push(`  ${idx + 1}. [${tag}] ${d.name} (#${d.id} · Cấp ${d.recLevel} · ${d.expTag}) — ${d.theme}${here}`);
  });
  lines.push('👉 Gõ /bando <1..32 | kiemmo | longmach | tên_map> để bay miễn phí, bấm phím M mở Đại Bản Đồ 5 Cõi, /phithang để độ kiếp Tam Giới, hoặc /lencap bay!');
  return lines;
}

// Bảng rơi đặc thù của 2 bí cảnh Kiếm Mộ Độc Cô (20327) & Cửu U Long Mạch (20328):
// rơi trực tiếp Hỗn Nguyên Đơn (1231), Bí Tịch Độc Cô Cửu Kiếm Thượng/Hạ (9494/9495),
// Nguyên liệu cao cấp (9298), Mảnh Thần Thiết / Lệnh Bài Võ Lâm (912101/912103) và Thần Binh Hồng Hoang 6 phái!
const SECRET_REALM_DIVINE_BY_SECT = Object.freeze({
  1: [101811, 101911, 101971],
  2: [101821, 101921, 101972],
  3: [101831, 101931, 101973],
  4: [101841, 101941, 101974],
  5: [101851, 101951, 101975],
  6: [101861, 101961, 101976],
});

function rollSecretRealmDrops(role, monster, sceneId = 0, random = Math.random) {
  const sc = Number(sceneId || monster?.entity?.scene || 0);
  if (sc !== 20327 && sc !== 20328) return [];
  const boss = !!(monster?.isBoss || monster?.cfgId === 932705 || monster?.cfgId === 932805);
  const party = Number(role?.party) || 1;
  const divine = SECRET_REALM_DIVINE_BY_SECT[party] || SECRET_REALM_DIVINE_BY_SECT[1];
  const out = [];

  if (sc === 20327) {
    if (boss) {
      out.push({
        itemId: 1231,
        count: 3 + Math.floor(random() * 4),
        quality: 4,
        rare: true,
        category: 'material',
      });
      out.push({
        itemId: random() < 0.5 ? 9494 : 9495,
        count: 8 + Math.floor(random() * 11),
        quality: 5,
        rare: true,
        category: 'material',
      });
      if (random() < 0.55) {
        const pickTier = random() < 0.35 ? 1 : 0;
        out.push({
          itemId: divine[pickTier],
          count: 1,
          quality: 5,
          rare: true,
          category: 'equip',
        });
      } else {
        out.push({
          itemId: 912101,
          count: 2 + Math.floor(random() * 3),
          quality: 4,
          rare: true,
          category: 'material',
        });
      }
    } else if (random() < 0.22) {
      const r = random();
      if (r < 0.55) {
        out.push({ itemId: 1231, count: 1 + Math.floor(random() * 2), quality: 3, rare: false, category: 'material' });
      } else if (r < 0.85) {
        out.push({ itemId: random() < 0.5 ? 9494 : 9495, count: 1 + Math.floor(random() * 3), quality: 4, rare: true, category: 'material' });
      } else {
        out.push({ itemId: 912101, count: 1, quality: 4, rare: true, category: 'material' });
      }
    }
    return out;
  }

  // Scene 20328: Cửu U Long Mạch · Tổ Long Địa Cung (Lv 398–500)
  if (boss) {
    out.push({
      itemId: random() < 0.5 ? 9494 : 9495,
      count: 12 + Math.floor(random() * 14),
      quality: 5,
      rare: true,
      category: 'material',
    });
    out.push({
      itemId: 9298,
      count: 2 + Math.floor(random() * 3),
      quality: 4,
      rare: true,
      category: 'material',
    });
    if (random() < 0.65) {
      const pickTier = random() < 0.45 ? 2 : 1;
      out.push({
        itemId: divine[pickTier],
        count: 1,
        quality: pickTier === 2 ? 6 : 5,
        rare: true,
        category: 'equip',
      });
    } else {
      out.push({
        itemId: 912103,
        count: 1 + Math.floor(random() * 2),
        quality: 5,
        rare: true,
        category: 'material',
      });
    }
  } else if (random() < 0.25) {
    const r = random();
    if (r < 0.45) {
      out.push({ itemId: 1231, count: 1 + Math.floor(random() * 3), quality: 3, rare: false, category: 'material' });
    } else if (r < 0.78) {
      out.push({ itemId: 9298, count: 1, quality: 4, rare: true, category: 'material' });
    } else {
      out.push({ itemId: 912101, count: 1 + Math.floor(random() * 2), quality: 4, rare: true, category: 'material' });
    }
  }
  return out;
}

// --- Kỳ Ngộ Địa Hình · Kiếm Bia Trấn Phái, Linh Tuyền Cổ & Thử Thách Tâm Ma (20301..20328) ---
const npcMenusCatalog = require('../data/npc-menus.cjs');

const TERRAIN_BUFF_IDS = Object.freeze({
  KIEM_BIA: 90101,
  LINH_TUYEN: 90102,
  TAM_MA_DON_NGO: 90103,
});

const TERRAIN_BUFF_ICONS = Object.freeze({
  [TERRAIN_BUFF_IDS.KIEM_BIA]: 3145,
  [TERRAIN_BUFF_IDS.LINH_TUYEN]: 3149,
  [TERRAIN_BUFF_IDS.TAM_MA_DON_NGO]: 4725,
});

const TERRAIN_COOLDOWN_MS = 5 * 60 * 1000; // 5 phút hồi linh khí mỗi bản đồ mở rộng
const TERRAIN_BUFF_DURATION_MS = 30 * 60 * 1000; // 30 phút duy trì Buff Võ Học
const HEART_DEMON_BUFF_DURATION_MS = 45 * 60 * 1000; // 45 phút duy trì Tâm Ma Đốn Ngộ

const TERRAIN_SPRING_TITLES = Object.freeze({
  20301: 'Ngọc Xà Dưỡng Sinh Tuyền',
  20302: 'Quang Minh Thánh Diễm Tuyền',
  20303: 'Bồ Đề Cam Lộ Tuyền',
  20304: 'Côn Luân Hàn Ngọc Tuyền',
  20305: 'Ngự Uyển Quỳnh Hoa Tuyền',
  20306: 'Âm Dương Tinh Hà Tuyền',
  20307: 'Hàn Ngọc Bích Thủy Tuyền',
  20308: 'Vân Hải Ngọc Lộ Tuyền',
  20309: 'Địa Cung Long Mạch Tuyền',
  20310: 'Vạn Thần Thiên Lộ Tuyền',
  20311: 'Thủy Hương Trà Linh Tuyền',
  20312: 'Bồng Lai Tiên Lộ Tuyền',
  20313: 'Miêu Cương Linh Thảo Tuyền',
  20314: 'Thục Đạo Phong Lâm Tuyền',
  20315: 'Lâu Lan Bích Ngọc Ốc Tuyền',
  20316: 'Trường Bạch Thiên Trì Ôn Tuyền',
  20317: 'Nhạn Môn Khê Lưu Linh Tuyền',
  20318: 'Vân Mộng Song Thác Tiên Tuyền',
  20319: 'Bỉ Ngạn Vong Xuyên Linh Tuyền',
  20320: 'Dao Trì Liên Hoa Tiên Tuyền',
  20321: 'Tu La Huyết Tinh Linh Mạch',
  20322: 'Tử Tiêu Tinh Tuyền Thác Ngọc',
  20323: 'Ngân Hà Tinh Lộ Linh Tuyền',
  20324: 'Phù Tang Hồng Hoang Thánh Tuyền',
  20325: 'Huyền Hoàng Tạo Hóa Linh Tuyền',
  20326: 'Hỗn Độn Thanh Liên Nguyên Tuyền',
  20327: 'Độc Cô Kiếm Cốc Hàn Tuyền',
  20328: 'Cửu U Hóa Long Hàn Đàm',
});

const SECT_NAMES_SHORT = Object.freeze({
  1: 'Thiếu Lâm',
  2: 'Toàn Chân',
  3: 'Cổ Mộ',
  4: 'Đào Hoa',
  5: 'Bạch Đà',
  6: 'Minh Giáo',
});

function terrainTierForScene(sceneId) {
  const id = Number(sceneId) || 20301;
  if (id < 20301 || id > 20399) return 0;
  return Math.max(1, Math.min(28, id - 20300));
}

function getTerrainEncounterSpec(sceneId) {
  const spec = specByScene.get(Number(sceneId));
  if (!spec) return null;
  const tier = terrainTierForScene(spec.id);
  const baseZhenqi = 18_000 + (tier - 1) * 4_200;
  const baseLocked = 60 + (tier - 1) * 14;
  const baseExp = Math.round((spec.monsters?.[0]?.exp || 30_000) * 3.5);
  return {
    sceneId: spec.id,
    sceneName: spec.name,
    tier,
    sect: spec.sect || 0,
    sectName: spec.sect ? SECT_NAMES_SHORT[spec.sect] || '' : '',
    shrineTitle: spec.shrineTitle || `Kiếm Bia Trấn Cảnh #${spec.id}`,
    springTitle: TERRAIN_SPRING_TITLES[spec.id] || `Linh Tuyền Cổ #${spec.id}`,
    baseZhenqi,
    baseLocked,
    baseExp,
    heartDemonZhenqi: Math.round(baseZhenqi * 1.65),
    heartDemonLocked: Math.round(baseLocked * 2.2),
    heartDemonTopup: Math.min(240, 60 + tier * 6),
  };
}

function listSceneEncounterNpcs(sceneDoc) {
  if (!sceneDoc || !Array.isArray(sceneDoc.npcs)) return [];
  const out = [];
  for (const npc of sceneDoc.npcs) {
    const kind = npcMenusCatalog.classifyTerrainNpc(npc, sceneDoc.id);
    if (!kind) continue;
    out.push({
      npcId: npc.id,
      name: npc.name,
      nickname: npc.nickname || '',
      x: npc.x,
      y: npc.y,
      kind, // 'kiembia' | 'linhtuyen'
    });
  }
  return out;
}

function computeEnlightenmentReward(role, sceneId, kind = 'kiembia') {
  const enc = getTerrainEncounterSpec(sceneId);
  if (!enc) return null;
  const party = Number(role?.party) || 1;
  const sectMatch = enc.sect > 0 && enc.sect === party;
  const mult = sectMatch ? 1.35 : 1.0;
  const zhenqi = Math.round(enc.baseZhenqi * (kind === 'linhtuyen' ? 1.15 : 1.0) * mult);
  const locked = Math.round(enc.baseLocked * mult);
  const exp = Math.round(enc.baseExp * mult);
  const buffId = kind === 'linhtuyen' ? TERRAIN_BUFF_IDS.LINH_TUYEN : TERRAIN_BUFF_IDS.KIEM_BIA;
  const buffIcon = TERRAIN_BUFF_ICONS[buffId];
  const buffName =
    kind === 'linhtuyen'
      ? `${sectMatch ? 'Thánh Tuyền Đồng Nguyên' : 'Linh Tuyền Tẩy Tủy'} · ${enc.springTitle}`
      : `${sectMatch ? 'Thánh Địa Kiếm Ý' : 'Kiếm Bia Võ Học'} · ${enc.shrineTitle}`;
  const atkPct = kind === 'kiembia' ? (sectMatch ? 19 : 14) : (sectMatch ? 13 : 10);
  const defPct = kind === 'linhtuyen' ? (sectMatch ? 21 : 16) : (sectMatch ? 12 : 8);
  const hpPct = kind === 'linhtuyen' ? (sectMatch ? 21 : 16) : (sectMatch ? 10 : 6);
  const critFlat = kind === 'kiembia' ? 260 + enc.tier * 18 + (sectMatch ? 140 : 0) : 120 + enc.tier * 10;
  const dodgeFlat = kind === 'linhtuyen' ? 220 + enc.tier * 16 + (sectMatch ? 120 : 0) : 100 + enc.tier * 8;
  const buffDesc = `+${atkPct}% Công, +${defPct}% Thủ, +${hpPct}% Sinh Lực, +${critFlat} Bạo Kích, +${dodgeFlat} Né Tránh (${Math.round(TERRAIN_BUFF_DURATION_MS / 60000)} phút)`;
  return {
    enc,
    kind,
    sectMatch,
    zhenqi,
    locked,
    exp,
    buffId,
    buffIcon,
    buffName,
    buffDesc,
    durationMs: TERRAIN_BUFF_DURATION_MS,
    tier: enc.tier,
    atkPct,
    defPct,
    hpPct,
    critFlat,
    dodgeFlat,
  };
}

function buildHeartDemonBuffSpec(sceneId) {
  const enc = getTerrainEncounterSpec(sceneId) || { tier: 10, sceneName: 'Bí Cảnh Giang Hồ' };
  const tier = Math.max(1, enc.tier || 10);
  const critFlat = 480 + tier * 20;
  const dodgeFlat = 420 + tier * 18;
  return {
    buffId: TERRAIN_BUFF_IDS.TAM_MA_DON_NGO,
    buffIcon: TERRAIN_BUFF_ICONS[TERRAIN_BUFF_IDS.TAM_MA_DON_NGO],
    buffName: `Tâm Ma Đốn Ngộ · ${enc.sceneName}`,
    buffDesc: `+18% Công/Thủ/Sinh Lực, +${critFlat} Bạo Kích, +${dodgeFlat} Né Tránh (45 phút)`,
    durationMs: HEART_DEMON_BUFF_DURATION_MS,
    tier,
    atkPct: 18,
    defPct: 18,
    hpPct: 18,
    critFlat,
    dodgeFlat,
  };
}

function applyTerrainBuffBonuses(role, s, nowMs = Date.now()) {
  const buffs = role?.combat?.buffs;
  if (!buffs || !s) return s;
  let atkPct = 0;
  let defPct = 0;
  let hpPct = 0;
  let critAdd = 0;
  let dodgeAdd = 0;

  const kb = buffs[TERRAIN_BUFF_IDS.KIEM_BIA];
  if (kb && (kb.until || 0) > nowMs) {
    const tier = Math.max(1, Number(kb.tier) || 1);
    const sm = !!kb.sectMatch;
    atkPct += sm ? 0.19 : 0.14;
    defPct += sm ? 0.12 : 0.08;
    hpPct += sm ? 0.10 : 0.06;
    critAdd += 260 + tier * 18 + (sm ? 140 : 0);
    dodgeAdd += 100 + tier * 8;
  }
  const lt = buffs[TERRAIN_BUFF_IDS.LINH_TUYEN];
  if (lt && (lt.until || 0) > nowMs) {
    const tier = Math.max(1, Number(lt.tier) || 1);
    const sm = !!lt.sectMatch;
    atkPct += sm ? 0.13 : 0.10;
    defPct += sm ? 0.21 : 0.16;
    hpPct += sm ? 0.21 : 0.16;
    critAdd += 120 + tier * 10;
    dodgeAdd += 220 + tier * 16 + (sm ? 120 : 0);
  }
  const tm = buffs[TERRAIN_BUFF_IDS.TAM_MA_DON_NGO];
  if (tm && (tm.until || 0) > nowMs) {
    const tier = Math.max(1, Number(tm.tier) || 10);
    atkPct += 0.18;
    defPct += 0.18;
    hpPct += 0.18;
    critAdd += 480 + tier * 20;
    dodgeAdd += 420 + tier * 18;
  }

  if (atkPct > 0) s.atk = Math.floor(s.atk * (1 + atkPct));
  if (defPct > 0) s.def = Math.floor(s.def * (1 + defPct));
  if (hpPct > 0) s.hp = Math.floor(s.hp * (1 + hpPct));
  if (critAdd > 0) s.crit += critAdd;
  if (dodgeAdd > 0) s.dodge += dodgeAdd;
  return s;
}

module.exports = {
  EXTRA_MAP_SPECS,
  SANCTUARY_DESTINATIONS,
  TERRAIN_BUFF_IDS,
  TERRAIN_BUFF_ICONS,
  TERRAIN_COOLDOWN_MS,
  TERRAIN_BUFF_DURATION_MS,
  HEART_DEMON_BUFF_DURATION_MS,
  TERRAIN_SPRING_TITLES,
  spawns,
  decorations,
  recommendTrainingMap,
  resolveDestination,
  describeMaps,
  rollSecretRealmDrops,
  getTerrainEncounterSpec,
  listSceneEncounterNpcs,
  computeEnlightenmentReward,
  buildHeartDemonBuffSpec,
  applyTerrainBuffBonuses,
};
