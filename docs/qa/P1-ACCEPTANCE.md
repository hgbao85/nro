KẾT LUẬN KIỂM LẠI GĐ1 (QA, commit `01ab1ed`, 26/12): ĐẠT – 51/51 tiêu chí. NT1-05 đạt theo quyết định của người dùng ngày 26/12: lượt gate đỏ do WebKit chết trước khi nạp mã game không tính, đã chạy bù một lượt xanh (3 lượt xanh, 1 lượt không tính). Lỗi mở của dự án: 0 Blocker, 0 Major, 0 Minor; QA-P1-16, QA-P1-17, QA-P1-18 đã đóng. Rủi ro còn lại ở mục K7.

Kết luận lần trước, giữ để đối chiếu: KẾT LUẬN NGHIỆM THU GĐ1 (QA, commit `ba99c01`): KHÔNG ĐẠT – 49/51 tiêu chí Đạt, NT1-23 và NT1-30 Không đạt; lỗi mới: 0 Blocker, 2 Major (QA-P1-16, QA-P1-18), 1 Minor (QA-P1-17). QA-P1-14 và QA-P1-15 đã sửa.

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

---

# Kiểm lại trên `01ab1ed` (24–26/12)

Kết luận của vòng này ở mục K7. Các mục 1–15 ở trên là kết quả trên `ba99c01`, giữ nguyên để đối chiếu.

## K1. NT1-30 – cắt mạng 3, 5, 7, 9 s × 10 (QA-P1-16, D-55)

Cách đo như mục 9.1 (`qa/tools/g1-cut.ps1 -CutList 3000,5000,7000,9000 -Reps 10`, qua `run-phase.ps1`): server bản build của clone sạch `D:\dw-qa\g2`; client Vite đi qua `cut-proxy.mjs`; mỗi lượt proxy đóng mọi kết nối và từ chối mọi kết nối mới trong N ms. Server ghi `session.linkdead` ngay lúc cắt (đã đối chiếu log). Mỗi mốc một tài khoản mới, 10 lượt liền nhau. "Welcome" là lúc trang chuyển sang `loading-map` với cờ `resumed` mới; biên grace = 10 000 ms − mốc welcome.

| Mốc cắt | `resumed: true` | Welcome sau lúc cắt | Vào lại game (`active`) | Biên grace nhỏ nhất | Lần mở WebSocket thành công | Đội dev (Chromium) |
|---|---|---|---|---|---|---|
| 3 s | 10/10 | 3 457–4 065 ms | 3 502–4 184 ms | 5 935 ms | lần 2, 3 125–3 693 ms | 10/10, 3,39–4,07 s |
| **5 s (tiêu chí)** | **10/10** | 6 131–6 395 ms | 6 221–6 495 ms | **3 605 ms** | lần 3, 5 814–6 098 ms | 10/10, 5,85–6,32 s |
| 7 s | 10/10 | 8 486–8 777 ms ở 9 lượt; **11 606 ms** ở lượt 1 | 8 576–8 923 ms; 11 716 ms | 1 223 ms (9 lượt); −1 606 ms (lượt 1, vẫn resume) | lần 4, 8 254–8 473 ms | 10/10, 8,37–8,81 s |
| 9 s | 0/10 (đúng thiết kế, PROTOCOL 1.4) | 21 453–23 570 ms | 21 937–23 930 ms | — | lần 5, 21 086–23 227 ms | 0/10, 21,73–23,30 s |

- **NT1-30 vế cắt mạng 5 s: ĐẠT** (10/10). Lịch mới đúng PROTOCOL 1.4 (mốc 1; 3; 5,5; 8 s + 0–0,5 s, tính từ lúc client thấy mất kết nối, cộng thời gian dựng WebSocket): qua 40 lượt, lần mở WebSocket thứ 1 ở 1,15–1,68 s, lần 2 ở 3,13–3,69 s, lần 3 ở 5,61–6,14 s, lần 4 ở 8,15–8,66 s, lần 5 (chỉ có ở mốc 9 s) ở 21,1–23,2 s.
- **Lượt 1 của mốc 7 s:**
  - WebSocket tới proxy lúc 8,22 s sau khi cắt.
  - Server ghi `session.connect … resumed: true` lúc 11,49 s, tức bắt tay phía server mất 3 273 ms. 43 lần bắt tay khác trong loạt có trung vị 156–173 ms ở từng mốc cắt, lớn nhất 393 ms.
  - Server vẫn resume vì kết nối đã tới trong grace: không có dòng `world.leave … grace_expired` cho nhân vật đó.
  - Không có `tick.overrun` lúc đó, chỉ một `tick.slow` 34 ms ngay trước. Nguyên nhân 3,3 s chưa rõ.
  - Đây là ví dụ của rủi ro đội dev đã nêu (bắt tay chậm làm sát biên). Với cắt 5 s, biên 3,6 s vẫn đủ cho một lần bắt tay chậm như vậy.
- Log server của loạt: 28 `tick.slow` (25–35 ms) và 1 `tick.overrun` 156 ms, với 1 entity, trong khi Chromium và Vite chạy cùng máy. Không có dòng mức 50.
- File: `D:\dw-qa\g2-cut-{3000,5000,7000,9000}.json`, `g2-cut-proxy.log`, `m3-server-g2CUT.log`, `g2-cut-run.log`.

## K2. NT1-23 – perf × 10 (QA-P1-18, D-54)

`qa/tools/e2e-runs.ps1 -Runs 10 -Workers 0 -Script test:perf -SaveFile test-results/perf-summary.json` trên `g2`, 24/12 14:59–16:08 (UTC+7), máy không chạy việc gì khác (CPU nền trước loạt 20–23 %). Tổng hợp: `qa/tools/perf-summarize.mjs` (đã thêm đồng hồ vẽ, công thức cũ, báo cáo trang khựng).

| Lượt | CPU tb / max | NT1-23 | (a) ngoài / mẫu; p05 / p95 | Công thức cũ (`targetTick`) ngoài 70–130, A / B; nhỏ nhất | (c) FPS thấp nhất A / B | (d) A của mình / B người khác; p95 B | Khựng rAF chung ≥ 40 ms |
|---|---|---|---|---|---|---|---|
| 1 | 46 / 100 % | Đạt | 0 / 2 418; 86,5 / 98,5 ms | 0 / 0; 70,6 ms | 59,1 / 58,5 | 22 / 30,5 px | 0 |
| 2 | 45 / 100 % | Đạt | 0 / 2 422; 85,5 / 98,5 | 0 / **1**; 67,9 | 58,6 / 58,5 | 22 / 30,6 | 1 (45 ms) |
| 3 | 44 / 87 % | Đạt | 0 / 2 418; 84,5 / 98,5 | 0 / **1**; 59,7 | 59,0 / 57,4 | 22 / 29,6 | 0 |
| 4 | 44 / 100 % | Đạt | 0 / 2 408; 85,5 / 98,5 | 0 / **1**; 67,2 | 59,5 / 59,5 | 22 / 28,8 | 0 |
| 5 | 44 / 100 % | Đạt | 0 / 2 411; 84,5 / 98,5 | 0 / 0; 73,5 | 58,6 / 58,5 | 22 / 28,2 | 0 |
| 6 | 44 / 86 % | Đạt | 0 / 2 409; 84,5 / 98,5 | **2** / **1**; 63,5 | 59,0 / 58,9 | 22 / 28,3 | 0 |
| 7 | 43 / 93 % | Đạt | 0 / 2 414; 84,5 / 98,5 | **1** / **1**; 64,4 | 59,0 / 59,6 | 11 / 21,8 | 0 |
| 8 | 45 / 100 % | Đạt | 0 / 2 409; 84,5 / 98,5 | 0 / 0; 70,9 | 59,5 / 59,4 | 11 / 21,6 | 0 |
| 9 | 44 / 100 % | Đạt | 0 / 2 424; 86,5 / 98,5 | 0 / 0; 71,6 | 59,5 / 59,5 | 22 / 30,8 | 0 |
| 10 | 42 / 88 % | Đạt | 0 / 2 409; 84,5 / 98,5 | 0 / 0; 71,8 | 58,9 / 59,5 | 22 / 30,8 | 0 |

- **NT1-23: ĐẠT 10/10** (D-54 giữ nguyên ngưỡng).
  - Không lượt nào trượt (c), nên không chạy phép đối chứng trang trống (đã viết sẵn `qa/e2e/g2-raf-control.mjs`).
  - 14 test của project `perf` đạt 10/10.
- **Vế (c):** FPS thấp nhất 57,4–59,6 ở mọi lượt. Cả 10 lượt trình duyệt nhận 120 khung/s (rAF/s trung vị 120, ít nhất 115), game vẽ cách một khung.
  - Khoảng rAF dài nhất trong cửa sổ đo: 17–45 ms.
  - Chỉ 1 lần khựng chung ≥ 40 ms (lượt 2, 45 ms ở cả hai trang).
  - Không có lần đứng hình 0,2–1 s nào như ngày 23/12. Vì không có mã nào sửa vế này, kết quả chỉ cho biết lần này không gặp, chưa chứng minh nguyên nhân đã hết.
  - Tra nhật ký Windows của máy đo (14 ngày): chỉ có một báo cáo GPU treo (`LiveKernelEvent 141`, dump 14/12 lúc 09:19), không có báo cáo nào vào ngày 23/12. Máy này từng treo GPU ít nhất một lần, nhưng không có bằng chứng nối việc đó với các lần đứng hình ngày 23/12.
- **Vế (d):**
  - A (của mình) lớn nhất 11 hoặc 22 px, không lượt nào chạm 33 px.
  - B (người khác) lớn nhất 21,6–30,8 px, p95 18–24 px.
  - Biên tới ngưỡng 33 px nhỏ nhất là 2,2 px.
- **Đồng hồ vẽ (`interp.renderClock`, cả lượt):** `holds` 0–1 lần mỗi trang, `holdMs` ≤ 5 ms; `brakeMs` 99–406 ms; `jumps` 0 ở mọi lượt; `anchors` 1 mỗi trang.
- **Mẫu theo công thức cũ (`targetTick`):**
  - Ở trang B, 5/10 lượt có 1 mẫu ngoài 70–130 ms (lượt 2, 3, 4, 6, 7), nhỏ nhất 59,7 ms. Nếu vẫn dùng công thức cũ thì loạt này chỉ được 5/10, trùng số của đội dev (5/10).
  - Ở trang A, lượt 6 có 2 mẫu và lượt 7 có 1 mẫu.
- **Số 5.6.1:**
  - Frame cạn dữ liệu 0 và mẫu âm 0 ở cả 10 lượt (cả hai nay là 0 theo thiết kế).
  - Frame bị loại trong cửa sổ đo: 0.
  - Lệch lúc nhảy/rơi: A 30,8–59,0 px, B 53,9–85,4 px.
  - NT1-25 theo tick: 0 tick ở 10/10.
- **@sla × 10** (QA / đội dev):
  - Mọi ngưỡng đạt 10/10: NT1-15 19,4–36,4 ms; NT1-17 220 / 110 px/s, đỉnh nhảy lệch 0 px; NT1-19 663,9–747,0 ms, chậm nhất trong 20 lượt 712,8–739,1 ms.
  - NT1-22 −10–33 / 4–34 ms; NT1-25 2,7–45,3 ms; NT1-29 30–101 ms; NT1-30 đóng tab 17–61 ms; NT1-51 (b) 3–28 ms; D-26 5–51 / 4–44 ms; NT1-33 38,5–58,8 ms; NT1-35 0 ms; P1-42 0 lần.
- **Ý kiến về vế (a):**
  - Vế (a) không còn là phép kiểm nghiệm thu độc lập. `RenderClock` kẹp mẫu trong 75–125 ms theo cấu trúc (A-385), nên vế (a) luôn đạt; "frame cạn dữ liệu" cũng thành 0 theo thiết kế.
  - Thông tin thật nay nằm ở các bộ đếm của đồng hồ vẽ (`holds`/`holdMs` cho biết bao lâu đứng chờ dữ liệu, `brakeMs` bao lâu phải hãm, `jumps` có nhảy trần không) và ở mẫu theo công thức cũ (dữ liệu tới muộn bao nhiêu).
  - Đề nghị GĐ2 bỏ vế (a) khỏi cổng, thay bằng hai ngưỡng do trưởng dự án đặt:
    - (1) thời gian đứng ở sàn (`holdMs`) và số lần nhảy trần (`jumps`) trong cửa sổ 2 phút;
    - (2) độ muộn của snapshot so với nhịp 50 ms, đo ở trang (p99, lớn nhất), để vẫn bắt được mạng hoặc server gửi theo đợt.
  - Vế (b), (c), (d) vẫn đo độc lập, giữ nguyên.
- File: `D:\dw-qa\g2-perf-run{1..10}.log`, `g2-perf-run{1..10}-perf-summary.json`, `g2-perf-x10.json`, `g2-perf-x10.txt`, `g2-perf-summary.txt`, `g2-perf-cpu.csv`.

## K3. NT1-01, checklist 5.6 và QA-P1-17 trên clone sạch `g2b`

**NT1-01: ĐẠT.** `qa/tools/g1-demo.ps1 -Repo D:\dw-qa\g2b -Commit 01ab1ed -DbName dragonworld_demo2`, sai khác như mục 13 dòng 1 (`-p dwqa`, `.env` tạo trước, DB mới):

- compose 2,4 s;
- install 32,7 s (store pnpm ấm);
- bootstrap 14,7 s (migrate + seed trên DB trống);
- `pnpm dev` sẵn sàng sau 23,9 s, `server.listening` 2 lần do watch khởi động lại;
- 0 dòng log mức ≥ 40.

**Checklist 5.6: ĐẠT 5/5** (`g1-checklist.mjs --only check`, ảnh `D:\dw-qa\g2b-shots2\`): logo và nền; đăng ký → Tạo nhân vật; 3 nhân vật 3 tộc, đủ hai giới tính; nhân vật thứ 4 bị chặn ("Bạn đã có đủ số nhân vật tối đa…", danh sách vẫn 3); xoá chỉ bật khi nhập đúng tên; tạo lại cùng tên được. Lần chạy đầu báo lỗi ở mục thứ 4 vì script đọc danh sách lúc màn còn "Đang tải" (lỗi script QA, đã sửa); thông báo lỗi giới hạn ở lần đó vẫn đúng.

**QA-P1-17: ĐÃ SỬA** (`qa/tools/g2-seed.ps1`, `pnpm dev` của demo đang chạy):

| Bước | Mã | Thông báo chính | Server đang chạy |
|---|---|---|---|
| `pnpm db:seed`, client khớp | 0 (8,7 s) | "Prisma Client đã khớp prisma/schema.prisma và prisma 6.19.3: bỏ qua prisma generate." | `/health` 200; watch khởi động lại server 1 lần |
| `pnpm bootstrap`, client khớp | 0 (10,6 s) | như trên; ".env giữ nguyên"; "Xong." | 200; khởi động lại 1 lần |
| `pnpm db:seed`, client lệch (QA thêm 1 dòng chú thích vào `schema.prisma` của clone QA) | 1 (8,1 s) | "Chạy prisma generate vì schema.prisma đã đổi từ lần generate trước." → `EPERM` → "LỖI: prisma generate không ghi được file engine của Prisma (EPERM/EBUSY). Nguyên nhân: server đang chạy (pnpm dev hoặc node dist/main.js) giữ file engine của Prisma. Cách sửa: dừng pnpm dev (Ctrl+C) rồi chạy lại lệnh vừa chạy" | 200 |
| `pnpm bootstrap`, client lệch | 1 (10,4 s) | như trên, kèm "LỖI: Seed thất bại" và gợi ý của bootstrap nay nói rõ dừng `pnpm dev` khi lỗi là `EPERM`/`EBUSY` | 200 |
| Trả `schema.prisma` về bản gốc, `pnpm db:seed` khi dev còn chạy | 0 | "đã khớp", lần generate hỏng không làm hỏng client đã sinh | 200 |
| Dừng `pnpm dev`, `pnpm db:seed` | 0 | "đã khớp" | — |

- Tác dụng phụ đội dev đã ghi vẫn còn: mỗi lần `db:seed` hoặc `bootstrap` build lại `@dw/shared`, nên server của `pnpm dev` tự khởi động lại 1 lần và người đang chơi bị ngắt. README đã ghi điều này. QA không coi là lỗi.
- Sau khi trả file, `git status` của `g2b` chỉ còn hai file QA chép vào.
- Log: `D:\dw-qa\g2b-seed-*.log`, `g2b-seed.json`, `g2b-demo-*.log`, `g2b-demo.json`.

## K4. NT1-05 – gate `pnpm test` × 3

`qa/tools/e2e-runs.ps1 -Runs 3 -Workers 0 -Script test` trên `g2`, 26/12, máy không chạy việc nặng nào khác. Mỗi lượt có unit 2 528 đạt (shared 524 + 1 bỏ qua, client 1 020, server 613, load-bot 115, tools 256), integration 265 đạt, độ phủ physics 100 % (314/314) và auth 96,66 % (1 219/1 261).

| Lượt | Giờ (UTC+7) | Mã | Tổng | Playwright | WebKit | CPU tb / ≥ 90 % |
|---|---|---|---|---|---|---|
| 1 | 08:09–08:46 | 0 | 37,5 phút | 191 đạt, 7 bỏ qua | 61 đạt | 71 % / 49 % mẫu |
| 2 | 08:46–09:20 | 0 | 34,1 phút | 191 đạt, 7 bỏ qua | 61 đạt | 72 % / 51 % |
| 3 (không tính) | 09:20–09:54 | **1** | 33,5 phút | 190 đạt, 7 bỏ qua, **1 hỏng** | 60 đạt, 1 hỏng | 70 % / 44 % |
| 4 (chạy bù) | 10:43–11:16 | 0 | 33,2 phút | 191 đạt, 7 bỏ qua | 61 đạt | 67 % / 47 % |

- **NT1-05: ĐẠT theo quyết định của người dùng ngày 26/12** ("Không tính, chạy bù"): lượt 3 không tính, lượt 4 chạy bù nguyên cả gate trên cùng mã và xanh, nên có 3 lượt xanh 1, 2, 4.
  - Nếu đọc sát câu chữ ROADMAP ("3 lần liên tiếp: 3/3 pass") thì chuỗi 1–2–3 không đạt; đó là kết luận QA đã báo trước khi có quyết định.
  - Quyết định này chưa có trong DECISIONS và ROADMAP. Đề nghị Prompt ghi thành D-xx kèm luật hẹp bên dưới, để các lượt sau tính giống nhau.
- **Test hỏng:** `[webkit] settings.spec.ts:241`, lỗi `browserContext.newPage: Target page, context or browser has been closed`.
  - Lỗi xảy ra **trước khi trang nạp mã game**. Trace: bước "Create page" của fixture `page` chờ 2 451 ms rồi báo trang bị đóng; thân test chưa chạy; hai file `*.network` trong trace đều rỗng.
  - Lúc đó Chromium và Firefox đã chạy xong, chỉ còn một worker WebKit. Test WebKit ngay trước và ngay sau đều đạt.
  - Nhật ký ứng dụng của Windows không có bản ghi tiến trình WebKit chết vào giờ đó, nên QA không có thêm bằng chứng về module gây lỗi. Các dịch vụ Nahimic vẫn chạy.
- **Tần suất:** 1/4 lượt của QA và 1/4 lượt của đội dev trên cùng mã, tức 2/8. Với tần suất đó, xác suất 3 lượt liên tiếp đều xanh chỉ khoảng 42 %.
- **Luật hẹp QA đề nghị cho lượt đỏ do WebKit** (người dùng đã chấp nhận hướng này ngày 26/12):
  - Đây là lỗi của trình duyệt thử trên máy này, không phải lỗi của game: dấu hiệu trùng với lần của đội dev, và trang chưa tải byte nào của dự án.
  - QA vẫn không đề nghị thêm thử lại vào gate, vì thử lại sẽ che cả lỗi thật.
  - Đề nghị luật hẹp: một lượt chỉ được coi là "không tính" (không xanh, không đỏ) khi đủ cả ba điều: (1) test hỏng duy nhất thuộc WebKit, (2) lỗi ở `newPage`/`newContext` trước thân test, (3) trace không có request mạng nào. Lượt đó phải chạy lại nguyên cả gate và ghi vào báo cáo. Lượt 3 đủ cả ba điều; lượt 4 là lượt chạy bù.
  - Cách bền hơn là chạy gate WebKit trên máy khác hoặc CI không có phần mềm âm thanh đó.
- **Ý kiến về lịch gate mới (A-387): không che lỗi thật, nên chấp nhận.**
  - QA đếm trong log: 4 test NT1-30 mất mạng vẫn chạy đủ ở `chromium-net` và `firefox-net`, 2 test ở `webkit`. Không test nào bị sót; ngưỡng và `retries: 0` giữ nguyên.
  - Điểm yếu cũ đã sửa: lượt có welcome muộn không còn được tính là "server bận" khi ping bình thường.
  - Phép đo độc lập qua proxy (K1) cũng cho 10/10 ở mốc 5 s.
  - Điều gate không còn cho biết là nối lại khi máy quá tải: đội dev từng đo biên chỉ còn 0,53 s ở CPU 100 %. Đây là giới hạn cần nhớ, không phải lỗi bị giấu.
- File: `D:\dw-qa\g2-test-run{1,2,3}.log`, `g2-test4-run1.log`, `g2-test-summary.txt`, `g2-test4-summary.txt`, `g2-test-cpu.csv`, trace ở `D:\dw-qa\g2-test-run3-test-results\`.

## K5. Tải NT1-38 và NT1-37

`qa/tools/g1-load.ps1 -Repo D:\dw-qa\g2 -Label g2` (đúng hai lệnh README), 26/12, mỗi tiêu chí 1 lượt 300 s. Log server của cả hai lượt: 0 dòng mức ≥ 40.

| Số đo | NT1-38 (20 bot, desktop) | `ba99c01` | NT1-37 (30 bot, mobile giả lập) | `ba99c01` |
|---|---|---|---|---|
| Mã thoát / `criteria` | 0 / **pass** | 0 / pass | 0 / **pass** | 0 / pass |
| Tick Hz (cửa sổ 10 s) | 19,92–20,04 | 19,92–20,06 | 19,94–20,04 | 19,93–20,07 |
| Tick > 25 ms | 0 / 6 000 | 0 / 6 001 | 0 / 6 000 | 0 / 6 000 |
| tickMs p50 / p95 / p99, trung vị (lớn nhất) | 1,42 / 4,84 / 6,13 (1,65 / 5,78 / 9,70) ms | 1,68 / 5,69 / 6,87 | 1,83 / 2,99 / 3,92 (1,98 / 3,73 / 6,51) ms | 1,50 / 2,57 / 3,18 |
| Byte xuống / lên mỗi client (server) | 6 637 / 771 B/s | 6 643 / 771 | 8 085 / 771 B/s | 8 529 / 771 |
| **FPS trình quan sát: nhỏ nhất / p05 / trung bình** | **57,1** / 59,1 / 59,9 (ngưỡng ≥ 55) | 99,7 | **46,9** / 57,6 / 59,3 (ngưỡng ≥ 30) | 84,9 |
| **(d) lệch người khác: lớn nhất / p95** | 21,7 / 18,4 px | 31,1 / 18,9 | **32,4** / 22,1 px (ngưỡng D-01: 33) | 30,8 / 22,1 |
| Người chơi khác trong khung (trung vị) | 20 | 20 | 30 | 30 |
| Bot ngắt / lỗi kết nối / event `error` | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 |
| `inputQueueDepthP95` | 1 | 1 | 2 (mục info) | 2 |
| Mẫu trễ theo công thức cũ ngoài 70–130 ms | 0 (nhỏ nhất 72,1 ms) | — | 16 (nhỏ nhất 40,0 ms) | — |

- **NT1-38, NT1-37: ĐẠT.** Cách vẽ người khác mới (D-54) không làm hỏng tiêu chí nào.
- **FPS thấp hơn lần trước nhiều khả năng do nhịp màn hình, không phải do mã mới.** Lần này FPS trung vị đúng 60, khớp với kiểu trình duyệt nhận 120 khung/s và game vẽ cách một khung (như cả 10 lượt perf ở K2; màn hình đang ở 120 Hz). Lần trước game vẽ khoảng 100 FPS. QA không có số rAF của trình quan sát để khẳng định. Hệ quả là biên FPS của NT1-38 chỉ còn 2,1 FPS.
- **Biên (d) ở 30 bot rất mỏng: 32,4 px trên ngưỡng 33 px**, nhưng 0 mẫu vượt trong 401 893 mẫu. Số này không thuộc cổng của NT1-37; Code cũng từng đo 32,4 px trên mã cũ, nên không phải lùi bước do D-54.
- 16 mẫu ngoài khoảng của công thức cũ ở lượt 30 bot cho thấy snapshot có lúc tới dồn dưới tải, và đồng hồ vẽ đã che được phần này. Vế (a) mới không thấy điều đó, đúng như ý kiến ở K2.
- Lượt tải đầu tiên hôm nay dừng ở bước chuẩn bị (mã 2, chưa có số đo): `g2` dùng chung DB với `g1` nên tài khoản quan sát có mật khẩu khác. QA cấp DB mới `dragonworld_g2` cho `g2` rồi chạy lại. Đây là lỗi môi trường QA; công cụ báo đúng nguyên nhân.
- File: `D:\dw-qa\g2\load-results\2026-12-26T03-*.json`, `g2-load-dev.log`, `g2-load-summary.txt`; lượt dừng sớm ở `D:\dw-qa\g2-load-aborted\`.

## K6. Hồi quy phần nối lại và retest

Server bản build của `g2`, client thật trên Chromium, script mới `qa/tools/g2-net.ps1` + `qa/e2e/g2-net.mjs`. Mỗi phép 1 lượt, 26/12.

| Phép thử | Kết quả | Số đo |
|---|---|---|
| **TC-P1-NET-01**: Ctrl+C thật, bật lại server sau 10 s, hai client A và B | **Đạt** | Mã thoát 0, `shutdown.complete` sau 794 ms, `unsaved: 0`. A vào lại sau 23,9 s, B sau 24,7 s, `resumed: false` (đúng), lệch 0 px, vẫn thấy nhau. Mỗi client thử 5 lần: 1,6; 3,1–3,4; 5,6–5,9; 8,4–8,5; 23,1–23,7 s |
| **TC-P1-NET-08**: `taskkill /F`, server chết 2 phút | **Đạt** | Mỗi client thử 13 lần trong 134 s, nhiều nhất **7 lần trong 60 s bất kỳ** (giới hạn 8). 4 lần trong 8,5 s đầu, sau đó cách nhau 12,7–15,1 s. 0 lần `RATE_LIMITED`. Tự vào lại khi server lên, lệch 0 px, thấy nhau |
| **Màn lỗi `INTERNAL`** (dừng Redis của QA rồi bấm "Vào game") | **Đạt** | Server từ chối đúng 5 lần với `INTERNAL`; `game-error` hiện **8,4 s** sau lần kết nối đầu (tài liệu: 8–8,5 s), 9,8 s sau lúc bấm; nội dung "Máy chủ đang gặp sự cố, vui lòng thử lại sau." (ảnh 15) |
| **QA-P1-14**: phản hồi refresh trễ 17 s | **Vẫn đạt** | Client chờ 17,3 s, nhận 200, ở lại game |
| **QA-P1-14**: mất hẳn phản hồi sau khi server xoay token | **Vẫn đạt** | Thử lại sau 5,1 s → 401 → màn Đăng nhập "Phiên đăng nhập đã kết thúc, vui lòng đăng nhập lại.", không có "Máy chủ đang gặp sự cố" |
| **QA-P1-15**: joystick khi ô chat còn focus | **Vẫn đạt** | Đi 314 px khi ô chat có focus, 314 px khi đã bỏ focus (ảnh 14) |

- Mốc 8,4 s của màn `INTERNAL` nghĩa là server chỉ cần trục trặc khoảng 8 s lúc người chơi bấm vào game là màn lỗi hiện (trước là 15–20 s). Màn này có nút Thử lại nên QA không coi là lỗi; nêu để trưởng dự án biết.
- Lần chạy NET-01 đầu tiên không đăng nhập được, vì 50 lần đăng nhập của bot tải còn tính vào giới hạn theo IP (README có ghi). QA nới giới hạn cho server của phép thử rồi chạy lại.
- File: `D:\dw-qa\g2-net-{restart,down120,internal}.json` và `-orchestrator.json`, `g2-net-srv-*.log`, `m4-refresh-ui-g2delay17.json`, `m4-refresh-ui-g2drop1.json`, `g2-cgu4.json`.

## K7. Kết luận vòng kiểm lại

**ĐẠT: 51/51.** NT1-05 đạt sau khi người dùng quyết định không tính lượt gate đỏ do WebKit và QA chạy bù một lượt xanh (K4). QA không tìm thấy lỗi nào của game còn mở.

| Tiêu chí | `ba99c01` | `01ab1ed` | Ghi chú |
|---|---|---|---|
| NT1-30 | Không đạt (4/8) | **Đạt** (10/10 ở mốc 5 s) | K1 |
| NT1-23 | Không đạt (8/10) | **Đạt** (10/10) | K2; vế (c) chưa có sửa mã, xem dưới |
| NT1-05 | Đạt (3/3) | **Đạt** (3 lượt xanh, 1 lượt không tính) | K4; theo quyết định của người dùng ngày 26/12 |
| 48 tiêu chí còn lại | Đạt | Đạt | Xem phạm vi dưới |

**Trạng thái lỗi**

| Mã | Mức | Trạng thái |
|---|---|---|
| QA-P1-14 | Minor | Đã đóng, retest vẫn đạt |
| QA-P1-15 | Minor | Đã đóng, retest vẫn đạt |
| QA-P1-16 (NT1-30) | Major | **Đóng**: 10/10 qua proxy của QA |
| QA-P1-17 (bootstrap/seed khi server chạy) | Minor | **Đóng**: chạy được, nhánh phải sinh lại báo rõ cách sửa |
| QA-P1-18 (NT1-23) | Major | **Đóng theo tiêu chí** (10/10). Vế (c) là rủi ro còn lại |

Lỗi mới của dự án: 0 Blocker, 0 Major, 0 Minor.

**Phạm vi kiểm lại**

- **Đo trực tiếp trên `01ab1ed`:** NT1-01, 03, 04, 05, 06, 14, 15, 17, 19, 22, 23, 24, 25, 29, 30, 31 (NET-01), 33, 35, 37, 38, 39, 40, 43, 44, 45, 46, 51.
- **Qua gate trên `01ab1ed`** (ba lượt xanh đủ mọi test): các tiêu chí còn lại.
- **Phần kiểm tay giữ kết quả trên `ba99c01`, không chạy lại:**
  - NT1-02: chạy bản build từ thư mục trống;
  - NT1-31: PostgreSQL chết rồi Ctrl+C (NET-11);
  - NT1-41: `pnpm seed:bots` khi server đang chạy;
  - âm thanh khi qua cổng (mục 8.2).
  - Lý do: mã nguồn `apps/server/src` không đổi giữa hai commit, chỉ `package.json` đổi script `db:seed`.
- **NT1-05, vế Docker tắt:** container QA dừng, Docker engine vẫn chạy. `pnpm test:e2e` thoát mã 1 sau 23,3 s với "prisma migrate deploy thất bại (Docker đã chạy chưa?)"; `pnpm test:unit` trên clone sạch `g2b` xanh (2 528 đạt, 1 bỏ qua).
- **Bundle:** `pnpm scan:bundle` mã 0 (8 file, 2 245 868 byte); script quét riêng của QA không thấy gì.
- **Line ending:** 1 243 file `i/lf`, 184 `-text`, 0 CRLF. **Bản quyền:** `pnpm lint` quét 1 428 file, 0 kết quả; lint 0 lỗi, 9 cảnh báo `max-lines`.

**Rủi ro còn lại, để trưởng dự án biết**

1. **NT1-23 vế (c) có thể trượt lại.** Chưa có mã nào sửa vế này. Trên mã đã có D-54, tính cả đội dev và QA, vế (c) trượt 2 trong 29 lượt. Với tần suất đó, một loạt 10 lượt sạch chỉ có xác suất khoảng 49 %, nên 10/10 lần này chưa chứng minh là đã hết. Nếu trượt lại, phép đối chứng trang trống đã viết sẵn (`qa/e2e/g2-raf-control.mjs`) sẽ cho biết nguyên nhân nằm trong hay ngoài game.
   - Ý kiến của QA nếu xác nhận là do ngoài game: vẫn giữ ngưỡng, nhưng cố định máy đo và nhịp màn hình trước khi đo. Không loại mẫu bằng tay.
2. **WebKit trên máy này vẫn có thể làm gate đỏ** (2/8 lượt). Các lượt sau cần áp dụng luật hẹp ở K4, hoặc chạy trên máy khác.
3. **Biên mỏng dưới tải:** độ lệch (d) 32,4/33 px ở 30 bot; FPS 57,1/55 ở 20 bot khi màn hình chạy 120 Hz.
4. **Vế (a) của NT1-23 không còn là phép kiểm độc lập** (K2). Nên thay ở GĐ2.

**Việc còn lại**

1. Prompt ghi quyết định về lượt gate đỏ do WebKit vào DECISIONS và ROADMAP (NT1-05).
2. Trưởng dự án quyết cách xử lý nếu vế (c) trượt lại do ngoài game.

**Dọn dẹp:** không còn tiến trình hay cổng nào của QA; ba container `dwqa-*` đã dừng, volume giữ nguyên. QA không đụng `dragonworld-*` và `dna-erp-be-postgres-test-1`. Clone `g2`, `g2b` giữ lại. QA không commit.

**File QA thay đổi trong vòng này:** `docs/qa/P1-ACCEPTANCE.md`, `docs/qa/TEST_PLAN.md` (0.6), ảnh 14 và 15 trong `docs/qa/screens/p1-acceptance/`; script mới `qa/tools/g2-net.ps1`, `g2-seed.ps1`, `g2-cgu4.ps1`, `qa/e2e/g2-net.mjs`, `g2-raf-control.mjs`; script sửa `qa/tools/e2e-runs.ps1`, `g1-cut.ps1`, `g1-demo.ps1`, `g1-load.ps1`, `perf-summarize.mjs`, `qa/e2e/g1-checklist.mjs`, `g1-cut.mjs`. Không cần thêm phụ thuộc.
