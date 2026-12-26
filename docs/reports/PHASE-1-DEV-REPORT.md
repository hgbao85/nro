# GĐ1 — Báo cáo nghiệm thu của đội dev

GĐ1: SẴN SÀNG NGHIỆM THU — 51/51 tiêu chí Đạt theo lần kiểm lại của QA ngày 26/12/2026 trên `01ab1ed`; chờ trưởng dự án duyệt

**Cập nhật 26/12/2026 (mục 12.8).** QA kiểm lại độc lập trên clone sạch và kết luận ĐẠT, 51/51: [../qa/P1-ACCEPTANCE.md](../qa/P1-ACCEPTANCE.md) mục K1–K7. QA-P1-16, QA-P1-17, QA-P1-18 đã đóng, không còn lỗi mở. Hai điều cần biết khi duyệt:

- **NT1-05 đạt theo cách tính của D-57.** Trong 4 lượt gate của QA có một lượt đỏ vì WebKit chết lúc tạo trang. Lượt đó không tính, QA chạy bù một lượt xanh. Đọc sát câu chữ cũ của ROADMAP ("3 lần liên tiếp") thì chuỗi đó không đạt.
- **NT1-23 vế (c) vẫn chưa có sửa mã.** QA đo 10/10, nhưng trên mã đã có D-54 hai đội cộng lại trượt 2 trong 29 lượt, nên lượt đo sau vẫn có thể trượt.

**Kết luận ngày 24/12 (sau vòng sửa, trước khi QA kiểm lại, giữ để đối chiếu):** GĐ1: ĐỀ NGHỊ QA KIỂM LẠI — sau vòng sửa theo D-53..D-56, hai tiêu chí QA chấm Không đạt (NT1-23, NT1-30) nay đạt theo số đo của đội dev; chưa có số của QA trên mã sau sửa.

**Cập nhật 24/12/2026 (mục 12).** QA đã nghiệm thu độc lập trên `ba99c01` và kết luận KHÔNG ĐẠT, 49/51: [../qa/P1-ACCEPTANCE.md](../qa/P1-ACCEPTANCE.md). Hai tiêu chí Không đạt là NT1-23 và NT1-30; lỗi mới là QA-P1-16, QA-P1-17, QA-P1-18. Kết quả của vòng sửa:

- **NT1-30 (QA-P1-16):** đã sửa bằng lịch nối lại mới (D-55). Mất mạng 5 s, giả lập trong e2e với mọi lần thử bị từ chối: 10/10 `resumed: true` ở mỗi trình duyệt, vào lại game sau 5,6–6,3 s, lệch 0 px (mục 12.3).
- **NT1-23 (QA-P1-18):** loạt 10 lượt liên tiếp đạt 10/10. Vế (a) được sửa bằng đồng hồ vẽ mới (D-54). **Vế (c) không có thay đổi mã nào:** nguyên nhân nhiều khả năng nằm ở phần tạo khung hình của Chromium trên máy này, chưa xác nhận; 10/10 lần này không chứng minh lỗi đã hết (mục 12.4).
- **QA-P1-17:** đã sửa; `pnpm db:seed` và `pnpm bootstrap` chạy được khi server đang chạy, miễn là Prisma Client đã khớp schema. Nếu phải sinh lại client thì vẫn cần dừng server, và lệnh in hướng dẫn (mục 12.5).
- **NT1-05:** trên mã sau sửa, lượt `pnpm test` đầu tiên đỏ vì trình duyệt WebKit chết lúc tạo trang, 3 lượt sau đó xanh liên tiếp (mục 12.2).
- **Các tiêu chí khác** giữ kết quả của lần nghiệm thu trước. Phần chưa chạy lại trên mã sau sửa, gồm tải NT1-37, NT1-38 và demo clone sạch, ghi ở mục 12.6.

Bảng mục 5 có thêm cột kết quả của QA. Việc còn chờ trưởng dự án: mục 12.7.

**Kết luận lần đầu (18/12, trước vòng sửa, giữ để đối chiếu):** GĐ1: CHƯA SẴN SÀNG NGHIỆM THU — 50/51 tiêu chí Đạt, 1 Không đạt.

Lý do: NT1-23 không đạt quy ước 10/10 (loạt 10 lượt trên code ứng viên đạt 7/10; tính mọi lượt đo trên code ứng viên 12/17), cách tính chờ trưởng dự án trả lời Q-23. NT1-30 và NT1-51 tính Đạt khi chấp nhận nhánh đóng tab dự phòng của Firefox, WebKit theo A-350 (trưởng dự án xác nhận, mục 10 mục 7). Ngoài bảng tiêu chí, checklist ROADMAP 5.6 còn 2 mục mở: nghe âm thanh bằng tai và đọc số đo D-01 trong demo tay; ba mục khác của checklist chỉ có ghi chú của người điều phối (mục 3 bước 47).

Tóm tắt lượt nghiệm thu 18/12 (mục 1–11 là số của lượt đó; ghi chú "Cập nhật 24/12" là phần thêm sau vòng sửa):

- Commit ứng viên `338e242` (M5, 195 file) và `ed5806d` (sửa `pnpm seed:bots`, A-384, lỗi tìm ra ở demo clone sạch). Chưa push.
- Gate NT1-05: ba lượt `pnpm test` xanh liên tiếp (lượt 13, 14, 15; mỗi lượt 2392 unit + 265 integration + 188 e2e pass, 8 skip (7 skip Playwright theo A-350, 1 skip bộ sinh fixture golden), 0 fail), DB dev không đổi. Trước đó có 7 lượt đỏ, đều đã tìm ra nguyên nhân và xử lý (mục 4.5): 3 lượt do lỗi môi trường của WebKit trên máy này (A-383), 3 lượt do lỗi của test `world-camera`, 1 lượt do lỗi thật của server (gộp vi phạm `INPUT_OVER_BUDGET`).
- Loạt 10 lượt theo quy ước 10/10 (ROADMAP mục 3.1), trên HEAD `ed5806d`: 12 test `@sla` × 10 = 120/120 đạt, mọi ngưỡng thời gian đạt ở cả 10 lượt (mục 6.1); NT1-23 7/10 (mục 6.3). Integration `reconnect`, `persistence` với `DW_REPEAT=10` và các ca D-39, mất mạng im lặng lặp 10 lần (18/12 12:14–12:25): đạt cả (NT1-30, NT1-51, mục 4.6). Đối chiếu tên event, tên bảng của `docs/` với code (NT1-47): phần GĐ1 khớp (mục 5).
- Demo clone sạch: 4 lệnh khởi động, tổng thời gian chạy của 4 lệnh khoảng 2 phút 16 s (từ lúc bắt đầu lệnh 1 tới lúc `pnpm dev` sẵn sàng khoảng 3 phút 06 s, vì bước kiểm NT1-03 chạy xen giữa). Checklist ROADMAP 5.6: các mục có bằng chứng lưu đều đạt (`phase-1/demo-ui-results.json`, log và JSON ở `phase-1/`); ba mục chỉ có ghi chú của người điều phối, không có bằng chứng lưu: thấy logo và hình nền, đăng ký tài khoản A, tạo 3 nhân vật (HUMAN, SPIRIT, BLOOD, có Nam và Nữ) + thử nhân vật thứ 4 + xoá rồi tạo lại cùng tên; 2 mục còn mở: âm thanh (UI p1#6, p2#11, cần tai người) và đọc số đo D-01 trong demo (UI p2#2, không kết luận được vì trình duyệt của demo bị giới hạn khung hình; D-01 chỉ xét bằng project `perf`: `pnpm test:perf` và loạt 10 lượt). Tải 20 bot (NT1-38) và 30 bot mobile giả lập (NT1-37) đều ĐẠT, chênh byte P1-35 0 %.
- Việc cần trưởng dự án (mục 10): Q-22, Q-23, phạm vi quy ước 10/10 cho phần còn chạy dưới 10 lần, tick p50/p95 của lượt tải còn thiếu, đề xuất giới hạn backoff nối lại trong grace 10 s, rủi ro đóng tab trên Firefox/Safari (A-350), cách tính NT1-05 khi lỗi do môi trường máy (A-383), Q-04 (hạn cuối GĐ1).

## 1. Môi trường

- Ngày chạy: 2026-12-16 và 2026-12-17 (chuỗi gate `pnpm test`), 2026-12-17 chiều và 2026-12-18 (kiểm thêm trên commit, `pnpm test:perf`, demo clone sạch, tải, loạt 10 lượt 10:53–11:34, kiểm dọn dẹp 11:45, integration lặp 10 lần 12:14–12:25). Giờ ghi theo UTC+7, trừ tên file `load-*` theo UTC.
- Máy: laptop Windows 11 Home Single Language 10.0.26300; Intel Core i5-10300H 2,50 GHz (4 nhân, 8 luồng); RAM 15,8 GB (16 178 MB); GPU tích hợp Intel UHD Graphics và GPU rời GTX 1650; màn hình 1920×1080, 120 Hz. Trình dựng hình WebGL đo được ở mọi lượt perf có test NT1-23 và ở lượt tải: `ANGLE (Intel, Intel(R) UHD Graphics (0x00009BC4) Direct3D11 vs_5_0 ps_5_0, D3D11)` (Chromium dùng GPU tích hợp, không dùng GPU rời). Máy có cài phần mềm âm thanh Nahimic (liên quan A-383).
- Công cụ: Node v22.13.0; pnpm 9.15.9; TypeScript 5.8.3; Vitest 3.2.7; Vite 6.4.6; Prisma 6.19.3; Docker 29.1.3 (Docker Desktop); PowerShell 5.1.26100.10248; git `core.autocrlf=true` (cấu hình hệ thống của Git for Windows).
- Shell: các bước gate, kiểm thêm, đo perf, tải và loạt 10 lượt chạy trong script Git Bash (`bash`), mỗi lệnh qua một khoá máy để không có hai lệnh test chạy cùng lúc; biến môi trường đặt bằng `export X=…` hoặc `X=… lệnh`. Ba lệnh đầu của demo chạy bằng PowerShell 5.1 (script `demo-setup.ps1`); `pnpm dev` của demo chạy trong tab Terminal riêng. Lệnh ở mục 3 ghi đúng như đã chạy; lệnh PowerShell tương đương ở [phase-1/README.md](phase-1/README.md).
- Image Docker: `postgres:16-alpine`, `redis:7-alpine`, `axllent/mailpit:v1.34`.
- Trình duyệt (Playwright 1.65.1): Chromium 159.0.8154.6 (gate dùng `chromium-headless-shell`, dựng WebGL bằng SwiftShader trên CPU; `pnpm test:perf`, loạt 10 lượt và `pnpm bots` dùng Chromium bản đầy đủ ở chế độ headless mới, dựng bằng GPU, A-353), Firefox 159.0, WebKit 27.2 (bản r2388). Không đặt `DW_E2E_CHANNEL`.
- Cổng:

| Dịch vụ | Cổng |
|---|---|
| Server dev | 3000 |
| Client dev (Vite, chỉ nghe 127.0.0.1) | 5173 |
| Server e2e (gate và perf) | 3001 |
| Client e2e (`vite preview` của `dist/e2e`) | 5180 |
| PostgreSQL / Redis (test dùng DB 1) | 127.0.0.1:5432 / 127.0.0.1:6379 |
| Mailpit SMTP / UI | 127.0.0.1:1025 / 127.0.0.1:8025 |

- DB: dev `dragonworld`, test `dragonworld_test`. Demo clone sạch dùng `COMPOSE_PROJECT_NAME=dwdemo` để container và volume tách khỏi stack dev (A-139); stack dev được dừng tạm trong lúc demo vì chung cổng.
- Mã nguồn: commit ứng viên `338e242` (2026-12-17 15:38:30, ngay sau khi lượt gate 15 kết thúc lúc 15:37:43) và `ed5806d` (2026-12-18 09:44:30; chỉ sửa `apps/server/package.json`, `docs/ARCHITECTURE.md`, `docs/ASSUMPTIONS.md`, code app giống `338e242`). Lượt gate 1–15 chạy trên cây làm việc M5 chưa commit (HEAD `e304840`); chuỗi xanh 13–15 chạy trên đúng nội dung được commit thành `338e242`. Các lượt kiểm thêm, `pnpm test:perf` ngày 18/12 và demo tới 09:44 chạy trên `338e242`; lượt tải, các bước demo sau 09:44, loạt 10 lượt và integration lặp 10 lần lúc 12:14 chạy trên `ed5806d` (JSON tải ghi `gitHead: "ed5806d"`; `phase-1/x10-head.txt`; `phase-1/int10-progress.txt` ghi HEAD và không có thay đổi chưa commit trong `apps/`, `packages/`).

## 2. Danh sách file thay đổi

Số liệu từ `git diff --numstat e304840..ed5806d` (M5 + sửa A-384). Tổng **196 file: thêm 109, sửa 87, xoá 0; +13 265 / −457 dòng**. `338e242`: 195 file, +13 262 / −455; `ed5806d`: 3 file (`apps/server/package.json`, `docs/ARCHITECTURE.md`, `docs/ASSUMPTIONS.md`), +3 / −2.

| Nhóm | File | Thêm | Sửa | + dòng | − dòng |
|---|---|---|---|---|---|
| shared (`packages/shared`) | 7 | 5 | 2 | 513 | 3 |
| server, mã nguồn và unit (`apps/server` trừ `test/`) | 36 | 9 | 27 | 1 109 | 75 |
| server, integration (`apps/server/test`) | 18 | 9 | 9 | 1 434 | 38 |
| client (`apps/client`) | 32 | 9 | 23 | 1 512 | 93 |
| e2e (`e2e/`) | 24 | 12 | 12 | 1 903 | 97 |
| tools (`tools/load-bot`, `tools/bundle-scan`) | 64 | 64 | 0 | 6 387 | 0 |
| docs (`docs/`, `README.md`, `CLAUDE.md`) | 8 | 0 | 8 | 341 | 144 |
| cấu hình gốc | 7 | 1 | 6 | 66 | 7 |
| **Tổng** | **196** | **109** | **87** | **13 265** | **457** |

Chi tiết (số trong ngoặc là số dòng thêm, hoặc +thêm/−bớt với file sửa):

- **shared** (`packages/shared/src/protocol/`): thêm `wire-bytes.ts` (72), `wire-bytes.spec.ts` (78), `dev-metrics-schemas.ts` (68), `dev-metrics-window.ts` (80), `dev-metrics.spec.ts` (154); sửa `rest-payloads.ts` (+58/−3), `index.ts` (+3/−0).
- **server** (`apps/server/`): thêm `src/infra/config/env-file.spec.ts` (50), `src/modules/dev-tools/dev-metrics.controller.ts` (20), `src/modules/session/session-discipline.spec.ts` (126), `shutdown-outcome.ts` (36), `shutdown-outcome.spec.ts` (37), `src/modules/world/metrics-totals.ts` (89), `metrics-totals.spec.ts` (70), `traffic-meter.ts` (106), `traffic-meter.spec.ts` (91); sửa `package.json` (+1/−1, A-384), `src/main.ts` (+11/−2), `src/shutdown-watchdog.ts` (+27/−0) và spec (+46/−0), `src/infra/config/load-config.spec.ts` (+16/−0), `src/modules/auth/login-lockout.spec.ts` (+5/−4), `src/modules/character/character-runtime.ts` (+3/−2) và spec (+3/−2), `src/modules/dev-tools/dev-tools.module.ts` (+4/−3), `src/modules/session/` `game-shutdown.service.ts` (+13/−2) và spec (+32/−2), `game.gateway.ts` (+5/−2), `index.ts` (+1/−0), `session-discipline.ts` (+8/−4), `session.module.ts` (+2/−0), `socket-session.ts` (+13/−3), `src/modules/world/` `game-loop.service.ts` (+4/−1) và spec (+23/−2), `metrics.service.ts` (+118/−32) và spec (+126/−6), `outbound.phase.ts` (+6/−1) và spec (+2/−0), `player-link.ts` (+6/−1), `simulation.phase.ts` (+5/−1) và spec (+2/−2), `world.service.ts` (+1/−1) và spec (+1/−1).
- **server integration** (`apps/server/test/`): thêm `dev-metrics.int-spec.ts` (187), `input-abuse.int-spec.ts` (300), `snapshot-rate.int-spec.ts` (201), `support/access-token-claims.ts` (22), `support/input-rate.ts` (53), `support/log-capture.ts` (59), `support/snapshot-rate.ts` (128), `support/violation-records.ts` (34), `support/wire-meter.ts` (126); sửa `auth.int-spec.ts` (+33/−3), `auth-lockout.int-spec.ts` (+23/−6), `auth-refresh.int-spec.ts` (+18/−1), `dev-tools.int-spec.ts` (+9/−1), `gateway-handshake.int-spec.ts` (+22/−10), `gateway-session.int-spec.ts` (+62/−8), `password-reset.int-spec.ts` (+48/−1), `persistence-process.int-spec.ts` (+53/−3), `portal.int-spec.ts` (+56/−5).
- **client** (`apps/client/src/`): thêm `features/auth/maintenance-screen.spec.tsx` (85), `features/chat/chat-focus.ts` (14) và spec (92), `game/runtime/smoothness-extras.ts` (146) và spec (176), `net/auth-exclusive.spec.ts` (188), `net/auth-refresh-slow.spec.ts` (142), `net/game-socket-slow-refresh.spec.ts` (169), `net/testing/auth-harness.ts` (85); sửa `app/game-screen.tsx` (+3/−1), `features/auth/login-screen.spec.tsx` (+34/−3), `features/auth/maintenance-screen.tsx` (+3/−2), `game/debug/debug-types.ts` (+38/−1), `game/debug/dw-debug.spec.ts` (+2/−0), `game/runtime/debug-recorder.spec.ts` (+2/−0), `game/runtime/smoothness-meter.ts` (+22/−10), `input/touch-controls/` `jump-button.tsx` (+6/−2), `touch-controls.tsx` (+8/−4) và spec (+41/−2), `virtual-joystick.tsx` (+5/−1), `net/` `api-client.spec.ts` (+18/−2), `auth-client.ts` (+67/−9), `connect-attempt.ts` (+21/−16), `connect-error-policy.ts` (+4/−1), `endpoints.ts` (+24/−13), `game-socket.ts` (+16/−6), `http.ts` (+15/−6) và spec (+37/−3), `refresh-failure.ts` (+3/−1), `socket-factory.ts` (+4/−1), `testing/fake-fetch.ts` (+25/−5), `web-lock.ts` (+17/−4).
- **e2e**: thêm `debug-contract.spec.ts` (220), `full-flow.spec.ts` (222), `physics-parity.spec.ts` (127), `support/` `debug-contract.ts` (91), `onboarding.ts` (101), `physics-bundle.ts` (136), `portal.ts` (65), `portal-despawn.ts` (90), `portal-touch.ts` (83), `slow-refresh.ts` (110), `smooth-extras.ts` (145), `tick-clock.ts` (73); sửa `characters.spec.ts` (+110/−1), `mobile-landscape.spec.ts` (+39/−4), `mobile-touch-cdp.spec.ts` (+76/−26), `reconnect.spec.ts` (+80/−0), `smoothness.spec.ts` (+22/−1), `two-players.spec.ts` (+36/−20), `world-camera.spec.ts` (+11/−0), `world-portal.spec.ts` (+2/−41, hàm hỗ trợ chuyển sang `support/portal.ts`), `support/perf-reporter.ts` (+20/−3), `support/sla.ts` (+10/−0), `support/test-ids.ts` (+33/−0), `tsconfig.json` (+1/−1).
- **tools**: `tools/load-bot` (package `@dw/load-bot`, 55 file mới, +5 545): `package.json`, `tsconfig.json`, `vitest.config.mts` và `src/` (`main.ts`, `run-load.ts`, `report.ts`, `build-report.ts`, `checks.ts`, `verdict.ts`, `thresholds.ts`, `summary.ts`, `analysis.ts`, `cli-args.ts`, `env.ts`, `preflight.ts`, `setup-error.ts`, `band.ts`, `rng.ts`, `behaviour.ts`, `chat-plan.ts`, `stats.ts`, `fps-stats.ts`, `traffic.ts`, `step-scheduler.ts`, `travel.ts`, `fleet.ts`, `rest-client.ts`, `bot-login.ts`, `bot-client.ts`, `metrics-poller.ts`, `machine.ts`, `testing/fixtures.ts`, `observer/` 7 file; trong 55 file có 18 file spec). `tools/bundle-scan` (9 file mới, +842): `index.mjs`, `scan.mjs`, `secrets.mjs`, `freshness.mjs` và 5 file spec (`scan`, `secrets`, `cli`, `freshness`, `d18-contract`).
- **docs**: `docs/ARCHITECTURE.md` (+53/−52), `docs/ASSUMPTIONS.md` (+53/−21: A-354..A-384, Q-22, cập nhật Q-18..Q-21), `docs/DECISIONS.md` (+8/−4: D-49..D-52, bản 1.8), `docs/MASTER_SPEC.md` (+5/−5), `docs/PROTOCOL.md` (+40/−13), `docs/ROADMAP.md` (+43/−37), `README.md` (+127/−1: "Hướng dẫn chạy GĐ1", P1-54), `CLAUDE.md` (+12/−11).
- **cấu hình gốc**: thêm `playwright.gate.config.ts` (15, A-383); sửa `package.json` (+6/−4: script `scan:bundle`, `bots`, thêm `@dw/load-bot` vào `typecheck`, `test:unit`), `pnpm-workspace.yaml` (+1: `tools/load-bot`), `pnpm-lock.yaml` (+28: chỉ thêm importer `tools/load-bot`, không đổi phiên bản package nào; báo QA theo R1-08), `playwright.config.ts` (+12/−3: project `webkit` 1 worker), `.gitignore` (+3: `load-results/`), `.prettierignore` (+1).

M5 không thêm asset: mọi file mới là mã hoặc cấu hình (`.ts`, `.tsx`, `.mjs`, `.mts`, `.json`), `docs/ASSETS.md` không đổi.

**QA (D-21):** `git show --stat 338e242 -- qa docs/qa` và `git show --stat ed5806d -- qa docs/qa` rỗng; `git diff --stat e304840..ed5806d -- qa docs/qa` rỗng. Trong cây làm việc, `docs/qa/TEST_PLAN.md` đang có thay đổi của QA, đội dev không sửa và không stage.

**Chưa commit (ngoài hai commit trên):** `docs/ASSUMPTIONS.md` thêm 1 dòng Q-23; báo cáo này `docs/reports/PHASE-1-DEV-REPORT.md` và thư mục bằng chứng `docs/reports/phase-1/` (danh sách ở [phase-1/README.md](phase-1/README.md)).

## 3. Lệnh đã chạy và kết quả

Mọi bước chạy tuần tự dưới khoá máy (không có lệnh test nào chạy song song). Mã thoát và thời gian của bước tự động ghi ở `phase-1/gates-summary.tsv`, `phase-1/gates-progress.txt` (bước 1–25), `phase-1/post-summary.tsv`, `phase-1/post-progress.txt` (bước 27–39), `phase-1/nt123-progress.txt` (bước 40), `phase-1/load-progress.txt` (bước 52–54), `phase-1/x10-progress.txt` (bước 61–62), `phase-1/int10-progress.txt` (bước 65–66); bước demo ghi ở `phase-1/demo-timings.txt` (bước 41–43, 45) và `phase-1/manual-demo-excerpts.txt` (trích log của bước tay). Thứ tự thực tế khác thứ tự ở ROADMAP mục 6: chuỗi gate chạy trước, 4 lệnh khởi động chạy trong demo clone sạch ngày 18/12.

| # | Lúc (UTC+7) | Bước | Lệnh (như đã chạy) | Mã thoát | Thời gian | Kết quả |
|---|---|---|---|---|---|---|
| 1 | 16/12 11:24 | typecheck | `pnpm typecheck` | 0 | 30 s | shared, server, client, load-bot, `e2e/tsconfig.json` không lỗi |
| 2 | 11:25 | lint | `pnpm lint` | 0 | 16 s | 0 lỗi, 8 cảnh báo `max-lines`; quét bản quyền 1287 file, 0 kết quả |
| 3 | 11:25 | format | `pnpm format:check` | **1** | 15 s | 1 file chưa định dạng (`apps/server/test/persistence-process.int-spec.ts`); sau bước 9 chạy Prettier `--write` trên đúng file này, chỉ đổi xuống dòng và thụt lề |
| 4 | 11:25 | build | `pnpm build` | 0 | 32 s | xanh; Vite cảnh báo chunk > 500 kB |
| 5 | 11:26 | test-1 | `pnpm test` | **1** | 1695 s | Playwright 187 pass, **1 fail**, 7 skip: `[webkit] two-players.spec.ts:217` (NT1-48) chết ở `browserContext.newPage` trước thân test (A-383) |
| 6 | 11:54 | test-2 | `pnpm test` | 0 | 1700 s | xanh |
| 7 | 12:22 | test-3 | `pnpm test` | 0 | 1738 s | xanh |
| 8 | 12:51 | scan:bundle | `pnpm scan:bundle` | 0 | 14 s | 8 file, 0 phát hiện |
| 9 | 12:52 | perf | `pnpm test:perf` | 0 | 400 s | 14/14 |
| 10 | 12:59 | format-2, typecheck-2 | `pnpm format:check`, `pnpm typecheck` | 0, 0 | 12 s, 28 s | xanh |
| 11 | 13:00 | test-4 | `pnpm test` | **1** | 1829 s | **1 fail**: `[webkit] layout.spec.ts:26`, cùng lỗi tạo trang (A-383) |
| 12 | 17/12 09:52 | format-3, typecheck-3, lint-3 | sau A-383 bản đầu (WebKit 1 worker) | 0, 0, 0 | 22, 34, 51 s | xanh |
| 13 | 09:54 | test-5 | `pnpm test` | 0 | 2175 s | xanh |
| 14 | 10:30 | test-6 | `pnpm test` | **1** | 1989 s | **1 fail**: `[webkit] world-camera.spec.ts:128` hết 60 s chờ camera theo cỡ mới (lỗi của test) |
| 15 | 11:04 | test-7 | `pnpm test` | **1** | 1855 s | **1 fail**: `[webkit] physics-parity.spec.ts:92` chết ở `newPage` (A-383, WebKit tạo trang lúc Chromium/Firefox còn chạy) |
| 16 | 11:35 | test-8 | `pnpm test` | **1** | 1867 s | **1 fail**: `world-camera` như test-6 |
| 17 | 12:06 | test-9 | `pnpm test` | **1** | 1871 s | **1 fail**: `world-camera` như test-6 |
| 18 | 12:57 | format-4, typecheck-4, lint-4 | sau sửa `world-camera` và `playwright.gate.config.ts` (WebKit chạy sau cùng) | 0, 0, 0 | 14, 31, 20 s | xanh |
| 19 | 12:58 | test-10 | `pnpm test` | 0 | 1875 s | xanh |
| 20 | 13:29 | test-11 | `pnpm test` | **1** | 502 s | integration **1 fail**: `input-abuse` bị kick sau 6119 ms (ngưỡng ≤ 6000 ms); lỗi thật của server, sửa (mục 4.5); script dừng ở lượt đỏ đầu nên không có test-12 |
| 21 | 13:38–14:02 | input-abuse ×4 | `vitest run … test/input-abuse.int-spec.ts` | 0 ×4 | — | 8/8 mỗi lượt, rồi mới chạy chuỗi cuối |
| 22 | 14:02 | format-5, typecheck-5, lint-5 | | 0, 0, 0 | 24, 40, 30 s | xanh; quét bản quyền 1290 file, 0 kết quả |
| 23 | 14:04 | test-13 | `pnpm test` | 0 | 1913 s | xanh |
| 24 | 14:35 | test-14 | `pnpm test` | 0 | 1889 s | xanh |
| 25 | 15:07 | test-15 | `pnpm test` | 0 | 1814 s | xanh; **3 lượt xanh liên tiếp** |
| 26 | 15:38 | commit | `338e242` | — | — | |
| 27 | 15:38 | build | `pnpm build` | 0 | 29 s | xanh trên `338e242` |
| 28 | 15:39 | NT1-02 | `node dist/main.js` trong thư mục trống, env tối thiểu (script bash) | 0 | 5 s | `server.listening` cổng 3000, `/health` 200 sau 1 s; cổng trống sau khi tắt |
| 29 | 15:39 | NT1-31 ×10 | `export DW_REPEAT=10`; `pnpm --filter @dw/server exec vitest run --config vitest.int.config.mts test/persistence-process.int-spec.ts` | 0 | 389 s | 3 ca × 10 lần đạt |
| 30 | 15:45 | NT1-30, NT1-51 ×10 | (vẫn `DW_REPEAT=10`) `pnpm exec playwright test --project=chromium --project=firefox e2e/reconnect.spec.ts e2e/settings.spec.ts` | 0 | 1677 s | 96/96 |
| 31 | 16:13 | như trên, WebKit | `pnpm exec playwright test --project=webkit e2e/reconnect.spec.ts e2e/settings.spec.ts` | — | — | người điều phối dừng có chủ đích khoảng 16:14 theo yêu cầu tạm dừng của người dùng (đầu script chạy tiếp `⟨SP⟩/post2.sh` ghi "sau khi tạm dừng 2026-12-17 16:14"), nên không có dòng kết thúc; chạy lại ở bước 33 |
| 32 | 18/12 08:02 | build | `pnpm build` | 0 | 71 s | xanh |
| 33 | 08:03 | NT1-30, NT1-51 ×10, WebKit | `export DW_REPEAT=10`; như bước 31 | 0 | 686 s | 47 pass, 1 skip (`settings.spec.ts:63` cần Web Audio, A-350) |
| 34 | 08:15 | NT1-27 60 s | `export DW_SNAPSHOT_RECORD_S=60`; `pnpm --filter @dw/server exec vitest run --config vitest.int.config.mts test/snapshot-rate.int-spec.ts` | 0 | 77 s | đạt: theo tick 20/s ở mọi giây, theo giờ nhận 19–21, 0 tick bị bỏ |
| 35 | 08:16 | NT1-08 IPv6 | integration `auth-lockout` (`--reporter=json`) | 0 | 14 s | 11/11; máy gọi được `[::1]` nên vế đổi IP chạy thật |
| 36 | 08:16 | scan:bundle | `pnpm scan:bundle` | 0 | 11 s | 8 file, 2 237 975 byte, 0 phát hiện |
| 37 | 08:16 | perf | `pnpm test:perf` | **1** | 397 s | 13/14: NT1-23 (a) 1 mẫu ngoài 70–130 ms |
| 38 | 08:25 | perf2 | `pnpm test:perf` (màn hình 120 Hz) | **1** | 405 s | 13/14: NT1-23 (a) 4 mẫu |
| 39 | 08:34 | perf3 | `pnpm test:perf` kèm bộ dò | 0 | 390 s | 14/14 |
| 40 | 08:41–08:52 | NT1-23 ×4 | `pnpm exec playwright test --config playwright.perf.config.ts --grep NT1-23`, mỗi lượt kèm bộ dò | 0 ×4 | khoảng 2 phút 40 s giữa hai lần bắt đầu | 4/4 đạt |
| 41 | 08:53:52 | Demo, lệnh 1 | `docker compose up -d` (PowerShell; clone `338e242` ở `D:\dwdemo`; trước đó đã dừng stack dev và đặt `$env:COMPOSE_PROJECT_NAME='dwdemo'`) | 0 | 1,5 s | tạo network, 2 volume, 3 container (`phase-1/demo-compose-up.txt`) |
| 42 | | Demo, lệnh 2 | `pnpm install` | 0 | 90,6 s | |
| 43 | → 08:55:40 | Demo, lệnh 3 | `pnpm bootstrap` | 0 | 16,6 s | tạo `.env` từ `.env.example`, sinh mật khẩu seed ngẫu nhiên, build shared, migrate 2 migration, seed admin + điều khoản + 3 thông báo (`phase-1/demo-bootstrap-1.txt`) |
| 44 | 08:55:53–08:56:16 | NT1-03 (chạy xen giữa lệnh 3 và lệnh 4) | hash SHA-256 của `.env` (08:55:53); đếm dòng DB (08:55:54); `pnpm bootstrap` lần 2 (08:55:59–08:56:11); đếm dòng DB (08:56:16) | 0 (bootstrap 2) | 12,0 s (bootstrap 2) | "Đã có apps/server/.env: giữ nguyên, không ghi đè."; "No pending migrations to apply."; "Tài khoản admin đã có, không đổi."; số dòng DB không đổi (`phase-1/demo-bootstrap-2.txt`, `phase-1/manual-demo-excerpts.txt`, `phase-1/db-counts/demo-after-bootstrap-*.tsv`) |
| 45 | 08:56:30 | Demo, lệnh 4 | `pnpm dev` (tab Terminal riêng) | (chạy) | 27,5 s tới khi sẵn sàng (08:56:58) | `/health` 200 và client 200; màn đầu ở `http://localhost:5173` lúc 08:57 (cây trợ năng trong `phase-1/manual-demo-excerpts.txt`) |
| 46 | 08:58 | `pnpm dev` + Ctrl+C khi 0 socket | Ctrl+C trong tab `pnpm dev`, rồi bật lại `pnpm dev` cho demo giao diện | — | — | `shutdown.complete` với `exitCode` 0 (`phase-1/manual-demo-excerpts.txt`) |
| 47 | ~09:00–09:40 | Checklist giao diện ROADMAP 5.6 | trình duyệt (4 agent) | — | — | các mục có trong `phase-1/demo-ui-results.json` đạt, trừ 2 mục còn mở: âm thanh (UI p1#6, p2#11, cần tai người) và đọc số đo D-01 (UI p2#2, không kết luận được). Ba mục của checklist không có trong file đó, chỉ có ghi chú của người điều phối (không có bằng chứng lưu): thấy logo và hình nền (excerpts có cây trợ năng màn đầu với heading "Dragon World" và các thông báo; logo và hình nền chỉ có ghi chú về một ảnh chụp không lưu); đăng ký tài khoản A (UI p0 bắt đầu từ "Ghi nhớ" với A đã có); tạo 3 nhân vật HUMAN, SPIRIT, BLOOD có Nam và Nữ, thử nhân vật thứ 4, xoá bằng gõ tên rồi tạo lại (UI p1 bắt đầu trong game với nhân vật đã có) |
| 48 | 09:41 | Tải, thử lần 1 | `SEED_BOT_COUNT=30 pnpm seed:bots` (Git Bash; `pnpm dev` đang chạy) | **1** | 8 s | `EPERM … rename query_engine-windows.dll.node` ở bước `prisma generate` (`phase-1/seed-bots-try1-EPERM.txt`) |
| 49 | 09:41 | | `pnpm bots --count 20 --map dawn_village --duration 300 --spread 600` | **2** | 11 s | dừng ở ramp: `bot001` `INVALID_CREDENTIALS` (chưa có bot) |
| 50 | 09:42 | | `pnpm bots --count 30 --map dawn_village --duration 300 --spread 600 --observer mobile` | **2** | 8 s | như trên |
| 51 | 09:44 | commit | `ed5806d` (A-384), cập nhật vào `D:\dwdemo` | — | — | |
| 52 | 09:44:40 | Chuẩn bị tải | `SEED_BOT_COUNT=30 pnpm seed:bots` (Git Bash, script `demo-load.sh`; server `pnpm dev` ở tab Terminal riêng với `DEV_TOOLS=true`, `RL_LOGIN_PER_10MIN_PER_IP=1000`) | 0 | 8 s | tạo 30 tài khoản, 30 nhân vật (`phase-1/seed-bots-after-A-384.txt`) |
| 53 | 09:44:48–09:50:19 | NT1-38 | `pnpm bots --count 20 --map dawn_village --duration 300 --spread 600` | 0 | 331 s | **NT1-38: ĐẠT**, P1-35: ĐẠT |
| 54 | 09:51:24–09:56:56 | NT1-37 | `pnpm bots --count 30 --map dawn_village --duration 300 --spread 600 --observer mobile` | 0 | 332 s | **NT1-37: ĐẠT**, P1-35: ĐẠT; vì `SEED_BOT_COUNT=30` chỉ đặt cho lệnh `seed:bots`, `pnpm bots` in cảnh báo "--count 30 lớn hơn SEED_BOT_COUNT=20" (30 bot đã có sẵn, không ảnh hưởng) |
| 55 | 09:58–10:07 | NT1-31 tay | `pnpm build`; `cd apps/server; node --enable-source-maps dist/main.js` (`server.listening` 09:58:30); hai người chơi A, B (Chromium headless); Ctrl+C lúc 10:04:09, bật lại 10:05:12; `taskkill //F //PID 11072` (Git Bash) lúc 10:06:34, bật lại khoảng 10:07:13 | 0 (Ctrl+C) | `shutdown.complete` 2123 ms | mục 5, NT1-31 (`phase-1/manual-demo-excerpts.txt`, `phase-1/nt1-31-positions.jsonl`) |
| 56 | ~10:07 | NT1-12 tay | `MAINTENANCE_MODE=true` + khởi động lại; `curl` `/api/public/status` và `POST /api/auth/login`; tắt biến + khởi động lại | — | — | mục 5, NT1-12 (`phase-1/manual-demo-excerpts.txt`) |
| 57 | 10:09–10:11 | NT1-05, Docker "tắt" | `docker compose -p dwdemo stop`; `pnpm test:unit` | 0 (theo ghi chú; log không có dòng `ELIFECYCLE`) | khoảng 2 phút (log: test bắt đầu 10:09:07, kết thúc khoảng 10:11:00) | 2392 pass, 1 skip, như gate (`phase-1/nt1-05-test-unit-docker-off.txt`) |
| 58 | 10:11 | | `pnpm test:e2e` | **1** | ≤ 24 s (log hoàn tất lúc 10:11:24 theo giờ ghi file; log không ghi giờ) | báo lỗi rõ, không treo (mục 5, NT1-05) |
| 59 | ~10:12 | Dọn | `docker compose -p dwdemo down -v`; khởi động lại stack dev | 0 | — | mục 11 |
| 60 | 10:53 | build | `pnpm build:shared` (HEAD `ed5806d`) | không ghi | — | log không lỗi |
| 61 | 10:53:21–11:12:18 | @sla ×10 | `pnpm exec playwright test --config playwright.perf.config.ts --grep @sla --repeat-each=10`, kèm bộ dò | 0 | 1137 s | 120/120 đạt (mục 6.1) |
| 62 | 11:12:18–11:34:34 | NT1-23 ×10 | `pnpm exec playwright test --config playwright.perf.config.ts --grep NT1-23 --repeat-each=10`, kèm bộ dò | **1** | 1336 s | 7/10 đạt; lượt 6, 8, 10 trượt (mục 6.3) |
| 63 | 11:44–11:45 | Kiểm lúc viết báo cáo | `git ls-files --eol` trên `D:\nro` (NT1-45); kiểm dọn dẹp chỉ đọc (cổng, container, thư mục, DB test); `pnpm lint:copyright` | 0 | — | `phase-1/nt1-45-ls-files-eol.txt`, `phase-1/cleanup-check-2026-12-18T1145.txt`; mục 7, mục 11 |
| 64 | 12:14 | Chép trace | chép `trace.zip` của 3 lượt NT1-23 trượt ở loạt 10 lượt từ `test-results/` sang `⟨SP⟩/x10-traces/` (trước mọi lượt Playwright mới, vì Playwright xoá `test-results/`) | 0 | — | dùng cho mục 6.3 |
| 65 | 12:14:31–12:20:51 | NT1-30, NT1-51 integration ×10 | `DW_REPEAT=10 pnpm --filter @dw/server exec vitest run --config vitest.int.config.mts test/reconnect.int-spec.ts test/persistence.int-spec.ts` (Git Bash, khoá máy, HEAD `ed5806d`) | 0 | 380 s | 16/16 test; ca lặp ×10 đạt cả 10 lần (mục 4.6; `phase-1/int10-repeat10.txt`) |
| 66 | 12:20:51–12:24:52 | D-39 và mất mạng im lặng ×10 | 10 lần `pnpm --filter @dw/server exec vitest run --config vitest.int.config.mts test/reconnect.int-spec.ts -t "D-39\|TcpProxy.freeze"` | 0 ×10 | 24 s mỗi lần | 3 test × 10 lần đạt (`phase-1/int10-d39-loop.txt`) |
| 67 | 12:15–12:30 (cùng lúc bước 65–66; chỉ đọc file, không phải lệnh test) | Trích và đối chiếu | script Node trong `⟨SP⟩/report/work3/`: giờ máy của mẫu vi phạm NT1-23 từ trace (`trace-violations.mjs`), chú thích `close-without-41` từ báo cáo HTML (`close-tab-ann.mjs`), tên event và tên bảng `docs/` so với code (`nt147-events.mjs`, `nt147-tables.mjs`) | 0 | — | `phase-1/nt123-x10-trace-violations.txt`, `phase-1/close-tab-annotations.txt`, `phase-1/nt1-47-names-check.txt` |
| 68 | 12:32:46–12:33:50 | NT1-03 chạy lại lần 2 (PowerShell 5.1, bản checkout `D:\nro` đã bootstrap từ trước, HEAD `ed5806d`) | `docker compose up -d`; `pnpm bootstrap`; `pnpm dev` (tab Terminal riêng, chờ `/health` và client 200, rồi Ctrl+C); hash SHA-256 `.env` và số dòng `announcements`, `server_settings`, tài khoản ADMIN trước, sau bootstrap, sau `pnpm dev` | 0; 0; không lỗi | 0,5 s; 18,1 s; sẵn sàng sau 16,7 s | hash `.env` không đổi qua ba bước; `announcements` 3, `server_settings` 1, ADMIN 1 (cùng `accounts` 37) không đổi; `pnpm dev`: "Found 0 errors", `server.listening` cổng 3000, `/health` 200 (`phase-1/nt1-03-rerun-dnro.txt`, `-compose.txt`, `-bootstrap.txt`, `-dev.txt`) |

Bước 41–45: tổng thời gian chạy của 4 lệnh khởi động 136,2 s (1,5 + 90,6 + 16,6 + 27,5), khoảng 2 phút 16 s. Tính theo đồng hồ, từ lúc bắt đầu lệnh 1 (08:53:52) tới lúc `pnpm dev` sẵn sàng (08:56:58) khoảng 3 phút 06 s, vì bước 44 (khoảng 50 s) chạy xen giữa lệnh 3 và lệnh 4. Trước lệnh 1 có hai bước ngoài 4 lệnh: dừng stack dev `dragonworld` và đặt `COMPOSE_PROJECT_NAME=dwdemo` (mục 9). Lần chạy `git ls-files --eol` trên clone (NT1-45) không lưu output.

Giải thích các bước đỏ: mục 4.5.

## 4. Kết quả test và coverage

Số liệu đọc từ log gate (`phase-1/gates-test-extract.txt`; dòng kết quả từng file test và từng test e2e của lượt 13, 14, 15 ở `phase-1/gates-test-13-15-tests.txt`).

### 4.1 Unit (`pnpm test:unit`, phần đầu của `pnpm test`)

| Package | File test | Test pass | Skip | Thời gian Vitest (lượt 13 / 14 / 15) |
|---|---|---|---|---|
| `@dw/shared` | 30 + 1 skip | 516 | 1 | 6,61 / 5,97 / 5,85 s |
| `@dw/server` | 88 | 613 | 0 | 52,30 / 49,76 / 43,36 s |
| `@dw/client` | 106 | 934 | 0 | 67,34 / 65,33 / 64,08 s |
| `@dw/load-bot` | 18 | 115 | 0 | 6,83 / 6,80 / 6,85 s |
| `tools/` (bootstrap, bundle-scan, copyright-scan, lint-config) | 18 | 214 | 0 | 5,39 / 5,07 / 4,42 s |
| **Tổng** | **260 + 1 skip** | **2392** | **1** | |

Lượt 1–11 có 87 file, 609 test ở `@dw/server`; lượt 13–15 thêm `session-discipline.spec.ts` (4 test) cùng lần sửa `INPUT_OVER_BUDGET`. Test bị skip: `packages/shared/src/physics/__fixtures__/generate-golden-run.spec.ts`, bộ sinh lại fixture, chỉ chạy khi đặt `DW_UPDATE_GOLDEN=1`.

### 4.2 Integration (`pnpm --filter @dw/server test:int`, trong `pnpm test:e2e`)

30 file, 265 test, 0 skip ở mọi lượt chạy hết integration (test-11 dừng ở 264 pass, 1 fail). Thời gian lượt 13 / 14 / 15: 396,83 / 395,20 / 396,91 s. Dòng chẩn đoán (lượt 13–15): NT1-27 mọi giây 20 snapshot theo tick, 19–21 theo giờ nhận, không tick nào bị bỏ; NT1-25 despawn 0 ms theo tick server (2–7 ms theo giờ nhận); NT1-28 flood 9990–10 000 input → 2255 px, đối chứng 200 input → 2189–2200 px (ngưỡng ≤ 2310, đối chứng ≥ 2090). Lượt lặp 10 lần của `reconnect`, `persistence` ngày 18/12 (bước 65–66): mục 4.6.

### 4.3 E2E Playwright (trong `pnpm test:e2e`)

`e2e/` có 24 file spec; gate chạy 195 test (65 test × 3 project), không tính test `@perf`; `retries: 0`. Cấu hình gate (`playwright.gate.config.ts`, A-383): Chromium và Firefox 2 worker, WebKit 1 worker chạy sau cùng.

| Lượt | Pass | Fail | Skip | Thời gian Playwright |
|---|---|---|---|---|
| test-13 | 188 | 0 | 7 | 23,4 phút |
| test-14 | 188 | 0 | 7 | 23,2 phút |
| test-15 | 188 | 0 | 7 | 22,0 phút |

Theo project: Chromium 65 pass; Firefox 63 pass + 2 skip; WebKit 60 pass + 5 skip. 7 skip đúng theo A-350: `mobile-touch-cdp.spec.ts` (2 test) chỉ chạy Chromium; WebKit của Playwright trên Windows không có Web Audio nên bỏ `settings.spec.ts:63` và 2 test của `world-audio.spec.ts`.

Một lượt xanh: 2392 unit + 265 integration + 188 e2e = **2845 test pass, 8 skip (7 skip Playwright theo A-350, 1 skip unit bộ sinh fixture golden), 0 fail**; cả `pnpm test` mất 1814–1913 s (30–32 phút).

`pnpm test:perf` (project `perf`, 1 worker): 14 test; kết quả 4 lượt ở mục 6.2. Loạt 10 lượt (project `perf`, `--repeat-each=10`): 12 test `@sla` × 10 = 120 pass (mục 6.1); NT1-23 × 10 = 7 pass, 3 fail (mục 6.3).

### 4.4 Coverage (NT1-06, Vitest coverage v8, ngưỡng làm fail lệnh)

| Phạm vi | Cấu hình ngưỡng | Ngưỡng | Đo được (lượt 13–15) |
|---|---|---|---|
| `packages/shared/src/physics/**` (unit) | `packages/shared/vitest.config.mts` | dòng ≥ 90 % | dòng 100 % (314/314); câu lệnh 100 %; nhánh 100 % (172/172); hàm 100 % (27/27) |
| `apps/server/src/modules/auth/**` (integration, A-189) | `apps/server/vitest.int.config.mts` | dòng ≥ 80 % | dòng 96,66 % (1219/1261); câu lệnh 96,66 %; hàm 98,07 % (102/104); nhánh 84,36–84,46 % |

Các package khác không cấu hình coverage.

### 4.5 Lượt đỏ, test chập chờn và cách xử lý

Từ test-1 tới test-15 có 7 lượt đỏ, mỗi lượt đúng 1 test hỏng. Không thêm thử lại (`retries: 0` giữ nguyên); mọi lượt đỏ đều được tìm nguyên nhân trước khi chạy tiếp.

| Lượt | Test hỏng | Nguyên nhân | Xử lý |
|---|---|---|---|
| test-1 (16/12) | `[webkit] two-players.spec.ts:217` (NT1-48) | Môi trường máy: tiến trình con của WebKit r2388 chết với mã 0xC0000005 khoảng 2,5 s sau khi sinh (4–5 s khi máy bận), `browserContext.newPage` ném "Target page, context or browser has been closed" ở fixture `page`, trước thân test. Tiến trình hỏng quay 100 % một nhân trong DLL phủ màn hình của Nahimic rồi mới chết. Tái hiện bằng script chỉ dùng `playwright-core`, không có code dự án: hai WebKit tạo trang cùng nhịp hỏng 2–3 % lần tạo; một WebKit 0/600 (A-383) | A-383 bản đầu: project `webkit` 1 worker |
| test-4 (16/12) | `[webkit] layout.spec.ts:26` | Như trên | Như trên |
| test-7 (17/12) | `[webkit] physics-parity.spec.ts:92` | Như trên, khi WebKit (1 worker) tạo trang lúc worker kia còn chạy test Chromium hoặc Firefox | A-383 bản cuối: `playwright.gate.config.ts`, WebKit chạy sau khi Chromium và Firefox xong; CLAUDE.md, ARCHITECTURE mục 15.2, ASSUMPTIONS A-383 sửa cùng thay đổi |
| test-6, test-8, test-9 (17/12) | `[webkit] world-camera.spec.ts:128` (nay ở dòng 139) | Lỗi của test: WebKit trả `setViewportSize` trước khi trang nhận cỡ mới, test đọc cỡ cũ rồi chờ tới hết 60 s | `resize()` của test chờ khung game đúng cỡ mới rồi mới đo; không đổi hành vi game hay cách đo của NT1-18 |
| test-11 (17/12) | integration `input-abuse`: flood 1000 input/s, ngưỡng mặc định → kick sau 6119 ms (ngưỡng 5–6 s) | Lỗi thật của server: hai cổng "1 lần/1000 ms" của vi phạm `INPUT_OVER_BUDGET` dùng hai mốc giờ khác nhau (giờ tick và giờ callback hoãn cuối tick), nên có lúc một vi phạm bị gộp mất và cú kick tới muộn | Vi phạm phát hiện trong tick mang giờ của tick (`ctx.nowMs`), gộp, hãm event `error` và đếm audit theo cùng mốc; thêm unit `session-discipline.spec.ts` (có kiểm đột biến); PROTOCOL mục 3.5 ghi rõ mốc giờ. Một lượt rà soát độc lập (6 agent) xác nhận nguyên nhân và tìm thêm 4 điểm cùng loại, đã sửa trong cùng commit. Chạy riêng `input-abuse` 4 lần đều 8/8 trước chuỗi cuối |

Sau ba thay đổi trên, chuỗi test-13, 14, 15 xanh liên tiếp. Lượt WebKit chạy riêng `DW_REPEAT=10` (bước 33, 1 worker, không có trình duyệt khác) không gặp lỗi tạo trang. Phần WebKit ở gate chạy tuần tự nên mỗi lượt lâu thêm vài phút; đổi lại, lượt nào Chromium hoặc Firefox có test hỏng thì WebKit báo "did not run". Cách tính NT1-05 khi lỗi do môi trường máy do trưởng dự án xác nhận (A-383, mục 10).

### 4.6 Lượt lặp và kiểm thêm trên code ứng viên

Phần nào đã chạy đủ 10 lần và phần nào chưa:

- **NT1-31, `DW_REPEAT=10` integration `persistence-process`** (bước 29, `338e242`): sập giữa lúc chạy (×10), tắt êm SIGINT mã 0 (×10), D-52 PostgreSQL chết lúc tắt mã 1 (×10): đạt cả 30 lần (389 s). Test chạy bản build làm tiến trình con và dùng 2 client socket của chính test; sau khi server khởi động lại, test nối lại bằng một lần đăng nhập mới, kiểm vị trí lệch và hai bên thấy nhau. Phần này kiểm việc lưu và khôi phục phía server, không kiểm client thật tự nối lại có backoff và lớp phủ.
- **NT1-30, NT1-51, `DW_REPEAT=10` Playwright** (bước 30, 33): Chromium + Firefox 96/96, WebKit 47 pass + 1 skip. Lặp 10 lần mỗi trình duyệt: NT1-30 (cắt mạng 5 s, nối lại trong grace), NT1-51 (a), (b), (c). Các test khác của hai file chạy 1 lần mỗi trình duyệt, trong đó có `reconnect.spec.ts:189` (giả lập server khởi động lại: `kicked SERVER_SHUTDOWN`, lớp phủ, tự nối lại); tính cả G13–15, test này chạy 4 lần mỗi trình duyệt.
- **Nhánh đóng tab (NT1-51 (b), `world-presence`)**: Playwright ghi chú thích `close-without-41` khi trình duyệt dỡ trang mà gói `41/game` không tới server; khi đó server gỡ A theo đường mất kết nối (LINKDEAD, hết grace 10 s), test chỉ đòi B nhận despawn (A-350). Lượt `DW_REPEAT=10` của NT1-51 (b): Chromium 10/10 đi đường trực tiếp (server nhận `41/game`, gỡ ngay, D-26); Firefox 8/10 trực tiếp, 2/10 dự phòng; WebKit 6/10 trực tiếp, 4/10 dự phòng. Gate G13–15 (2 test đóng tab × 3 lượt = 6 lần mỗi trình duyệt): Chromium 6/6, Firefox 6/6 trực tiếp; WebKit 3/6 (test-13: cả `world-presence` và NT1-51 (b) đi đường dự phòng; test-14: NT1-51 (b)). Từng lần chạy (nguồn, trình duyệt, test, giờ, nhánh) ở `phase-1/close-tab-annotations.txt`, trích từ báo cáo HTML của Playwright trong `⟨SP⟩`. A-350 ghi tỉ lệ dự phòng lúc thử là Firefox 2/20, WebKit 3/20; lần này WebKit cao hơn (7/16). Ở project `perf` (Chromium) mọi lần đóng tab đều đi đường trực tiếp (perf đòi nhánh này, A-350; số đo 2–56 ms ở 14 lượt). Ở các lần đi đường dự phòng, gói `41/game` không tới server nên server không thấy cách thoát (b) theo câu chữ NT1-51 ("lý do `client namespace disconnect`") mà thấy mất kết nối như (c): dòng `characters` được ghi ≤ 1 s sau khi hết grace, không phải ≤ 1 s sau khi đóng tab.
- **Integration lặp 10 lần** (bước 65–66, `ed5806d`, `phase-1/int10-repeat10.txt`, `phase-1/int10-d39-loop.txt`): `DW_REPEAT=10` `reconnect` + `persistence` 16/16 test, mã 0, 380 s. Ca lặp ×10: `reconnect` 1 (nhảy rồi mất transport: rơi, cờ LINKDEAD với người khác, resume ở giây 5, vị trí = RAM), `reconnect` 2 (hết grace: gỡ ở 10 000–10 300 ms, DB = RAM ≤ 1 s, presence xoá, nối lại là đăng nhập mới nạp từ DB), `persistence` (a)(b) (ngắt socket ở `windy_meadow` → dòng `characters` đúng vị trí ≤ 1 s, vào lại đúng map, lệch ≤ 32 px), `persistence` (c) (mất transport, hết grace → `world.leave` `grace_expired`, DB ≤ 1 s sau khi gỡ). Ca không lặp theo `DW_REPEAT` được chạy 10 lần bằng vòng lặp `-t "D-39|TcpProxy.freeze"`: D-39 rơi xuống hố khi LINKDEAD (về spawn `default` cùng khu, không transfer, resume ở spawn), D-39 rơi vào cổng khi LINKDEAD (cổng bị bỏ qua), mất mạng im lặng (ping timeout ≤ 3 s → LINKDEAD, gỡ sau 10 000–10 300 ms): 3 test × 10 lần đạt (cộng 1 lần trong lượt `DW_REPEAT=10`).
- **Chạy ít hơn 10 lần**: các ca còn lại của hai file trên (`reconnect` 5–9; `persistence` autosave, tắt êm trong tiến trình, PostgreSQL chết) chạy 4 lần (G13–15 và bước 65). Client thật tự nối lại sau khi server khởi động lại (vế của NT1-31): demo tay 1 lần (Ctrl+C và `taskkill /F`), e2e giả lập `reconnect.spec.ts:189` 4 lần mỗi trình duyệt; D-52 đã duyệt cách kiểm NT1-31 (integration tiến trình con + demo tay). Lượt tải NT1-37, NT1-38: 1 lần mỗi tiêu chí. Cách kiểm này ghi ở mục 9 và mục 10.
- **Loạt 10 lượt project `perf`** (bước 61–62, `ed5806d`): 12 test `@sla` × 10 = 120/120, mọi ngưỡng thời gian đạt ở cả 10 lượt (mục 6.1); NT1-23 × 10: 7/10 (mục 6.3).
- NT1-27 ghi 60 s (QA MP-18): 3 client, mọi giây 20 snapshot theo tick, 19–21 theo giờ nhận, 0 tick bị bỏ.
- NT1-08: `auth-lockout` 11/11; máy có IPv6 loopback (gọi thử `[::1]` được), nên test "khoá theo tài khoản dù đổi IP (127.0.0.1 và ::1)" chạy cả hai địa chỉ, không phải nhánh chú thích của A-363.
- Trích log: `phase-1/post-extract.txt`.

## 5. Bảng tiêu chí nghiệm thu

Ký hiệu trong cột Bằng chứng:

- **G13–15**: ba lượt `pnpm test` xanh liên tiếp ngày 17/12 (mục 4); dòng kết quả từng file test và từng test e2e ở `phase-1/gates-test-13-15-tests.txt`. Câu "kiểm X" ở cột Bằng chứng là điều test ở cột Test assert. **C/F/W**: chạy và xanh trên Chromium, Firefox, WebKit ở cả ba lượt. `@sla`: ở gate chỉ có giới hạn chống treo, ngưỡng thật kiểm ở perf; `@perf`: chỉ chạy ở perf (A-349).
- **x10**: loạt 10 lượt mỗi test `@sla` của project `perf` (18/12 10:53–11:12, HEAD `ed5806d`, code app như `338e242`; `phase-1/perf-x10-sla-2026-12-18T1053.json`), bằng chứng chính cho ngưỡng thời gian theo quy ước 10/10 (ROADMAP mục 3.1); giá trị dạng "nhỏ nhất–lớn nhất của 10 lượt" (mục 6.1).
- **perf**: 4 lượt `pnpm test:perf` (16/12 12:52 trên cây trước commit; 18/12 08:17, 08:25, 08:34 trên `338e242`), bổ sung cho x10; số đo ở mục 6.2, giá trị dạng "nhỏ nhất–lớn nhất của 4 lượt".
- **Demo**: clone sạch `D:\dwdemo` ngày 18/12; **UI pN#k**: mục thứ k (đếm từ 1) của phần pN trong `phase-1/demo-ui-results.json`; **excerpts**: `phase-1/manual-demo-excerpts.txt` (trích nguyên văn log server và output lệnh của bước demo tay, chép từ màn hình tab Terminal; log gốc không lưu thành file). "Không có bằng chứng lưu": chỉ có ghi chú của người điều phối, không có log, ảnh hay JSON trong `phase-1/`.
- Đường dẫn bằng chứng tương đối với `docs/reports/`.

| Mã | Trạng thái | QA ([P1-ACCEPTANCE](../qa/P1-ACCEPTANCE.md) mục 3, trên `ba99c01`; phần ghi "26/12" là kiểm lại trên `01ab1ed`, mục K1–K7) | Bằng chứng | Test |
|---|---|---|---|---|
| NT1-01 | Đạt | Đạt: Clone sạch `g1b`: compose 2,4 s, install 69,5 s, bootstrap 14,3 s (DB mới), `pnpm dev` server nghe sau 20 s (watch khởi động lại 1 lần, 25 s), Vite 1,1 s; màn Đăng nhập có logo và nền (ảnh 01). Sai lệch: compose cần `-p dwqa` + cổng `DW_*`, `.env` tạo trước (mục 13). **26/12: Đạt** trên clone sạch (K3) | Demo trên Windows 11, PowerShell 5.1 (3 lệnh đầu qua `demo-setup.ps1`), Docker Desktop đang chạy, clone `338e242`: `docker compose up -d` 1,5 s, `pnpm install` 90,6 s, `pnpm bootstrap` 16,6 s, đều mã 0; `pnpm bootstrap` tự tạo `.env` từ `.env.example`, migrate, seed (`phase-1/demo-bootstrap-1.txt`); `pnpm dev` (tab Terminal riêng) sẵn sàng sau 27,5 s, `/health` 200, client 200 (`phase-1/demo-timings.txt`). Tổng thời gian chạy 4 lệnh khoảng 2 phút 16 s; tính theo đồng hồ khoảng 3 phút 06 s vì bước kiểm NT1-03 chạy xen giữa lệnh 3 và lệnh 4 (mục 3). Màn đầu ở `http://localhost:5173` lúc 08:57: cây trợ năng có heading "Dragon World", heading "Đăng nhập", heading "Thông báo bảo trì" ("Bảo trì định kỳ") và heading "Sự kiện" ("Lễ hội Bình Minh") từ seed (excerpts); logo và hình nền chỉ thấy trên ảnh chụp không lưu (không có bằng chứng lưu). Sai lệch: trước lệnh 1 đã dừng stack dev và đặt `COMPOSE_PROJECT_NAME=dwdemo` để không đụng container, volume của stack dev trên cùng máy (A-139, mục 9) | Unit `tools/bootstrap/run-bootstrap.spec.mjs`, `env-file.spec.mjs`, `wait-for-postgres.spec.mjs` (G13–15) |
| NT1-02 | Đạt | Đạt: `node dist/main.js` từ thư mục trống, không `.env`: `/health` 200 sau 2,1 s (`db: up`, `redis: up`), không sinh file; production thiếu secret: mã 1, chỉ in tên biến; gate QA ×3 | Trên bản build của `338e242`: `node dist/main.js` trong thư mục trống, không `.env`, env tối thiểu → `server.listening` cổng 3000, `GET /health` 200 sau 1 s (`db: up`, `redis: up`), cổng trống sau khi tắt (`phase-1/nt1-02-health.json`, `phase-1/post-extract.txt`). Production thiếu secret → mã 1 và chỉ in tên biến: integration (G13–15) | `apps/server/test/config.int-spec.ts`; unit `load-config.spec.ts` (thiếu từng secret), `env-file.spec.ts` |
| NT1-03 | Đạt | Đạt: Lần 2 trên `g1b`: compose mã 0, bootstrap mã 0 (12,3 s): "giữ nguyên, không ghi đè", "No pending migrations", "Tài khoản admin đã có"; hash `.env` không đổi. Xem QA-P1-17 (bootstrap khi `pnpm dev` đang chạy) | Chạy lại lần 2 cả ba lệnh trên bản checkout `D:\nro` (đã bootstrap từ trước), PowerShell 5.1, HEAD `ed5806d` (mục 3 bước 68): `docker compose up -d` mã 0 (0,5 s), `pnpm bootstrap` mã 0 (18,1 s; "Đã có apps/server/.env: giữ nguyên, không ghi đè.", "No pending migrations to apply.", "[seed] Tài khoản admin đã có, không đổi."), `pnpm dev` lên không lỗi ("Found 0 errors", `server.listening` cổng 3000, `/health` 200 sau 16,7 s); hash SHA-256 `.env` giống nhau trước, sau bootstrap và sau `pnpm dev`; `announcements` 3, `server_settings` 1, tài khoản ADMIN 1 không đổi (`phase-1/nt1-03-rerun-dnro.txt`, `nt1-03-rerun-compose.txt`, `nt1-03-rerun-bootstrap.txt`, `nt1-03-rerun-dev.txt`). Thêm ở demo clone sạch: `pnpm bootstrap` lần 2 mã 0 với cùng các dòng trên (`phase-1/demo-bootstrap-2.txt`), hash và mtime `.env` không đổi (`phase-1/manual-demo-excerpts.txt`), số dòng trước/sau bằng nhau (`phase-1/db-counts/demo-after-bootstrap-1.tsv`, `-2.tsv`) | Integration `database.int-spec.ts` (seed 2 lần); unit `tools/bootstrap/env-file*.spec.mjs`, `run-bootstrap.spec.mjs` |
| NT1-04 | Đạt | Đạt: typecheck 0 lỗi; lint 0 lỗi, 8 cảnh báo `max-lines`; format:check 0; `pnpm build` mã 0 (28 s) | `pnpm typecheck` 0 lỗi (gồm `e2e/tsconfig.json`); `pnpm lint` 0 lỗi, 8 cảnh báo `max-lines` (file 305–398 dòng, đều < 400); `pnpm build` mã 0 trên `338e242` (29 s, 71 s). File > 400 dòng và `any` là lỗi ESLint (`dw/max-lines-hard`, `@typescript-eslint/no-explicit-any`) | `tools/lint-config/eslint-config.spec.mjs` |
| NT1-05 | Đạt; trên mã sau vòng sửa: 1 lượt đỏ (WebKit), rồi 3 lượt xanh liên tiếp. QA 26/12: Đạt theo D-57 | Đạt: 3/3 lượt `pnpm test` liên tiếp xanh (mục 4); Docker Desktop tắt thật (không do QA): unit 2 392 đạt; `test:e2e` khi dừng stack QA: mã 1 sau 18,1 s, "prisma migrate deploy thất bại (Docker đã chạy chưa?)" + P1001. **26/12: Đạt theo D-57**: lượt 1, 2 xanh; lượt 3 đỏ vì một test WebKit hỏng lúc tạo trang, không tính; lượt 4 chạy bù xanh (K4) | G13–15: ba lượt `pnpm test` liên tiếp xanh (mục 4), integration dùng `dragonworld_test` + Redis `/1`, Playwright tự bật server và client bằng `webServer`, `test:e2e` tự chạy `playwright install chromium firefox webkit`; số dòng 8 bảng của DB dev trước và sau mỗi lượt bằng nhau (`phase-1/db-counts/dev-*-test-1[3-5].tsv`; 24 bản chụp của lượt 1–15 trùng nhau). Docker "tắt" (demo 10:09–10:11): `docker compose -p dwdemo stop` (dừng container, daemon vẫn chạy); clone lúc đó đã bootstrap, đã dùng cho demo khoảng 1 giờ và đã cập nhật lên `ed5806d`, không còn là clone sạch (mục 9). `pnpm test:unit` tự build `@dw/shared` rồi 2392 test pass, 1 skip (`phase-1/nt1-05-test-unit-docker-off.txt`; mã 0 theo ghi chú, log không có dòng `ELIFECYCLE`). `pnpm test:e2e` mã 1 với "prisma migrate deploy thất bại (Docker đã chạy chưa?)" và "P1001: Can't reach database server at `127.0.0.1:5432`", không treo (`phase-1/nt1-05-test-e2e-docker-off.txt`); log không ghi giờ, theo giờ ghi file hai log trong `⟨SP⟩` lệnh xong ≤ 24 s sau khi `test:unit` xong (ngưỡng ≤ 30 s); số 18,3 s đo tay không có bằng chứng lưu. Lịch sử 7 lượt đỏ và cách xử lý: mục 4.5; cách tính lỗi do môi trường chờ trưởng dự án (A-383) *(Cập nhật 24/12, mã sau vòng sửa: 4 lượt, lượt 1 đỏ 1 test vì WebKit chết lúc tạo trang, lượt 2, 3, 4 xanh liên tiếp; mục 12.2. Phần `pnpm test:unit` khi Docker tắt chưa chạy lại, mục 12.6.)* | Toàn bộ gate; `apps/server/test/global-setup.ts`, `e2e/global-setup.ts`, `test/support/reset-test-data.ts` |
| NT1-06 | Đạt | Đạt: Gate QA: `physics/**` 100 % dòng (314/314), `modules/auth/**` 96,66 % (1219/1261) | `physics/**` 100 % dòng (314/314), ngưỡng 90; `modules/auth/**` 96,66 % dòng (1219/1261), ngưỡng 80; ngưỡng đặt ở `coverage.thresholds.lines` nên thiếu là lệnh đỏ (mục 4.4) | Unit `packages/shared/src/physics/*.spec.ts`; integration `apps/server/test/*.int-spec.ts` |
| NT1-07 | Đạt | Đạt: Gate QA ×3; checklist: đăng ký qua "Xem điều khoản" → "Tôi đồng ý" → vào thẳng Tạo nhân vật (ảnh 02, 03) | G13–15: hash bắt đầu `$argon2id$v=19$m=19456,t=2,p=1$`, mọi ca bị từ chối 0 lần hash, đăng ký hợp lệ đúng 1 lần; `TERMS_NOT_ACCEPTED`, `TERMS_OUTDATED`, trường thừa 400; 10 request song song cùng email → 1 tài khoản; log mức trace không chứa mật khẩu hay token. Demo: C đăng ký qua modal điều khoản ("Xem điều khoản" → "Tôi đồng ý", UI p0#2); B tick ô điều khoản trực tiếp (UI p0#4); A đăng ký qua modal theo ghi chú của người điều phối (không có bằng chứng lưu) | `apps/server/test/auth.int-spec.ts`, `password-reset.int-spec.ts`; `e2e/auth.spec.ts:51` (C/F/W) |
| NT1-08 | Đạt | Đạt: Gate QA ×3 | G13–15 và lượt riêng 18/12 (11/11, vế đổi IP chạy thật qua 127.0.0.1 và `::1`, `phase-1/auth-lockout-ipv6-2026-12-18T0816.json`): lần 6 → 429 `TOO_MANY_ATTEMPTS` + `Retry-After`; 4 sai → 1 đúng → 4 sai không khoá; ngưỡng qua env; đang khoá refresh vẫn 200 và xoay (D-44); socket đang chơi không bị ngắt. Demo: 5 sai rồi mật khẩu đúng → 429, `Retry-After: 886` (UI p0#3). Vế "sau 15 phút đăng nhập được" chỉ kiểm ở integration với thời gian khoá ngắn qua env | `apps/server/test/auth-lockout.int-spec.ts`, `gateway-multiplayer.int-spec.ts`; unit `login-lockout.spec.ts`; `e2e/auth.spec.ts:175` (C/F/W) |
| NT1-09 | Đạt | Đạt: Gate QA ×3; thấy thật `RL_REGISTER_PER_HOUR_PER_IP` = 5 trả 429 khi QA đăng ký nhiều lần trong ngày | G13–15: register/login/refresh vượt `RL_*` → 429 + `Retry-After`, `X-Forwarded-For` giả không né được; sai mật khẩu và tài khoản không tồn tại cùng 401, cùng body; quên mật khẩu với email không tồn tại cùng phản hồi. Đăng ký vẫn trả 409 `EMAIL_TAKEN`/`USERNAME_TAKEN` theo PROTOCOL mục 10 | `auth-lockout.int-spec.ts`, `rate-limit.int-spec.ts`, `auth.int-spec.ts`, `password-reset.int-spec.ts`; `e2e/auth.spec.ts:155` (C/F/W) |
| NT1-10 | Đạt | Đạt: Gate QA ×3; refresh client thật qua proxy (mục 9.3) | G13–15: cookie `HttpOnly`, `SameSite=Strict`, `Path=/api/auth`, `Secure` khi bật; ghi nhớ `Max-Age=2592000`, không ghi nhớ là cookie phiên và hết hạn 12 giờ phía server; `exp − iat` = 900; xoay `gen` +1; dùng lại thế hệ cũ → 401, thu hồi `sid`, audit, `kicked SESSION_REVOKED`; 2 request song song → 1 thành công; MAC sai không thu hồi; `BANNED` 403 không xoay; bảo trì 503 không `Set-Cookie`; `Origin` lạ 403. Demo: "Ghi nhớ" giữ đăng nhập qua lần mở lại trình duyệt (cookie bền 30 ngày), không ghi nhớ thì về màn đăng nhập (UI p0#1). Rủi ro còn mở: Q-22 | `auth.int-spec.ts`, `auth-refresh.int-spec.ts`, `gateway-session.int-spec.ts`; unit `refresh-cookie.spec.ts`; `e2e/auth.spec.ts:51`, `:94` (C/F/W) |
| NT1-11 | Đạt | Đạt: Gate QA ×3 | G13–15: mail tới Mailpit ≤ 5 s, link `${PUBLIC_APP_URL}/reset-password?token=…`, hạn 30 phút; token dùng lại, sửa, hết hạn → 400; đặt lại thu hồi mọi phiên và socket nhận `kicked SESSION_REVOKED`. Demo: mail tới trong khoảng 1 s, đặt lại xong mật khẩu cũ 401, mới 200, dùng lại token 400 `RESET_TOKEN_INVALID` (UI p0#5) | `password-reset.int-spec.ts`, `gateway-session.int-spec.ts`; `e2e/auth.spec.ts:193` (C/F/W) |
| NT1-12 | Đạt | Đạt: Gate QA ×3; màn Đăng nhập hiện "Bảo trì định kỳ" và "Lễ hội Bình Minh" từ seed (ảnh 01) | G13–15: seed 3 thông báo, trả 1 `MAINTENANCE` + 1 `EVENT`; HTML hiển thị dạng chữ; app khởi động với `MAINTENANCE_MODE=true` chặn register, login, refresh, socket của mọi role trừ ADMIN; điều khoản từ `GET /api/public/terms`. Demo tay (khoảng 10:07, excerpts): `MAINTENANCE_MODE=true` + khởi động lại → `/api/public/status` `maintenance.active: true`; `POST /api/auth/login` 503 `{"error":{"code":"MAINTENANCE",…}}`; màn "Máy chủ đang bảo trì" ("Trang sẽ tự kiểm tra lại sau mỗi 30 giây.", nội dung thông báo, nút "Đăng nhập tài khoản khác"); tắt bảo trì + khởi động lại → `maintenance.active=false`, trang tự sang "Chọn nhân vật — 3/3 nhân vật" trong ≤ 30 s (log server `POST /api/auth/refresh 200`, `GET /api/characters 200`). "Danh sách rỗng không vỡ khung" chỉ kiểm ở unit jsdom (A-365) | `server-status.int-spec.ts`, `auth-refresh.int-spec.ts`, `gateway-handshake.int-spec.ts`; unit `login-screen.spec.tsx`, `maintenance-screen.spec.tsx`; `e2e/auth.spec.ts:234`, `:247` (C/F/W) |
| NT1-13 | Đạt | Đạt: Gate QA ×3 | G13–15: `NAME_INVALID` (`ab`, 17 ký tự, có khoảng trắng, chữ Cyrillic, `x²y`), tên thô > 64 code unit → `VALIDATION_FAILED`, `NAME_RESERVED` (gồm từ Danh sách A dựng lúc chạy), tên hợp lệ được nhận, `NAME_TAKEN` khác hoa thường và NFC/NFD; base64 khớp LEGAL mục 2 (thiếu 0, thừa 0) | `characters.int-spec.ts`; unit `name-rules.spec.ts`, `reserved-names.spec.ts`; `e2e/characters.spec.ts:255` (C/F/W) |
| NT1-14 | Đạt | Đạt: Gate QA ×3; checklist: thứ 4 → "Bạn đã có đủ số nhân vật tối đa…", vẫn 3/3; xoá chỉ bật khi gõ đúng tên; tạo lại cùng tên được (ảnh 07–11) | G13–15: thứ 4 → 409 `CHARACTER_LIMIT`; 10 request song song khi có 2 → đúng 1; xoá mềm phải gõ đúng tên, tạo lại cùng tên được; id đã xoá → `CHARACTER_NOT_FOUND`; tài khoản khác → 404. Demo: nhân vật thứ 4 bị từ chối ("Bạn đã có đủ số nhân vật tối đa…"), xoá bằng gõ lại tên rồi tạo lại cùng tên (ghi chú của người điều phối, không có bằng chứng lưu) | `characters.int-spec.ts`, `gateway-handshake.int-spec.ts`, `gateway-session.int-spec.ts`; `e2e/characters.spec.ts:236`, `:271` (C/F/W) |
| NT1-15 | Đạt | Đạt: x10: preview 17,3–44,4 ms (≤ 100); checklist: HUMAN nam, SPIRIT nữ, BLOOD nam (ảnh 08) | x10: preview đổi chậm nhất 16,8–43,7 ms, 10/10 lượt ≤ 100 ms; perf 16,3–23,8 ms. G13–15: chỉ số 3 tộc × nam/nữ khớp `races.ts`, nam = nữ; `gender` thiếu hoặc lạ → 400; key `_g1` ở preview, trong game và ở người chơi khác qua `entity:spawn`. Demo: B tạo ThuHa (Linh Tộc, Nữ), A thấy texture `char_spirit_h0_c0_o0_g1` (UI p2#1); 3 nhân vật HUMAN nam, SPIRIT nữ, BLOOD của A theo ghi chú (không có bằng chứng lưu) | `characters.int-spec.ts`; unit `races.spec.ts`, `stats.spec.ts`, `character-create-screen.spec.tsx`; `e2e/characters.spec.ts:115`, `:144` (`@sla`), `:195` (C/F/W + perf + x10) |
| NT1-16 | Đạt | Đạt: Gate QA ×3 (unit) | G13–15: validator 0 lỗi cho 2 map; `dawn_village` 120×20 = 3840 px; `windy_meadow` 140×24; mỗi map có spawn `default` | Unit `content-maps.spec.ts`, `validate-map.spec.ts` |
| NT1-17 | Đạt | Đạt: x10: chạy 220 px/s, đi bộ 110 px/s, đỉnh nhảy lệch 0 px; gate QA ×3 (golden run C/F/W) | x10: đỉnh nhảy lệch 0 px so với 106,75 px ở 10/10 lượt (≤ 2); chạy 220 px/s, đi bộ 110 px/s theo tick server ở cả 10 lượt; perf 4 lượt như trên. G13–15: golden run 10 000 bước trong trình duyệt (bản source và bản minify) trùng khít bản build CJS của server, C/F/W. Demo: chạy ±220, đi bộ ±110 px/s mỗi input, đỉnh nhảy 106,75 px (UI p1#1) | Unit `player-physics.spec.ts`, `player-physics.collision.spec.ts`, `player-physics.golden.spec.ts`; `e2e/physics-parity.spec.ts:85`, `:92` (C/F/W); `e2e/world-controls.spec.ts:83` (`@sla`) |
| NT1-18 | Đạt | Đạt: Gate QA ×3 | G13–15: camera trong map và parallax phủ kín ở 1366×768, 1920×1080, 740×360 và sau đổi cỡ; HUD ≤ 15 % ở 1280×720 (C/F/W). Demo ở 1280×720: hai mép map đúng biên, parallax `far` 0,1500, `near` 0,4501 (UI p1#2) | `e2e/world-camera.spec.ts:139` (C/F/W); unit `camera-system.spec.ts`, `parallax-system.spec.ts` |
| NT1-19 | Đạt | Đạt: x10: lần đầu 654,8–723,1 ms; chậm nhất trong 20 lượt 673,8–726,2 ms (≤ 2000) | x10: qua cổng lần đầu 656,8–741,4 ms, chậm nhất trong 20 lượt 705,6–741,2 ms, 10/10 lượt ≤ 2000; perf 677–741 ms. G13–15: không `move:input` từ `map:enter` tới ack `map:ready`, cooldown, `minLevel`, map đích đầy, respawn giữ khu, DB lưu map mới. Demo: 713 ms ở cửa sổ hiện, 811–872 ms ở Chromium headless dựng bằng phần mềm (UI p1#3) | `e2e/world-portal.spec.ts:97`, `:149` (`@sla`), `:212`; `e2e/full-flow.spec.ts:128` (C/F/W); `portal.int-spec.ts`, `world.int-spec.ts`, `anti-abuse.int-spec.ts` |
| NT1-20 | Đạt | Đạt: Gate QA ×3; x10 10 vòng qua lại 10/10 | G13–15: ở `dawn_village` không có request tới `windy_meadow.tmj`; `textureCount` không tăng sau 10 vòng qua lại (C/F/W); x10: test 10 vòng qua lại đạt 10/10 | `e2e/world-portal.spec.ts:97`, `:149`; unit `map-assets.spec.ts`, `map-data-loader.spec.ts` |
| NT1-21 | Đạt | Đạt: Gate QA ×3 | G13–15: mini-map 1 điểm mình, 1 điểm mỗi người trong AOI, 1 điểm mỗi portal, điểm di chuyển theo người (C/F/W). Demo một người: đúng 2 điểm (mình, portal) (UI p1#7) | `e2e/world-hud.spec.ts:134`, `e2e/world-presence.spec.ts:46`, `e2e/two-players.spec.ts:82`; unit `hud.spec.tsx`, `minimap-system.spec.ts` |
| NT1-22 | Đạt | Đạt: x10: A thấy B −12–45 ms, B thấy A 3–46 ms | x10: A thấy B −3–37 ms, B thấy A 4–41 ms, 10/10 lượt ≤ 1000 (tính từ ack `map:ready`; một lượt −3 ms, ghi nguyên như JSON); perf 7–26 ms. Demo: `localhost` và `127.0.0.1` thấy nhau kèm "tên · Cấp 1" (UI p2#1) | `e2e/two-players.spec.ts:82` (`@sla`, C/F/W + perf + x10); `gateway-multiplayer.int-spec.ts` |
| NT1-23 | Đạt sau vòng sửa (18/12: **Không đạt**) | **Không đạt**: x10: 8/10 (mục 5, QA-P1-18). **26/12: Đạt**, x10: 10/10; (c) thấp nhất 57,4 FPS, chưa có sửa mã (K2) | Quy ước 10/10 (ROADMAP mục 3.1): loạt x10 trên `ed5806d` (code app như `338e242`) đạt 7/10: lượt 6 và 8 trượt (a) 1 mẫu, lượt 10 trượt (a) 3 mẫu và (c) một cửa sổ 1 s dưới 55 FPS ở cả A (41,9) và B (44,6) (`phase-1/perf-x10-nt123-2026-12-18T1112.json`). Mọi lượt đo trên code ứng viên: 12/17 (`pnpm test:perf` 1/3, chạy riêng NT1-23 4/4, x10 7/10); lượt 16/12 trên cây trước các bản sửa cuối đạt, không gộp (mục 6.3). (b), (d), `self.snaps` đạt ở cả 18 lượt; (d) lệch người khác lớn nhất 21,6–32,0 px ở loạt x10, sát ngưỡng 33 px; lượt tải 31,6 px (20 bot) và 32,4 px (30 bot) (mục 6.7). Giờ từng mẫu vi phạm của 3 lượt trượt lấy từ trace (`phase-1/nt123-x10-trace-violations.txt`): lượt 16 trùng đúng lúc event loop server e2e nghẽn 214 ms; lượt 14 và 18 không có nghẽn ≥ 100 ms; nguyên nhân chưa xác lập (mục 6.3). Lượt 16 tính là trượt, không tính "không hợp lệ" (lý do ở mục 6.3; nếu tính không hợp lệ thì loạt 10 lượt là 7/9, vẫn Không đạt). Cách tính chờ trưởng dự án (Q-23); ngưỡng và cách đo không đổi *(Cập nhật 24/12, mã sau vòng sửa: `pnpm test:perf` ×10 liên tiếp 10/10, mục 12.4. Chưa có số của QA trên mã này.)* | `e2e/smoothness.spec.ts:41` (`@perf`); unit `smoothness-meter.spec.ts`, `smoothness-extras.spec.ts`, `interpolation-system.spec.ts` |
| NT1-24 | Đạt | Đạt: Gate QA ×3; x10 10/10 | G13–15: tuple của A ở B khớp trạng thái server cùng tick, đủ IDLE, WALK, RUN, JUMP, FALL và cờ `FACING_LEFT`; e2e kiểm chuỗi anim và hướng mặt ở B (C/F/W + perf); x10: test này đạt 10/10 | `observer.int-spec.ts`; `e2e/two-players.spec.ts:82` (`@sla`); unit `player-physics.spec.ts` (`deriveAnim`) |
| NT1-25 | Đạt | Đạt: x10: 2,3–16 ms; tick gỡ − tick chạm cổng = 0 ở 10/10 | x10: 2–16 ms từ tick A chạm cổng tới lúc B nhận `entity:despawn`, 10/10 lượt ≤ 1000; tick gỡ trùng tick chạm (0 tick) ở cả 10 lượt; perf 4,7–14,6 ms. Integration (G13–15): 0 ms theo tick server, 2–7 ms theo giờ nhận; 0 snapshot/spawn/chat chéo map | `portal.int-spec.ts`, `chat.int-spec.ts`; `e2e/two-players.spec.ts:160` (`@sla`, C/F/W + perf + x10) |
| NT1-26 | Đạt | Đạt: Gate QA ×3 | G13–15: biên dx 1000/1001, 1200/1201, dy 700/701, 900/901 (unit); dao động 1050–1150 px trong 5 s sinh 0 spawn/despawn; `AOI_RADIUS_X=600` qua env có hiệu lực với app khởi động mới; e2e despawn khi dx > 1200, spawn lại khi dx < 1000 (C/F/W). Demo: dx 1095 vẫn thấy, 1304 mất, 1073 chưa thấy lại, 941 thấy lại (UI p2#6) | Unit `aoi-diff.spec.ts`; `gateway-multiplayer.int-spec.ts`, `observer.int-spec.ts`; `e2e/world-aoi.spec.ts:126` |
| NT1-27 | Đạt | Đạt: Gate QA ×3 (ghi 12 s mặc định) | G13–15 (ghi 12 s) và lượt 60 s trên `338e242` (`DW_SNAPSHOT_RECORD_S=60`): mọi giây 20 snapshot theo tick, 19–21 theo giờ nhận, 0 tick bị bỏ; mọi gói qua `WorldSnapshotStrictSchema` có tick và ack seq; keyframe ≤ 20 tick; không frame nào chứa `accountId`, email, tên đăng nhập hay `characterId` của người khác | `snapshot-rate.int-spec.ts`; unit `snapshot-builder.spec.ts`, `entity-public.spec.ts` |
| NT1-28 | Đạt | Đạt: Gate QA ×3 | G13–15: flood 1000 input/s trong 10 s đi 2255 px (≤ 2310), đối chứng 2189–2200 px (≥ 2090); ngưỡng mặc định kick `PROTOCOL_VIOLATION` ở giây 5–6; tràn hàng đợi bỏ lặng lẽ; 1024/1025 byte; `__proto__` + log có cấu trúc; 10 vi phạm/10 s → kick + audit; `move:input` trước `map:ready` bỏ lặng lẽ, `chat:send` → `NOT_IN_GAME`; qua cổng 20 lần mỗi trình duyệt không bị kick. Lỗi mốc giờ `INPUT_OVER_BUDGET` tìm ra ở test-11 đã sửa (mục 4.5) | `input-abuse.int-spec.ts`, `anti-abuse.int-spec.ts`, `gateway-session.int-spec.ts`, `portal.int-spec.ts`; unit `session-discipline.spec.ts`, `inbound-pipeline.spec.ts`, `violation-tracker.spec.ts`; `e2e/world-portal.spec.ts:149` |
| NT1-29 | Đạt | Đạt: x10: 32–94 ms (≤ 1000) | x10: kết nối cũ nhận `kicked` sau 25–44 ms, 10/10 lượt ≤ 1000; perf 28–41 ms. G13–15: không bao giờ có 2 entity cùng nhân vật; access token hết hạn giữa phiên không ngắt socket; nối lại bằng token cũ → `AUTH_EXPIRED`, token mới → resume; vượt giới hạn kết nối theo IP và tài khoản → `RATE_LIMITED` (test hạ ngưỡng qua env). Demo: tab cũ hiện "Tài khoản vừa đăng nhập ở nơi khác.", không tự nối lại trong 22,7 s (UI p2#7) | `e2e/kicked.spec.ts:72` (`@sla`, C/F/W + perf + x10); `gateway-session.int-spec.ts`, `reconnect.int-spec.ts`, `gateway-handshake.int-spec.ts`; unit `game-socket.spec.ts` |
| NT1-30 | Đạt, đo lại sau vòng sửa | **Không đạt**: Hộp đen QA cắt mạng 5 s: 4/8 `resumed: true` (mục 9.1, QA-P1-16). Phần còn lại đạt: gate QA ×3; đóng tab → người khác thấy biến mất x10 3–52 ms. **26/12: Đạt**: cắt mạng 5 s 10/10 `resumed: true` (K1) | Cắt mạng 5 s, nối lại trong grace (vế "10/10 lần" của NT1-30): `DW_REPEAT=10` trên `338e242`, Chromium, Firefox, WebKit mỗi trình duyệt 10/10 (`resumed: true`, `map:enter` lý do `resume`, spawn lệch ≤ 1 px so với vị trí server, lớp phủ, B thấy cờ LINKDEAD) (`phase-1/post-extract.txt`). Đóng tab → người khác thấy biến mất ≤ 1 s (D-26): x10 3–43 ms, 10/10 (CPU cả máy lúc đo 84–99 %), perf 2–51 ms, cả hai ở Chromium đi đường trực tiếp. Đăng xuất / "Về chọn nhân vật" → người khác thấy biến mất: x10 2–34 ms / 14–45 ms, 10/10. Phía server của resume trong grace (rơi, cờ LINKDEAD, vị trí = RAM), hết grace (gỡ ở 10 000–10 300 ms, DB = RAM ≤ 1 s, nối lại nạp từ DB), LINKDEAD rơi khỏi đáy về spawn, LINKDEAD chạm portal (D-39): integration `reconnect` 10/10 mỗi ca (bước 65–66, `ed5806d`: `DW_REPEAT=10` cho resume và hết grace, vòng lặp 10 lần cho hai ca D-39 và ca mất mạng im lặng: ping timeout ≤ 3 s, gỡ sau 10 000–10 300 ms; `phase-1/int10-repeat10.txt`, `phase-1/int10-d39-loop.txt`), cộng 3/3 ở G13–15. Đóng tab ở Firefox, WebKit có lúc đi đường dự phòng của A-350 (gỡ sau grace 10 s): `world-presence` ở gate WebKit 1/3 lượt (`phase-1/close-tab-annotations.txt`, mục 4.6); tiêu chí tính Đạt khi chấp nhận nhánh này (mục 10 mục 7). Demo: cắt mạng 5 s, nối lại sau 8,95 s và 9,55 s, lệch 0 px (UI p2#8); thời điểm này sát grace 10 s (mục 8, mục 10) *(Cập nhật 24/12: phép "cắt mạng 5 s" ở trên giữ lần nối lại rồi thả đúng lúc hết cắt nên không thấy lỗi QA-P1-16. Sau D-55, ca cắt mạng thật 5 s: 10/10 `resumed: true` ở mỗi trình duyệt, mục 12.3. Chưa có số của QA trên mã này.)* | `e2e/reconnect.spec.ts:71`; `e2e/world-presence.spec.ts:46` (`@sla`); `e2e/settings.spec.ts:180` (`@sla`); `reconnect.int-spec.ts`, `gateway-session.int-spec.ts`; unit `simulation.phase.spec.ts` |
| NT1-31 | Đạt | Đạt: NET-11: PG dừng → mã 1; đối chứng mã 0, vào lại lệch 0 px (mục 9.2); gate QA ×3 (`persistence-process`); 2 lượt tải 300 s có autosave: 0 tick > 50 ms | Cách kiểm theo D-52 (integration tiến trình con + demo tay). 10/10: `DW_REPEAT=10` `persistence-process` trên `338e242`: sập thật, tắt êm SIGINT mã 0, PostgreSQL chết lúc tắt mã 1, mỗi ca 10 lần, 30/30 (`phase-1/post-extract.txt`); test dùng 2 client socket của chính test, nối lại bằng lần đăng nhập mới (mục 4.6). Client thật tự nối lại có backoff và lớp phủ: demo tay 1 lần; e2e `reconnect.spec.ts:189` (giả lập khởi động lại) 4 lần mỗi trình duyệt; chưa đủ 10 lần (mục 9). Demo tay (server bản build, A, B Chromium headless; log server ở excerpts, vị trí client ở `phase-1/nt1-31-positions.jsonl`): Ctrl+C → `shutdown.flushed` saved 2, unsaved 0 (1786 ms) → `session.kick SERVER_SHUTDOWN` hai socket → `shutdown.complete` 2123 ms, `exitCode` 0; server tắt khoảng 60 s (người điều phối bật lại lúc 10:05:12), A, B tự nối lại 3,6 s và 5,2 s sau `server.listening` (lớp phủ "Máy chủ đang khởi động lại. Đang kết nối lại…"), lệch A 0 px, B 0 px. `taskkill /F` 1,2 s sau khi A chạy 3 s (682 px): server tắt khoảng 39 s (người điều phối bật lại), A, B nối lại 42,9 s và 43,4 s sau lúc kill; các lần thử trước đó (gồm +20,5 s, +31 s) rơi vào lúc server còn tắt; lệch A 22 px, B 0 px (ngưỡng ≤ 2200 px). Vế "không tick nào > 50 ms do ghi DB": integration `persistence.int-spec.ts` ca "NT1-31: ghi ~1 s một lần, không bao giờ trong tick" (G13–15 và bước 65) và hai lượt tải 300 s có autosave, 0 tick > 50 ms (mục 6.7); tick chậm lúc demo tay không dùng để đánh giá (mục 8) | `persistence-process.int-spec.ts`, `persistence.int-spec.ts`; `e2e/reconnect.spec.ts:189` (C/F/W); unit `autosave.phase.spec.ts`, `game-socket.spec.ts` |
| NT1-32 | Đạt | Đạt: Gate QA ×3 | G13–15: cùng khu nhận, khu khác và map khác không nhận; rỗng, quá dài → `{ ok: false }`; tin thứ 6 trong 10 s → `RATE_LIMITED`; người vào sau 0 tin cũ; `from` do server gắn; HTML hiện nguyên văn (C/F/W). Demo: chat hai chiều, tin thứ 6 bị chặn với đếm ngược, `<b>x</b>` hiện dạng chữ ở cả hai bên (UI p2#3..#5; lần chặn trong demo là cửa sổ 5 tin/10 s phía client, phía server đã có integration) | `chat.int-spec.ts`; `e2e/chat.spec.ts:105`, `:171` (C/F/W); unit `chat-panel.spec.tsx` |
| NT1-33 | Đạt | Đạt: x10: 35,6–67,3 ms (≤ 500) | x10: HUD đổi sau công cụ dev 40,6–72,7 ms, 10/10 lượt ≤ 500; perf 37,2–46,2 ms. G13–15: HUD và cửa sổ Thông tin khớp tuyệt đối `player:stats`; bảng EXP 99/100/300; DB ghi, audit `dev.stats.set`; 404 khi tắt cờ; người không phải chủ và không phải ADMIN bị từ chối. Demo: HP 200 → 50 hiện sau 49 ms (UI p1#5) | `e2e/world-hud.spec.ts:41` (`@sla`, C/F/W + perf + x10); `dev-tools.int-spec.ts`; unit `hud.spec.tsx`, `progression.spec.ts` |
| NT1-34 | Đạt | Đạt: Gate QA ×3; âm thanh qua cổng đúng bài, không chồng (mục 8.2) | G13–15: không có phần tử nào của tính năng chưa có ở mọi màn, kể cả ẩn hoặc disabled, mọi nút của màn Game gây hành động thật, nút toàn màn hình chỉ khi `document.fullscreenEnabled` (C/F/W); nút "Nam"/"Nữ" đổi preview và gửi `appearance.gender`; hai thanh âm lượng đổi gain đúng kênh, lưu `localStorage`, giữ sau tải lại, không phát gì trước thao tác đầu tiên (Chromium, Firefox; WebKit bỏ theo A-350). Demo: trước phím đầu `audio.unlocked: false`, sau phím đầu `bgm_village` (gain 0,5), qua cổng đổi `bgm_meadow` (UI p1#6). Nghe bằng tai là mục âm thanh của checklist ROADMAP 5.6, không phải vế của NT1-34; mục đó còn mở (mục 8, mục 10) | `e2e/no-fake-elements.spec.ts:61`, `e2e/characters.spec.ts:115`, `:195` (C/F/W); `e2e/settings.spec.ts:63`, `e2e/world-audio.spec.ts:28`, `:65` (Chromium, Firefox); unit `settings-window.spec.tsx`, `hud.spec.tsx` |
| NT1-35 | Đạt | Đạt: x10: dừng sau mất focus 0 ms; gate QA ×3 | x10: dừng sau khi mất focus 0 ms ở 10/10 lượt (≤ 200); perf 0 ms cả 4 lượt. G13–15: Space/mũi tên không cuộn trang, cửa sổ mở thì khoá phím; Enter mở chat, đang gõ mọi `move:input` có `buttons` 0, Esc thu gọn; C, M, Esc (C/F/W); O ở Chromium, Firefox và unit. "Mất focus" trong e2e là sự kiện `blur` trong trang, không phải mất focus của hệ điều hành; ←/→, W/↑ chỉ có unit. Demo: Shift+A/←/→ đi bộ, Space nhảy (UI p1#1) | `e2e/world-controls.spec.ts:83`, `:147` (`@sla`); `e2e/chat.spec.ts:62`; `e2e/world-hud.spec.ts:134`; unit `keyboard-controls.spec.ts`, `key-commands.spec.ts` |
| NT1-36 | Đạt | Đạt: Gate QA ×3 (`mobile-landscape` C/F/W, `mobile-touch-cdp` Chromium); QA-P1-15 đã sửa | G13–15: `mobile-landscape` 3 test (C/F/W): joystick, `btn-jump`, `btn-menu`, nút ≥ 48×48, chặn cử chỉ và menu ngữ cảnh, desktop không hiện phần tử cảm ứng; `mobile-touch-cdp` 2 test (Chromium, A-350): vừa chạy vừa nhảy, nghiêng 30 % đi bộ, kéo 2 ngón bị chặn, màn dọc khoá điều khiển, xoay lại không tải lại. Demo 740×360: đủ 8 mục (UI p3#1..#8). Không có thiết bị thật (G-29) | `e2e/mobile-landscape.spec.ts:28`, `:109`, `:198`; `e2e/mobile-touch-cdp.spec.ts:51`, `:175`; `e2e/debug-contract.spec.ts:129`; unit `joystick.spec.ts`, `touch-controls.spec.tsx` |
| NT1-37 | Đạt | Đạt: `pnpm bots … --observer mobile` mã 0, `criteria['NT1-37'].status = pass` (mục 6). **26/12: Đạt**, FPS thấp nhất 46,9 (K5) | `pnpm bots --count 30 … --observer mobile` mã 0, `criteria['NT1-37'].status = pass`: 740×360, DPR 2,625, CPU throttle 4×, GPU (ANGLE); FPS min 40,3, p05 58,1, trung bình 59,6 (≥ 30); trung vị 30 người trong khung hình; 30/30 bot, 0 ngắt, 0 lỗi kết nối (`phase-1/load-NT1-37-…json`, mục 6.7). Một lượt 300 s theo đúng lệnh của ROADMAP (mục 9). Đo bằng giả lập: không có điện thoại thật, rủi ro G-29; đo ở DPR 2 vì AR-30 chưa làm (A-382) | `tools/load-bot` (unit `verdict.spec.ts`, `fps-stats.spec.ts`, `observer-profiles.spec.ts`) |
| NT1-38 | Đạt | Đạt: `pnpm bots --count 20 …` mã 0, `criteria['NT1-38'].status = pass` (mục 6). **26/12: Đạt**, FPS thấp nhất 57,1 (K5) | `pnpm bots --count 20 --map dawn_village --duration 300 --spread 600` mã 0, `criteria['NT1-38'].status = pass`: tick 20,00 Hz (cửa sổ 10 s 19,91–20,07), 0/6000 tick > 25 ms; xuống 6721 B/s, lên 771 B/s mỗi client (server đếm; bot lớn nhất 6730 và 775 B/s); FPS min 58,0, p05 59,1 (≥ 55), GPU; 20/20 bot, 0 ngắt (`phase-1/load-NT1-38-…json`, mục 6.7). Một lượt 300 s theo đúng lệnh của ROADMAP (mục 9) | `tools/load-bot` (unit `verdict.spec.ts`, `cli-args.spec.ts`, `band.spec.ts`); `dev-metrics.int-spec.ts` |
| NT1-39 | Đạt | Đạt: Gate QA ×3; 2 lượt tải đọc `/api/dev/metrics`: 0 lần đọc lỗi | G13–15: `GET /health` 200 đủ trường; Redis mất (cắt qua TcpProxy) → 503 `degraded`, `redis: down` ≤ 5 s, có lại → 200; `GET /api/dev/metrics` có socket, khu, entity theo room, tickHz, byte từng client; 404 khi tắt cờ; dòng log `metrics` mỗi `METRICS_LOG_INTERVAL_MS`. Trên `338e242`: `/health` của bản build 200 (NT1-02); lượt tải đọc `/api/dev/metrics` 300 lần, 0 lỗi | `health.int-spec.ts`, `dev-metrics.int-spec.ts`, `dev-tools.int-spec.ts`; unit `metrics.service.spec.ts` |
| NT1-40 | Đạt | Đạt: `pnpm scan:bundle` mã 0, 8 file, không phát hiện; quét riêng của QA cũng sạch; gate QA ×3 `debug-contract` C/F/W | G13–15: `debug-contract` (C/F/W): đủ trường `__DW_DEBUG__` của D-18, chỉ đọc; đủ 23 `data-testid`. `pnpm scan:bundle` trên `338e242` mã 0: không có chuỗi `__DW_DEBUG__`, chunk `dw-debug`, source map (`phase-1/bundle-scan-2026-12-18T0816.json`) | `e2e/debug-contract.spec.ts:57`, `:129`; `tools/bundle-scan/d18-contract.spec.mjs`, `cli.spec.mjs` |
| NT1-41 | Đạt | Đạt: `SEED_BOT_COUNT=30 pnpm seed:bots` khi server đang chạy: mã 0 (tạo 30 tài khoản, 30 nhân vật), lần 2 mã 0 (tạo 0, cập nhật 30), 0 `EPERM`; gate QA ×3 | G13–15: thiếu `SEED_BOT_PASSWORD` → mã ≠ 0, chỉ báo tên biến; mặc định 20 tài khoản, mỗi tài khoản 1 nhân vật; chạy lại không trùng, `SEED_BOT_COUNT=22` chỉ thêm 2; người chơi tạo `bot123`, `Bot_001`, `Bot001`, `BOT7` → `NAME_RESERVED`. Demo (sau A-384): `SEED_BOT_COUNT=30 pnpm seed:bots` (Git Bash) khi server đang chạy tạo 30 tài khoản + 30 nhân vật (`phase-1/seed-bots-after-A-384.txt`) | `seed-bots.int-spec.ts` |
| NT1-42 | Đạt | Đạt: Gate QA ×3 | G13–15: `.env.example` có đúng mọi biến của schema, giá trị bằng mặc định dev, `SEED_*_PASSWORD` để trống; `MAX_CHARACTERS_PER_ACCOUNT=2` → nhân vật thứ 3 bị 409; `AOI_RADIUS_X=600` có hiệu lực. "Restart" là dựng app Nest mới trong tiến trình test, không phải sửa `.env` rồi khởi động lại `pnpm dev` (QA SET-12) | Unit `load-config.spec.ts`; `characters.int-spec.ts`, `observer.int-spec.ts`, `config.int-spec.ts` |
| NT1-43 | Đạt | Đạt: `pnpm-workspace.yaml` có `apps/*`, `packages/*`, `tools/load-bot`, `qa`; `git show --stat` của `338e242`, `ed5806d`, `ba99c01` trên `qa`, `docs/qa`: rỗng | `pnpm-workspace.yaml` gồm `apps/*`, `packages/*`, `tools/load-bot`, `qa`; `git show --stat … -- qa docs/qa` rỗng ở cả hai commit; thay đổi `docs/qa/TEST_PLAN.md` trong cây làm việc là của QA, không stage | Đọc file + `git` |
| NT1-44 | Đạt | Đạt: `pnpm lint` gồm `lint:copyright`: 1 364 file, 0 kết quả | `pnpm lint:copyright` 0 kết quả (1290 file ở lint-5; chạy lại sau khi thêm báo cáo này và thư mục `phase-1/`: số file ở mục 7); tiêu đề trang và README "Dragon World"; package workspace `@dw/*` (package gốc riêng tư tên `dragon-world`, mục 8); UI Nhân Tộc / Linh Tộc / Huyết Tộc, code `HUMAN`/`SPIRIT`/`BLOOD`; bảng màu trang phục đúng D-48, không có cam; M5 không thêm asset | Unit `races.spec.ts`, `tools/copyright-scan/*.spec.mjs`; lệnh `pnpm lint:copyright` |
| NT1-45 | Đạt | Đạt: Clone `g1b` (`core.autocrlf=true`): `git ls-files --eol` 1 185 `i/lf`, 174 `-text`, 0 CRLF, 0 mixed; compose mã 0 | Demo trên máy `core.autocrlf=true`: `docker compose up -d` mã 0, không lỗi CRLF (`phase-1/demo-compose-up.txt`). `git ls-files --eol` trên clone: 1114 file text `i/lf w/lf`, 174 file `-text`, 0 file CRLF theo ghi chú (output không lưu); chạy lại trên `D:\nro` cùng commit `ed5806d` lúc viết báo cáo cho đúng các số đó (`phase-1/nt1-45-ls-files-eol.txt`, cây làm việc này không phải clone sạch). `.gitattributes` có `* text=auto eol=lf` | Không có test tự động (QA SET-02) |
| NT1-46 | Đạt | Đạt: `pnpm scan:bundle` không có giá trị 4 secret; quét riêng của QA cũng không; gate QA ×3 `http.int-spec` | `pnpm scan:bundle` trên `338e242`: không có giá trị của `JWT_ACCESS_SECRET`, `REFRESH_TOKEN_SECRET`, `SEED_ADMIN_PASSWORD`, `SEED_BOT_PASSWORD` (đọc từ env, `.env`, `.env.example`, mặc định dev), `findings: []`. G13–15: không `X-Powered-By`, có `nosniff`; > 16 KB → 413; lỗi 500 chỉ trả `{ error: { code, message } }` | `http.int-spec.ts`; `tools/bundle-scan/secrets.spec.mjs`, `cli.spec.mjs` |
| NT1-47 | Đạt | Đạt: Lệnh README chạy được nguyên văn (tải chạy qua script đúng lệnh; compose cần `-p dwqa` vì máy có stack khác, mục 13). README thiếu cảnh báo của QA-P1-17 | Demo làm theo README "Hướng dẫn chạy GĐ1" và CLAUDE.md: 4 lệnh khởi động, tài khoản dev, Mailpit, bảo trì, tắt êm và thử sập, `pnpm seed:bots` + `pnpm bots`; bước tải chạy trong script Git Bash (`SEED_BOT_COUNT=30 pnpm seed:bots`), không chạy nguyên văn lệnh PowerShell của README (mục 9). Bước `pnpm seed:bots` khi server đang chạy hỏng trên Windows, đã sửa (`ed5806d`, A-384) và chạy lại đạt. Hằng số và mặc định env có test so với `PROTOCOL.md`, `DATABASE.md`, `ARCHITECTURE.md` (`constants.spec.ts`, `load-config.spec.ts`); 23 `data-testid` có test so với D-18 (`d18-contract.spec.mjs`) (G13–15). Tên event và tên bảng: đối chiếu bằng script lúc viết báo cáo (bước 67, `phase-1/nt1-47-names-check.txt`), không phải test tự động: 16 event Socket.IO ở PROTOCOL mục 5.1 trùng tên và chiều với `packages/shared/src/protocol/events.ts`; code server, client không dùng tên event dạng `domain:action` nào khác ngoài 16 event đó và 8 event của bus Phaser ↔ React, 8 event này trùng tên và kiểu payload với khối `game-events.ts` ở ARCHITECTURE; 7 tên bảng (`@@map`) của `schema.prisma` trùng DATABASE.md mục 2 và 3, 6 enum và 4 model giống hệt, 3 model còn lại ở docs có thêm 31 dòng cột/quan hệ đều mang nhãn `[GĐn]` với n ≥ 2. Thấy một chỗ lệch giữa hai tài liệu của GĐ2, không thuộc GĐ1: event `player:allocate` có ở ROADMAP mục 3.2 và A-84, chưa có ở PROTOCOL mục 12 (mục 9). QA làm theo README là phép đo của QA (SET-11, REG-01, REG-02) | Unit `constants.spec.ts`, `load-config.spec.ts`, `d18-contract.spec.mjs`; `database.int-spec.ts`; script đối chiếu `⟨SP⟩/report/work3/nt147-*.mjs` |
| NT1-48 | Đạt | Đạt: Gate QA ×3 | G13–15 (C/F/W): tab 2 đăng nhập B ghi đè `dw_rt`; tab 1 nối lại, refresh ra tài khoản B → về Đăng nhập với `ACCOUNT_CHANGED`; 0 lần gọi `/api/auth/logout`, 0 CONNECT sau phản hồi refresh, 0 `move:input` sau lúc cắt. Ở test-1 chính test này hỏng trên WebKit ở `newPage`, trước thân test (A-383) | `e2e/two-players.spec.ts:217`; unit `api-client.spec.ts` |
| NT1-49 | Đạt | Đạt: Gate QA ×3 | G13–15: websocket và polling cùng mã: `AUTH_INVALID` (thiếu token, token rác, khoá khác, `alg: none`, `sid` đã thu hồi), `AUTH_EXPIRED`, `PROTOCOL_MISMATCH`, `CHARACTER_NOT_FOUND`, `ACCOUNT_BANNED`, `SERVER_FULL`, `INTERNAL` khi Redis mất (TcpProxy) và vào được khi có lại; mỗi lần từ chối không có event nào, `socket.active === false`, không presence, không entity | `gateway-handshake.int-spec.ts`, `gateway-handshake-race.int-spec.ts`; unit `handshake.service.spec.ts` |
| NT1-50 | Đạt | Đạt: Gate QA ×3 | G13–15: đăng xuất 204, `Max-Age=0`; cookie cũ → 401 `REFRESH_INVALID`; access token cũ → 401 `AUTH_INVALID` ngay; TTL `auth:revoked:sid` trong (895, 905] s; phiên khác vẫn refresh; gọi lại 204; socket cùng `sid` nhận `kicked SESSION_REVOKED` ≤ 1 s, nhân vật được lưu và gỡ, nối lại bằng token cũ → `AUTH_INVALID` | `auth-refresh.int-spec.ts`, `gateway-session.int-spec.ts`, `reconnect.int-spec.ts` |
| NT1-51 | Đạt | Đạt: Gate QA ×3; x10 (b) đóng tab 15–55 ms; nhánh dự phòng Firefox/WebKit được chấp nhận theo D-56 | Tính Đạt khi chấp nhận nhánh dự phòng của (b) theo A-350 (mục 10 mục 7). (a) đăng xuất trong Cài đặt, (b) đóng tab, (c) mất kết nối quá grace: `DW_REPEAT=10` trên `338e242`, mỗi cách 10/10 trên mỗi trình duyệt Chromium, Firefox, WebKit: vào lại đúng `windy_meadow`, lệch ≤ 32 px. Ở (b): Chromium 10/10 đi đường trực tiếp (server nhận `41/game`, gỡ ngay); Firefox 8/10, WebKit 6/10, các lần còn lại đi đường dự phòng LINKDEAD của A-350 (`close-without-41`, gỡ và lưu sau grace 10 s), test vẫn đạt vì A-350 chấp nhận nhánh này (`phase-1/close-tab-annotations.txt`, mục 4.6, mục 8). Ở các lần dự phòng, server không nhận lý do `client namespace disconnect` của (b) mà thấy mất kết nối như (c), nên dòng `characters` được ghi ≤ 1 s sau khi hết grace chứ không phải ≤ 1 s sau khi đóng tab. (b) người khác thấy biến mất: x10 3–56 ms, 10/10; perf 21–52 ms. Dòng `characters` có vị trí lúc thoát ≤ 1 s sau khi ngắt (a, b) và ≤ 1 s sau khi gỡ (c): integration `persistence` `DW_REPEAT=10` (bước 65, `ed5806d`): (a)(b) 10/10, (c) 10/10 (`phase-1/int10-repeat10.txt`), cộng 3/3 ở G13–15. Demo: (a) và (b) lệch 0 px (UI p2#9, #10) | `e2e/settings.spec.ts:220`; `e2e/reconnect.spec.ts:341` ((b), `@sla`), `:166` ((c)); `persistence.int-spec.ts`, `gateway-session.int-spec.ts` |

Tổng: **50 Đạt**, **1 Không đạt** (NT1-23). NT1-30 và NT1-51 tính Đạt khi chấp nhận nhánh đóng tab dự phòng của A-350 (mục 10 mục 7). *(Đây là tổng của lượt 18/12. QA 23/12: 49/51, NT1-23 và NT1-30 Không đạt. Cập nhật 24/12: đội dev đo lại hai tiêu chí này trên mã sau vòng sửa, đều đạt; phần chưa chạy lại ở mục 12.6.)* *(Cập nhật 26/12: QA kiểm lại trên `01ab1ed`: **51/51 Đạt**, NT1-05 tính theo D-57; mục 12.8.)*

## 6. Số đo hiệu năng

### 6.1 Ngưỡng thời gian E2E: loạt 10 lượt (bằng chứng chính)

Lệnh: `pnpm exec playwright test --config playwright.perf.config.ts --grep @sla --repeat-each=10` (18/12 10:53:21–11:12:18, HEAD `ed5806d`, code app như `338e242`; mã 0). Project `perf`: Chromium bản đầy đủ headless mới, dựng hình bằng GPU, 1 worker, không lệnh test nào khác chạy cùng. 12 test `@sla` × 10 = **120/120 đạt**. CPU cả máy trong loạt: trung bình 42,9 %, cao nhất 91,4 %, 0,2 % mẫu ≥ 90 %. Trường `webglRenderers` của loạt này rỗng (không test `@sla` nào ghi trường đó); loạt NT1-23 chạy ngay sau ghi `ANGLE (Intel, Intel(R) UHD Graphics …, D3D11)`. Bộ dò (`phase-1/probe-x10-sla-2026-12-18T1053.jsonl`): khi có ≥ 2 socket, thời gian phản hồi `GET /api/dev/metrics` của server e2e lớn nhất 28 ms; 3 lần ≥ 100 ms (117,0, 116,6 và 132,3 ms) đều lúc có 0–1 socket (chuẩn bị test); không có tick bị thiếu. File: `phase-1/perf-x10-sla-2026-12-18T1053.json`.

| Số đo | Ngưỡng | Lượt đạt | Nhỏ nhất / trung vị / lớn nhất | % CPU cả máy lúc đo |
|---|---|---|---|---|
| NT1-15 preview đổi (chậm nhất 5 lần) | ≤ 100 ms | 10/10 | 16,8 / 31,9 / 43,7 ms | 37,4–72,1 |
| NT1-17 đỉnh nhảy, lệch so với 106,75 px | ≤ 2 px | 10/10 | 0 / 0 / 0 | — |
| NT1-17 chạy / đi bộ theo tick server (tham khảo) | — | — | 220 / −110 px/s ở cả 10 lượt | — |
| NT1-19 qua cổng lần đầu (`map:enter` → fade-in xong) | ≤ 2000 ms | 10/10 | 656,8 / 716,3 / 741,4 ms | 20,8–38,4 |
| NT1-19 qua cổng 20 lượt, chậm nhất | ≤ 2000 ms | 10/10 | 705,6 / 723,8 / 741,2 ms | 26,1–30,0 |
| NT1-20 10 vòng qua lại (`textureCount` không tăng, không 4xx/5xx) | — | 10/10 test đạt | — | — |
| NT1-22 A thấy B (từ ack `map:ready`) | ≤ 1000 ms | 10/10 | −3 / 15,5 / 37 ms | 52,8–80,3 |
| NT1-22 B thấy A | ≤ 1000 ms | 10/10 | 4 / 18,5 / 41 ms | 52,8–80,3 |
| NT1-24 anim và hướng mặt của A ở B (cùng test NT1-22) | — | 10/10 test đạt | — | — |
| NT1-25 tick A chạm cổng → B nhận despawn | ≤ 1000 ms | 10/10 | 2 / 8,1 / 16 ms; tick gỡ − tick chạm = 0 ở cả 10 lượt | 25,4–45,0 |
| NT1-29 kết nối thứ hai → kết nối cũ nhận `kicked` | ≤ 1000 ms | 10/10 | 25 / 31 / 44 ms | 38,0–49,4 |
| NT1-30 đóng tab → người khác thấy biến mất | ≤ 1000 ms | 10/10 | 3 / 17 / 43 ms | 84,0–99,1 |
| NT1-51 (b) đóng tab → người khác thấy biến mất | ≤ 1000 ms | 10/10 | 3 / 42 / 56 ms | 61,9–100 |
| D-26 "Về chọn nhân vật" → người khác thấy biến mất | ≤ 1000 ms | 10/10 | 14 / 30 / 45 ms | 48,9–71,3 |
| D-26 "Đăng xuất" → người khác thấy biến mất | ≤ 1000 ms | 10/10 | 2 / 23,5 / 34 ms | 48,9–71,3 |
| NT1-33 HUD đổi sau công cụ dev (trung vị 3 lần) | ≤ 500 ms | 10/10 | 40,6 / 45,5 / 72,7 ms | 27,6–57,7 |
| NT1-35 dừng sau khi mất focus | ≤ 200 ms | 10/10 | 0 / 0 / 0 | 19,4–27,0 |

Với 10 lượt, p95 theo hạng gần nhất bằng giá trị lớn nhất. Giá trị âm của NT1-22 (−3 ms, một lượt) ghi nguyên như JSON. Cách đo cũ của NT1-25 (từ `map:enter` ở trang A, hai đồng hồ) cho −5..−1 ms, chỉ ghi để so.

### 6.2 E2E `pnpm test:perf` (4 lượt, bổ sung)

Project `perf` như trên. Trình dựng hình WebGL ở cả 4 lượt: `ANGLE (Intel, Intel(R) UHD Graphics (0x00009BC4) Direct3D11 vs_5_0 ps_5_0, D3D11)`. Mỗi ô: giá trị (% CPU cả máy lúc đo). File: `phase-1/perf-2026-12-16T1252.json`, `perf-2026-12-18T0817.json`, `perf-2026-12-18T0825.json`, `perf-2026-12-18T0834.json`.

| Số đo | Ngưỡng | 16/12 12:52 (trước commit) | 18/12 08:17 | 18/12 08:25 (120 Hz) | 18/12 08:34 |
|---|---|---|---|---|---|
| Kết quả lượt | — | 14/14 | 13/14 (NT1-23) | 13/14 (NT1-23) | 14/14 |
| CPU cả lượt: trung bình / cao nhất / % mẫu ≥ 90 % | — | 36,5 / 77,4 / 0 | 33,8 / 83,5 / 0 | 37,5 / 94,8 / 0,5 | 33,3 / 76,0 / 0 |
| NT1-15 preview đổi (chậm nhất 5 lần) | ≤ 100 ms | 16,3 (31,6) | 23,8 (71,7) | 20,9 (41,7) | 17,8 (51,1) |
| NT1-17 đỉnh nhảy, lệch so với 106,75 px | ≤ 2 px | 0 | 0 | 0 | 0 |
| NT1-17 chạy / đi bộ theo tick server (tham khảo; dấu âm là đi sang trái) | — | 220 / −110 px/s | 220 / −110 | 220 / −110 | 220 / −110 |
| NT1-19 qua cổng lần đầu (`map:enter` → fade-in xong) | ≤ 2000 ms | 715,4 (33,2) | 732,6 (36,8) | 677,3 (49,0) | 690,4 (30,8) |
| NT1-19 qua cổng 20 lượt, chậm nhất | ≤ 2000 ms | 740,8 (28,5) | 740,3 (25,2) | 724,0 (29,1) | 726,9 (27,6) |
| NT1-22 A thấy B / B thấy A (từ ack `map:ready`) | ≤ 1000 ms | 24 / 26 (71,1) | 23 / 26 (53,7) | 7 / 11 (53,5) | 11 / 11 (57,0) |
| NT1-25 qua cổng → người ở map cũ thấy biến mất | ≤ 1000 ms | 14,6 (30,1) | 4,7 (31,2) | 7,4 (48,7) | 10,6 (35,1) |
| NT1-29 kết nối thứ hai → kết nối cũ nhận `kicked` | ≤ 1000 ms | 28 (46,7) | 28 (39,5) | 41 (75,9) | 34 (37,4) |
| NT1-30 đóng tab → người khác thấy biến mất | ≤ 1000 ms | 2 (97,4) | 23 (98,8) | 3 (92,7) | 51 (85,6) |
| NT1-51 (b) đóng tab → người khác thấy biến mất | ≤ 1000 ms | 24 (83,6) | 52 (64,9) | 21 (67,4) | 48 (90,9) |
| D-26 "Về chọn nhân vật" / "Đăng xuất" → người khác thấy biến mất | ≤ 1000 ms | 26 / 37 (77,3) | 38 / 43 (61,6) | 26 / 27 (70,4) | 35 / 17 (55,2) |
| NT1-33 HUD đổi sau công cụ dev (trung vị 3 lần) | ≤ 500 ms | 37,2 (69,0) | 39,2 (26,0) | 46,2 (49,5) | 38,5 (37,6) |
| NT1-35 dừng sau khi mất focus | ≤ 200 ms | 0 (55,4) | 0 (16,4) | 0 (25,7) | 0 (31,0) |
| P1-42 số lần sửa vị trí > 2 px trong 120 s | ≤ 2 | 0 (26,5) | 0 (24,5) | 0 (28,0) | 0 (25,8) |
| NT1-23 | mục 6.3 | Đạt | Không đạt (a) | Không đạt (a) | Đạt |

Số đo đóng tab (NT1-30, NT1-51 (b)) ở cả loạt 10 lượt lẫn 4 lượt này có lúc rơi vào lúc CPU cả máy 85–100 % nhưng vẫn cách xa ngưỡng. P1-42 (`@perf`) chỉ chạy ở 4 lượt này.

### 6.3 NT1-23 (D-01, D-49): cả 18 lượt

Mỗi lượt: A đi ngẫu nhiên 2 phút, B đứng yên quan sát A. Cổng: (a) mọi mẫu trễ nội suy trong 70–130 ms và ≥ 2000 mẫu; (b) 0 bước > 32 px giữa 2 frame; (c) 0 cửa sổ 1 s dưới 55 FPS; (d) 0 lần lệch > 33 px; `self.snaps` = 0. Lượt 9–18 là loạt 10 lượt (`--grep NT1-23 --repeat-each=10`, 18/12 11:12–11:34, HEAD `ed5806d`, `phase-1/perf-x10-nt123-2026-12-18T1112.json`); giờ ở cột Lượt là lúc hai trang bắt đầu kết nối theo bộ dò; CPU cả loạt 35,5 % trung bình, cao nhất 100 %.

| # | Lượt | Code | Kết quả | (a) số mẫu; ngoài 70–130 ms; p05 / p50 / p95 | (b) bước lớn nhất A / B | (c) FPS thấp nhất A / B | (d) lệch lớn nhất A / B; p95 B | CPU lượt (lúc đo) |
|---|---|---|---|---|---|---|---|---|
| 1 | 16/12 12:52, `pnpm test:perf` | cây trước commit | Đạt | 2407; 0; 83,5 / 91,5 / 98,5 ms | 7,98 / 10,76 px | 100,6 / 100,4 | 22 / 21,52; 19,13 px | 36,5 (36,8) |
| 2 | 18/12 08:17, `pnpm test:perf` | `338e242` | **Không đạt** | 2414; **1 (67,7 ms)**; 84,5 / 92,5 / 98,5 | 17,93 / 19,28 | 57,6 / 57,6 | 22 / 30,58; 21,63 | 33,8 (34,5) |
| 3 | 08:25, `pnpm test:perf`, màn hình 120 Hz suốt lượt | `338e242` | **Không đạt** | 2419; **4 (nhỏ nhất 41,8 ms)**; 85,5 / 94,5 / 99,5 | 15,77 / 19,63 | 55,9 / 55,6 | 22 / 31,61; 20,88 | 37,5 (34,9) |
| 4 | 08:34, `pnpm test:perf` + bộ dò | `338e242` | Đạt | 2412; 0; 87,5 / 95,5 / 99,5 | 11,27 / 19,28 | 59,0 / 59,5 | 22 / 31,20; 20,13 | 33,3 (31,1) |
| 5 | 08:42, chỉ NT1-23 + bộ dò | `338e242` | Đạt | 2413; 0; 84,5 / 91,5 / 98,5 | 11,94 / 20,20 | 58,5 / 58,5 | 22 / 31,61; 20,38 | 36,6 (34,7) |
| 6 | 08:45, như trên | `338e242` | Đạt | 2410; 0; 85,5 / 94,5 / 99,5 | 13,49 / 21,33 | 58,5 / 58,5 | 11 / 21,78; 18,88 | 34,4 (32,9) |
| 7 | 08:47, như trên | `338e242` | Đạt | 2418; 0; 88,5 / 94,5 / 98,5 | 12,50 / 19,51 | 59,6 / 59,5 | 22 / 31,50; 22,13 | 34,7 (33,2) |
| 8 | 08:50, như trên | `338e242` | Đạt | 2423; 0; 90,5 / 96,5 / 99,5 | 10,71 / 19,40 | 59,5 / 59,5 | 22 / 31,86; 22,13 | 31,8 (30,0) |
| 9 | 11:12, x10 lượt 1 | `ed5806d` | Đạt | 2418; 0; 85,5 / 92,5 / 98,5 | 11,78 / 18,19 | 59,5 / 59,5 | 22 / 29,55; 19,88 | (32,4) |
| 10 | 11:15, x10 lượt 2 | `ed5806d` | Đạt | 2407; 0; 84,5 / 92,5 / 98,5 | 13,45 / 15,19 | 59,0 / 59,5 | 11 / 21,56; 19,38 | (30,9) |
| 11 | 11:17, x10 lượt 3 | `ed5806d` | Đạt | 2416; 0; 84,5 / 92,5 / 98,5 | 15,61 / 24,10 | 58,1 / 58,1 | 22 / 25,30; 18,88 | (41,1) |
| 12 | 11:19, x10 lượt 4 | `ed5806d` | Đạt | 2408; 0; 84,5 / 94,5 / 98,5 | 13,45 / 25,47 | 59,6 / 59,1 | 22 / 31,00; 20,38 | (29,7) |
| 13 | 11:21, x10 lượt 5 | `ed5806d` | Đạt | 2407; 0; 85,5 / 92,5 / 98,5 | 13,45 / 20,08 | 58,5 / 59,1 | 22 / 29,70; 19,88 | (30,7) |
| 14 | 11:23, x10 lượt 6 | `ed5806d` | **Không đạt** | 2417; **1**; 84,5 / 91,5 / 98,5 | 13,53 / 13,59 | 59,5 / 60,0 | 11 / 21,60; 19,38 | (30,1) |
| 15 | 11:25, x10 lượt 7 | `ed5806d` | Đạt | 2418; 0; 86,5 / 93,5 / 98,5 | 11,27 / 19,40 | 59,5 / 59,5 | 22 / 29,61; 19,88 | (32,1) |
| 16 | 11:28, x10 lượt 8 | `ed5806d` | **Không đạt** | 2419; **1**; 86,5 / 94,5 / 99,5 | 16,82 / 25,47 | 58,1 / 58,1 | 22 / 32,01; 22,13 | (42,3) |
| 17 | 11:30, x10 lượt 9 | `ed5806d` | Đạt | 2406; 0; 84,5 / 93,5 / 98,5 | 15,79 / 19,65 | 57,7 / 58,1 | 22 / 31,11; 20,63 | (33,3) |
| 18 | 11:32, x10 lượt 10 | `ed5806d` | **Không đạt** | 2407; **3**; 84,5 / 91,5 / 98,5 | 19,89 / 25,89 | **41,9 / 44,6** (1 cửa sổ < 55 ở mỗi trang) | 22 / 28,42; 19,13 | (34,7) |

Tổng 18 lượt: 13 đạt, 5 trượt (`pnpm test:perf` 2/4, chạy riêng 4/4, loạt 10 lượt 7/10). Trên code ứng viên (`338e242`, `ed5806d`): **12/17** (`pnpm test:perf` 1/3, chạy riêng 4/4, loạt 10 lượt 7/10); lượt 1 chạy trên cây làm việc trước các bản sửa cuối, không gộp. Theo quy ước 10/10 (ROADMAP mục 3.1), loạt 10 lượt 7/10 nên NT1-23 **Không đạt**. File JSON chỉ ghi số mẫu ngoài khoảng. Giá trị từng mẫu của lượt 2 và 3 (67,7 ms; nhỏ nhất 41,8 ms) lấy từ phân tích trace lúc đó (trace không chép vào `phase-1/` và không còn). Với ba lượt trượt của loạt 10 lượt, trace được chép ra `⟨SP⟩/x10-traces/` trước khi `test-results/` bị xoá (bước 64), giá trị và giờ máy từng mẫu ở `phase-1/nt123-x10-trace-violations.txt`: lượt 14: B 66,3 ms; lượt 16: B 58,1 ms; lượt 18: B 69,7, 57,3 và 57,1 ms.

**Q-23.** Q-23 (`docs/ASSUMPTIONS.md`) dùng đúng số lượt và nhận định của mục này: 12/17 trên code ứng viên (`pnpm test:perf` 1/3, chạy riêng 4/4, loạt 10 lượt 7/10); quy ước 10/10 ở ROADMAP mục 3.1; cả hai trang cùng có mẫu ngoài khoảng ở lượt 08:25 (lượt 3) và lượt 16, 18, chỉ trang B ở lượt 08:17 (lượt 2) và lượt 14; nguyên nhân chưa xác lập (chỉ lượt 16 trùng một lần nghẽn event loop 214 ms, CPU giây đó 76 %).

**Lượt 16 và quy tắc "không hợp lệ" của NT1-23.** Cách đo NT1-23 ghi "lượt bị thao tác ngoài làm hỏng thì đỏ là 'không hợp lệ', không tính là lỗi mượt". Lượt 16 được tính là trượt vì: (i) bộ kiểm tính hợp lệ của test (`e2e/support/smooth-validity.ts`, phần cài đặt của quy tắc này) báo `valid: true`, không có vấn đề nào (thông báo lỗi là lỗi cổng (a), không phải thông báo "không hợp lệ"); (ii) các mẫu ngoài khoảng của lượt này (B 1 mẫu, tính vào cổng; A 2 mẫu, chỉ để so) rơi vào 11:28:26,49–26,68, trùng lần nghẽn 214 ms của server e2e, còn CPU 95–100 % lúc 11:28:11–18 sớm hơn 8–15 s và không có mẫu nào ngoài khoảng lúc đó; (iii) việc người dùng xoá `D:\dwdemo` chỉ có ghi chú của người điều phối, không có giờ bắt đầu, kết thúc lưu lại, nên không chứng minh được lần nghẽn 11:28:26 do việc đó. Nếu trưởng dự án coi lượt 16 là không hợp lệ thì loạt 10 lượt là 7/9 lượt hợp lệ, NT1-23 vẫn Không đạt.

Phân tích:

- Lượt 2 và 3: lượt 2 (08:17) chỉ trang B có mẫu ngoài khoảng (1 mẫu, 67,7 ms; trễ nội suy nhỏ nhất của A 74,9 ms); lượt 3 (08:25) có một quãng khoảng 2 s mà cả hai trang A, B cùng nhận snapshot trễ (B 4 mẫu, nhỏ nhất 41,8 ms; A 5 mẫu), trong khi frame vẫn vẽ đều khoảng 60 fps.
- Lượt 14, 16, 18 (trace, `phase-1/nt123-x10-trace-violations.txt`; giờ máy quy đổi từ `performance.now()` của trang qua các lần đọc `__DW_DEBUG__` trong trace, sai lệch quy đổi tới khoảng 21 ms). Cổng (a) chỉ tính trang B; mẫu trễ nội suy của trang A (A nhìn B đứng yên) chỉ để so. Lượt 14: một mẫu ở B lúc 11:24:49,33, A không có mẫu nào; bộ dò ±2 s: phản hồi ≤ 14,4 ms, CPU 21–31 %. Lượt 16: B lúc 11:28:26,49, A lúc 11:28:26,49 và 26,68, trùng lần đo bộ dò gửi lúc 11:28:26,492 và mất 213,8 ms (lần trước 3,1 ms, lần sau 16,5 ms; tick vẫn chạy bù đủ, 0 tick bị bỏ). Lượt 18: B và A cùng lúc 11:32:35,63–35,74 (ba mẫu mỗi trang); bộ dò lúc đó 25,2 và 32,5 ms (các lần quanh đó 4–11 ms), CPU ≤ 69,9 %; cửa sổ 1 s có FPS thấp của hai trang được ghi lúc 11:32:43,83 (B 44,6) và 11:32:44,07 (A 41,9), kèm một mẫu trễ nội suy 20,6 ms ở A lúc 11:32:43,83; bộ dò ±2 s ≤ 12,2 ms, CPU 33–52 %.
- Bộ dò chạy kèm lượt 4–18 (`phase-1/probe-*.jsonl`: thời gian phản hồi `GET /api/dev/metrics` của server e2e mỗi 250 ms, dấu hiệu event loop bị nghẽn; CPU cả máy mỗi 1 s). Lượt 4–8: nghẽn 37–189 ms gần như chỉ khi chưa có socket nào (đăng nhập, chuẩn bị test); khi hai người chơi đang kết nối, phần lớn ≤ 32 ms, cao nhất 37 ms một lần. Loạt 10 lượt (`phase-1/probe-x10-nt123-2026-12-18T1112.jsonl`), khi có 2 socket: p99 23,1 ms, 24 mẫu > 32 ms, 4 mẫu ≥ 100 ms: 104 và 212 ms lúc 11:17:29–37 (lượt 11, đạt; 16–24 s sau khi đủ 2 socket, nhiều khả năng trong cửa sổ đo, nhưng lượt đạt không giữ trace nên không kiểm được), 214 và 115 ms lúc 11:28:26 và 11:28:59 (lượt 16, trượt; chỉ lần 11:28:26 có mẫu ngoài khoảng); lượt 16 còn có CPU 95–100 % lúc 11:28:11–18 (theo người điều phối, trùng lúc người dùng xoá thư mục `D:\dwdemo`), không có mẫu ngoài khoảng lúc đó. Lượt 14 và 18 không có nghẽn ≥ 100 ms: lớn nhất 34,7 ms và 46,4 ms, CPU lúc đo cao nhất 54,4 % và 69,9 %. Cả loạt không có tick bị thiếu (`dSkipped` = 0).
- Kết luận phân tích: trong 3 lượt trượt có trace, lượt 16 trùng đúng một lần nghẽn event loop của server e2e; lượt 18 là hai trang cùng áp dụng snapshot muộn trong khi bộ dò chỉ tăng nhẹ (25–33 ms), lượt 14 chỉ ở một trang và bộ dò không thấy gì; lượt 11 có nghẽn tới 212 ms mà vẫn đạt. Số liệu không tách được snapshot tới muộn với trang xử lý muộn, nên nguyên nhân chưa xác lập.
- Từ sau khi máy khởi động lại (07:31 ngày 18/12), Chromium của project `perf` vẽ khoảng 60 fps thay vì khoảng 100 fps như ngày 16/12, kể cả khi màn hình đặt 120 Hz (lượt 3). Đây không phải nguyên nhân: lượt 120 Hz vẫn trượt, các lượt 60 fps khác vẫn đạt.
- Vế (c) trượt lần đầu ở lượt 18: một cửa sổ 1 s có FPS 41,9 ở A và 44,6 ở B, ghi cách nhau 0,24 s (B lúc 11:32:43,83, A lúc 11:32:44,07); bộ dò quanh lúc đó không có nghẽn (≤ 12,2 ms), CPU 33–52 %.
- Vế (d): lệch người khác lớn nhất từng lượt của loạt 10 lượt 21,6–32,0 px (lượt 16: 32,01 px), cách ngưỡng 33 px nhỏ nhất 1 px; lượt tải 31,6 / 32,4 px (mục 6.7).
- Trong lượt tải 20 bot, trình quan sát (client Vite dev) cũng ghi 2/6192 mẫu dưới 70 ms (65,3 và 67,2 ms) (mục 6.7).

### 6.4 Số đo D-01 bổ sung (chỉ để báo cáo, không phải cổng, A-354)

Khối `data` của từng file perf. "Cạn dữ liệu" (`starved`): frame / số quãng / quãng dài nhất. Lệch lúc nhảy/rơi (`driftAirPx`): lớn nhất (|Δy|, anim).

| # | Cạn dữ liệu A; B | Mẫu trễ âm A; B | `driftAirPx.self` của A | `driftAirPx.others` của B | Frame bị loại trong cửa sổ (spawn / teleport) so với sự kiện thật |
|---|---|---|---|---|---|
| 1 | 0; 0 | 0; 0 | 40,28 px (38,75, FALL) | 70,96 px (67,97, FALL) | 0 / 0 so với 0 / 0 |
| 2 | 0; 0 | 0; 0 | 57,38 px (53, JUMP) | 73,06 px (66,39, RUN) | 0 / 0 so với 0 / 0 |
| 3 | 1 / 1 / 15,6 ms; 0 | 0; 0 | 57,38 px (53, JUMP) | 68,41 px (62,19, WALK) | 0 / 0 so với 0 / 0 |
| 4 | 0; 0 | 0; 0 | 57,38 px (53, JUMP) | 67,82 px (61,31, FALL) | 0 / 0 so với 0 / 0 |
| 5 | 0; 0 | 0; 0 | 57,38 px (53, JUMP) | 68,19 px (61,65, FALL) | 0 / 0 so với 0 / 0 |
| 6 | 0; 0 | 0; 0 | 40,28 px (38,75, FALL) | 58,52 px (56,14, FALL) | 0 / 0 so với 0 / 0 |
| 7 | 0; 0 | 0; 0 | 57,38 px (53, JUMP) | 72,13 px (65,52, RUN) | 0 / 0 so với 0 / 0 |
| 8 | 0; 0 | 0; 0 | 57,38 px (53, JUMP) | 72,99 px (66,33, RUN) | 0 / 0 so với 0 / 0 |
| 9–18 | 0; 0 ở cả 10 lượt | 0; 0 ở cả 10 lượt | 30,78–76,24 px (lớn nhất 76,24, Δy 73, FALL, lượt 12 và 16) | 55,65–99,98 px (lớn nhất 99,98, Δy 95,32, FALL, lượt 16) | 0 / 0 so với 0 / 0 ở cả 10 lượt |

Bộ đếm `excluded` cả màn Game ở mọi lượt: welcome 1, mapEnter 1, spawn 0, teleport 0 ở cả hai trang. Phân bố `driftPx.others` của B (lượt 4): 4014 mẫu, trung bình 10,28, p50 10,63, p95 20,13, lớn nhất 31,2 px, vượt 33 px: 0 (B đứng yên nên `driftPx.others` của A luôn 0). Lệch lúc nhảy/rơi của người khác 55,6–100,0 px qua 18 lượt, lớn hơn nhiều mức 33 px của vế (d) ở trạng thái ổn định; D-01, D-49 không đặt ngưỡng cho số này, đặt ngưỡng cần D-xx mới (mục 10).

### 6.5 NT1-25

x10: 2–16 ms (trung vị 8,1 ms), tick gỡ A trùng tick A chạm cổng ở cả 10 lượt. perf: 14,6 / 4,7 / 7,4 / 10,6 ms từ tick server lúc A chạm cổng (đổi sang `performance.now()` của trang B) tới lúc trang B nhận `entity:despawn` (ngưỡng ≤ 1000 ms, cách đo A-369); tick gỡ A trùng tick A chạm cổng (0 tick) ở cả 4 lượt. Cách đo cũ (từ `map:enter` ở trang A, hai đồng hồ) cho −4 / −2 / −4 / −1 ms (perf) và −5..−1 ms (x10), chỉ ghi để so. Integration (G13–15): 0 ms theo tick server, 7 / 2 / 2 ms theo giờ nhận.

### 6.6 Giới hạn của số đo (A-353)

- FPS chỉ đại diện cho GPU tích hợp Intel UHD của máy này qua Chromium bản đầy đủ headless mới (trình dựng hình ghi ở trên). Không kết luận gì cho điện thoại thật: NT1-37 đo bằng giả lập (740×360, DPR 2,625, CPU throttle 4×), thiết bị thật để GĐ9 (G-29).
- Gate và perf là hai cấu hình khác nhau: gate `pnpm test:e2e` dùng `chromium-headless-shell` dựng WebGL bằng SwiftShader trên CPU (khoảng 12–16 fps trên máy này) và chạy 2 worker, nên ngưỡng thời gian trong gate chỉ là giới hạn chống treo (A-349); ngưỡng đúng của tài liệu chỉ kiểm ở project `perf` (GPU, 1 worker): loạt 10 lượt và `pnpm test:perf`.
- Perf chạy khi máy rảnh, nhưng server e2e, PostgreSQL/Redis (Docker), Playwright và hai trình duyệt chạy chung một laptop; mỗi số đo kèm % CPU cả máy lúc đo.
- Số đo D-01 đọc tay trong demo giao diện (UI p2#2) không kết luận được: khung trình duyệt dựng sẵn của ứng dụng chỉ chạy `requestAnimationFrame` ở tab đang hiện và bị giới hạn khoảng 30–34 fps (có lúc khựng, cửa sổ thấp nhất 0,71 fps), còn Chromium headless của script dựng bằng phần mềm khoảng 25 fps; 9 bước > 32 px (lớn nhất 241,7 px) và 3 lần snap của trang A trùng lúc khung hình bị khựng. Mục này của checklist 5.6 còn mở; kết luận D-01 chỉ lấy từ project `perf`.

### 6.7 Tải (`pnpm bots`, NT1-38 và NT1-37)

Demo clone sạch ở `ed5806d`; server `pnpm dev` với `DEV_TOOLS=true`, `RL_LOGIN_PER_10MIN_PER_IP=1000`; trình quan sát mở client Vite dev (module chưa gói) nên FPS là số thận trọng (A-381). Số phía server lấy từ `GET /api/dev/metrics` mỗi 1 s (300 mẫu, 0 lần đọc lỗi). File: `phase-1/load-NT1-38-2026-12-18T02-44-56Z-c20-desktop.json`, `phase-1/load-NT1-37-2026-12-18T02-51-31Z-c30-mobile.json` (và bản tóm tắt in ra `load-NT1-38-console.txt`, `load-NT1-37-console.txt`; giờ lệnh ở `load-progress.txt`). 1 KiB = 1024 byte.

| Số đo | NT1-38 (20 bot, desktop) | NT1-37 (30 bot, mobile giả lập) | Ngưỡng |
|---|---|---|---|
| Mã thoát; `verdict.criteria[…].status`; P1-35 | 0; `pass`; `pass` | 0; `pass`; `pass` | 0; `pass` |
| Lúc chạy (UTC+7): cả lệnh; trong JSON (gồm cửa sổ đo 300 s) | 09:44:48–09:50:19, 331 s; 09:44:56,6–09:50:19,2, 323 s | 09:51:24–09:56:56, 332 s; 09:51:31,4–09:56:56,6, 325 s | — |
| Tick Hz trung bình; cửa sổ 10 s thấp nhất–cao nhất (29 cửa sổ) | 20,00; 19,91–20,07 | 20,00; 19,91–20,07 | 19–21 (NT1-37: tham khảo) |
| Tick > 25 ms; > 50 ms; bị bỏ | 0/6000; 0; 0 | 0/6000; 0; 0 | > 25 ms ≤ 60 (p99 ≤ 25 ms); > 50 ms tham khảo (PERF-06) |
| Tick p50 / p95 | **không có số** | **không có số** | bắt buộc ở báo cáo (ROADMAP mục 6, mục 7 của bảng) |
| Tick p99 do endpoint báo (trung vị / lớn nhất của 300 mẫu) | 7,02 / 14,05 ms | 3,27 / 6,92 ms | ≤ 25 ms |
| Xuống mỗi client: server đếm; bot lớn nhất | 6721 B/s (6,56 KiB/s); 6730 B/s | 8462 B/s (8,26 KiB/s); 8476 B/s | ≤ 20 480 B/s |
| Lên mỗi client: server đếm; bot lớn nhất | 771 B/s (0,75 KiB/s); 775 B/s | 771 B/s; 774 B/s | ≤ 3072 B/s (A-34) |
| P1-35: chênh byte server và bot, tổng; bot lệch nhiều nhất (xuống, lên) | 0 %, 0 %; 0 %, 0 % (xuống 40 275 629 = 40 275 629 byte; lên 4 628 590 = 4 628 590) | 0 %, 0 %; 0 %, 0 % | ≤ 5 % |
| FPS trình quan sát: thấp nhất / p05 / trung bình (cửa sổ 1 s) | 57,95 / 59,10 / 59,9 | 40,30 / 58,09 / 59,6 | ≥ 55 desktop; ≥ 30 mobile |
| Trình quan sát | 1280×720, DPR 1, không throttle | 740×360, DPR 2,625, CPU throttle 4× | — |
| Trình dựng hình WebGL | ANGLE Intel UHD D3D11 | ANGLE Intel UHD D3D11 | không phải bản phần mềm |
| Người chơi khác trong khung hình (trung vị; thấp nhất) | 20; 20 | 30; 30 | ≥ 20; ≥ 30 |
| Bot vào thế giới; bị ngắt hoặc kick; lỗi kết nối | 20/20; 0; 0 | 30/30; 0; 0 | 0 |
| Snapshot/s mỗi bot; chat bot gửi / bị từ chối | 20; 210 / 0 | 20; 293 / 0 | ≥ 19 tham khảo |
| `inputQueueDepthP95`; `inputQueueDropped`; `snapshotsSkipped` | 1; 0; 0 | **2** (cả 29 cửa sổ); 0; 0 | p95 ≤ 1 tham khảo (PERF-08) |
| Server: CPU (% một nhân); RSS lớn nhất; heap lớn nhất; socket | 12,9 %; 157 MiB; 59 MiB; 21 | 7,8 %; 183 MiB; 63 MiB; 31 | tham khảo |
| CPU cả máy trung bình / p95 / cao nhất; RAM trống thấp nhất | 28,9 / 35,7 / 80,8 %; 5062 MB | 33,9 / 54,1 / 82,9 %; 5089 MB | tham khảo |
| NT1-23 (d) khi có tải: `driftPx.others` lớn nhất; p95 | **31,64 px**; 18,13 px | **32,36 px**; 22,13 px | 33 px (chỉ báo cáo) |
| Trễ nội suy ở trình quan sát: số mẫu; ngoài 70–130 ms; nhỏ nhất; p05 / p50 / p95 | 6192; 2; 65,3; 82,5 / 91,5 / 97,5 ms | 6192; 25; 10,1; 81,5 / 91,5 / 97,5 ms | chỉ báo cáo |
| Bước người khác lớn nhất; số bước > 32 px | 24,5 px; 0 | 80,8 px; 47 | chỉ báo cáo |
| `extras.driftAirPx.others` lớn nhất | 66,15 px | 75,84 px | chỉ báo cáo |

Thời gian tick p50, p95 (mục bắt buộc số 7 của ROADMAP mục 6) không có cho lượt tải: JSON tải chỉ giữ p99 của mỗi lần đọc metrics, còn dòng log `metrics` của server (có p50/p95/p99) không được lưu ở demo. Bộ dò của các lượt perf và loạt 10 lượt không đọc thời gian tick. Số tick p50/p95 duy nhất có lưu là một dòng `metrics` của server bản build lúc demo tay NT1-31 (2 socket, hai Chromium headless dựng bằng phần mềm chiếm CPU): p50 0,65, p95 45,13, p99 51,84 ms (excerpts); số này không đại diện cho lượt tải (mục 8). Lệch người khác ở trạng thái ổn định chỉ cách ngưỡng 33 px của NT1-23 (d) 1,4 px (20 bot) và 0,6 px (30 bot). Lượt thử đầu (09:41) dừng ở bước ramp với mã 2 vì `pnpm seed:bots` chưa tạo được bot (A-384; `phase-1/load-try1-aborted-*.json`).

## 7. Quét bản quyền

- `pnpm lint:copyright` (trong `pnpm lint`): lint, lint-3, lint-4, lint-5 đều mã 0. Ở lint-5 (17/12 14:04, nội dung của `338e242`): "Quét bản quyền: 1290 file, không có kết quả." Sau khi thêm báo cáo này và thư mục `phase-1/`, chạy lại trên cây làm việc: kết quả ở dòng cuối mục này. Công cụ so khớp theo LEGAL mục 2 và 5 (chuẩn hoá NFD, bỏ dấu, bỏ gạch, chấm và khoảng trắng, tìm chuỗi con), bỏ qua đúng `docs/LEGAL.md`. Mỗi file thêm hoặc sửa trong `docs/reports/` còn được quét riêng bằng cùng bộ so khớp: 0 kết quả.
- `pnpm scan:bundle` trên `338e242` (18/12 08:16, mã 0): `vite build` bản production rồi quét `apps/client/dist` trừ `dist/e2e`: 8 file, 2 237 975 byte, "Quét bundle: không có phát hiện." Công cụ chỉ in tên biến và nguồn (`apps/server/.env`, `apps/server/.env.example`, `apps/server/src/infra/config/dev-defaults.ts`), không in giá trị.
- Asset: M5 không thêm asset (mục 2); `docs/ASSETS.md` không đổi. AS-007 (favicon, logo SVG) vẫn "chờ GĐ1" chờ Q-04, `index.html` dùng icon rỗng `data:`; AS-008 (font UI) vẫn "dự kiến", UI dùng font hệ thống (mục 8).
- Lần chạy lại sau khi viết và sửa báo cáo (18/12 12:30): `pnpm lint:copyright` mã 0, "Quét bản quyền: 1359 file, không có kết quả." (1290 file của `338e242` cộng 69 file mới trong `docs/reports/`).

## 8. Hạn chế đã biết

| # | Hạn chế | Ảnh hưởng | Dự kiến xử lý |
|---|---|---|---|
| 1 | NT1-23 (a) không ổn định: loạt 10 lượt 7/10, trên code ứng viên 12/17; mỗi lượt trượt có vài mẫu trễ nội suy ngoài 70–130 ms; theo trace, lượt 16 trùng một lần nghẽn 214 ms của event loop server e2e, lượt 14 và 18 không có nghẽn như vậy; nguyên nhân chưa xác lập (mục 6.3, Q-23). Vế (c) trượt một lần (lượt 18, một cửa sổ 1 s dưới 55 FPS ở cả hai trang) | NT1-23 Không đạt | Trưởng dự án chọn cách tính ở Q-23 (mục 10); nếu giữ nguyên thì làm client chịu được snapshot trễ theo đợt ở GĐ2, cần D-xx *(Cập nhật 24/12: D-54 đã sửa vế (a): 0 mẫu ngoài khoảng ở loạt 10 lượt; vế (c) chưa có thay đổi mã, mục 12.4.)* |
| 2 | NT1-23 (d) biên nhỏ: lệch người khác lớn nhất 21,6–32,0 px ở loạt 10 lượt (cách ngưỡng 33 px nhỏ nhất 1 px), 31,6 / 32,4 px ở lượt tải | Máy bận hơn hoặc mạng thật có thể làm (d) trượt | Theo dõi ở GĐ2 cùng việc của Q-23 *(Cập nhật 24/12: loạt 24/12: lệch người khác lớn nhất 21,5–31,9 px; lệch của mình chạm đúng 33 px ở một lượt, mục 12.4.)* |
| 3 | Chưa có người nghe âm thanh bằng tai (mục âm thanh của checklist ROADMAP 5.6, D-45). Tự động chỉ kiểm gain, kênh, `localStorage` và trạng thái mở khoá; WebKit của Playwright trên Windows không có Web Audio (A-350). Quan sát ở demo (UI p1#6, Chromium headless): `audio.music` đọc ra `null` khoảng 300 ms sau mỗi lần fade-in qua cổng rồi `bgm_village` được đặt lại sau đó; chưa rõ là chuyển nhạc chồng (crossfade) hay khởi động trễ | Mục âm thanh của checklist 5.6 còn mở (NT1-34 đạt theo câu chữ của nó); có thể có lỗi chuyển nhạc nền sau khi qua cổng chưa phát hiện | Trưởng dự án hoặc QA nghe theo mục âm thanh của ROADMAP 5.6, chú ý lúc qua cổng; nếu cần thì thêm kiểm `audio.music` sau fade-in vào `e2e/world-audio.spec.ts` *(Cập nhật 24/12: QA đo `audio.music` là `null` 1,9–2,0 s mỗi lần qua cổng, đúng bài, không chồng, đúng thiết kế A-257; trưởng dự án tự nghe theo D-56 (8).)* |
| 4 | AS-007 (favicon và logo SVG) "chờ GĐ1", cần duyệt theo Q-04 (hạn cuối GĐ1); AS-008 (font Be Vietnam Pro) vẫn "dự kiến", chưa xác minh giấy phép nên chưa thêm | Trang không có favicon (icon rỗng để tránh 404); UI dùng font hệ thống | Q-04 (mục 10); AS-008 khi xác minh xong giấy phép |
| 5 | Package gốc tên `dragon-world` (riêng tư, không publish), không theo scope `@dw/*` của D-23; tài liệu không nhắc tới tên package gốc. Bốn package workspace đều là `@dw/*` | Câu chữ của D-23 ("tên package dùng scope `@dw/*`") chưa khớp hẳn với package gốc | Đề xuất giữ nguyên (package gốc không phải thư viện); nếu cần thì đổi tên hoặc ghi rõ ngoại lệ trong tài liệu (mục 10) *(Cập nhật 24/12: đã đổi tên thành `@dw/workspace` theo D-56 (7).)* |
| 6 | NT1-05 "Docker tắt" được mô phỏng bằng `docker compose -p dwdemo stop` (dừng container), daemon Docker vẫn chạy; việc tắt Docker Desktop thuộc quyền người dùng máy. Clone lúc đó không còn sạch (đã bootstrap, đã dùng cho demo khoảng 1 giờ, đã cập nhật lên `ed5806d`) | Chưa chạy đúng kịch bản "clone sạch, tắt hẳn Docker Desktop" | QA chạy lại khi tắt hẳn Docker Desktop trên clone sạch nếu cần (kỳ vọng như nhau: cổng 5432 đóng) |
| 7 | `inputQueueDepthP95` = 2 ở cả 29 cửa sổ của lượt 30 bot mobile (20 bot: 1); PROTOCOL mục 7.2 ghi "> 1 trên localhost với mạng ổn định là lỗi". Nghi do 30 kết nối bot trong một tiến trình Node cùng trình quan sát bị throttle 4× làm input tới dồn; **chưa xác minh**. Không input nào bị bỏ (`inputQueueDropped` 0) | Số tham khảo (PERF-08), không làm trượt lượt tải; có thể che một lỗi thật | Điều tra ở GĐ2: tách bot ra nhiều tiến trình, đo độ trễ gửi phía bot |
| 8 | Backoff nối lại (1–1,5 s; 2–3 s; 4–6 s, PROTOCOL mục 1.4) đặt lần thử thứ 3 ở khoảng 7–10,5 s sau khi mất kết nối, nên cắt mạng 5 s thì nối lại ở khoảng 9 s (demo: 8,95 s và 9,55 s), sát grace 10 s. Nếu lỡ grace, vị trí vẫn giữ nhờ lưu khi gỡ entity, nhưng phiên không được resume | NT1-30 đạt nhưng biên nhỏ; mạng chậm hơn có thể mất resume | Đề xuất giới hạn backoff để luôn có một lần thử trước khi hết grace (mục 10) *(Cập nhật 24/12: đã sửa bằng D-55; cắt 5 s vào lại sau 5,6–6,3 s, mục 12.3.)* |
| 9 | Đóng tab trên Firefox, WebKit của Playwright có lúc đi đường dự phòng: gói `41/game` gửi trong `pagehide` không tới server, server gỡ A sau grace 10 s (LINKDEAD) và lưu vị trí lúc gỡ (A-350). Lần này: NT1-51 (b) `DW_REPEAT=10` Firefox 2/10, WebKit 4/10; gate WebKit 3/6; Chromium 0 (mục 4.6, `phase-1/close-tab-annotations.txt`) | Firefox hay Safari thật có thể bỏ gói đó: người khác thấy người chơi đứng yên với cờ LINKDEAD tới 10 s thay vì biến mất ≤ 1 s (D-26), dòng `characters` được ghi sau grace thay vì ≤ 1 s | Rủi ro cần trưởng dự án chấp nhận (mục 10); thử trên Firefox, Safari thật ở GĐ9 *(Cập nhật 24/12: chấp nhận ở GĐ1 theo D-56 (3); loạt 24/12: Firefox 0/10, WebKit 4/10 đi đường dự phòng.)* |
| 10 | WebKit Playwright r2388 chết lúc tạo trang trên máy dev khi tạo trang cùng nhịp với trình duyệt khác; gắn với DLL phủ màn hình của Nahimic (A-383) | Gate chạy WebKit 1 worker và sau cùng nên lâu thêm vài phút; lượt nào Chromium/Firefox có test hỏng thì WebKit "did not run"; `pnpm test:playwright` (ba trình duyệt cùng lúc) trên máy này vẫn có thể gặp | Dự kiến máy khác (CI) không bị ảnh hưởng, chưa kiểm; thử tắt dịch vụ của phần mềm đó là việc của người dùng máy, chưa thử đối chứng *(Cập nhật 24/12: WebKit chạy một mình vẫn có thể chết lúc tạo trang, mục 12.2.)* |
| 11 | Lúc demo tay NT1-31, hai Chromium headless dựng bằng phần mềm (`chrome-headless-shell`, 6 tiến trình) dùng 34,04 s CPU trong 5 s (khoảng 6,8/8 luồng); dòng `metrics` của server lúc đó: tickMs p50 0,65 / p95 45,13 / p99 51,84 ms, 200 tick chạy, 11 tick chậm, 4 overrun, 0 bỏ; một `tick.slow` 49 ms (excerpts). Lượt bot 31 socket không có hiện tượng này (p99 khoảng 3 ms). Rất có thể do tranh CPU với hai trình duyệt đó, nhưng chưa có phép đối chứng tách riêng nên nguyên nhân chưa xác lập | Số tick trong lúc demo tay NT1-31 không dùng để đánh giá; vế "không tick nào > 50 ms do ghi DB" dựa vào integration `persistence` và lượt tải (mục 5, NT1-31) | Nếu cần, đo lại NT1-31 với client dựng bằng GPU hoặc chạy ở máy khác |
| 12 | Khung trình duyệt dựng sẵn của ứng dụng dùng cho demo giao diện giới hạn `requestAnimationFrame` (tab nền 0 frame, tab hiện khoảng 30–34 fps) | Số D-01 và FPS đọc tay trong demo không kết luận được (UI p2#2, mục 6.6); mục "đọc số đo D-01" của checklist 5.6 còn mở; các bước cần thời gian thật được làm bằng Chromium headless | Kết luận D-01 chỉ từ project `perf`; nếu cần, người kiểm đọc `__DW_DEBUG__.smoothness` trên trình duyệt thật ở màn hình hiện |
| 13 | Phản hồi refresh bị mất trên đường sau khi server đã xoay token (Q-22, A-355): lần refresh sau bị D-43 coi là dùng lại, cả họ token bị thu hồi | Người chơi phải đăng nhập lại, thấy "Phiên đăng nhập đã kết thúc" (có e2e trên 3 trình duyệt); hiếm | Q-22 (mục 10) *(Cập nhật 24/12: D-53 giữ cách làm hiện tại; QA đã đóng QA-P1-14.)* |
| 14 | Refresh không có hạn phía client (A-355) | Server treo mà không đóng kết nối thì giao diện giữ trạng thái đang tải hoặc đang nối lại tới khi trình duyệt hoặc reverse proxy cắt | GĐ9: timeout của reverse proxy (Q-22 (d)) |
| 15 | AR-30 (thiết bị cảm ứng FPS < 45 thì hạ DPR về 1) chưa làm (A-382) | NT1-37 đo ở DPR 2, không có chế độ tiết kiệm | Trưởng dự án quyết (mục 10); thiết bị thật ở GĐ9 *(Cập nhật 24/12: chuyển sang GĐ9 theo D-56 (5).)* |
| 16 | NT1-12 "danh sách rỗng không vỡ khung" chỉ kiểm ở unit jsdom (A-365) | Bố cục thật khi danh sách rỗng chưa đo bằng trình duyệt | Thêm e2e dùng `page.route` ở 740×360 nếu cần (GĐ2 trở đi) |
| 17 | NT1-42 "restart" là dựng app Nest mới trong tiến trình test; NT1-35 "mất focus" là sự kiện `blur` trong trang; ←/→, W/↑ chỉ có unit | Một phần câu chữ tiêu chí được kiểm gián tiếp | QA SET-12, CTL kiểm tay |
| 18 | `e2e/physics-parity.spec.ts` phát lại bằng bản gói IIFE của `golden-replay.ts` lúc chạy test, không phải bản build thật của client (A-367) | Nâng Vite hoặc esbuild có thể đổi cách gói | Kiểm lại khi nâng phiên bản ở GĐ9 |
| 19 | Metrics dev chưa có `persistence { pending, failed, lastWriteMs }` (A-361); JSON tải của `pnpm bots` chỉ giữ tick p99, không có p50, p95 | Không theo dõi được hàng đợi lưu DB qua endpoint; báo cáo này thiếu tick p50/p95 của lượt tải (mục 6.7, mục 9) | Thêm p50, p95 vào báo cáo của `pnpm bots` ở GĐ2 (đọc từ `GET /api/dev/metrics`); `persistence` khi cần (thay đổi cộng thêm) *(Cập nhật 24/12: theo D-56 (2), GĐ1 lấy p50/p95 từ log server trong lượt tải của QA: 1,68/5,69 ms (20 bot), 1,50/2,57 ms (30 bot).)* |
| 20 | `pnpm db:seed` (và `pnpm bootstrap`, bước seed gọi `db:seed`) vẫn chạy `prisma generate` trước; trên Windows khi server đang chạy, bước này có thể lỗi `EPERM … rename query_engine-windows.dll.node` như lỗi đã sửa ở `seed:bots` (A-384 có ghi; README chưa ghi) | Chạy `pnpm bootstrap` hoặc `pnpm db:seed` lần nữa khi `pnpm dev` đang chạy có thể dừng ở bước seed | Dừng server trước khi chạy hai lệnh đó; đề xuất thêm câu cảnh báo vào README ở lần sửa tài liệu kế tiếp *(Cập nhật 24/12: đã sửa (QA-P1-17, A-388), mục 12.5.)* |
| 21 | 8 file vượt mục tiêu 300 dòng (cảnh báo ESLint, đều < 400): `game-socket.ts` (327), `inbound-pipeline.spec.ts` (305), `session-attacher.spec.ts` (356), `world.service.spec.ts` (393), `gateway-handshake.int-spec.ts` (366), `persistence.int-spec.ts` (396), `reconnect.int-spec.ts` (398), `e2e/reconnect.spec.ts` (380) | Khó đọc hơn; chưa vi phạm giới hạn cứng | Tách khi sửa tới ở GĐ2 *(Cập nhật 24/12: nay 9 file, thêm `render-clock.spec.ts` 301 dòng; `game-socket.ts` 333 dòng, `e2e/reconnect.spec.ts` 381 dòng; đều dưới 400.)* |
| 22 | Chunk `game-*.js` 1 580,56 kB (gzip 374,36 kB), Vite cảnh báo > 500 kB | Lần tải đầu chậm hơn trên mạng yếu | Tách chunk ở GĐ9 |
| 23 | `pnpm scan:bundle` xoá `apps/client/dist/e2e`, không chạy cùng lúc với Playwright; Playwright xoá `test-results/` khi bắt đầu lượt (A-375) | Phải lấy báo cáo ngay sau lệnh | Đã ghi trong README, CLAUDE.md |
| 24 | Trình quan sát `pnpm bots` không gửi input sau khi về dải; `IDLE_TIMEOUT_MS` mặc định 30 phút (A-381) | Giữ `--duration` ≤ khoảng 1500 s khi bật trình quan sát | Không đổi ở GĐ1 |
| 25 | README mục 5 (chơi thử trên điện thoại qua LAN) chưa được kiểm; README đã ghi "chưa thuộc phạm vi kiểm của GĐ1" | Hướng dẫn có thể sai ở máy khác | Thiết bị thật ở GĐ9 (G-29) |
| 26 | Prisma 6.19.3 cảnh báo `package.json#prisma` sẽ bị bỏ ở Prisma 7 | Không ảnh hưởng hiện tại | Chuyển sang `prisma.config.ts` khi nâng phiên bản ở GĐ9 |
| 27 | Khi các container đã dừng, output `pnpm test:e2e` có thêm dòng "No test files found" và lỗi ngưỡng coverage 0 % trước thông báo chính (globalSetup dừng trước khi nạp test) | Người đọc có thể hiểu nhầm; thông báo chính vẫn rõ và lệnh thoát trong ≤ 24 s | Có thể làm gọn ở GĐ2 |
| 28 | Demo: tab trình duyệt ghi `POST /api/auth/logout → 204` kèm `net::ERR_ABORTED` (UI p0#6); đăng xuất vẫn đúng | Chỉ là ghi chú, chưa xác nhận nguyên nhân | Theo dõi |

## 9. Sai lệch so với tài liệu

**Sai lệch giữa code và tài liệu.** Các chỗ code lệch tài liệu mà đội dev biết đều đã sửa tài liệu trong cùng thay đổi (bảng dưới). Đối chiếu tên event và tên bảng trong `docs/` với code lúc viết báo cáo (NT1-47, `phase-1/nt1-47-names-check.txt`): phần GĐ1 khớp. Lần đối chiếu đó thấy một chỗ lệch giữa hai tài liệu của GĐ2, không thuộc GĐ1 và chưa sửa: event `player:allocate` có ở ROADMAP mục 3.2 và A-84 nhưng chưa có trong bảng event dự kiến ở PROTOCOL mục 12; đề xuất bổ sung khi bắt đầu GĐ2.

Phát sinh trong lúc nghiệm thu:

| # | Chỗ lệch | Tài liệu (file + mục) | Lý do | Đã làm |
|---|---|---|---|---|
| 1 | Gate Playwright "mặc định 2 worker": project `webkit` chạy 1 worker và ở gate chạy sau Chromium, Firefox (`playwright.gate.config.ts`); `pnpm test:playwright` vẫn dùng `playwright.config.ts` | CLAUDE.md mục Lệnh; ARCHITECTURE mục 15.2; ASSUMPTIONS A-383; README mục 8 | Lỗi môi trường khi WebKit tạo trang cùng nhịp với trình duyệt khác (mục 4.5) | Sửa tài liệu trong `338e242`; trưởng dự án xác nhận cách tính NT1-05 (mục 10) *(Cập nhật 24/12: gate nay có ba pha, các test mất mạng của NT1-30 chạy riêng, mục 12.2.)* |
| 2 | `pnpm seed:bots` không chạy `prisma generate` nữa | ARCHITECTURE bảng lệnh; ASSUMPTIONS A-384 | Trên Windows, server đang chạy giữ file engine của Prisma nên `prisma generate` lỗi `EPERM` và seed dừng; lệnh NT1-37 và ROADMAP 5.6 chạy `seed:bots` khi `pnpm dev` đang chạy (tìm ra ở demo clone sạch) | Commit `ed5806d` sửa script và tài liệu; `db:seed` giữ `prisma generate` cho `pnpm bootstrap` (rủi ro còn lại: mục 8 dòng 20); demo chạy lại đạt *(Cập nhật 24/12: `db:seed` nay chỉ chạy `prisma generate` khi cần (A-388).)* |
| 3 | Mốc giờ của vi phạm `INPUT_OVER_BUDGET`: dùng giờ của tick phát hiện vi phạm cho cổng gộp 1 lần/1000 ms, hãm event `error` và đếm audit | PROTOCOL mục 3.5 | Lỗi thật tìm ra ở test-11 (kick muộn 6119 ms) | Sửa code, thêm unit, ghi rõ trong PROTOCOL mục 3.5 trong `338e242` |
| 4 | `e2e/world-camera.spec.ts` chờ khung game đúng cỡ mới rồi mới đo | — | Lỗi của test trên WebKit (test-6, 8, 9) | Chỉ sửa test, không đổi hành vi game hay cách đo NT1-18 nên không có tài liệu cần sửa |

Trong M5 (`338e242`), đã ghi ở tài liệu:

| # | Chỗ lệch | Tài liệu (file + mục) | Lý do | Đã làm |
|---|---|---|---|---|
| 5 | Log `tick.slow` ghi `{ tick, durMs, count, entities }`, byte nằm ở dòng log `metrics` | ARCHITECTURE mục 8.2 | Tài liệu viết trước khi có code | Sửa tài liệu theo code |
| 6 | Khối đề xuất `DevMetricsExtra` không làm nguyên dạng; endpoint dùng `DevMetricsResponse` | ARCHITECTURE mục 16.2, 20 (AR-05); PROTOCOL mục 10.5 | `persistence` không thuộc P1-35/NT1-39 (A-361) | Sửa tài liệu (A-358..A-361) |
| 7 | Đơn vị byte của metrics là `engineFrameBytes` (payload khung WebSocket + header khung) | ARCHITECTURE mục 9.7; PROTOCOL mục 6.7 | Server, bot và test dùng một định nghĩa, khớp byte TCP thật (A-357) | Sửa tài liệu |
| 8 | Thêm bước lấy mẫu độ sâu hàng đợi input (`input-depth`, chỉ development) | ARCHITECTURE mục 8.2 bước 1b | P1-35 cần `inputQueueDepthP95` (A-360) | Thêm bước vào tài liệu |
| 9 | Refresh không còn hạn 15 s phía client; đăng nhập, đăng ký, đăng xuất chạy sau refresh đang chạy | PROTOCOL mục 2.4, 10.5; ARCHITECTURE mục 7 | QA-P1-14 (A-355) | Sửa tài liệu; rủi ro còn lại là Q-22 |
| 10 | CONNECT watchdog 12 s tính từ lúc gửi gói CONNECT | PROTOCOL mục 2.3, 2.4; ARCHITECTURE mục 13.4; A-216, A-249, A-341 | QA-P1-14 (A-356) | Sửa tài liệu |
| 11 | Tắt êm mà còn nhân vật chưa lưu: mã thoát 1 (trước là 0) | ARCHITECTURE mục 8.6; A-298 | D-52 | Sửa code và tài liệu |
| 12 | Trường log không dùng tên `level` cho dữ liệu nhân vật (`charLevel`, `computed`) | ARCHITECTURE mục 8.6, 16.1 | Trùng khoá `level` của pino | Sửa code và tài liệu |
| 13 | Q-18..Q-21 được thay bằng tham chiếu D-49..D-52 | MASTER_SPEC Phần 17; ARCHITECTURE; ROADMAP mục 5.4; ASSUMPTIONS | Trưởng dự án đã trả lời | Sửa tài liệu; DECISIONS bản 1.8 |
| 14 | AR-30 ghi "chưa làm ở GĐ1" | ARCHITECTURE mục 18, 20 | Không thuộc nhiệm vụ GĐ1 (A-382) | Sửa tài liệu |
| 15 | NT1-25 đo từ tick server lúc A chạm cổng thay vì `map:enter` ở trang A | ROADMAP NT1-25 | TEST_PLAN mục 5.6.1; cách cũ dùng hai đồng hồ (A-369, A-370) | Sửa cột cách kiểm |
| 16 | Kiểm vật lý tất định trong trình duyệt dùng bản gói `golden-replay.ts` lúc chạy test | ARCHITECTURE mục 9.6 ý 5; ROADMAP NT1-17 | Không thêm hook dev ngoài D-18 (A-367) | Sửa tài liệu |
| 17 | Lệnh mới `pnpm bots`, `pnpm scan:bundle`; workspace thêm `tools/load-bot` | CLAUDE.md; ARCHITECTURE mục 15.2; README | P1-50, P1-53 (A-375, A-376) | Sửa tài liệu; báo QA việc lockfile đổi (R1-08) |

**Sai lệch của lượt nghiệm thu so với quy trình và kịch bản** (không sửa tài liệu; đề xuất ở cột cuối):

| # | Chỗ lệch | Tài liệu (file + mục) | Lý do | Đề xuất |
|---|---|---|---|---|
| 18 | Demo NT1-01: trước 4 lệnh đã dừng stack dev `dragonworld` và đặt `COMPOSE_PROJECT_NAME=dwdemo`; bước kiểm NT1-03 (hash `.env`, đếm DB, `pnpm bootstrap` lần 2) chạy xen giữa lệnh 3 và lệnh 4 | ROADMAP NT1-01, mục 5.6 | Máy dev dùng chung cổng và tên project compose với stack dev; không đặt biến thì `docker compose up -d` dùng lại container và volume dev (A-139) | Chấp nhận như môi trường đo; QA chạy NT1-01 trên máy không có stack dev nếu cần |
| 19 | NT1-03: lần chạy lại ba lệnh có đủ log được làm trên bản checkout `D:\nro` (đã bootstrap từ trước), không phải trên clone sạch của demo; ở clone sạch chỉ có log của `pnpm bootstrap` lần 2 | ROADMAP NT1-03 | Clone demo đã xoá trước khi phát hiện thiếu log `docker compose up -d` lần 2; NT1-03 không đòi clone sạch | Chấp nhận; QA chạy SET-09 trên clone sạch nếu cần |
| 20 | Quy ước 10/10 áp cho phần lớn nhưng chưa phải mọi phần: đủ 10 lần ở loạt 10 lượt project `perf` (@sla, NT1-23), e2e `DW_REPEAT=10` (NT1-30 cắt mạng 5 s; NT1-51 (a), (b), (c)), integration `persistence-process` (NT1-31), integration `reconnect`, `persistence` (resume, hết grace, D-39, mất mạng im lặng, thời điểm ghi DB của NT1-51; bước 65–66). Ít hơn 10 lần: client thật tự nối lại sau khi server khởi động lại (demo tay 1 lần; e2e giả lập 4 lần mỗi trình duyệt); các ca khác của `reconnect`, `persistence` (4 lần); lượt tải NT1-37, NT1-38 (1 lần mỗi tiêu chí, đúng lệnh của ROADMAP); các bước demo tay | ROADMAP mục 3.1 (đoạn trước bảng tiêu chí); TEST_PLAN dòng quy ước 10 lần | Thời gian máy; D-52 đã duyệt cách kiểm NT1-31 (integration tiến trình con + demo tay) | Trưởng dự án xác nhận phạm vi cho phần còn dưới 10 lần (mục 10) *(Cập nhật 24/12: D-56 (1) chấp nhận.)* |
| 21 | Tick p50, p95 của lượt tải không có trong báo cáo | ROADMAP mục 6, mục bắt buộc số 7 | JSON tải chỉ giữ p99; log server của demo không lưu | Chạy lại tải kèm log server, hoặc chấp nhận thiếu ở GĐ1 và thêm p50/p95 vào `pnpm bots` ở GĐ2 (mục 10) *(Cập nhật 24/12: D-56 (2): lấy từ lượt tải của QA, `pnpm bots` thêm p50/p95 ở GĐ2.)* |
| 22 | Lệnh tải chạy trong script Git Bash (`SEED_BOT_COUNT=30 pnpm seed:bots`, biến chỉ có hiệu lực cho lệnh đó) thay vì nguyên văn lệnh PowerShell của README và ROADMAP 5.6 (`$env:SEED_BOT_COUNT='30'; pnpm seed:bots`) | README "Hướng dẫn chạy GĐ1"; ROADMAP mục 5.6 | Chạy tự động dưới khoá máy | Không ảnh hưởng kết quả (30 bot đã có, `pnpm bots` chỉ in cảnh báo); bước PowerShell của README do QA chạy (SET-11) |
| 23 | NT1-05 "Docker tắt" chạy trên clone đã dùng cho demo, chỉ dừng container | ROADMAP NT1-05 | Quyền tắt Docker Desktop thuộc người dùng máy; làm ở cuối demo | QA chạy lại trên clone sạch, tắt hẳn Docker Desktop, nếu cần |
| 24 | Dữ liệu test (`dragonworld_test`, Redis `/1`) còn dữ liệu của lượt chạy cuối | ROADMAP mục 6, mục bắt buộc số 12 | Dữ liệu test bị reset ở đầu lượt sau (`resetTestData`), không xoá ở cuối lượt | Chấp nhận, hoặc thêm bước dọn sau lượt (mục 11) |

## 10. Quyết định cần trưởng dự án

1. **Q-22: phản hồi refresh bị mất sau khi server đã xoay token** (cần trước nghiệm thu GĐ1, đóng QA-P1-14). Phương án (a) giữ D-43, mất phiên thì đăng nhập lại; (b) khoảng ân hạn ngắn sau khi xoay (cần D-xx mới, kẻ trộm cookie phát lại trong khoảng đó lấy được phiên); (c) khoá idempotent chỉ nằm trong RAM client (cần D-xx mới, thêm trạng thái phía server); (d) timeout của reverse proxy ở GĐ9. **Đội dev khuyến nghị (a), có thể kèm (d) ở GĐ9**; code hiện chạy theo (a) (A-355). *(Cập nhật 24/12: đã trả lời bằng D-53, chọn (a).)*
2. **Q-23: cách tính NT1-23** (cần trước nghiệm thu GĐ1). Dữ liệu (mục 6.3): loạt 10 lượt 7/10; trên code ứng viên 12/17; 5 lượt trượt vế (a) với 1, 4, 1, 1, 3 mẫu trễ nội suy ngoài 70–130 ms, một lượt trong đó trượt thêm vế (c); nguyên nhân chưa xác lập: trong 3 lượt trượt của loạt 10 lượt (có trace và bộ dò), chỉ lượt 16 trùng một lần nghẽn event loop của server e2e (214 ms, CPU giây đó 76 %), còn lượt 11 có nghẽn tới 212 ms mà vẫn đạt. Phương án (a) giữ nguyên, mỗi lượt phải đạt, làm client chịu được snapshot trễ theo đợt ở GĐ2 (cần D-xx vì D-49 không cho đổi công thức `renderTick`); (b) nghiệm thu theo nhiều lượt trên máy rảnh (ví dụ 3 lượt liên tiếp hoặc 4/5; trái quy ước 10/10 nên cần D-xx); (c) thêm luật hợp lệ kiểu A-304: mẫu nằm trong quãng mà cả hai trang cùng nhận snapshot trễ ≥ 30 ms được báo riêng, không tính vào cổng (ước lượng theo trace, vì trace không ghi thẳng độ trễ của từng snapshot: ở loạt 10 lượt luật này chỉ đổi lượt 16 thành đạt: lượt 18 vẫn trượt vế (c) FPS, lượt 14 chỉ có mẫu ở trang B; loạt thành 8/10, vẫn chưa 10/10). Đội dev không đổi ngưỡng và cách đo khi chưa có quyết định. *(Cập nhật 24/12: đã trả lời bằng D-54; kết quả ở mục 12.4.)*
3. **NT1-03: đã đóng, không cần quyết định.** Ba lệnh `docker compose up -d`, `pnpm bootstrap`, `pnpm dev` đã chạy lại lần 2 có đủ log trên bản checkout `D:\nro` (mục 3 bước 68, mục 9 dòng 19); nếu trưởng dự án muốn kiểm trên clone sạch thì QA chạy SET-09. NT1-47 đã có lần đối chiếu được lưu (mục 5); đề xuất ở GĐ2 biến hai script đối chiếu thành test tự động (cùng cách của `constants.spec.ts`).
4. **Phạm vi quy ước 10/10** (mục 9 dòng 20): integration `reconnect`, `persistence` đã chạy đủ 10 lần cho các ca của NT1-30, NT1-51 (bước 65–66). Cần xác nhận phần còn dưới 10 lần có phải chạy 10 lần trước nghiệm thu GĐ1 không: client thật tự nối lại sau khi server khởi động lại (vế của NT1-31; demo tay 1 lần, e2e giả lập 4 lần mỗi trình duyệt; D-52 đã duyệt cách kiểm), lượt tải NT1-37, NT1-38 (1 lần mỗi tiêu chí). *(Cập nhật 24/12: đã trả lời bằng D-56 (1).)*
5. **Tick p50/p95 của lượt tải** (mục 9 dòng 21): chạy lại tải kèm log server để có số, hoặc chấp nhận thiếu ở GĐ1 và thêm vào `pnpm bots` ở GĐ2. *(Cập nhật 24/12: đã trả lời bằng D-56 (2).)*
6. **Giới hạn backoff nối lại trong grace** (đề xuất mới, cần D-xx vì đổi hằng số ở PROTOCOL mục 1.4). Hiện lần thử thứ 3 rơi vào khoảng 7–10,5 s sau khi mất kết nối, nên cắt mạng 5 s nối lại ở khoảng 9 s, sát grace 10 s (mục 8, dòng 8). Đề xuất: giới hạn độ trễ sao cho luôn có ít nhất một lần thử trước khi hết `RECONNECT_GRACE_MS` (10 s, D-10), ví dụ giới hạn tổng thời gian chờ của các lần thử đầu dưới khoảng 8 s; vẫn giữ dưới giới hạn 10 kết nối/phút/tài khoản của D-28. *(Cập nhật 24/12: đã trả lời bằng D-55; kết quả ở mục 12.3.)*
7. **Rủi ro đóng tab trên Firefox/Safari thật** (mục 8 dòng 9): trình duyệt có thể không gửi được `41/game` khi dỡ trang; khi đó người khác thấy người chơi đứng yên tới 10 s và vị trí được lưu sau grace. A-350 đã chấp nhận nhánh này trong test. Số lần đi nhánh này: `phase-1/close-tab-annotations.txt` (Firefox 2/10, WebKit 4/10 ở NT1-51 (b); gate WebKit 3/6). Trạng thái Đạt của NT1-30 và NT1-51 dựa trên việc chấp nhận nhánh này (mục 5); đề nghị trưởng dự án xác nhận chấp nhận rủi ro ở GĐ1 và thử trên trình duyệt thật ở GĐ9. *(Cập nhật 24/12: đã chấp nhận ở GĐ1 bằng D-56 (3).)*
8. **Cách tính NT1-05 khi lỗi do môi trường máy (A-383).** Đề xuất: (i) chấp nhận cấu hình gate hiện tại (WebKit 1 worker, chạy sau cùng, `retries: 0`); (ii) tính "3 lượt liên tiếp xanh" của NT1-05 trên chuỗi test-13, 14, 15 sau các thay đổi cuối; (iii) coi test-1, 4, 7 là lỗi môi trường (tái hiện được không cần code dự án), còn test-6, 8, 9 (lỗi test) và test-11 (lỗi server) đã sửa ở code. Nếu không chấp nhận, phương án còn lại là chạy gate trên máy không cài phần mềm âm thanh đó (chưa thử). *(Cập nhật 24/12: D-56 (4) tạm chấp nhận, chốt sau ý kiến QA; QA đề nghị chấp nhận A-383. Có dữ kiện mới ở mục 12.2.)* *(Cập nhật 26/12: cách tính lượt đỏ do WebKit đã chốt ở D-57.)*
9. **Q-04: duyệt hướng mỹ thuật, ảnh chụp placeholder và logo/favicon** (hạn "cuối GĐ1"). AS-007 chờ duyệt; trang hiện dùng icon rỗng.
10. **Việc nhỏ cần xác nhận:** AR-30 (A-382): NT1-37 đạt ở DPR 2 nên đề xuất chưa làm ở GĐ1, đưa vào GĐ9 cùng thiết bị thật; ngưỡng cho số đo D-01 bổ sung (A-354, lệch lúc nhảy/rơi của người khác 55,6–100,0 px qua 18 lượt): đề xuất không thêm cổng ở GĐ1; tên package gốc `dragon-world` so với D-23: đề xuất giữ nguyên và ghi rõ ngoại lệ, hoặc đổi tên nếu trưởng dự án muốn. *(Cập nhật 24/12: đã trả lời bằng D-56 (5), (6), (7).)*
11. **Checklist ROADMAP 5.6: hai mục còn mở và ba mục thiếu bằng chứng lưu.** Ba mục chỉ có ghi chú của người điều phối (mục 3 bước 47): thấy logo và hình nền; đăng ký tài khoản A; tạo 3 nhân vật HUMAN, SPIRIT, BLOOD có Nam và Nữ, thử nhân vật thứ 4, xoá bằng gõ tên rồi tạo lại (phần đăng ký và nhân vật có test tự động ở G13–15: NT1-07, NT1-14, NT1-15; logo và hình nền không có test). Đề nghị trưởng dự án chấp nhận ghi chú, hoặc QA làm lại ba mục này trong lượt kiểm của mình. Hai mục còn mở: (i) âm thanh: cần một người nghe theo mục âm thanh (hoặc QA làm trong lượt kiểm của mình), chú ý lúc qua cổng (mục 8 dòng 3); (ii) đọc số đo D-01 trong demo: không kết luận được bằng trình duyệt của demo (mục 6.6), D-01 xét bằng project `perf`; nếu trưởng dự án cần, một người đọc `__DW_DEBUG__.smoothness` trên trình duyệt thật ở màn hình hiện. *(Cập nhật 24/12: D-56 (8): QA đã làm ba mục thiếu bằng chứng, đều đạt; trưởng dự án tự nghe âm thanh; mục đọc số đo D-01 trong demo đã bỏ.)*

Câu hỏi mở chưa tới hạn (không chặn nghiệm thu GĐ1): Q-02, Q-03, Q-05, Q-06, Q-07, Q-08, Q-09, Q-10, Q-11.

## 11. Dọn dẹp

Kiểm chỉ đọc lúc 11:45 ngày 18/12: `phase-1/cleanup-check-2026-12-18T1145.txt`; kiểm lại sau integration lặp 10 lần (bước 65–66) lúc 12:29: `phase-1/cleanup-check-2026-12-18T1229.txt`.

- **Tiến trình đã tắt:** server `pnpm dev` của demo, server bản build của NT1-31 (`node dist/main.js`), hai Chromium headless của script NT1-31, bộ dò `perf-probe` của các lượt đo, server và client e2e do Playwright bật. Khi kiểm: không tiến trình nào nghe ở cổng 3000, 3001, 5173, 5180; không còn tiến trình `chrome-headless-shell` hay `chrome`. Không kiểm tiến trình `node` theo tên vì máy có tiến trình `node` không thuộc dự án; kiểm bằng cổng.
- **Cổng:** 3000, 3001, 5173, 5180 trống; 5432, 6379, 1025, 8025 do stack dev Docker giữ (container `dragonworld-*` healthy), đúng ý.
- **Demo clone sạch:** `docker compose -p dwdemo down -v` đã xoá container, network và volume `dwdemo_*`; khi kiểm: không còn container, volume hay network nào tên `dwdemo`. Thư mục `D:\dwdemo` (có `apps/server/.env` với mật khẩu seed sinh ngẫu nhiên và `load-results/`) đã được người dùng xoá; khi kiểm: không còn. Tài khoản thử (`demoa`, `demob`, `democ`) và 30 bot chỉ nằm trong DB của clone nên đã mất cùng volume. JSON tải đã chép vào `phase-1/`.
- **Stack dev** `dragonworld` được khởi động lại sau demo (PostgreSQL, Redis, Mailpit healthy); số dòng 8 bảng của DB dev không đổi so với trước chuỗi gate (`phase-1/db-counts/dev-after-demo.tsv`).
- **Dữ liệu test chưa xoá** (sai lệch so với ROADMAP mục 6 mục 12, mục 9 dòng 24): khi kiểm, `dragonworld_test` còn 20 tài khoản, 20 nhân vật, 40 phiên, 60 dòng audit, 3 thông báo, 1 `server_settings`; Redis DB 1 còn 21 khoá; đây là dữ liệu của lượt chạy cuối (loạt 10 lượt), bị xoá ở đầu lượt sau (`resetTestData` trong `globalSetup`). Lúc 12:29, sau bước 65–66: `dragonworld_test` còn 5 tài khoản, 5 nhân vật, 5 phiên, 0 audit, 3 thông báo, 1 `server_settings`; Redis DB 1 trống; cổng 3000, 3001, 5173, 5180 trống; số dòng DB dev vẫn như `phase-1/db-counts/dev-after-demo.tsv`. Thư mục sinh ra trong repo (`test-results/`, `playwright-report/`, `apps/*/dist`, `packages/shared/dist`) đều nằm trong `.gitignore`, để nguyên.
- **File tạm của phiên** (log gate đầy đủ, báo cáo HTML, script đo) nằm ở thư mục tạm `⟨SP⟩`, không thuộc repo. Trong đó có `⟨SP⟩/demo/test-accounts.txt` (mật khẩu của tài khoản thử demo; các tài khoản đã mất cùng volume) và `⟨SP⟩/x10-traces/` (trace Playwright của 3 lượt NT1-23 trượt; có giá trị nhập vào form đăng nhập của tài khoản test e2e, sinh riêng cho DB test): cần xoá khi dọn `⟨SP⟩` (người điều phối). Hai thứ này không được chép vào `phase-1/`.
- Tab terminal dùng cho demo đã đóng (theo phiên điều phối). Lệnh giữ máy thức (keep-awake) được đặt trong các lượt chạy dài; việc nhả do phiên điều phối làm, báo cáo này không kiểm được.

## 12. Vòng sửa sau nghiệm thu của QA (23–24/12/2026)

Nguồn việc: báo cáo của QA [../qa/P1-ACCEPTANCE.md](../qa/P1-ACCEPTANCE.md) trên `ba99c01`, và các quyết định D-53..D-56. Bằng chứng của mục này nằm ở [phase-1/fix-round/](phase-1/fix-round/README.md). Máy, trình duyệt và cổng như mục 1; giờ ghi theo UTC+7.

### 12.1 Trạng thái lỗi của QA và phạm vi thay đổi

| Lỗi | Trạng thái (đội dev) | Cách sửa | Kiểm |
|---|---|---|---|
| QA-P1-16 (Major, NT1-30): cắt mạng 5 s chỉ 4/8 lượt resume | Đã sửa; QA đóng ngày 26/12 (K1) | D-55: lần thử nối lại ở mốc 1; 3; 5,5; 8 s (lệch 0–0,5 s), mỗi lần có hạn mở kết nối 3 s (PROTOCOL mục 1.4, A-386). Thêm ca e2e cắt mạng thật mà mọi lần thử trong lúc cắt đều bị từ chối; lượt không resume không còn được tính là "server bận" khi máy bình thường (A-387) | Mục 12.3 |
| QA-P1-17 (Minor): `pnpm bootstrap`, `pnpm db:seed` lỗi `EPERM` khi server đang chạy | Đã sửa; QA đóng ngày 26/12 (K3) | Bước seed chỉ chạy `prisma generate` khi Prisma Client đã sinh không còn khớp; nếu phải chạy mà gặp `EPERM` thì in nguyên nhân và cách sửa (A-388) | Mục 12.5 |
| QA-P1-18 (Major, NT1-23), vế (a): mẫu trễ nội suy lẻ ngoài 70–130 ms | Đã sửa; QA đóng ngày 26/12 (K2) | D-54: `renderTick` là đồng hồ vẽ chạy đều, kéo dần về đích 100 ms (PROTOCOL mục 7.4, A-385) | Mục 12.4 |
| QA-P1-18, vế (c): hai trang cùng đứng hình | **Chưa sửa.** Có bằng chứng về nguyên nhân, chưa xác nhận. QA đóng QA-P1-18 theo tiêu chí (10/10) và ghi vế này là rủi ro còn lại (K2, K7) | Không đổi mã game. Thêm bản ghi chi tiết từng vi phạm và từng lần khựng để đối chiếu, chỉ để báo cáo (A-389) | Mục 12.4 |

QA-P1-14 (đóng theo D-53) và QA-P1-15 đã được QA đóng trong báo cáo trên. Package gốc đã đổi thành `@dw/workspace` (D-56 (7)).

Thay đổi mã, không tính `docs/` và các file `.md`:

| Nhóm | File | Thêm | Sửa | + dòng | − dòng |
|---|---|---|---|---|---|
| client (`apps/client`) | 53 | 17 | 36 | 3 036 | 300 |
| server (`apps/server`: chỉ `package.json`) | 1 | 0 | 1 | 1 | 1 |
| shared (`packages/shared`: hằng số nối lại của D-55, hằng số đồng hồ vẽ của D-54, kèm unit) | 2 | 0 | 2 | 88 | 5 |
| e2e | 17 | 9 | 8 | 1 887 | 61 |
| tools (`tools/prisma-generate` mới, `tools/bootstrap`) | 11 | 9 | 2 | 961 | 6 |
| cấu hình gốc (`package.json`, `playwright.gate.config.ts`) | 2 | 0 | 2 | 39 | 11 |

Không đổi mã nguồn server, giao thức, bảng DB hay ngưỡng nào của D-01. Không thêm luật loại mẫu.

### 12.2 Kiểm tĩnh và gate

- **Kiểm tĩnh (23/12):** unit 2 528 đạt, 1 bỏ qua (shared 524, client 1 020, server 613, load-bot 115, tools 256); typecheck 0 lỗi; lint 0 lỗi, 8 cảnh báo `max-lines` lúc đo, 9 sau khi định dạng lại `render-clock.spec.ts` (nay 301 dòng), đều dưới 400 dòng; quét bản quyền 1 418 file, 0 kết quả; `pnpm build` và `pnpm scan:bundle` sạch. `format:check` lần đầu báo 1 file (`render-clock.spec.ts`), đã định dạng lại và kiểm lại đạt (`fix-round/static-2026-12-23.txt`).
- **Gate `pnpm test`** chạy 4 lượt trên cùng mã (`fix-round/gates-2026-12-24.txt`). Lượt 1, 2 chạy trước khi commit: sha256 của `git diff` trùng nhau; 35 file mã mới chưa được git theo dõi không nằm trong mã băm, nhưng không file mã nào được sửa sau 23/12 16:03. Lượt 3, 4 chạy trên commit `b940872`, cây sạch. Giữa lượt 2 và lượt 3 không có lượt `pnpm test` nào khác, chỉ có các loạt đo ở mục 12.3, 12.4 và sửa tài liệu. Một lượt trước đó, bắt đầu 23/12 16:04, bị dừng giữa phần Firefox khi chưa có test nào hỏng, nên không tính.

| Lượt | Giờ 24/12 | Mã thoát | Unit | Integration | Playwright | DB dev |
|---|---|---|---|---|---|---|
| 1 | 08:53–09:30 | **1** | 2 528 đạt | 265 đạt | 190 đạt, 7 bỏ qua, **1 hỏng** | không đổi |
| 2 | 09:31–10:10 | 0 | 2 528 đạt | 265 đạt | 191 đạt, 7 bỏ qua | không đổi |
| 3 | 12:58–13:32 | 0 | 2 528 đạt | 265 đạt | 191 đạt, 7 bỏ qua | không đổi |
| 4 | 13:32–14:04 | 0 | 2 528 đạt | 265 đạt | 191 đạt, 7 bỏ qua | không đổi |

- **Test hỏng ở lượt 1:** `[webkit] world-portal.spec.ts:149` với lỗi `browserContext.newPage: Target page, context or browser has been closed`. Trace cho thấy bước tạo trang chờ khoảng 2 giây rồi trang bị đóng ngay sau khi vừa mở, ở fixture `page`, trước thân test; trang chưa nạp mã nào của game (`fix-round/webkit-crash-2026-12-24.txt`). Dấu hiệu giống lỗi môi trường A-383.
- **Điều này sửa một nhận định cũ.** A-383 dựa trên phép đo "một WebKit chạy riêng: 0 lỗi trên 600 lần tạo trang". Lần này WebKit chạy một mình mà vẫn chết. Thứ tự chạy của gate chỉ làm lỗi hiếm đi, không loại hẳn. Không thêm thử lại; lượt 1 vẫn tính là đỏ. Lượt 2, 3, 4 xanh liên tiếp nên đủ vế 3 lượt của NT1-05. Lỗi WebKit gặp ở 1 trong 4 lượt, nên lượt gate sau vẫn có thể đỏ vì nó.
- **Gate đổi cách xếp lịch:** các test mất mạng của NT1-30 nay chạy riêng, 1 worker, sau Chromium và Firefox, trước WebKit (`playwright.gate.config.ts`, A-387). Lý do: khi máy bận, lần nối lại có thể bị đẩy sát hoặc quá grace 10 s. Không đổi ngưỡng, số test hay `retries: 0`.

### 12.3 NT1-30: nối lại sau khi mất mạng

Lệnh: `DW_REPEAT=10`, `e2e/reconnect.spec.ts` và `e2e/network-cut.spec.ts`, từng trình duyệt một, 1 worker; sau đó ma trận cắt 3; 7; 9 s ×10 trên Chromium (24/12 10:10–10:58). Tất cả 162/162 test đạt; số lần test phải tự làm lại vì server bận: 0.

| Ca | Trình duyệt | Đạt | `resumed: true` | Vào lại game sau lúc cắt | Lần nối được bắt đầu | Lệch vị trí | CPU lúc đo |
|---|---|---|---|---|---|---|---|
| Cắt thật 5 s (mọi lần thử trong lúc cắt bị từ chối) | Chromium | 10/10 | 10/10 | 5,85–6,32 s | lần 3, 5,60–6,05 s | 0 px | 87,6 – 93,5 % |
| Cắt thật 5 s (mọi lần thử trong lúc cắt bị từ chối) | Firefox | 10/10 | 10/10 | 5,55–6,01 s | lần 3, 5,51–5,96 s | 0 px | 31,1 – 44,8 % |
| Cắt thật 5 s (mọi lần thử trong lúc cắt bị từ chối) | WebKit | 10/10 | 10/10 | 5,66–6,10 s | lần 3, 5,55–6,01 s | 0 px | 24,9 – 37 % |
| Mạng treo 5 s (lần thử bị giữ) | Chromium | 10/10 | 10/10 | 5,47–6,23 s | không ghi | 0 px | 93,4 – 96,2 % |
| Mạng treo 5 s (lần thử bị giữ) | Firefox | 10/10 | 10/10 | 5,14–5,20 s | không ghi | 0 px | 53,1 – 67,7 % |
| Mạng treo 5 s (lần thử bị giữ) | WebKit | 10/10 | 10/10 | 5,13–5,20 s | không ghi | 0 px | 52,3 – 62,4 % |
| Cắt thật 3 s | Chromium | 10/10 | 10/10 | 3,39–4,07 s | lần 2, 3,15–3,59 s | 0 px | 88,5 – 97,7 % |
| Cắt thật 7 s | Chromium | 10/10 | 10/10 | 8,37–8,81 s | lần 4, 8,09–8,56 s | 0 px | 88 – 92,2 % |
| Cắt thật 9 s | Chromium | 10/10 | 0/10 | 21,73–23,30 s | lần 5, 21,46–23,09 s | 0 px | 88 – 92 % |

- "Cắt thật" là giả lập trong Playwright: mọi kết nối bị đóng và mọi lần thử trong lúc cắt bị từ chối ngay. Cách hỏng giống proxy của QA nhưng không phải proxy đó (mục 12.6). Mốc thời gian tính từ lúc cắt. Trước khi sửa, QA đo được 4/8 lượt resume, vào lại sau 9,8–11,8 s ở 7 lượt và 5,5 s ở 1 lượt.
- Cắt 9 s không resume là đúng thiết kế: lần thử cuối trong grace đã hỏng, lần kế ở sau grace 10 s, nhân vật được nạp lại từ DB. Tính theo lịch, cắt tới khoảng 7,9 s thì resume nếu bắt tay xong trong 1,5 s, 8,0–8,5 s tuỳ độ lệch ngẫu nhiên, quá 8,5 s thì không (PROTOCOL mục 1.4). Trên máy bận, từng đo bắt tay tới 3,6 s (A-387), nên cắt 6–8 s vẫn có thể không resume.
- **Biên còn lại:** ở loạt này lần vào lại chậm nhất của ca 5 s là 6,3 s, cách hạn 10 s khoảng 3,7 s. Trước khi tách các test này khỏi phần chạy song song, có lượt trên máy bận chỉ còn cách 0,53 s. Máy hoặc mạng rất chậm vẫn có thể lỡ grace.
- NT1-51 (b) đóng tab: 10/10 ở mỗi trình duyệt; WebKit đi đường dự phòng của A-350 ở 4/10 lượt, Chromium và Firefox 0/10 (chấp nhận theo D-56 (3)).

### 12.4 NT1-23: perf ×10

Lệnh: `pnpm test:perf`, 10 lượt liên tiếp, 24/12 10:58–12:04, máy rảnh, dựng hình bằng Intel UHD qua D3D11. **NT1-23 đạt 10/10.** Mọi test khác của project `perf` cũng đạt ở cả 10 lượt (14/14 test mỗi lượt).

| Lượt | Bắt đầu | CPU tb / max | rAF/s (trung vị) | (a) ngoài / số mẫu; p05 / p50 / p95 | (a) nếu còn công thức cũ, B / A | (b) A / B | (c) FPS thấp nhất A / B | (d) của mình A / người khác B; p95 B | Khựng chung ≥ 40 ms (lớn nhất) |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 10:59 | 34,3 / 92,2 % | 120 | 0 / 2413; 84,5 / 93,5 / 98,5 ms | 3 / 3 | 11,13 / 19,86 px | 58,9 / 59,0 | 33 / 31,94; 22,13 px | 0 |
| 2 | 11:05 | 36,6 / 99,9 % | 120 | 0 / 2417; 85,5 / 92,5 / 98,5 ms | 0 / 0 | 13,31 / 13,27 px | 57,9 / 58,1 | 11 / 21,76; 19,38 px | 1 (41,6 ms) |
| 3 | 11:12 | 37,5 / 83,1 % | 120 | 0 / 2416; 84,5 / 93,5 / 98,5 ms | 2 / 0 | 12,99 / 20,43 px | 57,5 / 57,6 | 22 / 30,29; 19,63 px | 3 (49,6 ms) |
| 4 | 11:18 | 38,1 / 100,0 % | 120 | 0 / 2423; 84,5 / 90,5 / 98,5 ms | 0 / 0 | 13,45 / 13,96 px | 59,1 / 59,5 | 11 / 21,54; 19,13 px | 0 |
| 5 | 11:25 | 36,0 / 92,6 % | 120 | 0 / 2413; 87,5 / 95,5 / 99,5 ms | 0 / 0 | 11,02 / 22,98 px | 59,5 / 59,5 | 22 / 30,89; 20,38 px | 0 |
| 6 | 11:32 | 35,0 / 78,3 % | 120 | 0 / 2421; 84,5 / 92,5 / 98,5 ms | 0 / 0 | 15,46 / 12,29 px | 57,8 / 58,5 | 22 / 21,78; 18,63 px | 1 (46,6 ms) |
| 7 | 11:38 | 36,5 / 99,5 % | 103 | 0 / 2418; 87,5 / 93,5 / 98,5 ms | 1 / 1 | 8,68 / 12,40 px | 100,1 / 100,3 | 22 / 30,25; 23,38 px | 0 |
| 8 | 11:45 | 36,3 / 90,0 % | 102 | 0 / 2415; 89,5 / 95,5 / 99,5 ms | 1 / 1 | 8,54 / 13,08 px | 100,5 / 99,8 | 22 / 31,24; 24,13 px | 0 |
| 9 | 11:51 | 36,5 / 82,9 % | 102 | 0 / 2416; 84,5 / 91,5 / 98,5 ms | 1 / 2 | 10,88 / 12,01 px | 99,2 / 97,7 | 11 / 21,82; 19,38 px | 0 |
| 10 | 11:58 | 41,2 / 100,0 % | 103 | 0 / 2408; 85,5 / 95,5 / 99,5 ms | 0 / 0 | 13,40 / 11,59 px | 98,4 / 96,5 | 22 / 31,17; 22,13 px | 0 |

Số đo bổ sung của A-354, chỉ để báo cáo:

| Lượt | Cạn dữ liệu A; B | Mẫu trễ âm A; B | Lệch lúc nhảy/rơi: A của mình / B nhìn người khác | Frame bị loại trong cửa sổ A; B | Đồng hồ vẽ nhảy A; B |
|---|---|---|---|---|---|
| 1 | 0; 0 | 0; 0 | 57,4 / 69,1 px | 0; 0 | 0; 0 |
| 2 | 0; 0 | 0; 0 | 39,1 / 64,6 px | 0; 0 | 0; 0 |
| 3 | 0; 0 | 0; 0 | 57,4 / 70,4 px | 0; 0 | 0; 0 |
| 4 | 0; 0 | 0; 0 | 40,3 / 58,0 px | 0; 0 | 0; 0 |
| 5 | 0; 0 | 0; 0 | 54,1 / 65,8 px | 0; 0 | 0; 0 |
| 6 | 0; 0 | 0; 0 | 52,8 / 56,3 px | 0; 0 | 0; 0 |
| 7 | 0; 0 | 0; 0 | 57,4 / 71,4 px | 0; 0 | 0; 0 |
| 8 | 0; 0 | 0; 0 | 57,4 / 72,3 px | 0; 0 | 0; 0 |
| 9 | 0; 0 | 0; 0 | 40,3 / 63,9 px | 0; 0 | 0; 0 |
| 10 | 0; 0 | 0; 0 | 57,4 / 74,3 px | 0; 0 | 0; 0 |

**Vế (a), đã sửa bằng D-54.** 0 mẫu ngoài khoảng trên 24 160 mẫu. Với công thức cũ, cùng dữ liệu này sẽ có 8 mẫu của B ngoài khoảng, rơi vào 5/10 lượt. Lưu ý khi đọc kết quả: đồng hồ vẽ tự giữ độ trễ trong 75–125 ms, nên vế (a) nay đạt do thiết kế chứ không còn là phép kiểm độc lập (A-303). Các vế (b), (c), (d) vẫn đo độc lập.

**Vế (c), chưa sửa.** Loạt này không có vi phạm, nhưng không có thay đổi mã nào nhắm vào vế (c), nên không thể nói lỗi đã hết.

- Ngày 23/12, 9 test NT1-23 trên cây đã có D-54 cho 7 đạt, 2 trượt (c), không tính 1 test chạy lúc 15:53 để kiểm bộ dò khi máy không rảnh, cũng đạt (`fix-round/perf-nt123-x9-2026-12-23.json`, A-389). Ở mỗi lần trượt, hai trang ngừng nhận khung hình cùng lúc, khoảng 1 giây và 0,23 giây, trong khi luồng chính của cả hai vẫn chạy và vẫn nhận tin từ server. QA gặp cùng dấu hiệu ở lượt 7.
- Vì vậy nguyên nhân nhiều khả năng là phần tạo khung hình dùng chung của Chromium trên máy này (Windows, GPU tích hợp Intel), không phải game. Chưa có trace GPU của Chromium để xác nhận.
- Loạt này có 5 lần khựng chung ngắn ở lượt 2, 3 và 6, dài nhất 49,6 ms, không đủ để trượt.
- **Điều kiện đo đổi giữa loạt.** Ở lượt 1–6 trình duyệt nhận 120 khung/giây, game vẽ cách một khung nên FPS khoảng 60, sát ngưỡng 55. Ở lượt 7–10 trình duyệt chỉ nhận 102–103 khung/giây, game vẽ mọi khung nên FPS khoảng 100 và chịu được lần khựng dài hơn nhiều. Đo ngay sau loạt, hai trang trống không có game cũng chỉ cho 101–105 khung/giây (trừ giây đầu), trong khi Windows vẫn báo 120 Hz (`fix-round/raf-probe-2026-12-24.txt`), nên đây là trạng thái của máy; nguyên nhân chưa rõ. Hiện tượng đổi giữa khoảng 60 và 100 FPS đã có ở loạt của QA và ở mục 6.3. Vế (c) từng trượt ở cả hai trạng thái.

**Vế (d), biên nhỏ.** Ở lượt 1, độ lệch của chính A chạm đúng 33 px, bằng ngưỡng (cổng chỉ tính khi vượt 33). Trước đó số này cao nhất là 22 px. Độ lệch này đi theo bậc 11 px mỗi tick khi chạy, nên 33 px ứng với 3 tick chưa được server xác nhận. Lượt 1 cũng là lượt có khoảng chờ tin từ server dài nhất: 115,5 ms ở A và 116,8 ms ở B, các lượt khác không quá 78,9 ms ở A và 80,1 ms ở B; bộ đo không ghi giờ của giá trị lớn nhất nên chưa nối chắc hai việc. D-54 không đổi cách tính vị trí của mình. Một lần chờ dài hơn nữa có thể làm vế (d) trượt.

Các ngưỡng thời gian khác trong cùng 10 lượt:

| Số đo | 10 lượt (nhỏ nhất–lớn nhất) | Ngưỡng | Trượt |
|---|---|---|---|
| NT1-15 preview cập nhật (chậm nhất 5 lần đổi) | 16,4–33,1 ms | ≤ 100 | 0/10 |
| NT1-29 kết nối thứ hai → kết nối cũ nhận kicked | 25,0–63,0 ms | ≤ 1000 | 0/10 |
| NT1-51 (b) đóng tab → người khác thấy biến mất | 4,0–52,0 ms | ≤ 1000 | 0/10 |
| D-26 "Về chọn nhân vật" → người khác thấy biến mất | 4,0–62,0 ms | ≤ 1000 | 0/10 |
| D-26 "Đăng xuất" → người khác thấy biến mất | 4,0–46,0 ms | ≤ 1000 | 0/10 |
| NT1-22 A thấy B (từ ack map:ready) | -8,0–44,0 ms | ≤ 1000 | 0/10 |
| NT1-22 B thấy A (từ ack map:ready) | 2,0–45,0 ms | ≤ 1000 | 0/10 |
| NT1-25 qua cổng → người ở map cũ thấy biến mất | 3,3–16,7 ms | ≤ 1000 | 0/10 |
| NT1-17 đỉnh nhảy, lệch so với 106,75 px (dự đoán) | 0,0–0,0 px | ≤ 2 | 0/10 |
| NT1-35 dừng sau khi mất focus | 0,0–0,0 ms | ≤ 200 | 0/10 |
| NT1-33 HUD đổi sau công cụ dev (trung vị 3 lần) | 27,2–67,6 ms | ≤ 500 | 0/10 |
| NT1-19 qua cổng lần đầu (map:enter → fade-in xong) | 656,9–735,5 ms | ≤ 2000 | 0/10 |
| NT1-19 qua cổng, 20 lượt (chậm nhất) | 672,3–763,4 ms | ≤ 2000 | 0/10 |
| P1-42 số lần sửa vị trí > 2 px (120 s) | 0,0–0,0 lần | ≤ 2 | 0/10 |
| NT1-30 đóng tab → người khác thấy biến mất | 3,0–49,0 ms | ≤ 1000 | 0/10 |

### 12.5 QA-P1-17: seed khi server đang chạy

24/12 12:08, trên `D:\nro` với server bản build đang chạy ở cổng 3000: `pnpm db:seed` mã 0, `pnpm bootstrap` mã 0, cả hai in "Prisma Client đã khớp … bỏ qua prisma generate"; server vẫn trả 200, số dòng DB dev không đổi (`fix-round/seed-while-running-2026-12-24.txt`). Ngày 23/12 đội dev cũng chạy với `pnpm dev` đang bật, như kịch bản của QA: cả hai lệnh mã 0 (`fix-round/seed-under-pnpm-dev-2026-12-23.txt`). Chưa chạy lại trên clone sạch.

**Tác dụng phụ còn lại:** hai lệnh này build lại `@dw/shared`, nên khi `pnpm dev` đang chạy, server tự khởi động lại (đo được 2 lần sau `pnpm db:seed`, 1 lần sau `pnpm bootstrap`) và người đang chơi bị ngắt kết nối. README đã ghi điều này.

### 12.6 Phần chưa chạy lại trên mã sau sửa

*(Cập nhật 26/12: danh sách này là tình trạng của đội dev ngày 24/12. QA đã kiểm cả năm mục trên `01ab1ed`, đều đạt (mục 12.8); riêng vế Docker tắt, QA dừng container còn Docker engine vẫn chạy.)*

- Tải NT1-37, NT1-38. Mã server không đổi, nhưng trình quan sát dùng client nên phần FPS và độ lệch của trình quan sát có thể khác. Số đang có là của `ed5806d` và `ba99c01`.
- Demo clone sạch và checklist ROADMAP 5.6.
- Vế `pnpm test:unit` trên clone sạch khi Docker tắt của NT1-05. Bằng chứng đang có là của lần nghiệm thu trước.
- Đo lại bằng công cụ cắt mạng của QA (`qa/tools/g1-cut.ps1`).
- Màn lỗi khi server liên tục trả `INTERNAL` nay hiện sớm hơn: khoảng 8–8,5 s từ lần kết nối đầu (trước là 15–20,5 s), do lịch thử mới dày hơn (A-386). Có unit test, chưa thử tay.

Hạn chế mới biết của đồng hồ vẽ, chưa sửa: khi server chạy liên tục quá khoảng 19,4 ngày (tick từ 2^25), sai số làm tròn làm đồng hồ bỏ đoạn hãm chậm dần trước khi dừng chờ dữ liệu. Trong mô phỏng có lúc chạm sàn, độ trễ nhỏ nhất (75 ms) và bước lớn nhất không đổi so với tick nhỏ; mất phần chuyển động chậm dần, và các bộ đếm chỉ để báo cáo của đồng hồ vẽ đếm thiếu (A-385). Mỗi lần khởi động lại server, tick đếm lại từ 0. Đề xuất sửa ở GĐ2 để mã được kiểm lần này không đổi.

### 12.7 Việc cần trưởng dự án và QA

*(Danh sách ngày 24/12; ghi chú "Cập nhật 26/12" là tình trạng mới. Việc còn chờ trưởng dự án ở cuối mục 12.8.)*

1. **QA:** kiểm lại NT1-23, NT1-30, QA-P1-17 trên commit của vòng sửa; cập nhật TC-P1-NET-01 của TEST_PLAN, ca này còn mô tả lịch nối lại cũ; TC-P1-NET-08 vẫn đúng nhưng nên ghi thêm lịch mới (A-386). *(Cập nhật 26/12: QA đã kiểm lại, đạt 51/51, và cập nhật TEST_PLAN lên bản 0.6.)*
2. **Trưởng dự án, NT1-23 vế (c):** D-54 yêu cầu 10/10 khi máy rảnh và loạt này đạt. Vì nguyên nhân khựng còn đó, lượt đo sau vẫn có thể trượt. Đội dev đề xuất chấp nhận kết quả này nếu QA cũng đo đạt, và nếu trượt lại thì cố định môi trường đo trước khi sửa game. *(Cập nhật 26/12: QA đo đạt 10/10. Việc tìm nguyên nhân đưa vào danh sách đề xuất của GĐ2, ROADMAP mục 3.2.)* Các cách khác:
   - Cho game vẽ mọi khung ở màn 120 Hz (đổi A-271, tốn GPU hơn). Chịu được lần khựng cỡ 0,2 giây, vẫn trượt khi đứng hình khoảng 1 giây như lượt 7 của QA.
   - Bỏ khung theo thời gian thay vì theo số khung. Lợi rất nhỏ, khoảng 0,5–1 khung mỗi lần khựng.
   - Ghi trace GPU của Chromium để xác nhận nguyên nhân.
3. **Trưởng dự án, NT1-05:** xác nhận cách xếp lịch mới của gate và cách tính lượt đỏ do WebKit chết lúc tạo trang: đội dev tính lại từ đầu sau lượt đỏ, rồi lấy 3 lượt xanh liên tiếp (mục 12.2). Người dùng máy có thể tự tắt dịch vụ Nahimic khi chạy gate để thử; đội dev không tự tắt. *(Cập nhật 26/12: cách tính lượt đỏ đã chốt ở D-57; QA đề nghị chấp nhận lịch gate mới, A-387.)*
4. **Còn mở từ trước:** Q-04 (mỹ thuật, logo, favicon); trưởng dự án nghe âm thanh khi chơi thử (D-56 (8)). QA đo khoảng lặng 1,9–2,0 s mỗi lần qua cổng, đúng thiết kế A-257.

### 12.8 Kết quả kiểm lại của QA (24–26/12/2026)

QA kiểm trên hai clone sạch của `01ab1ed` (mã như `b940872`, chỉ thêm tài liệu). Số đầy đủ ở [../qa/P1-ACCEPTANCE.md](../qa/P1-ACCEPTANCE.md) mục K1–K7; bảng này chỉ ghi số chính.

| Phần | Kết quả của QA | Lần QA kiểm trước (`ba99c01`) |
|---|---|---|
| NT1-30, cắt mạng 5 s qua proxy của QA (K1) | Đạt, 10/10 `resumed: true`; welcome sau 6,13–6,40 s; biên tới hết grace nhỏ nhất 3,6 s | 4/8 |
| Cắt 3 s, 7 s, 9 s (K1, ngoài tiêu chí) | 10/10; 10/10; 0/10. Mốc 9 s không resume là đúng thiết kế | — |
| NT1-23, loạt 10 lượt (K2) | Đạt, 10/10; (c) thấp nhất 57,4–59,6 FPS; (d) của mình ≤ 22 px, người khác ≤ 30,8 px | 8/10 |
| NT1-01, checklist 5.6, QA-P1-17 (K3) | Đạt; checklist 5/5; seed và bootstrap chạy được khi server đang chạy | NT1-01 đạt; QA-P1-17 còn lỗi |
| NT1-05, gate `pnpm test` (K4) | Đạt theo D-57: lượt 1, 2, 4 xanh, lượt 3 không tính | 3/3 xanh |
| NT1-38, 20 bot (K5) | Đạt; FPS thấp nhất 57,1 (ngưỡng 55); tick p50/p95/p99 1,42/4,84/6,13 ms | FPS thấp nhất 99,7 |
| NT1-37, 30 bot, mobile giả lập (K5) | Đạt; FPS thấp nhất 46,9 (ngưỡng 30); (d) người khác lớn nhất 32,4 px; tick 1,83/2,99/3,92 ms | FPS thấp nhất 84,9 |
| Nối lại khi server tắt, server chết 2 phút, màn lỗi `INTERNAL`, QA-P1-14, QA-P1-15 (K6) | Đạt cả; màn `INTERNAL` hiện sau 8,4 s | — |

**Lượt gate không tính (D-57).** Lượt 3, 26/12 09:20–09:54, 190 đạt, 7 bỏ qua, 1 hỏng. Đủ ba điều kiện:

1. Test hỏng duy nhất thuộc WebKit: `[webkit] settings.spec.ts:241`.
2. Lỗi ở bước tạo trang, trước thân test: `browserContext.newPage: Target page, context or browser has been closed`, sau 2 451 ms.
3. Hai file `*.network` trong trace đều rỗng.

Lượt 4 chạy bù nguyên cả gate, 10:43–11:16, xanh: 191 đạt, 7 bỏ qua, trong đó 61 test WebKit. Log và trace nằm ở thư mục làm việc của QA, ngoài repo (đường dẫn ở mục K4).

**Phần QA không chạy lại**, giữ kết quả trên `ba99c01` vì mã `apps/server/src` không đổi: NT1-02 từ thư mục trống, PostgreSQL chết rồi Ctrl+C (NT1-31), `pnpm seed:bots` khi server đang chạy (NT1-41), âm thanh khi qua cổng.

**Rủi ro còn lại (K7):**

- NT1-23 vế (c) có thể trượt lại: hai đội cộng lại trượt 2 trong 29 lượt trên mã đã có D-54. QA ước tính một loạt 10 lượt sạch chỉ có xác suất khoảng 49 %.
- WebKit trên máy này có thể làm gate đỏ lần nữa: 2 trong 8 lượt của hai đội.
- Biên mỏng khi có tải: (d) 32,4 trên ngưỡng 33 px ở 30 bot; 57,1 trên ngưỡng 55 FPS ở 20 bot.
- Vế (a) của NT1-23 luôn đạt theo cấu trúc sau D-54, không còn là phép kiểm độc lập. QA đề nghị thay ở GĐ2.
- Ở mốc cắt 7 s, một lượt có bắt tay phía server mất 3,3 s, chưa rõ nguyên nhân; lượt đó vẫn resume.

**Việc còn chờ trưởng dự án:**

1. Duyệt GĐ1.
2. Q-04 (mỹ thuật, logo, favicon) và nghe âm thanh khi chơi thử (D-56 (8)).
3. Cách xử lý nếu vế (c) của NT1-23 trượt lại do nguyên nhân ngoài game. QA đề nghị giữ ngưỡng, cố định máy đo và nhịp màn hình trước khi đo, không loại mẫu bằng tay.
4. Xác nhận lịch gate mới, các test mất mạng chạy riêng (A-387). QA đã xem và đề nghị chấp nhận; D-57 chỉ chốt cách tính lượt đỏ.

Các việc đề xuất cho GĐ2 ở [../ROADMAP.md](../ROADMAP.md) mục 3.2, chưa phải quyết định.
