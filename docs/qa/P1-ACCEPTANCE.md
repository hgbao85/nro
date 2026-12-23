KẾT LUẬN NGHIỆM THU GĐ1 (QA, commit `ba99c01`): KHÔNG ĐẠT – 49/51 tiêu chí Đạt, NT1-23 và NT1-30 Không đạt; lỗi mới: 0 Blocker, 2 Major (QA-P1-16, QA-P1-18), 1 Minor (QA-P1-17). QA-P1-14 và QA-P1-15 đã sửa.

# Nghiệm thu GĐ1 – báo cáo độc lập của QA

| Mục | Giá trị |
|---|---|
| Người kiểm | QA (session "QA – kiểm thử Dragon World") |
| Commit kiểm | `ba99c01` (M5 `338e242`, `ed5806d`, báo cáo `ba99c01`); chưa có D-53..D-56 trong code, nên số NT1-23, NT1-30 ở đây là số nền trước khi sửa (D-54, D-55) |
| Bản checkout | 2 clone sạch: `D:\dw-qa\g1` (kiểm tĩnh, gate × 3, perf × 10, tải, NET-11, refresh, cắt mạng) và `D:\dw-qa\g1b` (demo NT1-01, NT1-03, checklist 5.6, âm thanh, cgu-4, `seed:bots`) |
| Stack | Docker Compose project `dwqa` (container có sẵn), volume giữ lại; không đụng `dragonworld-*` |
| Ngày chạy | 2026-12-18 (bắt đầu; lượt gate đầu bị dừng giữa chừng, không tính) và 2026-12-23 (toàn bộ số trong báo cáo) |
| Phạm vi | Toàn bộ TEST_PLAN 0.5 cho NT1-01..NT1-51; đối chiếu số của `docs/reports/PHASE-1-DEV-REPORT.md`; 11 việc Prompt giao ngày 18/12 và cập nhật D-53..D-56 ngày 23/12 |

## 1. Tóm tắt

- **NT1-05: ĐẠT.** 3 lượt `pnpm test` liên tiếp xanh trên clone sạch với cấu hình gate của A-383: mỗi lượt unit 2 392, integration 265, Playwright 188 đạt + 7 bỏ qua (A-350); 0 lần WebKit chết dù phần mềm âm thanh của A-383 vẫn chạy. Docker tắt: `pnpm test:unit` xanh; `pnpm test:e2e` báo lỗi rõ sau 18 s, không treo.
- **NT1-23: KHÔNG ĐẠT, 8/10** (máy rảnh, CPU trung bình 42–47 %).
  - Lượt 6 trượt (a): 1/2 413 mẫu ngoài 70–130 ms.
  - Lượt 7 trượt (c): một cửa sổ 1 s ở cả hai trang, A 6,5 FPS và B 2,9 FPS cùng lúc.
  - (b), (d) đạt ở cả 10 lượt; lệch người khác lớn nhất 21,7–31,5 px. Ghi là QA-P1-18 (Major); Code đo được 7/10.
- **NT1-30: KHÔNG ĐẠT trong phép thử hộp đen của QA** (QA-P1-16, Major). Cắt mạng 5 s bằng proxy, server thấy `transport close` ngay, client thật tự nối lại theo lịch backoff. Kết quả: nối lại sau 9,8–11,8 s (1 lượt 5,5 s), chỉ **4/8 lượt `resumed: true`**. Test e2e NT1-30 của Code giữ lần nối lại ở CONNECTING rồi thả đúng lúc hết 5 s, nên không đi qua lịch backoff thật. Đây cũng là số nền của D-55.
- **Tải: NT1-38 và NT1-37 ĐẠT**, chạy đúng lệnh README.
  - Tick 19,92–20,07 Hz, 0 tick > 25 ms. Byte xuống 6 643 B/s (20 bot) và 8 529 B/s (30 bot) mỗi client; byte lên 771 B/s.
  - tickMs từ log server: p50/p95/p99 trung vị 1,68/5,69/6,87 ms (20 bot), 1,50/2,57/3,18 ms (30 bot).
  - (d) dưới tải: 31,1 px (20 bot) và 30,8 px (30 bot), ngưỡng 33.
- **NT1-01: ĐẠT.** Clone sạch, 4 lệnh README: compose 2,4 s, install 69,5 s, bootstrap 14,3 s, `pnpm dev` sẵn sàng sau 20 s.
- **Checklist ROADMAP 5.6 (3 mục D-56 giao cho QA): ĐẠT, có ảnh.** Logo + nền; đăng ký A; 3 nhân vật 3 tộc, đủ hai giới tính; nhân vật thứ 4 bị chặn; xoá bằng cách nhập đúng tên rồi tạo lại cùng tên.
- **Âm thanh qua cổng:** `audio.music` là `null` khoảng 1,9–2,0 s mỗi lần qua cổng rồi đúng bài của map mới, không phát chồng. Đúng thiết kế (ARCHITECTURE 6.5 bước 4, A-257), không phải lỗi; khoảng lặng dài hơn số ~300 ms Code thấy. Trưởng dự án nghe để quyết.
- **D-52 / NET-11: ĐẠT.** PostgreSQL dừng → Ctrl+C → mã 1 sau 14,1 s, log liệt kê nhân vật chưa lưu. Đối chứng: mã 0 sau 2,1 s.
- **Retest:**
  - QA-P1-14 đóng theo D-53. Refresh trễ 17 s thì client chờ và ở lại game. Mất hẳn phản hồi thì về Đăng nhập với "Phiên đăng nhập đã kết thúc, vui lòng đăng nhập lại.", không còn "Máy chủ đang gặp sự cố".
  - QA-P1-15 đóng: joystick đi 319 px khi ô chat còn focus (trước là 0 px).
- **NT1-40, NT1-46: ĐẠT.** `pnpm scan:bundle` sạch; script quét riêng của QA cũng không thấy `__DW_DEBUG__`, source map hay giá trị secret.
- **Lỗi mới nhỏ:** `pnpm bootstrap` hoặc `pnpm db:seed` chạy khi `pnpm dev` đang chạy thì lỗi `EPERM` (QA-P1-17, Minor; Code đã nêu ở mục 8 dòng 20 nhưng README chưa cảnh báo).

## 2. Môi trường

| Thành phần | Giá trị |
|---|---|
| Máy | Windows 11 Home 10.0.26300, Intel i5-10300H (4 nhân, 8 luồng), RAM 15,8 GB, Intel UHD (ANGLE D3D11) |
| Phần mềm | Node v22.13.0, pnpm 9.15.9, Docker Engine 29.1.3; Playwright Chromium, Firefox, WebKit theo lockfile của `ba99c01` |
| Stack QA | Postgres `127.0.0.1:15432` (DB `dragonworld`, `dragonworld_test`, `dragonworld_demo`), Redis `16379`, Mailpit SMTP `11025` / API `18025` |
| Server/client QA | `:13000` / Vite `:15173`; client qua proxy `:15174` → `:13002` → `:13000` (refresh chậm, cắt mạng) |
| Gate/perf | `DW_E2E_SERVER_PORT=13001`, `CLIENT_PORT=15180`, DB `dragonworld_test`, Redis `/1` |
| Lúc đo perf/tải | Không có việc nặng nào khác của QA; CPU nền trước loạt perf 16–26 %, trước tải 14–15 % |

## 3. Bảng tiêu chí NT1-01..NT1-51

"Gate QA ×3" = test tương ứng xanh ở cả 3 lượt `pnpm test` của QA (mục 4), trên Chromium, Firefox, WebKit khi spec chạy cả ba. "x10" = loạt 10 lượt `pnpm test:perf` của QA (mục 5). Số trong cột QA là nhỏ nhất–lớn nhất của 10 lượt.

| Mã | QA | Code | Bằng chứng QA |
|---|---|---|---|
| NT1-01 | Đạt | Đạt | Clone sạch `g1b`: compose 2,4 s, install 69,5 s, bootstrap 14,3 s (DB mới), `pnpm dev` server nghe sau 20 s (watch khởi động lại 1 lần, 25 s), Vite 1,1 s; màn Đăng nhập có logo và nền (ảnh 01). Sai lệch: compose cần `-p dwqa` + cổng `DW_*`, `.env` tạo trước (mục 13) |
| NT1-02 | Đạt | Đạt | `node dist/main.js` từ thư mục trống, không `.env`: `/health` 200 sau 2,1 s (`db: up`, `redis: up`), không sinh file; production thiếu secret: mã 1, chỉ in tên biến; gate QA ×3 |
| NT1-03 | Đạt | Đạt | Lần 2 trên `g1b`: compose mã 0, bootstrap mã 0 (12,3 s): "giữ nguyên, không ghi đè", "No pending migrations", "Tài khoản admin đã có"; hash `.env` không đổi. Xem QA-P1-17 (bootstrap khi `pnpm dev` đang chạy) |
| NT1-04 | Đạt | Đạt | typecheck 0 lỗi; lint 0 lỗi, 8 cảnh báo `max-lines`; format:check 0; `pnpm build` mã 0 (28 s) |
| NT1-05 | Đạt | Đạt | 3/3 lượt `pnpm test` liên tiếp xanh (mục 4); Docker Desktop tắt thật (không do QA): unit 2 392 đạt; `test:e2e` khi dừng stack QA: mã 1 sau 18,1 s, "prisma migrate deploy thất bại (Docker đã chạy chưa?)" + P1001 |
| NT1-06 | Đạt | Đạt | Gate QA: `physics/**` 100 % dòng (314/314), `modules/auth/**` 96,66 % (1219/1261) |
| NT1-07 | Đạt | Đạt | Gate QA ×3; checklist: đăng ký qua "Xem điều khoản" → "Tôi đồng ý" → vào thẳng Tạo nhân vật (ảnh 02, 03) |
| NT1-08 | Đạt | Đạt | Gate QA ×3 |
| NT1-09 | Đạt | Đạt | Gate QA ×3; thấy thật `RL_REGISTER_PER_HOUR_PER_IP` = 5 trả 429 khi QA đăng ký nhiều lần trong ngày |
| NT1-10 | Đạt | Đạt | Gate QA ×3; refresh client thật qua proxy (mục 9.3) |
| NT1-11 | Đạt | Đạt | Gate QA ×3 |
| NT1-12 | Đạt | Đạt | Gate QA ×3; màn Đăng nhập hiện "Bảo trì định kỳ" và "Lễ hội Bình Minh" từ seed (ảnh 01) |
| NT1-13 | Đạt | Đạt | Gate QA ×3 |
| NT1-14 | Đạt | Đạt | Gate QA ×3; checklist: thứ 4 → "Bạn đã có đủ số nhân vật tối đa…", vẫn 3/3; xoá chỉ bật khi gõ đúng tên; tạo lại cùng tên được (ảnh 07–11) |
| NT1-15 | Đạt | Đạt | x10: preview 17,3–44,4 ms (≤ 100); checklist: HUMAN nam, SPIRIT nữ, BLOOD nam (ảnh 08) |
| NT1-16 | Đạt | Đạt | Gate QA ×3 (unit) |
| NT1-17 | Đạt | Đạt | x10: chạy 220 px/s, đi bộ 110 px/s, đỉnh nhảy lệch 0 px; gate QA ×3 (golden run C/F/W) |
| NT1-18 | Đạt | Đạt | Gate QA ×3 |
| NT1-19 | Đạt | Đạt | x10: lần đầu 654,8–723,1 ms; chậm nhất trong 20 lượt 673,8–726,2 ms (≤ 2000) |
| NT1-20 | Đạt | Đạt | Gate QA ×3; x10 10 vòng qua lại 10/10 |
| NT1-21 | Đạt | Đạt | Gate QA ×3 |
| NT1-22 | Đạt | Đạt | x10: A thấy B −12–45 ms, B thấy A 3–46 ms |
| NT1-23 | **Không đạt** | Không đạt | x10: 8/10 (mục 5, QA-P1-18) |
| NT1-24 | Đạt | Đạt | Gate QA ×3; x10 10/10 |
| NT1-25 | Đạt | Đạt | x10: 2,3–16 ms; tick gỡ − tick chạm cổng = 0 ở 10/10 |
| NT1-26 | Đạt | Đạt | Gate QA ×3 |
| NT1-27 | Đạt | Đạt | Gate QA ×3 (ghi 12 s mặc định) |
| NT1-28 | Đạt | Đạt | Gate QA ×3 |
| NT1-29 | Đạt | Đạt | x10: 32–94 ms (≤ 1000) |
| NT1-30 | **Không đạt** | Đạt | Hộp đen QA cắt mạng 5 s: 4/8 `resumed: true` (mục 9.1, QA-P1-16). Phần còn lại đạt: gate QA ×3; đóng tab → người khác thấy biến mất x10 3–52 ms |
| NT1-31 | Đạt | Đạt | NET-11: PG dừng → mã 1; đối chứng mã 0, vào lại lệch 0 px (mục 9.2); gate QA ×3 (`persistence-process`); 2 lượt tải 300 s có autosave: 0 tick > 50 ms |
| NT1-32 | Đạt | Đạt | Gate QA ×3 |
| NT1-33 | Đạt | Đạt | x10: 35,6–67,3 ms (≤ 500) |
| NT1-34 | Đạt | Đạt | Gate QA ×3; âm thanh qua cổng đúng bài, không chồng (mục 8.2) |
| NT1-35 | Đạt | Đạt | x10: dừng sau mất focus 0 ms; gate QA ×3 |
| NT1-36 | Đạt | Đạt | Gate QA ×3 (`mobile-landscape` C/F/W, `mobile-touch-cdp` Chromium); QA-P1-15 đã sửa |
| NT1-37 | Đạt | Đạt | `pnpm bots … --observer mobile` mã 0, `criteria['NT1-37'].status = pass` (mục 6) |
| NT1-38 | Đạt | Đạt | `pnpm bots --count 20 …` mã 0, `criteria['NT1-38'].status = pass` (mục 6) |
| NT1-39 | Đạt | Đạt | Gate QA ×3; 2 lượt tải đọc `/api/dev/metrics`: 0 lần đọc lỗi |
| NT1-40 | Đạt | Đạt | `pnpm scan:bundle` mã 0, 8 file, không phát hiện; quét riêng của QA cũng sạch; gate QA ×3 `debug-contract` C/F/W |
| NT1-41 | Đạt | Đạt | `SEED_BOT_COUNT=30 pnpm seed:bots` khi server đang chạy: mã 0 (tạo 30 tài khoản, 30 nhân vật), lần 2 mã 0 (tạo 0, cập nhật 30), 0 `EPERM`; gate QA ×3 |
| NT1-42 | Đạt | Đạt | Gate QA ×3 |
| NT1-43 | Đạt | Đạt | `pnpm-workspace.yaml` có `apps/*`, `packages/*`, `tools/load-bot`, `qa`; `git show --stat` của `338e242`, `ed5806d`, `ba99c01` trên `qa`, `docs/qa`: rỗng |
| NT1-44 | Đạt | Đạt | `pnpm lint` gồm `lint:copyright`: 1 364 file, 0 kết quả |
| NT1-45 | Đạt | Đạt | Clone `g1b` (`core.autocrlf=true`): `git ls-files --eol` 1 185 `i/lf`, 174 `-text`, 0 CRLF, 0 mixed; compose mã 0 |
| NT1-46 | Đạt | Đạt | `pnpm scan:bundle` không có giá trị 4 secret; quét riêng của QA cũng không; gate QA ×3 `http.int-spec` |
| NT1-47 | Đạt | Đạt | Lệnh README chạy được nguyên văn (tải chạy qua script đúng lệnh; compose cần `-p dwqa` vì máy có stack khác, mục 13). README thiếu cảnh báo của QA-P1-17 |
| NT1-48 | Đạt | Đạt | Gate QA ×3 |
| NT1-49 | Đạt | Đạt | Gate QA ×3 |
| NT1-50 | Đạt | Đạt | Gate QA ×3 |
| NT1-51 | Đạt | Đạt | Gate QA ×3; x10 (b) đóng tab 15–55 ms; nhánh dự phòng Firefox/WebKit được chấp nhận theo D-56 |

Tổng: **49 Đạt, 2 Không đạt** (NT1-23, NT1-30).

## 4. NT1-05 – gate × 3 và A-383

| Lượt | Giờ (UTC+7) | Mã | Tổng | Playwright | CPU trung bình / ≥ 90 % |
|---|---|---|---|---|---|
| 1 | 09:12–09:57 | 0 | 44,7 phút | 188 đạt, 7 bỏ qua (34,5 phút) | 80 % / 64 % mẫu |
| 2 | 09:57–10:38 | 0 | 40,9 phút | 188 đạt, 7 bỏ qua (31,2 phút) | 75 % / 57 % |
| 3 | 10:38–11:17 | 0 | 39,4 phút | 188 đạt, 7 bỏ qua (29,8 phút) | 75 % / 57 % |

- Mỗi lượt có: unit shared 516 + 1 bỏ qua, load-bot 115, server 613, client 934, tools 214; integration 30 file, 265 test.
- 60 test WebKit đạt mỗi lượt. Không lượt nào có "Target page, context or browser has been closed" hay "crashed". Ba dịch vụ của phần mềm âm thanh A-383 vẫn chạy.
- Log: `D:\dw-qa\g1-test-run{1,2,3}.log`, `g1-test-summary.txt`.
- Lần chạy 2026-12-18 bị dừng giữa integration (tác vụ nền bị dừng), không tính.

**Ý kiến về A-383.** Cấu hình gate (WebKit 1 worker, chạy sau Chromium và Firefox, `retries: 0`) cần ở máy này. Nó không che lỗi thật, vì:

- Không có thử lại.
- WebKit vẫn chạy đủ mọi spec.
- Nếu Chromium hoặc Firefox đỏ thì lượt đã đỏ, việc WebKit "did not run" không giấu được gì.

Cái giá chỉ là thời gian (30–35 phút phần Playwright). QA đề nghị chấp nhận A-383. Với NT1-05, có thể lấy 3 lượt xanh của QA ở trên làm bằng chứng, nên không cần quyết cách tính chuỗi test-13..15 của Code. `pnpm test:playwright` (ba trình duyệt cùng lúc) vẫn có thể gặp lỗi WebKit ở máy này, nhưng đó chỉ là lệnh tiện cho dev, không phải gate.

## 5. NT1-23 – perf × 10 (D-01, D-49) và @sla × 10

Lệnh: `qa/tools/e2e-runs.ps1 -Runs 10 -Workers 0 -Script test:perf -SaveFile test-results/perf-summary.json`, chạy liền 10 lượt từ 11:19 tới 12:22. Máy không chạy việc nào khác.

| Lượt | CPU tb / max | NT1-23 | (a) ngoài 70–130 / số mẫu | (a) p05 / p95 | (c) FPS thấp nhất A / B | (d) lệch người khác lớn nhất | (d) A lệch của mình |
|---|---|---|---|---|---|---|---|
| 1 | 42,0 / 88 % | Đạt | 0 / 2 417 | 88,5 / 99,5 ms | 59,5 / 59,5 | 30,6 px | 22 px |
| 2 | 42,0 / 100 % | Đạt | 0 / 2 420 | 83,5 / 98,5 | 58,5 / 58,5 | 24,1 | 22 |
| 3 | 43,1 / 100 % | Đạt | 0 / 2 415 | 84,5 / 98,5 | 97,2 / 97,4 | 21,7 | 11 |
| 4 | 43,4 / 92 % | Đạt | 0 / 2 421 | 89,5 / 98,5 | 100,6 / 100,8 | 31,5 | 22 |
| 5 | 46,4 / 100 % | Đạt | 0 / 2 414 | 84,5 / 98,5 | 100,9 / 100,5 | 21,8 | 22 |
| 6 | 43,7 / 100 % | **Trượt (a)** | **1** / 2 413 | 83,5 / 98,5 | 100,8 / 100,6 | 28,0 | 22 |
| 7 | 47,3 / 93 % | **Trượt (c)** | 0 / 2 416 | 84,5 / 98,5 | **6,5 / 2,9** | 21,8 | 22 |
| 8 | 41,7 / 89 % | Đạt | 0 / 2 422 | 84,5 / 99,5 | 99,3 / 98,8 | 29,6 | 22 |
| 9 | 43,4 / 100 % | Đạt | 0 / 2 422 | 83,5 / 98,5 | 100,7 / 100,9 | 27,7 | 22 |
| 10 | 45,2 / 94 % | Đạt | 0 / 2 417 | 90,5 / 98,5 | 100,8 / 100,8 | 29,5 | 22 |

- **Kết quả: 8/10.**
  - Lượt 6 trượt vế (a): 1 mẫu. Giá trị mẫu không có trong `perf-summary.json` và trace bị lượt sau ghi đè, nên không biết mẫu lệch lên hay xuống.
  - Lượt 7 trượt vế (c) ở cả A và B, cùng cửa sổ 1 s.
- (b) bước lớn nhất ≤ 11,6 px; `self.snaps` 0 ở mọi lượt.
- CPU cả máy trong 2 phút đo NT1-23: 39,5–49 %.
- FPS trần khoảng 59 ở lượt 1–2 và khoảng 100 ở lượt 3–10. Nhịp vẽ theo tần số quét màn hình, và tần số này đổi giữa chừng (có thể do nguồn điện hoặc chế độ màn hình của laptop). Ngưỡng 55 không bị ảnh hưởng.

**Các số của TEST_PLAN 5.6.1** (chỉ báo cáo, không phải ngưỡng):

| Số đo | 10 lượt |
|---|---|
| Frame cạn dữ liệu (`renderTick` vượt snapshot) và quãng dài nhất | A, B: 0 frame, 0 ms ở cả 10 lượt (CPU 39,5–49 %) |
| Mẫu `interpDelayMs` âm, nhỏ nhất | 0 mẫu ở cả 10 lượt |
| Frame bị loại (A-304) | Ngoài cửa sổ đo: mỗi trang 1 `welcome` + 1 `mapEnter`, khớp đúng số sự kiện thật (1 + 1); A có thêm 1 `spawn` ở lượt 2 và 7. Trong cửa sổ đo: 0 ở cả 10 lượt, 0 spawn/teleport thật |
| Lệch lúc nhảy/rơi lớn nhất | A (của mình): 30,8–59,2 px, anim JUMP/FALL (lượt 5, 7 là RUN lúc chạm đất). B (người khác): 55,0–78,8 px, anim FALL ở lượt 1–5, RUN/IDLE lúc chạm đất ở lượt 6–10; dy chiếm gần hết (50,7–75,2 px), đúng bằng quãng rơi trong khoảng trễ nội suy 100 ms |
| NT1-25 theo tick server | Tick gỡ − tick chạm cổng = 0 ở 10/10; 2,3–16 ms theo cách đo mới, −7…−1 ms theo cách cũ |

**@sla × 10** (cùng loạt): 12 test `@sla` và `world-prediction` (P1-42) đạt 10/10; chỉ NT1-23 8/10.

| Số đo | QA (10 lượt) | Code (x10) | Ngưỡng |
|---|---|---|---|
| NT1-15 preview đổi | 17,3–44,4 ms | 16,8–43,7 | ≤ 100 |
| NT1-17 chạy / đi bộ / đỉnh nhảy | 220 / 110 px/s / 0 px | như nhau | ≤ 2 px |
| NT1-19 lần đầu / chậm nhất 20 lượt | 654,8–723,1 / 673,8–726,2 ms | 656,8–741,4 / 705,6–741,2 | ≤ 2000 |
| NT1-22 A thấy B / B thấy A | −12–45 / 3–46 ms | −3–37 / 4–41 | ≤ 1000 |
| NT1-25 | 2,3–16 ms, 0 tick | 2–16 ms, 0 tick | ≤ 1000 |
| NT1-29 | 32–94 ms | 25–44 | ≤ 1000 |
| NT1-30 / NT1-51 (b) đóng tab | 3–52 / 15–55 ms | 3–43 / 3–56 | ≤ 1000 |
| D-26 "Về chọn nhân vật" / "Đăng xuất" | 4–47 / 2–54 ms | 14–45 / 2–34 | ≤ 1000 |
| NT1-33 | 35,6–67,3 ms | 40,6–72,7 | ≤ 500 |
| NT1-35 | 0 ms | 0 | ≤ 200 |
| P1-42 sửa vị trí > 2 px | 0 lần | — | ≤ 2 |

**Ý kiến về nguyên nhân.** QA thấy hai cơ chế khác nhau:

1. **Vế (c), lượt 7: trang khựng, không phải snapshot tới theo đợt.**
   - Cả hai trang tụt FPS trong cùng một cửa sổ 1 s (A 6,5, B 2,9, tức gần như đứng hình khoảng 1 s).
   - Cùng lượt đó (a) có 0 mẫu ngoài ngưỡng, 0 frame cạn dữ liệu, 0 mẫu âm, (d) bình thường. Nếu snapshot tới trễ theo đợt thì (a) hoặc số frame cạn phải tăng.
   - Lượt 10 của Code có cùng kiểu (A 41,9, B 44,6 cùng lúc).
   - A và B là hai context của cùng một trình duyệt, chung tiến trình GPU, nên khả năng cao là trình duyệt, GPU hoặc hệ điều hành dừng một lúc. `RenderClock` của D-54 sẽ không sửa được vế này.
2. **Vế (a), lượt 6: một mẫu lẻ.** Không có frame cạn dữ liệu hay mẫu âm, FPS 100. Kiểu này hợp với dao động thời gian của nhịp vẽ hoặc của lúc snapshot tới, đúng chỗ D-54 nhắm tới.

Đề nghị sau D-54:

- Chạy lại × 10.
- `perf-summary.json` nên giữ (chỉ để báo cáo) giá trị và mốc giờ của từng mẫu, từng cửa sổ vi phạm, để tách được hai cơ chế. Hiện cả QA và Code đều không lấy lại được giá trị đó khi trace bị ghi đè.

## 6. Tải – NT1-38 (20 bot desktop) và NT1-37 (30 bot mobile)

Theo README "Hướng dẫn chạy GĐ1" (SET-11), bằng `qa/tools/g1-load.ps1` trên `g1`:

1. `$env:SEED_BOT_COUNT='30'; pnpm seed:bots`.
2. `$env:DEV_TOOLS='true'; $env:RL_LOGIN_PER_10MIN_PER_IP='1000'; pnpm dev`, log ghi ra file.
3. Chạy hai lệnh `pnpm bots` của README, cách nhau 65 s.

Log server: 0 dòng mức ≥ 40. JSON: `D:\dw-qa\g1\load-results\2026-12-23T05-29-02-945Z-…-c20-desktop.json`, `…05-35-39-466Z-…-c30-mobile.json`.

| Số đo | NT1-38 QA | NT1-38 Code | NT1-37 QA | NT1-37 Code |
|---|---|---|---|---|
| Mã thoát / `criteria` | 0 / pass | 0 / pass | 0 / pass | 0 / pass |
| Tick Hz (cửa sổ 10 s) | 19,92–20,06, trung bình 20,00 | 19,91–20,07 | 19,93–20,07 | — |
| Tick > 25 ms | 0 / 6 001 | 0 / 6 000 | 0 / 6 000 | — |
| tickMs p50 (trung vị / lớn nhất qua 31 và 30 dòng `metrics`) | 1,68 / 3,40 ms | không có | 1,50 / 2,27 ms | không có |
| tickMs p95 | 5,69 / 6,49 ms | không có | 2,57 / 4,09 ms | không có |
| tickMs p99 | 6,87 / 11,59 ms | có (JSON) | 3,18 / 5,06 ms | — |
| Tick > 50 ms (PERF-06) | 0 | 0 | 0 | 0 |
| Byte xuống mỗi client (server / bot lớn nhất) | 6 643 / 6 648 B/s | 6 721 / 6 730 | 8 529 / 8 545 B/s | — |
| Byte lên mỗi client | 771 / 774 B/s | 771 / 775 | 771 / 774 B/s | — |
| FPS trình quan sát thấp nhất (cửa sổ 1 s) | 99,7 (≥ 55) | 58,0 | 84,9 (≥ 30) | 40,3 |
| Người chơi khác trong khung (trung vị) | 20 | 20 | 30 | 30 |
| (d) lệch người khác lớn nhất / p95 | 31,1 / 18,9 px | 31,6 px | 30,8 / 22,1 px | 32,4 px |
| Bot ngắt / lỗi kết nối / event `error` | 0 / 0 / 0 | 0 / 0 | 0 / 0 / 0 | 0 / 0 |
| `inputQueueDepthP95` | 1 | 1 | **2** (mục info PERF-08) | 2 |
| CPU server (% một nhân) | 10,2 | — | 7,5 | — |

- tickMs lấy từ dòng log `metrics` trong cửa sổ đo, bằng `qa/tools/metrics-window.mjs`. Đây là số D-56 yêu cầu QA cung cấp.
- FPS của trình quan sát cao hơn số của Code vì màn hình lúc đo chạy khoảng 100 Hz (mục 5). Số FPS giữa hai lần đo không so trực tiếp được.
- `inputQueueDepthP95` = 2 ở 30 bot là tái hiện đúng mục 8 dòng 7 của Code. TC-P1-PERF-08 định nghĩa cho 1 client thật trên localhost (ở 20 bot là 1), nên QA ghi là quan sát, chưa ghi lỗi. Đồng ý điều tra ở GĐ2.

## 7. Cài đặt, build, bundle

- **Kiểm tĩnh (`g1`):** typecheck 0 lỗi (99 s); lint 0 lỗi, 8 cảnh báo `max-lines` (45 s, gồm `lint:copyright` 1 364 file, 0 kết quả); format:check 0; `pnpm build` 0 (28 s; Vite cảnh báo chunk > 500 kB như Code nêu ở mục 8 dòng 22).
- **NT1-40, NT1-46:**
  - `pnpm scan:bundle` mã 0: "8 file, 2 237 975 byte … không có phát hiện".
  - `qa/static/bundle-check.mjs` quét độc lập `apps/client/dist` (bỏ `dist/e2e`): 0 chuỗi `__DW_DEBUG__`, 0 `dw-debug`, 0 `sourceMappingURL`, 0 file `.map`, 0 giá trị của `JWT_ACCESS_SECRET`, `REFRESH_TOKEN_SECRET`, `SEED_ADMIN_PASSWORD`, `SEED_BOT_PASSWORD`.
  - Log: `D:\dw-qa\g1-scan-bundle.log`, `g1-bundle-check.json`, `g1-bundle-scan.json`.
- **NT1-01/03/45 và NT1-41:** xem bảng mục 3.

## 8. Checklist ROADMAP 5.6 và âm thanh

### 8.1 Ba mục D-56 giao cho QA

`qa/e2e/g1-checklist.mjs` trên `g1b` (`pnpm dev` thật, Chromium 1366×768). Ảnh ở `docs/qa/screens/p1-acceptance/`.

| # | Mục | Kết quả | Ảnh |
|---|---|---|---|
| 1 | Thấy logo và hình nền | Đạt: header "Dragon World – Thế giới phiêu lưu 2D", `world-backdrop` phủ 1366×768 | `01_login_logo_backdrop.png` |
| 2 | Đăng ký tài khoản A | Đạt: "Xem điều khoản" → "Tôi đồng ý" → gửi → vào thẳng Tạo nhân vật | `02_register_form.png`, `03_after_register_char_create.png` |
| 3 | 3 nhân vật HUMAN/SPIRIT/BLOOD, đủ hai giới tính; thử thứ 4; xoá bằng cách nhập đúng tên rồi tạo lại | Đạt:<br>• Tạo Nhân Tộc nam, Linh Tộc nữ, Huyết Tộc nam, ô đếm "3/3 nhân vật — Đã đủ số nhân vật tối đa."<br>• Nút "Tạo nhân vật" vẫn bấm được; gửi nhân vật thứ 4 → "Bạn đã có đủ số nhân vật tối đa. Hãy xoá bớt một nhân vật để tạo mới.", danh sách vẫn 3.<br>• Nút xác nhận xoá khoá khi chưa gõ và khi gõ thiếu 1 ký tự, chỉ bật khi gõ đúng tên.<br>• Xoá xong còn 2; tạo lại đúng tên vừa xoá được | `07`–`11` |

Chạy 2 lần, cả hai đều đạt. Ở lần đầu, script chụp mục thứ 4 sai (lỗi của script QA, đã sửa).

### 8.2 Âm thanh qua cổng (D-56: trưởng dự án nghe, QA kiểm `audio.music`)

Sau thao tác đầu tiên, `audio.music` = `bgm_village`, `musicGain` 0,5. Qua cổng 3 lần (village → meadow → village → meadow, mỗi lần 767–840 ms). Lấy mẫu `__DW_DEBUG__` mỗi 10 ms (`D:\dw-qa\g1-checklist.json`):

| Mốc (ms) | music | map | phase |
|---|---|---|---|
| +15 357 | bgm_village | — | covering |
| +15 780 | null | windy_meadow | awaiting-snapshot |
| +16 211 | null | windy_meadow | shown |
| +17 677 | bgm_meadow | windy_meadow | shown |

Hai lần qua cổng sau giống hệt: `null` 1,99 s và 1,90 s, rồi đúng bài map mới. Không lúc nào có hai bài cùng lúc; lần cuối kết thúc ở `bgm_meadow`.

**Kết luận:** không phải lỗi. ARCHITECTURE 6.5 bước 4 và A-257 quy định bài cũ giảm về 0 trong 300 ms rồi dừng, bài mới chỉ bắt đầu khi PCM đã sinh xong theo lát. `null` là khoảng chờ sinh nhạc, không phải crossfade.

Trên Chromium headless của QA, khoảng lặng kéo dài khoảng 1,5 s sau khi fade-in xong (Code thấy khoảng 300 ms), tức người chơi nghe im lặng 1,5–2 s mỗi lần qua cổng. Nếu khi nghe thấy khó chịu, có thể sinh sẵn PCM của map đích trước khi fade-in, hoặc giữ buffer của map vừa rời.

## 9. Mất kết nối, tắt server, refresh

### 9.1 D-55 – số nền "cắt mạng 5 s → nối lại sau bao lâu" (NT1-30, QA-P1-16)

**Cách đo** (`qa/tools/g1-cut.ps1` qua `run-phase.ps1`, server bản build của `g1`):

- Client Vite đi qua `qa/tools/cut-proxy.mjs`.
- Lệnh `/__qa/cut?ms=5000` đóng mọi kết nối (server thấy `transport close` ngay, như điều kiện của NT1-30) và từ chối mọi kết nối mới trong 5 s.
- Client thật tự nối lại theo lịch backoff của nó.
- Mốc tính từ lúc cắt. Chạy 8 lượt liên tiếp trên cùng một trang.

| Lượt | Lần mở WebSocket (ms sau khi cắt) | `active` lại sau | `resumed` |
|---|---|---|---|
| 1 | 1 309, 4 232, 10 137 | 10 836 ms | **false** |
| 2 | 1 156, 4 103, 10 207 | 10 958 ms | **false** |
| 3 | 1 432, 4 605, 9 571 | 9 929 ms | true |
| 4 | 1 396, 4 474, 10 740 | 11 506 ms | **false** |
| 5 | 1 631, 4 439, 9 903 (CONNECTING lần nữa ở 11 312) | 11 774 ms | **false** |
| 6 | 1 449, 4 114, 9 275 | 9 780 ms | true |
| 7 | 1 442, 3 807, 9 393 | 9 835 ms | true |
| 8 | 1 590, 4 923 | 5 496 ms | true |

- Số nền: nối lại sau 9,8–11,8 s (trung vị 10,4 s), một lượt 5,5 s khi lần thử thứ 2 rơi đúng lúc hết cắt.
- Chỉ 4/8 lượt resume. Lần thử thứ 3 mở ở 9,3–10,7 s; mở từ khoảng 9,9 s trở đi thì welcome tới sau grace 10 s và client vào lại như phiên mới (`loading-map`, `resumed: false`).
- Code demo được 8,95 s và 9,55 s (cả hai resume), nằm trong cùng phân bố này.
- File: `D:\dw-qa\g1-cut-5000.json`, `g1-cut-proxy-5000.log`, `m3-server-CUT5.log`.

### 9.2 D-52 / TC-P1-NET-11

`qa/tools/m4-shutdown.ps1 -Mode pgdown` (server bản build `g1`, người chơi giả `m4-socket.mjs` đang đi):

1. `docker stop dwqa-postgres-1`.
2. Ctrl+C thật.
3. Kết quả: server thoát **mã 1** sau 14,1 s.
4. Log: `shutdown.begin` (1 socket, 1 entity) → `shutdown.flushed { saved: 0, unsaved: 1, ms: 10006 }` → `persistence.unsaved_on_shutdown` (mức 50) ghi nhân vật đó kèm map, x, y, hướng, HP, KI, cấp, EXP → `shutdown.step_failed audit` (timeout 1 500 ms) → `shutdown.complete { unsaved: 1, exitCode: 1 }`.

Đối chứng `-Mode graceful` khi PostgreSQL chạy: mã 0 sau 2,1 s, `shutdown.complete`, client nhận `kicked SERVER_SHUTDOWN`, vào lại lệch 0 px. Log: `D:\dw-qa\m4-srv-pgdown.log`, `m4-shutdown-pgdown.json`, `m4-shutdown-graceful.json`.

Driver nhận thông báo "Bảo trì định kỳ" và "Máy chủ đang khởi động lại" 2 lần mỗi thông báo. Đây là `system:notice` cộng `chat:message` kênh `system` theo A-294 (chỉ kiểu `maintenance`), đúng thiết kế.

### 9.3 Retest QA-P1-14 (D-53) và QA-P1-15

**QA-P1-14 – ĐÃ SỬA.** Client Vite qua `slow-proxy.mjs`, server `ACCESS_TOKEN_TTL_SEC=75`.

- **Phản hồi refresh giữ 17 s** (trước đây quá hạn 15 s rồi mất phiên): client chờ, nhận 200 sau 17,3 s, qua 2 chu kỳ refresh vẫn ở trong game (`m4-refresh-ui-delay17.json`).
- **Mất hẳn phản hồi sau khi server đã xoay token** (`--drop-first 1`, kịch bản D-53):
  1. Trình duyệt nhận 500 từ Vite proxy.
  2. 5,5 s sau client thử lại → 401 (dùng lại thế hệ cũ).
  3. Về màn Đăng nhập với "Phiên đăng nhập đã kết thúc, vui lòng đăng nhập lại."; không có "Máy chủ đang gặp sự cố" (`m4-refresh-ui-drop1.json`, ảnh `13_refresh_lost_response_final.png`).

**QA-P1-15 – ĐÃ SỬA.** Cảm ứng 740×360, sau khi chạm Gửi ô chat vẫn giữ focus, nhưng kéo joystick đi 319 px (trước là 0 px); bỏ focus rồi kéo đi 325 px (`D:\dw-qa\g1-cgu4.json`, ảnh `12_cgu4_touch_after_send.png`).

## 10. Đối chiếu số của Code

- Số của QA cùng bậc với số của Code ở mọi mục đo được cả hai bên (mục 5, 6). Không có số nào của Code mà QA không tái hiện được trong cùng dải, trừ hai điểm:
  - NT1-30 khi đi qua lịch backoff thật: Code ghi Đạt, QA được 4/8.
  - FPS trình quan sát của lượt tải: khác vì tần số quét màn hình khác.
- Mục 8 dòng 20 của Code (`EPERM` của `pnpm bootstrap`/`db:seed` khi server chạy): QA tái hiện được, ghi QA-P1-17.
- Mục 8 dòng 7 (`inputQueueDepthP95` = 2 ở 30 bot): QA tái hiện được.
- Mục 8 dòng 3 (âm thanh): xem 8.2.

## 11. Lỗi

### QA-P1-16 – Cắt mạng 5 s: client thật nối lại sau grace, chỉ 4/8 lần resume (NT1-30)

- **Mức độ:** Major (tiêu chí nghiệm thu NT1-30 "10/10 lần `resumed: true`" không đạt trong điều kiện mất mạng thật; không mất dữ liệu vì vị trí được lưu khi gỡ entity).
- **Bước tái hiện:**
  1. Clone `ba99c01`, `pnpm build`.
  2. `powershell -File qa/tools/run-phase.ps1 -Repo <clone> -Label CUT5 -Env 'RL_REGISTER_PER_HOUR_PER_IP=1000;CORS_ORIGINS=http://localhost:15173,http://127.0.0.1:15173,http://localhost:15174,http://127.0.0.1:15174' -Cmd 'powershell -NoProfile -File qa/tools/g1-cut.ps1 -CutMs 5000 -Reps 8'`.
  3. Script vào game qua proxy, mỗi lượt cắt 5 s (server thấy `transport close` ngay, kết nối mới bị từ chối 5 s), chờ client tự nối lại.
- **Mong đợi:** NT1-30: tự kết nối lại và nhận `session:welcome { resumed: true }`, 10/10 lần.
- **Thực tế:**
  - Lần thử 1 ở 1,2–1,6 s, lần 2 ở 3,8–4,9 s (đều trong lúc cắt), lần 3 ở 9,3–10,7 s.
  - `active` lại sau 9,8–11,8 s. 4/8 lượt `resumed: false`, client vào lại như phiên mới (`loading-map`).
  - Bảng ở mục 9.1.
- **File:** `D:\dw-qa\g1-cut-5000.json`, `D:\dw-qa\g1-cut-proxy-5000.log`, `D:\dw-qa\m3-server-CUT5.log`; script `qa/tools/cut-proxy.mjs`, `qa/e2e/g1-cut.mjs`, `qa/tools/g1-cut.ps1`.
- **Gợi ý nguyên nhân:**
  - Lịch backoff 1–1,5 s; 2–3 s; 4–6 s (PROTOCOL 1.4) đặt lần thử thứ 3 ở 7–10,5 s sau khi mất kết nối. Cộng thêm thời gian bắt tay khoảng 300 ms thì nhiều lần welcome tới sau `RECONNECT_GRACE_MS` 10 s.
  - Test `e2e/reconnect.spec.ts` NT1-30 không bắt được lỗi này vì hai lẽ:
    1. Test dùng `ws.hold()`/`ws.release()`: lần nối lại nằm chờ ở CONNECTING và được thả ngay lúc hết 5 s, chứ không thất bại rồi chờ lịch kế tiếp như khi mất mạng thật. Comment trong `e2e/support/ws-control.ts` ghi rõ mục đích là để "lịch backoff không đẩy lần nối lại quá 10 s".
    2. Lượt có welcome tới sau grace mà không resume được tính là "server bận, làm lại" (tối đa 5 lượt).
  - D-55 (mốc 1; 3; 5,5; 8 s, hạn mở engine 3 s) là hướng sửa. Đề nghị:
    - Thêm một ca e2e mà mọi lần thử trong lúc mất mạng đều thất bại (không giữ).
    - Không tính lượt "muộn và không resume" là "server bận" khi ping trước lượt bình thường.
    - QA sẽ đo lại bằng `g1-cut.ps1` × 10 với cắt 3, 5, 7, 9 s sau khi D-55 vào code.

### QA-P1-17 – `pnpm bootstrap` / `pnpm db:seed` khi `pnpm dev` đang chạy lỗi `EPERM`, gợi ý lỗi không nói phải dừng server

- **Mức độ:** Minor.
- **Bước tái hiện:**
  1. Clone sạch, chạy 4 lệnh README.
  2. Để `pnpm dev` chạy, ở terminal khác chạy `pnpm bootstrap` (hoặc `pnpm db:seed`).
- **Mong đợi:** chạy được như `pnpm seed:bots` sau A-384, hoặc báo rõ "dừng `pnpm dev` rồi chạy lại". README/CLAUDE.md có cảnh báo.
- **Thực tế:**
  - Cả hai lệnh mã 1 với `EPERM: operation not permitted, rename '…\.prisma\client\query_engine-windows.dll.node.tmp…'`.
  - Bootstrap in "LỖI: Seed thất bại. (mã thoát 1) – Gợi ý: Xem lỗi phía trên, sửa rồi chạy lại pnpm bootstrap", không nói nguyên nhân là server đang chạy.
  - README ở `ba99c01` chưa có cảnh báo (Code đã ghi ở báo cáo mục 8 dòng 20). Cây làm việc của Code ngày 23/12 (chưa commit, QA chỉ đọc `git diff`) đã thêm một đoạn cảnh báo `EPERM` vào README; gợi ý trong output của bootstrap vẫn như cũ.
- **File:** `D:\dw-qa\g1-bootstrap-while-dev.log`, `D:\dw-qa\g1-dbseed-while-dev.log`.
- **Gợi ý nguyên nhân:** script `db:seed` vẫn chạy `prisma generate` trước `prisma db seed`; server đang chạy giữ file engine nên đổi tên lỗi (cùng cơ chế A-384, mới bỏ ở `seed:bots`). Có thể:
  - bỏ `prisma generate` ở bước seed của bootstrap khi client đã sinh, hoặc
  - bắt `EPERM` để in gợi ý "dừng `pnpm dev`", và thêm câu cảnh báo vào README.

### QA-P1-18 – NT1-23 không đạt 10/10 (8/10 trên máy rảnh)

- **Mức độ:** Major (tiêu chí nghiệm thu, D-54 không nới).
- **Bước tái hiện:** clone `ba99c01`, stack `dwqa`, máy rảnh; `powershell -File qa/tools/e2e-runs.ps1 -Repo <clone> -Runs 10 -Workers 0 -Script test:perf -Label g1-perf -SaveFile test-results/perf-summary.json`; tổng hợp bằng `node qa/tools/perf-summarize.mjs <10 file perf-summary>`.
- **Mong đợi:** NT1-23 đạt mọi vế ở mọi lượt (D-01, D-49, quy ước 10/10).
- **Thực tế:**
  - 8/10. Lượt 6: `B interpDelayMs.over` = 1 trên 2 413 mẫu.
  - Lượt 7: `A fps.over` = 1 và `B fps.over` = 1, FPS thấp nhất A 6,5 và B 2,9 trong cùng cửa sổ 1 s.
  - Các vế khác và mọi số 5.6.1 bình thường (mục 5).
- **File:** `D:\dw-qa\g1-perf-run6.log`, `g1-perf-run7.log`, `g1-perf-run{1..10}-perf-summary.json`, `g1-perf-x10.json`, `g1-perf-summary.txt`.
- **Gợi ý nguyên nhân:** hai cơ chế khác nhau.
  - Vế (c): cả hai trang cùng đứng hình, trong khi dữ liệu nội suy vẫn đủ. Nghi trình duyệt, GPU hoặc hệ điều hành dừng; cần mốc giờ để đối chiếu CPU/GPU.
  - Vế (a): một mẫu lẻ, không có frame cạn dữ liệu. Hợp với dao động nhịp vẽ, là phần D-54 nhắm tới.
  - Công cụ đo nên giữ giá trị và mốc giờ của từng vi phạm (mục 5).

## 12. Ý kiến về mục 10 (và vài dòng mục 8) báo cáo của Code

1. **Q-22 (đã chốt D-53):** đồng ý (a). QA đã kiểm phía client: mất phiên thì báo đúng "Phiên đăng nhập đã kết thúc", không gây hiểu nhầm. Phản hồi chậm mà không mất thì không còn mất phiên (A-355).
2. **Q-23 (đã chốt D-54):** QA có 8/10. Trong ba phương án của Code, phương án (c) (loại mẫu lúc cả hai trang nhận snapshot trễ) cũng không cứu được lượt 7 của QA, vì lượt này trượt ở FPS chứ không phải ở trễ nội suy. Đề nghị đo lại × 10 sau D-54 và bổ sung số đo như mục 5.
3. **NT1-03:** QA đã chạy lại trên clone sạch, đạt (mục 3). Nên bổ sung cảnh báo của QA-P1-17.
4. **Phạm vi 10/10 (D-56 đã chấp nhận phần dưới 10 lần):** QA cũng chạy tải 1 lần mỗi tiêu chí và NET-11 1 lần, theo D-56. Riêng NT1-30, phần "10/10" đang dựa vào test né lịch backoff (QA-P1-16), nên con số 10/10 của Code không đại diện cho mất mạng thật.
5. **Tick p50/p95 dưới tải:** đã có từ log server của QA (mục 6). Vẫn nên đưa p50/p95 vào JSON của `pnpm bots` ở GĐ2.
6. **Giới hạn backoff trong grace (D-55):** rất cần, đây là nguyên nhân của QA-P1-16.
   - Với lịch 1; 3; 5,5; 8 s, cắt 5 s sẽ nối lại ở khoảng 5,5 s.
   - Cắt 8–9 s vẫn sát biên: lần ở 8 s thất bại thì lần kế tiếp đã sau grace.
   - QA sẽ đo các mốc cắt 3/5/7/9 s × 10 sau khi sửa.
7. **Rủi ro đóng tab trên Firefox/Safari (D-56 đã chấp nhận):** đồng ý chấp nhận ở GĐ1. Trong 3 lượt gate của QA, mọi test đóng tab đều đạt. Chú thích `close-without-41` không in ra log stdout nên QA không đếm được số lần đi nhánh dự phòng. Đề nghị thử trên trình duyệt thật ở GĐ9.
8. **NT1-05 / A-383:** xem mục 4. Chấp nhận A-383; NT1-05 đạt theo 3 lượt của QA.
9. **Q-04:** thuộc trưởng dự án. QA chỉ xác nhận logo dạng chữ và nền hiện đúng (ảnh 01); favicon QA không kiểm.
10. **Việc nhỏ:**
    - Không thêm ngưỡng cho số D-01 bổ sung ở GĐ1 (D-56). Số lệch lúc nhảy/rơi của người khác (55–79 px) đúng bằng quãng rơi trong 100 ms trễ nội suy, là hệ quả của nội suy chứ không phải lỗi.
    - AR-30: đồng ý để GĐ9.
    - Tên package gốc: D-56 đã đổi thành `@dw/workspace`, ở `ba99c01` vẫn là `dragon-world`.
11. **Checklist 5.6:** QA đã làm ba mục còn thiếu bằng chứng (mục 8.1) và kiểm `audio.music` (mục 8.2). Mục "đọc D-01 trong demo" đã bỏ theo D-56.

## 13. Sai lệch của lượt kiểm QA

| # | Sai lệch | Lý do / ảnh hưởng |
|---|---|---|
| 1 | NT1-01: `docker compose -p dwqa up -d` với `DW_PG_HOST_PORT=15432`, `DW_REDIS_HOST_PORT=16379`, `DW_SMTP_HOST_PORT=11025`, `DW_MAILPIT_UI_HOST_PORT=18025`; `apps/server/.env` tạo trước bằng `qa/tools/mkenv.mjs` (cổng QA, DB mới `dragonworld_demo`) | `docker-compose.yml` đặt `name: dragonworld` và cổng mặc định của stack Code; chạy nguyên văn sẽ đụng stack của Code. Container `dwqa-*` đã có sẵn nên 2,4 s của compose không gồm tải image hay tạo volume; store pnpm đã ấm (như Code) |
| 2 | NT1-01: vòng chờ "sẵn sàng" của `g1-demo.ps1` kiểm `localhost:15173` (Vite chỉ nghe 127.0.0.1) nên không dừng; thời gian sẵn sàng lấy từ log (`server.listening`, "VITE ready") | Lỗi script QA, đã sửa cách kiểm ở các script sau |
| 3 | Tải chạy bằng script (`g1-load.ps1`) thay vì hai terminal tay; lệnh và biến môi trường đúng như README | Chạy không cần người; kết quả không đổi |
| 4 | NT1-05 "Docker tắt": vế unit chạy khi Docker Desktop tắt thật (không do QA); vế `test:e2e` mô phỏng bằng `docker stop` 3 container `dwqa-*` | Không bật tắt Docker Desktop theo quy định |
| 5 | Phép thử cắt mạng dùng server với `RL_REGISTER_PER_HOUR_PER_IP=1000`; phép thử refresh dùng `ACCESS_TOKEN_TTL_SEC=75` và thêm origin `:15174` vào `CORS_ORIGINS` | Redis của QA đã đếm nhiều lần đăng ký trong ngày (bị 429); TTL ngắn để client tự refresh trong lúc chơi. Sau đó `.env` của `g1` được trả về mặc định |
| 6 | NT1-23: không lấy được giá trị của mẫu (a) trượt ở lượt 6 | `perf-summary.json` không có giá trị đó; `test-results/` bị lượt sau xoá |
| 7 | Checklist chạy 2 lần (lần 1 chụp sai mục thứ 4, chụp ảnh lúc danh sách đang tải) | Lỗi script QA, đã sửa; ảnh lưu là của lần 2 |

## 14. Dọn dẹp

- **Tiến trình QA bật đều đã tắt:** `pnpm dev` của `g1`, `g1b`; server bản build của các pha; proxy `:13002`; Vite `:15174`; Chromium của script. Khi kiểm, không còn gì nghe ở 13000, 13001, 13002, 15173, 15174, 15180; không còn `chrome-headless-shell`, không còn tiến trình `node` có `dw-qa` trong dòng lệnh.
- **Container:** `dwqa-postgres-1`, `dwqa-redis-1`, `dwqa-mailpit-1` đã dừng (`docker stop -t 30`), volume giữ nguyên. QA không đụng `dragonworld-*`. Khi kiểm, ba container của Code đang ở trạng thái Exited (255) từ khoảng 4 giờ trước, lúc Docker Desktop tắt; Code cần `docker compose up -d` lại khi dùng.
- **Dữ liệu QA (chỉ trong stack `dwqa`):** tài khoản `qa_g1_*`, `qa_ui4_*`, `qa_rfu_*`, `qa_cut_*` và 30 bot trong `dragonworld` / `dragonworld_demo`, dữ liệu test của lượt cuối trong `dragonworld_test`. Mật khẩu sinh ngẫu nhiên, không ghi ra báo cáo.
- **Thư mục:** `D:\dw-qa\g1`, `D:\dw-qa\g1b` giữ lại để đo lại sau D-54/D-55; log và JSON ở `D:\dw-qa\g1-*`.
- **Repo `D:\nro`:** QA không commit; chỉ ghi vào `qa/` và `docs/qa/`.

## 15. File của lượt kiểm

| File | Vai trò |
|---|---|
| `docs/qa/P1-ACCEPTANCE.md` | Báo cáo này |
| `docs/qa/screens/p1-acceptance/*.png` | Ảnh checklist 5.6, cgu-4, mất phản hồi refresh |
| `qa/tools/e2e-runs.ps1` (sửa: `-Workers 0` giữ cấu hình, `-SaveFile`) | Gate × 3, perf × 10, `test:e2e` khi tắt stack |
| `qa/tools/perf-summarize.mjs` (mới) | Tổng hợp NT1-23 và @sla từ nhiều `perf-summary.json` |
| `qa/tools/g1-load.ps1`, `qa/tools/metrics-window.mjs` (mới) | Tải theo README và tickMs p50/p95/p99 từ log `metrics` |
| `qa/tools/g1-demo.ps1` (mới) | Demo NT1-01 bấm giờ |
| `qa/e2e/g1-checklist.mjs` (mới) | Checklist 5.6 và âm thanh qua cổng |
| `qa/tools/cut-proxy.mjs`, `qa/e2e/g1-cut.mjs`, `qa/tools/g1-cut.ps1` (mới) | D-55 / NT1-30: cắt mạng và đo nối lại |
| `qa/tools/slow-proxy.mjs`, `qa/e2e/m4-refresh-ui.mjs`, `qa/tools/m4-refresh-ui.ps1` (sửa: `--drop-first`, `-Tag`, ghi chữ trên màn cuối) | Retest QA-P1-14 theo D-53 |
| `qa/tools/m4-shutdown.ps1` (sửa: `-Mode pgdown`) | NET-11 |
| `qa/static/bundle-check.mjs` (mới) | Quét bundle độc lập (NT1-40, NT1-46) |
| `D:\dw-qa\g1-*` (ngoài repo) | Log, JSON, ảnh gốc |

Phụ thuộc mới: không có.
