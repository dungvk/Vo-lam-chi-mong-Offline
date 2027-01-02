# Lộ Trình Tự Động Nâng Cấp & Vá Lỗi — Võ Lâm Chi Mộng Offline

Tài liệu điều phối cho Automation chạy định kỳ trên repo `C:\Users\ADMIN\Documents\Nghien Cuu\Vo-lam-chi-mong-Offline`.

## Nguyên Tắc Bất Biến (BẮT BUỘC TUÂN THỦ)
1. **Bất biến Client Gốc**: TUYỆT ĐỐI KHÔNG chỉnh sửa, xóa hoặc thêm tệp vào `mongchiton-runtime/client/` hay `mongchiton-runtime/client-readable/`. Mọi nâng cấp client phải đi qua `mongchiton-runtime/server/src/client-patches.cjs` và gói tài nguyên ảo `mongchiton-runtime/server/src/world/virtual-map-assets.cjs` (`worldmap_atlas.wmpak` / `*.mappak`).
2. **Xoay Vòng 3 Trụ Cột**: Mỗi lượt chạy chọn đúng **1 hạng mục `[ ]` sạch**, luân phiên qua 3 nhóm: `[GFX-UPGRADE]` -> `[BUG-FIX]` -> `[GAMEPLAY-VNG]`. Nếu một nhóm còn dưới 2 mục `[ ]`, tự bổ sung thêm 3 mục mới thực tế, có kiểm thử.
3. **Cổng Kiểm Định**: Trước khi commit phải chạy `powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\Invoke-VlcmGate.ps1` đạt `GATE_STATUS=PASS`.

---

## Nhóm 1: `[GFX-UPGRADE]` — Đồ Họa WebGL2, Hiệu Ứng Thời Tiết & Giao Diện Kiếm Hiệp
- [x] Nâng cấp shader WebGL2 GLSL ES 3.00 với 5-tap Contrast-Adaptive Sharpening (CAS), Filmic S-Curve HDR, Hero Torchlight Vignette và hạt thời tiết đa lớp (hoa sen 5 cánh, bông tuyết 6 nhánh, hồn hỏa sao chổi).
- [x] `[GFX-UPGRADE]` Bổ sung chế độ Chu Kỳ Ngày/Đêm Động (Bình Minh · Chính Ngọ · Hoàng Hôn · Nguyệt Dạ) trong `STUDIO_JS` tự động pha màu WebGL2 `u_grade` + đom đóm đêm mượt mà không tụt FPS.
- [x] `[GFX-UPGRADE]` Nâng cấp hiệu ứng thị giác trên HUD khi BOSS Hoàng Kim xuất hiện hoặc người chơi đột phá Cảnh Giới / Phi Thăng (viền kim quang chấn động nhẹ & mưa kim liên 60fps trên `#vl-weather-canvas`).
- [x] `[GFX-UPGRADE]` Chuẩn hóa và nâng cấp thẩm mỹ Cổng Đăng Ký (`/dang-ky/`) và Cổng Nạp VIP (`/nap-tien/`) đồng bộ chất liệu ngọc bích – hoàng kim Võ Lâm VNG, hiển thị `tabular-nums` sắc nét trên cả màn hình PC và 390px.
- [ ] `[GFX-UPGRADE]` Thêm hiệu ứng hào quang chân nhân vật / la bàn hướng mục tiêu tinh gọn trên Minimap Radar lớn (`chunk-YGQD45YV.js` patch) giúp nhìn rõ hướng di chuyển và vị trí BOSS trên đại lục `320×320` / `360×360`.
- [ ] `[GFX-UPGRADE]` Nâng cấp thẩm mỹ Trung Tâm GM Admin (`server/public/admin.html`) đồng bộ chất liệu ngọc bích – hoàng kim Võ Lâm VNG, chuẩn hóa bảng số liệu `tabular-nums` và bố cục đáp ứng mượt từ màn hình PC xuống 390px.
- [ ] `[GFX-UPGRADE]` Bổ sung chế độ Lọc Màu Cảnh Sắc Giang Hồ (Preset Ngọc Bích · Hoàng Kim · Thủy Mặc · Cổ Điển VNG) trong bảng Đồ Họa HD (`STUDIO_JS` / `client-patches.cjs`) điều biến trực tiếp uniform WebGL2 `u_grade` và lưu cấu hình theo người chơi.
- [ ] `[GFX-UPGRADE]` Thêm hiệu ứng hạt Sương Lam Tiên Cảnh & Bụi Sao Hồng Hoang 60fps trên `#vl-weather-canvas` tự động kích hoạt khi tiến vào các bản đồ Tiên Giới / Vũ Trụ / Hồng Hoang (`20315..20326`) và tự nghỉ khi bật `cpu-soft`.

## Nhóm 2: `[BUG-FIX]` — Vá Lỗi Runtime, Tài Nguyên CDN, Va Chạm Bản Đồ & Hiệu Năng
- [x] Vá 6 lỗi hiển thị & tài nguyên: thiếu avatar 6 phái trên Chọn Máy Chủ (`web-face-*.avif/.webp` & `--mk-i-nv-p-*`), đen Minimap ở giao diện hiện đại trên 16 map mới (`m-bd-custom_*.webp`), `scale(Infinity)` ở `m-bando`, đường kẻ vàng debug trên `mega-smallmap`, lệch viền alpha premultiplied trong GLSL và rung viền tile camera lẻ pixel.
- [x] `[BUG-FIX]` Rà soát toàn bộ 26 tệp `mongchiton-runtime/server/data/extra-scenes/20301..20326.json` đảm bảo 100% tọa độ quái (`monsters`), NPC (`npcs`) và cổng dịch chuyển (`trans`) không nằm trên ô vật cản (`solid(x, y) === false`) và viết unit test tự động khóa chặt.
- [x] `[BUG-FIX]` Kiểm toán `mongchiton-runtime/resolved-data/cdn-runtime-misses.json` và log `clientError` trong `app.cjs`; bổ sung gói fallback hợp lệ trong `virtual-map-assets.cjs` cho `res/data/avatar/effect/eid1.tse` để triệt tiêu 100% lỗi 404 hiệu ứng ngoại trang.
- [x] `[BUG-FIX]` Rà soát các chunk giao diện hiện đại (`m-bang-hoi`, `m-to-doi`, `m-hao-huu`, `m-xep-hang`, `m-so-sanh`) đảm bảo không còn bảng tra cứu cứng 4 môn phái gây hiển thị trống tên phái cho nhân vật Bạch Đà (`party=5`) và Minh Giáo (`party=6`).
- [ ] `[BUG-FIX]` Tối ưu bộ nhớ và chu kỳ tick AI của `clone-bots.cjs` + `world-events.cjs` khi chạy liên tục nhiều giờ với 320+ clone, đảm bảo không rò rỉ listener/array và giữ thời gian phản hồi `/admin/api/*` dưới 15ms.
- [ ] `[BUG-FIX]` Kiểm toán toàn bộ vật phẩm trong `vip-mall.json`, `pay-packages.json`, `world-events.json`, `flashshop.json` và bảng rớt thần trang cấp 220–500 đảm bảo 100% mã vật phẩm có định nghĩa hợp lệ và icon `.vres` (`ico_big` / `ico_small`) không bị 404.
- [ ] `[BUG-FIX]` Rà soát và gia cố cơ chế ghi trạng thái `state.json` / snapshot trong `app.cjs` & `checkpoint` đảm bảo ghi nguyên tử (atomic temp-write + rename) và dọn tài nguyên sạch khi dừng máy chủ, tránh hỏng dữ liệu nhân vật hoặc tiến độ sự kiện.
- [ ] `[BUG-FIX]` Kiểm toán toàn bộ gói giao thức mạng S-packet/C-packet cho tổ đội, bang hội, bảng xếp hạng và chuyển phái đảm bảo `party=5..6` và `level` cao (`200..500`) không bị cắt cụt kiểu số nguyên hoặc lọc sót ở phía server.

## Nhóm 3: `[GAMEPLAY-VNG]` — Sự Kiện Chuẩn VNG, BOSS Liên Tục & Quản Trị GM Studio
- [x] `[GAMEPLAY-VNG]` Bổ sung tính năng Xem Trước Quà & Trạng Thái Sự Kiện Trực Tiếp ngay trên bảng GM Admin (`server/public/admin.html`) kèm nút kích hoạt nhanh lễ hội Pháo Hoa & Mưa Hoa toàn máy chủ với phản hồi tức thì.
- [x] `[GAMEPLAY-VNG]` Mở rộng chuỗi Sự Kiện Giang Hồ Biến Động theo khung giờ trên các đại lục `20315..20326` (Thiên Kiếp Bảo Rương & Tinh Hà Thần Thú) với thông báo tọa độ click-bay-ngay từ banner sự kiện.
- [x] `[GAMEPLAY-VNG]` Tinh chỉnh cân bằng sát thương, hiệu ứng buff và tỷ lệ rơi thần trang của 6 môn phái (đặc biệt combo Linh Xà Bạch Đà & Thánh Hỏa Minh Giáo ở cấp 250–500) kèm bộ test regression chiến đấu.
- [ ] `[GAMEPLAY-VNG]` Bổ sung bảng Lịch Sự Kiện Khung Giờ (`10h..23h`) và đồng hồ đếm ngược đợt kế tiếp ngay trong GM Admin (`server/public/admin.html`) kèm nút kích hoạt nhanh các sự kiện Đại Lục `20315..20326`.
- [ ] `[GAMEPLAY-VNG]` Thêm cơ chế Thưởng Tham Gia Lần Đầu & Chuỗi Điểm Danh Chiến Trường khi người chơi hạ gục BOSS Hoàng Kim hoặc mục tiêu Sự Kiện Đại Lục (`world-events.cjs`), gửi quà tự động qua Phi Cáp Truyền Thư kèm test E2E.
- [ ] `[GAMEPLAY-VNG]` Bổ sung tiện ích `/boss tp <số>` và nút bay nhanh tới từng BOSS Hoàng Kim trong bảng Tình Báo BOSS (`chat-commands.cjs`) giúp săn BOSS liên hoàn trên 26 bản đồ mở rộng.
