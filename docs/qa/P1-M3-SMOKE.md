KẾT LUẬN SMOKE M3: KHÔNG ĐẠT – 0 Blocker, 1 Major, 4 Minor. Chức năng M3 đạt khi kiểm hộp đen; Major là NT1-05: `pnpm test:e2e` đỏ cả 3 lượt vì các spec đo thời gian không chịu được tải của máy dev (lỗi của bộ test, không phải của game).

# Smoke GĐ1 – mốc M3 (World một người)

| Mục | Giá trị |
|---|---|
| Người kiểm | QA (session "QA – kiểm thử Dragon World") |
| Commit kiểm | `e864e6b` (gồm `2edba0c` sửa QA-P1-05..08, `ce490d6` M3, `e864e6b` D-48) |
| Bản checkout | clone sạch `D:\dw-qa\m3` (`git clone D:\nro`, không chạy gì trên working tree của Code) |
| Stack | Docker Compose project `dwqa` (container có sẵn từ M2, `docker start`), volume giữ lại, cuối buổi `docker stop` 3 container `dwqa-*` |
| Ngày chạy | 2026-12-05 |
| Phạm vi | [ROADMAP.md](../ROADMAP.md) mục 5.3: P1-24, P1-26..P1-30, P1-32, P1-40..P1-42, P1-44, P1-47, P1-48; retest QA-P1-05..08; ảnh nhân vật theo D-48; kiểm phần tạm lệch SD-1..SD-4; tái hiện lỗi thư quên mật khẩu tới sai thứ tự |

## 1. Tóm tắt

- **Chức năng M3:** đạt. Script hộp đen: socket 34/34 + 7/7 + 2/2, devtools 8/8 + 2/2 + 2/2, bảo trì 1/1, UI 58 đạt / 0 lỗi, smoke Firefox và WebKit 10/10. Tick 20 ± 0,1 Hz; HUD theo kịp `player:stats` 237–468 ms khi máy nhẹ.
- **NT1-05: KHÔNG ĐẠT** (QA-P1-12, Major).
  - Integration (Vitest) xanh 215/215 cả 3 lượt.
  - Playwright `--workers=2` đỏ cả 3 lượt (3, 5, 3 spec lỗi), CPU trung bình 88–92 %.
  - Chạy riêng 6 spec đo thời gian với `--workers=1`: vẫn 11/12, 11/12, 10/12; `world-hud` lỗi cả 3 lượt.
  - Mọi lỗi đều là ngưỡng đồng hồ hoặc hết giờ chờ khi CPU 97–100 %. Trong lúc đo, session Code đang chạy `vitest` (14 tiến trình) trên cùng máy.
  - Trả lời câu hỏi của Prompt: test đo thời gian không chịu được tải trên máy dev **là lỗi**, lỗi của bộ test, mức **Major** vì làm cổng nghiệm thu NT1-05 luôn đỏ. Lời Code "`--workers=1` thì 3/3 pass" không lặp lại được trên máy QA lúc máy bị chia sẻ.
- **Retest:** QA-P1-05, 06, 07, 08 **đã sửa** (07: `SMTP_HOST=localhost`, 3 lượt integration xanh; 08: `password-reset.int-spec` 9/9 cả 3 lượt).
- **SD-1..SD-4:** hành vi đúng như Code báo, không tính là lỗi M3; nhưng chưa được ghi trong `docs/` (QA-P1-09).
- **D-48:** không vi phạm D-41, D-47, D-48 hay LEGAL mục 4.
  - Da Nhân Tộc hết cam nhưng viền da còn đỏ gạch chói. Sừng Huyết Tộc đã rõ. Linh Tộc nam/nữ đã tách được.
  - Nam/nữ Huyết Tộc gần như giống hệt (IoU 0,88–0,91). Nhân Tộc mặc định là khuôn mẫu võ sĩ quen thuộc, nét riêng thấp (mục 8).
- **Lỗi thư quên mật khẩu tới sai thứ tự:** **không tái hiện được** (0/10 vòng × 3 yêu cầu, 0/30 vòng × 10 yêu cầu; mục 7).

| Mức độ | Số bug | Mã |
|---|---|---|
| Blocker | 0 | – |
| Major | 1 | QA-P1-12 |
| Minor | 4 | QA-P1-09, QA-P1-10, QA-P1-11, QA-P1-13 |

## 2. Môi trường

| Thành phần | Giá trị |
|---|---|
| Máy | Windows 11 Home 10.0.26300, Intel i5-10300H (4 nhân, 8 luồng), RAM 15,8 GB |
| Phần mềm | Node v22.13.0, pnpm 9.15.9, Docker Engine 29.1.3; Playwright Chromium/Firefox/WebKit của dự án |
| Postgres | `127.0.0.1:15432` (`dwqa-postgres-1`), DB `dragonworld` (pha A–E), `dragonworld_test` (pha F) |
| Redis | `localhost:16379`, DB 0 (pha A–E), DB 1 (pha F) |
| Mailpit | SMTP `11025`, UI/API `18025` |
| Server QA | `:13000` (pha A–E, I, R); Playwright `DW_E2E_SERVER_PORT=13001`, `CLIENT_PORT=15180` (pha F) |
| Client QA | Vite dev `:15173` (pha A, G) |
| Cổng của Code | không đụng 3000/5173, 3100/5186, 3001/5180; không đụng container `dragonworld-*`, `dna-*` |

`.env` của bản clone sinh bằng `node qa/tools/mkenv.mjs` (từ `.env.example`, đổi cổng sang stack `dwqa`). `pnpm bootstrap` chạy xong lần đầu (migrate + seed, exit 0). Mức CPU đo bằng `qa/tools/cpu-log.mjs` (cả máy, mỗi 2 s).

## 3. Các pha đã chạy

| Pha | Cấu hình server | Lệnh QA | Kết quả |
|---|---|---|---|
| A | `pnpm dev`, `NODE_ENV=development`, `DEV_TOOLS=true`, `RL_*` nới cao, ngưỡng vi phạm mặc định | `node qa/socket/m3-socket.mjs --cases handshake,schema,preready,portal,respawn,stats,tick` | 34/34 đạt |
| A | như trên | `node qa/socket/m3-socket.mjs --cases sd` (SD-1, SD-2, NT1-51) | 3/3 (ghi nhận) |
| A | như trên | `node qa/api/m3-devtools.mjs --expect on` | 8/8 đạt |
| A | như trên | `node qa/tools/tick-from-log.mjs m3-dev-A.log` | 34 dòng `metrics`: `tickHz` 19,9–20,1; p99 lớn nhất 2,72 ms → đạt |
| A | như trên | `node qa/e2e/m3-ui.mjs` (kb, hud, portal, touch) | 58 đạt, 0 lỗi, 1 ghi nhận |
| B | như A (ngưỡng vi phạm mặc định `VIOLATION_KICK_COUNT=10`, `VIOLATION_WINDOW_MS=10000`, `INPUT_MAX_PER_SEC=30`) | `node qa/socket/m3-socket.mjs --cases budget,bucket,tick` | 7/7 đạt |
| C | server `dist`, `DEV_TOOLS=false` | `node qa/api/m3-devtools.mjs --expect off` | 2/2 đạt |
| D | `NODE_ENV=production`, `DEV_TOOLS=true`, `COOKIE_SECURE=true`, secret riêng | `node qa/api/m3-devtools.mjs --expect off` + đếm dòng `metrics` | 2/2 đạt; 0 dòng `metrics` |
| E | `MAINTENANCE_MODE=true` | `node qa/socket/m3-socket.mjs --cases maintenance` | 1/1 đạt |
| F | Playwright tự bật server/client | `powershell -File qa/tools/e2e-runs.ps1 -Runs 3 -Workers 2` (= `pnpm test:e2e --workers=2` × 3, ghi CPU) | 3 lượt: integration 215/215 cả 3; Playwright đỏ cả 3 (mục 7, QA-P1-12) |
| F2 | Playwright tự bật | `e2e-runs.ps1 -Script test:playwright -Workers 1 -Runs 3 -Extra '--project=chromium e2e/world-hud.spec.ts e2e/world-portal.spec.ts e2e/world-presence.spec.ts e2e/world-controls.spec.ts e2e/world-prediction.spec.ts e2e/mobile-landscape.spec.ts'` (phân loại) | 11/12, 11/12, 10/12 |
| F3 | Playwright tự bật | như F2 với `--repeat-each=3 e2e/world-hud.spec.ts e2e/world-presence.spec.ts` | 5/9 (`world-hud` HUD-02 lỗi 3/3) |
| A2 | như A, bật lại lúc 15 giờ 30 khi máy tải nặng | `node qa/e2e/m3-ui.mjs --only hud` (đối chứng QA-P1-12); `node qa/socket/m3-socket.mjs --cases stats` × 2; `node qa/e2e/m3-browsers.mjs` | HUD 919/660/1007 ms (12 đạt, 1 lỗi); `player:stats` 207–218 ms; Firefox/WebKit 10/10 |
| G | như A | `node qa/e2e/d48-art.mjs` | 288 tổ hợp chụp qua UI, 288 texture key khác nhau; 3 bảng tộc, lineup, 3 bảng animation, số đo IoU |
| H | như A | xem ảnh `docs/qa/screens/m3/game_*.png` | xem mục 4 (NT1-18) |
| I | `MAP_INSTANCE_CAPACITY=1`, `MAX_INSTANCES_PER_MAP=2` | `node qa/socket/m3-socket.mjs --cases respawn2` (WLD-17) | 2/2 đạt |
| R | `RL_FORGOT_PER_HOUR_PER_IP=1000` | `node qa/api/m3-reset-race.mjs --rounds 10 --n 3` | 0/10 (3 yêu cầu/vòng); 0/30 (10 yêu cầu/vòng, nới `RL_FORGOT_PER_HOUR_PER_EMAIL`, `RL_RESET_PER_HOUR_PER_IP`) |

Pha C, D, E, I, R bật server bằng `qa/tools/run-phase.ps1` (đổi `.env`, chờ `/health`, chạy lệnh, tắt đúng tiến trình đã bật).

## 4. Kết quả theo tiêu chí nghiệm thu M3

Cột "Kết quả": ĐẠT / LỖI (kèm mã QA-P1-xx) / MỘT PHẦN (tạm lệch sang M4) / XEM (chấm bằng mắt).

| NT | Nội dung (tóm tắt) | Ca TEST_PLAN | Bằng chứng | Kết quả |
|---|---|---|---|---|
| NT1-05 | `pnpm test:e2e` xanh 3 lượt liên tiếp | REG | pha F | LỖI (QA-P1-12): integration xanh 3/3; Playwright đỏ 3/3 |
| NT1-17 | Chạy 220 px/s, đi bộ 110 px/s, đỉnh nhảy 107 ± 2 px | CTL-01, WLD-04 | `m3-ui` kb: bước 11 px và 5,5 px mỗi input, 39/38 cặp 1 tick không cặp bất thường; đỉnh 106,8 px (dự đoán và server) với Space, W, ↑ | ĐẠT |
| NT1-18 | Camera, parallax, HUD ≤ 15 % | WLD-06, 07, HUD-05 | HUD 3,8 % ở 1280×720; ảnh 1366×768, 1920×1080, 740×360 không lộ vùng ngoài map | ĐẠT (phần chat của HUD: M4, SD-4) |
| NT1-19 | Portal ≤ 2 s, server quyết định, minLevel, respawn | WLD-05, 08, 09, 16, 17 | socket: `map:enter portal` sau 15,3 s đi bộ, DB `map_id` đổi; respawn ở hố `windy_meadow` về spawn `default` cùng khu; UI: 21 lượt chuyển map, lâu nhất 1216 ms, trung vị 1088 ms (CPU 98 %); WLD-16 qua test integration `portal` (fixture `minLevel` 10) ở pha F; WLD-17 pha I | ĐẠT (minLevel: test integration `portal` xanh cả 3 lượt; WLD-17 2/2) |
| NT1-20 | Không rò texture khi qua lại portal | WLD-10 | 10 vòng: `textureCount` 11 ở `dawn_village`, 10 ở `windy_meadow`, giữ nguyên qua các vòng; không còn `game-loading` | ĐẠT (câu chữ A-260 sai, QA-P1-10) |
| NT1-21 | Mini-map | HUD-07 | khung `data-map-width/height` = 3840×640 và 4480×768; 1 `hud-minimap-self` khớp vị trí server ± 0 px, 1 `hud-minimap-portal` trong vùng portal `.tmj`, 0 người khác; điểm dịch theo khi đi | ĐẠT (phần người khác: M4) |
| NT1-23 | Dự đoán khớp server (P1-42) | WLD-11 | spec `world-prediction` ở pha F | ĐẠT khi chạy riêng (3/3 với `--workers=1`); trong gate `--workers=2`: 1 đạt, 1 lỗi (4 lần sửa > 2 px), 1 hết giờ mở trang (QA-P1-12) |
| NT1-27 | Snapshot 20 ± 1/s, có tick và ackSeq | MP-18, MP-19 | 20,00 gói/s, tick 20,00 Hz trong 10 s; `[tick, ackSeq, self, entities]` | ĐẠT |
| NT1-28 | Token bucket, ngân sách D-35 | AC-05, 06, 07, 13 | flood 1000/s → `RATE_LIMITED`, kick ở 5,4 s; 30 input/s đều → không `RATE_LIMITED`, `INPUT_OVER_BUDGET` đầu ở 2,9 s, tốc độ 219,6 px/s, kick ở 12,4 s; input trước `map:ready` bị bỏ lặng lẽ | ĐẠT (ghi chú ở mục 7) |
| NT1-33 | HUD khớp `player:stats`, dev tool ≤ 500 ms, bảng EXP | HUD-01..03 | `player:stats` = dòng DB; dev tool → HUD 468/237/281 ms (trung vị 281 ms, CPU 100 %); exp 75/299/300 → cấp 1/2/3, `data-ratio` đúng 6 số, chữ "EXP 99,5%"; 13 dòng `character-info-*` khớp; audit `dev.stats.set`. Lúc máy bão hoà (15 giờ 30): HUD 919/660/1007 ms, trong đó server → `player:stats` chỉ 207–218 ms | ĐẠT lúc máy còn tài nguyên; vượt 500 ms khi CPU bão hoà, phần chậm nằm ở trình duyệt (QA-P1-12) |
| NT1-34 | Không nút giả | UI-01, HUD-08, MOB-08 | màn Game không có `chat-input`, `kicked-dialog`, `game-back`, phím O, `hud-btn-settings` | MỘT PHẦN (Cài đặt, âm lượng: M4, SD-4) |
| NT1-35 | Bàn phím | CTL-01..03, 05, HUD-08 | A/D, ←/→, Shift, Space/W/↑, Ctrl+D bị bỏ qua, mất focus dừng ngay, Space/mũi tên không cuộn, C/M mở-đóng, khoá phím khi cửa sổ mở | MỘT PHẦN (Enter/chat, O: M4, SD-4) |
| NT1-36 | Cảm ứng | MOB-01..05, 08, 11 | hằng joystick 56/0,15/0,5 khớp tài liệu; 10 % đứng, 30 % đi bộ 110, 80 % chạy 220, ra ngoài vùng vẫn chạy, kéo dọc không đi; đa chạm vừa chạy vừa nhảy; chạm nhanh nhảy; `btn-jump` 72×72, `btn-menu` 48×48, `btn-fullscreen` vào/thoát toàn màn hình thật; không chồng nhau ở 740×360; màn dọc khoá điều khiển, xoay lại không tải lại | ĐẠT (QA-P1-11 về toast) |
| NT1-39 | Tick 20 ± 1 Hz từ log, metrics dev | NET-09 | log `metrics` 19,9–20,1 Hz, p99 ≤ 2,72 ms; `GET /api/dev/metrics` 404 (P1-35 thuộc M5, A-207) | ĐẠT (phần M3) |
| NT1-40 | `__DW_DEBUG__` đủ trường | UI-06 | đủ trường D-18 và ARCHITECTURE 16.3 | ĐẠT (phần bundle production: M5) |
| NT1-49 | Mã `connect_error` của handshake | MP-01, AUTH-17 | 12 biến thể (thiếu auth, token rỗng, sai chữ ký, `alg none`, secret khác, hết hạn, sai phiên bản, characterId sai/của người khác/đã xoá, sid đã đăng xuất) và `MAINTENANCE` | ĐẠT |
| NT1-51 | Vị trí sau khi thoát (phần mất kết nối) | — | đứt transport 1,5 s: DB đã lưu đúng vị trí, nối lại vào đúng vị trí | ĐẠT (phần LINKDEAD: M4, SD-1) |

## 5. Retest bug cũ

| Mã | Nội dung | Cách retest | Kết quả |
|---|---|---|---|
| QA-P1-05 | Playwright `webServer` cố định cổng 3001/5180 | Tĩnh trên `2edba0c` + pha F chạy thật ở 13001/15180 qua `DW_E2E_SERVER_PORT`, `CLIENT_PORT` | **Đã sửa** |
| QA-P1-06 | `pnpm bootstrap` không điền `SEED_*` vào `.env` đã có | Tĩnh trên `2edba0c` (`tools/bootstrap/env-file.mjs` `fillSeedSecrets`) | **Đã sửa** (tĩnh); pha 0 dùng `.env` có sẵn `SEED_*` nên không chạy lại nhánh này |
| QA-P1-07 | SMTP `localhost` phân giải `::1` khi Mailpit chỉ nghe IPv4 | Pha F, không đặt `SMTP_HOST` (`.env` để `SMTP_HOST=localhost`) | **Đã sửa**: integration 215/215 cả 3 lượt, các test gửi/đọc thư qua Mailpit xanh khi `SMTP_HOST=localhost` |
| QA-P1-08 | `password-reset.int-spec.ts` chập chờn | Pha F × 3 | **Đã sửa**: `password-reset.int-spec.ts` 9/9 cả 3 lượt (ở M2 lỗi 1/3). 3 lượt chưa đủ để loại hẳn lỗi chập chờn, nhưng không còn dấu hiệu |

## 6. Phần tạm lệch sang M4 (SD-1..SD-4)

Theo lệnh của Prompt, không tính là lỗi M3. Hành vi thật và chỗ ghi trong tài liệu:

| Mã | Nội dung | Hành vi đo được | Có trong tài liệu? |
|---|---|---|---|
| SD-1 | Chưa có `LINKDEAD`, mất kết nối là gỡ ngay | Đứt transport (không gửi gói rời namespace) rồi nối lại sau 1,5 s: `session:welcome.resumed = false`, `map:enter.reason = 'login'`, vị trí lấy từ DB (đã lưu đúng). PROTOCOL mục 2.8 vẫn ghi `transport close` → `LINKDEAD` giữ 10 s, mục 8.3 ghi `resumed: true` | **Không** trong `docs/`. Chỉ có ở `CLAUDE.md` dòng "Tạm lệch tới M4 … (SD-1..SD-4 trong báo cáo M3)" (báo cáo đó không nằm trong repo) và comment code (`disconnect-policy.ts`, `player-entity.ts`). Gián tiếp: ROADMAP P1-34 (reconnect) thuộc M4 |
| SD-2 | `chat:send` trả ack `INTERNAL` | Trước `map:ready`: ack `NOT_IN_GAME` (đúng PROTOCOL mục 3.4); sau `map:ready`: ack `{ ok: false, code: 'INTERNAL' }`, không có `error`, không tính vi phạm | **Không** trong `docs/`. PROTOCOL mục 5.5 mô tả `chat:send` hoạt động (danh sách lỗi không có `INTERNAL`); chỉ comment trong `inbound-pipeline.ts` và test integration nhắc SD-2. Gián tiếp: ROADMAP P1-31 thuộc M4 |
| SD-3 | Không có nút thoát/đăng xuất trong game | Màn Game không có `game-back` (chỉ còn trong khung lỗi, A-235), không có Cài đặt/đăng xuất; muốn ra phải đóng tab | Một phần: A-235 ghi `game-back` chỉ còn trong khung lỗi; A-215 ghi Cài đặt (có đăng xuất) ở M4. Không có câu nói thẳng "M3 không có lối thoát trong game" |
| SD-4 | NT1-34, NT1-35 và phần HUD của NT1-18 mới đạt một phần | Không phím O, không thanh âm lượng, không chat, HUD đo không có khung chat | Một phần: A-215 (Cài đặt ở M4). ROADMAP P1-47 (mốc M3) ghi kiểm thu "NT1-35 đạt" dù Enter/chat và O thuộc M4; ROADMAP mục 5.3 không nhắc phần nào đạt một phần |

Kết luận: hành vi khớp lời Code báo, nhưng tài liệu chưa ghi các khoản tạm lệch (QA-P1-09).

## 7. Bug mới

### QA-P1-09 – Minor – Tài liệu không ghi các khoản tạm lệch SD-1..SD-4 của M3

- **Bước tái hiện:** tìm `SD-` trong repo (trừ `node_modules`); đọc PROTOCOL mục 2.8, 5.5, 8.3; ROADMAP mục 5.3 và dòng P1-47; ASSUMPTIONS.
- **Mong đợi:** mỗi chỗ hành vi M3 khác tài liệu được ghi trong `docs/` kèm mốc xử lý: CLAUDE.md ("Yêu cầu chưa rõ … ghi vào ASSUMPTIONS", "Đổi … thì sửa tài liệu tương ứng trong cùng commit") và ROADMAP mục 6 hàng 10 ("Sai lệch so với tài liệu … tài liệu đã cập nhật trong cùng thay đổi").
- **Thực tế:** SD-1..SD-4 chỉ có ở `CLAUDE.md` dòng 17 (trỏ tới "báo cáo M3", không có trong repo) và ở comment code/test (`disconnect-policy.ts`, `player-entity.ts`, `inbound-pipeline.ts`, `gateway-session.int-spec.ts`, `anti-abuse.int-spec.ts`, `e2e/world-*.spec.ts`, `e2e/support/test-ids.ts`). Không file nào trong `docs/` định nghĩa SD-1..SD-4. PROTOCOL mục 2.8 vẫn ghi `transport close` → `LINKDEAD` 10 s, mục 8.3 ghi `resumed: true`, mục 5.5 không có `INTERNAL` trong danh sách lỗi của `chat:send`; ROADMAP P1-47 (mốc M3) ghi kiểm thu "NT1-35 đạt" dù Enter/chat và O thuộc M4. Người đọc tài liệu sẽ coi SD-1, SD-2 là bug.
- **File:** `D:\dw-qa\m3-socket-sd.json` (SD-1: `resumed=false`, `reason=login`; SD-2: ack `INTERNAL`).
- **Gợi ý:** thêm một bảng "Tạm lệch của M3" ở ROADMAP mục 5.3 (hoặc một A-xx) định nghĩa SD-1..SD-4, mốc M4 xử lý (P1-31, P1-34, P1-45, P1-46, P1-49); ghi chú "M3: …" tại PROTOCOL 2.8, 5.5, 8.3 và ở dòng P1-47.

### QA-P1-10 – Minor – A-260 sai: `textureCount` khác nhau giữa hai map

- **Bước tái hiện:** `node qa/e2e/m3-ui.mjs --only portal` (đi qua lại portal 10 vòng, đọc `__DW_DEBUG__.textureCount` sau mỗi lần fade-in xong).
- **Mong đợi (A-260):** "`textureCount` … số này không đổi khi qua lại portal ở M3".
- **Thực tế:** 21 lượt luân phiên 10, 11, 10, 11, …: 11 ở `dawn_village`, 10 ở `windy_meadow`. Mỗi map giữ đúng một số qua 10 vòng, nên không rò texture (NT1-20 đạt); chỉ câu chữ của A-260 sai.
- **File:** `D:\dw-qa\m3-ui-A3.json`, `D:\dw-qa\m3-ui-A3.log`.
- **Gợi ý:** sửa A-260 thành "mỗi map một số cố định, không tăng sau nhiều vòng"; test nào so mọi lượt với một số duy nhất sẽ hỏng.

### QA-P1-11 – Minor – Ở 740×360, toast thông báo lúc vào game che nhân vật

- **Bước tái hiện:** DB có 2 thông báo đang hiệu lực (seed mặc định: sự kiện + bảo trì); vào game bằng thiết bị cảm ứng ngang 740×360 (Playwright `Pixel 7 landscape`).
- **Mong đợi:** toast `system-notice` không che vùng chơi chính và nhân vật trên màn ngang nhỏ. Đây là đánh giá trải nghiệm của QA: tài liệu không có ràng buộc trực tiếp (MASTER_SPEC Phần 17 chỉ đặt toast "giữa phía trên"; A-268 chỉ bảo đảm chừa hai góc HUD).
- **Thực tế:** hai toast xếp chồng cao khoảng 186 CSS px (≈ 52 % chiều cao màn hình), đè lên nameplate và đầu nhân vật trong 5 s đầu (`docs/qa/screens/m3/game_touch_740x360.png`). Ở 1366×768 toast nằm trên trời, không che.
- **Gợi ý:** ở màn thấp, giảm cỡ chữ và lề, giới hạn số dòng, hoặc chỉ hiện 1 toast một lúc.

### QA-P1-12 – Major – `pnpm test:e2e` đỏ cả 3 lượt: spec đo thời gian của M3 không chịu được tải máy dev (NT1-05)

- **Bước tái hiện:** clone `e864e6b`, stack `dwqa`, env như mục 2 (không đặt `SMTP_HOST`), `powershell -File qa/tools/e2e-runs.ps1 -Runs 3 -Workers 2` (= `pnpm test:e2e --workers=2` ba lần liên tiếp, ghi CPU mỗi 2 s).
- **Mong đợi:** NT1-05 – ba lượt `pnpm test:e2e` liên tiếp xanh thật (`retries: 0`).
- **Thực tế:** integration 215/215 cả 3 lượt; Playwright đỏ cả 3 lượt. 26 test bỏ qua mỗi lượt là spec màn Game ở Firefox/WebKit (QA-P1-13).

  | Lượt | Playwright | Spec lỗi (lý do) | CPU cả máy: trung bình / % thời gian ≥ 90 % |
  |---|---|---|---|
  | 1 | 64 đạt, 3 lỗi, 16,2 phút | `world-hud` (trung vị HUD 676 ms > 500); `world-portal (a)` (2144 ms > 2000); `world-presence` (`page.goto` quá 30 s) | 92 % / 77 % |
  | 2 | 62 đạt, 5 lỗi, 18,5 phút | `mobile-landscape` MOB-02 ("không có đoạn đi bộ trong snapshot"); `world-hud` (HUD không đổi trong 5 s); `world-portal (c)` (`page.goto` quá 30 s); `world-prediction` (4 lần sửa > 2 px); `world-presence` (chờ quá 5 s) | 91 % / 78 % |
  | 3 | 64 đạt, 3 lỗi, 13,7 phút | `world-controls` CTL-01 (đỉnh nhảy theo snapshot = 0, không bắt được mẫu); `world-portal (c)` (lệch spawn 286 px: phím D vẫn giữ lúc hồi sinh); `world-prediction` (`page.goto` quá 30 s) | 88 % / 71 % |

- **Phân loại (theo lệnh của Prompt):**
  - Chạy riêng 6 spec có ngưỡng thời gian, `--project=chromium --workers=1`, 3 lượt: 11/12, 11/12, 10/12. `world-hud` lỗi cả 3 lượt (1006 / 724 / 1008 ms); `world-presence` lỗi 1 lượt (despawn 2726 ms > 2000). `world-controls`, `world-portal`, `world-prediction`, `mobile-landscape` xanh 3/3. CPU 97–99 %.
  - Chạy riêng `world-hud` + `world-presence`, `--repeat-each=3`: `world-hud` lỗi 3/3 (1961 / 1863 / 2200 ms), `world-presence` lỗi 1/3 (3832 ms). CPU 99 %.
- **Vì sao máy bận dù chỉ một worker:** lúc 15:28 máy có 18 tiến trình node, gồm 2 lượt `vitest` của session Code chạy trong `D:\nro` (14 tiến trình worker), Claude app khoảng 21 % CPU, Windows Defender khoảng 16 %, VM Docker/WSL khoảng 12 %. Khi QA không chạy gì, CPU vẫn ở 80–100 %. Máy dev 4 nhân 8 luồng bị chia cho nhiều session nên không có lúc "máy rảnh".
- **Bằng chứng phần game vẫn đúng:**
  - Đo HUD bằng script QA lúc máy nhẹ (13 giờ): 468 / 237 / 281 ms. Lúc tải như trên (15 giờ 30): 919 / 660 / 1007 ms.
  - Cùng lúc đó, tầng socket (dev tool → `player:stats`) chỉ 207–218 ms. Phần chậm thêm nằm ở luồng chính của trình duyệt: Chromium headless dựng hình bằng phần mềm, fps chỉ 9–18 khi máy bận.
  - Tốc độ, đỉnh nhảy, ngân sách D-35 và thời gian qua cổng (≤ 1216 ms) đều đạt khi đo theo tick server.
- **Kết luận:** game đạt NT1-19, NT1-33 khi client không bị bỏ đói CPU. Lỗi nằm ở bộ test: cổng nghiệm thu chứa ngưỡng đồng hồ cứng (≤ 500 ms, ≤ 2 s, ≤ 2 lần sửa), hết giờ cố định (`page.goto` 30 s, poll 5 s) và hai chỗ race (thả phím trước khi hồi sinh, bắt mẫu snapshot lúc nhảy). Nên trên máy dev đang dùng chung, gate đỏ gần như mọi lượt. Mức Major vì NT1-05 không thể đạt và một gate luôn đỏ sẽ che lỗi thật. Không phải Blocker vì chức năng đã kiểm độc lập.
- **File:** `D:\dw-qa\m3-e2e-run{1,2,3}.log`, `m3-e2e-summary.txt`, `m3-e2e-cpu.csv`, `m3-pw1-run{1,2,3}.log`, `m3-pw1-summary.txt`, `m3-pw-hud-run1.log`, `m3-ui-hud-load.json`.
- **Gợi ý (trưởng dự án chọn):**
  - Tách các phép đo ngưỡng thời gian ra một project hoặc tag `@perf`, không nằm trong `pnpm test:e2e`; chạy riêng khi máy rảnh, kèm số CPU. Trong gate chỉ giữ phần kiểm chức năng.
  - Hoặc trong gate đo theo tick/frame server thay cho đồng hồ trang, và nới hết giờ mở trang khi CPU bận.
  - Sửa hai race: `world-portal (c)` thả phím ngay khi bắt đầu rơi, hoặc kiểm vị trí theo `map:enter.spawn` thay cho vị trí dự đoán sau khi hồi sinh; `world-controls` lấy đỉnh nhảy từ `recentStepY` khi không có mẫu snapshot.
  - Hoặc ghi vào NT1-05 điều kiện máy khi chạy gate (cần D-xx mới).

### QA-P1-13 – Minor – Mọi spec E2E màn Game M3 chỉ chạy trên Chromium, tài liệu không ghi

- **Bước tái hiện:** xem 26 test bị bỏ qua trong log Playwright của pha F.
- **Mong đợi:** phạm vi E2E theo trình duyệt được ghi trong tài liệu. Trình duyệt hỗ trợ gồm Chrome/Edge/Firefox và Safari iOS 16+ (MASTER_SPEC Phần 18, ROADMAP mục 3.1); `test:e2e` cài cả `chromium firefox webkit` (NT1-05).
- **Thực tế:** 13 test × 2 trình duyệt bị `test.skip` với lý do "Spec nặng chỉ chạy trên Chromium (T4)": `world-*` (`controls`, `portal`, `prediction`, `presence`, `camera`, `audio`) và `mobile-landscape`. Màn Game không có kiểm E2E tự động nào trên Firefox/WebKit. Mã "T4" không có định nghĩa trong `docs/`.
- **Đối chứng của QA:** `qa/e2e/m3-browsers.mjs` chạy được trên Firefox và WebKit, 10/10 đạt: vào game, giữ D 1,5 s (server và dự đoán khớp, 0 lần sửa), nhảy 104 / 98,8 px, phím C mở/Esc đóng, không lỗi console. Ở headless, fps chỉ 17,7 (Firefox) và 9,6 (WebKit).
- **Gợi ý:** ghi quyết định "spec nặng chỉ chạy Chromium" vào ROADMAP mục 3.1 hoặc ASSUMPTIONS; giữ một spec khói nhẹ (vào game, đi, nhảy, mở cửa sổ) chạy trên cả 3 trình duyệt.

### Lỗi Code báo: thư quên mật khẩu tới sai thứ tự – KHÔNG TÁI HIỆN ĐƯỢC

- **Cách thử:** `qa/api/m3-reset-race.mjs`. Mỗi vòng: tài khoản mới, bắn N yêu cầu `POST /api/auth/forgot-password` cùng lúc, chờ đủ N thư trong Mailpit, xếp theo thời điểm Mailpit nhận, đặt lại mật khẩu bằng token của thư tới cuối. Thư tới cuối trả `RESET_TOKEN_INVALID` thì tính là tái hiện.
- **Kết quả:**
  - N = 3 (mức mặc định 3/giờ/email), 10 vòng: 0/10.
  - N = 10 (nới `RL_FORGOT_PER_HOUR_PER_EMAIL`), 30 vòng: 0/30.
  - Thư tới sau cùng luôn mang token duy nhất còn hiệu lực; các thư cách nhau 22–101 ms; DB và Mailpit nhất quán với A-182.
- **Lần chạy giữa bị loại:** có một lượt báo "1/10", nhưng do chính script QA xếp mốc thời gian theo chuỗi (Mailpit ghi `20.5Z` cho 20,500 s). Lượt khác bị 429 vì hết giới hạn reset 10/giờ/IP. Script đã sửa (xếp theo số, chỉ tính mã `RESET_TOKEN_INVALID`) và đã chạy lại.
- **Ghi chú rủi ro (không phải bug):**
  - Mọi thư trong một đợt có header `Date` trùng nhau tới từng giây, nội dung thư không ghi giờ yêu cầu. Ứng dụng mail xếp theo `Date` sẽ xếp các thư này tuỳ ý, nên người dùng có thể mở nhầm thư cũ (link đã bị vô hiệu). Đây có thể là điều Code thấy.
  - Mailpit cục bộ không tạo được độ trễ SMTP lệch nhau như máy chủ thư thật, nên QA không loại trừ được hoàn toàn trường hợp giao thư đảo thứ tự ở môi trường thật.
  - Đề xuất: ghi giờ yêu cầu trong thư; hoặc khi đã có token chưa dùng trong vài giây gần đây thì gửi lại đúng token đó thay vì tạo token mới.

### Ghi chú (không phải bug)

- **D-35, biên độ kick speedhack 1,5×:** vi phạm `INPUT_OVER_BUDGET` được tính cách nhau 1,0–1,1 s (trần 1 vi phạm/1000 ms cộng độ hạt tick 50 ms), nên 10 vi phạm trải 9,5 s, vừa lọt cửa sổ `VIOLATION_WINDOW_MS` 10 s (kick ở 12,4 s). Nếu server bận làm khoảng cách vượt 1,11 s thì không bao giờ đủ 10 vi phạm trong 10 s và client nhanh 1,5 lần không bị kick. Không có lợi về tốc độ (ngân sách vẫn giữ 220 px/s), nên chỉ ghi để trưởng dự án biết.
- **Script QA:** lần chạy đầu ca budget báo sai vì `setInterval(1000/30)` của Node trên Windows chỉ chạy khoảng 21 lần/giây (độ phân giải timer 15,6 ms; R1-02 của ROADMAP nói cùng hiện tượng phía server). Script đã đổi sang gửi theo lịch có bù (`paced()`), lần chạy lại gửi đúng 29,94 input/s. Không phải lỗi sản phẩm.
- **Đo tốc độ trong UI khi máy bận:** đo Δx giữa hai lần đọc `__DW_DEBUG__` cho kết quả lệch 2–4 % lúc CPU 92–100 % (input tới server thành đợt, D-35). Script QA đã đổi sang đọc mọi frame `world:snapshot` qua CDP và đo theo bước mỗi tick như A-275; kết quả đúng 11 px và 5,5 px mỗi bước.
- **Lời nhắn về script M2:** không script nào của QA dùng `game-character` (đã tìm trong `qa/` và `docs/qa/`); không cần sửa.

## 8. Mỹ thuật nhân vật theo D-48

### 8.1 Cách chụp

`qa/e2e/d48-art.mjs` chụp `char-create-preview` qua UI thật cho đủ 288 tổ hợp (3 tộc × 2 giới × 4 kiểu tóc × 4 màu tóc × 3 màu áo, `reducedMotion` để đứng ở IDLE frame 0): 288 texture key khác nhau. Bảng tổng hợp, lineup, ảnh phóng và bảng animation vẽ bằng chính hàm preview của client (`drawCharacterPreview`, import qua Vite dev), nên cùng pixel với preview. IoU bóng đen tính trên mặt nạ alpha của mọi frame GĐ1 (20 frame).

### 8.2 Điều cấm (D-41, D-47, D-48, LEGAL mục 4) và yêu cầu D-48

| Điều | Kết quả |
|---|---|
| Võ phục cam phối áo lót/đai/cổ tay lam, mọi tộc | Không có. Áo: Nhân Tộc đỏ thẫm `#c0263a`/lam chàm `#3346a8`/xanh rêu `#5b8a3c`; Linh Tộc trắng ngà/tím nhạt/lam đêm; Huyết Tộc đen sắt/xám thép/đồng sẫm `#6e4a2c` (nâu, viền đen, không có lam) |
| Nhân Tộc không cam ở màu chính, đai, viền | Đạt (viền, đai trắng hoặc đen) |
| Tóc vàng/hoàng kim | Không màu tóc nào vàng/hoàng kim trong 12 màu (Nhân Tộc đen ánh lam, nâu hạt dẻ, đỏ son, lam đậm; Linh Tộc trắng bạc, tím, ngọc lam, lam đậm; Huyết Tộc đen ánh tím, đỏ thẫm, bạc, trắng tro) |
| Tóc đen nhiều chỏm nhọn toả đều | Không vi phạm câu chữ: Nhân Tộc tóc 0 màu đen có 4–5 chỏm ở đỉnh và sau đầu, mái trước phẳng, vuốt về sau (`_zoom_idle_9x.png`); xem đánh giá ở 8.4 |
| Tóc dựng thẳng kiểu ngọn lửa | Không có |
| Linh Tộc không da xanh lá, không ăng-ten | Đạt (da bạc oải hương `#d2cbeb`; tóc 3 có chỏm nhỏ phía sau, không thành vật nhô) |
| Huyết Tộc không đuôi, không thiết bị đo ở mắt, không giáp vai đối xứng | Đạt (giáp xương + da thuộc chỉ ở vai sau) |
| D-48: chibi, mắt to có điểm sáng, mày xếch, viền chọn lọc, cel-shading, IDLE thế thủ nhún, RUN đổ người, JUMP co gối, FALL dang tay, băng cổ tay/cổ chân, đai 2 vạt, khăn trán (Nhân Tộc tóc 1), bảng màu áo theo D-48 | Đạt, xem `_anim_*.png`, `_lineup_idle.png` |
| IoU bóng đen giữa các tộc (A-185, A-283: trung bình ≤ 0,82, lớn nhất ≤ 0,87) | Trung bình 0,708–0,788, lớn nhất 0,811–0,861: đạt |

### 8.3 Ba nhận xét cũ từ M2

| Nhận xét | Kết quả |
|---|---|
| Da tối Nhân Tộc ngả cam | **Đã cải thiện.** Da gốc đổi sang `#e9c9b8` (sáng, ấm). Còn lại: sắc độ tối `#db8b79` (hue 11°, S 58 %) và viền da `#85281e` (hue 6°, S 63 %, L 32 %) bão hoà, nên cẳng tay và nắm đấm vẫn đọc thành mảng đỏ hồng/đỏ gạch, chói nhất trên người khi mặc áo lam hoặc áo rêu (`human_male_h0_c0_o1.png`, `_zoom_idle_9x.png`). Không còn là "cam" và không phạm D-41 (D-41 nói về trang phục); đề xuất giảm bão hoà viền và sắc độ tối của da |
| Sừng Huyết Tộc mảnh | **Đã sửa.** Sừng màu xương `#cdbf9f`, gốc 2 pixel, cao 3 và 2 hàng, đè lên tóc ở mọi kiểu tóc, đọc rõ ở preview. Ở cỡ trong game (zoom 1,2 ở 1366×768) hai sừng chỉ còn vài pixel, trông như hai chốt hơn là sừng cong, nhưng vẫn nhận ra |
| Nam/nữ Linh Tộc khó phân biệt | **Đã cải thiện.** Nữ có áo choàng tới mắt cá, xoè, kéo đuôi; tóc tới hông. Nam có vạt khăn bay sau lưng, vạt choàng tới gối. IoU nam~nữ trung bình 0,853 (kiểu tóc 0..3: 0,860 / 0,820 / 0,876 / 0,856), thấp hơn Nhân Tộc 0,888 và Huyết Tộc 0,899, khớp A-283. Tôi không đồng ý rằng hai giới chỉ khác độ dài tóc: chiều dài và độ xoè áo choàng khác rõ ở nửa dưới bóng đen. Nhưng kiểu tóc 2 vẫn còn 0,876, và ở cỡ trong game phần khác chỉ còn vài pixel |

### 8.4 Đánh giá độc lập

- **Nam và nữ Huyết Tộc gần như giống hệt.** Tôi đồng ý, và số đo xác nhận: IoU nam~nữ 0,883–0,912 theo kiểu tóc (IDLE frame 0: 0,897–0,922), cao nhất trong ba tộc và cao hơn cả độ giống nhau giữa hai tộc khác nhau (0,71–0,79). Trên `_sheet_blood.png`, hàng nữ chỉ khác hàng nam ở mảng tóc (rõ nhất ở kiểu 1) và 1 pixel lông mi; vai, giáp, tay, chân như nhau. ASSETS mục 4.2 chỉ yêu cầu "vai hẹp hơn, đầu rộng hơn 1 pixel, tóc dài hơn", nên đây không phải lỗi so với tài liệu. Nhưng người chơi bấm "Nữ" gần như không thấy preview đổi. Đề xuất cho Q-04: thêm dấu hiệu giới tính ở thân cho Huyết Tộc, như đã làm cho Linh Tộc.
- **Nam và nữ Nhân Tộc:** IoU 0,855–0,923. Nữ chỉ khác ở tóc và lông mi; kiểu tóc 3 (0,923) gần như trùng.
- **Tính nguyên bản của Nhân Tộc:** Preset mặc định (tóc 0 đen nhọn hất ra sau, võ phục đỏ thẫm viền trắng, đai trắng, băng cổ tay, thế thủ hai nắm đấm) đúng câu chữ LEGAL mục 4 và D-41/D-47. Tôi cũng không nhận ra nó chép một nhân vật cụ thể nào. Nhưng đây là khuôn mẫu "võ sĩ thiếu niên" quen thuộc nhất của anime và game đối kháng: tóc đen nhọn, áo võ đỏ-trắng, thêm khăn trán trắng ở kiểu tóc 1. Không có chi tiết nào khiến người xem nhận ra ngay đây là Dragon World. Linh Tộc (da bạc oải hương, rune ngọc lam, áo choàng tu sĩ) và Huyết Tộc (da xám tro, vân đỏ, sừng, giáp xương một vai) có nét riêng; Nhân Tộc thì chưa. Rủi ro là bị chê "na ná", không phải vi phạm bản quyền. Đề xuất để trưởng dự án quyết ở Q-04:
  - đổi preset mặc định của Nhân Tộc khỏi tổ hợp tóc đen nhọn + áo đỏ (ví dụ tóc 2 hoặc 3, áo lam chàm);
  - thêm một chi tiết nhận diện riêng cho võ phục Nhân Tộc (hoạ tiết thêu, kiểu cổ, phụ kiện).
- **Ghi chú nhỏ:** Linh Tộc tóc trắng bạc (màu 0) trên da bạc và áo trắng ngà (áo 0) có độ tương phản thấp, mặt khó đọc ở 1×.

## 9. Ca chưa viết được script hộp đen (cập nhật từ khung chuẩn bị)

| Ca | Tình trạng ở M3 |
|---|---|
| WLD-16 (minLevel) | Vẫn không tạo được từ ngoài (hai portal thật `minLevel` = 1). Đã đọc test integration `portal`: fixture `minLevel` 10, kiểm đẩy lùi, `vx` 0, thông báo "Cần đạt cấp 10 để vào Đồng Cỏ Gió", `ttlMs` 4000, 1–3 lần trong 2,5 s; kết quả chạy ở pha F |
| CHAT-11 | Đã chạy được: `chat:send` trước `map:ready` → ack `NOT_IN_GAME` |
| HUD-07, HUD-08, MOB-02, MOB-08 | Đã tự động hoá nhờ testid và hằng số mới (A-226, A-227, A-235, A-266); đã đối chiếu với MASTER_SPEC Phần 17/18 và ASSUMPTIONS, không chỉ theo lời Code |

TEST_PLAN lên bản 0.4: WLD-05, WLD-17 dùng hố `windy_meadow` (A-214); HUD-07, HUD-08, MOB-02, MOB-08 theo testid và hằng số M3.

## 10. Quét bản quyền và tham chiếu

| Máy quét | Phạm vi | Kết quả |
|---|---|---|
| `pnpm lint:copyright` (của dự án) | bản clone `e864e6b` + file QA và ảnh mới | 1035 file, không có kết quả, exit 0 |
| `qa/static/copyright-scan.mjs` (QA, cách so khớp LEGAL mục 2 và 5) | như trên | Danh sách A: 0; B: 0; C (cảnh báo của QA, duyệt tay): 19. Ở file QA mới chỉ có 1 cảnh báo giả trong dữ liệu nhị phân của ảnh `game_touch_740x360.png`. `TEST_PLAN.md` dòng 162 vẫn là cảnh báo giả cũ từ M2 (hai từ vô hại liền nhau ghép thành chuỗi con) |
| `qa/static/doc-refs.mjs` | 18 file tài liệu | 0 liên kết/mục lỗi, 0 mã không có định nghĩa (D-01..D-48, A-01..A-284) |

## 11. Ảnh, log và script

| File | Nội dung |
|---|---|
| `docs/qa/screens/m3/{race}_{giới}_h{0..3}_c0_o{0..2}.png` | 72 ảnh preview qua UI (màu tóc 0), cùng cách chụp với bộ M2 |
| `docs/qa/screens/m3/_sheet_{human,spirit,blood}.png` | Bảng tổng hợp mỗi tộc: hàng = giới × kiểu tóc, cột = màu tóc × màu áo (đủ 96 tổ hợp/tộc) |
| `docs/qa/screens/m3/_lineup_idle.png`, `_zoom_idle_9x.png` | 3 tộc × 2 giới × 4 kiểu tóc; ảnh phóng 9× vài preset |
| `docs/qa/screens/m3/_anim_{race}.png` | Mọi frame IDLE/WALK/RUN/JUMP/FALL theo giới × kiểu tóc |
| `docs/qa/screens/m3/game_*.png` | Trong game: spawn, HUD 3 độ phân giải, cửa sổ C/M, mini-map, `windy_meadow`, cảm ứng 740×360, menu cảm ứng, màn dọc |
| `D:\dw-qa\m3-art\all\` | đủ 288 ảnh preview (ngoài repo) |
| `D:\dw-qa\m3-*.json`, `m3-*.log`, `m3-e2e-*` | kết quả script, log server từng pha, log và CPU của 3 lượt e2e (ngoài repo) |
| `qa/socket/m3-socket.mjs`, `qa/api/m3-devtools.mjs`, `qa/api/m3-reset-race.mjs`, `qa/e2e/m3-ui.mjs`, `qa/e2e/m3-ui-lib.mjs`, `qa/e2e/d48-art.mjs`, `qa/lib/*.mjs`, `qa/tools/*` | script QA dùng trong buổi này |

## 12. Dọn dẹp

- Mọi server QA tự bật (pha A: `pnpm dev`; C, D, E, I, R: `node dist/main.js` qua `run-phase.ps1`; Playwright `webServer` ở pha F) đã tắt; không còn tiến trình nào chạy từ `D:\dw-qa`, cổng 13000/13001/15173/15180 trống.
- `docker stop dwqa-postgres-1 dwqa-redis-1 dwqa-mailpit-1` (Postgres thoát mã 137 vì vượt 10 s chờ mặc định của `docker stop`; volume giữ nguyên, lần bật sau Postgres tự phục hồi WAL). Không `down -v`. Container `dragonworld-*` và `dna-*` không bị đụng.
- Dữ liệu QA còn trong volume `dwqa`: các tài khoản `qa_*`; DB `dragonworld_test` và Redis `/1` do `resetTestData()` của e2e dọn ở lượt sau.
- `apps/server/.env` của bản clone đang để cấu hình pha R3 (chỉ ở bản clone). Lần sau chạy lại `node qa/tools/mkenv.mjs .` để về cấu hình chuẩn.
- Không commit; không chạy gì trên working tree `D:\nro` (chỉ ghi file vào `qa/` và `docs/qa/`).
