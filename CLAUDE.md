# CLAUDE.md — Dragon World

Hướng dẫn bắt buộc cho Claude Code trong repo này. Chi tiết nằm ở `docs/`; khi có mâu thuẫn, [docs/DECISIONS.md](docs/DECISIONS.md) luôn đúng.

## Tổng quan

- Dragon World là MMORPG 2D side-scrolling **nguyên bản**, chạy trên trình duyệt (PC và điện thoại màn hình ngang).
- Ba chủng tộc: Nhân Tộc `HUMAN`, Linh Tộc `SPIRIT`, Huyết Tộc `BLOOD`.
- Client–server, **server authoritative**, game loop tick cố định 20 Hz; client prediction + reconciliation, nội suy 100 ms.
- Stack (ghim major, không tự nâng — nâng ở GĐ9): Node 22, pnpm 9.15, TypeScript 5.8; client React 19 + Vite 6 + Phaser 3.90 + zustand 5; server NestJS 11 + Socket.IO 4.8; PostgreSQL 16 + Prisma 6; Redis 7 (ioredis 5); zod 3; Vitest 3 + Playwright.

## Trạng thái hiện tại

- **Giai đoạn 0 (GĐ0, tài liệu) đã hoàn tất** và sửa theo báo cáo QA GĐ0; trưởng dự án đã cho bắt đầu GĐ1. Mã nguồn được thêm dần qua các mốc M1 → M5 ([docs/ROADMAP.md](docs/ROADMAP.md) mục 5).
- **M1 (nền móng, P1-01..P1-17) đã commit:** monorepo pnpm, `@dw/shared` (hằng số, protocol + zod, vật lý `stepPlayer`, parse/validate 2 map, tộc, luật tên, progression), server NestJS hạ tầng (config zod, Prisma + migration GĐ1 + seed, Redis, mail, log JSON, rate limit, `/health`), client khung Vite, `pnpm bootstrap`, máy quét bản quyền.
- **M2 (tài khoản và nhân vật, P1-18..P1-23, P1-25, P1-36..P1-39) đã commit:** auth REST (đăng ký, đăng nhập, refresh xoay vòng, đăng xuất, quên/đặt lại mật khẩu, khoá tạm), nhân vật REST, server-status, `pnpm seed:bots`; client có các màn Boot (kiểm phiên bản), Đăng nhập, Đăng ký, Quên/Đặt lại mật khẩu, Bảo trì, Chọn/Tạo nhân vật; art thủ tục nhân vật; Playwright `e2e/`.
- **M3 (world một người, P1-24, P1-26..P1-30, P1-32, P1-40..P1-42, P1-44, P1-47, P1-48) đã commit:** socket `/game` (handshake, vòng đời phiên, presence, chống lạm dụng, domain event), module `map`, `world` (game loop 20 Hz bù trôi, khu, AOI, snapshot, portal, hồi sinh, lưu vị trí), `movement` (D-35), `dev-tools`; client nạp Phaser (scenes, systems, runtime, audio sinh bằng code), dự đoán + reconcile, HUD, cửa sổ Thông tin nhân vật / Bản đồ thế giới, toast hệ thống, bàn phím và joystick ảo.
- **M4 (multiplayer, P1-31, P1-33, P1-34, P1-43, P1-45, P1-46, P1-49) đã commit:** module `chat` (chat bản đồ, cửa sổ trượt 5 tin/10 s, kênh system cho thông báo bảo trì), LINKDEAD/grace 10 s (D-26) và resume, autosave rải đều trong tick, tắt server êm (chặn kết nối mới, flush ≤ 10 s, `kicked SERVER_SHUTDOWN`, chốt 15 s); client nội suy người chơi khác (pool view, số đo D-01 ở `__DW_DEBUG__.smoothness`), khung chat, cửa sổ Cài đặt (âm lượng, hiện tên, chế độ điều khiển, Về chọn nhân vật, Đăng xuất), lớp phủ mất kết nối, hộp thoại bị ngắt; gate E2E tách khỏi đo hiệu năng (`pnpm test:perf`, A-349) và chạy cả Chromium, Firefox, WebKit (A-350). Các sai lệch tạm của M3 đã đóng ([docs/ROADMAP.md](docs/ROADMAP.md) mục 5.4). Q-18..Q-21 đã được trả lời bằng D-49..D-52.
- **M5 (hoàn thiện + test, P1-35, P1-50..P1-55) đã commit; nghiệm thu GĐ1 đã chạy, báo cáo ở [docs/reports/PHASE-1-DEV-REPORT.md](docs/reports/PHASE-1-DEV-REPORT.md) (kết luận lần đầu 18/12: chưa sẵn sàng, 50/51; QA 23/12: 49/51; QA kiểm lại 26/12 sau vòng sửa: đạt 51/51, mục 12.8 của báo cáo).** Metrics dev + `GET /api/dev/metrics` (P1-35), `pnpm scan:bundle` và `e2e/debug-contract.spec.ts` (P1-50), thêm integration/e2e cho các NT1 còn thiếu (`full-flow`, `physics-parity`, `input-abuse`, `snapshot-rate`, `dev-metrics`...), bot tải `pnpm bots` (P1-53), README "Hướng dẫn chạy GĐ1" (P1-54); sửa QA-P1-14, QA-P1-15; áp dụng D-49..D-52. Demo clone sạch tìm ra lỗi `pnpm seed:bots` khi server đang chạy, đã sửa (A-384).
- **Vòng sửa sau báo cáo GĐ1 (D-53..D-56; Q-22, Q-23 đã trả lời bằng D-53, D-54) đã commit; QA kiểm lại trên `01ab1ed` ngày 26/12 đạt 51/51 (`docs/qa/P1-ACCEPTANCE.md` mục K1–K7); GĐ1 chờ trưởng dự án duyệt, chưa bắt đầu GĐ2.** Đồng hồ vẽ `RenderClock` làm mượt `renderTick` (D-54, [docs/PROTOCOL.md](docs/PROTOCOL.md) mục 7.4, A-385); lịch tự nối lại theo mốc 1; 3; 5,5; 8 s với hạn mở engine 3 s (D-55, PROTOCOL mục 1.4, A-386) và ca e2e cắt mạng thật (QA-P1-16, A-387); `pnpm db:seed`, `pnpm bootstrap` chạy được khi server đang chạy nếu Prisma Client đã khớp schema (QA-P1-17, A-388); bản ghi chi tiết vi phạm NT1-23 (QA-P1-18, A-389); package gốc đổi tên `@dw/workspace` và các việc nhỏ của D-56. Số đo của hai đội ở [báo cáo](docs/reports/PHASE-1-DEV-REPORT.md) mục 12. Lượt gate đỏ do WebKit chết lúc tạo trang tính theo D-57 (đủ ba điều kiện thì không tính, chạy bù nguyên gate, ghi vào báo cáo; giữ `retries: 0`). Còn mở: NT1-23 vế (c) chưa có sửa mã, nghi do Chromium và GPU của máy đo; trưởng dự án xác nhận lịch gate mới (A-387, QA đề nghị chấp nhận); Q-04. Việc đề xuất mang sang GĐ2: [docs/ROADMAP.md](docs/ROADMAP.md) mục 3.2.
- Thư mục và lệnh bên dưới: phần chưa có ghi rõ mốc sẽ có; khi một lệnh đã có thật, cập nhật file này trong cùng commit.
- GĐ1 = nền móng + auth + nhân vật + world + di chuyển multiplayer. Phạm vi và tiêu chí nghiệm thu: [docs/ROADMAP.md](docs/ROADMAP.md).

## Cấu trúc thư mục (đích GĐ1; M1 đã có `packages/shared`, `apps/server/src/infra` + `common` + module `health`, khung `apps/client`, `tools/`; M2 thêm module `auth`, `account`, `character`, `server-status`, client `app`, `net`, `state`, `ui`, `features/auth`, `features/character`, `game/assets`, và `e2e/`; M3 thêm module `map`, `world`, `movement`, `session`, `dev-tools` và `apps/server/src/game-modules.ts`, client `game/` (`bridge`, `runtime`, `scenes`, `systems`, `entities`, `audio`, `debug`), `input/`, `features/hud`, `features/world-map`, `features/system-notice`; M4 thêm module `chat`, `apps/server/src/shutdown-watchdog.ts`, client `features/chat`, `features/settings`, `state/chat-store.ts`, `net/chat-ack.ts`, `app/key-commands.ts`, `game/runtime/remote-presenter.ts`, `game/systems/interpolation-system.ts`, `game/entities/entity-registry.ts`, `playwright.perf.config.ts`; M5 thêm `tools/load-bot` (package `@dw/load-bot`, `pnpm bots`), `tools/bundle-scan` (`pnpm scan:bundle`), `modules/dev-tools/dev-metrics.controller.ts`, `modules/world/metrics-totals.ts` + `traffic-meter.ts`, `modules/session/shutdown-outcome.ts` (D-52), `packages/shared/src/protocol/wire-bytes.ts` + `dev-metrics-*.ts`, client `features/chat/chat-focus.ts`, `game/runtime/smoothness-extras.ts`, e2e `full-flow`, `physics-parity`, `debug-contract` và helper `e2e/support/onboarding.ts`, `portal.ts`, `physics-bundle.ts`, `playwright.gate.config.ts` (A-383); vòng sửa GĐ1 thêm client `net/render-clock.ts` (D-54) và helper test `net/testing/render-clock-harness.ts`, `net/testing/backoff-sim.ts`, `game/runtime/testing/fake-game-clock.ts`, `game/systems/testing/fake-render-clock.ts`; client `game/runtime/violation-log.ts`, `frame-timeline.ts`, `game/debug/debug-violation-types.ts` (A-389); e2e `network-cut` (NT1-30 cắt mạng thật, QA-P1-16) và helper `e2e/support/ws-refuse.ts`, `cut-outcome.ts`, `reconnect-round.ts` (A-387), `long-tasks.ts`, `stall-report.ts`, `stall-window.ts`, `stall-samplers.ts`, `stall-lines.ts` (A-389); `tools/prisma-generate` (bước generate của `pnpm db:seed`, A-388))

```text
apps/
  client/            @dw/client — React + Vite + Phaser
    src/app/         shell, router màn hình (Boot → Login → CharacterSelect → Game)
    src/net/         api-client, game-socket, clock-sync
    src/state/       zustand stores
    src/features/    UI React theo module: auth, character, hud, chat, world-map, settings, system-notice
    src/ui/          thành phần UI dùng chung: nút, ô nhập, khung, modal
    src/game/        Phaser: runtime, scenes, systems, entities, audio, debug (chỉ dev), assets/procedural, bridge — KHÔNG import React hay i18n/
    src/input/       input-state, bàn phím, touch-controls/ (joystick ảo, nút nhảy) — của game/ chỉ dùng game/bridge/
    src/i18n/vi.ts   toàn bộ chuỗi UI tiếng Việt
  server/            @dw/server — NestJS
    prisma/          schema.prisma, migrations/, seed.ts
    src/infra/       config (zod env), prisma, redis, mail, logger
    src/game-modules.ts  module game (map, movement, world, session; dev-tools khi DEV_TOOLS) do app.factory.ts nạp
    src/common/      guards, ZodValidationPipe, filters, rate-limit
    src/modules/     auth, account, character, world, map, movement, chat, session, server-status, audit, health, dev-tools (chỉ dev, D-16/D-19)
  admin/             @dw/admin — GĐ8, chưa tạo
packages/shared/     @dw/shared — TS thuần, không phụ thuộc Phaser/NestJS/DOM
  src/               constants, protocol, physics, map, race, config (progression.ts, D-37), character
  content/maps/      dawn_village.tmj, windy_meadow.tmj (Tiled JSON)
  content/seed/      JSON seed template (GĐ2+)
e2e/                 Playwright
tools/               bootstrap/ (`pnpm bootstrap`), load-bot/ (package `@dw/load-bot`, `pnpm bots`, M5), copyright-scan/, bundle-scan/ (`pnpm scan:bundle`, M5), script tiện ích
qa/                  package của QA — KHÔNG ĐỤNG VÀO (D-21)
docs/                tài liệu; docs/qa/ thuộc QA — KHÔNG ĐỤNG VÀO
```

## Lệnh

Khởi động lần đầu, đúng thứ tự (D-03, D-33):

```powershell
docker compose up -d   # postgres:16-alpine, redis:7-alpine, mailpit (UI http://localhost:8025)
pnpm install
pnpm bootstrap         # tạo apps/server/.env từ .env.example nếu chưa có, migrate, seed
pnpm dev               # shared watch + server :3000 + client :5173
```

Test (D-04):

| Lệnh | Nội dung | Cần Docker |
|---|---|---|
| `pnpm test:unit` | Vitest unit | Không |
| `pnpm test:e2e` | Gate hành vi (NT1-05): Vitest integration của server (DB `dragonworld_test`, Redis DB 1; build server trước vì `persistence-process.int-spec.ts` chạy `dist/main.js`, A-301) + Playwright `e2e/` trên Chromium, Firefox, WebKit (`playwright.gate.config.ts`: mặc định 2 worker; các test NT1-30 mất mạng chạy riêng 1 worker ở project `chromium-net` rồi `firefox-net` sau Chromium, Firefox (A-387); project `webkit` 1 worker và chạy sau cùng theo A-383; `retries: 0`; lần đầu tự cài trình duyệt, tự bật server :3001 và client :5180 bằng `webServer`). Ngưỡng thời gian trong gate chỉ là giới hạn chống treo (A-349) | Có |
| `pnpm test:perf` | Đo hiệu năng E2E khi máy rảnh (không thay gate): project `perf` (Chromium bản đầy đủ chạy headless mới, dựng hình bằng GPU, A-353; 1 worker) chạy test `@sla` với đúng ngưỡng của tài liệu và test `@perf` (dự đoán 2 phút P1-42, D-01 NT1-23); cuối lượt in bảng số đo kèm % CPU và ghi `test-results/perf-summary.json` (kể cả mục `data`: dữ liệu chỉ để báo cáo như `smoothness.extras` của NT1-23) cho báo cáo nghiệm thu (ROADMAP mục 6, A-349) | Có |
| `pnpm test` | Chạy cả hai | Có |

Chỉ phần Playwright, không cài trình duyệt: `pnpm test:playwright` (`playwright.config.ts`: ba trình duyệt chạy cùng lúc, nhận bộ lọc file; một trình duyệt: thêm `--project=chromium`, `--project=firefox` hoặc `--project=webkit`; lượt cả bộ theo đúng thứ tự của gate: thêm `--config playwright.gate.config.ts`, không dùng cho vài spec vì Chromium và Firefox luôn chạy đủ, A-383). Chạy trên Edge/Chrome có sẵn mà không tải gì (A-176): `$env:DW_E2E_CHANNEL='msedge'; pnpm test:playwright --project=chromium` (biến này cũng áp dụng cho project `perf`, nhưng `pnpm test:perf` vẫn gọi `playwright install chromium` trước). Gate mặc định 2 worker (WebKit 1 worker, ở gate chạy sau cùng, A-383) và chịu được máy bận; không chạy Vitest (kể cả `pnpm test:unit`) song song với Playwright (QA-P1-12). Cổng e2e đổi bằng `DW_E2E_SERVER_PORT` và `CLIENT_PORT` (A-191). Phạm vi trình duyệt: mọi spec chạy cả ba trình duyệt, trừ ngoại lệ có lý do kỹ thuật ở A-350 (`e2e/mobile-touch-cdp.spec.ts` chỉ Chromium; WebKit của Playwright trên Windows bỏ phần cần Web Audio; khi đóng tab, Firefox/WebKit chấp nhận đường dự phòng LINKDEAD nếu trình duyệt dỡ trang mà gói `41/game` không tới server, Chromium luôn đòi gỡ ngay). Tag `@sla`: test có phần đo, chạy ở gate (giới hạn chống treo) và ở `pnpm test:perf` (ngưỡng SLA); tag `@perf`: chỉ chạy ở `pnpm test:perf`. Ca "10/10 lần" (NT1-30, NT1-31, NT1-51), tuỳ chọn: `$env:DW_REPEAT='10'` trước `pnpm test:playwright` hoặc `pnpm test:e2e` (NT1-30 gồm `e2e/reconnect.spec.ts` "mạng treo" và `e2e/network-cut.spec.ts` cắt mạng thật). Ma trận độ dài cắt NT1-30, tuỳ chọn, không thuộc gate: `$env:DW_CUT_MATRIX='3000,5000,7000,9000'; pnpm test:playwright --project=chromium e2e/network-cut.spec.ts --grep "ma trận" --workers=1` (kết quả mong đợi ở [docs/PROTOCOL.md](docs/PROTOCOL.md) mục 1.4, A-387; xong thì `Remove-Item Env:DW_CUT_MATRIX`). Ca NT1-27 ghi frame 60 s theo QA MP-18, tuỳ chọn: `$env:DW_SNAPSHOT_RECORD_S='60'` trước lệnh integration (mặc định 12 s, giới hạn 10–120). Unit của một package: `pnpm --filter @dw/client test:unit` (tương tự `@dw/server`, `@dw/shared`, `@dw/load-bot`).

Khác (có từ M1): `pnpm build`, `pnpm typecheck` (cả `e2e/tsconfig.json`), `pnpm lint` (gồm `pnpm lint:copyright`, D-22), `pnpm format` (`pnpm format:check` chỉ kiểm), `pnpm db:migrate`, `pnpm db:seed`, `pnpm db:reset` (phá dữ liệu: chỉ chạy khi người dùng yêu cầu); log server dễ đọc khi dev: `pnpm --filter @dw/server start:pretty` (log gốc luôn là JSON). Có từ M2: `pnpm seed:bots` (P1-25; tài khoản `bot001`…, mật khẩu từ `SEED_BOT_PASSWORD`, D-20, D-46; chạy lại không nhân đôi). Có từ M3: công cụ dev `POST /api/dev/characters/:id/stats` (chỉ khi `NODE_ENV=development` và `DEV_TOOLS=true`, D-16); ở development server ghi dòng log `metrics` (`tickHz`, `tickMs` p50/p95/p99) mỗi `METRICS_LOG_INTERVAL_MS` (A-207). Có từ M5: `GET /api/dev/metrics` (P1-35; chỉ khi `NODE_ENV=development` và `DEV_TOOLS=true`, không cần Bearer; `?clients=1` thêm byte từng socket; trường ở [docs/PROTOCOL.md](docs/PROTOCOL.md) mục 10.5); dòng log `metrics` ở development có thêm `bytesSent`/`bytesRecv`, `inputQueueDepthP95`, `inputQueueDropped`, `snapshotsSkipped`. `pnpm scan:bundle` (P1-50; NT1-40, NT1-46): `vite build` bản production của client vào `apps/client/dist` (như `pnpm build`, bước này xoá cả `apps/client/dist/e2e` nên không chạy cùng lúc với Playwright) rồi quét `apps/client/dist` trừ `dist/e2e`; lỗi khi có chuỗi `__DW_DEBUG__`, chunk `dw-debug`, source map, hoặc giá trị của `JWT_ACCESS_SECRET`, `REFRESH_TOKEN_SECRET`, `SEED_ADMIN_PASSWORD`, `SEED_BOT_PASSWORD`; chỉ in tên biến và nguồn, không in giá trị; báo cáo `test-results/bundle-scan.json` (Playwright xoá `test-results/` khi bắt đầu lượt chạy: lấy báo cáo trước); mã thoát 0 sạch, 1 có phát hiện hoặc bước `vite build` lỗi (khi đó output không có dòng `Quét bundle`), 2 lỗi của công cụ quét (thiếu bản build chỉ khi chạy thẳng `node tools/bundle-scan/index.mjs`). Bot tải (P1-53, A-376..A-382): `pnpm bots --count 20 --map dawn_village --duration 300 --spread 600` (lệnh nghiệm thu NT1-38, trình quan sát desktop mặc định) và `pnpm bots --count 30 --map dawn_village --duration 300 --spread 600 --observer mobile` (NT1-37; trước đó, ở terminal chạy `pnpm bots`: `$env:SEED_BOT_COUNT='30'; pnpm seed:bots`). Server phải chạy với `DEV_TOOLS=true` và `RL_LOGIN_PER_10MIN_PER_IP=1000`; hơn khoảng 58 bot thì thêm `RL_SOCKET_CONNECT_PER_MIN_PER_IP` ≥ N + 2 (mặc định 60 kết nối socket mỗi 60 s mỗi IP, mỗi lượt mở N + 1), và lượt dừng sớm thì chờ 60 s rồi mới chạy lại; env của tiến trình thắng `.env`, nên trong terminal riêng: `$env:DEV_TOOLS='true'; $env:RL_LOGIN_PER_10MIN_PER_IP='1000'; pnpm dev`. Chạy xong đóng cả hai terminal (hoặc `Remove-Item Env:DEV_TOOLS, Env:RL_LOGIN_PER_10MIN_PER_IP, Env:RL_SOCKET_CONNECT_PER_MIN_PER_IP -ErrorAction SilentlyContinue` ở terminal chạy `pnpm dev`, `Remove-Item Env:SEED_BOT_COUNT -ErrorAction SilentlyContinue` ở terminal chạy `pnpm bots`) rồi chạy lại `pnpm dev`; các lần đăng nhập vừa rồi còn được tính vào giới hạn theo IP thêm 10 phút. Tuỳ chọn: `--observer desktop|mobile|none`, `--cpu-throttle`, `--seed`, `--warmup`, `--ramp-ms`, `--poll-ms`, `--chat-every`, `--server`, `--client`, `--out`, `--headed` (`pnpm bots --help`). Kết quả JSON `dw-load-report/1` ở `load-results/` (đã gitignore); mã thoát 0 không tiêu chí nào trượt (tiêu chí `incomplete` "CHƯA ĐỦ SỐ ĐO" cũng thoát 0; chỉ tính đạt khi `verdict.criteria['NT1-38'].status` hoặc `['NT1-37']` là `pass`), 1 có ngưỡng trượt, 2 lỗi chuẩn bị, 130 Ctrl+C (dưới `pnpm bots` trên Windows dấu nhắc về ngay với mã của pnpm: chờ dòng `File JSON:` rồi mới đóng terminal; muốn thấy mã 130 thì chạy thẳng `cd tools/load-bot; node --import tsx src/main.ts <tham số>`). Chưa có: `pnpm db:backup` (từ GĐ3).
Bảo trì GĐ1: đặt `MAINTENANCE_MODE=true` rồi restart server (D-14, D-31); không có CLI bảo trì.
Tắt server êm khi dev (NT1-31, A-299): `pnpm build` một lần rồi `cd apps/server; node --enable-source-maps dist/main.js` trong terminal riêng, nhấn Ctrl+C → log `shutdown.complete`, mã thoát 0 (mã 1 nếu còn nhân vật chưa lưu được, ví dụ PostgreSQL chết, D-52). `pnpm dev` + Ctrl+C tương đương sập (concurrently `-k`, `node --watch-path`). Server ghi log `server.listening { port, pid }`; PID đó dùng cho `taskkill /F /PID` khi cần thử sập.

## Quy ước code

- TypeScript `strict` + `noUncheckedIndexedAccess` + `exactOptionalPropertyTypes`. **Không `any`**: dùng `unknown` + zod. Không `@ts-ignore`.
- Đặt tên: file kebab-case (`movement.service.ts`); class/type/interface PascalCase; hằng UPPER_SNAKE_CASE; biến/hàm camelCase; identifier tiếng Anh. Event Socket.IO dạng `domain:action`; ngoại lệ có chủ đích: `kicked` và `error` (D-08, D-10). Prisma model PascalCase, bảng snake_case số nhiều (`@@map`), cột snake_case (`@map`).
- Kích thước file: mục tiêu ≤ 300 dòng, giới hạn cứng 400 dòng (trừ file dữ liệu hoặc sinh tự động). Mỗi file một trách nhiệm; không gom nhiều hệ thống vào một file.
- Ranh giới module: `packages/shared` không phụ thuộc Phaser/NestJS/DOM; `apps/client/src/game` không import React (giao tiếp qua `game/bridge/game-events.ts`); server chia module NestJS trong `src/modules/<tên>/`.
- Chuỗi UI chỉ đi qua `apps/client/src/i18n/vi.ts`; server trả mã lỗi, client dịch (ngoại lệ: `chat:message.text` và `system:notice.text` hiển thị nguyên văn, [docs/PROTOCOL.md](docs/PROTOCOL.md) mục 5.14); không vẽ chữ vào texture.
- Cấu hình: mọi thông số đọc từ biến môi trường có mặc định dev, parse bằng zod ở `apps/server/src/infra/config` (D-17). Hằng vật lý và tick là hằng trong `@dw/shared`, không qua env. Frontend chỉ có biến `VITE_*` công khai, không có secret.
- Test đặt cạnh code: `*.spec.ts` (unit), `test/*.int-spec.ts` (integration). Phần tử UI quan trọng có `data-testid` kebab-case `<màn-hình>-<phần-tử>`; ở dev có `window.__DW_DEBUG__` (D-18).
- Không có nút giả: không hiển thị phần tử của tính năng chưa có logic, kể cả dạng disabled hay "sắp ra mắt" (D-07).
- Commit theo Conventional Commits: `feat(server): ...`, `fix(client): ...`, `docs: ...`.

## Nguyên tắc server authoritative

- **Không bao giờ tin vị trí, vận tốc, map hay room từ client.** Client chỉ gửi `move:input` dạng `[seq, buttons]`; server không có event nào cho client đặt toạ độ/map/room; portal do server tự phát hiện.
- **Không bao giờ nhận sát thương, HP, KI, EXP, vàng, đá quý, chỉ số hay kết quả thao tác vật phẩm từ client.** Client gửi ý định, server tính và trả kết quả.
- Vật lý chỉ nằm ở `packages/shared/src/physics` (`stepPlayer`): deterministic (không `Math.random`, không `Date`, không Phaser), dùng chung cho dự đoán ở client và mô phỏng ở server.
- Mọi payload client → server phải validate bằng zod schema trong `@dw/shared` (`protocol/schemas.ts`); sai thì bỏ qua và tính vi phạm; có rate limit; payload ≤ 1 KB (D-08).
- Vật phẩm và tiền tệ (từ GĐ3): ghi DB trong `prisma.$transaction` **trước**, rồi mới cập nhật RAM; optimistic lock bằng cột `version`; `requestId` idempotent; trừ tiền bằng update có điều kiện; ghi ledger. Chi tiết: [docs/DATABASE.md](docs/DATABASE.md).
- Snapshot và spawn chỉ chứa trường công khai (D-32).

## Bản quyền và asset

- Game nguyên bản. Không dùng tên, nhân vật, chủng tộc, bản đồ, vật phẩm, kỹ năng, câu thoại, hình ảnh, âm thanh, logo hay giao diện của game/thương hiệu khác.
- Danh sách từ cấm **chỉ** nằm ở [docs/LEGAL.md](docs/LEGAL.md) (D-22). Đọc nó trước khi đặt tên bất cứ thứ gì. Không chép các từ đó vào file khác, code, comment, dữ liệu seed hay commit message, kể cả để nói "không dùng". Ngoại lệ duy nhất: bản base64 của Danh sách A trong `packages/shared/src/character/reserved-names.ts` theo D-42 và [docs/LEGAL.md](docs/LEGAL.md) mục 5 (chỉ dạng base64, có unit test đối chiếu với LEGAL mục 2).
- Package dùng scope `@dw/*`; không dùng chữ viết tắt trùng tên thư mục repo trong code, tên package, DB, container hay chữ hiển thị (D-23).
- Asset (ảnh, tileset, font, âm thanh, map) chỉ được tự tạo hoặc dùng giấy phép thuộc danh sách ở [docs/ASSETS.md](docs/ASSETS.md) mục 1.1 (trường hợp khác cần trưởng dự án duyệt theo mục 1.2), và phải đăng ký ở [docs/ASSETS.md](docs/ASSETS.md) trong cùng commit. Đó là nơi duy nhất ghi nguồn gốc và giấy phép (D-25).
- Trước khi commit: chạy `pnpm lint:copyright` (có từ GĐ1); ở GĐ0 tự quét theo đúng cách so khớp ở [docs/LEGAL.md](docs/LEGAL.md) mục 2 và 5: chuẩn hoá NFD, bỏ dấu (kể cả đ thành d), không phân biệt hoa thường, bỏ gạch ngang, gạch dưới, dấu chấm và khoảng trắng (kể cả xuống dòng), rồi tìm chuỗi con trong toàn văn. Hai từ vô hại ghép lại vẫn có thể thành từ cấm: tuân quy tắc chuỗi con ở LEGAL.md mục 5 (cột tên chuẩn hoá dùng hậu tố `Normalized`).

## QA

- `qa/` và `docs/qa/` thuộc QA (D-21): **không tạo, sửa, xoá hay commit** gì ở đó. Được đọc `docs/qa/TEST_PLAN.md`.
- `pnpm-workspace.yaml` (tạo ở GĐ1) gồm `apps/*`, `packages/*`, `tools/load-bot` (từ M5), `qa`.

## Quy tắc làm việc

- Chỉ làm việc bên trong repo này.
- Commit theo Conventional Commits; **không push** khi chưa được yêu cầu.
- Làm theo giai đoạn; **dừng ở cuối mỗi giai đoạn** để trưởng dự án duyệt, không tự bắt đầu giai đoạn sau.
- Quyết định đã chốt nằm ở [docs/DECISIONS.md](docs/DECISIONS.md) (D-01..D-57). Chỉ trưởng dự án tạo D-xx mới. DECISIONS chỉ được sửa tại chỗ khi đổi câu chữ mà không đổi nghĩa; đổi nghĩa thì cần D-xx mới.
- Yêu cầu chưa rõ: đưa ra giả định hợp lý và ghi vào [docs/ASSUMPTIONS.md](docs/ASSUMPTIONS.md), không tự tạo hệ thống mâu thuẫn.
- Hoàn thành nghĩa là có giao diện, logic, kết nối backend, lưu dữ liệu, xử lý lỗi, xử lý mất kết nối, test và chơi thử được.
- Đổi hằng số, tên event hay bảng DB thì sửa tài liệu tương ứng trong cùng commit.
- Line ending LF (D-24). Máy dev là Windows 11 + Docker Desktop: script phải chạy được trên PowerShell.

## Tài liệu

| Tài liệu | Nội dung |
|---|---|
| [docs/MASTER_SPEC.md](docs/MASTER_SPEC.md) | Đặc tả tổng của game |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Kiến trúc, module, game loop, netcode, AOI, reconnect, scale |
| [docs/DATABASE.md](docs/DATABASE.md) | Prisma schema toàn game, chống nhân đôi vật phẩm |
| [docs/PROTOCOL.md](docs/PROTOCOL.md) | Giao thức Socket.IO và REST |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Lộ trình giai đoạn, tiêu chí nghiệm thu |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Quyết định đã chốt (D-01..D-57) |
| [docs/ASSUMPTIONS.md](docs/ASSUMPTIONS.md) | Giả định và câu hỏi mở |
| [docs/ASSETS.md](docs/ASSETS.md) | Nguồn gốc, giấy phép asset và hướng dẫn mỹ thuật |
| [docs/LEGAL.md](docs/LEGAL.md) | Quy tắc bản quyền và danh sách từ cấm |
