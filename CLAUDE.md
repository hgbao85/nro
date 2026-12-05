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
- **M3 (world một người, P1-24, P1-26..P1-30, P1-32, P1-40..P1-42, P1-44, P1-47, P1-48) đã commit:** socket `/game` (handshake, vòng đời phiên, presence, chống lạm dụng, domain event), module `map`, `world` (game loop 20 Hz bù trôi, khu, AOI, snapshot, portal, hồi sinh, lưu vị trí), `movement` (D-35), `dev-tools`; client nạp Phaser (scenes, systems, runtime, audio sinh bằng code), dự đoán + reconcile, HUD, cửa sổ Thông tin nhân vật / Bản đồ thế giới, toast hệ thống, bàn phím và joystick ảo. Tạm lệch tới M4: chưa có LINKDEAD, chat, nút thoát trong game (SD-1..SD-4 trong báo cáo M3).
- Thư mục và lệnh bên dưới: phần chưa có ghi rõ mốc sẽ có; khi một lệnh đã có thật, cập nhật file này trong cùng commit.
- GĐ1 = nền móng + auth + nhân vật + world + di chuyển multiplayer. Phạm vi và tiêu chí nghiệm thu: [docs/ROADMAP.md](docs/ROADMAP.md).

## Cấu trúc thư mục (đích GĐ1; M1 đã có `packages/shared`, `apps/server/src/infra` + `common` + module `health`, khung `apps/client`, `tools/`; M2 thêm module `auth`, `account`, `character`, `server-status`, client `app`, `net`, `state`, `ui`, `features/auth`, `features/character`, `game/assets`, và `e2e/`; M3 thêm module `map`, `world`, `movement`, `session`, `dev-tools` và `apps/server/src/game-modules.ts`, client `game/` (`bridge`, `runtime`, `scenes`, `systems`, `entities`, `audio`, `debug`), `input/`, `features/hud`, `features/world-map`, `features/system-notice`)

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
tools/               bootstrap/ (`pnpm bootstrap`), load-bot/, copyright-scan/, script tiện ích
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
| `pnpm test:e2e` | Vitest integration của server (DB `dragonworld_test`, Redis DB 1) + Playwright `e2e/` (lần đầu tự cài Chromium/Firefox/WebKit, tự bật server :3001 và client :5180 bằng `webServer`) | Có |
| `pnpm test` | Chạy cả hai | Có |

Chỉ Playwright, không cài trình duyệt: `pnpm test:playwright`. Chạy trên Edge/Chrome có sẵn mà không tải gì (A-176): `$env:DW_E2E_CHANNEL='msedge'; pnpm test:playwright --project=chromium`. Máy đang bận thì thêm `--workers=2`; cổng e2e đổi bằng `DW_E2E_SERVER_PORT` và `CLIENT_PORT` (A-191). Spec 2 phút `e2e/world-prediction.spec.ts` và các spec có ngưỡng thời gian (`world-hud`, `world-portal`, `world-controls`) cần máy rảnh; chạy riêng khi cần: `pnpm test:playwright --project=chromium --workers=1 e2e/world-prediction.spec.ts`. Unit của một package: `pnpm --filter @dw/client test:unit` (tương tự `@dw/server`, `@dw/shared`).

Khác (có từ M1): `pnpm build`, `pnpm typecheck` (cả `e2e/tsconfig.json`), `pnpm lint` (gồm `pnpm lint:copyright`, D-22), `pnpm format` (`pnpm format:check` chỉ kiểm), `pnpm db:migrate`, `pnpm db:seed`, `pnpm db:reset` (phá dữ liệu: chỉ chạy khi người dùng yêu cầu); log server dễ đọc khi dev: `pnpm --filter @dw/server start:pretty` (log gốc luôn là JSON). Có từ M2: `pnpm seed:bots` (P1-25; tài khoản `bot001`…, mật khẩu từ `SEED_BOT_PASSWORD`, D-20, D-46; chạy lại không nhân đôi). Có từ M3: công cụ dev `POST /api/dev/characters/:id/stats` (chỉ khi `NODE_ENV=development` và `DEV_TOOLS=true`, D-16); ở development server ghi dòng log `metrics` (`tickHz`, `tickMs` p50/p95/p99) mỗi `METRICS_LOG_INTERVAL_MS` (A-207). Chưa có: `pnpm db:backup` (từ GĐ3), `pnpm bots --count 20 --map dawn_village --duration 300 --spread 600` (M5, P1-53; lệnh nghiệm thu NT1-38; lần chạy tải đặt `RL_LOGIN_PER_10MIN_PER_IP=1000` trong `.env`; hơn 20 bot thì tăng `SEED_BOT_COUNT` rồi chạy lại `pnpm seed:bots`).
Bảo trì GĐ1: đặt `MAINTENANCE_MODE=true` rồi restart server (D-14, D-31); không có CLI bảo trì.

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
- `pnpm-workspace.yaml` (tạo ở GĐ1) gồm `apps/*`, `packages/*`, `qa`.

## Quy tắc làm việc

- Chỉ làm việc bên trong repo này.
- Commit theo Conventional Commits; **không push** khi chưa được yêu cầu.
- Làm theo giai đoạn; **dừng ở cuối mỗi giai đoạn** để trưởng dự án duyệt, không tự bắt đầu giai đoạn sau.
- Quyết định đã chốt nằm ở [docs/DECISIONS.md](docs/DECISIONS.md) (D-01..D-48). Chỉ trưởng dự án tạo D-xx mới. DECISIONS chỉ được sửa tại chỗ khi đổi câu chữ mà không đổi nghĩa; đổi nghĩa thì cần D-xx mới.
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
| [docs/DECISIONS.md](docs/DECISIONS.md) | Quyết định đã chốt (D-01..D-48) |
| [docs/ASSUMPTIONS.md](docs/ASSUMPTIONS.md) | Giả định và câu hỏi mở |
| [docs/ASSETS.md](docs/ASSETS.md) | Nguồn gốc, giấy phép asset và hướng dẫn mỹ thuật |
| [docs/LEGAL.md](docs/LEGAL.md) | Quy tắc bản quyền và danh sách từ cấm |
