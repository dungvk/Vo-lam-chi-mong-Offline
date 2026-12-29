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
]);

const SANCTUARY_DESTINATIONS = Object.freeze([
  ...EXTRA_MAP_SPECS,
  {
    id: 20026,
    code: 'toanchan',
    aliases: ['19', '20026', 'toanchan', 'trungduong', 'trungduongcung'],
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
    aliases: ['20', '20014', 'como', 'hoatuminh'],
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
    aliases: ['21', '20009', 'daohoa', 'daohoadao'],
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
    aliases: ['22', '20002', 'tuongduong', 'kinhthanh', 'td'],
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
  for (const m of spec.monsters) {
    for (let c = 0; c < m.count; c++) {
      const pt = candidates[(idx * step + c * 7) % candidates.length];
      idx++;
      if (!pt) continue;
      out.push(
        rewardFn({
          id: 10000000 + sceneId * 1000 + out.length,
          cfgId: m.cfgId,
          name: m.name,
          model: m.model,
          level: m.level,
          maxHp: m.maxHp,
          exp: m.exp,
          copper: m.copper,
          zhenqiBonus: m.zhenqi || 0,
          lockedBonus: m.locked || 0,
          respawnMs: 2200,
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
  ];
  if (spec.isMega || grid.w >= 300) {
    rawList.push(
      { x: 160, y: 152, name: `🌳 Thần Thụ Hoàng Kim · ${spec.name}`, model: 777835031 },
      { x: 152, y: 156, name: '⚜️ Đại Tượng Võ Đế Trấn Châu', model: 77783386 },
      { x: 168, y: 156, name: '⚜️ Đại Tượng Tiên Nữ Trấn Châu', model: 77783385 },
      { x: 160, y: 168, name: '🗡️ Du Long Thần Đao Trấn Giới', model: 10062 },
      { x: 84, y: 76, name: '⚑ Hoàng Kim Đại Kỳ Tây Bắc Châu', model: 10052 },
      { x: 236, y: 76, name: '⚑ Hoàng Kim Đại Kỳ Đông Bắc Châu', model: 10053 },
      { x: 84, y: 236, name: '⚑ Hoàng Kim Đại Kỳ Tây Nam Châu', model: 10054 },
      { x: 236, y: 236, name: '⚑ Hoàng Kim Đại Kỳ Đông Nam Châu', model: 10055 },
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
  const effLv = lv + reinc * 16;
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
    '🗺️ 【18 Bản Đồ Mở Rộng & 4 Đại Lục Khổng Lồ 320×320 (Quái Cấp 95–300, X2.5–X8.0 EXP)】:',
  ];
  SANCTUARY_DESTINATIONS.forEach((d, idx) => {
    const here = d.id === currentSceneId ? ' ★ [Đang đứng]' : '';
    const tag = d.isMega
      ? '🌍 ĐẠI LỤC 320×320'
      : d.id >= 20306
        ? '⚡ ĐỈNH PHONG'
        : d.id >= 20301
          ? '🔥 MAP MỚI'
          : '☯️ Thánh Địa';
    lines.push(`  ${idx + 1}. [${tag}] ${d.name} (#${d.id} · Cấp ${d.recLevel} · ${d.expTag}) — ${d.theme}${here}`);
  });
  lines.push('👉 Gõ /bando <1..22 | tên_map> để bay ngay, bấm phím M mở Đại Bản Đồ Thế Giới, hoặc /lencap bay để tới bãi quái lên cấp nhanh nhất!');
  return lines;
}

module.exports = {
  EXTRA_MAP_SPECS,
  SANCTUARY_DESTINATIONS,
  spawns,
  decorations,
  recommendTrainingMap,
  resolveDestination,
  describeMaps,
};
