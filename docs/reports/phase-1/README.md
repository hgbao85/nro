# Bằng chứng nghiệm thu GĐ1 (đội dev)

Thư mục này chứa bằng chứng đi kèm [../PHASE-1-DEV-REPORT.md](../PHASE-1-DEV-REPORT.md). Mọi file được chép từ thư mục làm việc tạm của phiên chạy nghiệm thu (ghi là `⟨SP⟩`) rồi làm sạch: đường dẫn tuyệt đối của thư mục đó đổi thành `⟨SP⟩`, thư mục người dùng đổi thành `⟨home⟩`, bỏ mã màu ANSI, bỏ BOM, xuống dòng LF; log UTF-16 của PowerShell 5.1 đổi sang UTF-8. Không chép file tài khoản thử (`⟨SP⟩/demo/test-accounts.txt`), `.env`, mật khẩu, token hay cookie; đã quét lại các file đã chép (mật khẩu, `Bearer`, `dw_rt=`, `token=`): chỉ còn chữ mô tả và tên test, không có giá trị. File log đổi đuôi `.log` thành `.txt` vì `.gitignore` bỏ qua `*.log`. Mỗi file ở đây đã được quét từ cấm bằng bộ so khớp của `pnpm lint:copyright`: 0 kết quả.

Log đầy đủ của từng lượt `pnpm test` (khoảng 160 KB mỗi lượt), báo cáo HTML của Playwright và trace không chép vào đây vì kích thước; chúng còn ở `⟨SP⟩` trên máy dev (thư mục tạm, có thể bị xoá). Phần cần cho báo cáo đã được trích ra `gates-test-extract.txt`, `gates-test-13-15-tests.txt`, `post-extract.txt`, `close-tab-annotations.txt` (từ báo cáo HTML) và `nt123-x10-trace-violations.txt` (từ trace của 3 lượt NT1-23 trượt ở loạt 10 lượt, chép sang `⟨SP⟩/x10-traces/` trước khi `test-results/` bị xoá; trace có giá trị nhập form đăng nhập của tài khoản test nên không chép vào đây). Log server của các bước demo tay không được lưu thành file; các dòng cần cho báo cáo được chép nguyên văn từ màn hình vào `manual-demo-excerpts.txt`.

Giờ trong tên file là giờ máy (UTC+7), trừ các file `load-*` giữ tên gốc theo UTC của công cụ (`Z`).

Bằng chứng của vòng sửa 23–24/12 (báo cáo mục 12) ở thư mục riêng: [fix-round/README.md](fix-round/README.md).

## Gate `pnpm test` (NT1-04, NT1-05, NT1-06)

| File | Nội dung | Chứng minh |
|---|---|---|
| `gates-summary.tsv` | Mọi bước của chuỗi gate 16/12–17/12: tên bước, mã thoát, thời gian, lệnh | Lịch sử đủ cả lượt đỏ (test-1, 4, 6, 7, 8, 9, 11) và ba lượt xanh liên tiếp test-13, 14, 15 |
| `gates-progress.txt` | Mốc bắt đầu, kết thúc từng bước; đếm chuỗi xanh liên tiếp; 4 lượt chạy riêng `input-abuse` trước chuỗi cuối | Thứ tự chạy, giờ chạy |
| `gates-test-extract.txt` | Trích log từng lượt: số test unit/integration/e2e, coverage, 7 test bị bỏ qua theo A-350, lỗi của lượt đỏ; dòng chẩn đoán integration (NT1-25, NT1-27, NT1-28, autosave) của lượt 13–15 | Số liệu mục 4 của báo cáo; nguyên nhân từng lượt đỏ |
| `gates-test-13-15-tests.txt` | Dòng kết quả của lượt 13, 14, 15: từng file test Vitest (unit, integration) kèm số test và các test chậm được Vitest in riêng, từng test Playwright (`ok`, `-` là skip) và dòng tổng | Các câu "G13–15: kiểm X" ở mục 5: test nêu ở cột Test đã chạy và đạt ở cả ba lượt |
| `db-counts/dev-before-test-13.tsv` … `dev-after-test-15.tsv` | Số dòng 8 bảng của DB dev `dragonworld` trước và sau lượt 13, 14, 15 | NT1-05: `pnpm test` không đổi DB dev (24 bản chụp của lượt 1–15 trùng nhau từng byte; chép 6 bản của chuỗi cuối) |

## Kiểm thêm trên commit `338e242`

| File | Nội dung | Chứng minh |
|---|---|---|
| `post-summary.tsv`, `post-progress.txt` | Các bước chạy sau commit: build, NT1-02 chạy tay, lượt `DW_REPEAT=10`, ghi snapshot 60 s, khoá tạm IPv6, `scan:bundle`, ba lượt `pnpm test:perf` (`post-summary.tsv` dừng ở lượt perf đầu; perf2, perf3 chỉ có ở `post-progress.txt`) | Mã thoát, thời gian; lượt `repeat-pw-webkit` đầu tiên (17/12 16:13) bị người điều phối dừng có chủ đích khoảng 16:14 theo yêu cầu tạm dừng của người dùng nên không có dòng kết thúc, được chạy lại 18/12 |
| `post-extract.txt` | Trích log của các bước trên | NT1-02, NT1-08 (vế đổi IP), NT1-27 (60 s), NT1-30, NT1-31, NT1-51 (10/10), NT1-40, NT1-46 |
| `nt1-02-health.json` | Phản hồi `GET /health` của `node dist/main.js` chạy trong thư mục trống, không `.env` | NT1-02 |
| `auth-lockout-ipv6-2026-12-18T0816.json` | Báo cáo JSON của Vitest cho `test/auth-lockout.int-spec.ts` (11/11) | NT1-08, NT1-09 |
| `bundle-scan-2026-12-18T0816.json` | Báo cáo `pnpm scan:bundle`: 8 file, 2 237 975 byte, `findings: []` | NT1-40, NT1-46 (chỉ có tên biến và nguồn, không có giá trị secret) |
| `db-counts/dev-2026-12-18T0802.tsv` | Số dòng DB dev lúc tiếp tục chạy ngày 18/12 | DB dev không đổi qua đêm và qua các lượt sau commit |

## Đo hiệu năng E2E (project `perf`, NT1-23)

| File | Lượt | Kết quả |
|---|---|---|
| `perf-x10-sla-2026-12-18T1053.json` | Loạt 10 lượt: `pnpm exec playwright test --config playwright.perf.config.ts --grep @sla --repeat-each=10`, HEAD `ed5806d` | 120/120 đạt; mọi ngưỡng thời gian đạt ở cả 10 lượt (bằng chứng chính cho NT1-15, 17, 19, 20, 22, 24, 25, 29, 30, 33, 35, 51 (b) và D-26) |
| `perf-x10-nt123-2026-12-18T1112.json` | Loạt 10 lượt: `… --grep NT1-23 --repeat-each=10`, HEAD `ed5806d` | 7/10 đạt; lượt 6, 8, 10 trượt (mục 6.3 của báo cáo) |
| `probe-x10-sla-2026-12-18T1053.jsonl`, `probe-x10-nt123-2026-12-18T1112.jsonl` | Bộ dò chạy kèm hai loạt trên | Thời gian phản hồi event loop server e2e và CPU máy của loạt 10 lượt |
| `x10-progress.txt`, `x10-head.txt` | Giờ bắt đầu, kết thúc, mã thoát của hai loạt; HEAD lúc chạy | Bước 61–62 của báo cáo |
| `perf-2026-12-16T1252.json` | `pnpm test:perf` 16/12 12:52, cây làm việc trước commit | 14/14, NT1-23 đạt |
| `perf-2026-12-18T0817.json` | `pnpm test:perf` trên `338e242` | 13/14, NT1-23 (a) trượt 1 mẫu |
| `perf-2026-12-18T0825.json` | `pnpm test:perf`, màn hình 120 Hz suốt lượt | 13/14, NT1-23 (a) trượt 4 mẫu |
| `perf-2026-12-18T0834.json` | `pnpm test:perf` kèm bộ dò | 14/14 |
| `perf-nt123-2026-12-18T0842.json`, `…0845.json`, `…0847.json`, `…0850.json` | Chỉ NT1-23 (`playwright.perf.config.ts --grep NT1-23`), mỗi lượt kèm bộ dò | 4/4 đạt |
| `nt123-progress.txt` | Giờ bắt đầu và mã thoát của 4 lượt trên | Bước 40 của báo cáo |
| `probe-2026-12-18T0834.jsonl`, `probe-nt123-…jsonl` (4 file) | Bộ dò: thời gian phản hồi `GET /api/dev/metrics` của server e2e mỗi 250 ms (dấu hiệu event loop bị nghẽn), tick đã chạy/bỏ/chậm, số socket; CPU cả máy mỗi 1 s | Lượt 4–8 của mục 6.3: nghẽn tới 189 ms khi chưa có socket (chuẩn bị test), tối đa khoảng 37 ms khi đang đo |

Mỗi file `perf-*.json` có `cpu` (CPU cả máy trong lượt), `webglRenderers` (trình dựng hình WebGL, A-353; chỉ test NT1-23 ghi trường này nên `perf-x10-sla-…json` để rỗng), `metrics` (từng số đo kèm ngưỡng, kết quả và % CPU lúc đo) và `data` (số đo D-01 bổ sung chỉ để báo cáo, A-354). Bộ dò không đọc thời gian tick p50/p95.

## Demo clone sạch `D:\dwdemo` (18/12)

| File | Nội dung | Chứng minh |
|---|---|---|
| `demo-timings.txt` | Thời gian 3 lệnh đầu chạy bằng PowerShell 5.1 (`demo-setup.ps1`, HEAD `338e242`) và thời gian tới khi `pnpm dev` sẵn sàng (`/health` 200, client 200) | NT1-01: thời gian và mã thoát; không chứa gì về giao diện |
| `demo-compose-up.txt` | Output của `docker compose up -d` (lệnh 1). Khối `NativeCommandError` ở đầu là cách PowerShell 5.1 bọc dòng tiến trình docker ghi ra stderr, không phải lỗi (mã thoát 0 ở `demo-timings.txt`) | NT1-01; NT1-45 (không lỗi CRLF) |
| `demo-bootstrap-1.txt` | Output của `pnpm bootstrap` lần 1 (lệnh 3): tạo `.env`, sinh mật khẩu seed (chỉ in tên khoá), migrate 2 migration, seed | NT1-01 |
| `demo-bootstrap-2.txt` | Output của `pnpm bootstrap` lần 2 (08:55:59–08:56:11): giữ `.env`, không có migration mới, admin không đổi | NT1-03 |
| `nt1-03-rerun-dnro.txt` | Chạy lại lần 2 trên `D:\nro` (PowerShell 5.1, 18/12 12:32, HEAD `ed5806d`): mã thoát và thời gian của `docker compose up -d`, `pnpm bootstrap`; hash SHA-256 `.env` và số dòng `announcements`, `server_settings`, tài khoản ADMIN trước, sau bootstrap, sau `pnpm dev` | NT1-03 |
| `nt1-03-rerun-compose.txt`, `nt1-03-rerun-bootstrap.txt` | Output của `docker compose up -d` và `pnpm bootstrap` lần chạy lại (giữ `.env`, không có migration mới, admin không đổi) | NT1-03 |
| `nt1-03-rerun-dev.txt` | `pnpm dev` lần chạy lại: thời gian tới khi `/health` và client trả 200, `/health` JSON, trích log ("Found 0 errors", `server.listening`) | NT1-03 |
| `db-counts/demo-after-bootstrap-1.tsv`, `demo-after-bootstrap-2.tsv` | Số dòng DB của clone sau `pnpm bootstrap` lần 1 và lần 2 | NT1-03 |
| `manual-demo-excerpts.txt` | Trích nguyên văn log server và output lệnh của các bước demo tay (chép từ màn hình tab Terminal; log gốc không lưu): hash và mtime `.env` (NT1-03), `pnpm dev` + Ctrl+C khi 0 socket, NT1-31 (Ctrl+C và `taskkill /F`: `shutdown.*`, `session.kick`, `server.listening`, dòng `metrics` có tick p50/p95/p99, CPU theo nhóm tiến trình), NT1-12 (bảo trì), cây trợ năng của màn đầu (NT1-01) | NT1-01, NT1-03, NT1-12, NT1-31 |
| `demo-ui-results.json` | Kết quả checklist giao diện ROADMAP 5.6 do 4 agent làm trên trình duyệt (part0..part3): bằng chứng từng mục, trạng thái `pass` hoặc `human` | Phần giao diện của NT1-07, 08, 10, 11, 15, 17, 18, 19, 21, 22, 26, 29, 30, 32, 33, 34 (chỉ trạng thái âm thanh trước và sau thao tác đầu), 35, 36, 37, 51. Ba mục `human` còn mở: âm thanh (part1 #6, part2 #11) và số đo D-01 (part2 #2, không kết luận được) |
| `load-progress.txt` | Giờ và mã thoát của `seed:bots`, NT1-38, NT1-37 (script Git Bash `demo-load.sh`) | Bước 52–54 của báo cáo (09:44:48–09:50:19, 331 s; 09:51:24–09:56:56, 332 s) |
| `load-NT1-38-2026-12-18T02-44-56Z-c20-desktop.json`, `load-NT1-38-console.txt` | `pnpm bots --count 20 --map dawn_village --duration 300 --spread 600` (JSON `dw-load-report/1` và tóm tắt in ra) | NT1-38 ĐẠT, P1-35 ĐẠT |
| `load-NT1-37-2026-12-18T02-51-31Z-c30-mobile.json`, `load-NT1-37-console.txt` | `pnpm bots --count 30 … --observer mobile` | NT1-37 ĐẠT, P1-35 ĐẠT |
| `load-try1-aborted-…-c20-desktop.json`, `load-try1-aborted-…-c30-mobile.json`, `seed-bots-try1-EPERM.txt` | Lần thử đầu: `pnpm seed:bots` lỗi `EPERM` khi server đang chạy nên bot không đăng nhập được (mã 2) | Lỗi tìm ra ở demo, sửa bằng `ed5806d` (A-384) |
| `seed-bots-after-A-384.txt` | `pnpm seed:bots` sau khi sửa, khi `pnpm dev` đang chạy: tạo 30 tài khoản, 30 nhân vật | A-384, NT1-41 |
| `nt1-31-positions.jsonl` | Vị trí, trạng thái kết nối, lớp phủ của hai người chơi A, B mỗi khoảng 0,4 s qua Ctrl+C và `taskkill /F` server | NT1-31 (lệch A 0 px, B 0 px sau Ctrl+C; A 22 px, B 0 px sau `taskkill /F`; giờ nối lại) |
| `nt1-05-test-unit-docker-off.txt` | `pnpm test:unit` khi các container đã dừng (clone đã dùng cho demo) | NT1-05: tự build `@dw/shared`, 2392 pass, 1 skip |
| `nt1-05-test-e2e-docker-off.txt` | `pnpm test:e2e` khi các container đã dừng | NT1-05: thoát mã 1 với thông báo rõ, không treo (log không ghi giờ) |
| `db-counts/dev-after-demo.tsv` | Số dòng DB dev sau khi khởi động lại stack dev | Dọn dẹp: DB dev không đổi |

## Kiểm thêm lúc sửa báo cáo (18/12 12:14–12:30)

| File | Nội dung | Chứng minh |
|---|---|---|
| `int10-progress.txt` | Giờ bắt đầu, kết thúc, mã thoát của bước 65–66 (script Git Bash `⟨SP⟩/int10.sh`, mỗi lệnh qua khoá máy); HEAD `ed5806d`, không có thay đổi chưa commit trong `apps/`, `packages/` | Bước 65–66 của báo cáo |
| `int10-repeat10.txt` | `DW_REPEAT=10` Vitest integration `test/reconnect.int-spec.ts` + `test/persistence.int-spec.ts`: 16/16 test, 380 s | NT1-30 (resume trong grace, hết grace ×10), NT1-51 (dòng `characters` ≤ 1 s ở (a)(b) và (c) ×10) |
| `int10-d39-loop.txt` | 10 lần `vitest run … test/reconnect.int-spec.ts -t "D-39\|TcpProxy.freeze"`: mỗi lần 3 test đạt | NT1-30 (D-39: rơi xuống hố, chạm cổng khi LINKDEAD; mất mạng im lặng) 10/10 |
| `close-tab-annotations.txt` | Từng lần chạy hai test đóng tab (`reconnect.spec.ts:341`, `world-presence.spec.ts:46`) ở lượt `DW_REPEAT=10` và G13–15: trình duyệt, giờ, nhánh trực tiếp hay dự phòng (`close-without-41`, A-350) | Số lần đi nhánh dự phòng ở mục 4.6, mục 5 (NT1-30, NT1-51), mục 8 dòng 9 |
| `nt123-x10-trace-violations.txt` | Giá trị và giờ máy từng mẫu vi phạm NT1-23 ở 3 lượt trượt của loạt 10 lượt (từ trace), đối chiếu bộ dò ±2 s; dòng bộ dò quanh các mẫu | Mục 6.3: lượt 16 trùng lần nghẽn 214 ms của server e2e; lượt 14, 18 không |
| `nt1-47-names-check.txt` | Đối chiếu bằng script: tên bảng, model, cột, enum của `schema.prisma` với DATABASE.md; tên event của PROTOCOL mục 5.1 và mọi token `domain:action` trong `docs/*.md` với `events.ts`, code server, client và bus Phaser ↔ React | NT1-47 (vế tên event, tên bảng) |
| `cleanup-check-2026-12-18T1229.txt` | Kiểm chỉ đọc sau bước 65–66: cổng, số dòng `dragonworld_test`, Redis DB 1, số dòng DB dev | Mục 11 của báo cáo |

## Kiểm lúc viết báo cáo (18/12 11:44–11:45)

| File | Nội dung | Chứng minh |
|---|---|---|
| `nt1-45-ls-files-eol.txt` | `git ls-files --eol` (đếm theo cột), `core.autocrlf`, dòng `eol` của `.gitattributes` trên cây làm việc `D:\nro` (HEAD `ed5806d`); không phải clone sạch | NT1-45 (output trên clone không được lưu) |
| `cleanup-check-2026-12-18T1145.txt` | Kiểm chỉ đọc: cổng đang nghe, container `dragonworld`/`dwdemo`, volume và network `dwdemo`, thư mục `D:\dwdemo`, tiến trình trình duyệt headless, số dòng DB `dragonworld_test`, số khoá Redis DB 1 | Mục 11 của báo cáo |

## Lệnh đã chạy bằng Git Bash và lệnh PowerShell tương đương

Các bước tự động chạy trong script Git Bash. Lệnh không dùng biến môi trường giống hệt trên PowerShell; lệnh có biến thì khác cú pháp:

| Như đã chạy (Git Bash) | PowerShell tương đương |
|---|---|
| `export DW_REPEAT=10` rồi lệnh test; `unset DW_REPEAT` | `$env:DW_REPEAT='10'` rồi lệnh test; `Remove-Item Env:DW_REPEAT` |
| `export DW_SNAPSHOT_RECORD_S=60` rồi lệnh integration | `$env:DW_SNAPSHOT_RECORD_S='60'` rồi lệnh integration |
| `SEED_BOT_COUNT=30 pnpm seed:bots` (biến chỉ có hiệu lực cho lệnh này, nên `pnpm bots` sau đó in cảnh báo `SEED_BOT_COUNT=20`) | `$env:SEED_BOT_COUNT='30'; pnpm seed:bots` (biến còn trong terminal, như README và ROADMAP 5.6) |
| `taskkill //F //PID <pid>` | `taskkill /F /PID <pid>` |
| `pnpm exec playwright test --config playwright.perf.config.ts --grep @sla --repeat-each=10` | giống hệt |
