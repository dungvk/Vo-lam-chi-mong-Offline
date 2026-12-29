# VLCM-Offline

Server tự dựng cho client H5 **Mộng Chí Tôn**. Client web gốc được giữ nguyên, còn backend Node.js viết lại mọi thứ game cần từ server: cổng đăng nhập, HTTP API, phục vụ file tĩnh/CDN, giao thức WebSocket nhị phân và gameplay.

## Chạy nhanh

Không cần cài gì trước, kể cả Node.js. Script tự lo hết rồi mở trình duyệt vào game.

### Bước 1: Tải mã nguồn (chỉ làm một lần)

```bash
git clone https://github.com/zhaduchanhzz/Vo-lam-chi-mong-Offline.git
cd Vo-lam-chi-mong-Offline
```

Hai lệnh này chạy được trên Windows (PowerShell, CMD), Linux và macOS. Không có git thì tải ZIP từ GitHub (**Code → Download ZIP**), giải nén rồi mở thư mục vừa giải nén.

### Bước 2: Chạy game (mỗi lần chơi)

Trong thư mục mã nguồn:

**Windows** (PowerShell hoặc CMD):

```powershell
.\run.bat
```

Hoặc bấm đúp vào file `run.bat`.

**Linux / macOS:**

```bash
./run.sh
```

Lần sau chơi tiếp chỉ cần làm bước 2.

Khi server lên, màn hình in ra:

```
[vlcm] Đăng ký:   http://localhost:3100/dang-ky/
[vlcm] Đăng nhập: http://localhost:3100/
[vlcm] Nạp VIP:   http://localhost:3100/nap-tien/  (Cổng Nạp VNG Pay miễn phí)
[vlcm] Quản trị:  http://localhost:3100/admin/  (không cần mã trên máy này)
[vlcm] Nhấn Ctrl+C để dừng.
```

| Địa chỉ | Dùng để |
|---|---|
| `http://localhost:3100/dang-ky/` | Đăng ký tài khoản (tên 4–32 ký tự `a-z 0-9 _`, mật khẩu từ 6 ký tự) |
| `http://localhost:3100/` | Đăng nhập, chọn server rồi vào game |
| `http://localhost:3100/nap-tien/` | Cổng Nạp VNG Pay Offline miễn phí 100%: nạp TPoint, mở đặc quyền VIP 1–12, kích hoạt **Thẻ Tuần** (7 ngày) & **Thẻ Tháng** (30 ngày) nhận lương hằng ngày qua Thư |
| `http://localhost:3100/admin/` | Trung tâm quản trị máy chủ: chỉ số, đổi tự do giữa **6 môn phái Nam/Nữ (Thiếu Lâm, Toàn Chân, Minh Giáo, Cổ Mộ, Đào Hoa, Bạch Đà)** tự chuyển đổi kỹ năng & trang bị phái, **Lò Rèn Trang Bị trực quan** (+15 sao, thiên sinh, thăng cấp, khảm 5 đá quý Loại 1–7 & Cấp 10, 5 dòng tẩy luyện), **Quản trị Chuyển Sinh 9 tầng · Nhục Thân 8 cảnh giới · 40 Bộ Đồ Cổ · Tủ Ngoại Trang & Linh Châu 360°**, thú cưỡi, kinh mạch, công pháp, Hộ Thân Phù, Bế Quan, Yến Tiệc, danh hiệu, thành tựu, nhiệm vụ, bang hội, điều khiển Quần Hùng Clone AI, Sự kiện VNG, Cửa hàng VIP/Trân phẩm và **Sao lưu & Khôi phục Snapshot JSON** 1-click |

Dừng server bằng **Ctrl+C**. Lần chạy sau dùng lại đúng lệnh `run.bat` / `./run.sh`, nhân vật vẫn còn.

### Script làm những gì

1. **Node.js:** dùng Node.js có sẵn nếu từ bản 20 trở lên. Nếu không có, tải Node.js 24.x mới nhất từ nodejs.org vào `.runtime/`, kiểm tra SHA-256 rồi dùng. Không cần quyền admin và không đổi gì trên hệ thống.
2. **Thư viện:** chạy `npm ci` ở lần đầu, và chỉ chạy lại khi `package-lock.json` thay đổi.
3. **Dữ liệu:** lưu nhân vật vào `.local/state.json`. Không dùng MySQL hay Redis và không đụng tới `server/storage/state.json` trong repo. Không cần cấu hình database, Redis hay nginx.
4. **Trình duyệt:** tự mở khi server đã sẵn sàng.
5. **Admin:** bật trang `/admin/` không cần mã (`ADMIN_LOCAL=1`). Trang chỉ nhận truy cập từ chính máy này. Chi tiết ở [Admin panel](mongchiton-runtime/README.md#admin-panel).

Bản client trong repo đã có đủ file đồ hoạ (khoảng 680 MB: bản đồ, nhân vật, hiệu ứng, nhạc, giao diện). Lần chạy đầu chỉ cần internet để tải Node.js và các gói npm; sau đó game chạy hoàn toàn offline. Thêm `-Offline` / `--offline` nếu muốn chắc chắn server không bao giờ gọi ra CDN gốc.

### Tuỳ chọn

Thêm vào sau lệnh chạy, ví dụ `.\run.bat -Port 3200 -OpenLogin` hoặc `./run.sh --port 3200 --open-login`.

| Windows | Linux / macOS | Tác dụng |
|---|---|---|
| `-Port 3200` | `--port 3200` | Chạy ở cổng khác (khi cổng 3100 đã bị dùng) |
| `-OpenLogin` | `--open-login` | Bỏ qua tài khoản: vào thẳng `/choi/`, gõ tên bất kỳ là chơi |
| `-NoBrowser` | `--no-browser` | Không tự mở trình duyệt |
| `-Reset` | `--reset` | Xoá dữ liệu game local rồi chạy lại từ đầu |
| `-Test` | `--test` | Chạy bộ test thay vì chạy server |
| `-PortableNode` | `--portable-node` | Dùng Node.js tải về kể cả khi máy đã có Node.js |
| `-Offline` | `--offline` | Không tải gì từ CDN gốc; file thiếu trả 404 (`OFFLINE=1`) |

### Gặp lỗi

- **`Cổng 3100 đang bị chiếm`:** cổng đang bị chương trình khác dùng, có thể là một server cũ chưa tắt. Tắt nó đi, hoặc chạy với `-Port 3200` / `--port 3200`.
- **`./run.sh: Permission denied`:** chạy `bash run.sh`, hoặc `chmod +x run.sh` một lần.
- **Linux báo `Cần curl hoặc wget để tải Node.js`:** máy chưa có Node.js và cũng không có công cụ để tải. Cài một trong hai, ví dụ `sudo apt install curl`.
- **Muốn làm lại từ đầu:** xoá thư mục `.local/` (dữ liệu game) và `.runtime/` (Node.js tải về). Cả hai đã nằm trong `.gitignore`.

## Gameplay đã có

- Di chuyển (server kiểm tra va chạm từng bước), nhiều người cùng thấy nhau, cổng dịch chuyển, chat.
- Đánh quái với kỹ năng và buff/debuff, AI quái, chết và hồi sinh, lên cấp tới 200, treo máy.
- **PK** theo chế độ Hòa bình / Tổ đội / Bang hội / Toàn thể, chỉ ở bản đồ cho phép PK; danh sách kẻ thù.
- **Quái rơi đồ** xuống đất: bảo vệ 30 giây cho người hạ quái và tổ đội, tự nhặt theo cấu hình treo máy.
- **Giao dịch** giữa người chơi, **thư** (Phi Cáp Truyền Thư), **quầy bày bán** và chợ.
- **PK nâng cao:** báo thù, ám sát, tỷ võ 1v1, bùa bang mở PK, chế độ PK khoá theo map; độc trừ máu theo thời gian cả trên người chơi.
- **16 phó bản** riêng cho từng người hoặc tổ đội: Thiên Quan 13 tầng, 12 phó bản boss, Doanh Trại 20 tầng, Mê Cung 16 tầng, Tàng Kinh Các 10 tầng. Tầng thiếu dữ liệu quái được lấp bằng quái thật mượn từ tầng trước (đánh dấu local); cổng chỉ mở khi diệt hết quái. Vào qua NPC Truyền Tống ở Tương Dương; có bảng boss thế giới.
- **Nhiệm vụ:** trọn bộ **507 nhiệm vụ gốc** của nhà phát hành (bảng chính thức) — 438 nhiệm vụ gắn quái sinh ngoài field, 69 nhiệm vụ còn lại nhắm quái elite/phó bản được sinh riêng khi nhận nhiệm vụ (model/HP thật, chỉ vị trí là local) nên **cả 507 đều hoàn thành được**. Kèm 28 nhiệm vụ chính + 6 nhiệm vụ hằng ngày tự viết (`source: "local"`).
- **Thành tựu & danh hiệu:** hệ Thành tựu 5 nhóm (đăng nhập/online, hướng dẫn, cấp & tu luyện, nâng cấp trang bị/thú, PvP) — cộng điểm thành tựu, trao danh hiệu và vật phẩm thưởng; dùng chung bảng với hệ danh hiệu trên đầu.
- **Công pháp** đủ 3 tab (Độc Cô Cửu Kiếm, Dịch Cân Kinh, Giáng Long Thập Bát Chưởng); **Binh khí** (Ám khí, Cung, Ống Tiêu); **Hộ Phù**, **Yến tiệc**, **Bùa May Mắn**.
- **Rèn trang bị, Hợp Đá Quý & Ghép Đồ chuyên sâu:** cường hóa (+15), tẩy luyện, thiên sinh, thăng cấp, **Hợp thành đá quý Loại 1–7 & khảm ngọc tới Cấp 10 (`C709/C710/C712`, Ngọc Tỉ Thuần `9119`)**, **Ghép trang bị tiến bậc kế thừa sao/ngọc bằng Tinh Phù (`C713`)**, **Ghép Mảnh Bí Kíp · Mũi Tên · Hộp Kinh Nghiệm Loại 1–5 (`C2202–2204`)**, đục lỗ Thần Khí (`C2200/C2201`), đúc Trang Bị Cam Truyền Thuyết (`C1360/C1361`) và **Thẻ Thuộc Tính Cực Đại (`1228`, `C2205/C2206`)** — mọi chỉ số cộng thật vào chiến đấu.
- **Chơi một mình & Quần hùng Clone AI:** lên tới 600 nhân vật AI Clone trên 50 bản đồ (gồm cả **26 bản đồ mở rộng: Giang Hồ, Tam Giới, Tam Thập Tam Thiên, Vũ Trụ Tinh Hà, Thái Cổ Hồng Hoang & Hỗn Độn Khai Thiên `20301..20326`**) với 10 hoạt động (luyện công, bày sạp chợ, ngồi thiền, song tu, khinh công, tỷ võ 1v1, săn BOSS Hoàng Kim, cưỡi thú, chạy nhiệm vụ), tự động khoác **Hào Quang Bản Mệnh 6 Môn Phái**, phản hồi chat tiếng Việt ngữ cảnh, lập tổ đội trợ chiến (khi Clone đồng đội kết liễu quái hoặc BOSS Hoàng Kim, đội trưởng người chơi vẫn nhận trọn EXP, vật phẩm rơi và rương BOSS).
- **Hệ thống End-game & Cày cuốc mới:**
  - **26 Bản Đồ Mở Rộng (Tam Giới · Tam Thập Tam Thiên · Vũ Trụ Tinh Hà · Thái Cổ Hồng Hoang · Thiên Địa Khai Thiên `20301..20326`, tới Siêu Vũ Trụ `360×360` = `9000×9000 px`), Phi Thăng 6 Tầng (`/phithang`) & Đại Bản Đồ 5 Cõi (`Phím M`):**
    - Khai mở trọn bộ **26 bản đồ thế giới mở mới** chạy offline 100% (`185` cảnh toàn máy chủ, 0-404 với `OFFLINE=1`), gồm **8 Cõi Thần Thoại & Vũ Trụ Tiên Hiệp 2.5D mới (`20319..20326`)**: **U Minh Địa Phủ · Hoàng Tuyền** (`20319`, `240×240`, sông Hoàng Tuyền, cầu Nại Hà & hoa Bỉ Ngạn), **Nam Thiên Môn · Linh Tiêu Thiên Đình** (`20320`, `240×240`, đảo mây cầu Bạch Ngọc, vườn Bàn Đào & hồ Dao Trì), **Tu La Huyết Hải · Ma Giới Chiến Trường** (`20321`, `320×320`, sông dung nham, vòm xương Cổ Long & ma thành Hắc Thiết), **Tam Thập Tam Thiên · Đâu Suất Tử Tiêu** (`20322`, `320×320`, 33 tầng đảo ngọc treo tinh hà, lò Bát Quái Đâu Suất & Tử Tiêu Cung), **Cửu Thiên Tinh Hà · Vũ Trụ Tinh Đấu** (`20323`, `320×320`, cầu Ngân Hà ánh sao giữa tinh vân vũ trụ, Hỗn Thiên Nghi & Bắc Đẩu Đài), **Thái Cổ Hồng Hoang · Bất Chu Sơn** (`20324`, **Siêu Đại Lục `360×360` = `9000×9000 px`, gấp >5 lần bản đồ thường**, trụ trời Bất Chu, thần thụ Phù Tang & cầu xương Tổ Long), **Thiên Địa Huyền Hoàng · Càn Khôn Giới** (`20325`, `320×320`, thác Huyền Hoàng Mẫu Khí & lưỡng giới Âm Dương) và **Hỗn Độn Khai Thiên · Bàn Cổ Thánh Vực** (`20326`, **Siêu Vũ Trụ `360×360` = `2.025` tile**, Khai Thiên Thần Phủ & Hỗn Độn Thanh Liên 36 cánh, 120 Thần Ma **Cấp 450–500**, **X20.0 EXP**); cùng 8 bản đồ Giang Hồ & Đại Lục `20311..20318` và `20301..20310`.
    - **Lục Trùng Phi Thăng Tam Giới & Hồng Hoang (`/phithang [ok|xem|bay]`):** mở khóa 6 tầng Độ Kiếp Phi Thăng (*Địa Tiên Minh Giới → Thiên Tiên Linh Tiêu → Đại La Kim Tiên → Chu Thiên Tinh Đế → Hồng Hoang Thánh Nhân → Hỗn Độn Khai Thiên Đạo Tổ*) **không reset cấp độ**, cộng thẳng tới **+110.000 Công · +80.000 Thủ · +2.200.000 HP** và **X1.15–X2.50 EXP vĩnh viễn**, kèm 2 sự kiện vũ trụ mới (**Tam Giới Phong Thần X3.5 EXP** & **Hồng Hoang Vũ Trụ Khai Thiên X4.0 EXP**).
    - **Đại Bản Đồ 5 Cõi (`Phím M` · 43 Điểm Đến), Tầm Nhìn Camera Góc Rộng (`62%–112%`) & Nâng Cấp Engine Bản Đồ:** tích hợp thanh lọc **5 Cõi Cảnh Giới** (`✨ Toàn Vũ Trụ (43) | 🏯 Nhân Giới | ☯️ Tam Giới | 🌌 33 Thiên & Vũ Trụ | 🪐 Hồng Hoang & Thiên Địa`) với nền Tinh Vân Vũ Trụ và dịch chuyển miễn phí tự đóng bản đồ; nâng cấp cắt tile `.mappak` liền mạch `WrapMode.TileFlipXY`, giữ cache WebGL2 `640` tile chống nháy nền, thuật toán tìm đường **A* Octile** bán kính rộng cho bản đồ `360×360` và 3 hiệu ứng thời tiết 60fps mới (**🌌 Tinh Vân Sao Băng**, **🪐 Hồng Hoang Huyền Hoàng**, **🏮 Linh Hồn Bỉ Ngạn**).
    - **Đồ Họa Bản Đồ Mới, 6 Môn Phái & Sự Kiện Pháo Hoa 60fps:** khi bước vào mỗi bản đồ mới sẽ mở **Bức Trướng Thủy Mặc Nhập Cảnh**, kích hoạt **Viền Khí Quyển Động (`#vl-map-atmo`)**, chế độ **Shader WebGL2 GPU `🗺️ Theo Map` / `☯️ Theo Phái`** và 10 hệ thời tiết 60fps riêng (**⚡ Cửu Thiên Thần Lôi**, **⚔️ Kiếm Khí Tuyệt Đỉnh**, **🐉 Sương Rồng Bích Thủy**, **☯️ Tinh Hà Bát Quái**, **🎆 Pháo Hoa & Đèn Trời Khổng Minh**, **🐍 Độc Vụ Linh Xà**, **🔥 Thánh Hỏa Lưu Tinh**, **🪷 Phật Quang Kim Liên**); kèm **7 Trận Pháp Hào Quang Bản Mệnh 6 Phái** (`/haoquang`) và 3 sự kiện thế giới mới (**Lục Phái Tranh Hùng**, **Tây Vực Phong Vân X2 EXP**, **Cửu Thiên Luyện Đạo X2.5 EXP**).
  - **Mở Rộng 6 Đại Môn Phái Nam & Nữ — Bạch Đà (`party 5`, Nữ · Linh Phiến) & Minh Giáo (`party 6`, Nam · Thánh Hỏa Loan Đao):** mở khóa toàn diện từ màn hình Tạo Nhân Vật (bố cục đối xứng *Tam Phái Nam* & *Tam Phái Nữ*), bộ 6 tuyệt kỹ trấn phái mới (`Linh Xà Phiến Pháp`, `Huyễn Độc Xuyên Tâm`, `Vạn Xà Phệ Hồn` và `Thánh Hỏa Đao Pháp`, `Liệt Hỏa Trảm`, `Quang Minh Thánh Hỏa Trận`), trọn bộ 78 trang bị cấp 1–120 + bí kíp + ngoại trang Chí Tôn VIP, hệ thống **Đổi Môn Phái 6 Phái & Chuyển Hóa Trang Bị Phái** (`C3020–3026`, `/doiphai [1..6|bachda|minhgiao]`, thẻ **☯️ Đổi 6 Phái** trên HUD) tự động kế thừa cấp kỹ năng và sao/ngọc trang bị đang mặc, cùng Quần Hùng Clone AI 6 phái trên khắp 24 bản đồ.
  - **Rèn Luyện Nhục Thân 8 Cảnh Giới (`C740/C745` → `S750/S757`, `/luyenthe`):** khai mở hoàn chỉnh thẻ đồ họa chòm sao **Rèn luyện** chính chủ trong cửa sổ Nhân Vật (từ *Nhục Thể Phàm Thai* đến *Bất Hoại Kim Thân*), săn quái thu thập 8 dược liệu rèn thể (`Nhung Hươu` → `Hạt Đơn`, `30501..30508`) và dùng `Bồ Đề Đơn` / `Bồ Đề Đơn thần kỳ` đột phá, tăng thẳng 10 dòng thuộc tính & tốc chạy vào chiến đấu.
  - **Sưu Tầm Đồ Cổ 40 Bộ (`C1100` → `S1101/S1102`, `/doco`):** khai mở bảng đồ họa **Thu thập đồ cổ** tại NPC Trần Mặc (Tương Dương) hoặc mở 1-chạm từ mọi nơi, săn quái nhặt hơn 200 cổ vật (`shouji.json`), nộp theo giai đoạn nhận **10–60 Điểm Tiềm Năng vĩnh viễn** mỗi bộ.
  - **Shader WebGL2 GLSL ES 3.00 GPU, Cột Sáng Lên Cấp (`S117`), Mưa Hoa Hồng & Tủ Ngoại Trang Trực Quan:** nâng trần render WebGL2 lên **3x DPR** kèm **Fragment Shader `u_grade` chạy trực tiếp trên GPU** (4 chế độ *Nguyên Bản / Kiếm Hiệp HD / Hoàng Kim Bloom / Ánh Trăng* không qua CSS filter nên không làm nhòe sprite), tự phát hiệu ứng **Cột Sáng Chân Long `eid2475` + rung chấn camera (`S117 ShakeScene`)** mỗi khi lên cấp hoặc đột phá cảnh giới, mở **Tủ Ngoại Trang Trực Quan 4 Tab** (Cẩm Y, Thần Binh, Cung Tiêu, 1–3 Linh Châu Hộ Thể xoay 360° `look 41..43`) và **Bão Mưa Hoa Hồng 60fps** toàn màn hình khi tặng/nhận hoa.
  - **Tặng Hoa Hồng Kết Giao (`C399` → `S413`, `/tanghoa`), Khóa Rương An Toàn & Đổi Tên Nhân Vật Trực Tiếp (`C2240–2245` → `S2260–2262`, `/doiten`):** tặng Hoa Hồng (`1201–1206`) tăng Độ Thân Mật (`S410`), thông báo mưa hoa toàn máy chủ (Clone AI tự đáp lễ thân thiện); thiết lập mã PIN khóa bảo vệ hành trang và đổi tên nhân vật cập nhật trực tiếp trên đầu cho mọi người chơi xung quanh mà không cần thoát game.
  - **Cửu Chuyển Luân Hồi (`/chuyensinh`):** 9 tầng Chuyển Sinh sau cấp 160–200, tái sinh về cấp 60 vẫn mặc tự do trang bị cấp 200, tự kích hoạt Linh Châu Hộ Thể xoay 360° quanh người, cộng dồn chỉ số Kim Thân vĩnh viễn vào chiến đấu, nhận TPoint Khóa, điểm Mốc Nạp VNG, Danh Hiệu và nghi lễ Cấm Vệ Quân Tương Dương quỳ nghênh.
  - **Truy Nã Ác Tặc 10 Vòng/Ngày (`/truyna`, `/truyna tp`, `/truyna doi`):** tự động giao mục tiêu quái theo cấp, truyền tống miễn phí tới bãi săn, thưởng nóng từng vòng và Đại Lễ Bao ở vòng 5 & 10.
  - **Lôi Đài Thí Luyện Sinh Tử (`/thiluyen`):** vượt 10 đợt tinh anh & Ma Đầu leo thang trong không gian riêng với bảng HUD Phó Bản gốc (`S675`), hồi phục qua mỗi đợt và lưu kỷ lục đột phá.
  - **Thưởng Mốc Liên Trảm (`50 / 100 / 200 / 350 / 500 / 1000`):** thưởng nóng EXP, Đồng, Chân Khí, TP Khóa và vinh danh toàn máy chủ từ mốc 200 combo; kèm **Treo máy Thông Minh** (tự mua thuốc `/automua`, tự thu hồi đồ trắng `/autodon`, tự bỏ qua quái kẹt tường).
- **Hệ thống lệnh Chat nhanh trong game:** gõ trực tiếp ở khung chat:
  - Người chơi: `/help`, `/lencap [bay]`, `/phithang [ok|xem|bay]`, `/bando [1..30|khaitien|thiendia|batchuson|tinhha|tamthaptamthien|tulagioi|thiendinh|diaphu|vanmong]`, `/haoquang [phai|1..6|tat]`, `/sukien [tp]`, `/doiphai [1..6|bachda|minhgiao]`, `/ngoaitrang [ao|vk|lung|chau|ngau|macdinh]`, `/tanghoa <tên> [sl]`, `/doiten <tên_mới>`, `/luyenthe`, `/doco [nop|npc]`, `/tanthu`, `/chuyensinh`, `/truyna [tp|doi]`, `/thiluyen [roi|top]`, `/maxskill`, `/automua`, `/autodon`, `/tyvo [tên]`, `/chapnhan`, `/tuchoi`, `/boss`, `/vip`, `/code <mã>`, `/unstuck`, `/donetui`.
  - GM / Localhost: `/gm`, `/nap <tp>`, `/item <id|tên> [sl]`, `/level <1..200>`, `/tp <id|tên_map> [x] [y]`, `/x2 [phút]`, `/clone <sl|gather|off>`, `/summonboss [sl]`.
- **Chuỗi sự kiện VNG & Cổng Nạp Offline:** Nạp Tích Lũy, Tích Tiêu, Đua Top (ưu tiên xếp hạng công bằng cho người chơi thật), Trân Phẩm Giờ Vàng, Sóc Báu & Thiên Chùy, Túi Như Ý Bát Quái, Thích Khách Mật Lệnh, Nồi Bánh Chưng Tết, Sự kiện Biến đổi Bản đồ & BOSS Hoàng Kim liên tục.
- **Lời thoại quái** trên mọi map (`server/data/mobtalk-extra.json` chỉnh được).
- **Bản H5 mới `29ee050459b0`:** thêm 15 bản đồ và 7 chức năng (Hiệu ứng bay, Đổi phái, Hồn Hoàn, Lục Long, Thiên Phú, Bàn Quay, Vạn Bảo) — đều không đổi giao thức, client đang dùng vẫn là `7c1bebf98598`.
- Mọi chức năng từng khoá sau nhiệm vụ (Ám khí, Công pháp, ...) đều đã mở; chỉ còn giới hạn theo cấp.
- Túi đồ, trang bị (hiện cung/tiêu lên lưng), cửa hàng, mall, thú cưỡi, kinh mạch, bang hội, tổ đội, bạn bè, xếp hạng, danh hiệu, ngồi thiền, khinh công, liên trảm, Đan Điền, Cảnh giới, Hoa Sơn Luận Kiếm, kết hôn, danh vọng, Đồ Đằng.

Còn thiếu (cần bảng dữ liệu của server gốc, không có trong client): mã hình cho phần lớn trang bị và thú cưỡi, bảng rơi đồ và cân bằng kỹ năng gốc. Danh mục 4.526 vật phẩm/trang bị và trọn bộ 507 nhiệm vụ đã có (dữ liệu nhà phát hành). Phần tự đặt đều ghi rõ là local.

## Cấu trúc repo

Toàn bộ mã nằm trong [`mongchiton-runtime/`](mongchiton-runtime/):

| Đường dẫn | Nội dung |
|---|---|
| [`server/`](mongchiton-runtime/server/) | Backend Node.js (CommonJS, không cần build): HTTP + WebSocket, gameplay, đăng nhập, lưu trữ, test |
| [`client/`](mongchiton-runtime/client/) | Client web gốc và file CDN, phục vụ nguyên trạng (không sửa) |
| [`resolved-data/`](mongchiton-runtime/resolved-data/) | Dữ liệu thế giới lấy từ game gốc: bản đồ, địa hình, quái, điểm xuất hiện, nhiệm vụ, cửa hàng, thú cưỡi |
| [`deploy/`](mongchiton-runtime/deploy/) | Triển khai production: systemd unit, cấu hình MySQL / Redis / nginx, `setup-stack.sh` |
| [`docs/ARCHITECTURE.md`](mongchiton-runtime/docs/ARCHITECTURE.md) | Kiến trúc và vận hành |

`run.bat` / `run.sh` chỉ dùng để chạy trên máy cá nhân. Chúng **không** chạy `deploy/setup-stack.sh` và không cài MySQL, Redis hay nginx. Cách dựng server production có trong [`mongchiton-runtime/README.md`](mongchiton-runtime/README.md#production-stack).

## Chạy thủ công (không dùng script)

Cần Node.js 20 trở lên:

```bash
cd mongchiton-runtime
npm ci
OPEN_LOGIN=1 npm start        # http://127.0.0.1:3100/choi/  (vào bằng tên, không cần tài khoản)
npm test                      # 793 test (node:test)
```

Không có `OPEN_LOGIN=1` thì người chơi đăng ký ở `/dang-ky/` và đăng nhập bằng mật khẩu ở `/`. Khi chạy thủ công như trên, dữ liệu được ghi vào `server/storage/state.json` của repo. Muốn tách riêng thì đặt `STATE_FILE`, giống cách script làm.

## Tài liệu

- [`mongchiton-runtime/README.md`](mongchiton-runtime/README.md): cài đặt, hệ thống production, tài khoản và đăng nhập, trang admin, các script, lưu ý bảo mật, changelog (tiếng Việt).
- [`mongchiton-runtime/docs/ARCHITECTURE.md`](mongchiton-runtime/docs/ARCHITECTURE.md): tầng HTTP, giao thức, mã gói tin, gameplay, lưu trữ.
- [`mongchiton-runtime/server/README.md`](mongchiton-runtime/server/README.md): bố cục server và quy tắc dữ liệu quái.
- [`mongchiton-runtime/CLAUDE.md`](mongchiton-runtime/CLAUDE.md): quy ước khi sửa code (tiếng Anh).

## Ghi chú

- **Repo này công khai.** Repo có chứa khoá tài nguyên của client (`server/config/resources.json`), vì server cần nó lúc đăng nhập. Bản lưu nhân vật trong `server/storage/` không còn được đưa vào git từ 2026-12-04, nhưng các bản cũ vẫn nằm trong lịch sử git. Mật khẩu MySQL/Redis của production chỉ nằm trong `/etc/mongchiton.env` trên server, không có trong git.
- `node_modules/`, `.runtime/`, `.local/`, `mongchiton-runtime.zip`, mọi file trong `server/storage/` và `.claude/worktrees/` không được đưa vào git.
- Đã thử từ máy trắng trên Windows 11 (`run.bat`) và Ubuntu 24.04 chưa cài Node.js (`run.sh`). Trên cả hai: đăng ký → đăng nhập portal → vào game → tạo nhân vật đều chạy và được lưu vào `.local/state.json`.
