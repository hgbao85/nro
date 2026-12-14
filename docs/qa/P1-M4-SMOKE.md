KẾT LUẬN SMOKE M4: ĐẠT – 0 Blocker, 0 Major, 2 Minor mới (QA-P1-14 refresh chậm làm mất phiên, QA-P1-15 ô chat cảm ứng khoá joystick sau khi gửi). Demo M4 đạt toàn bộ; NT1-05 đạt (gate xanh 3/3 lượt liên tiếp trên Chromium, Firefox, WebKit); `pnpm test:perf` đạt mọi ngưỡng trên GPU thật; QA-P1-09..13 đã sửa.

# Smoke GĐ1 – mốc M4 (Multiplayer)

| Mục | Giá trị |
|---|---|
| Người kiểm | QA (session "QA – kiểm thử Dragon World") |
| Commit kiểm | `ec89721` (M4: P1-31, P1-33, P1-34, P1-43, P1-45, P1-46, P1-49; A-285..A-353; Q-18..Q-21) |
| Bản checkout | 2 clone sạch: `D:\dw-qa\m4` (kiểm tĩnh, gate, perf) và `D:\dw-qa\m4b` (demo tắt server, refresh chậm) |
| Stack | Docker Compose project `dwqa` (container có sẵn, `docker start`), volume giữ lại |
| Ngày chạy | 2026-12-12 (tĩnh, demo, refresh, tắt server) và 2026-12-14 (UI chạy lại, gate × 3, perf) |
| Phạm vi | ROADMAP mục 5.4 (demo M4); NT1-05 (gate × 3, `pnpm test:perf`); retest QA-P1-09..13; 2 rủi ro Code nêu (refresh chậm, cgu-4); ý kiến Q-18..Q-21 |

## 1. Tóm tắt

- **Kiểm tĩnh:** install, build, typecheck, lint (0 lỗi, 7 cảnh báo), format:check, unit (2 151 test) đều exit 0.
- **Demo M4 (mục 4):** đạt toàn bộ.
  - Hai trình duyệt khác origin thấy nhau; AOI despawn/spawn đúng 1 lần.
  - Chat: 5 tin/10 s, chuẩn hoá đúng, HTML giữ dạng chữ; `LOGGED_IN_ELSEWHERE` và `kicked-dialog` đúng.
  - Mất mạng 5 s thì LINKDEAD rồi resume đúng vị trí; quá grace thì gỡ sau 10,1 s; ngắt chủ động gỡ sau 46 ms.
  - Ctrl+C thật: mã 0, `shutdown.complete`, `kicked SERVER_SHUTDOWN`, vào lại lệch 0 px. `taskkill /F`: lệch 264 px (< 1 chu kỳ lưu).
  - "Về chọn nhân vật": người khác thấy biến mất sau 221 ms.
  - Khung chat hiện HTML dạng chữ; 2 mức âm lượng đổi gain thật, lưu riêng, giữ sau tải lại; đăng xuất từ trong game thu hồi phiên (refresh sau đó 401).
- **NT1-05: ĐẠT (mục 5).** 3 lượt `pnpm test:e2e` liên tiếp xanh: integration 244/244, Playwright 161 đạt + 7 bỏ qua theo A-350, 17–22 phút mỗi lượt, CPU trung bình 74–81 % (chạm 100 %).
- **`pnpm test:perf`: ĐẠT mọi ngưỡng.** 35 số đo, đo trên GPU thật (ANGLE D3D11, Intel UHD). Ví dụ: thấy nhau 12 ms, HUD 45 ms, qua cổng ≤ 717 ms, FPS thấp nhất 59, 0 lần sửa vị trí > 2 px. Biên mỏng ở NT1-23 (d): 29,8/33 px.
- **A-353:** đổi trình duyệt đo sang bản có GPU là hợp lý và không làm số đo mạng đẹp giả tạo; FPS chỉ đại diện GPU tích hợp của máy đo.
- **Retest:** QA-P1-09, 10, 11, 12, 13 đều đã sửa.
- **Rủi ro refresh chậm (QA-P1-14, Minor): tái hiện được.** Phản hồi refresh tới sau 15 s thì lần thử lại bị coi là dùng lại token (D-43) và người chơi mất phiên, kèm thông báo sai "Máy chủ đang gặp sự cố". Log server lúc máy quá tải cho thấy refresh thật có lúc mất 81 s.
- **cgu-4 (QA-P1-15, Minor):** sau khi gửi chat ở chế độ cảm ứng, ô chat giữ focus nên joystick không điều khiển (đi 0 px) cho tới khi người chơi tự đóng chat.
- **Q-18..Q-21:** ý kiến ở mục 9.

## 2. Môi trường

| Thành phần | Giá trị |
|---|---|
| Máy | Windows 11 Home 10.0.26300, Intel i5-10300H (4 nhân, 8 luồng), RAM 15,8 GB, Intel UHD |
| Phần mềm | Node v22.13.0, pnpm 9.15.9, Docker Engine 29.1.3; Playwright Chromium 159, Firefox 159, WebKit 27.2 |
| Stack QA | Postgres `127.0.0.1:15432`, Redis `16379`, Mailpit SMTP `11025` / API `18025` |
| Server/client QA | `:13000` / Vite `:15173` (demo), Vite qua proxy chậm `:15174` → `:13002` → `:13000` (rủi ro refresh) |
| Gate/perf | Playwright `DW_E2E_SERVER_PORT=13001`, `CLIENT_PORT=15180`, DB `dragonworld_test`, Redis `/1` |
| Code dùng | không đụng 3000/5173, 3100/5186; container `dragonworld-*`, `dna-*` không bị đụng. Trong buổi kiểm, session Code chạy `pnpm dev` ở `D:\nro` |

## 3. Kiểm tĩnh (không cần Docker)

| Lệnh | Kết quả |
|---|---|
| `pnpm install --frozen-lockfile` | exit 0 (99 s) |
| `pnpm build` | exit 0 |
| `pnpm typecheck` | exit 0 |
| `pnpm lint` | exit 0: 0 lỗi, 7 cảnh báo ESLint; quét bản quyền 1167 file không có kết quả |
| `pnpm format:check` | exit 0 |
| `pnpm test:unit` | exit 0: shared 479 đạt (1 bỏ qua), server 582 đạt (1 bỏ qua), client 899 đạt, tools 191 đạt |

## 4. Demo M4 (ROADMAP mục 5.4) bằng script QA

Kết quả lấy từ `qa/socket/m4-socket.mjs` (server QA `node dist/main.js`, ngưỡng chat và grace mặc định), `qa/e2e/m4-ui.mjs` (Chromium) và `qa/tools/m4-shutdown.ps1`. Ba lỗi ở lần chạy socket đầu là lỗi của script QA: input trung tính gửi `seq` riêng nên input sau bị `SEQ_INVALID`; đếm tin của người gửi lẫn cả kênh `system`. Đã sửa script và chạy lại hai ca đó.

| Mục demo | Ca | Kết quả đo | Đánh giá |
|---|---|---|---|
| 2 người thấy nhau (socket) | MP-02, MP-03 | B vào sau: A nhận `entity:spawn` của B sau 81 ms kể từ lúc B bắt đầu kết nối; payload chỉ có `eid, kind, name, race, level, appearance, x, y, anim, flags`, không có id tài khoản/nhân vật; không bao giờ nhận spawn của chính mình | ĐẠT |
| 2 trình duyệt `localhost` và `127.0.0.1` (D-06) | MP-02 | Hai context Chromium khác origin thấy nhau 69 ms / 49 ms sau khi vào xong; mỗi mini-map có đúng 1 điểm người khác | ĐẠT |
| AOI (D-09) | MP-04 | B đi tới x 1747 (cách A 1347 px): A nhận đúng 1 despawn. B về x 1505 (cách 1105, trong vùng trễ): chưa spawn lại. B về cách 600 px: đúng 1 spawn. Đi lại 600 ↔ 1100: không spawn/despawn thêm. Vị trí B trong snapshot của A khớp vị trí server của B | ĐẠT |
| Chat bản đồ (D-11, PROTOCOL 5.5, 11.4) | CHAT-01..06 | 6 tin liền: 5 ack ok, tin 6 `RATE_LIMITED` `retryAfterMs` 9961; B nhận đúng 5 tin, `from` do server gắn; người gửi nhận lại tin mình 5 lần. Không có `system:notice` khi bị giới hạn. Chuẩn hoá: `"  <b>xin</b>\u0000\\u200b  chào\r\n\tbạn <img …>  "` → `"<b>xin</b> chào bạn <img src=x onerror=alert(1)>"`. Chỉ khoảng trắng/zero-width → `CHAT_EMPTY`; 201 ký tự → `CHAT_TOO_LONG`; 200 ký tự có dấu → ok; trường thừa `from` → `INVALID_PAYLOAD`; người vào sau không nhận tin cũ | ĐẠT |
| Chat trên UI | CHAT-08, CHAT-02, CTL-05 | Enter focus `chat-input`; gõ "ddddd" trong ô chat thì nhân vật không đi; gửi 6 tin nhanh thì `chat-notice` "Bạn gửi tin quá nhanh, thử lại sau 4 giây." (`data-code` RATE_LIMITED); Esc trả focus về trang | ĐẠT |
| HTML hiện dạng chữ trên UI | CHAT-05 | A gửi `<img src=x onerror="window.__xss=1"><b>đậm</b>` kèm zero-width và tab. Khung chat của B đang thu gọn, có huy hiệu chưa đọc "1"; mở ra thấy đúng chữ đã chuẩn hoá, `from` là tên A do server gắn. Trong khung chat không có `<img>` hay `<b>` nào, `onerror` không chạy (`window.__xss` vẫn 0). Lần chạy đầu script quên mở khung chat của B; đã sửa và chạy lại | ĐẠT |
| `LOGGED_IN_ELSEWHERE` (D-10) | MP-11 | Cùng nhân vật nơi khác: socket cũ nhận `kicked LOGGED_IN_ELSEWHERE`, socket mới resume (`resumed: true`), người kia không thấy despawn. Nhân vật khác cùng tài khoản: socket cũ bị kick, nhân vật cũ bị gỡ, `resumed: false`. UI: trang cũ hiện `kicked-dialog` "Tài khoản vừa đăng nhập ở nơi khác." có nút `kicked-dialog-back` | ĐẠT |
| Mất mạng 5 s → resume (D-10, D-26) | MP-08 | Đứt transport (không gửi gói rời namespace): B vẫn thấy A, cờ LINKDEAD bật (flags 6), không despawn. Nối lại sau 5 s: `resumed: true`, `map:enter.reason = 'resume'`, spawn đúng vị trí lúc đứt (515,5), B thấy cờ tắt, cùng eid, không spawn/despawn lại | ĐẠT |
| Quá grace 10 s | MP-09 | B nhận despawn của A sau 10,1 s; nối lại: `resumed: false`, `reason: 'login'`, vị trí = vị trí đã lưu | ĐẠT |
| Ngắt chủ động (D-26) | MP-10 | Gói `41/game`: B nhận despawn sau 46 ms, chưa từng thấy cờ LINKDEAD | ĐẠT |
| Tắt êm bằng Ctrl+C thật (NT1-31, A-298) | MP-14 | `node --enable-source-maps dist/main.js` trong console riêng; QA gửi `CTRL_C_EVENT` thật qua `AttachConsole` (`qa/tools/send-ctrl-c.ps1`). Lần 1 (máy bận): thoát sau 13,8 s. Lần 2: mã thoát **0** sau 4,5 s. Cả hai có `shutdown.complete`. Người chơi nhận các `system:notice` và kênh `system`, trong đó có "Máy chủ đang khởi động lại. Bạn sẽ được kết nối lại tự động.", rồi `kicked SERVER_SHUTDOWN`. Vào lại: spawn (1230,5, 512) = vị trí lúc tắt, lệch 0 px (D-02: ≤ 1 tile) | ĐẠT (lần 1 không đọc được mã thoát do lỗi script, đã sửa) |
| Sập bằng `taskkill /F` (D-02) | NT1-31 | Người chơi đi bộ đều 110 px/s sang phải, `taskkill /F` sau 12 s: vị trí cuối 1824,5, vào lại ở 1560,5. Lệch 264 px ≈ 2,4 s đi bộ, nhỏ hơn quãng đường 1 chu kỳ lưu 10 s (1100 px) | ĐẠT. Lần chạy trước người chơi giả bị bỏ đói CPU khi gate đang chạy nên không đi; đã chạy lại |
| Cửa sổ Cài đặt (P1-46, A-310) | HUD-08 | Phím O mở `settings-window` có đủ 2 thanh âm lượng, hiện tên, chế độ điều khiển, "Về chọn nhân vật", "Đăng xuất" | ĐẠT |
| 2 thanh âm lượng (D-45) | SET-01 | Kéo nhạc 20, hiệu ứng 35 (thang 0–100, A-310): `__DW_DEBUG__.audio` từ `musicGain` 0,5 / `sfxGain` 0,8 thành 0,2 / 0,35; `dw:settings` lưu riêng 0,2 và 0,35; tải lại trang vẫn giữ. Lần chạy đầu script đặt nhầm thang 0–1 | ĐẠT |
| "Về chọn nhân vật" (A-310, D-26) | SET-02 | Về màn Chọn nhân vật; người kia hết thấy sau 221 ms (lần 1, máy bận) và 110 ms (lần 2), đo từ lúc Playwright bấm | ĐẠT |
| "Đăng xuất" | SET-03 | Lúc máy rảnh: về màn Đăng nhập, cookie `dw_rt` bị xoá, `POST /api/auth/refresh` sau đó trả 401, người kia hết thấy sau 21 ms. Lần chạy đầu trùng lúc máy quá tải: server mất 171,6 s mới trả 204, client huỷ ở 15 s, hiện "Không kết nối được máy chủ" và giữ cửa sổ để thử lại (đúng A-310) | ĐẠT |
| Toast màn thấp (A-351) | QA-P1-11 | xem mục 6 | ĐẠT |

## 5. NT1-05: gate `pnpm test:e2e` × 3 và `pnpm test:perf`

**NT1-05: ĐẠT.** Ba lượt `pnpm test:e2e` liên tiếp đều xanh, 2 worker, `retries: 0`, không có lượt chạy lại.

Chạy bằng `qa/tools/e2e-runs.ps1` (2026-12-14) trên `D:\dw-qa\m4`. Trong lúc chạy QA không chạy gì song song; session Code vẫn mở `pnpm dev` của nó.

| Lượt | Integration (Vitest) | Playwright (Chromium + Firefox + WebKit) | CPU cả máy: trung bình / trung vị / % thời gian ≥ 90 % |
|---|---|---|---|
| 1 | 27 file, 244/244 | 161 đạt, 7 bỏ qua, 0 lỗi, 21,7 phút | 81 % / 100 % / 63 % |
| 2 | 27 file, 244/244 | 161 đạt, 7 bỏ qua, 0 lỗi, 19,0 phút | 77 % / 96 % / 59 % |
| 3 | 27 file, 244/244 | 161 đạt, 7 bỏ qua, 0 lỗi, 17,4 phút | 74 % / 91 % / 51 % |

Mỗi lượt bỏ qua đúng 7 test, khớp A-350: 4 của `mobile-touch-cdp` trên Firefox/WebKit, 3 cần Web Audio trên WebKit.

Gate chịu được máy bận: CPU chạm 100 % trong lúc chạy mà không lượt nào đỏ. Điều này khác hẳn M3 (QA-P1-12: đỏ 3/3).

Các lượt không dùng để kết luận (ghi lại cho minh bạch):
- **Loạt 2026-12-12, lượt 1:** 158 đạt, 3 lỗi. QA chạy `m4-ui.mjs` song song làm máy quá tải. Ba lỗi là hết giờ chờ ở `reconnect.spec.ts:207`, `reconnect.spec.ts:261` và `world-portal` (c) trên WebKit.
- **Loạt 2026-12-12, lượt 2 và 3:** hỏng ở `prisma generate` vì server QA trên cùng bản clone khoá file engine.
- **Loạt chạy lại:** bị dừng theo lệnh người dùng.

Từ lượt lỗi của loạt đầu: khi máy bị chính người kiểm làm quá tải nặng hơn mức "bận" thường ngày, gate vẫn có thể đỏ do hết giờ chờ. Lời dặn "không chạy gì nặng song song với Playwright" trong CLAUDE.md là cần thiết, không phải thừa.


**`pnpm test:perf` (1 lượt, 2026-12-14, máy rảnh):** exit 0, 13 test, 35 số đo, 7 phút. CPU cả máy: trung bình 35 %, cao nhất 94 %, 0,6 % mẫu ≥ 90 %. Trình dựng WebGL ghi trong `perf-summary.json`: `ANGLE (Intel, Intel(R) UHD Graphics … Direct3D11 …)`, tức GPU thật, không phải SwiftShader.

| Tiêu chí | Số đo | Ngưỡng tài liệu | Kết quả |
|---|---|---|---|
| NT1-22 thấy nhau (từ ack `map:ready`) | A thấy B 12 ms, B thấy A 14 ms | ≤ 1 s | ĐẠT |
| NT1-23 (a) trễ nội suy, đo lúc áp dụng snapshot (A-303) | p05 85,5 / p50 94,5 / p95 99,5 ms; 0 mẫu ngoài 70–130 trong 2412 mẫu | 100 ± 30 ms | ĐẠT (cách đo chờ Q-18) |
| NT1-23 (b) bước mỗi frame | mình ≤ 13,6 px, người khác ≤ 17,8 px; 0 lần > 32 px; 0 lần snap | ≤ 32 px | ĐẠT |
| NT1-23 (c) FPS (cửa sổ 1 s thấp nhất) | A 59,5, B 59,0 | ≥ 55 | ĐẠT |
| NT1-23 (d) lệch ở trạng thái ổn định | mình ≤ 22 px, người khác ≤ 29,8 px | ≤ 33 px | ĐẠT, nhưng chỉ còn 3,2 px biên (ghi chú bên dưới) |
| P1-42 sửa vị trí > 2 px trong 120 s | 0 | ≤ 2 | ĐẠT |
| NT1-17 chạy / đi bộ / đỉnh nhảy | 220 / 110 px/s; đỉnh lệch 0 px so với 106,75 | ± 1 %; ± 2 px | ĐẠT |
| NT1-19 qua cổng | lần đầu 711 ms; chậm nhất trong 20 lượt 717 ms | ≤ 2 s | ĐẠT |
| NT1-25 qua cổng → người ở map cũ thấy biến mất | −3 ms | ≤ 1 s | ĐẠT (ghi chú về số âm) |
| NT1-29 đăng nhập nơi khác → kết nối cũ nhận `kicked` | 25 ms | ≤ 1 s | ĐẠT |
| NT1-30 đóng tab → người khác thấy biến mất | 26 ms | ≤ 1 s | ĐẠT |
| NT1-51 (b) đóng tab (41/game) | 7 ms | ≤ 1 s | ĐẠT |
| D-26 "Về chọn nhân vật" / "Đăng xuất" → người khác thấy biến mất | 20 ms / 13 ms | ≤ 1 s | ĐẠT |
| NT1-33 HUD đổi sau công cụ dev (trung vị 3 lần) | 44,9 ms | ≤ 500 ms | ĐẠT |
| NT1-35 dừng sau khi mất focus | 0 ms | ≤ 200 ms | ĐẠT |

Ghi chú về số đo:
- **NT1-25 ra −3 ms.** Mốc bắt đầu là lúc trang A nhận `map:enter`, còn mốc kết thúc là lúc trang B nhận despawn; server gửi cả hai trong cùng một tick. Số âm cho thấy mốc bắt đầu tới muộn hơn thời điểm server quyết định, nên phép đo này luôn gần 0 và không bắt được trường hợp server quyết định chậm. Đề xuất lấy mốc theo tick server lúc A chạm cổng.
- **NT1-23 (d) người khác lệch tối đa 29,8 px, ngưỡng 33 px**, đo khi máy rảnh. Biên mỏng nên dễ vượt khi máy bận hơn hoặc mạng xấu hơn. Nên theo dõi số này ở M5 khi chạy bot.
- **A-353 sau khi có số đo:** FPS 59 trên GPU so với 12–16 fps bằng SwiftShader. Đổi trình duyệt chỉ làm thay đổi FPS; các số đo đi qua mạng (thấy nhau 12 ms, despawn 7–26 ms, HUD 45 ms, qua cổng 711 ms) đều thấp hơn ngưỡng nhiều lần, nên không thể do GPU mà "đẹp lên". Kết luận ở trên giữ nguyên: hợp lý, không giả tạo; số FPS chỉ đại diện cho GPU tích hợp của máy đo, không đại diện điện thoại.

**Đánh giá A-353 (perf dùng Chromium bản đầy đủ, GPU thật), viết trước khi có số đo, giữ nguyên sau khi đo:**
- **Hợp lý.** Người chơi desktop chạy trình duyệt có GPU; SwiftShader dựng WebGL bằng CPU nên chỉ đạt 12–16 fps trên máy này. Đo NT1-23 (c) "FPS ≥ 55" bằng SwiftShader là đo trình dựng phần mềm của công cụ test, không đo game. QA cũng thấy fps 9–18 ở headless khi máy bận (smoke M3).
- **Không làm đẹp giả tạo phần mạng.** GPU chỉ tăng tốc vẽ. Các phép đo nội suy, độ trễ, sửa vị trí, thời gian qua cổng và despawn đi qua cùng code client/server; GPU chỉ bớt tranh CPU với luồng chính. Đó là điều kiện thật của người chơi, không phải ưu đãi.
- **Giới hạn cần ghi rõ trong báo cáo nghiệm thu:**
  1. Số FPS chỉ đại diện cho GPU của máy đo (Intel UHD tích hợp, mức thấp của desktop). Phải in tên trình dựng WebGL; QA sẽ đọc `webglRenderers` trong `perf-summary.json` để chắc là ANGLE Direct3D11, không phải SwiftShader.
  2. Không nói gì về điện thoại. Tiêu chí mobile (CPU throttle 4×, 740×360) vẫn cần cấu hình riêng; GPU của laptop không đại diện GPU điện thoại.
  3. Gate (SwiftShader) và perf (GPU) là hai cấu hình khác nhau. Số đo chỉ lấy từ perf; gate chỉ kiểm hành vi.
  4. Perf phải chạy khi máy rảnh. Cần kèm % CPU cả lượt; lượt có CPU nền cao nên chạy lại chứ không nới ngưỡng.

## 6. Retest bug cũ

| Mã | Nội dung | Kiểm lại thế nào | Kết quả |
|---|---|---|---|
| QA-P1-09 | SD-1..SD-4 không có trong `docs/` | ROADMAP mục 5.4 có đoạn "Đóng sai lệch tạm của M3" định nghĩa SD-1..SD-4 và chỗ đóng; hành vi thật nay khớp PROTOCOL: LINKDEAD + resume (mục 2.8, 8.3), `chat:send` ok (5.5), có lối thoát trong game (Cài đặt, `kicked-dialog`) | **Đã sửa** |
| QA-P1-10 | A-260 ghi sai `textureCount` | A-260 và A-306 nay ghi số theo từng map. `node qa/e2e/m3-ui.mjs --only portal --loops 5`: 11 lượt luân phiên 42, 43…, tức 43 ở `dawn_village`, 42 ở `windy_meadow`, giữ nguyên qua 5 vòng, đúng A-306. Qua cổng lâu nhất 943 ms, trung vị 877 ms | **Đã sửa** |
| QA-P1-11 | Toast che nhân vật ở 740×360 | `m4-ui.mjs` (toast): 740×360 mỗi lúc chỉ 1 toast, cao tối đa 58 px, đáy 66 px, 2 thông báo hiện lần lượt trong 15 s; 1366×768 vẫn chồng 2 toast (đáy 140 px), đúng A-351, A-268. Ảnh `toast_touch_740x360_1s.png`, `_7s.png` | **Đã sửa** |
| QA-P1-12 | Gate đỏ vì ngưỡng đồng hồ | Tĩnh: `playwright.config.ts` có `grepInvert: /@perf/`, `workers: 2`, `retries: 0`; `e2e/support/sla.ts` `LIMITS` là giới hạn chống treo; ngưỡng SLA chuyển sang `pnpm test:perf` (A-349) | **Đã sửa**: gate xanh 3/3 lượt dù CPU chạm 100 %; số đo SLA chuyển sang `pnpm test:perf` và đạt (mục 5) |
| QA-P1-13 | E2E màn Game chỉ chạy Chromium | Gate chạy 3 project; lượt chạy được có đúng 7 test bỏ qua. QA kiểm lý do kỹ thuật bằng `qa/e2e/m4-browser-caps.mjs`: CDP (`Input.dispatchTouchEvent`) chỉ có ở Chromium ("CDP session is only available in Chromium"); WebKit 27.2 của Playwright trên Windows không có `AudioContext` và không hỗ trợ `overscroll-behavior`; Firefox có `pointer: coarse` dù bỏ `isMobile`. Các ngoại lệ (a), (b), (d) của A-350 có lý do thật | **Đã sửa** |

## 7. Bug mới

### QA-P1-14 – Minor – Phản hồi refresh tới sau 15 s làm người chơi mất phiên, kèm thông báo sai bản chất

- **Điều kiện tái hiện:** server đã xử lý `POST /api/auth/refresh` (xoay token, D-43) nhưng phản hồi tới trình duyệt sau hơn 15 s (`REQUEST_TIMEOUT_MS` của client). Ví dụ server bị bỏ đói CPU, hoặc mạng nghẽn chiều về. Phản hồi tới trước 15 s thì không sao (đã thử 14 s: không lỗi).
- **Bước tái hiện (không phá máy):**
  1. Server QA bình thường. `qa/tools/slow-proxy.mjs` giữ lại riêng phản hồi refresh có cookie 17 s; server vẫn xoay token ngay.
  2. Tầng API: `qa/api/m4-refresh-slow.mjs` làm đúng như client: huỷ ở 15 s, thử lại sau 5 s bằng cookie cũ.
  3. Client thật: `qa/tools/m4-refresh-ui.ps1` dựng Vite trỏ qua proxy, `ACCESS_TOKEN_TTL_SEC=75`, vào game rồi chờ client tự refresh.
- **Mong đợi:** refresh chậm là lỗi tạm thời (client tự phân loại `NETWORK` là `transient`); người chơi không bị đăng xuất vì máy chủ chậm.
- **Thực tế:**
  - Tầng API: lần 1 bị huỷ ở 15 s; lần thử lại sau 5 s nhận `401 REFRESH_INVALID`; access token cũ cũng thành `401 AUTH_INVALID` (cả họ token bị thu hồi).
  - Client thật: log proxy cho thấy lần refresh đầu server trả 200 ngay, mọi lần sau server trả 401 ngay, nhưng client không nhận được phản hồi nào vì đều bị giữ quá 15 s. Client thử lại 7 lần. Sau khoảng 215 s, màn Game hiện "Không vào được thế giới – Máy chủ đang gặp sự cố, vui lòng thử lại sau." (`m4-refresh-ui/refresh_slow_final.png`).
  - Phiên đã chết phía server từ lần thử lại đầu tiên. Bấm "Thử lại" lúc máy chủ đã nhanh lại thì client nhận `REFRESH_INVALID` và đăng xuất.
- **Có xảy ra ngoài phòng thí nghiệm không:** có. Trong buổi kiểm, lúc máy quá tải, log server QA có `POST /api/auth/refresh 200 81255ms` và `POST /api/auth/logout 204 171610ms`, tức server thật đã trả lời refresh sau 81 s.
- **File:** `D:\dw-qa\m4-refresh-slow-17000.json`, `m4-refresh-ui.json`, `m4-proxy-ui.log`, `m4-srv-A.log`.
- **Mức độ:** Minor. Không mất dữ liệu, chỉ mất phiên và phải đăng nhập lại; chỉ xảy ra khi phản hồi quá 15 s. Nên nâng lên Major nếu đo trên mạng di động thật (GĐ9) thấy thường gặp.
- **Gợi ý (cần trưởng dự án quyết vì đụng D-43):**
  - Server có khoảng ân hạn ngắn cho token vừa bị xoay: dùng lại trong vài chục giây thì trả lại đúng cặp token mới, không coi là đánh cắp.
  - Hoặc client không thử lại refresh mù sau khi huỷ, mà chờ lâu hơn hạn xử lý của server.
  - Dù chọn cách nào, khi mất phiên thì thông báo phải nói "phiên đăng nhập đã hết", không phải "máy chủ gặp sự cố".

### QA-P1-15 – Minor – Cảm ứng: gửi chat xong ô chat giữ focus nên joystick bị khoá (cgu-4)

- **Bước tái hiện:** chế độ cảm ứng 740×360 (Pixel 7 ngang); chạm `chat-toggle`, gõ, chạm `chat-send`, rồi kéo joystick.
- **Theo tài liệu:**
  - A-309 cố ý giữ bàn phím ảo sau khi gửi; A-334 focus ô nhập khi mở chat.
  - Spec `mobile-touch-cdp` đòi khi đang gõ chat thì kéo joystick chỉ gửi `buttons = 0` (NT1-35).
  - Hai quy tắc đều đúng riêng lẻ, nhưng gộp lại thì sau mỗi tin người chơi không điều khiển được nhân vật cho tới khi tự đóng chat.
- **Thực tế:** sau khi chạm Gửi, `document.activeElement` vẫn là `chat-input`, ô đã xoá chữ. Kéo joystick 48 px trong 1,2 s thì nhân vật đi 0 px (ảnh `cgu4_touch_after_send.png`). Đối chứng: bỏ focus ô chat rồi kéo y hệt thì nhân vật đi 352 px. Lặp lại 2 lần, cùng kết quả.
- **Đánh giá trải nghiệm ở 740×360:**
  - Bàn phím ảo khi xoay ngang thường chiếm hơn nửa chiều cao 360 px, che vùng joystick và nút nhảy.
  - Người chơi muốn di chuyển phải đóng bàn phím rồi đóng chat. Nếu chỉ hạ bàn phím bằng nút Back của Android, ô chat có thể vẫn giữ focus: người chơi thấy màn game, kéo joystick mà nhân vật không đi, không có dấu hiệu vì sao. Playwright không giả lập được bàn phím ảo, nên phần này là suy luận, cần thử trên máy thật.
  - Kết luận: gây khó chơi, nhất là khi vừa chat vừa né/đi; không chặn tiến trình. Mức Minor.
- **Gợi ý:** ở chế độ cảm ứng, chạm vào vùng joystick hoặc nút nhảy thì bỏ focus ô chat (hạ bàn phím) và điều khiển ngay. Hoặc ô chat hiện rõ trạng thái "đang gõ, chạm để chơi tiếp". Giữ bàn phím sau khi gửi vẫn được, để gửi nhiều tin liền.

### Ghi chú (không phải bug)

- **Server quá tải có lúc trả lời rất chậm:** lúc chạy UI song song với gate, log server QA có tick quá 1 s, hàng chục tick bị bỏ, handshake quá hạn (`session.handshake_timeout` → `INTERNAL`), refresh 81 s, đăng xuất 171 s, và một lần `audit.write_failed` sau đó. Đây là hệ quả của máy bị bỏ đói CPU, không phải lỗi chức năng. Nó cũng là bằng chứng rằng điều kiện của QA-P1-14 có thật.
- **Sắp xếp buổi kiểm:** chạy server QA trên cùng bản clone với gate làm `prisma generate` của gate hỏng (Windows khoá file engine đang dùng). Từ nay demo chạy ở bản clone riêng (`D:\dw-qa\m4b`).

## 8. Hai rủi ro Code tự nêu

| Rủi ro | Tái hiện | Kết luận |
|---|---|---|
| Refresh khi server cực chậm | Có, bằng proxy chỉ giữ phản hồi refresh (server vẫn chạy bình thường, không làm treo máy) và bằng client thật. Điều kiện: phản hồi tới sau hơn 15 s; 14 s thì không sao | QA-P1-14, Minor |
| cgu-4: ô chat cảm ứng giữ focus sau khi gửi | Có: joystick đi 0 px sau khi gửi; đúng thiết kế A-309 nhưng gộp với quy tắc khoá phím khi gõ thì thành bẫy trên điện thoại | QA-P1-15, Minor |

## 9. Ý kiến QA về Q-18..Q-21 (trưởng dự án quyết)

| Câu | Ý kiến QA | Cách kiểm chứng được | Kẽ hở cần bịt |
|---|---|---|---|
| Q-18 (cách đo D-01 (a), (d)) | Đồng ý bỏ cách đọc theo từng frame vì răng cưa 50–100 ms là hệ quả đúng của công thức `renderTick = arrivalTick − 2`. Đo lúc áp dụng snapshot (A-303) là kiểm chứng được và tất định. | Bộ ghi trong trang lấy mẫu tại sự kiện áp dụng `world:snapshot`; cùng kịch bản chạy lại cho cùng phân phối. | (1) Mẫu lúc áp dụng snapshot nằm ở đỉnh răng cưa, nên nó không bắt được lúc nội suy cạn dữ liệu. Cần thêm hai chỉ số: số frame phải ngoại suy hoặc đứng (renderTick vượt snapshot mới nhất) và thời gian ngoại suy dài nhất; đòi bằng 0 ở trạng thái ổn định. (2) A-304 loại khỏi phép đo frame đầu sau spawn, các bước nhảy > 96 px và `session:welcome`/`map:enter`. Phải đếm và báo số frame bị loại; nếu không có trần thì một lỗi tạo nhiều gián đoạn sẽ tự loại mình khỏi phép đo. (3) (d) bỏ qua lúc nhảy/rơi; vẫn nên báo độ lệch lớn nhất khi nhảy và đặt một trần rộng (ví dụ ≤ 64 px) để bắt lỗi nội suy theo trục y. (4) Số `interpDelayMs` QA đọc ở dev (máy bận) có `min` âm tới −697 ms và `p50` 18,5 ms: cần định nghĩa rõ mẫu âm (renderTick vượt snapshot) là lỗi hay là khởi động. |
| Q-19 (nút "Về chọn nhân vật") | Nên giữ. Đây là lối đổi nhân vật duy nhất không phải đăng xuất, và D-26 đã cho hành vi rõ (đóng socket, lưu, gỡ ngay). | QA đo: bấm nút → màn Chọn nhân vật; người khác thấy biến mất sau 221 ms; vị trí đã lưu. | Ghi chính thức vào MASTER_SPEC Phần 17 (bỏ "chờ Q-19"); thêm vào TEST_PLAN ca cho nút này (QA làm sau khi có quyết định). |
| Q-20 (bong bóng chat) | GĐ1 không cần. "Bong bóng Phaser" chỉ có trong TC-P1-CHAT-05 của QA, không có trong đặc tả; QA sẽ bỏ cụm đó khỏi TEST_PLAN khi trưởng dự án chốt. | — | Nếu sau này thêm bong bóng thì cần đặc tả (thời gian hiện, độ dài, chồng nhau, ẩn theo tuỳ chọn hiện tên) và phải render text thuần như `chat-log` (XSS, CHAT-05). |
| Q-21 (cách kiểm NT1-31) | Chấp nhận integration tiến trình con (A-301) cho tự động. Nhưng IPC phát lại tín hiệu bên trong tiến trình con, nên bỏ qua đúng đường tín hiệu thật của Windows (console, nhóm tiến trình, `concurrently`, Git Bash, A-299). Vì vậy demo Ctrl+C thật phải là bằng chứng bắt buộc, không chỉ là demo tay. QA đã làm được Ctrl+C thật bằng `AttachConsole` + `CTRL_C_EVENT` (`qa/tools/send-ctrl-c.ps1`, như A-298 nói), nên có thể tự động hoá. | `qa/tools/m4-shutdown.ps1`: Ctrl+C thật → `shutdown.complete`, mã thoát, client nhận `kicked SERVER_SHUTDOWN`; `taskkill /F` → so vị trí theo D-02. | Không đồng ý "tắt êm mà còn bản chưa lưu vẫn thoát mã 0" (A-298): mã 0 nói với người vận hành và với trình giám sát rằng mọi thứ ổn trong khi dữ liệu vừa mất. Đề xuất thoát mã khác 0 (ví dụ 2) khi còn bản chưa lưu, giữ log error. |

## 10. Quét bản quyền và tham chiếu

| Máy quét | Phạm vi | Kết quả |
|---|---|---|
| `pnpm lint:copyright` (của dự án) | bản clone `ec89721` + file QA mới | 1181 file, không có kết quả |
| `qa/static/copyright-scan.mjs` (QA) | như trên | Danh sách A: 0, B: 0 (lần quét đầu có 1 kết quả A ở một chuỗi mô tả trong `qa/socket/m4-socket.mjs`: hai từ vô hại liền nhau ghép thành chuỗi con; đã đổi câu chữ). C: 20 cảnh báo cũ, không cái nào ở file QA mới |
| `qa/static/doc-refs.mjs` | 19 file tài liệu | 0 liên kết/mục lỗi, 0 mã không có định nghĩa (D-01..D-48, A-01..A-353, Q-01..Q-21) |

## 11. Ảnh, log và script

| File | Nội dung |
|---|---|
| `qa/socket/m4-socket.mjs`, `qa/lib/game.mjs`, `qa/lib/route.mjs` (`planToX`) | Demo socket: thấy nhau, AOI, chat, đăng nhập nơi khác, resume, grace, đóng chủ động; chế độ `hold`/`verify` cho kịch bản tắt server |
| `qa/e2e/m4-ui.mjs` | UI: 2 trình duyệt, chat, Cài đặt, `kicked-dialog`, toast màn thấp, cgu-4 |
| `qa/tools/send-ctrl-c.ps1`, `qa/tools/m4-shutdown.ps1` | Ctrl+C thật (`AttachConsole` + `CTRL_C_EVENT`) và `taskkill /F`, so vị trí theo D-02 |
| `qa/tools/slow-proxy.mjs`, `qa/api/m4-refresh-slow.mjs`, `qa/e2e/m4-refresh-ui.mjs`, `qa/tools/m4-refresh-ui.ps1`, `m4-refresh-slow.ps1` | Tái hiện QA-P1-14 |
| `qa/e2e/m4-browser-caps.mjs` | Lý do kỹ thuật của A-350 |
| `qa/tools/static-checks.ps1`, `qa/tools/log-scan.mjs` | Kiểm tĩnh có log; lọc log JSON của server |
| `D:\dw-qa\m4-*.log`, `m4-*.json`, `m4-shots\`, `m4-refresh-ui\` | Log, kết quả, ảnh (ngoài repo) |

## 12. Dọn dẹp

- Mọi server, client, proxy và trình duyệt QA tự bật đã tắt; không còn tiến trình nào chạy từ `D:\dw-qa`; các cổng QA (13000–13002, 15173, 15174, 15180) trống.
- Cuối buổi `docker stop dwqa-postgres-1 dwqa-redis-1 dwqa-mailpit-1`, volume giữ nguyên, không `down -v`. Docker Desktop do người dùng bật/tắt, QA không đụng.
- Giữa buổi người dùng cho tạm dừng và dừng một loạt gate đang chạy (đã tắt cả cây tiến trình).
- `apps/server/.env` của `D:\dw-qa\m4b` đang ở cấu hình chuẩn của QA (sinh bằng `node qa/tools/mkenv.mjs .`).
- Không commit; không chạy gì trên working tree `D:\nro` (chỉ ghi vào `qa/` và `docs/qa/`).
