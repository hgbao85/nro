# DRAGON WORLD — Kiến trúc kỹ thuật

| Thuộc tính | Giá trị |
|---|---|
| Phiên bản | 1.0 |
| Ngày | 2026-11-27 |
| Giai đoạn | GĐ0 (chỉ tài liệu) — kiến trúc áp dụng từ GĐ1 |
| Căn cứ | [DECISIONS.md](DECISIONS.md) (D-01..D-57). Khi mâu thuẫn, DECISIONS.md đúng |
| Liên quan | [MASTER_SPEC.md](MASTER_SPEC.md) · [PROTOCOL.md](PROTOCOL.md) · [DATABASE.md](DATABASE.md) · [ROADMAP.md](ROADMAP.md) · [ASSUMPTIONS.md](ASSUMPTIONS.md) · [ASSETS.md](ASSETS.md) · [LEGAL.md](LEGAL.md) |

Cách đọc:
- "GĐn" = Giai đoạn n. `(D-xx)` đánh dấu chỗ áp dụng quyết định trong [DECISIONS.md](DECISIONS.md). `A-xx` là giả định trong [ASSUMPTIONS.md](ASSUMPTIONS.md).
- `(AR-xx)` đánh dấu điểm kiến trúc mà tài liệu này tự quyết vì MASTER_SPEC và DECISIONS chưa quy định. Tổng hợp ở [mục 20](#20-phụ-lục--điểm-kiến-trúc-bổ-sung-chờ-xác-nhận); chờ trưởng dự án xác nhận.
- Tên event, payload, mã lỗi, ngưỡng rate limit: nguồn sự thật là [PROTOCOL.md](PROTOCOL.md). Bảng, cột, index: [DATABASE.md](DATABASE.md). Tài liệu này mô tả các thành phần ghép với nhau và chạy như thế nào.
- Dragon World là game nguyên bản. Quy tắc bản quyền: [LEGAL.md](LEGAL.md) (D-22). Nguồn gốc, giấy phép asset: chỉ ghi ở [ASSETS.md](ASSETS.md) (D-25).

---

## 1. Tổng quan & nguyên tắc

Dragon World là MMORPG 2D side-scrolling chạy trên trình duyệt (PC và mobile). Ở GĐ1 hệ thống gồm một client web (React 19 + Phaser 3.90), **một tiến trình NestJS 11** (REST API + Socket.IO gateway `/game` + game loop 20 Hz), PostgreSQL 16, Redis 7 và Mailpit khi dev.

| # | Nguyên tắc | Hệ quả cụ thể, bắt buộc từ GĐ1 |
|---|---|---|
| P1 | **Server authoritative** | Server không bao giờ nhận vị trí, HP, KI, EXP hay vàng từ client. Client chỉ gửi 4 event: `move:input [seq, buttons]`, `map:ready`, `chat:send`, `time:ping`. Không có event nào để client đặt toạ độ, map hay room; portal do server tự phát hiện. Ngoại lệ duy nhất là công cụ dev D-16, tắt hoàn toàn ngoài dev. |
| P2 | **Vật lý dùng chung, tất định** | `stepPlayer(state, buttons, grid, dtSec)` ở `packages/shared/src/physics/`. Server chạy để mô phỏng thật, client chạy để dự đoán. dt cố định 0.05 s, không `Math.random`/`Date`, không phụ thuộc Phaser. Quy tắc tất định ở mục 9.6. |
| P3 | **Client = input + render** | Client lấy mẫu input, dự đoán nhân vật mình, nội suy thực thể khác, vẽ 60 fps. Mọi con số hiển thị (HP/KI/EXP/vàng) lấy từ `player:stats`. |
| P4 | **Sở hữu dữ liệu rõ ràng** | Khi online, `PlayerEntity` trong RAM là nguồn đúng; DB là bản lưu (autosave 10 s, D-02). Từ GĐ3, vật phẩm và tiền tệ ghi DB trong transaction **trước**, sau đó mới cập nhật RAM. Dữ liệu ngắn hạn (presence, rate limit, khoá đăng nhập, thu hồi phiên) nằm ở Redis. |
| P5 | **Chỉ gửi thứ cần gửi** | Room theo khu bản đồ. Snapshot chỉ chứa thực thể trong AOI đã thay đổi, kèm keyframe 1 lần/giây (D-09). Chỉ gửi trường công khai (D-32). |
| P6 | **Không tin dữ liệu vào** | Mọi payload được validate bằng zod (`@dw/shared/protocol/schemas.ts`), tối đa 1 KB/message, có rate limit. Vi phạm bị đếm, 10 vi phạm trong 10 s thì bị ngắt (D-08). |
| P7 | **Kiểm thử được** | Mọi thông số đọc từ env, có mặc định dev (D-17). Có `window.__DW_DEBUG__` và `data-testid` (D-18), `GET /health` và metrics (D-19). |
| P8 | **Sẵn sàng tách** | GĐ1 chạy một tiến trình nhưng không có trạng thái toàn cục nào ngoài MapInstance. `GAME_INSTANCE_ID` có mặt ở presence, log và metrics (mục 17). |

Phân định dữ liệu RAM / DB:

| Dữ liệu | Nguồn đúng khi đang chơi | Nơi lưu bền | Khi nào ghi |
|---|---|---|---|
| Vị trí, vận tốc, hướng, anim, cờ | `PlayerEntity.phys` (RAM) | `characters` (map + toạ độ) | Autosave 10 s, đổi map, rời game, tắt server (mục 12) |
| HP/KI/EXP/level/power/potential (GĐ1 chỉ đổi qua D-16) | RAM | `characters` | Như trên; công cụ dev D-16 sửa RAM trước, đặt `dirty`, đẩy `player:stats` rồi lưu ngay qua `PersistenceService` (mục 12) |
| Vật phẩm, vàng, đá quý (GĐ3+) | DB (transaction) → RAM | `item_instances`, `characters.gold`, ledger | Ngay trong transaction của thao tác |
| Hàng đợi input, ngân sách di chuyển, AOI, khu bản đồ | RAM | Không lưu | — |
| Presence, rate limit, khoá đăng nhập, phiên bị thu hồi | Redis | Không cần bền (TTL) | Theo từng thao tác |
| Hình học bản đồ | File Tiled trong git | `packages/shared/content/maps/*.tmj` | Khi commit |

## 2. Sơ đồ hệ thống tổng thể

```mermaid
flowchart LR
  subgraph BR["Trình duyệt (PC / mobile)"]
    UI["React 19 UI<br/>app/ + features/ + zustand"]
    PH["Phaser 3.90<br/>game/ (canvas WebGL)"]
    NET["net/<br/>api-client, game-socket, clock-sync"]
    UI ---|"bridge/game-events.ts<br/>+ vanilla store"| PH
    UI --> NET
    PH --> NET
  end
  subgraph HOST["Phục vụ client"]
    VITE["Vite dev :5173<br/>proxy /api và /socket.io"]
    STATIC["Production: reverse proxy cùng origin<br/>phục vụ apps/client/dist (AR-01)"]
  end
  subgraph SRV["Tiến trình NestJS 11 :3000 (GAME_INSTANCE_ID=game-1)"]
    REST["REST controllers<br/>/api/* và /health"]
    GW["Socket.IO gateway<br/>namespace /game"]
    LOOP["GameLoopService<br/>tick 20 Hz"]
    MI["MapInstances<br/>room map:{mapId}:{instanceNo}"]
    PERS["PersistenceService<br/>autosave 10 s, ghi bất đồng bộ"]
    GW --> LOOP
    LOOP --> MI
    MI --> PERS
  end
  PG[("PostgreSQL 16<br/>:5432")]
  RD[("Redis 7<br/>:6379")]
  MAIL["Mailpit SMTP :1025, UI :8025<br/>(production: SMTP thật)"]
  NET -->|"HTTP /api"| VITE
  NET -->|"WebSocket /socket.io"| VITE
  NET -.->|"production"| STATIC
  VITE --> REST
  VITE --> GW
  STATIC -.-> REST
  STATIC -.-> GW
  REST --> PG
  REST --> RD
  REST --> MAIL
  GW --> RD
  GW --> PG
  PERS --> PG
```

REST lo xác thực, nhân vật và trạng thái máy chủ. Socket `/game` lo mọi thứ realtime. Game loop chạy trong cùng tiến trình với gateway, nên input từ socket được đưa thẳng vào hàng đợi trong RAM, không đi qua Redis.

## 3. Công nghệ & phiên bản

Ghim major đã biết rõ; nâng major là task riêng ở GĐ9. Bảng đầy đủ: [MASTER_SPEC.md](MASTER_SPEC.md) Phần 2.

| Thành phần | Phiên bản | Vai trò trong kiến trúc |
|---|---|---|
| Node.js / pnpm | 22 LTS (`engines` >= 22.12) / 9.15 | Runtime, monorepo workspaces |
| TypeScript | 5.8.x strict | Toàn bộ code; `@dw/shared` dùng chung FE/BE |
| React + zustand | 19.x + 5.x | Màn hình, HUD, state client |
| Vite | 6.x | Dev server :5173, proxy, build |
| Phaser | 3.90.x | Render canvas, scene, camera, tilemap (không dùng Arcade physics) |
| NestJS | 11.x | Module, DI, REST, gateway |
| Socket.IO | 4.8.x | Realtime `/game`, room, ack, reconnect |
| Prisma / PostgreSQL | 6.x / 16 | ORM, migration, dữ liệu bền |
| ioredis / Redis | 5.x / 7 | Presence, rate limit, khoá, thu hồi phiên |
| zod | 3.x | Env, body REST, payload socket |
| `@node-rs/argon2`, `@nestjs/jwt` | argon2id, HS256 | Mật khẩu, access token |
| `nestjs-pino`, `helmet`, `cookie-parser`, `nodemailer` | — | Log JSON, header bảo mật, cookie, mail |
| Vitest 3 / Playwright 1 | — | Unit + integration / e2e |

## 4. Cấu trúc monorepo

```
D:\nro
├─ apps/
│  ├─ client/                  # @dw/client — React 19 + Vite 6 + Phaser 3.90
│  │  ├─ public/               # favicon, font, (sau này) atlas thật
│  │  ├─ src/
│  │  │  ├─ app/               # App shell, router màn hình Boot→Login→CharacterSelect→Game, providers; màn Game (M3): game-screen.tsx, use-game-session.ts (nạp chunk game), game-session.ts (nối socket ↔ game ↔ store), game-exit.ts, game-status-overlay.tsx, rotate-device-overlay.tsx, viewport-watch.ts; M4: key-commands.ts (phím C/M/O/Enter/Esc qua store), game-session-chat.ts (nối `chat:message` vào chat-store, khoá phím khi gõ); game-exit.ts thêm `kicked-dialog`, `leaveToCharacterSelect`, `reenterGame`
│  │  │  ├─ net/               # api-client.ts (fetch + auto refresh); M3: socket-factory.ts (io(), reconnection: false), game-socket.ts (GameSocket: trạng thái kết nối, cổng D-29, lịch nối lại A-216/D-55, watchdog 12 s) cùng connect-attempt (hạn mở engine mỗi lần thử, D-55), map-ready-tracker, game-socket-channels, connect-error-policy, kick-policy, reconnect-backoff (lịch theo mốc của D-55), handshake-auth, ping-loop, clock-sync.ts (đích `targetTick`, giữ đồng hồ vẽ), render-clock.ts (đồng hồ vẽ `RenderClock` của D-54, mục 9.4), s2c-validation (DEV), game-connection-registry; M4: chat-ack.ts (`chat:send` qua cổng D-29, ack có hạn `ACK_TIMEOUT_MS`, không gửi lại)
│  │  │  ├─ state/             # zustand store tạo bằng zustand/vanilla + hooks.ts cho React (AR-02); M3 thêm hud-store, system-notice-store, settings-store (+ settings-schema); M4 thêm chat-store
│  │  │  ├─ features/          # UI React theo module: auth/, character/, hud/, chat/, world-map/, settings/, system-notice/
│  │  │  ├─ ui/                # thành phần React trình bày dùng chung (Button, TextField, PasswordField, Checkbox, Modal, Panel, MarkdownText, Logo, use-submit-guard, error-text, pointer-focus) + ui.css; không giữ state
│  │  │  ├─ game/              # Phaser — KHÔNG import React; index.ts (startGame), game-types.ts, phaser-config.ts, frame-pacer.ts (nhịp vẽ, A-271), viewport.ts, game-constants.ts
│  │  │  │  ├─ scenes/         # boot-scene.ts, world-scene.ts (+ world-map-view, parallax-layers, camera-adapter, fps-meter), transition-scene.ts
│  │  │  │  ├─ systems/        # input-system, input-history, prediction-system, visual-offset, camera-system, parallax-system, minimap-system; interpolate-samples.ts + interpolation-system.ts (M4, P1-43)
│  │  │  │  ├─ entities/       # player-view.ts (sprite + nameplate), remote-entity-store.ts (mẫu server của entity khác); entity-view.ts + entity-registry.ts (pool view, M4)
│  │  │  │  ├─ runtime/        # game-runtime.ts (đăng ký socket + bridge), map-transition.ts (5 bước mục 6.5), map-data-loader.ts, map-assets.ts, self-controller.ts, world-feed.ts, debug-recorder.ts, ports.ts (cổng thuần TS mà scene cài đặt); M4: remote-roster.ts, remote-presenter.ts (người chơi khác: texture, nội suy, view), histogram.ts, smoothness-meter.ts, debug-probe.ts (chỉ dev: số đo D-01, mục 16.3); M5: smoothness-extras.ts (số đo D-01 chỉ để báo cáo, mục 16.3); vòng sửa GĐ1: violation-log.ts, frame-timeline.ts (chi tiết vi phạm D-01 kèm mốc giờ, chỉ để báo cáo, mục 16.3)
│  │  │  │  ├─ audio/          # audio-engine.ts (AudioContext, hai kênh gain), audio-unlock.ts, music-channel.ts, synth-slices.ts (sinh theo lát, A-257) (D-45)
│  │  │  │  ├─ debug/          # dw-debug.ts (window.__DW_DEBUG__, chỉ nạp ở dev), debug-types.ts
│  │  │  │  ├─ assets/         # texture-keys.ts, map-asset-manifest.ts, texture-sink.ts, map-texture-loader.ts (refCount theo map), character-texture-cache.ts (sinh lười, giải phóng sau 30 s), phaser-texture-sink.ts, game-texture-services.ts; procedural/ (thuần TS, không Phaser, điểm vào index.ts; audio/ sinh nhạc nền và tiếng hiệu ứng, D-45)
│  │  │  │  └─ bridge/         # game-events.ts — event bus có kiểu giữa React và Phaser
│  │  │  ├─ input/             # keyboard-controls.ts, joystick.ts, control-mode.ts, input-state.ts (AR-03), touch-controls/ (joystick ảo, nút nhảy, touch-input, use-touch-mode, use-gesture-guards)
│  │  │  └─ i18n/              # vi.ts — toàn bộ chuỗi UI tiếng Việt (vi-game.ts: chuỗi màn Game; vi-social.ts: chat, Cài đặt, mất kết nối, bị ngắt — cả hai trải vào vi)
│  │  └─ vite.config.ts        # không có thư mục tests/ riêng: unit test client `*.spec.ts` đặt cạnh code; vitest.config.ts: môi trường mặc định node, test component React chọn jsdom bằng docblock `// @vitest-environment jsdom`, dùng lại alias `@dw/shared` của vite.config.ts
│  ├─ server/                  # @dw/server — NestJS 11
│  │  ├─ prisma/               # schema.prisma, migrations/, seed.ts (xem DATABASE.md)
│  │  ├─ test/                 # *.int-spec.ts — integration với DB dragonworld_test + Redis DB 1; global-setup.ts, support/reset-test-data.ts (resetTestData, dùng chung với Playwright), support/game-client.ts, support/tcp-proxy.ts (`freeze()`/`thaw()` mô phỏng mất mạng im lặng), support/server-process.ts (fork `dist/main.js`; `assertServerBuildFresh` báo đúng lệnh build khi dist cũ), support/ipc-signal-bridge.cjs (nạp trước, chỉ có trong test, A-301); M5: support/input-rate.ts (gửi `move:input` đều theo tốc độ, gửi bù phần thiếu khi timer trễ), support/snapshot-rate.ts (đếm `world:snapshot` theo cửa sổ 1 s theo tick server và theo giờ nhận, đo lúc tiến trình test bị treo), support/wire-meter.ts (proxy TCP đếm byte thật sau HTTP upgrade, P1-35), support/log-capture.ts (bắt log pino trong tiến trình), support/access-token-claims.ts (đọc `exp − iat` của access token)
│  │  └─ src/
│  │     ├─ main.ts, app.module.ts, app.factory.ts (createApp/configureApp, dùng chung cho main.ts và integration test), game-modules.ts (module game M3, chat M4), shutdown-watchdog.ts (chốt 15 s khi tắt, A-298)
│  │     ├─ infra/             # config/ (zod env), prisma/ (PrismaService, prisma-dotenv-guard.ts), redis/, mail/, logger/
│  │     ├─ common/            # guards, pipes (ZodValidationPipe), filters, decorators, rate-limit/, events/ (AR-06), utils/ (keyed-mutex, fnv1a32, with-timeout, sliding-window-log...)
│  │     └─ modules/           # auth/, account/, character/, world/, map/, movement/, chat/, session/, server-status/, audit/, health/, dev-tools/ (AR-04)
│  └─ admin/                   # @dw/admin — GĐ8 (React + Vite), CHƯA tạo
├─ packages/
│  └─ shared/                  # @dw/shared — TS thuần, không phụ thuộc Phaser/NestJS/DOM
│     ├─ src/
│     │  ├─ constants/         # game.ts (tick, vật lý), net.ts (rate limit, AOI), auth.ts
│     │  ├─ protocol/          # events.ts, payloads.ts, schemas.ts (zod), codes.ts (mã lỗi), chat-text.ts; REST (PROTOCOL mục 10): rest-payloads.ts, rest-schemas.ts; M5 (P1-35): wire-bytes.ts (`engineFrameBytes`), dev-metrics-schemas.ts, dev-metrics-window.ts (`diffDevMetricsTotals`)
│     │  ├─ physics/           # player-physics.ts (stepPlayer), collision-grid.ts, aabb.ts, tile-sweep.ts, player-state.ts, golden-replay.ts, __fixtures__/golden-run.json
│     │  ├─ map/               # tiled-types.ts, parse-tiled-map.ts, map-registry.ts, validate-map.ts; phụ trợ: map-types, map-issues, map-geometry, tileset-layout (ThemeTile), tiled-properties, map-properties, read-tilesets, read-tile-layers, read-object-layers
│     │  ├─ race/              # races.ts — 3 tộc HUMAN/SPIRIT/BLOOD, chỉ số gốc, bảng màu ngoại hình
│     │  ├─ config/            # progression.ts — bảng EXP tạm `expThreshold`, cấp tối đa `MAX_LEVEL` (D-37), server và HUD dùng chung
│     │  ├─ character/         # name-rules.ts (toCharacterName), reserved-names.ts (tên cấm 2 lớp, D-42), stats.ts (chỉ số dẫn xuất; level/expToNext đọc từ config/progression.ts)
│     │  └─ index.ts
│     └─ content/
│        ├─ maps/              # dawn_village.tmj, windy_meadow.tmj (Tiled JSON, sinh bằng code); tools/ — bộ sinh map TS (ngoài src/, không vào dist; README.md)
│        └─ seed/              # JSON seed cho template (GĐ2+)
├─ e2e/                        # Playwright (playwright.config.ts ở gốc), global-setup.ts gọi resetTestData (DATABASE.md mục 8.6); support/ (helper dùng chung)
├─ tools/                      # bootstrap/ (pnpm bootstrap), load-bot/ (bot tải `pnpm bots`, package @dw/load-bot, CommonJS + tsx), copyright-scan/, bundle-scan/ (pnpm scan:bundle), prisma-generate/ (`db:seed`: chỉ chạy `prisma generate` khi Prisma Client cũ, A-388)
├─ qa/                         # package của QA trong workspace (D-21) — dev KHÔNG sửa
├─ docker/
│  └─ postgres/init/           # 01-create-test-db.sql — tạo dragonworld_test, bắt buộc LF (D-24)
├─ docs/                       # tài liệu GĐ0; docs/qa/ do QA sở hữu (D-21)
├─ docker-compose.yml          # postgres, redis, mailpit
├─ pnpm-workspace.yaml, package.json, tsconfig.base.json, eslint.config.js, .prettierrc
├─ .gitattributes, .gitignore  # LF toàn repo (D-24)
└─ CLAUDE.md, README.md
```

Tên package dùng scope `@dw/*` (D-23). Client import `@dw/shared` thẳng từ source TS qua alias Vite. Server dùng bản build CJS `packages/shared/dist`; script nào cần bản build đó thì build `@dw/shared` trước, còn `pnpm dev` build một lần rồi chạy `tsc --watch` cho shared song song với server và client (mục 15.2).

Quy tắc phụ thuộc. Kiểm bằng ESLint `no-restricted-imports` theo thư mục, `no-restricted-syntax` cấm `forwardRef`, `max-lines` (cảnh báo 300, lỗi 400), kèm script quét bản quyền theo [LEGAL.md](LEGAL.md) mục 5:

| Từ | Được import | Cấm |
|---|---|---|
| `packages/shared` | `zod` | React, Phaser, NestJS, DOM, API Node (`fs`, `path`...), bất kỳ `@dw/*` nào |
| `apps/server` | `@dw/shared`, NestJS, Prisma, ioredis... | `apps/client`, React, Phaser |
| `apps/client` | `@dw/shared` | `apps/server`, API Node |
| `client/src/game/**` | `phaser`, `@dw/shared`, `state/*-store.ts` (vanilla), type từ `net/`, `input/input-state.ts`; chuỗi hiển thị (nameplate) nhận qua `GameText` do `app/` truyền vào (không import `i18n/`) | `react`, `react-dom`, `zustand` (bản hook React), `features/**`, `app/**`, `i18n/**` |
| `client/src/features/**` | `react`, `state/**`, `net/**`, `i18n/**`, `ui/**`, `game/bridge/**`, `game/assets/procedural/index.ts` (thuần TS, không Phaser: preview nhân vật, nền màn đăng nhập) | `phaser`, `game/scenes/**`, `game/systems/**`, `game/entities/**`, `game/runtime/**`, `game/audio/**`, `input/**` (chế độ cảm ứng nhận qua prop từ `app/`) |
| `client/src/input/**` | `react` (component `touch-controls/`), `state/**`, `i18n/**`, `ui/**`, `game/bridge/**` | `phaser`, `game/**` khác, `features/**`, `app/**` |
| `client/src/ui/**` | `react`, `i18n/**`, `net/http.ts` (kiểu lỗi) | `phaser`, `game/**`, `features/**`, `app/**`, `state/**` |
| `client/src/app/**` | Mọi thư mục client; chỉ nạp `game/` qua `import('../game')` (lazy chunk, AR-22) | — |
| `server/src/modules/<x>` | Service mà module khác đã `exports`, `common/`, `infra/` | File nội bộ của module khác, phụ thuộc vòng, `forwardRef` |

Module server nói chuyện với nhau qua service đã export, gọi xuôi chiều theo đồ thị ở mục 5. Khi cần báo ngược chiều (ví dụ `auth` thu hồi phiên thì `session` phải kick socket), module phát domain event qua `DomainEventBus` trong `common/events/` (AR-06). Cách này không tạo phụ thuộc vòng.

## 5. Module backend

Mỗi module có dạng `modules/<x>/{<x>.module.ts, <x>.service.ts, <x>.controller.ts | <x>.gateway.ts, <x>.repository.ts, *.spec.ts}`. Mỗi file một trách nhiệm. `infra/config` và `infra/logger` là module global.

| Module (Phần 22) | Thư mục | Trách nhiệm | Phụ thuộc | GĐ |
|---|---|---|---|---|
| — hạ tầng | `infra/config` | Parse env bằng zod thành `AppConfig` có kiểu; mặc định dev; production thiếu secret thì dừng (D-03, D-17) | — | 1 |
| — hạ tầng | `infra/logger` | `nestjs-pino`, trường chuẩn, redact (mục 16) | config | 1 |
| — hạ tầng | `infra/prisma` | `PrismaService` (một `PrismaClient`), đóng kết nối khi tắt | config | 1 |
| — hạ tầng | `infra/redis` | `RedisService` (ioredis), script Lua cho rate limit cửa sổ trượt, cờ `isReady` | config | 1 |
| — hạ tầng | `infra/mail` | `MailService` (nodemailer → SMTP; Mailpit khi dev) | config | 1 |
| — hỗ trợ | `common/` | `JwtAuthGuard`, `RolesGuard`, `ZodValidationPipe`, `RateLimitGuard` + `@RateLimit()`, `AllExceptionsFilter`, `AccessTokenVerifier`, `DomainEventBus` (vị trí: `common/guards/` gồm JwtAuthGuard, RolesGuard + `@Roles`, `@CurrentAuth`, AccessTokenVerifier, key `auth:revoked:sid`, PendingRevocations — danh sách chờ trong RAM của các sid vừa thu hồi, A-181; `common/events/` gồm DomainEventBus và EventsModule global) | config, redis | 1 |
| AuthModule | `modules/auth` | register, login, refresh (rotation + phát hiện dùng lại), logout, forgot/reset, me; khoá tài khoản (D-12, D-13); phát `SessionRevoked`; export JwtAuthGuard, RolesGuard, AccessTokenVerifier, PendingRevocations, SessionRevoker; module dùng guard phải `imports: [AuthModule]` | account, server-status, mail, audit, prisma, redis, common | 1 |
| — hỗ trợ | `modules/account` | Tra cứu/tạo tài khoản, role (`PLAYER`/`MODERATOR`/`GM`/`ADMIN`), trạng thái `ACTIVE`/`BANNED` | prisma, audit | 1 |
| CharacterModule | `modules/character` | REST `/api/characters`, luật tên `toCharacterName` (D-15) và tên cấm (D-42), giới hạn `MAX_CHARACTERS_PER_ACCOUNT`, xoá mềm; `character-runtime.ts` (`CHARACTER_PLAY_SELECT`, `CharacterRuntimeSnapshot` không có gold/gems, `toWireFacing`/`toDbFacing`); `character.repository.ts` `CharacterRepository` (`loadForPlay`: một query tài khoản + nhân vật còn sống, `touchLastLogin`, `findAlive`); `character-persistence.service.ts` `CharacterPersistenceService` (`saveRuntimeState` = `updateMany({ id, deletedAt: null })` → `'saved'` \| `'gone'`, do `PersistenceService` gọi, [DATABASE.md](DATABASE.md) mục 11.4; `applyOfflineVitals` trong transaction `SELECT … FOR UPDATE` cho công cụ dev); `character-factory.ts` `buildStarterCharacter` (dùng chung với `pnpm seed:bots`), `starter-spawn.ts` (spawn `default` của `dawn_village`, đọc file map qua `map/map-sources.ts`, nạp lúc khởi động); phát `CharacterDeleted` sau khi xoá mềm | prisma, audit, common, auth (JwtAuthGuard), map (map-sources) | 1 |
| WorldModule | `modules/world` | `GameLoopService` + `DriftCorrectedScheduler` (mục 8.3); phase `LifecyclePhase`, `SimulationPhase` (`portal-rules.ts`, `portal-notices.ts`), `TransferPhase`, `OutboundPhase` (`aoi-grid.ts`, `aoi-diff.ts`, `entity-public.ts`, `snapshot-builder.ts`, `backpressure.ts`), `AutosavePhase` (`autosave.phase.ts`, bước 5, P1-33, A-295), `HousekeepingPhase`; `system-chat-echo.ts` (bản chép kênh system của thông báo `maintenance`, A-294), `throttled-counter.ts`; `WorldService.onLeave(listener)` báo mọi lần gỡ entity kèm nguyên nhân (presence, session, A-289); `MapInstanceManager`/`MapInstance` (+ `AoiGrid`), `PlayerDirectory`, `EidAllocator`, `AccountLocks` (`common/utils/keyed-mutex.ts`), `PersistenceService`, `WorldService` (mặt tiền cho session và dev-tools), `WorldTransport` (AR-07), `MetricsService` + `TickHistogram` (AR-05; M5, P1-35: `metrics-totals.ts` `MetricsTotals` + `TotalsRing`, `traffic-meter.ts` `TrafficMeter` chỉ ở development, mục 16.2), `GAME_CLOCK` | map, movement, character, config | 1 |
| MapModule | `modules/map` | `MapModule.forRoot(sources?)` (module global; test thay nguồn `.tmj` cùng `MAP_IDS`); `map-sources.ts` (`readMapSources`, `sharedMapsDir`, token `MAP_SOURCES`); `MapService` parse + validate đủ `MAP_IDS` lúc khởi động (lỗi thì không khởi động), dựng `LoadedMap` (`loaded-map.ts`: `CollisionGrid`, AABB portal, spawn); `position-resolver.ts` luật đặt lại vị trí khi nạp (mục 12 quy tắc 4) | config | 1 |
| MovementModule | `modules/movement` | `token-bucket.ts` (dùng chung với `map:ready`, `time:ping` của session), `input-state.ts`, `input-processor.ts`: nhận input vào hàng đợi, token bucket và ngân sách di chuyển (D-35), gọi `stepPlayer` (mục 9.1); `movement.module.ts` | config | 1 |
| ChatModule | `modules/chat` | `chat:send` kênh `map` (D-11): `chat.module.ts`, `chat-bus.ts` (interface `ChatBus`, token `CHAT_BUS`), `local-chat-bus.ts` (`LocalChatBus`, GĐ1; `RedisChatBus` ở GĐ6/9), `chat.service.ts` (`sendMap`: `checkChatText`/`normalizeChatText` theo [PROTOCOL.md](PROTOCOL.md) mục 11.4, phát tới room của khu, log `chat.send`; `announceToAll`: `system:notice` + bản chép kênh system, A-294); hạn mức cửa sổ trượt 5 tin/10 s nằm trên `PlayerEntity.chatSends` (`common/utils/sliding-window-log.ts`, A-291) | world | 1 (bản đồ), 6 (đầy đủ) |
| — hỗ trợ | `modules/session` | `GameGateway` `/game`: handshake, presence, kick đăng nhập trùng, LINKDEAD/grace, định tuyến event, `ViolationTracker`, rate limit trong RAM (theo socket; chat theo `PlayerEntity`). File (M3): `game.gateway.ts`, `game-io.adapter.ts` (`GameIoAdapter`; từ chối namespace `/`, A-273), `game-socket.options.ts` (`gameSocketOptions`, `createOriginCheck`); handshake: `handshake.service.ts`, `handshake-deadline.ts`, `handshake-auth.ts`, `handshake-rejection.ts`, `connection-limiter.ts`, `revocation-check.ts`, `handshake-tombstones.ts` (thu hồi/khoá/xoá xảy ra trong lúc handshake, A-272), `play-load.ts`, `session-planner.ts`, `session-plan-step.ts`, `session-attacher.ts`; phiên: `socket-session.ts`, `session-registry.ts`, `session-discipline.ts` (kick/reject), `session-lifecycle.service.ts`, `session-welcome.ts`, `welcome-notices.ts`, `disconnect-policy.ts`, `payload-too-large.ts`; gói vào: `inbound-pipeline.ts`, `event-limiter.ts`, `c2s-handler.ts` + `handlers/{move-input,map-ready,time-ping,chat-send}.handler.ts`, `violation-tracker.ts`, `error-throttle.ts`; `presence.service.ts` + `presence.lua.ts`, `session-events.listener.ts`; tắt server (M4, mục 8.6): `shutdown-gate.ts` (`ShutdownGate`, A-296), `game-shutdown.service.ts`, `socket-messages.ts` (`SHUTDOWN_NOTICE`), `shutdown-outcome.ts` (`ShutdownOutcome`: tắt êm có mất dữ liệu hay không, quyết định mã thoát theo D-52); ngoài module: `src/shutdown-watchdog.ts` (chốt 15 s và mã thoát, chỉ `main.ts` gọi) | common, auth, world, movement, map, chat, character, server-status, redis, audit | 1 |
| — hỗ trợ | `modules/server-status` | `MAINTENANCE_MODE` (D-14), `announcements`, điều khoản trong `server_settings`; `GET /api/public/status`, `GET /api/public/terms`; `ServerStatusService.isMaintenanceMode()`, `currentTermsVersion()` cho auth và gateway | prisma, config | 1 |
| — hỗ trợ | `modules/audit` | `AuditService.record({ action, actorAccountId, targetId, ip, meta })` ghi `audit_logs` bất đồng bộ | prisma | 1 |
| — hỗ trợ | `modules/health` | `GET /health` (D-19) | prisma, redis | 1 |
| — hỗ trợ | `modules/dev-tools` | Chỉ đăng ký khi `NODE_ENV=development` và `DEV_TOOLS=true`, nếu không route không tồn tại (404): `POST /api/dev/characters/:id/stats` (D-16; `dev-stats.controller.ts`, `dev-stats.service.ts`, `dev-stats-patch.ts` `computeVitals`), `GET /api/dev/metrics` (D-19, P1-35; `dev-metrics.controller.ts`, không cần Bearer) | auth (JwtAuthGuard), character, world, audit, prisma | 1 |
| CombatModule | `modules/combat` | Đánh thường, tính sát thương + RNG trên server, `combat:*`, `entity:hp`, `entity:die`; PK mở rộng ở GĐ7 | world, movement, character | 2 (PK 7) |
| MonsterModule | `modules/monster` | Template quái (cache RAM), spawn theo `map_spawns`, AI trạng thái, entity `kind: 'monster'` | world, map, combat | 2 |
| ItemModule | `modules/item` | Template, `item_instances`, `item_ledger`, idempotency `idem:{requestId}` | prisma, redis | 3 |
| InventoryModule | `modules/inventory` | `inv:*`, `loot:*`, hàng đợi thao tác tuần tự theo nhân vật, transaction | item, world | 3 |
| EquipmentModule | `modules/equipment` | Trang bị/tháo, cộng chỉ số dẫn xuất | inventory, item, character | 3 |
| NpcModule (NPCModule) | `modules/npc` | NPC, hội thoại, shop (`shops`, `shop_items`), dịch chuyển bằng NPC | world, map, inventory | 4 |
| QuestModule | `modules/quest` | `quest:*`, tiến độ `character_quests`, nghe domain event (giết quái, nhặt đồ) | npc, inventory, common | 4 |
| SkillModule | `modules/skill` | `skill:*`, KI, hồi chiêu, kiểm tra tầm/mục tiêu | combat, character | 5 |
| PetModule | `modules/pet` | Đệ tử: AI đi theo, hỗ trợ đánh trong luật server | combat, skill, world | 5 |
| BossModule | `modules/boss` | Lịch xuất hiện, nhiều giai đoạn, bảng sát thương, trao thưởng | monster, combat, chat | 5 |
| PartyModule | `modules/party` | Tổ đội trong RAM/Redis (A-55), chia EXP | session, chat, world | 6 |
| GuildModule | `modules/guild` | Bang, cấp bậc, `guild_logs`, kênh chat `guild` | prisma, chat | 6 |
| — bổ sung | `modules/friend` | `friend:*`, bảng `friendships` (AR-09) | prisma, session | 6 |
| TradeModule | `modules/trade` | Phiên giao dịch, khoá, transaction Serializable, `trade_logs` | inventory, item, session | 7 |
| UpgradeModule | `modules/upgrade` | Nâng cấp theo `upgrade_rules`, transaction | equipment, inventory, item | 7 |
| AdminModule | `modules/admin` + `apps/admin` | API admin có RBAC, `content:reload`, `admin:broadcast`, `admin:kick` | service đã export của các module khác | 8 |

Đồ thị phụ thuộc module GĐ1 (mũi tên A → B nghĩa là A dùng service của B; không có chu trình):

```mermaid
flowchart LR
  cfg["infra/config"]
  prs["infra/prisma"]
  rds["infra/redis"]
  mail["infra/mail"]
  cmn["common"]
  aud["audit"]
  acc["account"]
  sts["server-status"]
  ath["auth"]
  chr["character"]
  mapm["map"]
  mov["movement"]
  wld["world"]
  cht["chat"]
  ses["session"]
  hlt["health"]
  dev["dev-tools"]
  prs & rds & mail & mapm --> cfg
  cmn --> rds
  aud --> prs
  acc --> prs & aud
  sts --> prs
  ath --> acc & sts & mail & cmn & aud
  chr --> prs & aud & cmn & ath & mapm
  mov --> cfg
  wld --> mapm & mov & chr
  cht --> wld
  ses --> cmn & ath & wld & mov & mapm & cht & chr & sts & rds & aud
  hlt --> prs & rds
  dev --> ath & chr & wld & aud & prs
  ath -.->|"DomainEventBus: SessionRevoked"| ses
  chr -.->|"DomainEventBus: CharacterDeleted"| ses
```

Đường nét đứt là domain event, không phải import: `auth` (`SessionRevoked`) và `character` (`CharacterDeleted`) chỉ phát event qua `common`, còn `session` đăng ký nhận. Module game (map, movement, world, chat, session, và dev-tools khi `DEV_TOOLS`) do `apps/server/src/game-modules.ts` (`gameModules(config, overrides)`) liệt kê; `app.factory.ts` truyền danh sách này vào `AppModule.register(config, extraImports)`, nên `main.ts` và integration test dựng cùng một đồ thị module. `character` → `map` chỉ dùng hàm thuần `readMapSources`/`sharedMapsDir` (đọc file `.tmj` cho spawn khởi đầu); `movement` không còn phụ thuộc `map` (nhận `CollisionGrid` qua tham số). `world` gửi dữ liệu xuống client qua `WorldTransport`: `GameGateway` gắn `Namespace` `/game` (đối tượng NestJS truyền vào `afterInit(nsp)` khi gateway khai báo namespace) vào `WorldTransport`, còn option engine Socket.IO đi qua `GameIoAdapter` ([PROTOCOL.md](PROTOCOL.md) mục 1.4); nhờ vậy `world` không phải import `session` (AR-07).

## 6. Module frontend

### 6.1 Ánh xạ FE ↔ BE

| Thư mục client | Nội dung | Module BE | GĐ |
|---|---|---|---|
| `features/auth/` | Login, Register, ForgotPassword, ResetPassword, điều khoản, thông báo bảo trì/sự kiện | auth, server-status | 1 |
| `features/character/` | Danh sách, tạo (xem trước theo `races.ts`), xoá (gõ lại tên), chọn | character | 1 |
| `features/hud/` | Thanh HP/KI/EXP, tên + cấp, map + khu, ping, mini-map, nút C/M/O | world, session (`player:stats`) | 1 |
| `features/chat/` | Khung chat bản đồ, render text thuần (D-11) | chat | 1 (6 đầy đủ) |
| `features/world-map/` | Bản đồ thế giới (2 map, vị trí hiện tại) từ `map-registry.ts` | map | 1 |
| `features/settings/` | Hai thanh âm lượng riêng (D-45): nhạc (gain thật của nhạc nền theo property `music` của map) và hiệu ứng (gain thật của tiếng nhảy/bấm nút), D-07, [MASTER_SPEC.md](MASTER_SPEC.md) Phần 17; hiện tên, chế độ điều khiển auto/PC/mobile, về chọn nhân vật (A-310, D-50), đăng xuất | auth (logout), session | 1 |
| `features/system-notice/` | Toast `system:notice`, `reconnect-overlay`, hộp thoại `kicked` | server-status, session | 1 |
| `game/scenes`, `game/systems`, `game/entities` | Tilemap, camera, parallax, prediction, interpolation, nameplate | world, map, movement | 1 |
| `features/combat/` + `game/entities/` | Nút đánh, thanh kỹ năng, số sát thương; view quái | combat, monster | 2 |
| `features/inventory/` | Túi đồ dạng lưới, ô trang bị | item, inventory, equipment | 3 |
| `features/npc/`, `features/quest/` | Hội thoại, shop, nhiệm vụ | npc, quest | 4 |
| `features/skill/`, `features/pet/` | Kỹ năng, đệ tử, bảng sát thương boss | skill, pet, boss | 5 |
| `features/party/`, `features/guild/`, `features/friend/` | Tổ đội, bang hội, bạn bè | party, guild, friend | 6 |
| `features/trade/`, `features/upgrade/` | Giao dịch, nâng cấp | trade, upgrade | 7 |
| `apps/admin` | Admin Panel | admin | 8 |

Một thư mục `features/<x>` chỉ được tạo khi module BE tương ứng đã có logic. Không có nút giả, kể cả dạng disabled (D-07).

### 6.2 Luồng màn hình

```mermaid
stateDiagram-v2
  [*] --> Boot
  Boot --> CharacterSelect: refresh im lặng thành công
  Boot --> Login: không có phiên hợp lệ (refresh 401) hoặc refresh 403 ACCOUNT_BANNED
  Boot --> Maintenance: refresh 503 MAINTENANCE
  Boot --> ResetPassword: URL reset-password có token
  Boot --> Boot: refresh lỗi tạm thời (503 SERVICE_UNAVAILABLE, 429, 500, lỗi mạng), nút Thử lại
  Login --> Register: bấm Đăng ký
  Register --> CharacterSelect: đăng ký xong (đăng nhập luôn)
  Register --> Login: quay lại
  Login --> ForgotPassword: bấm Quên mật khẩu
  ForgotPassword --> Login: đã gửi yêu cầu
  ResetPassword --> Login: đổi mật khẩu xong
  ResetPassword --> ForgotPassword: token không hợp lệ, gửi lại liên kết
  Login --> CharacterSelect: đăng nhập thành công
  CharacterSelect --> CharacterCreate: tạo nhân vật
  CharacterCreate --> CharacterSelect: tạo xong hoặc huỷ
  CharacterSelect --> CharacterCreate: danh sách rỗng (kể cả sau khi xoá nhân vật cuối)
  CharacterCreate --> Login: đăng xuất (khi chưa có nhân vật)
  CharacterSelect --> Game: bấm Vào game
  Game --> CharacterSelect: Về chọn nhân vật trong Cài đặt, hoặc kicked-dialog (LOGGED_IN_ELSEWHERE, PROTOCOL_VIOLATION, IDLE_TIMEOUT)
  Game --> CharacterSelect: kicked CHARACTER_DELETED
  Game --> Game: kicked-dialog IDLE_TIMEOUT, bấm Vào lại
  Game --> CharacterSelect: connect_error SERVER_FULL hoặc CHARACTER_NOT_FOUND, kể cả khi nối lại
  Game --> Login: đăng xuất, refresh 401, ban (kể cả refresh 403), phiên bị thu hồi
  Game --> Maintenance: MAINTENANCE, kể cả refresh 503 MAINTENANCE
  Maintenance --> CharacterSelect: hết bảo trì
  Maintenance --> Login: bấm Đăng nhập tài khoản khác
  CharacterSelect --> Login: đăng xuất
```

Boot gọi `GET /api/public/status` (bảo trì, thông báo, `protocolVersion`, `minClientVersion`); bản client (`VITE_APP_VERSION`) thấp hơn `minClientVersion` hoặc `protocolVersion` khác `PROTOCOL_VERSION` của bundle thì tải lại trang một lần thay vì refresh ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-183), không thì gọi `POST /api/auth/refresh` một lần. URL `/reset-password?token=…` thì Boot không refresh: đọc token vào RAM, xoá khỏi URL ngay bằng `history.replaceState` ([PROTOCOL.md](PROTOCOL.md) mục 11.5) rồi mở ResetPassword. Router màn hình nằm trong RAM (`state/screen-store.ts`), không đổi URL ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-159). Màn Game nạp chunk Phaser (`import('../game')`) và chunk socket (`import('./game-session')`, chứa `socket.io-client`) bằng dynamic import để màn đăng nhập tải nhanh (AR-22). `mapVersion` của `map:enter` lệch `version` của `.tmj` đã bundle cũng dùng cờ tải lại một lần, với nguồn cờ riêng `'map'` (`VersionReloadSource = 'boot' | 'handshake' | 'map'`); cờ này chỉ xoá khi đã dựng xong một map có version khớp, lần lệch thứ hai hiện `game-error` ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-223). Từ M4 (P1-49), `LOGGED_IN_ELSEWHERE`, `PROTOCOL_VIOLATION` (và lý do lạ), `IDLE_TIMEOUT` hiện `kicked-dialog` ngay trong màn Game (mục 13.4, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-312); `CHARACTER_DELETED`, `SERVER_FULL`, `CHARACTER_NOT_FOUND` vẫn về Chọn nhân vật kèm `char-select-notice` (A-222). Cửa sổ Cài đặt có "Về chọn nhân vật" và "Đăng xuất" (P1-46, A-310, D-50). Cả hai, nút `game-back` và `kicked-dialog-back` đi qua `leaveToCharacterSelect`/`logoutSession` nên đóng socket trước (D-26). `GameSession.close(reason)` chỉ đóng socket (giữ đăng ký HUD, chat, ping để "Thử lại" sau lần đăng xuất lỗi kết nối lại đầy đủ); `dispose()` khi rời màn Game mới gỡ mọi đăng ký; "Vào lại" xoá HUD rồi dựng lại màn Game (`screen-store.nonce`, `showScreen('game', { remount: true })`).

### 6.3 Cầu nối React ↔ Phaser

Có ba kênh, mỗi kênh một mục đích:
1. **Store zustand vanilla** (`state/*-store.ts`, tạo bằng `createStore` của `zustand/vanilla`) cho dữ liệu tần suất thấp mà cả hai phía cần: `session-store` (`accessToken` chỉ trong RAM theo A-48, `account`, `tabAccountId` cho D-27), `character-store` (danh sách, `selectedId`), `hud-store` (stats, `mapId`, `instanceNo`, `pingMs`, `connection`, cửa sổ đang mở), `system-notice-store` (toast `system:notice`, tối đa 3, mặc định 5000 ms), `chat-store` (tối đa 100 dòng), `settings-store` (`musicVolume`, `sfxVolume`, `showNames`, `controlMode`; lưu localStorage, đọc/ghi trong try/catch, D-45). React dùng hook trong `state/hooks.ts`; Phaser dùng `store.getState()` / `store.subscribe()` (AR-02). Ngoài ra: `screen-store` (màn hiện tại, `notice`, `resetToken`; `showScreen()` dùng được từ `net/` và `game/`), `status-store` (kết quả `GET /api/public/status`) và `state/reset-client-state.ts` (xoá state gắn với phiên; store của các mốc sau thêm vào đây). `hud-store`, `system-notice-store` và `settings-store` có từ M3 (cửa sổ Cài đặt có từ M4, P1-46, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-215, A-310); `chat-store` có từ M4 (P1-45, A-307).
2. **Event bus có kiểu** `game/bridge/game-events.ts` cho sự kiện rời rạc.
3. **`InputState` dùng chung** (`input/input-state.ts`): bàn phím và joystick React ghi bitmask `buttons`, `input-system` đọc ở mỗi bước cố định. Không đi qua bus để không tạo object 20 lần/giây (AR-03).

Dữ liệu tần suất cao (`world:snapshot`, `entity:*`, `map:enter`, `time:pong`) không đi qua React: `game-socket.ts` đưa thẳng vào các system của Phaser. Chỉ `player:stats`, `chat:message`, `system:notice`, `kicked` mới được ghi vào store.

```ts
// apps/client/src/game/bridge/game-events.ts
export interface Vec2 { x: number; y: number }
export interface MinimapUpdate { self: Vec2; others: Vec2[]; portals: Vec2[]; mapWidth: number; mapHeight: number }
export interface GameEventMap {
  // Phaser → React
  'scene:map-loading': { mapId: string; progress: number };               // 0..1
  'scene:map-ready': { mapId: string; instanceId: string };              // tên map do HUD lấy từ vi.maps (A-221)
  'scene:transition': { phase: 'fade-out' | 'loading' | 'fade-in' | 'done' };
  'minimap:update': MinimapUpdate;                                        // ≤ 4 Hz
  // React → Phaser
  'ui:keyboard-capture': { source: 'window' | 'chat'; captured: boolean }; // cửa sổ mở (M3) hoặc ô chat đang gõ (M4) → khoá phím di chuyển (A-224)
  'ui:settings': { musicVolume: number; sfxVolume: number; showNames: boolean; controlMode: 'auto' | 'pc' | 'mobile' }; // 0..1: gain riêng của nhạc nền và của SFX (D-45)
  'ui:viewport': { cssWidth: number; cssHeight: number; landscape: boolean; dpr: number };
  'ui:sfx': { key: 'sfx_ui_click' };                                      // tiếng bấm nút trong màn Game (A-225)
}

type Handler<T> = (payload: T) => void;
export class TypedEventBus<M> {
  private readonly handlers: { [K in keyof M]?: Set<Handler<M[K]>> } = {};
  on<K extends keyof M>(type: K, fn: Handler<M[K]>): () => void {
    const set = this.handlers[type] ?? new Set<Handler<M[K]>>();
    set.add(fn);
    this.handlers[type] = set;
    return () => set.delete(fn);
  }
  emit<K extends keyof M>(type: K, payload: M[K]): void {
    this.handlers[type]?.forEach((fn) => fn(payload));
  }
  clear(): void { /* bỏ mọi handler (test); game tự huỷ từng đăng ký trong GameRuntime.dispose() */ }
}
export const gameEvents = new TypedEventBus<GameEventMap>();
```

### 6.4 Scene và system Phaser

Cấu hình game (`game/phaser-config.ts`): `type: Phaser.AUTO`, `pixelArt: true`, `roundPixels: true`, `disableContextMenu: true`, không bật physics engine của Phaser; `input: { keyboard: false, mouse: false, touch: false, gamepad: false }` và `audio: { noAudio: true }` vì bàn phím, cảm ứng (DOM) và Web Audio do client tự quản; `fps: { target: 60, smoothStep: false }` (bước cố định 50 ms của dự đoán dùng `performance.now()` riêng), không dùng `fps.limit` của Phaser (bộ giới hạn đó bỏ phần thời gian dư sau mỗi khung vẽ: màn 75–100 Hz chỉ vẽ nửa tần số, 144 Hz chỉ 48 khung/giây). Nhịp vẽ do `FramePacer` (`game/frame-pacer.ts`) quyết định, gắn vào `game.step` trong `callbacks.postBoot`: ước lượng tần số làm tươi từ trung vị 30 khoảng cách rAF gần nhất rồi vẽ mỗi n lượt rAF một lần, n = max(1, floor(Hz / 60 + 0,15)) có trễ ± 0,05; màn tới ≈ 113 Hz vẽ mọi khung, 120 Hz → 60, 144 Hz → 72, 165 Hz → 82,5, 240 Hz → 60 khung/giây, nhịp đều; lượt bị bỏ cộng thời gian vào delta của khung vẽ kế tiếp ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-232, A-271). `scale: { mode: Phaser.Scale.NONE, width: Math.round(cssW * DPR), height: Math.round(cssH * DPR), zoom: 1 / DPR }` với `DPR = Math.min(window.devicePixelRatio || 1, 2)`; khi resize/xoay màn hình gọi `game.scale.resize(Math.round(cssW * DPR), Math.round(cssH * DPR))` rồi `game.scale.setZoom(1 / DPR)`; không dùng `Phaser.Scale.RESIZE`/`FIT` vì zoom camera ở mục 18 đã nhân DPR.

| Scene | Vai trò |
|---|---|
| `boot-scene.ts` | GĐ1 không sinh trước texture nào (UI là CSS; texture map sinh theo manifest khi vào map): chỉ chạy `WorldScene` và `TransitionScene` (Transition bắt đầu ở trạng thái phủ kín). Texture nhân vật (3 tộc × 2 giới tính × ngoại hình) sinh lười lần đầu có entity hoặc preview cần, key có hậu tố `_g{0\|1}` (D-40, [ASSETS.md](ASSETS.md) mục 4.4, 4.5) |
| `world-scene.ts` | Tilemap + 4 layer, decor, entity, chạy các system theo thứ tự bên dưới |
| `transition-scene.ts` | Lớp phủ trên cùng: fade-out 300 ms, thanh tiến độ tải, fade-in 300 ms |

Thứ tự trong `WorldScene.update()` (scene cài đặt cổng `WorldPort` thuần TS của `game/runtime/ports.ts`; `GameRuntime` giữ mọi đăng ký socket/bridge):
1. `runtime.frame(performance.now())` → `prediction-system`: bước cố định 50 ms theo `performance.now()` (A-232); cộng dồn thời gian, vượt `CLIENT_MAX_STEPS_PER_FRAME × TICK_MS` (200 ms) thì đặt lại về 50 ms (tab vừa hiện lại, không gửi dồn). Khi cổng `sendInput` cho gửi (đang `ACTIVE`, cổng D-29 mở) và còn ≥ 50 ms: `input-system.sample()` → gửi `move:input` → `stepPlayer` cục bộ; cổng đóng (mất kết nối, chờ ack `map:ready`) thì ngừng bước. Giữa `map:enter` và lúc map mới dựng xong không bước và không reconcile (A-233, A-262).
2. Người chơi khác (P1-43): `RemotePresenter` (`game/runtime/remote-presenter.ts`) gộp `RemoteEntityStore` (mẫu server), `RemoteRoster` (texture nhân vật, sinh mới tối đa 2 texture mỗi frame) và `InterpolationSystem` (một `renderTick(now)` mỗi frame, đọc thuần từ đồng hồ vẽ `RenderClock` mà `ClockSync` duy nhất của phiên giữ (D-54), cùng `renderJumps()` để làm mượt cú nhảy của đồng hồ; `sampleAt` của `interpolate-samples.ts`; mục 9.3–9.5, [PROTOCOL.md](PROTOCOL.md) mục 7.4–7.5); `WorldScene` đồng bộ kết quả vào `EntityRegistry` (field `otherViews`, vì `Phaser.Scene` đã có `registry`): pool `PlayerView` cấp sẵn 32, entity `LINKDEAD` vẽ mờ alpha 0,5 ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-305, A-306).
3. Vị trí vẽ nhân vật mình = nội suy giữa 2 trạng thái dự đoán gần nhất (`alpha = accumulator / 50`) + offset làm mượt; đang fade-out/tải map thì giữ nguyên khung cuối (A-233).
4. `camera-system` (`game/systems/camera-system.ts`, hàm thuần `followCamera`): ngữ nghĩa origin (0, 0), camera tự bám nhân vật với deadzone giữa màn 10 % × 20 % khung nhìn, kẹp scroll trong map, làm tròn scroll theo pixel thiết bị; zoom = max(clamp(chiều cao CSS / 640, 1, 3), rộng CSS / rộng map, cao CSS / cao map) × DPR (A-219, A-220); không dùng `startFollow`/`setBounds`. Camera Phaser của `WorldScene` giữ origin 0,5 và nhận scroll đã quy đổi (`scenes/camera-adapter.ts`), tắt `roundPixels` của riêng camera này, vì culling tilemap của Phaser 3.90 tính theo `camera.worldView` (A-256). Sau đó `parallax-system` (`parallaxLayout`): lớp xa 0.15 luôn phủ kín khung nhìn, không lặp dọc; khung nhìn cao hơn 640 px thế giới thì lớp xa neo đáy và phần trời phía trên tô bằng màu dải trên cùng của lớp xa; lớp gần 0.45 neo đáy; `tileX/tileY` tính theo px thế giới (TileSprite chia cho `ART_SCALE`).
5. Đồng bộ nameplate (mình và người khác, cùng mẫu "tên · Cấp n"); `runtime.endFrame(now, sceneInfo)`: cập nhật trạng thái `__DW_DEBUG__` mỗi frame (chỉ khi dev: `debug-probe.ts` giữ số frame, thông tin phiên và `SmoothnessMeter` đo D-01, `debug-recorder.ts` dựng bản ghi; mục 16.3) và phát `minimap:update` qua `MinimapEmitter` (≤ 4 Hz, chỉ dựng payload khi tới hạn).

### 6.5 Vòng đời asset theo map

`map-asset-manifest.ts` khai báo `Record<MapId, { tilemapUrl: string; textures: TextureKey[] }>`. URL `.tmj` lấy bằng `import url from '@dw/shared/content/maps/dawn_village.tmj?url'`.

Điều phối bởi `game/runtime/map-transition.ts` (`MapTransition`); một `map:enter` mới huỷ lượt đang chạy (AbortController), chuỗi A→B→A trước khi hiện vẫn cân bằng tham chiếu.
1. Nhận `map:enter` → ngừng gửi `move:input` và `chat:send` (D-29, D-36; ô `chat-input` vẫn giữ chữ đang gõ), `TransitionScene` fade-out 300 ms song song với việc tải (bỏ qua khi `resume` và scene vẫn đúng map; fade bị ngắt giữa chừng chạy tiếp từ độ mờ hiện tại, A-259), xoá entity khác và buffer pending; hình nhân vật và camera giữ khung cuối, dự đoán đặt lại ở `spawn` khi map mới dựng xong (A-233). File `.tmj` của map được tải (`map-data-loader.ts`, chỉ khi nhận `map:enter`; 3 lần thử cách nhau 1 s) và giữ dữ liệu khi còn được tham chiếu; `world:snapshot`, `entity:*` tới trước khi dựng xong được giữ lại (A-234).
2. `needed = manifest[mapId].textures`; chỉ tải hoặc sinh phần chưa có trong `textures`. Mỗi key có bộ đếm tham chiếu `refCount`: `MapTextureLoader` (`game/assets/map-texture-loader.ts`) `acquire(mapId)` chạy ở bước 3 (sau khi tải `.tmj` và so version), nên lệch version hoặc tải lỗi thì không sinh texture nào (A-258).
3. So `mapVersion` trong `map:enter` với thuộc tính `version` của file `.tmj` đã bundle; lệch thì tải lại trang một lần vì client đã cũ (cờ `'map'`, A-223, [PROTOCOL.md](PROTOCOL.md) mục 5); khớp thì dựng tilemap và layer. Dựng lỗi xử lý như không tải được map (`game-error`, đóng socket, A-251, A-258).
4. Áp dữ liệu đã giữ, đổi nhạc nền (bài cũ giảm về 0 trong 300 ms rồi dừng, bài mới bắt đầu khi mẫu PCM đã sinh xong, không sớm hơn lúc bài cũ dừng; mẫu sinh theo lát trong thời gian rảnh, A-218, A-257), rồi gửi `map:ready`; không gửi lại `move:input` hay `chat:send` trước khi nhận ack `{ ok: true }`; nhận ack thì `connection` sang `active` và gửi lại ngay, không chờ snapshot (D-29, mục 13.1); fade-in 300 ms sau khi có cả ack lẫn `world:snapshot` đầu tiên (thứ tự nào cũng được).
5. Sau fade-in, `MapAssets.flushReleases()` thả mọi thứ của map cũ: `MapTextureLoader.release(oldMapId)` giảm `refCount` các key của map cũ, cache tilemap, dữ liệu `.tmj` và buffer nhạc nền cũ; key dùng chung (ví dụ `decor_tree`, `fx_portal`) vẫn giữ refCount ≥ 1 nên không bị gỡ; key về 0 thì `textures.remove(key)`, đồng thời `cache.tilemap.remove(oldMapKey)`. Texture nhân vật không thuộc manifest map: `CharacterTextureCache` quản lý (`ensureCharacterTexture`/`releaseCharacterTexture` trong `game/assets/game-texture-services.ts`, giải phóng sau 30 giây không còn entity dùng, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-172).

Âm thanh GĐ1 (D-45; key và bộ sinh ở [ASSETS.md](ASSETS.md) AS-009, AS-010, "Âm thanh GĐ1"):
- Mọi âm thanh sinh bằng code (Web Audio API) trong `game/assets/procedural/audio/`: mỗi map một nhạc nền `bgm_*` theo thuộc tính `music`, tiếng nhảy `sfx_jump` (nhân vật của mình bắt đầu nhảy) và tiếng bấm nút `sfx_ui_click`.
- Hai kênh gain riêng: kênh nhạc cho `bgm_*`, kênh hiệu ứng cho `sfx_*`. Giá trị 0..1 lấy từ `settings-store` (`musicVolume`, `sfxVolume`, lưu `localStorage`) và đi qua `ui:settings`; kéo thanh nào thì gain kênh đó đổi ngay, kênh kia giữ nguyên.
- Mọi âm thanh (nhạc nền và hiệu ứng) chỉ phát sau thao tác đầu tiên của người dùng (chính sách autoplay của trình duyệt): `AudioContext` được tạo sẵn ở tác vụ kế tiếp sau khi màn Game hiện (lúc Phaser khởi động, map còn đang tải) rồi `suspend()` ngay; handler của thao tác đầu tiên (keydown, mousedown, pointerup, touchend; capture, passive) chỉ gọi `resume()` và cho phát, không tạo context và không sinh mẫu (thao tác tới trước tác vụ chuẩn bị thì tạo context ngay trong handler); cú bấm "Vào game" không tính; trước đó không phát gì, không báo lỗi, sfx bị bỏ và nhạc chỉ được nhớ (mẫu được sinh sẵn) ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-217). Mã: `game/audio/` (`audio-engine.ts`, `audio-unlock.ts`, `music-channel.ts`, `synth-slices.ts`).
- Ở bước 4 phát nhạc nền theo `music` của map mới (cùng key với nhạc đang phát thì không phát lại; bài cũ giảm về 0 trong 300 ms rồi dừng, A-218); ở bước 5 chỉ giải phóng buffer nhạc nền của map cũ. `sfx_*` dùng chung mọi map, sinh một lần khi tạo AudioContext. Mẫu nhạc nền sinh theo lát (`requestIdleCallback`, `game/audio/synth-slices.ts`; ngân sách 4 ms mỗi lát, kiểm đồng hồ sau mỗi bước 2 048 mẫu nên một lát có thể vượt ngân sách tới một bước, đo trong Node bằng bộ sinh thật dài nhất ~5,3 ms; lát cuối còn chép mẫu vào AudioBuffer) ngay khi đã có AudioContext và bài được yêu cầu, kể cả trước thao tác đầu tiên; đổi bài khi bài trước còn sinh dở thì huỷ việc sinh dở (A-257). `sfx_jump` phát khi dự đoán bắt đầu một cú nhảy (không phát khi replay); `sfx_ui_click` phát cho mọi `<button>` trong màn Game trừ phần tử `data-sfx="off"` (nút nhảy cảm ứng) (A-225).

## 7. Luồng dữ liệu

Các sơ đồ dưới đây cho thấy thành phần nào tham gia. Thứ tự kiểm tra chi tiết và payload đầy đủ: [PROTOCOL.md](PROTOCOL.md) mục 2 và mục 8.

### 7.a Đăng nhập + refresh im lặng

```mermaid
sequenceDiagram
  autonumber
  participant U as Người chơi
  participant C as Client
  participant A as AuthController
  participant R as Redis
  participant P as PostgreSQL
  C->>A: GET /api/public/status
  A-->>C: maintenance, announcements, protocolVersion, minClientVersion
  C->>A: POST /api/auth/refresh, cookie dw_rt, giữ Web Lock dw-auth-refresh
  alt cookie hợp lệ
    A->>R: rate limit refresh theo IP
    A->>A: kiểm định dạng và MAC HMAC-SHA256 của token, D-43
    A->>P: đọc auth_sessions theo sid, so gen với currentGen, kiểm ban và bảo trì, rồi xoay vòng bằng compare-and-swap
    A-->>C: 200 accessToken, account và Set-Cookie dw_rt mới
    C->>C: chuyển sang CharacterSelect
  else không có cookie, MAC sai, phiên hết hạn hoặc bị thu hồi
    A-->>C: 401 REFRESH_INVALID, chuyển sang Login
    U->>C: nhập login, password, rememberMe
    C->>A: POST /api/auth/login
    A->>R: rate limit theo IP, kiểm tra auth:lock:acc
    A->>P: tìm account, argon2id verify bất đồng bộ
    alt sai mật khẩu
      A->>R: INCR auth:fail:acc, đủ 5 lần thì đặt auth:lock:acc 15 phút
      A->>P: audit đăng nhập thất bại
      A-->>C: 401 INVALID_CREDENTIALS
    else đúng
      A->>R: DEL auth:fail:acc
      A->>P: tạo auth_sessions, audit đăng nhập thành công
      A-->>C: 200 accessToken, account và Set-Cookie dw_rt
    end
  end
  loop trước khi access token hết hạn 60 giây
    C->>A: POST /api/auth/refresh
    A-->>C: accessToken mới và cookie mới
    Note over C: account khác tabAccountId thì đăng xuất cục bộ (D-27)
  end
```

JWT sống 15 phút. Cookie `dw_rt`: có "ghi nhớ" thì `Max-Age` bằng thời gian còn lại của phiên (30 ngày lúc đăng nhập, không gia hạn khi xoay), không thì là cookie phiên, server giới hạn 12 giờ (D-12). Mọi lệnh refresh của mọi tab được tuần tự hoá bằng Web Locks API (`navigator.locks.request('dw-auth-refresh', ...)`) cộng một promise single-flight trong mỗi tab. Server không có khoảng ân hạn: token có MAC đúng nhưng thuộc thế hệ cũ (`gen < currentGen`, cách bao nhiêu vòng cũng vậy) là thu hồi cả `sid` ngay; MAC sai chỉ trả 401, không thu hồi; refresh bị từ chối vì `BANNED` (403) hay bảo trì (503) không xoay token nên token cũ vẫn dùng được (D-12, D-43, [PROTOCOL.md](PROTOCOL.md) mục 10.5); việc tuần tự hoá giữa các tab hoàn toàn do client đảm nhận. Request refresh không có hạn phía client (QA-P1-14, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-355): chỉ phản hồi hoặc lỗi mạng của trình duyệt kết thúc nó, và mọi người gọi dùng chung một request, nên cookie không bao giờ bị gửi lại trong lúc đang chờ ([PROTOCOL.md](PROTOCOL.md) mục 2.4, 10.5). Phản hồi tới sau khi phiên của tab đã đổi là kết quả cũ, không ghi đè phiên hiện tại; đăng nhập, đăng ký và đăng xuất chờ refresh đang chạy (tối đa 15 s, quá hạn báo `NETWORK` mà không gửi) rồi gửi request trong Web Lock `dw-auth-refresh` (`AuthClient.runExclusive`). Tài khoản đang khoá trả 429 `TOO_MANY_ATTEMPTS` với câu chung "Thử lại sau ít phút" (D-13). Khoá tạm này chỉ chặn `POST /api/auth/login`: refresh vẫn xoay bình thường và socket đang mở không bị đá, vì "khoá tài khoản" của D-43 chỉ là `BANNED` (D-44).

### 7.b Chọn nhân vật → vào map → snapshot

```mermaid
sequenceDiagram
  participant C as Client
  participant G as GameGateway /game
  participant R as Redis
  participant P as PostgreSQL
  participant W as World tick
  C->>G: connect, auth gồm token, characterId, protocolVersion 1, clientVersion
  G->>R: rate limit kết nối theo IP và tài khoản (D-28), auth:revoked:sid
  G->>P: account (status, role) và character thuộc account
  alt bị từ chối
    G-->>C: connect_error với err.data.code
  else hợp lệ
    G->>R: HGETALL presence:acc
    Note over G: còn socket cũ thì kick LOGGED_IN_ELSEWHERE, xem 7.f
    G->>R: HSET presence:acc, ZADD online:chars
    G->>W: tạo PlayerEntity ở trạng thái LOADING
    G-->>C: session:welcome với resumed false
    G-->>C: map:enter dawn_village, reason login
    Note over C: fade-out, tải asset, dựng WorldScene
    C->>G: map:ready mapId, instanceId (ack)
    G->>W: ACTIVE và readyReceived true ngay trong handler, socket vào room map:dawn_village:1, đặt lại view
    G-->>C: ack ok true (PROTOCOL.md mục 5.4)
    Note over C: connection sang active ngay khi nhận ack, từ đây mới gửi lại move:input và chat:send (D-29)
    Note over W: spawn, stats, notice đi ở bước 4b của tick kế tiếp
    W-->>C: entity:spawn toàn bộ AOI
    W-->>C: player:stats
    W-->>C: system:notice cho thông báo đang hiệu lực
    loop mỗi SNAPSHOT_EVERY_N_TICKS tick
      W-->>C: world:snapshot tick, ackSeq, self, entities
    end
  end
```

### 7.c Input → mô phỏng → snapshot → reconciliation

```mermaid
sequenceDiagram
  participant IS as InputSystem
  participant PS as PredictionSystem
  participant MV as MovementService
  participant L as GameLoop
  loop mỗi bước cố định 50 ms ở client
    IS->>PS: buttons LEFT=1 RIGHT=2 JUMP=4 WALK=8
    PS->>MV: move:input [seq, buttons]
    PS->>PS: stepPlayer cục bộ, lưu state sau bước vào history
  end
  MV->>MV: token bucket 30/s sức chứa 60, zod, kiểm seq, hàng đợi tối đa 20
  loop mỗi tick 50 ms ở server
    L->>L: ngân sách cộng 1, xử lý tối đa 3 input bằng stepPlayer
    L-->>PS: world:snapshot [tick, ackSeq, self, entities]
    PS->>PS: state bằng self, bỏ pending có seq nhỏ hơn hoặc bằng ackSeq
    PS->>PS: replay pending, đo sai số, làm mượt hoặc snap
  end
```

### 7.d Chuyển map qua portal (có fade)

```mermaid
sequenceDiagram
  participant C as Client
  participant T as TransitionScene
  participant W as World tick
  participant O as Người chơi khác
  W->>W: hitbox chồng portal to_windy_meadow, còn cooldown 1 s thì bỏ qua, kiểm minLevel và chỗ ở map đích
  alt chưa đạt minLevel hoặc map đích hết chỗ
    W->>W: đẩy lùi khỏi portal
    W-->>C: system:notice kind warning
  else đạt
    W-->>O: entity:despawn ở khu cũ
    W->>W: rời room cũ, chọn khu đích, đặt spawn from_dawn_village, LOADING
    W->>W: xếp lịch lưu map mới và vị trí spawn
    W-->>C: map:enter windy_meadow, reason portal
    C->>T: fade-out 300 ms, khoá input, xoá pending
    T->>T: tải phần asset còn thiếu theo manifest, dựng map
    C->>W: map:ready (ack)
    Note over W: map:ready khớp thì ACTIVE ngay trong handler rồi mới ack, quá MAP_READY_TIMEOUT_MS 15000 thì tick tự ACTIVE
    W-->>C: ack ok true
    W-->>O: entity:spawn tới người trong AOI ở khu mới
    W-->>C: entity:spawn theo AOI, player:stats, world:snapshot
    C->>T: fade-in 300 ms, giải phóng texture map cũ
  end
```

### 7.e Reconnect trong thời gian grace

```mermaid
sequenceDiagram
  participant C as Client
  participant G as GameGateway
  participant W as World
  participant R as Redis
  Note over C,G: mất kết nối không chủ động (mọi lý do trừ client namespace disconnect, D-26)
  G->>W: entity chuyển LINKDEAD, xoá hàng đợi input, hẹn gỡ sau 10 s (D-10)
  W->>W: input trung tính (D-35), người khác thấy rơi xuống nếu đang trên không rồi đứng yên, cờ LINKDEAD bật
  C->>C: ngừng gửi input, xoá pending, hiện reconnect-overlay
  loop lịch nối lại D-55 theo mục 13.2
    C->>C: auth() lấy access token còn hạn, refresh nếu cần
    C->>G: connect
  end
  alt nối lại trong 10 s
    G->>W: tìm entity theo accountId và characterId, huỷ hẹn gỡ, gắn socket mới, seq về 0
    G-->>C: session:welcome với resumed true
    G-->>C: map:enter, reason resume
    C->>G: map:ready
    W-->>C: entity:spawn theo AOI, player:stats, world:snapshot
  else quá 10 s
    W->>W: lưu DB, xoá entity, entity:despawn tới người khác
    W->>R: DEL presence:acc, ZREM online:chars
    G-->>C: lần nối sau nhận session:welcome với resumed false, nạp lại từ DB
  end
```

### 7.f Đăng nhập trùng → kick phiên cũ

```mermaid
sequenceDiagram
  participant A as Tab A socket S1
  participant B as Trình duyệt B socket S2
  participant G as GameGateway
  participant W as World
  participant R as Redis
  B->>G: connect cùng tài khoản
  G->>R: HGETALL presence:acc
  R-->>G: socketId S1, characterId X
  G-->>A: kicked LOGGED_IN_ELSEWHERE
  G->>A: server ngắt S1, đánh dấu S1 là superseded
  Note over A: không tự nối lại, hiện kicked-dialog
  alt S2 chọn cùng nhân vật X
    G->>W: gắn S2 vào entity X, giữ trạng thái vật lý RAM, xoá hàng đợi input và đặt lại seq
    G-->>B: session:welcome với resumed true, map:enter reason resume
  else nhân vật khác
    W->>W: lưu và gỡ entity X, despawn tới người khác
    G->>W: tạo entity mới từ DB
    G-->>B: session:welcome với resumed false, map:enter reason login
  end
  G->>R: HSET presence:acc với socketId S2
  Note over G: handler disconnect của S1 bỏ qua vì S1 đã superseded
```

Một socket game cho mỗi tài khoản (D-10). Mọi kết nối của một tài khoản được xử lý tuần tự bằng khoá trong tiến trình theo `accountId`, và kết nối mới luôn thay kết nối cũ, nên không bao giờ có 2 entity của cùng một nhân vật.

## 8. Game loop server

### 8.1 Thông số

| Thông số | Giá trị | Nguồn |
|---|---|---|
| Tần số tick | 20 Hz, `TICK_MS=50`, `TICK_SEC=0.05` | `@dw/shared/constants/game.ts` |
| Snapshot | mỗi `SNAPSHOT_EVERY_N_TICKS` tick (mặc định 1, tức 20 snapshot/s) | env (D-09) |
| Autosave | mỗi `AUTOSAVE_INTERVAL_MS=10000` cho nhân vật "bẩn", rải đều theo slot | env (D-02) |
| Cảnh báo tick chậm | > 25 ms ghi log `tick.slow`; > 50 ms đếm `tick.overrun`; mỗi log tối đa 1 dòng/giây kèm `count` (A-207, A-239) | D-05 |
| Tiêu chí GĐ1 | 20 bot/1 map → 20 ± 1 Hz, p99 ≤ 25 ms; không tick nào > 50 ms vì ghi DB | D-05, TC-P1-PERF-06 |
| Bắt kịp | tối đa `MAX_CATCH_UP_TICKS=3` tick dồn; chậm hơn thì bỏ tick, tăng `tick.skipped`, `tick` vẫn cộng số tick bị bỏ và entity `ACTIVE` có `readyReceived = true` được cộng ngân sách di chuyển tương ứng (trần 25, D-35) | AR-24, AR-33 |

Mọi việc tốn thời gian đều chạy **ngoài** tick: query Prisma (async), Redis, argon2 (chỉ dùng `hash`/`verify` async của `@node-rs/argon2`, chạy trên thread pool, cấm bản `*Sync`), gửi mail. Handler `move:input` chỉ validate rồi đẩy vào hàng đợi; handler `map:ready` chỉ đổi vòng đời sang `ACTIVE`, tắt cờ `LINKDEAD`, cho socket vào room, đặt lại `view`, bật `activationPending` và đặt `readyReceived = true` rồi ack (entity đã `ACTIVE` vì server tự kích hoạt hoặc gửi trùng thì chỉ đặt `readyReceived = true` rồi ack, D-36); `entity:spawn` và `player:stats` đi ở bước 4b của tick kế tiếp (mục 7.b, [PROTOCOL.md](PROTOCOL.md) mục 5.4); không handler nào sửa trạng thái vật lý.

### 8.2 Thứ tự thao tác mỗi tick

```
runTick(tick, now):
  t0 = performance.now()
  1. Lifecycle   : entity có socket ở LOADING, hoặc LINKDEAD vừa gắn socket mới, mà quá MAP_READY_TIMEOUT_MS (15000)
                   kể từ mapEnterSentAt chưa nhận map:ready → kích hoạt như handler map:ready, readyReceived vẫn false
                   (map:ready khớp đã kích hoạt ngay trong handler trước khi ack, PROTOCOL.md 5.4);
                   entity không socket (LINKDEAD, hoặc LOADING mất socket) hết grace (now ≥ linkdeadUntil) mà tài khoản
                   không giữ khoá handshake → hoãn lưu + gỡ tới ngay sau tick (ctx.defer, A-288); tài khoản đang giữ khoá
                   thì bỏ qua tick này, handshake đó resume hoặc thay thế entity (A-287); gỡ entity đã đánh dấu rời game
  1b. Metrics dev : chỉ NODE_ENV=development (P1-35): ghi độ sâu hàng đợi input (mục 9.1) của mỗi entity ACTIVE đã gửi
                   map:ready vào phân bố `inputQueueDepthCounts` (bước `input-depth` của GameLoopService, A-360);
                   môi trường khác không làm gì
  2. Với mỗi MapInstance (theo thứ tự MAP_IDS rồi instanceNo tăng dần, không so chuỗi instanceId, A-211),
     với mỗi entity ACTIVE/LINKDEAD (theo eid tăng dần):
       2a. Movement : processInputsForTick(p) — ngân sách, input, stepPlayer (mục 9.1); LINKDEAD hoặc readyReceived = false chạy input trung tính, không tính ngân sách (D-35); entity LOADING không được duyệt, đứng yên tại spawn của map:enter (PROTOCOL.md 7.2)
       2b. Biên map : rơi khỏi đáy → ACTIVE: đưa vào danh sách chuyển tới chính khu đó (giữ nguyên khu, D-38), spawn `default`, `map:enter { reason: 'respawn' }` (A-81, PROTOCOL.md 5.8);
                      LINKDEAD (D-39): đặt lại ngay về spawn `default` của khu hiện tại, vx = vy = 0, đặt dirty, giữ LINKDEAD, không qua
                      LOADING, không gửi map:enter; client nhận vị trí mới qua map:enter { reason: 'resume' } khi nối lại hoặc
                      world:snapshot đầu tiên sau khi kích hoạt (snap, PROTOCOL.md 7.6)
       2c. Portal   : chỉ xét entity ACTIVE; LINKDEAD chồng portal thì bỏ qua (không chuyển, không đẩy lùi, không thông báo, D-39).
                      ACTIVE: hitbox chồng portal → còn trong PORTAL_COOLDOWN_MS (portalCooldownUntil = now + 1000, đặt mỗi lần
                      gửi map:enter) thì bỏ qua, không đẩy lùi, không thông báo; cấp < minLevel thì đẩy lùi (đặt x
                      sát ngoài hình chữ nhật portal ở phía x đầu tick, vx = 0) + system:notice warning tối đa 1 lần
                      mỗi PORTAL_COOLDOWN_MS (D-38); còn lại → đưa vào danh sách chuyển
  3. Transfers   : thực hiện chuyển map đã gom ở 2b và 2c (mục 7.d; respawn cũng qua LOADING và giữ nguyên khu hiện tại); cấu trúc khu chỉ thay đổi
                   ở bước này; portal tới map đã đủ MAX_INSTANCES_PER_MAP khu đầy thì huỷ chuyển, đẩy lùi
                   + system:notice warning như nhánh minLevel ở 2c (D-38, mục 10.1)
  4. Với mỗi MapInstance:
       4a. AOI      : cập nhật ô lưới của entity đã di chuyển, tính vào/ra tầm (mục 10)
       4b. Gửi      : với từng người ACTIVE: entity:despawn → entity:spawn → nếu activationPending: player:stats,
                      system:notice (lần kích hoạt đầu của kết nối có resumed=false; mỗi thông báo maintenance kèm ngay
                      chat:message kênh system cùng nội dung, A-294), xoá cờ
                      → world:snapshot (nếu tick % SNAPSHOT_EVERY_N_TICKS == 0);
                      bộ đệm ghi engine.io của người đó > 20 packet thì bỏ qua snapshot tick này (đếm `snapshotsSkipped`, P1-35)
  5. Autosave    : AutosavePhase: entity bẩn (mọi vòng đời) có slot thuộc các tick từ lần chạy trước tới tick này
                   (gồm slot của tick bị bỏ, tối đa SAVE_SLOTS, A-295) → chụp dữ liệu → enqueue ghi async (không await),
                   xoá dirty; lệnh ghi DB luôn bắt đầu sau khi tick đã xong
  6. Housekeeping (khi tick % 20 == 0): kiểm IDLE_TIMEOUT_MS; huỷ khu trống (AR-11)
  7. Metrics     : dur = performance.now() − t0 → histogram + bộ đếm cộng dồn (MetricsTotals); dur > 25 → warn
                   `tick.slow { tick, durMs, count, entities }` (tối đa 1 dòng/giây, `count` = số lần, A-207; byte xem
                   dòng log `metrics`); dur > 50 → thêm `tick.overrun` cùng các trường (A-239)
```

Mỗi phase chạy trong `try/catch` riêng: lỗi ghi `tick.error { tick, phase }`, các phase sau của cùng tick (kể cả bước 4) vẫn chạy; việc hoãn (`ctx.defer`: kick `INPUT_OVER_BUDGET`/`IDLE_TIMEOUT`, gỡ entity) chạy sau khi tick xong (`inTick = false`), nên cấu trúc khu không đổi trong lúc duyệt (A-199, A-239). Gỡ entity ngoài tick (rời game, kick, đăng nhập đè, xoá nhân vật) chạy ngay trong handler; người khác nhận `entity:despawn` ở bước 4 của tick kế tiếp.

Socket.IO giữ đúng thứ tự emit trên cùng một socket, nên trong một tick client luôn nhận `entity:despawn` → `entity:spawn` → `world:snapshot` ([PROTOCOL.md](PROTOCOL.md) mục 2.7, 6.5). Chat bản đồ được phát ngay trong handler, không chờ tick, vì không ảnh hưởng mô phỏng.

### 8.3 Scheduler bù trôi

```ts
// apps/server/src/modules/world/drift-corrected-scheduler.ts (rút gọn)
import { TICK_MS } from '@dw/shared';
import { MAX_CATCH_UP_TICKS } from './world.constants'; // 3

export interface SchedulerClock { now(): number; setTimeout(fn: () => void, ms: number): unknown; clearTimeout(h: unknown): void }
// realSchedulerClock: performance.now() + setTimeout(...).unref() (timer không giữ tiến trình sống); test dùng đồng hồ giả

export class DriftCorrectedScheduler {
  private handle: unknown = null;
  private nextAt = 0;
  private tickNo = 0;
  private isRunning = false;

  constructor(
    private readonly runTick: (tick: number, nowMs: number, slotAtMs: number) => void,
    private readonly onSkip: (skippedTicks: number, tick: number) => void,
    private readonly clock: SchedulerClock = realSchedulerClock,
    private readonly maxCatchUp: number = MAX_CATCH_UP_TICKS,
  ) {}

  start(): void {
    if (this.isRunning) return;
    this.isRunning = true;
    this.nextAt = this.clock.now() + TICK_MS;
    this.arm();
  }

  /** Dừng sau tick hiện tại (tick chạy đồng bộ nên không bao giờ bị cắt giữa chừng). Gọi nhiều lần không sao. */
  stop(): void {
    this.isRunning = false;
    if (this.handle !== null) this.clock.clearTimeout(this.handle);
    this.handle = null;
  }

  private arm(): void {
    this.handle = this.clock.setTimeout(this.fire, Math.max(0, this.nextAt - this.clock.now()));
  }

  private readonly fire = (): void => {
    this.handle = null;
    if (!this.isRunning) return;
    let ran = 0;
    while (this.isRunning && this.clock.now() >= this.nextAt && ran < this.maxCatchUp) {
      this.tickNo += 1;
      const slotAtMs = this.nextAt;               // mốc lý thuyết của tick này (A-195: tickFloat tuyến tính)
      this.runTick(this.tickNo, this.clock.now(), slotAtMs);
      this.nextAt += TICK_MS;                     // cộng từ mốc lý thuyết, không cộng từ "now" → không trôi
      ran += 1;
    }
    if (!this.isRunning) return;
    const behind = this.clock.now() - this.nextAt;
    if (behind >= this.maxCatchUp * TICK_MS) {    // sau lượt chạy dồn vẫn trễ ≥ 3 tick (A-239)
      const skipped = Math.floor(behind / TICK_MS); // treo lâu (GC, debugger): bỏ tick, không dồn vô hạn
      this.nextAt += skipped * TICK_MS;
      this.tickNo += skipped;                     // tick bám đồng hồ: snapshot và time:pong không trôi
      this.onSkip(skipped, this.tickNo);
    }
    this.arm();                                   // trễ < 3 tick: lần thức kế tiếp (hẹn 0 ms) chạy dồn tiếp
  };
}
```

`GameLoopService` giữ mốc lý thuyết của tick gần nhất (`slotAtMs`, cộng k × 50 ms khi bỏ k tick) để tính `tickFloat` cho `session:welcome`/`time:pong` ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-195). `tick` bám đồng hồ: tăng 1 mỗi tick đã chạy và cộng thêm số tick bị bỏ, nên tick trong snapshot, `time:pong` và `session:welcome` không trôi so với thời gian thực; client không phải neo lại sau khi server bỏ tick. `onSkip(k)` (AR-33): tăng metric `tick.skipped` thêm k; mọi entity `ACTIVE` có `readyReceived = true` được cộng `input.budget = Math.min(INPUT_BUDGET_MAX, input.budget + k)` để input dồn trong lúc treo được step bù tối đa `MAX_INPUTS_PER_TICK` bước/tick, tổng số bước vẫn ≤ số tick đồng hồ + 5 (D-35) ([PROTOCOL.md](PROTOCOL.md) mục 7.2); bước 5 (persistence) của tick kế tiếp xử lý luôn các slot autosave của k tick bị bỏ.

### 8.4 Ngân sách tick (20 bot trên 1 map, D-05)

| Bước | Mục tiêu p99 | Ghi chú |
|---|---|---|
| Lifecycle + input + `stepPlayer` (20 × ≤ 3 bước) | ≤ 1 ms | Hàm thuần, không cấp phát lớn |
| Portal + biên map | ≤ 0.2 ms | AABB với vài portal |
| AOI (20 × ≤ 20 cặp, lưới 512 px) | ≤ 0.5 ms | Tính lại mỗi tick |
| Encode + emit snapshot (20 × ~480 B) | ≤ 5 ms | Tốn nhất: `JSON.stringify` của Socket.IO |
| Persistence enqueue | ≤ 0.1 ms | Chỉ chụp object nhỏ, không await |
| **Tổng** | **≤ 25 ms p99**, kỳ vọng 2–7 ms | Đo ở `MetricsService` (mục 16) |

### 8.5 Autosave rải đều

- `SAVE_SLOTS = AUTOSAVE_INTERVAL_MS / TICK_MS = 200`. Mỗi entity có `saveOffsetTick = fnv1a32(characterId) % SAVE_SLOTS` ([DATABASE.md](DATABASE.md) mục 11.4). Ở tick t, chỉ entity có `saveOffsetTick === t % SAVE_SLOTS` và `dirty === true` mới được lưu (`AutosavePhase` xử lý cả slot của các tick scheduler đã bỏ, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-295). Mỗi nhân vật được lưu tối đa mỗi 10 s và tải ghi chia đều ra 200 tick (AR-25).
- Bước 5 chỉ **chụp** các cột do RAM sở hữu (`mapId`, toạ độ, `facing`, HP/KI, level, EXP, power, potential...; **không bao giờ** gồm `gold`, `gems`) thành object bất biến rồi `PersistenceService.enqueue(snapshot)`, sau đó xoá cờ `dirty`. Nhân vật đã bị xoá mềm thì lệnh ghi trả `'gone'` và entity bị gỡ.
- `PersistenceService` ghi bằng `prisma.character.updateMany({ where: { id, deletedAt: null } })`, `count = 0` thì trả `'gone'` ([DATABASE.md](DATABASE.md) mục 11.4); autosave tối đa 4 lệnh ghi song song, `flushAll()` lúc tắt server (mục 8.6) tối đa 10 lệnh song song. Mỗi nhân vật chỉ có một lệnh ghi đang chạy (single-flight); có bản mới trong lúc đang ghi thì giữ bản mới nhất và ghi ngay sau. Ghi lỗi không đặt lại `dirty`: `PersistenceService` giữ bản chụp mới nhất và tự thử lại với backoff (mục 11.3, A-242); thay đổi mới đặt lại `dirty` và slot kế tiếp thay bản chờ bằng bản mới hơn (A-295). Autosave không đọc và không tăng cột `version`.
- Lưu ngay, không chờ slot: khi đổi map, rời game, hết grace, bị kick, tắt server, công cụ dev đổi chỉ số (mục 12).

### 8.6 Tắt server êm (SIGINT, SIGTERM, SIGHUP, SIGBREAK)

`app.enableShutdownHooks(['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK'], { useProcessExit: true })` (`app.factory.ts`); `main.ts` gọi `armShutdownWatchdog` và `armShutdownExitCode` (`src/shutdown-watchdog.ts`) trước `listen`, sau khi listen ghi log `server.listening { port, pid }`. Nest chạy `onModuleDestroy` → `beforeApplicationShutdown(signal)` → `dispose()` (đóng Socket.IO, HTTP) → `onApplicationShutdown` → `process.exit(0)`; tín hiệu thứ hai trong lúc đang tắt bị bỏ qua. `GameShutdownService` (`modules/session/game-shutdown.service.ts`) chạy theo thứ tự dưới đây, mỗi bước trong `try/catch` riêng (lỗi → `shutdown.step_failed { step, error }`, bước sau vẫn chạy):
0. `onModuleDestroy` đóng `ShutdownGate` ngay (hook sớm nhất). Từ đây ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-296): engine.io từ chối mọi handshake mới bằng HTTP 403 (`gateAllowRequest` trong `GameIoAdapter`), client thấy `connect_error` không có `data` nên tự thử lại theo backoff, không tính vào bộ đếm `INTERNAL` (A-249); handshake namespace đang chạy dở bị từ chối `INTERNAL` trước mọi thay đổi trạng thái (trước bước 0 của `HandshakeService` và ở dòng đầu `SessionAttacher.attachSync`); gói C→S của socket đang mở bị bỏ ở bước 0 của pipeline ([PROTOCOL.md](PROTOCOL.md) mục 3.4; gói có hàm ack nhận `{ ok: false, code: 'INTERNAL' }`), không tính vi phạm; handler `disconnect` và bước gỡ socket mồ côi không gỡ entity (bước 3 lưu mọi entity). Log `shutdown.begin { signal, sockets, entities }` (`signal` = `'close'` khi gọi `app.close()` không kèm tín hiệu).
1. Gửi `system:notice { kind: 'maintenance', text: 'Máy chủ đang khởi động lại. Bạn sẽ được kết nối lại tự động.' }` (không `ttlMs`) tới mọi socket `/game`, kèm ngay bản chép `chat:message { channel: 'system' }` (A-294, A-297); `httpServer.close()` để ngừng nhận TCP mới. REST đang chạy dở được phép xong.
2. Dừng làm mới presence, `scheduler.stop()` (tick đang chạy luôn chạy hết vì đồng bộ). Từ đây entity đứng yên.
3. Chụp và lưu **mọi** entity (ACTIVE, LINKDEAD, LOADING) qua `PersistenceService.flushAll()`, chờ tối đa 10 s (`SHUTDOWN_FLUSH_TIMEOUT_MS`). Bản nào chưa lưu được thì ghi log mức `error` `persistence.unsaved_on_shutdown` kèm `characterId, mapId, x, y` và mọi cột RAM sở hữu (`runtimeSnapshotLogFields`) để khôi phục tay (AR-13); log `shutdown.flushed { saved, unsaved, ms }`. Kết quả bước này ghi vào `ShutdownOutcome` (`modules/session/shutdown-outcome.ts`): còn bản chưa lưu, hoặc bước lưu ném lỗi giữa chừng, là mất dữ liệu (D-52). Trường cấp nhân vật trong log tên `charLevel` vì `level` là mức log của pino.
4. Gửi `kicked { reason: 'SERVER_SHUTDOWN' }` tới mọi socket (mỗi lần ghi audit `session.kick`, A-209), sau đó `io.disconnectSockets(true)`.
5. Xoá presence của tiến trình này (các `presence:acc:{accountId}` có `instanceId = GAME_INSTANCE_ID`, kể cả của entity LINKDEAD), `ZREM online:chars`. Bước 5b: xả audit đang chờ để audit `session.kick` vào DB trước khi ngắt PostgreSQL; hook `beforeApplicationShutdown` của `AuditService` (chạy cuối cùng vì module audit là global) xả nốt các dòng ghi sau bước 5b nhưng chỉ chờ phần còn lại của cùng hạn 1 500 ms (bước 5b đã quá hạn thì không chờ nữa), còn dòng treo thì ghi `audit.flush_timeout { pending }`. Hook `beforeApplicationShutdown` của `PasswordResetService` (chạy sau `GameShutdownService`: Nest gọi hook của các module cùng khoảng cách theo thứ tự đăng ký ngược) chờ yêu cầu quên mật khẩu đang chạy nền ≤ 1 500 ms, quá hạn ghi `auth.password_reset.flush_timeout { pending }` và đi tiếp (SMTP trả lời chậm có thể giữ một lần gửi hơn 20 s).
6. Log `shutdown.complete { ms, unsaved, exitCode }`; Nest đóng Socket.IO/HTTP rồi Prisma, Redis, transport mail và gọi `process.exit(0)`. Listener `exit` của `armShutdownExitCode` đổi mã 0 thành **1** khi `ShutdownOutcome` báo mất dữ liệu ([DECISIONS.md](DECISIONS.md) D-52, A-298): mã 0 chỉ khi tắt êm và lưu đủ. Lỗi trong hook → Nest ghi log và thoát mã 1.
7. Chốt chặn: quá 15 s tính từ lúc nhận tín hiệu thì log `shutdown.timeout` và `process.exit(1)` (AR-26, `src/shutdown-watchdog.ts`).

Hạn từng bước (A-300): flush ≤ 10 000 ms, xoá presence ≤ 1 500 ms, xả audit ≤ 1 500 ms tính chung cho bước 5b và hook của `AuditService`, chờ yêu cầu quên mật khẩu ≤ 1 500 ms (hook của `PasswordResetService`); tổng các hạn chờ ≤ 14 500 ms. Đóng Socket.IO/HTTP và ngắt PostgreSQL/Redis/mail không có hạn riêng mà dùng phần còn lại của chốt 15 s; khi PostgreSQL hoặc Redis treo, các bước này có thể vượt chốt và watchdog thoát mã 1 (`shutdown.timeout`). `app.close()` trong integration test chạy đúng chuỗi hook này nhưng không gọi `process.exit`.

Windows (A-298, A-299): Ctrl+C trong console đang chạy server là `SIGINT` (tắt êm), Ctrl+Break là `SIGBREAK`, đóng cửa sổ console là `SIGHUP` (Windows tự buộc dừng sau khoảng 10 s nên flush có thể bị cắt). `process.kill` và `taskkill` không kèm `/F` không gửi được tín hiệu êm tới một tiến trình console; một tiến trình khác chỉ gửi được Ctrl+C thật nếu gắn vào chính console của server (`AttachConsole` + `GenerateConsoleCtrlEvent(CTRL_C_EVENT)`, cách demo M4 tự động hoá Ctrl+C khi server chạy trong console riêng). `taskkill /F /PID <pid>` (pid lấy từ log `server.listening`) là sập. `pnpm dev` + Ctrl+C đi qua `concurrently -k` và `node --watch-path` nên tương đương sập (lệch ≤ 1 chu kỳ lưu). Cách tắt êm được hỗ trợ cho demo NT1-31: `pnpm build` một lần rồi chạy trực tiếp `node --enable-source-maps dist/main.js` trong `apps/server` (hoặc `pnpm --filter @dw/server start` ở gốc repo) ở terminal PowerShell/cmd riêng và nhấn Ctrl+C; cả hai đã được kiểm khi tích hợp M4: log `shutdown.complete`, mã thoát 0 (A-299). Integration NT1-31 (`test/persistence-process.int-spec.ts`) chạy bản build làm tiến trình con: "sập" là `child.kill('SIGKILL')`, "tắt êm" là tên tín hiệu gửi qua IPC tới file nạp trước `test/support/ipc-signal-bridge.cjs`, file này phát lại thành sự kiện tín hiệu trong chính tiến trình con (A-301); ca D-52 cho server con đi tới PostgreSQL qua `TcpProxy` rồi cắt proxy trước khi gửi tín hiệu (PostgreSQL chết mà không dừng container dùng chung) và đòi mã thoát 1, log error đúng nhân vật chưa lưu; `pnpm --filter @dw/server test:int` vì vậy build server trước khi chạy Vitest.

Vì entity đã đứng yên trước khi lưu, vị trí nạp lại lệch ≤ 1 tile. Khi server sập, độ lệch không vượt quãng đường của 1 chu kỳ lưu, tối đa 220 px/s × 10 s = 2200 px (D-02).

## 9. Netcode

### 9.1 Xử lý input có ngân sách di chuyển (server, D-35)

Nguồn sự thật: [PROTOCOL.md](PROTOCOL.md) mục 7.1–7.2 (`modules/movement/input-processor.ts`). Giả mã `onMoveInput`/`processInputsForTick`: [PROTOCOL.md](PROTOCOL.md) mục 7.2 (nguồn sự thật duy nhất, không chép lại ở đây). Ở mức kiến trúc, việc **nhận** input chạy trong handler socket còn việc **mô phỏng** chỉ chạy trong tick:

| Pha | Chạy ở | Việc làm |
|---|---|---|
| Nhận | Handler `move:input` (`session` → `movement`) | Middleware theo [PROTOCOL.md](PROTOCOL.md) mục 3.4: allowlist → cổng trạng thái → token bucket 30/s, sức chứa 60 (D-35) → zod → luật nghiệp vụ. **Chưa ở trong map** (`readyReceived = false`, D-36: server chưa nhận `map:ready` cho `map:enter` gần nhất, gồm trước `map:ready` đầu tiên của kết nối, đang `LOADING`, và cả khi server đã tự kích hoạt entity sau `MAP_READY_TIMEOUT_MS` nhưng chưa nhận `map:ready`): `move:input` bị bỏ lặng lẽ ngay tại cổng trạng thái, không qua rate limit hay zod, không xếp hàng, không cập nhật `lastAcceptedSeq`, không tính vi phạm, không gửi `error` (D-29, D-36). **Đã ở trong map** (`readyReceived = true`): hợp lệ khi `seq > lastAcceptedSeq` (tăng ngặt, không giới hạn bước nhảy); seq cũ/trùng → `SEQ_INVALID` (tính vi phạm, chống replay), không cập nhật `lastAcceptedSeq`; xếp hàng tối đa `INPUT_QUEUE_MAX` = 20, đầy thì bỏ input cũ nhất, không báo lỗi, không tính vi phạm (D-35); lọc nút theo mặt nạ GĐ1 `LEFT\|RIGHT\|JUMP\|WALK` = 15; nút khác 0 thì cập nhật `lastActiveAt` (cho `IDLE_TIMEOUT`). Handler không mô phỏng |
| Mô phỏng | Bước 2a của tick (mục 8.2) | ngân sách +1 (trần `INPUT_BUDGET_MAX` = 25, vào map bắt đầu `INPUT_BUDGET_START` = 5); xử lý tối đa `MAX_INPUTS_PER_TICK` = 3 input, mỗi input `lastProcessedSeq = seq` (được ack); còn ngân sách thì `stepPlayer` và −1, hết ngân sách thì bỏ input; tick không có input thì không step tối đa `INPUT_STALL_MAX_TICKS` = 10 tick, từ tick thứ 11 chạy input trung tính và vẫn −1 ngân sách; vượt ngân sách liên tục quá 2 s → vi phạm `INPUT_OVER_BUDGET`; entity `LINKDEAD` hoặc `readyReceived = false` chạy input trung tính, không tính ngân sách (D-35, D-36) |

Event game khác gửi khi chưa ở trong map (ví dụ `chat:send`) → `NOT_IN_GAME` và tính vi phạm; `time:ping`, `map:ready` luôn được nhận (D-29).

Tổng số bước mô phỏng ≤ số tick đã trôi + 5 nên không thể speedhack (D-35). Mỗi lần (re)connect, server đặt `lastAcceptedSeq = lastProcessedSeq = 0`, client bắt đầu seq lại từ 1 (A-42).

> **AR-28 đã được D-35 thay thế:** tick thiếu input không còn chạy bước lặp nút; server không step tối đa 10 tick, input tới muộn được step bù trong ngân sách, phần vượt bị bỏ và vẫn được ack; quá 10 tick thì chạy input trung tính; tràn hàng đợi bỏ lặng lẽ, không tính vi phạm (chi tiết ở [PROTOCOL.md](PROTOCOL.md) mục 3.5, 7.2). GĐ1 vẫn có metric `inputQueueDepthP95` và test integration mô phỏng khựng 200/500/1000/5000 ms. Server bỏ tick thì `onSkip` cộng ngân sách (AR-33).

### 9.2 Dự đoán + reconciliation (nhân vật mình)

Giả mã đầy đủ: [PROTOCOL.md](PROTOCOL.md) mục 7.6.
- Mỗi bước cố định 50 ms khi `ACTIVE`: `seq += 1`, emit `move:input [seq, buttons]`, `stepPlayer` cục bộ, lưu `{ seq, buttons }` vào `pending` và state sau bước vào `history`.
- Nhận snapshot: lấy `x, y, vx, vy, flags` của server ghép với bộ đếm nội bộ (coyote, jump buffer) trong `history[ackSeq]`; bỏ `pending` có `seq ≤ ackSeq`; replay phần còn lại. Sai số < 0.5 px thì bỏ qua; 0.5–64 px thì cộng vào offset hiển thị, offset giảm tuyến tính về 0 trong 100 ms; ≥ 64 px thì snap ngay. Mỗi lần chỉnh tăng `corrections`.
- `stepPlayer` kết thúc bằng `quantizeState` (làm tròn về 0.01) ở cả hai phía, nên khi không mất gói và không jitter, sai số reconciliation bằng 0.
- Tiêu chí D-01: khi mạng ổn định, vị trí hiển thị lệch vị trí server ≤ 33 px (220 px/s × 150 ms), không có bước nhảy > 32 px giữa 2 frame. QA đo cho cả nhân vật mình (`__DW_DEBUG__.self.predicted` so với `self.server`) và người khác (`entities[].x/y` so với `entities[].serverX/serverY`, mục 16.3).

### 9.3 Nội suy thực thể khác

- Mỗi entity giữ mẫu của 1 s gần nhất (20 tick), lấy từ pool. Entity có trong AOI mà vắng trong một snapshot = không đổi so với mẫu trước; khi có lại sau một quãng vắng, client chèn một mẫu bằng mẫu cũ tại tick của snapshot liền trước rồi mới thêm mẫu mới, để chuyển động bắt đầu đúng tick ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-305).
- `renderTick` là tick của đồng hồ vẽ `RenderClock` (D-54, mục 9.4, [PROTOCOL.md](PROTOCOL.md) mục 7.4): bám đích `targetTick = arrivalTick − INTERP_DELAY_MS / TICK_MS` (trễ 2 tick, công thức cũ) nhưng luôn nằm trong dải [L − 2,5; L − 0,5] với L = tick snapshot mới nhất đã ghi nhận; đọc mỗi frame bằng `clock.renderTick(now)` (một tham số, đọc thuần). Tìm `s0.tick ≤ renderTick < s1.tick` rồi nội suy tuyến tính x/y; `anim` và `flags` lấy theo `s0`.
- Hai mẫu liên tiếp lệch > 96 px thì không nội suy mà đặt thẳng vị trí mới. Chỉ ngoại suy khi `renderTick` vượt tick snapshot mới nhất (bộ đệm cạn) và entity có mặt trong snapshot mới nhất, theo vận tốc 2 mẫu cuối (cách nhau ≤ 2 tick), tối đa 100 ms, sau đó đứng yên; entity đứng yên không bao giờ bị ngoại suy. Từ D-54 việc này chỉ còn là lưới an toàn trước khi đồng hồ vẽ neo, vì khi đã neo `renderTick` ≤ L − 0,5. Khi có dữ liệu lại, sai lệch 0,5–96 px được làm mượt bằng offset giảm tuyến tính trong `RECONCILE_SMOOTH_MS`; vị trí vẽ đổi > 96 px giữa 2 frame thì đặt thẳng (`snap`); frame đó chỉ được đánh dấu gián đoạn khi giữa hai frame vị trí vẽ đi qua hai mẫu server liên tiếp lệch > 96 px (tick vẽ của frame trước đã ra khỏi bộ đệm 20 mẫu thì điểm vẽ của frame trước thay cho các mẫu đã mất, lệch > 96 px so với mẫu đầu của bộ đệm là gián đoạn), `snap` do client (frame giật, đồng hồ nhảy) vẫn tính vào D-01 (b) (A-304, A-305).
- Làm mượt cú nhảy của đồng hồ vẽ (D-54, [PROTOCOL.md](PROTOCOL.md) mục 7.5): `update()` đọc `renderJumps()` một lần mỗi frame; số đó đổi so với frame trước mà đích của entity đổi > `CLOCK_JUMP_SMOOTH_PX` = 30 px (`TILE_SIZE − 2`, `game/game-constants.ts`) thì hình giữ đúng chỗ vừa vẽ rồi trượt về đích trong `RECONCILE_SMOOTH_MS` (nhánh sau `snap` và sau nhánh thoát ngoại suy, cùng cách cộng offset). Frame đó không phải gián đoạn nên bước vẫn tính cho D-01 (b); đích đổi ≤ 30 px vẽ thẳng; > 96 px vẫn `snap`.
- Tiêu chí D-01: độ trễ nội suy đo được 100 ± 30 ms (đo lúc áp dụng mỗi `world:snapshot` ngay sau `noteSnapshot` cùng `now`, A-303, D-49); từ D-54 mọi mẫu nằm trong [75, 125] ms theo cấu trúc của đồng hồ vẽ, nên vế (a) được thoả bởi thiết kế; (b), (c), (d) vẫn là phép kiểm độc lập (A-385).

### 9.4 Đồng bộ đồng hồ

Theo [PROTOCOL.md](PROTOCOL.md) mục 7.3–7.4:

```
offset          = serverTime − (clientTime + rtt / 2)          clientTime, now dùng performance.now()
mẫu dùng        = mẫu có rtt nhỏ nhất trong CLOCK_SYNC_SAMPLES = 10 mẫu gần nhất
serverTickNow(t)= tick_b + (t + offset_b − serverTime_b) / TICK_MS
arrivalTick(t)  = serverTickNow(t) − (rtt_b / 2) / TICK_MS
targetTick(t)   = arrivalAt(sel, t) − 2                         đích (công thức cũ); sel chọn lại chỉ lúc có sự kiện
renderTick(t)   = RenderClock.read(t, targetTick(t))            đồng hồ vẽ (D-54); trước lần neo = targetTick(t)
pingMs (HUD)    = trung vị rtt của 5 mẫu gần nhất
```

Khi kết nối, client gửi 3 `time:ping` (nằm trong burst 3 mà server cho phép), sau đó cứ `PING_INTERVAL_MS=2000` gửi một lần. `session:welcome` luôn khởi tạo lại `ClockSync` vì server có thể vừa khởi động lại.

Đồng hồ vẽ (D-54, chi tiết và bất biến ở [PROTOCOL.md](PROTOCOL.md) mục 7.4): `ClockSync` (`net/clock-sync.ts`) là bản duy nhất của phiên và giữ một `RenderClock` (`net/render-clock.ts`, số thuần, không DOM, không cấp phát mỗi lần đọc). Hai interface: `ClockReadout` (đọc thuần: `serverTickNow`, `arrivalTick`, `targetTick`, `renderTick(now)`, `renderJumps()`, `renderClockStats()`, `pingMs()`) cho game, và `RenderClockInput` (`noteSnapshot(tick, now)`, `resetRender()`) chỉ cho `WorldFeed`; `GameDeps.clock` có kiểu `GameClock = ClockReadout & RenderClockInput`. Trạng thái của đồng hồ chỉ đổi ở sự kiện: `noteSnapshot` (chốt, đặt L, chọn lại mẫu của đích, neo hoặc áp trần), `onPong` (chốt trước khi đổi mẫu), `resetWithWelcome`/`resetRender` (bỏ neo). Mọi người đọc (nội suy, `SmoothnessMeter`, `DebugRecorder`) gọi `renderTick(now)` nên cùng `now` cho cùng giá trị.

### 9.5 Làm mượt khi render

- Dải của đồng hồ vẽ (D-54, [PROTOCOL.md](PROTOCOL.md) mục 7.4): với L = tick snapshot mới nhất đã ghi nhận, `renderTick` luôn trong [L − 2,5; L − 0,5]. Còn ≤ 0,7 tick dữ liệu thì hãm (tốc độ ≤ 0,5), còn 0,5 tick thì đứng ở sàn chờ snapshot; lúc ghi nhận snapshot mà tụt quá 2,5 tick thì nhảy tới tick − 2,5 (cú nhảy duy nhất, chỉ tiến, có đếm, được làm mượt ở mục 9.3). Trong dải, tick vẽ bám đích `targetTick` với tốc độ 1,5 (chậm hơn đích) hoặc 0,5 (nhanh hơn đích), bỏ qua đích khi lệch > 4 tick. Đích đổi mẫu pong (mẫu rtt nhỏ nhất, hoặc mẫu mới nhất khi đích theo mẫu đó vượt L quá 2 tick hay tụt quá 4 tick) chỉ lúc có sự kiện, nên giữa hai sự kiện đích tuyến tính và tick vẽ không nhảy. Server bỏ tick không làm lệch mốc vì `tick` bám đồng hồ (mục 8.3).
- Nhân vật mình: nội suy giữa 2 trạng thái dự đoán theo `alpha`, cộng offset giảm dần (9.2). Camera bám vị trí đã làm mượt, `roundPixels` để pixel art không nhoè.
- Vòng lặp render 60 fps tách khỏi bước mô phỏng 20 Hz. Mỗi frame chạy tối đa `CLIENT_MAX_STEPS_PER_FRAME=4` bước; nếu phần cộng dồn vượt `CLIENT_MAX_STEPS_PER_FRAME × TICK_MS` (200 ms, ví dụ tab vừa hiện lại) thì đặt lại về 50 ms nên chỉ chạy 1 bước, không gửi dồn input (mục 6.4 bước 1, [PROTOCOL.md](PROTOCOL.md) mục 7.6).

### 9.6 Quy tắc tất định

1. Trong `physics/` chỉ dùng `+ − × ÷`, `Math.min/max/abs/floor/ceil/round/sign/sqrt`; đây là các phép IEEE-754 cho cùng kết quả trên V8, SpiderMonkey và JavaScriptCore. Cấm `Math.sin/cos/pow/exp/log`, `**`, `Math.random`, `Date`, `performance`.
2. dt luôn là `TICK_SEC = 0.05`, không truyền dt thực tế. Hằng số chỉ lấy từ `@dw/shared/constants`, không bao giờ từ env (D-17).
3. `stepPlayer` thuần: trả state mới, không đọc biến toàn cục. Va chạm tách trục (X trước, Y sau), quét tile theo thứ tự chỉ số tăng dần, kết thúc bằng `quantizeState`. Trục Y (hướng xuống) tích phân kiểu hình thang: nút nhảy hợp lệ đặt `vy = −JUMP_VELOCITY` trước, rồi `vyNew = Math.min(vy + GRAVITY × dt, MAX_FALL_SPEED)`, `dy = (vy + vyNew) / 2 × dt`, `vy = vyNew`. Với dt = 0.05, đỉnh nhảy là 106.75 px ở tick thứ 7 sau khi nhảy, khớp 107 ± 2 px của [ROADMAP.md](ROADMAP.md) NT1-17 (Euler bán ẩn chỉ đạt 91.5 px, Euler hiện đạt 122.5 px).
4. Collision grid dựng từ cùng một file `.tmj`; `mapVersion` trong `map:enter` phải khớp file client đã tải.
5. Test: vector vàng `packages/shared/src/physics/player-physics.golden.spec.ts` đọc fixture `packages/shared/src/physics/__fixtures__/golden-run.json` (golden run 10.000 bước: chuỗi input → state mong đợi), chạy trong Vitest (Node), rồi `e2e/physics-parity.spec.ts` chạy lại cùng fixture trong Chromium, Firefox và WebKit qua Playwright (AR-27). Cách chạy trong trình duyệt (M5, `e2e/support/physics-bundle.ts`, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-367): lúc chạy test, gói `packages/shared/src/physics/golden-replay.ts` thành script IIFE bằng esbuild mà Vite của client dùng (resolve `vite` từ `apps/client` rồi `esbuild` từ gói đó; không thêm dependency, không đổi code sản phẩm). Có hai bản, không minify và minify, cùng target `build.target: 'modules'` của Vite 6. Trước khi chạy, kiểm mã đã gói không chứa hàm `Math` bị cấm ở ý 1, `**`, `Date` hay `performance`. Trang rỗng phát lại 10.000 bước; digest FNV-1a sau mọi bước, số lần hồi sinh, 100 checkpoint và trạng thái cuối phải trùng fixture. Cùng lượt, Node phát lại bằng bản build CJS `packages/shared/dist/physics/golden-replay.js` (đúng mã server chạy), và kết quả trình duyệt phải bằng kết quả đó.

### 9.7 Ước lượng băng thông

Theo bảng chi tiết ở [PROTOCOL.md](PROTOCOL.md) mục 6.7: mỗi snapshot tốn cố định ≈ 83 B (khung Socket.IO 27 B + header WebSocket ≤ 4 B + `tick, ackSeq` 17 B + `self` ≤ 31 B + ngoặc 4 B), cộng ≈ 20 B cho mỗi entity `[eid, x, y, anim, flags]`.

| Kịch bản | Phép tính | Kết quả | Ngưỡng |
|---|---|---|---|
| 20 người trong AOI, tất cả di chuyển | (83 + 20 × 20) × 20 snapshot/s = 9 660 B/s | ≈ 9.4 KB/s xuống | ≤ 20 KB/s (D-05) |
| 20 người, 30% di chuyển | (83 + 6.7 × 20) × 20 ≈ 4 340 B/s | ≈ 4.2 KB/s | |
| 50 người, tất cả di chuyển (xấu nhất) | (83 + 50 × 20) × 20 = 21 660 B/s | ≈ 21.2 KB/s | Vượt nhẹ; chỉ xảy ra khi khu đầy và mọi người cùng chạy |
| Lên: `move:input` | (33 B + 6 B header có mask) × 20 = 780 B/s, cộng `time:ping` ≈ 26 B/s | ≈ 0.8 KB/s lên | ≤ 3 KB/s (đề xuất của đội dev, A-34) |

Người đứng yên chỉ tốn keyframe (≈ 20 B/s mỗi người). Nếu GĐ9 đo thấy vượt ngân sách: gửi bitmask trường thay đổi, hoặc tăng `SNAPSHOT_EVERY_N_TICKS` kèm duyệt lại D-01 (ADR-04). Metric `bytesSent` đếm theo `engineFrameBytes` ([PROTOCOL.md](PROTOCOL.md) mục 6.7, P1-35): payload khung WebSocket cộng header khung, không tính TCP/IP, TLS, cùng đơn vị với ngưỡng D-05.

## 10. Room & AOI

### 10.1 Mô hình khu (MapInstance)

```ts
export type PlayerLifecycle = 'LOADING' | 'ACTIVE' | 'LINKDEAD';
export interface MapInstance {
  readonly mapId: string;                       // 'dawn_village'
  readonly instanceNo: number;                  // 1, 2, ...
  readonly instanceId: string;                  // `${mapId}:${instanceNo}` → 'dawn_village:1'
  readonly room: string;                        // `map:${mapId}:${instanceNo}` → 'map:dawn_village:1'
  readonly map: LoadedMap;                      // CollisionGrid, portals, spawns, zones (map module)
  get(eid: number): PlayerEntity | undefined;   // entity của khu (LOADING + ACTIVE + LINKDEAD)
  entitiesByEid(): readonly PlayerEntity[];     // sắp theo eid tăng dần (A-211)
  readonly grid: AoiGrid;                       // ô 512 px (world/aoi-grid.ts)
  emptySince: number | null;
}
export interface PlayerEntity {
  readonly eid: number;                         // id runtime tăng dần trong tiến trình, không phải UUID DB (D-32)
  readonly accountId: string;
  readonly characterId: string;
  socket: Socket | null;                        // null khi mất kết nối; LINKDEAD có socket = vừa gắn socket mới, chờ map:ready
  lifecycle: PlayerLifecycle;
  instance: MapInstance;
  phys: PlayerPhysicsState;                     // @dw/shared/physics
  anim: number; flags: number;
  input: InputState;                            // PROTOCOL.md mục 7.2
  view: ClientView;                             // { aoi: Set<eid>, lastSent: Map<eid, LastSent> } — PROTOCOL.md mục 6.3
  dirty: boolean; saveOffsetTick: number;
  linkdeadUntil: number | null; mapEnterSentAt: number; readyReceived: boolean; activationPending: boolean;
  portalCooldownUntil: number; lastActiveAt: number;
}
```

- Sức chứa `MAP_INSTANCE_CAPACITY=50`, tính cả LOADING và LINKDEAD (chỗ được giữ trong lúc grace).
- Xếp khu tự động: duyệt `instanceNo` tăng dần, chọn khu đầu tiên còn chỗ. Hết chỗ thì tạo khu mới với số nhỏ nhất chưa dùng, tối đa `MAX_INSTANCES_PER_MAP=10`; đã đủ 10 khu đầy thì handshake trả `SERVER_FULL` ([PROTOCOL.md](PROTOCOL.md) mục 2.2); portal tới map như vậy bị huỷ, người chơi bị đẩy lùi và nhận `system:notice warning` tối đa 1 lần mỗi `PORTAL_COOLDOWN_MS` (D-38, mục 8.2 bước 3, [PROTOCOL.md](PROTOCOL.md) mục 5.14). Respawn giữ nguyên khu hiện tại, không xếp khu lại (D-38). Đổi khu thủ công (`zone:switch`) để GĐ6.
- Khu 1 của mỗi map được tạo lúc khởi động và không bao giờ bị huỷ (từ GĐ2 còn giữ quái và boss). Khu từ 2 trở lên bị huỷ sau 60 s trống (AR-11; phát hiện ở bước housekeeping mỗi 20 tick nên thực tế 60–61 s, A-241). Các phase duyệt khu theo `MapInstanceManager.ordered()`: thứ tự `MAP_IDS`, rồi `instanceNo` tăng dần (A-211).
- Socket vào room `map:{mapId}:{instanceNo}` khi entity chuyển ACTIVE, rời room khi bị gỡ khỏi khu (portal, rời game, LINKDEAD). HUD hiển thị "Khu {instanceNo}".

### 10.2 Lưới không gian và hysteresis

- Ô `512 × 512` px: `cell = (floor(x / 512), floor(y / 512))`. `dawn_village` 3840×640 có 8×2 ô; `windy_meadow` 4480×768 có 9×2 ô. Map 1 rộng hơn 3 lần bán kính ra tầm 1200 px nên kiểm được AOI (D-09).
- Với mỗi người quan sát, chỉ xét các ô phủ hình chữ nhật `[x ± 1200] × [y ± 900]` (tối đa 6 × 5 ô), sau đó so `dx`, `dy` thật:

| Trạng thái hiện tại | Điều kiện | Kết quả |
|---|---|---|
| Chưa thấy | \|dx\| ≤ `AOI_RADIUS_X` (1000) **và** \|dy\| ≤ `AOI_RADIUS_Y` (700) | Vào tầm → `entity:spawn` |
| Đang thấy | \|dx\| > 1000 + `AOI_HYSTERESIS_PX` (1200) **hoặc** \|dy\| > 700 + 200 (900) | Ra tầm → `entity:despawn` |
| Đang thấy | Còn lại | Giữ, không gửi lại spawn |

Vùng đệm 200 px ngăn thực thể đứng ngay mép tầm bị spawn rồi despawn liên tục. Bán kính 1000 px lớn hơn nửa chiều rộng màn hình 1920 px ở zoom 1, nên thực thể xuất hiện trước khi vào khung hình (A-39). Cả 3 thông số đọc từ env (D-09).

### 10.3 Spawn/despawn, delta và keyframe

- Mỗi tick, mỗi người quan sát nhận **tối đa một** `entity:despawn { eids }` và một `entity:spawn { entities: [...] }` (gom theo lô), gửi trước snapshot. Spawn mang trạng thái công khai đầy đủ (D-32) và tạo `view.lastSent[eid]`.
- Snapshot cho người quan sát P gồm `self` luôn có, cộng entity E trong `P.view.aoi` nếu `(round(x), round(y), anim, flags)` khác `lastSent` hoặc `tick − lastSent.tick ≥ 20` (keyframe 1 lần/giây, D-09). Keyframe tự rải đều vì mỗi entity vào tầm ở tick khác nhau. Giả mã: [PROTOCOL.md](PROTOCOL.md) mục 6.4.
- Despawn xảy ra khi ra tầm, qua portal, rời game hoặc hết grace. LINKDEAD không despawn; chỉ bật cờ `LINKDEAD=4` trong `flags`.

### 10.4 Event → người nhận

| Event S→C | Người nhận |
|---|---|
| `session:welcome`, `map:enter`, `player:stats`, `time:pong`, `error`, `kicked` | Chỉ socket liên quan |
| `entity:spawn` | Người quan sát có E vừa vào tầm; chính người chơi nhận spawn toàn bộ AOI khi vừa ACTIVE hoặc resume |
| `entity:despawn` | Người quan sát đang có E trong `view.aoi` |
| `entity:update` (tên, cấp) | Người quan sát đang có E trong `view.aoi` và chính chủ nhân E ([PROTOCOL.md](PROTOCOL.md) mục 5.11) |
| `world:snapshot` | Từng người ACTIVE, nội dung riêng theo AOI |
| `chat:message` kênh `map` | Cả room `map:{mapId}:{instanceNo}`, không giới hạn AOI (D-11) |
| `chat:message` kênh `system` | Socket đích hoặc room, tuỳ nguồn |
| `system:notice` | Socket đích (portal không đạt điều kiện, thông báo khi vào game) hoặc cả namespace `/game` (báo tắt server) |

## 11. Phân chia trách nhiệm PostgreSQL / Redis

### 11.1 Dữ liệu → nơi lưu

| Dữ liệu | Nơi lưu | Lý do |
|---|---|---|
| Tài khoản, phiên refresh (hash SHA-256), token reset, nhân vật, điều khoản, thông báo, audit | PostgreSQL | Phải bền, có quan hệ, cần transaction và backup |
| Vật phẩm, ledger, giao dịch, bang hội, nhiệm vụ (GĐ3+) | PostgreSQL | Chống dupe bằng transaction và optimistic lock (xem DATABASE.md) |
| Đếm đăng nhập sai, khoá tạm, phiên bị thu hồi, rate limit REST và lượt kết nối socket | Redis | Ngắn hạn, tự hết hạn bằng TTL, đọc/ghi O(1) mỗi request |
| Presence, danh sách online | Redis | Phải thấy được từ mọi tiến trình khi scale (mục 17) |
| Trạng thái mô phỏng, hàng đợi input, AOI, khu, rate limit theo event và đếm vi phạm của từng socket | RAM tiến trình game | Thay đổi 20 lần/giây; socket gắn với tiến trình ([PROTOCOL.md](PROTOCOL.md) mục 9) |
| Tổ đội (GĐ6) | RAM/Redis | Không lưu DB (A-55) |
| Hình học map | File Tiled trong git | Versioning cùng code |

### 11.2 Redis key

| Key | Kiểu | TTL | Ghi bởi |
|---|---|---|---|
| `auth:fail:acc:{accountId}` | string (INCR) | 15 phút (`LOGIN_FAIL_WINDOW_MIN`), cửa sổ cố định: TTL chỉ đặt ở lần sai đầu (`SET {key} 0 EX {cửa sổ} NX` rồi `INCR`, trong script Lua chạy sau verify), các lần sai sau không gia hạn | auth (D-13, A-180) |
| `auth:try:acc:{accountId}` | string (INCR/DECR) | 30 s, làm mới mỗi lần giữ chỗ; số lần thử đang verify mật khẩu, giữ chỗ TRƯỚC khi verify (script Lua cùng kiểm `auth:lock:acc`), `auth:fail` + `auth:try` đã bằng `LOGIN_MAX_FAILS` → 429; verify xong quá 20 s sau lúc giữ chỗ thì bỏ kết quả và không trả chỗ | auth ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-180) |
| `auth:fail:acc:nx:{sha256(loginKey)}`, `auth:try:acc:nx:{sha256(loginKey)}` | string | như hai dòng trên; khoá giả lập cho tên/email không tồn tại | auth ([PROTOCOL.md](PROTOCOL.md) mục 10.2) |
| `auth:lock:acc:{accountId}` | string | 15 phút (`LOGIN_LOCK_MIN`) | auth (D-13) |
| `auth:lock:acc:nx:{sha256(loginKey)}` | string | 15 phút (`LOGIN_LOCK_MIN`); khoá giả lập cho tên/email không tồn tại, trả `TOO_MANY_ATTEMPTS` như tài khoản thật | auth ([PROTOCOL.md](PROTOCOL.md) mục 10.2) |
| `auth:revoked:sid:{sid}` | string | `ACCESS_TOKEN_TTL_SEC` + 5 s (905 s), cố định — ≥ thời hạn còn lại của mọi access token của `sid` (cộng 5 s lệch đồng hồ cho phép khi xác minh JWT) | auth |
| `rl:{scope}:{key}` | sorted set (cửa sổ trượt, Lua: ZREMRANGEBYSCORE + ZCARD + ZADD + PEXPIRE) | bằng độ dài cửa sổ | common/rate-limit |
| `presence:acc:{accountId}` | hash `{ instanceId, socketId, characterId, mapId, since }`; `instanceId` = `GAME_INSTANCE_ID` (AR-10) | 60 s, làm mới mỗi 20 s | session |
| `online:chars` | sorted set, member `characterId`, score = lastSeen (ms) | không TTL; mỗi 20 s xoá member có score < now − 60 s | session |
| `idem:{requestId}` | string | 5 phút | item/inventory (GĐ3) |
| `shard:map:{mapId}` | string → `GAME_INSTANCE_ID` | không TTL (quản lý khi triển khai) | GĐ9 |
| `transfer:{ticket}` | string JSON (account, nhân vật, map/spawn đích, instance nguồn) | 30 s, dùng một lần bằng GETDEL (AR-29) | GĐ9 |
| Pub/sub `chat:world`, `chat:pm:{characterId}`, `content:reload`, `admin:broadcast`, `admin:kick` (GĐ8, D-30) | kênh | — | GĐ6–GĐ9 |

Tên `scope:key` của rate limit theo [PROTOCOL.md](PROTOCOL.md) mục 9, ví dụ `rl:socket_ip:{ip}`, `rl:socket_acc:{accountId}`, `rl:auth_login_ip:{ip}`, `rl:auth_forgot_email:{sha256(email)}` (không đặt email thô trong key), `rl:char_create_acc:{accountId}`, `rl:api_ip:{ip}`. Mỗi tiến trình dùng DB index theo `REDIS_URL`: `/0` khi dev, `/1` khi test (D-17).

### 11.3 Khi Redis hoặc PostgreSQL không sẵn sàng

Nguyên tắc chung là fail-closed (A-51): sự cố hạ tầng không được mở đường vượt rate limit, khoá đăng nhập hay thu hồi phiên. Thu hồi phiên đã commit ở DB mà Redis lỗi đúng lúc ghi `auth:revoked:sid`: guard chặn bằng danh sách chờ trong RAM, `SessionRevoked` vẫn phát, key được ghi lại nền; khởi động lại thì nạp lại từ DB các phiên vừa thu hồi (chờ lần nạp đầu tối đa 2 s trước khi listen), DB lỗi lúc đó thì thử lại nền tới khi được, và trong lúc chờ thì guard trả 503 (handshake `INTERNAL`) cho access token cấp trước lúc khởi động thay vì chấp nhận ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-181). Khoá đăng nhập không phụ thuộc độ trễ verify: lần verify xong quá hạn giữ chỗ bị bỏ kết quả (503, A-180).

| Sự cố | REST | Socket / game | Phục hồi |
|---|---|---|---|
| **Redis down** | Mọi endpoint auth, mọi route có `JwtAuthGuard` hoặc rate limit trả 503 `SERVICE_UNAVAILABLE` (AR-12). `GET /health` vẫn trả lời (503 `degraded`) | Handshake mới: `connect_error INTERNAL` ([PROTOCOL.md](PROTOCOL.md) mục 2.2), client thử lại theo [PROTOCOL.md](PROTOCOL.md) mục 2.3 (tối đa 5 lần). Người đang chơi chơi tiếp bình thường (trạng thái và rate limit theo socket nằm trong RAM) | ioredis `enableOfflineQueue: false`, `maxRetriesPerRequest: 1`, `connectTimeout: 2000`, `retryStrategy: n => Math.min(n × 200, 5000)`. Kết nối lại thì ghi lại presence và `online:chars` cho mọi entity của tiến trình |
| **PostgreSQL down** | Login, register, refresh, nhân vật, status: 503 `SERVICE_UNAVAILABLE` | Từ chối handshake mới (`INTERNAL`). Game vẫn chạy trong RAM; autosave thất bại: `PersistenceService` giữ bản chụp mới nhất và tự thử lại với backoff 1 → 2 → 4 ... tối đa 30 s, có jitter (`dirty` đã xoá khi xếp hàng; thay đổi mới đặt lại `dirty` và thay bản chờ, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-295); metric `persistencePending` (AR-13) | Snapshot chưa lưu nằm trong hàng đợi RAM, kể cả khi entity đã bị gỡ (hết grace). Nhân vật còn bản chờ lưu thì handshake phải chờ flush (≤ 5 s), không kịp thì `INTERNAL` (AR-14) |
| Cả hai | 503 | Như trên | Tiến trình không thoát, không crash loop (TC-P1-NET-06) |

## 12. Persistence & nhất quán

| Thời điểm lưu | Dữ liệu | Cách ghi |
|---|---|---|
| Autosave mỗi 10 s theo slot (D-02) | Vị trí + chỉ số của entity bẩn | Bất đồng bộ, ngoài tick (8.5) |
| Chuyển map | `mapId` đích + toạ độ spawn đích | Bất đồng bộ ngay khi chuyển; GĐ9 khác shard thì **await** trước khi cấp ticket |
| Rời game (`client namespace disconnect`, D-26), hết grace, bị kick | Toàn bộ trạng thái | Ngay, sau đó mới xoá entity và presence |
| Tắt server | Mọi entity | `flushAll()` chờ ≤ 10 s (8.6) |
| Công cụ dev `POST /api/dev/characters/:id/stats` (D-16) | HP/KI/EXP (và cấp suy ra theo `config/progression.ts`, D-37) | Entity đang có trong RAM: sửa entity trước, đặt `dirty`, đẩy `player:stats`, rồi lưu ngay qua `PersistenceService` (single-flight, 8.5); chỉ trả 200 khi lưu xong, ghi lỗi → 503 `SERVICE_UNAVAILABLE`, entity giữ giá trị mới và `dirty` để thử lại. Không có trong RAM: chờ flush bản chờ lưu (quy tắc 2) rồi ghi thẳng DB. Không ghi DB vòng qua `PersistenceService` khi entity còn trong RAM (quy tắc 1–2) |

Quy tắc nhất quán:
1. Entity đang có trong RAM (ACTIVE hoặc LINKDEAD) thì RAM là nguồn đúng (A-54). Handshake, resume, đăng nhập trùng đều gắn vào entity đó, **không bao giờ** nạp lại từ DB đè lên.
2. Mỗi nhân vật chỉ có một lệnh ghi đang chạy; bản mới nhất thắng. Nhân vật có bản chờ lưu thì phải flush xong mới được nạp từ DB (AR-14).
3. Xoá nhân vật (kể cả đang online ở tab khác): (1) `updateMany({ where: { id, accountId, deletedAt: null }, data: { deletedAt: now, nameNormalized: null, version: { increment: 1 } } })` + audit `character.delete`; (2) phát domain event `CharacterDeleted { accountId, characterId }` qua `DomainEventBus`; gateway gửi `kicked { reason: 'CHARACTER_DELETED' }`, lưu (`saveRuntimeState` trả `'gone'`, không ghi lại) và gỡ entity ([PROTOCOL.md](PROTOCOL.md) mục 10.5, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-152).
4. Khi nạp ([DATABASE.md](DATABASE.md) mục 11.4): `mapId` không có trong `map-registry` → spawn `default` của `dawn_village`; toạ độ ngoài biên hoặc hitbox chồng tile rắn → spawn `default` của map đó. Mỗi lần đặt lại ghi log `character.position_reset` (AR-15).
5. **Từ GĐ3:** thao tác vật phẩm/tiền tệ chạy trong `prisma.$transaction` **trước** (khoá dòng, `version`, `requestId`); thành công mới áp vào RAM và gửi `inv:changed`; thất bại thì RAM giữ nguyên và ack `{ ok: false, code }`. Tiến độ tần suất cao (EXP, power, potential, HP/KI, vị trí) vẫn đi theo RAM + autosave, nên khi server sập mất tối đa 10 s tiến độ. Chi tiết chống dupe: [DATABASE.md](DATABASE.md).

## 13. Reconnect & lỗi mạng

### 13.1 Trạng thái kết nối phía client

`type ConnectionState = 'idle' | 'connecting' | 'loading-map' | 'active' | 'reconnecting' | 'kicked' | 'failed' | 'closed'`. Giá trị hiện tại nằm trong `hud-store.connection` và `__DW_DEBUG__.connection` (D-18).

```mermaid
stateDiagram-v2
  [*] --> Idle
  Idle --> Connecting: bấm Vào game
  Connecting --> LoadingMap: nhận session welcome và map enter
  Connecting --> Reconnecting: lỗi tạm thời hoặc mất mạng
  Connecting --> Failed: connect_error mã dừng
  LoadingMap --> Active: nhận ack map ready ok true theo D-29
  Active --> LoadingMap: map enter do portal hoặc resume
  Active --> Reconnecting: transport close hoặc ping timeout
  LoadingMap --> Reconnecting: transport close
  Active --> Reconnecting: kicked SERVER_SHUTDOWN
  Reconnecting --> Connecting: tới lượt thử theo backoff hoặc bấm Thử lại
  Active --> Kicked: kicked với lý do không tự nối lại
  Active --> Closed: đăng xuất, Về chọn nhân vật hoặc pagehide
  Kicked --> [*]
  Failed --> [*]
  Closed --> [*]
  note right of Reconnecting
    Sau 60 giây hiện nút Thử lại
  end note
```

### 13.2 Cấu hình Socket.IO

Server ([PROTOCOL.md](PROTOCOL.md) mục 1.4): `pingInterval = SOCKET_PING_INTERVAL_MS` (5000), `pingTimeout = SOCKET_PING_TIMEOUT_MS` (5000), nên mất mạng im lặng được phát hiện trong ≤ 10 s; `maxHttpBufferSize = 1024`; không bật `connectionStateRecovery` vì resume do server tự quản lý.

Client:

```ts
// apps/client/src/net/socket-factory.ts — chỉ nạp trong chunk của màn Game
const socket = io(SOCKET_NAMESPACE, {
  path: SOCKET_PATH,                       // '/socket.io', cùng origin (proxy Vite hoặc reverse proxy)
  transports: ['websocket', 'polling'],
  tryAllTransports: true,
  autoConnect: false,                      // chỉ connect sau khi chọn nhân vật
  forceNew: true,
  reconnection: false,                     // mọi lần nối lại do GameSocket tự hẹn (A-216, lịch D-55)
  timeout: SOCKET_CONNECT_TIMEOUT_MS,      // 10 000 (net/connect-attempt.ts); mỗi lần thử đặt lại bằng
                                           // socket.io.timeout(ms) ngay trước connect(): 3 000 ở lần theo mốc (D-55)
  auth: (cb) => auth(cb),                  // net/handshake-auth.ts; refresh lỗi thì KHÔNG gọi cb, GameSocket phân nhánh
                                           // 401 REFRESH_INVALID → Login; 403 ACCOUNT_BANNED → Login + thông báo;
                                           // 503 MAINTENANCE → màn bảo trì; 503 SERVICE_UNAVAILABLE / 429 / 500 / lỗi mạng → thử lại có backoff
});
```

- `auth` là hàm nên mỗi lần thử kết nối đều lấy token mới: `authClient.getAccessToken({ minValidityMs: 30_000 })` tự refresh khi token còn < 30 s, dưới Web Lock `dw-auth-refresh`. Token hết hạn giữa phiên không làm đứt socket đang mở (D-10). Refresh lỗi thì hàm `auth` không gọi `cb` (không gửi token rỗng): `GameSocket` gọi `socket.disconnect()` rồi phân nhánh theo mã lỗi của refresh ([PROTOCOL.md](PROTOCOL.md) mục 2.4, dòng "Refresh lỗi trong hàm `auth`" ở bảng 13.4). Chỉ 401 `REFRESH_INVALID` là mất phiên (về Login). 403 `ACCOUNT_BANNED` về Login kèm thông báo, 503 `MAINTENANCE` về màn bảo trì, còn 503 `SERVICE_UNAVAILABLE`, 429, 500 hay lỗi mạng thì giữ overlay `reconnecting` và thử lại với backoff, không đăng xuất. Ở các nhánh 403, 503 và 429 cookie giữ nguyên vì refresh bị từ chối trước khi xoay (D-43); với 500 hoặc lỗi mạng mà server đã kịp xoay, lần refresh sau trả 401 và đi nhánh 401 ([PROTOCOL.md](PROTOCOL.md) mục 10.5, hạn chế đã biết).
- Backoff: `GameSocket` (`net/game-socket.ts`) tự hẹn mọi lần nối lại bằng một `ReconnectScheduler` (`net/reconnect-backoff.ts`, một bộ đếm, đặt lại ở `session:welcome` và khi bấm Thử lại): mất transport, `connect_error` không mã, refresh lỗi tạm thời, `kicked SERVER_SHUTDOWN` (hẹn sau `disconnect` theo sau, A-255), `RATE_LIMITED`, `INTERNAL`, CONNECT watchdog. Lịch D-55 ([PROTOCOL.md](PROTOCOL.md) mục 1.4, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-216, A-386): mốc t0 = lúc hẹn backoff đầu tiên sau lần đặt lại; 4 lần đầu theo mốc tuyệt đối t0 + 1; 3; 5,5; 8 s, mỗi mốc lệch thêm 0–0,5 s (chỉ lên), mốc đã qua thì thử ngay, nên thời gian hỏng của từng lần không cộng dồn; lần theo mốc còn bắt đầu ≥ 1 s sau lần bắt đầu thử gần nhất (mọi đường; không bao giờ đẩy một lần ra khỏi cửa sổ của mốc khi các lần trước hỏng ngay hay treo 3 s), để sau một lần thử bắt đầu muộn (`RATE_LIMITED` chờ lâu, `pageshow`, refresh chậm) các mốc đã qua không chạy dồn; từ lần 5 là 12–15 s sau lần hỏng trước. Hạn mở engine: 3 s ở 4 lần theo mốc (lần treo không ăn hết grace), 10 s ở mọi lần khác; hết hạn là lỗi transport, không tính `INTERNAL`. Bảo đảm: cắt 5 s thì lần thử đầu sau khi có mạng bắt đầu ≤ 6 s (hỏng ngay) hoặc ≤ 7,5 s (treo); luôn ≥ 2 lần thử trước grace 10 s; ≤ 8 lần trong mọi cửa sổ 60 s (cộng kết nối trước khi rớt là 9 < 10/phút của D-28). `RATE_LIMITED` chờ `retryAfterMs` + 0–500 ms, không tăng bộ đếm, không tiêu mốc. Giá trị hằng chỉ ghi ở [PROTOCOL.md](PROTOCOL.md) mục 1.4 và 4; kết quả mong đợi theo độ dài cắt mạng (cắt tới khoảng 7,9 s luôn resume, quá 8,5 s thì không) cũng ở mục 1.4, kiểm bằng e2e cắt mạng thật `e2e/network-cut.spec.ts` ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-387). CONNECT watchdog 12 s: quá 12 s kể từ lúc gửi gói CONNECT (sau khi hàm `auth` đã có token; thời gian chờ refresh không tính, QA-P1-14, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-356) mà chưa có `session:welcome` hay `connect_error` thì ngắt và xử lý như `INTERNAL`. Sau 60 s ở `reconnecting`, overlay hiện nút "Thử lại" (`reconnect-retry`, P1-49, A-311) để nối lại ngay; vòng tự động vẫn chạy tiếp (AR-16).
- **AR-31 (đã đóng):** hằng `RECONNECT_DELAY_MS`/`RECONNECT_GRACE_SLOTS_MS`/`RECONNECT_SLOT_JITTER_MS`/`RECONNECT_OPEN_TIMEOUT_MS`/`RECONNECT_DELAY_MAX_MS`/`RECONNECT_RANDOMIZATION_FACTOR` trong `@dw/shared/constants/net.ts` (D-55), giá trị ở [PROTOCOL.md](PROTOCOL.md) mục 1.4 và 4 (TC-P1-NET-08); hạn mở engine mặc định `SOCKET_CONNECT_TIMEOUT_MS` = 10 000 là hằng của client (`net/connect-attempt.ts`).
- Client không dùng vòng tự nối lại của Socket.IO (`reconnection: false`): server từ chối ở middleware (`connect_error`) hay chủ động ngắt (`io server disconnect`, tức sau `kicked`) đều do lớp `GameSocket` quyết định theo bảng 13.4.

### 13.3 Phía server: grace, ngắt chủ động, thu hồi

| Tình huống | Xử lý server |
|---|---|
| Mọi lý do ngắt mà phiên không bị kick, trừ `client namespace disconnect`: `transport close`, `transport error` (kể cả message quá 1 KB, [PROTOCOL.md](PROTOCOL.md) mục 3.6), `ping timeout`, `parse error`, `server namespace disconnect`, `forced close`, `forced server close` (đúng D-26, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-285) | Entity `ACTIVE` → `LINKDEAD`, `socket = null`, xoá hàng đợi input, rời room, bật cờ `LINKDEAD`, `linkdeadUntil = now + RECONNECT_GRACE_MS` (10000, D-10); log `session.linkdead`. Entity đang `LOADING` (qua cổng, hồi sinh) giữ `LOADING`: không hiện với người khác, vẫn giữ chỗ ở khu đích; nối lại trong hạn nhận map, khu và spawn đang chờ; hết hạn thì lưu map đích + spawn rồi gỡ (A-286). Presence vẫn được làm mới để giữ chỗ (lần làm mới 20 s ghi `socketId` rỗng) |
| `client namespace disconnect` (client gọi `socket.disconnect()`: đăng xuất, `pagehide`, "Về chọn nhân vật", đổi tài khoản theo D-27, lỗi chặn ở client) | Lưu và gỡ entity **ngay**, không chờ grace (D-26) |
| Phiên đã bị kick (mọi lý do `kicked`) | Lưu và gỡ ngay, bất kể chuỗi lý do ngắt; phiên đã bị thay thế (7.f) thì handler ngắt không làm gì |
| Kết nối lại trong grace (cùng account + nhân vật) | Handshake chọn `resume` khi nhân vật được chọn còn entity trong RAM, kể cả đã quá `linkdeadUntil` mà chưa bị gỡ (RAM là nguồn đúng, mục 12; A-287). Huỷ hẹn gỡ (`linkdeadUntil = null`), gắn socket, đặt lại trạng thái input theo [PROTOCOL.md](PROTOCOL.md) mục 7.1 (seq về 0, A-42), `readyReceived = false`, `mapEnterSentAt = now`, gửi `session:welcome { resumed: true }`, `map:enter { reason: 'resume' }`. Entity giữ `LINKDEAD` (ở lại khu và trong AOI của người khác, cờ `LINKDEAD` vẫn bật, chạy input trung tính) tới `map:ready` hoặc hết `MAP_READY_TIMEOUT_MS`; khi đó chuyển `ACTIVE`, bỏ cờ, socket vào room và tick kế tiếp gửi spawn toàn AOI cho người này ([PROTOCOL.md](PROTOCOL.md) mục 5.4) |
| Hết grace | Kiểm ở bước 1 của tick (`now ≥ linkdeadUntil`, entity không socket, tài khoản không giữ khoá handshake), gỡ hoãn tới ngay sau tick: entity bị gỡ 10 000–10 050 ms sau `disconnect` (A-288) → lưu DB (≤ 1 s khi PostgreSQL chạy) → xoá entity → người khác nhận despawn ở tick kế tiếp → xoá presence (`presence:acc`, `ZREM online:chars`) |
| Phiên bị thu hồi (đăng xuất ở nơi khác, đặt lại mật khẩu, phát hiện dùng lại refresh token `TOKEN_REUSE` theo D-43) | `auth` phát `SessionRevoked { sids }` qua `DomainEventBus`; `session` tìm socket theo `sid` và gửi `kicked SESSION_REVOKED` **ngay**, sau đó lưu và gỡ entity (D-30). Nhân vật của `sid` đó đang `LINKDEAD` không socket thì lưu và gỡ ngay, không chờ hết grace (server nhớ `sid` của socket vừa mất tới khi gắn lại hoặc gỡ, A-290). Ban lúc đang chơi (GĐ8) dùng `ACCOUNT_BANNED` |
| Access token hết hạn tự nhiên | Không làm gì; socket vẫn sống (D-10) |
| Socket cũ bị thay (7.f) | Đánh dấu `superseded`; handler `disconnect` và mọi handler event của socket đó không động tới entity. Cùng nhân vật: gắn socket mới, đặt lại trạng thái input theo [PROTOCOL.md](PROTOCOL.md) mục 7.1, `readyReceived = false`, `mapEnterSentAt = now`, entity chuyển `LINKDEAD` (bật cờ, `linkdeadUntil = null`, không despawn) tới `map:ready` của socket mới hoặc hết `MAP_READY_TIMEOUT_MS`, giống dòng "Kết nối lại trong grace" |
| Server khởi động lại hoặc sập | Không còn entity trong RAM → nạp từ DB, `resumed: false`. Lệch ≤ 1 tile khi tắt êm, ≤ 1 chu kỳ lưu khi sập (D-02) |

Presence được xoá ở mọi lần gỡ entity khỏi RAM trừ `takeover` (bản ghi mới của handshake ghi đè và `ZREM` nhân vật cũ, A-212): `WorldService.onLeave` báo nguyên nhân, `PresenceService` xoá theo kiểu so rồi xoá với `socketId` mà tiến trình ghi gần nhất (nhân vật rời RAM trong lúc `MULTI` làm mới 20 s còn chờ thì xoá lại theo `socketId` lần làm mới vừa ghi, A-316); ghi hoặc xoá lỗi chỉ ghi log, bản ghi tự hết hạn sau 60 s (A-289). Bảng tình huống đầy đủ (hết grace khi đang giữ khoá handshake, chọn nhân vật khác khi đang `LINKDEAD`, Redis chết trong grace...): [ASSUMPTIONS.md](ASSUMPTIONS.md) A-285..A-290.

### 13.4 Phản ứng của client theo mã lỗi

Theo [PROTOCOL.md](PROTOCOL.md) mục 2.3 và 5.15:

| Mã / lý do | Hành động client | Tự nối lại? |
|---|---|---|
| `AUTH_EXPIRED` (connect_error) | `POST /api/auth/refresh` rồi `socket.connect()`; refresh 401 thì về Login; refresh lỗi mã khác: như dòng "Refresh lỗi trong hàm `auth`" | Có (1 lần sau refresh) |
| `AUTH_INVALID` | Refresh đúng 1 lần rồi `socket.connect()`; refresh 401 hoặc kết nối lại vẫn `AUTH_INVALID` thì xoá token trong RAM, về Login ([PROTOCOL.md](PROTOCOL.md) mục 2.3); refresh lỗi mã khác: như dòng "Refresh lỗi trong hàm `auth`" | Có (1 lần sau refresh) |
| `RATE_LIMITED` | Chờ `retryAfterMs` + ngẫu nhiên 0–500 ms rồi `socket.connect()` | Có |
| Refresh lỗi trong hàm `auth` (trước khi gửi CONNECT) | `socket.disconnect()`, rồi theo mã của refresh: 401 `REFRESH_INVALID` → xoá token trong RAM, về Login; 403 `ACCOUNT_BANNED` → về Login kèm thông báo; 503 `MAINTENANCE` → màn bảo trì; 503 `SERVICE_UNAVAILABLE`, 429, 500, lỗi mạng → giữ overlay `reconnecting`, `socket.connect()` sau backoff ([PROTOCOL.md](PROTOCOL.md) mục 1.4, 2.4), không đăng xuất; refresh chậm không có hạn phía client: watchdog chưa chạy, engine bị server đóng trong lúc chờ thì backoff và lần thử sau dùng chung refresh đang chạy (QA-P1-14, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-355, A-356) | Chỉ nhánh lỗi tạm thời (backoff) |
| `INTERNAL` | Thử lại theo lịch nối lại ở [PROTOCOL.md](PROTOCOL.md) mục 1.4 (D-55; mục 2.3); lần `INTERNAL` thứ 5 liên tiếp (tính cả mã lạ và watchdog 12 s tính từ lúc gửi gói CONNECT, thời gian chờ refresh không tính; kể từ `session:welcome` hoặc lần bấm `game-retry` gần nhất) → khung `game-error` ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-249) | Có, có giới hạn |
| `SERVER_FULL` | Về CharacterSelect, có nút "Thử lại" | Không |
| `CHARACTER_NOT_FOUND` | Về CharacterSelect, tải lại danh sách | Không |
| `ACCOUNT_BANNED` (handshake hoặc `kicked`) | Đăng xuất cục bộ, màn Login kèm thông báo | Không |
| `MAINTENANCE` (handshake hoặc `kicked`) | Màn bảo trì, gọi `GET /api/public/status` mỗi 30 s; hết bảo trì thì về CharacterSelect | Không |
| `PROTOCOL_MISMATCH` | `location.reload()` một lần (cờ `sessionStorage` `dw:reloaded-for-version`, giá trị `handshake`, chỉ xoá sau `session:welcome`; Boot chỉ xoá cờ `boot` của nó, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-183); vẫn lỗi thì màn báo lỗi | Không |
| `kicked SERVER_SHUTDOWN` | `reconnect-overlay` "Máy chủ đang khởi động lại", tự `socket.connect()` theo backoff | **Có** |
| `kicked LOGGED_IN_ELSEWHERE` | `kicked-dialog` (`data-reason=KICKED_ELSEWHERE`), nút "Về chọn nhân vật" | **Không** |
| `kicked PROTOCOL_VIOLATION` (và lý do `kicked` lạ) | `kicked-dialog` (`KICKED_VIOLATION`), nút "Về chọn nhân vật" | **Không** |
| `kicked IDLE_TIMEOUT` | `kicked-dialog` (`KICKED_IDLE`), nút "Vào lại" (dựng lại màn Game với cùng nhân vật) và "Về chọn nhân vật" | **Không** |
| `kicked SESSION_REVOKED` | Xoá token trong RAM, về Login | **Không** |
| `kicked CHARACTER_DELETED` | Về CharacterSelect kèm `char-select-notice` | **Không** |
| `transport close`, `ping timeout` | `GameSocket` tự nối lại theo backoff 13.2 (`reconnection: false`) | Có |

Từ M4 (P1-49, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-312): `kicked-dialog` hiện trong màn Game, chữ lấy từ `vi.notice` theo lý do (`KICKED_ELSEWHERE`, `KICKED_VIOLATION`, `KICKED_IDLE`), không bao giờ hiện `kicked.message`; Esc, nền và nút X cũng là "Về chọn nhân vật"; cả hai lối đi qua `leaveToCharacterSelect` (đóng socket trước, D-26). `CHARACTER_DELETED`, `SERVER_FULL`, `CHARACTER_NOT_FOUND` giữ cách của M3: về màn Chọn nhân vật kèm `char-select-notice` (khoá `KICKED_CHARACTER_DELETED`, `GAME_SERVER_FULL`, `GAME_CHARACTER_MISSING`; nút `char-play` thành "Thử lại"/"Vào lại"); `SESSION_REVOKED`, `ACCOUNT_BANNED`, `MAINTENANCE` giữ nguyên. `PROTOCOL_MISMATCH` lần hai, `INTERNAL` quá giới hạn và `MAP_MISMATCH` không gỡ được hiện khung `game-error` trong màn Game (`game-reload`, `game-retry`, `game-back`). Mã `connect_error` lạ đi nhánh mặc định như `INTERNAL` (A-222, A-253). Chỉ `app/game-exit.ts` định tuyến các lý do này.

### 13.5 Overlay, khoá input, tab và tài khoản

- Mất kết nối: ngừng gửi `move:input`, xoá `socket.sendBuffer` (Socket.IO client đệm emit trong lúc ngắt; không xoá thì lúc nối lại sẽ xả cả loạt input cũ của kết nối trước; server bỏ lặng lẽ tại cổng trạng thái vì `readyReceived = false` (D-29, D-36, [PROTOCOL.md](PROTOCOL.md) mục 3.4), không tính vi phạm nhưng tốn băng thông vô ích, AR-08), xoá `pending`, đóng băng nhân vật mình ở vị trí dự đoán cuối; thực thể khác ngoại suy tối đa 100 ms rồi đứng yên. Chưa nối lại sau 1 s thì hiện `reconnect-overlay` kèm số lần thử ("Lần thử n"), để mạng chập chờn rất ngắn không làm nháy overlay (AR-16); sau 60 s thêm nút "Thử lại" (`reconnect-retry`); nối lại xong hiện "Đã kết nối lại" 1,5 s rồi ẩn (mất < 1 s không hiện gì); sau `kicked SERVER_SHUTDOWN` nội dung là "Máy chủ đang khởi động lại" (`data-cause=server-restart`). Nền overlay không chặn thao tác, để HUD và Cài đặt (đăng xuất, về chọn nhân vật) vẫn dùng được khi mất mạng lâu; lần kết nối đầu thất bại cũng hiện overlay sau 1 s, nằm trên màn chờ `game-loading` ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-311). Ô chat không gửi được trong lúc này: chữ đang gõ được giữ, dòng thông báo "Đang kết nối, chưa gửi được tin." (A-307).
- Nhận `session:welcome`: cả hai trường hợp đều xoá entity-registry và `pending`, **luôn khởi tạo lại `ClockSync`** (server có thể vừa khởi động lại nên tick bắt đầu lại từ 0, mục 9.4, [PROTOCOL.md](PROTOCOL.md) mục 5.7) và seq bắt đầu lại từ 1. `resumed: true` và cùng map thì giữ scene, chờ spawn mới; `resumed: false` thì reset thêm prediction và lấy vị trí từ `map:enter.spawn`.
- `pagehide` → `socket.disconnect()` (D-26). `pageshow` với `event.persisted` (bfcache) → `socket.connect()` lại.
- **Hai tài khoản trong một trình duyệt (D-27, A-48):** mỗi tab nhớ `tabAccountId` sau khi đăng nhập. Nếu `/api/auth/refresh` trả về `account.id` khác, tab đó bỏ access token vừa nhận, gọi `socket.disconnect()`, xoá state và về Login với thông báo "Phiên đăng nhập đã thay đổi ở tab khác". Tab đó **không** gọi `/api/auth/logout`, vì cookie hiện tại thuộc tài khoản kia. Phát hiện đổi tài khoản ở lần refresh trong hàm `auth` của socket lúc nối lại (NT1-48) đi cùng nhánh: socket đóng (`account-cleared`) ngay khi phiên bị xoá, rồi `GameSocket` vẫn chuyển màn theo đúng mã lỗi của lần refresh đó dù lần thử kết nối đã bị bỏ.

## 14. Bảo mật ở mức kiến trúc

Chi tiết event, mã lỗi, ngưỡng: [PROTOCOL.md](PROTOCOL.md) mục 8b–11. Bảng `auth_sessions`, `audit_logs`: [DATABASE.md](DATABASE.md).

| Lớp | Cơ chế | Vị trí cài đặt |
|---|---|---|
| Vận chuyển | HTTPS/WSS ở production (reverse proxy kết thúc TLS); `COOKIE_SECURE=true` bắt buộc ở production (A-62, AR-20) | Hạ tầng triển khai |
| Header HTTP | `helmet()` cho API, tắt `X-Powered-By`; client tĩnh có CSP `default-src 'self'; connect-src 'self' wss://{host}; img-src 'self' data: blob:; script-src 'self'; style-src 'self'` (AR-32) | `main.ts`, cấu hình reverse proxy |
| CORS | REST: chỉ origin trong `CORS_ORIGINS`, `credentials: true`; dev cho phép cả `http://localhost:5173` và `http://127.0.0.1:5173` (D-06). Socket: `allowRequest` tự kiểm `Origin` (WebSocket không chịu CORS) | `main.ts`, `GameGateway` |
| CSRF | Cookie `dw_rt` `SameSite=Strict`, `Path=/api/auth`; `refresh`/`logout` bắt buộc header `Origin` thuộc `CORS_ORIGINS`, sai thì 403 `ORIGIN_FORBIDDEN` (A-46) | `auth` |
| IP thật | GĐ1 không tin `X-Forwarded-For`: `app.set('trust proxy', false)`; IP = `req.socket.remoteAddress` (REST) và `socket.handshake.address` (socket) ([PROTOCOL.md](PROTOCOL.md) mục 9, NT1-09). GĐ9 có reverse proxy: `trust proxy` = danh sách IP proxy cụ thể qua env `TRUST_PROXY_IPS`, không dùng `'loopback'` (AR-17) | `main.ts`, `GameGateway` |
| Rate limit | REST: Redis cửa sổ trượt theo route + IP/email/tài khoản (D-13, D-17). Kết nối socket: 10/phút/tài khoản, 60/phút/IP (D-28). Event socket: bộ đếm trong RAM (input: token bucket 30/s sức chứa 60 theo socket, D-35; chat 5/10 s theo `PlayerEntity`, không đặt lại khi reconnect/resume, [PROTOCOL.md](PROTOCOL.md) mục 5.5, 9; `map:ready` 2/s theo socket; `time:ping` 1/s burst 3) | `common/rate-limit`, `session` |
| Khoá đăng nhập | 5 lần sai/15 phút → khoá 15 phút, trả 429 `TOO_MANY_ATTEMPTS` "Thử lại sau ít phút"; tên/email không tồn tại cũng bị khoá giả lập để không lộ tài khoản (D-13); chỉ chặn đăng nhập, không chặn refresh và không đá người đang chơi (D-44) | `auth` |
| Validate | zod cho env, body/params REST (`ZodValidationPipe`, body ≤ 16 KB), mọi payload socket (`.strict()`). `maxHttpBufferSize = 1024`: engine.io **đóng kết nối** khi message vượt mức này, server vẫn ghi log có cấu trúc `protocol_violation` mức `warn` với `code: 'PAYLOAD_TOO_LARGE'`, `socketId`, `accountId` (D-08) nhưng không cộng vào bộ đếm vi phạm vì transport đã đóng; vòng lặp kết nối lại rồi gửi quá cỡ bị chặn bằng D-28 ([PROTOCOL.md](PROTOCOL.md) mục 3.3, 3.6) | `common/pipes`, `session` |
| Xác thực | argon2id (`memoryCost=19456`, `timeCost=2`, `parallelism=1`); JWT chỉ HS256, 15 phút, `{ sub, sid, role }`; refresh `v1.{sid}.{gen}.{nonce}.{mac}` (nonce 256-bit, MAC HMAC-SHA256 bằng `REFRESH_TOKEN_SECRET`, so hằng thời gian), DB chỉ lưu `currentGen` và SHA-256 của token hiện hành, xoay vòng; MAC đúng mà `gen < currentGen` thì thu hồi cả `sid`, MAC sai chỉ 401; ban và bảo trì kiểm trước khi xoay (D-12, D-43); `auth:revoked:sid` | `auth`, `common/AccessTokenVerifier` |
| Phân quyền | `JwtAuthGuard` + `RolesGuard` + `@Roles('ADMIN')`; role cho quyết định quan trọng đọc lại từ DB, không tin claim cũ; kiểm quyền sở hữu ở tầng service; `/api/dev/*` chỉ tồn tại khi dev + `DEV_TOOLS=true` | `common/guards`, từng service |
| Socket | Handshake 11 bước theo [PROTOCOL.md](PROTOCOL.md) mục 2.2 (rate limit IP → phiên bản → JWT → rate limit tài khoản → thu hồi → ban → bảo trì → nhân vật → presence → sức chứa → thực thi). `ViolationTracker`: 10 vi phạm/10 s → `kicked PROTOCOL_VIOLATION` + audit `session.kick` (D-08); khi chưa ở trong map (`readyReceived = false`: chưa nhận `map:ready` cho `map:enter` gần nhất, [PROTOCOL.md](PROTOCOL.md) mục 3.4): `move:input` bỏ lặng lẽ, không vi phạm, không `error`; event game khác (vd. `chat:send`) → `NOT_IN_GAME` và tính vi phạm (D-29) | `session` |
| Lộ dữ liệu | Spawn/snapshot chỉ có trường công khai, `eid` runtime (D-32); lỗi REST không có stack trace; thông báo lỗi auth chung chung | `world`, `AllExceptionsFilter` |
| Audit | Đăng nhập thành công/thất bại, đăng ký, đặt lại mật khẩu, tạo/xoá nhân vật, phát hiện dùng lại refresh token (`auth.refresh.reuse_detected`, D-43), `session.kick`, `dev.stats.set` | `audit` |
| Bí mật | Chỉ có trong `apps/server/.env` (không commit); client chỉ có `VITE_*` công khai; access token chỉ trong RAM (A-48) | `infra/config`, client |

## 15. Cấu hình & môi trường

### 15.1 Biến môi trường server (`apps/server/.env`, mẫu ở `.env.example`)

Parse bằng zod ở `apps/server/src/infra/config` (D-17). Thiếu `.env` thì dùng mặc định dev (D-03). `NODE_ENV=production` mà thiếu biến bắt buộc thì tiến trình in **tên** biến thiếu (không in giá trị) và thoát mã 1 (AR-20). `NODE_ENV=test` mặc định dùng `DATABASE_URL_TEST` và Redis DB `/1` (AR-21); `REDIS_URL` trỏ DB index khác 1 thì báo lỗi cấu hình `REDIS_URL`, lượt test dừng ngay chứ không chạy trên Redis dev. Hằng số vật lý không đọc từ env.

Nạp `.env`: chỉ `loadEnvFileIfPresent` (`infra/config/env-file.ts`, gọi ở `main.ts`, `prisma/seed.ts` và `prisma/seed-bots.ts`) nạp `.env` của **thư mục làm việc**, biến đã có trong env thắng; khi `NODE_ENV=test` không nạp, lượt test chỉ cấu hình bằng env của tiến trình. Prisma Client 6 tự nạp `apps/server/.env` (đường dẫn ghi cứng lúc `prisma generate` nếu file có) ở hai chỗ: khi `@prisma/client` được require lần đầu và trong **mỗi** `new PrismaClient()`. Vì vậy `infra/prisma/prisma-dotenv-guard.ts` require Prisma rồi trả env về ảnh chụp trước đó (gỡ biến mới, trả lại giá trị bị ghi đè); guard phải là import đầu tiên của `main.ts`, `prisma/seed.ts`, `prisma/seed-bots.ts`, `test/global-setup.ts`, `setupFiles` của hai cấu hình Vitest server; `e2e/global-setup.ts` (file ESM ở gốc) nạp guard bằng `createRequire(import.meta.url)` ở câu lệnh đầu tiên, vì từ ESM, `import` tĩnh sang code server CommonJS (TS) không qua bộ biên dịch của Playwright (cả `playwright.config.ts` cũng nạp `test/support/test-targets.ts` theo cách này). Mọi chỗ tạo client dùng `withPrismaEnvGuard(() => new PrismaClient(...))`; `PrismaService` gọi `snapshotEnv()` trước `super()` và `restoreEnv()` ngay sau ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-132). Thiếu guard thì `REDIS_URL=…/0` của dev lọt vào lượt test; hai hàng rào chặn lại: `resetTestData` từ chối chạy và `loadConfig` báo lỗi `REDIS_URL`.

| Biến | Ý nghĩa | Mặc định dev | Production |
|---|---|---|---|
| `NODE_ENV` | `development` \| `test` \| `production` | `development` | `production` |
| `PORT` | Cổng HTTP + Socket.IO; Vite dev cũng đọc để đặt đích proxy `/api`, `/socket.io` | `3000` | Tuỳ hạ tầng |
| `CLIENT_PORT` | Cổng Vite dev (và `vite preview` của client E2E, A-176); đọc bởi `apps/client/vite.config.ts` (xem đoạn dưới bảng) và `playwright.config.ts` | `5173` (`pnpm dev`); `5180` khi Playwright tự bật client ([ROADMAP.md](ROADMAP.md) P1-52) | Không dùng |
| `CORS_ORIGINS` | Origin cho phép, phân tách bằng dấu phẩy; dùng cho CORS, Socket.IO, kiểm `Origin` (D-06) | `http://localhost:5173,http://127.0.0.1:5173` | Bắt buộc |
| `DATABASE_URL` | PostgreSQL chính | `postgresql://dw:dw_dev_password@127.0.0.1:5432/dragonworld?schema=public&connection_limit=10` | Bắt buộc |
| `DATABASE_URL_TEST` | DB cho `test:e2e` (D-04) | `postgresql://dw:dw_dev_password@127.0.0.1:5432/dragonworld_test?schema=public&connection_limit=10` | Không dùng |
| `REDIS_URL` | Redis, DB index nằm trong URL | `redis://localhost:6379/0` (test: `/1`) | Bắt buộc |
| `JWT_ACCESS_SECRET` | Khoá HS256 | chuỗi dev cố định trong `.env.example` | Bắt buộc, ≥ 32 ký tự |
| `REFRESH_TOKEN_SECRET` | Khoá HMAC-SHA256 ký refresh token `dw_rt` (D-17, D-43); dùng khoá riêng, không dùng chung với `JWT_ACCESS_SECRET`. Đổi khoá thì mọi refresh token đang có thành MAC sai (401, không thu hồi phiên), người chơi phải đăng nhập lại | chuỗi dev cố định trong `.env.example` | Bắt buộc, ≥ 32 ký tự |
| `ACCESS_TOKEN_TTL_SEC` | Thời hạn access token | `900` | |
| `REFRESH_TTL_REMEMBER_DAYS` | Refresh khi "ghi nhớ" (D-12) | `30` | |
| `REFRESH_TTL_SESSION_HOURS` | Hạn tối đa phía server của cookie phiên | `12` | |
| `RESET_TOKEN_TTL_MIN` | Hạn token đặt lại mật khẩu (D-13) | `30` | |
| `COOKIE_SECURE` | Cờ `Secure` của `dw_rt` | `false` | Phải là `true` |
| `LOGIN_MAX_FAILS` | Số lần sai trước khi khoá (D-13) | `5` | |
| `LOGIN_FAIL_WINDOW_MIN` | Cửa sổ đếm sai | `15` | |
| `LOGIN_LOCK_MIN` | Thời gian khoá | `15` | |
| `RL_REGISTER_PER_HOUR_PER_IP` | Đăng ký / giờ / IP | `5` | |
| `RL_LOGIN_PER_10MIN_PER_IP` | Đăng nhập / 10 phút / IP | `20` | |
| `RL_REFRESH_PER_MIN_PER_IP` | Refresh / phút / IP | `30` | |
| `RL_FORGOT_PER_HOUR_PER_EMAIL` | Quên mật khẩu / giờ / email | `3` | |
| `RL_FORGOT_PER_HOUR_PER_IP` | Quên mật khẩu / giờ / IP | `10` | |
| `RL_RESET_PER_HOUR_PER_IP` | Đặt lại mật khẩu / giờ / IP | `10` | |
| `RL_CHAR_CREATE_PER_HOUR` | Tạo nhân vật / giờ / tài khoản | `10` | |
| `RL_CHAR_DELETE_PER_HOUR` | Xoá nhân vật / giờ / tài khoản | `10` | |
| `RL_STATUS_PER_MIN_PER_IP` | `GET /api/public/status` / phút / IP | `60` | |
| `RL_API_PER_MIN_PER_IP` | Lưới an toàn cho mọi route `/api/*` khác | `300` | |
| `RL_SOCKET_CONNECT_PER_MIN_PER_ACCOUNT` | Kết nối socket / phút / tài khoản (D-28) | `10` | |
| `RL_SOCKET_CONNECT_PER_MIN_PER_IP` | Kết nối socket / phút / IP | `60` | |
| `AUTOSAVE_INTERVAL_MS` | Chu kỳ lưu vị trí (D-02) | `10000` | |
| `RECONNECT_GRACE_MS` | Thời gian giữ entity LINKDEAD (D-10) | `10000` | |
| `SNAPSHOT_EVERY_N_TICKS` | Chu kỳ snapshot (D-09) | `1` | |
| `AOI_RADIUS_X` / `AOI_RADIUS_Y` | Bán kính vào tầm (D-09) | `1000` / `700` | |
| `AOI_HYSTERESIS_PX` | Vùng đệm ra tầm | `200` | |
| `MAP_INSTANCE_CAPACITY` | Sức chứa mỗi khu | `50` | |
| `MAX_INSTANCES_PER_MAP` | Số khu tối đa mỗi map; đủ số khu và khu nào cũng đầy thì handshake trả `SERVER_FULL`, qua portal thì đẩy lùi kèm `system:notice` (D-38) | `10` | |
| `MAX_CHARACTERS_PER_ACCOUNT` | Số nhân vật còn sống tối đa (D-15) | `3` | |
| `INPUT_MAX_PER_SEC` | Tốc độ nạp token bucket `move:input` mỗi socket, token/giây (D-08, D-35); sức chứa cố định `INPUT_BUCKET_CAPACITY` = 60 | `30` | |
| `SOCKET_MAX_PAYLOAD_BYTES` | `maxHttpBufferSize`, 256–1 048 576; phải ≥ `CHAT_MAX_LEN` × 4 + 64 (tin chat dài nhất vừa một message, A-352) | `1024` | |
| `SOCKET_PING_INTERVAL_MS` / `SOCKET_PING_TIMEOUT_MS` | Heartbeat engine.io | `5000` / `5000` | |
| `VIOLATION_KICK_COUNT` / `VIOLATION_WINDOW_MS` | Ngưỡng kick vi phạm | `10` / `10000` | |
| `IDLE_TIMEOUT_MS` | Không có input khác 0 và không chat → `IDLE_TIMEOUT` | `1800000` | |
| `CHAT_MAX_LEN` | Độ dài chat tối đa (D-11), 1–200 (= `CHAT_RAW_MAX_LEN` / 2), kiểm chéo với `SOCKET_MAX_PAYLOAD_BYTES` lúc khởi động (A-352) | `200` | |
| `CHAT_RATE_COUNT` / `CHAT_RATE_WINDOW_MS` | Giới hạn chat | `5` / `10000` | |
| `MIN_CLIENT_VERSION` | Bản client tối thiểu (`/api/public/status` và handshake) | `0.1.0` | Bắt buộc |
| `MAINTENANCE_MODE` | Chặn đăng ký, đăng nhập, refresh (không xoay token, D-43) và kết nối game trừ `ADMIN`; đăng ký luôn bị chặn; đổi cần restart (D-14, D-31) | `false` | |
| `DEV_TOOLS` | Bật `/api/dev/*`; bị bỏ qua nếu `NODE_ENV` khác `development` (D-16, D-19) | `false` | Bị bỏ qua |
| `METRICS_LOG_INTERVAL_MS` | Chu kỳ ghi log metrics (D-19) | `10000` | |
| `SMTP_HOST` / `SMTP_PORT` | SMTP. `SMTP_HOST=localhost` (không phân biệt hoa thường, cho phép dấu chấm cuối) được `MailService` nối tới `127.0.0.1`; SNI và kiểm chứng chỉ TLS vẫn theo `localhost` (`apps/server/src/infra/mail/smtp-transport-options.ts`, QA-P1-07) | `localhost` / `1025` (Mailpit) | Bắt buộc |
| `MAIL_FROM` | Người gửi | `Dragon World <no-reply@dragonworld.local>` | Bắt buộc |
| `PUBLIC_APP_URL` | Gốc URL trong link đặt lại mật khẩu | `http://localhost:5173` | Bắt buộc |
| `GAME_INSTANCE_ID` | Định danh tiến trình game (presence, log, metrics) | `game-1` | Duy nhất mỗi tiến trình |
| `LOG_LEVEL` | Mức log pino | `info` | |
| `SEED_ADMIN_PASSWORD` | Mật khẩu admin seed; không có mặc định trong code | `pnpm bootstrap` sinh ngẫu nhiên khi tạo `.env` hoặc khi khoá đang trống/thiếu (AR-19) | Không dùng (seed không tạo admin khi `NODE_ENV=production`, [DATABASE.md](DATABASE.md) mục 11.3) |
| `SEED_BOT_PASSWORD` | Mật khẩu chung của bot `bot001…` (D-20) | `pnpm bootstrap` sinh ngẫu nhiên khi tạo `.env` hoặc khi khoá đang trống/thiếu | Không dùng |
| `SEED_BOT_COUNT` | Số tài khoản bot | `20` | Không dùng |

Host mặc định khi nối tới dịch vụ compose (chỉ bind `127.0.0.1`, A-63): PostgreSQL dùng `127.0.0.1`; Redis và SMTP giữ `localhost` theo D-17. Lý do (đo trên Windows 11 + Node 22, nơi `localhost` phân giải ra `::1` trước): nodemailer tự phân giải host rồi chỉ nối một địa chỉ (`::1`), nên không tới được Mailpit; vì vậy `MailService` nối `localhost` qua `127.0.0.1`. Query engine của Prisma thử lần lượt các địa chỉ, nhưng lần nối bị từ chối tới `::1` mất khoảng 2 s, nên mỗi kết nối mới của pool chậm thêm khoảng 2 s (`mail.int-spec` từ 14,4 s xuống 6,2 s sau khi đổi sang `127.0.0.1`). ioredis, `fetch` (đọc API Mailpit) và proxy Vite đi qua `net.connect` của Node 22 (`autoSelectFamily` bật sẵn) nên tự thử `127.0.0.1` ngay khi `::1` bị từ chối, không cần đổi ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-190).

Vite dev đọc `PORT` và `CLIENT_PORT` cùng nguồn với server (`apps/client/config/dev-server-env.ts`): env của tiến trình (kể cả giá trị rỗng) > `apps/server/.env` > mặc định `3000`/`5173`; giá trị rỗng nghĩa là mặc định, cổng không hợp lệ thì Vite dừng với thông báo nêu tên biến. Vite chỉ đọc file, không nạp file vào `process.env`. Thông báo cuối của `pnpm bootstrap` in URL theo cùng thứ tự (`tools/bootstrap/dev-ports.mjs`).

Biến chỉ test đọc, không thuộc schema của server: `MAILPIT_URL` là gốc API Mailpit mà test integration của server và e2e dùng để đọc thư, mặc định `http://localhost:8025`. Lượt test không nạp `.env` (xem trên), nên đặt biến này trong env của tiến trình; `.env.example` chỉ ghi nó ở dạng comment. Mailpit chạy ở cổng hoặc máy khác thì đặt cả `SMTP_PORT` (và `SMTP_HOST` nếu khác máy) lẫn `MAILPIT_URL` trong env của tiến trình test, vì lượt test không nạp `.env`. Biến chỉ `playwright.config.ts` đọc, không thuộc schema của server: `DW_E2E_SERVER_PORT` là cổng của server mà Playwright tự bật, mặc định `3001`. `webServer` truyền nó thành `PORT` cho server và cho client E2E (đích proxy `/api`, `/socket.io`) và dùng nó cho `webServer.url`; `CLIENT_PORT` (mặc định `5180` khi chạy Playwright) sinh `CORS_ORIGINS` và `PUBLIC_APP_URL` của server E2E. Hai biến này chỉ lấy từ env của tiến trình (Playwright không đọc `apps/server/.env`); giá trị rỗng nghĩa là mặc định; cổng ngoài 1–65535 hoặc hai cổng trùng nhau thì Playwright dừng ngay với thông báo nêu tên biến. `DW_E2E_CHANNEL` ở mục 15.2. Biến cổng host của Docker Compose (`DW_*_HOST_PORT`) ở mục 15.3. `DW_SNAPSHOT_RECORD_S` (chỉ `apps/server/test/snapshot-rate.int-spec.ts` đọc, M5): số giây ghi frame của NT1-27, mặc định 12, giới hạn 10–120; đặt `60` cho ca 60 s của QA MP-18 ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-371).

Biến chỉ công cụ bot tải đọc (M5, không thuộc schema của server): `DW_LOAD_SERVER_URL` (mặc định `http://localhost:<PORT>`) và `DW_LOAD_CLIENT_URL` (mặc định `http://localhost:<CLIENT_PORT>`, trang mà trình quan sát mở). Tham số `--server`/`--client` thắng hai biến này. `pnpm bots` đọc `PORT`, `CLIENT_PORT`, `CORS_ORIGINS` (Origin khi đăng xuất), `SEED_BOT_PASSWORD`, `SEED_BOT_COUNT`, `RL_SOCKET_CONNECT_PER_MIN_PER_IP` (chỉ để cảnh báo ở preflight; server có thể chạy với giá trị khác) và `DW_E2E_CHANNEL` theo cùng thứ tự với Vite dev: env của tiến trình > `apps/server/.env` > mặc định. Thiếu hoặc sai `SEED_BOT_PASSWORD` thì thông báo chỉ nêu tên biến ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-381).

Client chỉ có biến công khai `VITE_APP_VERSION` (gửi trong `clientVersion`). Không có bí mật nào ở frontend.

### 15.2 Khởi động và lệnh

```bash
docker compose up -d   # postgres, redis, mailpit (D-03, D-33)
pnpm install
pnpm bootstrap         # tools/bootstrap: tạo apps/server/.env từ .env.example nếu chưa có (sinh SEED_*_PASSWORD);
                       # .env đã có thì chỉ điền SEED_*_PASSWORD đang trống hoặc thiếu, không đổi giá trị đã có (A-192);
                       # chờ Postgres sẵn sàng (≤ 60 s), prisma migrate deploy, seed; chạy lại nhiều lần vẫn an toàn
pnpm dev               # shared tsc --watch + server :3000 + client :5173 (cổng theo PORT, CLIENT_PORT ở mục 15.1)
```

| Lệnh | Việc làm |
|---|---|
| `pnpm test:unit` | Vitest unit của mọi package; không cần Docker (D-04) |
| `pnpm test:e2e` | Vitest integration của server trên `dragonworld_test` + Redis `/1` (`pnpm --filter @dw/server test:int`: `prisma generate`, build server bằng `tsc -p tsconfig.build.json` vì `persistence-process` chạy `dist/main.js` làm tiến trình con (A-301), rồi Vitest kèm ngưỡng độ phủ dòng `modules/auth` ≥ 80%, NT1-06, A-189), sau đó `playwright install chromium firefox webkit` (chỉ tải ở lần đầu, cần mạng) rồi Playwright với `playwright.gate.config.ts` (gate hành vi: như `playwright.config.ts`, project `chromium`, `firefox`, `webkit`, mặc định 2 worker (project `webkit` 1 worker; ở gate các test NT1-30 mất mạng chạy riêng 1 worker ở project `chromium-net` rồi `firefox-net` sau khi `chromium` và `firefox` xong, A-387, và `webkit` chạy sau cùng, A-383), `retries: 0`, bỏ test tag `@perf`; ngưỡng thời gian chỉ là giới hạn chống treo; server e2e đặt heartbeat 10 s / 20 s, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-349, A-350, A-383); Playwright tự bật server (bản build) và client (bản build qua `vite preview`, A-176) bằng `webServer`, `globalSetup` (`e2e/global-setup.ts`) reset `dragonworld_test` + Redis `/1` và seed tối thiểu (điều khoản, thông báo) bằng cùng hàm `resetTestData()` với Vitest integration ([DATABASE.md](DATABASE.md) mục 8.6); cần Docker đang chạy (D-04). Máy không tải được trình duyệt của Playwright: đặt `DW_E2E_CHANNEL=msedge` (hoặc `chrome`) để project `chromium` chạy trên trình duyệt cài sẵn rồi chạy riêng phần Playwright bằng `pnpm test:playwright --project=chromium` (không gọi `playwright install`); `MAILPIT_URL` (mặc định `http://localhost:8025`) là gốc API Mailpit mà test integration và E2E đọc thư; cổng của stack E2E là `DW_E2E_SERVER_PORT` (server, mặc định `3001`) và `CLIENT_PORT` (client, mặc định `5180`), đặt trong env của tiến trình (mục 15.1, 15.3) |
| `pnpm test` | Chạy `test:unit` rồi `test:e2e` |
| `pnpm test:perf` | Build `@dw/shared`, `playwright install chromium` (chỉ tải ở lần đầu) rồi đo hiệu năng E2E khi máy rảnh (`playwright.perf.config.ts`, cùng `webServer`/`globalSetup`/env với gate): project `perf` trên Chromium, 1 worker, tuần tự, chạy test tag `@sla` với đúng ngưỡng của tài liệu và test `@perf` (dự đoán 2 phút P1-42, D-01 NT1-23); in bảng số đo kèm % bận CPU và ghi `test-results/perf-summary.json` (kể cả mục `data`: dữ liệu chỉ để báo cáo như `smoothness.extras` của NT1-23, A-354, và khối "NT1-23 vi phạm và trang khựng (chỉ báo cáo)": từng vi phạm kèm giá trị, mốc giờ, cùng tác vụ dài, LoAF, nhịp rAF, heap của cả hai trang, dòng tóm tắt in dưới bảng, A-389) cho mục "Số đo hiệu năng" của báo cáo nghiệm thu ([ROADMAP.md](ROADMAP.md) mục 6, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-349); không thay cho gate |
| `pnpm db:migrate` / `db:seed` / `db:reset` | Prisma migrate dev / seed / reset; `db:reset` phá dữ liệu nên chỉ người dùng chạy ([DATABASE.md](DATABASE.md) mục 8.1); `db:seed` (cả bước seed của `pnpm bootstrap`) chỉ chạy `prisma generate` khi Prisma Client đã sinh cũ hoặc chưa có (`tools/prisma-generate`), nên chạy được khi server đang chạy nếu client đã khớp ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-388) |
| `pnpm db:backup` (GĐ3) | pg_dump ([DATABASE.md](DATABASE.md) mục 9) |
| `pnpm seed:bots` | Tạo `bot001…botNNN` (luôn 3 chữ số, `SEED_BOT_COUNT` 1–999), mỗi tài khoản 1 nhân vật (D-20, D-46); không chạy `prisma generate`, nên chạy được khi server đang chạy (A-384) |
| `pnpm bots --count 20 --map dawn_village --duration 300 --spread 600` | Bot tải `tools/load-bot` (package `@dw/load-bot`, P1-53; lệnh nghiệm thu NT1-38; NT1-37 thêm `--count 30 --observer mobile`). Script gốc: `pnpm build:shared && playwright install chromium && pnpm --filter @dw/load-bot start` (script `start` là `node --import tsx src/main.ts`). Các bước: (1) preflight: `GET /health` phải 200 và `GET /api/dev/metrics` phải trả lời; chưa kết nối được hoặc gặp 5xx thì thử lại mỗi 0,5 s, tối đa 30 s (`pnpm build:shared` ghi lại `packages/shared/dist` nên server của `pnpm dev` tự khởi động lại một lần đúng lúc này); `GET /api/dev/metrics` trả 404 nghĩa là server chưa bật `DEV_TOOLS=true` (với `NODE_ENV=development`); (2) ramp: đăng nhập `bot001…` lần lượt cách nhau `--ramp-ms` (mặc định 250) qua `POST /api/auth/login`; 401 đầu tiên dừng ngay, để mật khẩu sai không khoá hàng loạt tài khoản bot (D-13); (3) gom: đưa bot về dải `--spread` (tâm spawn `default`, cách mép map ≥ 32 px, cách portal ≥ 96 px) và cùng một khu; bot ở map khác tự đi qua portal; (4) trình quan sát vào thế giới, rồi khởi động `--warmup` (mặc định 10 s); (5) cửa sổ đo `--duration` giây: đọc `GET /api/dev/metrics?clients=1` mỗi `--poll-ms` (mặc định 1000); (6) dọn: ngắt socket, đăng xuất. Mọi lần chạy tải đặt `RL_LOGIN_PER_10MIN_PER_IP=1000`: N bot + 2 lần đăng nhập của trình quan sát (REST + UI) cùng một IP; đặt trong env của tiến trình `pnpm dev` (thắng `apps/server/.env`) hoặc trong `.env` của lần chạy đó (mặc định 20 lần/10 phút/IP, D-17). Mỗi bot và trình quan sát mở một kết nối socket, tính vào `RL_SOCKET_CONNECT_PER_MIN_PER_IP` (mặc định 60 lần mỗi 60 s trượt theo IP, D-28): lượt hơn khoảng 58 bot thì đặt biến này ≥ N + 2 rồi khởi động lại server, và lượt trước dừng sớm sau khi bot đã kết nối thì chờ 60 s rồi mới chạy lại; preflight cảnh báo khi N + 1 vượt giá trị đọc được, còn `connect_error RATE_LIMITED` lúc vào thế giới nêu đúng biến này. Chạy nhiều bot hơn `SEED_BOT_COUNT` thì tăng biến này rồi chạy lại `pnpm seed:bots`. Kết quả ghi JSON `dw-load-report/1` vào `load-results/<UTC>-<map>-c<N>-<observer>.json` (đã gitignore). Mã thoát: 0 không tiêu chí nào trượt (tiêu chí thiếu số đo `incomplete`, tóm tắt in "CHƯA ĐỦ SỐ ĐO", cũng thoát 0: chỉ tính đạt khi `verdict.criteria['NT1-38'].status` hoặc `['NT1-37']` là `pass`), 1 có ngưỡng trượt, 2 lỗi chuẩn bị, 130 Ctrl+C (vẫn ghi báo cáo dở dang; dưới `pnpm bots` trên Windows, pnpm trả dấu nhắc ngay với mã thoát của pnpm, không phải 130, trong khi công cụ vẫn dọn dẹp rồi in tóm tắt và dòng `File JSON:`: chờ dòng đó rồi mới đóng terminal; muốn thấy mã 130 thì sau `pnpm build:shared` chạy thẳng `cd tools/load-bot; node --import tsx src/main.ts <tham số>`). Luật đạt và trình quan sát: [ASSUMPTIONS.md](ASSUMPTIONS.md) A-376..A-382 |
| `pnpm scan:bundle` | P1-50 (NT1-40, NT1-46): `vite build` bản production của client vào `apps/client/dist` (như bước client của `pnpm build`, bước này xoá cả `apps/client/dist/e2e` nên không chạy cùng lúc với Playwright) rồi `tools/bundle-scan` quét `apps/client/dist` trừ `dist/e2e`: lỗi khi có chuỗi `__DW_DEBUG__`, chunk `dw-debug`, source map, hoặc giá trị của `JWT_ACCESS_SECRET`, `REFRESH_TOKEN_SECRET`, `SEED_ADMIN_PASSWORD`, `SEED_BOT_PASSWORD`; chỉ in tên biến và nguồn, không in giá trị; báo cáo `test-results/bundle-scan.json`; mã thoát 0 sạch, 1 có phát hiện hoặc bước `vite build` lỗi (khi đó output không có dòng `Quét bundle`), 2 lỗi của công cụ quét (thiếu bản build chỉ khi chạy thẳng `node tools/bundle-scan/index.mjs`) ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-375) |
| `pnpm typecheck` / `lint` / `format` | tsc (cả `e2e/tsconfig.json`), ESLint (kèm quét bản quyền), Prettier |
| `pnpm test:playwright` (thêm `--project=chromium`, `firefox` hoặc `webkit` để chạy một trình duyệt) | Chỉ phần Playwright, không cài trình duyệt, với `playwright.config.ts`: ba trình duyệt chạy cùng lúc, nhận bộ lọc file; lượt cả bộ theo đúng thứ tự của gate (test NT1-30 mất mạng chạy riêng sau Chromium, Firefox; WebKit sau cùng) thì thêm `--config playwright.gate.config.ts` (A-383, A-387); `DW_REPEAT=10` lặp các ca "10/10 lần" (NT1-30, NT1-31, NT1-51) của `reconnect`, `network-cut`, `settings` và integration `reconnect`, `persistence`, `persistence-process`; `DW_CUT_MATRIX` (ví dụ `3000,5000,7000,9000`) thêm một test NT1-30 cắt mạng thật cho mỗi độ dài cắt, chọn bằng `--grep "ma trận"` ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-387); không chạy song song với Vitest (QA-P1-12) |

Gate không có ngưỡng phụ thuộc tốc độ máy: phép đo thời gian lấy mốc trong trang (`e2e/support/page-socket-log.ts`, `e2e/support/page-watch.ts`), gate so với giới hạn chống treo, `pnpm test:perf` so với đúng ngưỡng của tài liệu (`e2e/support/sla.ts`); mỗi số đo kèm mức bận CPU lúc đo (`e2e/support/machine-load.ts`, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-349). Spec E2E ở M3: `world-hud`, `world-presence`, `world-controls`, `world-camera`, `world-portal`, `world-audio`, `world-prediction`, `mobile-landscape`; vị trí thử của từng spec cách nhau hơn bán kính AOI để chạy song song ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-269). M4 thêm `two-players`, `smoothness` (`@perf`), `world-aoi`, `chat`, `settings`, `reconnect`, `kicked`, `no-fake-elements`, `mobile-touch-cdp` (chỉ Chromium, A-350), `system-notice-layout`; spec màn Game dùng fixture `e2e/support/fixtures.ts` (phát `pagehide` sau mỗi test để không để lại entity `LINKDEAD`), lọc theo tên nhân vật của chính spec (A-314, A-347). M5 thêm `full-flow` (đăng ký → tạo nhân vật qua giao diện → đi bộ hết `dawn_village` từ spawn mặc định qua portal tới đầu trái `windy_meadow`; không đếm người chơi khác, A-368), `physics-parity` (không cần server game, trang rỗng, A-367) và `debug-contract` (hợp đồng `__DW_DEBUG__` và 23 `data-testid` của D-18, A-374); cả ba chạy trên ba trình duyệt. Vòng sửa sau nghiệm thu GĐ1 thêm `network-cut` (NT1-30 cắt mạng thật: chế độ từ chối `refuse()` của `e2e/support/ws-control.ts` ở `e2e/support/ws-refuse.ts`, kết quả mong đợi theo độ dài cắt ở `e2e/support/cut-outcome.ts`, quy tắc làm lại lượt ở `e2e/support/reconnect-round.ts`; ba trình duyệt; A-387); test NT1-30 cũ của `reconnect` thành biến thể "mạng treo". `smoothness` (`@perf`) ghi thêm dữ liệu "trang khựng" chỉ để báo cáo (`e2e/support/long-tasks.ts`, `stall-samplers.ts`, `stall-report.ts`, `stall-window.ts`, `stall-lines.ts`; A-389).

Thứ tự build: clone sạch chưa có `packages/shared/dist`, nên các script `bootstrap`, `seed:bots`, `bots`, `test:unit`, `test:e2e`, `test:perf`, `typecheck`, `build` chạy `pnpm --filter @dw/shared build` trước (`scan:bundle` không cần, vì Vite nạp `@dw/shared` từ source TS). `pnpm dev` build shared một lần, rồi chạy song song `tsc --watch` của shared, server ở chế độ watch (theo dõi cả `packages/shared/dist` để khởi động lại khi shared đổi) và Vite.

`pnpm-workspace.yaml` (D-21; `qa/` do QA sở hữu, đội dev chỉ thêm dòng `qa`, không sửa gì bên trong; `tools/load-bot` là package `@dw/load-bot` của đội dev, thêm ở M5):

```yaml
packages:
  - 'apps/*'
  - 'packages/*'
  - 'tools/load-bot'
  - 'qa'
```

### 15.3 Docker Compose

`docker-compose.yml` có khoá gốc `name: dragonworld` để tên project và container không lấy theo tên thư mục repo (D-23, AR-18). Cổng chỉ bind `127.0.0.1` (A-63).

| Service | Image | Cổng | Volume | Healthcheck |
|---|---|---|---|---|
| `postgres` | `postgres:16-alpine`; db `dragonworld`, user `dw`, mật khẩu dev `dw_dev_password` | `127.0.0.1:5432` | `dw-pg-data`; mount `./docker/postgres/init` vào `/docker-entrypoint-initdb.d` (tạo `dragonworld_test`) | `pg_isready -U dw -d dragonworld` |
| `redis` | `redis:7-alpine` | `127.0.0.1:6379` | `dw-redis-data` | `redis-cli ping` |
| `mailpit` | `axllent/mailpit` (ghim tag v1.x) | `127.0.0.1:1025` (SMTP), `127.0.0.1:8025` (UI) | — | healthcheck có sẵn của image (`/mailpit readyz`) |

Chạy stack thứ hai song song trên cùng máy (ví dụ QA trên bản clone, A-139):

- Đổi tên project bằng `COMPOSE_PROJECT_NAME` hoặc `docker compose -p <tên>`. Hai cách này ưu tiên hơn khoá `name`, nên container và volume có tên riêng (ví dụ `<tên>_dw-pg-data`).
- Đổi cổng host bằng `DW_PG_HOST_PORT`, `DW_REDIS_HOST_PORT`, `DW_SMTP_HOST_PORT`, `DW_MAILPIT_UI_HOST_PORT` (mặc định 5432, 6379, 1025, 8025; vẫn bind `127.0.0.1`). Đặt trong môi trường của shell hoặc file `.env` ở thư mục gốc repo (Compose tự đọc; đã có trong `.gitignore`).
- Trỏ server và test sang cổng mới bằng các biến sẵn có: `DATABASE_URL`, `DATABASE_URL_TEST`, `REDIS_URL` (test vẫn phải là DB index 1), `SMTP_PORT`, `MAILPIT_URL` (test đọc thư), `PORT`, `CLIENT_PORT`, `CORS_ORIGINS`, `PUBLIC_APP_URL`. Đặt trong `apps/server/.env` của bản đó, hoặc trong môi trường tiến trình (biến môi trường tiến trình luôn ưu tiên hơn `.env`).
- Lượt Playwright của bản thứ hai: đặt `DW_E2E_SERVER_PORT` và `CLIENT_PORT` trong env của tiến trình (ví dụ PowerShell `$env:DW_E2E_SERVER_PORT='3002'; $env:CLIENT_PORT='5181'`), vì `playwright.config.ts` không đọc `apps/server/.env` và tự sinh `PORT`, `CORS_ORIGINS`, `PUBLIC_APP_URL` của server E2E từ hai biến này; `DATABASE_URL_TEST`, `REDIS_URL` (DB index 1) và `MAILPIT_URL` cũng đặt trong env của tiến trình. Hai lượt E2E chỉ chạy song song được khi mỗi lượt ở một bản checkout riêng (cùng bản thì dùng chung `apps/client/dist/e2e`, `test-results/`, `playwright-report/`) và có DB test, Redis riêng: `test:int` và `globalSetup` gọi `resetTestData()`, xoá sạch DB test và Redis `/1` mà lượt kia đang dùng. Mailpit dùng chung được cho phần Playwright vì spec E2E lọc thư theo địa chỉ người nhận duy nhất ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-191).

### 15.4 Vite khi dev: proxy và alias `@dw/shared`

```ts
// apps/client/vite.config.ts (trích)
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';

const apiTarget = `http://localhost:${process.env.PORT ?? 3000}`;
export default defineConfig({
  resolve: {
    alias: [
      // content/ nằm ở packages/shared/content (không nằm trong src/) — phải khớp trước alias gốc
      { find: /^@dw\/shared\/content\//, replacement: fileURLToPath(new URL('../../packages/shared/content/', import.meta.url)) },
      { find: /^@dw\/shared$/, replacement: fileURLToPath(new URL('../../packages/shared/src/index.ts', import.meta.url)) },
    ],
  },
  server: {
    port: Number(process.env.CLIENT_PORT ?? 5173),
    strictPort: true,
    host: '127.0.0.1',                                // Windows + Node 22: 'localhost' chỉ bind [::1] (xem dưới)
    proxy: {
      '/api': { target: apiTarget },                 // không bật xfwd: GĐ1 không tin X-Forwarded-For (mục 14, AR-17)
      '/socket.io': { target: apiTarget, ws: true },
    },
  },
});
```

Không để `host` mặc định (`'localhost'`): trên Windows 11 + Node 22, `localhost` phân giải ra `::1` nên Vite chỉ nghe `[::1]` và `http://127.0.0.1:5173` bị từ chối, phá D-06. Nghe `127.0.0.1` thì cả `http://127.0.0.1:5173` lẫn `http://localhost:5173` đều mở được (trình duyệt tự thử IPv4 sau IPv6). Server NestJS gọi `app.listen(PORT)` không truyền host nên nghe cả IPv4 và IPv6, không cần đổi.

`apps/client/tsconfig.json` khai báo cùng ánh xạ cho TypeScript: `"paths": { "@dw/shared": ["../../packages/shared/src/index.ts"] }` và `"types": ["vite/client"]`. Import `import url from '@dw/shared/content/maps/dawn_village.tmj?url'` (mục 6.5) có kiểu nhờ khai báo `*?url` của `vite/client`, không cần thêm `paths`.

Client luôn gọi đường dẫn tương đối (`/api/...`, `io('/game')`), nên cookie `dw_rt` cùng origin với trang. Mở `http://localhost:5173` và `http://127.0.0.1:5173` cho ra 2 kho cookie độc lập, đúng định nghĩa "2 trình duyệt" của D-06. Vì proxy không gửi `X-Forwarded-For`, mọi request đi qua Vite có IP `127.0.0.1`, nên giới hạn theo IP tính chung cho mọi client dev; khi test e2e cần nhiều lượt đăng ký/đăng nhập thì nâng ngưỡng `RL_*` qua env của lần chạy đó (D-17).

## 16. Observability, khả năng kiểm thử & xử lý lỗi

### 16.1 Log pino

| Trường | Có ở | Ví dụ |
|---|---|---|
| `service`, `instance`, `version` | Mọi dòng (base) | `dw-server`, `game-1`, `0.1.0` |
| `reqId`, `method`, `route`, `status`, `ms`, `accountId` | Request REST | `POST /api/auth/login 401 38ms` |
| `socketId`, `accountId`, `characterId`, `event` | Log socket | handshake, disconnect, vi phạm |
| `mapId`, `instanceId`, `tick` | Log game | `tick.slow`, chuyển map |

Redact theo [PROTOCOL.md](PROTOCOL.md) mục 11.6: `req.headers.authorization`, `req.headers.cookie`, `res.headers["set-cookie"]`, `req.body.password`, `req.body.newPassword`, `req.body.token`, `*.accessToken`, `handshake.auth.token`. Không log nội dung chat, không log payload vi phạm đầy đủ. Log có tên cố định: `tick.slow`, `tick.overrun` (mỗi loại tối đa 1 dòng/giây kèm `count`, A-207, A-239), `tick.skipped`, `tick.error` (`{ tick, phase }`, kể cả `phase: 'defer'`, `'skip'`), `metrics`, `protocol_violation`, `persistence.save_failed`, `persistence.unsaved_on_shutdown`, `persistence.gone_handler_failed`, `world.transfer`, `world.leave`, `character.level_fixed` (`{ characterId, stored, computed }`), `character.position_reset`, `session.connect`, `session.disconnect`, `session.handshake_rejected` (`info`; `warn` khi `INTERNAL`), `session.handshake_error` (kể cả `stage: 'touch_last_login'`), `session.handshake_timeout` (kèm bước), `session.kick` (mỗi lần server gửi `kicked`, kèm `reason`; cùng tên với audit action `session.kick` ở mục 14, A-209), `session.orphaned`, `session.presence_foreign`, `session.notices_failed`, `session.socket_error` (kể cả `stage: 'handler'`), `presence.write_failed` (kể cả `op: 'remove'`), `presence.refresh_failed`, `shutdown.timeout`. M4 thêm: `session.linkdead` (`info`: `{ reason, graceMs, socketId, accountId, characterId, eid, lifecycle, mapId, instanceId }`), `chat.send` (`info`: chỉ `{ event, characterId, len }`, không bao giờ có nội dung, A-293), `shutdown.begin` (`{ signal, sockets, entities }`), `shutdown.flushed` (`{ saved, unsaved, ms }`), `shutdown.complete` (`{ ms, unsaved, exitCode }`; `unsaved` là `null` khi bước lưu hỏng giữa chừng, D-52), `shutdown.step_failed` (`error`: `{ step, error }`, `step` thuộc `gate`, `notice`, `http`, `freeze`, `flush`, `kick`, `presence`, `audit`), `server.listening` (`{ port, pid }`), `world.leave_listener_failed` (`error`: `{ cause, characterId, error }`), `world.grace_listener_failed` (`error`: `{ characterId, count, error }`, tối đa 1 dòng/giây), `audit.flush_timeout` (`warn`: `{ pending }`); `world.leave` có thêm nguyên nhân `grace_expired`, `revoked`; `persistence.unsaved_on_shutdown` ở mức `error`, kèm `characterId, mapId, x, y` và mọi cột RAM sở hữu (cấp nhân vật tên `charLevel`). Không trường log nào được tên `level`: đó là khoá mức log của pino, trùng thì dòng log bị đọc sai mức. Mọi môi trường log JSON ra stdout (A-65), không định dạng trong tiến trình; khi dev có thể pipe qua `pino-pretty` (devDependency, AR-23), ví dụ `pnpm --filter @dw/server start:pretty`. Access log REST chỉ có `req` = `{ method, route, remoteAddress }`: không url kèm query, không query, không header request ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-137).

Log vi phạm có cấu trúc (D-08), mức `warn`:

```json
{ "msg": "protocol_violation", "code": "RATE_LIMITED", "socketId": "Xb3...", "accountId": "6f1c...", "characterId": "a9d2...", "event": "move:input", "suppressed": 12 }
```

`suppressed` = số lần cùng cặp (event, mã) bị gộp không ghi log kể từ dòng trước (A-202); `INVALID_PAYLOAD` thêm `path`, `zodCode`.

### 16.2 Health và metrics

- `GET /health` ở đường dẫn gốc, không có prefix `/api`, không rate limit (D-19). Server chạy `SELECT 1` và Redis `PING`, mỗi lệnh timeout 1 s. Trả `{ status: 'ok' | 'degraded', db: 'up' | 'down', redis: 'up' | 'down', uptimeSec, version }`; HTTP 200 khi cả hai up, 503 nếu không.
- `MetricsService` (`modules/world/metrics.service.ts`, AR-05, P1-35): histogram thời gian tick (vòng đệm 200 tick = 10 s, `tick-histogram.ts`); bộ đếm cộng dồn từ lúc khởi động `MetricsTotals` (`metrics-totals.ts`: tick chạy/bỏ/chậm/quá hạn, input bị bỏ vì tràn hàng đợi, phân bố độ sâu hàng đợi input) không bao giờ đặt lại; `OutboundPhase.snapshotsSkipped` đếm snapshot bị bỏ vì áp lực ngược. Chỉ khi `NODE_ENV=development` ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-359): `TrafficMeter` (`traffic-meter.ts`) được `GameGateway.handleConnection` gắn vào mỗi socket `/game` trước `SessionLifecycle.onConnected` (nên `session:welcome`, `map:enter` được tính) và nghe `socket.conn.on('packetCreate')` (S→C) và `socket.conn.on('packet')` (C→S), tính bằng `engineFrameBytes` ([PROTOCOL.md](PROTOCOL.md) mục 6.7, A-357); bước `input-depth` của tick ghi độ sâu hàng đợi (mục 8.2 bước 1b, A-360); production không gắn listener nào. Mọi cửa sổ là hiệu của hai bản chụp tổng (`diffDevMetricsTotals` của `@dw/shared`): dòng log `metrics` mỗi `METRICS_LOG_INTERVAL_MS` (10000) tính trên cửa sổ từ dòng trước và có `tickHz`, `tickMs {p50, p95, p99}`, `ticks {ran, skipped, slow, overrun}`, `sockets`, `rooms`, `entitiesByRoom`, `bytesSent`/`bytesRecv` `{ total (từ lúc khởi động), perClientPerSec (byte ÷ client-giây của cửa sổ) }`, `inputQueueDepthP95`, `inputQueueDropped`, `snapshotsSkipped` ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-207, A-240); `GET /api/dev/metrics` (D-19, khi dev + `DEV_TOOLS=true`, `modules/dev-tools/dev-metrics.controller.ts`) trả `DevMetricsResponse` của [PROTOCOL.md](PROTOCOL.md) mục 10.5 trên cửa sổ trượt ≈ 10 s (vòng đệm 11 bản chụp mỗi giây, lấy ở cuối tick, A-358), cộng `totals` cộng dồn, `process` và tuỳ chọn `clients` (`?clients=1`); GET không đổi trạng thái nên không làm lệch cửa sổ log. Số liệu tồn đọng lưu DB (`persistence { pending, failed, lastWriteMs }`) chưa đưa vào endpoint ở GĐ1 (A-361).

- Công cụ dev (D-16): `POST /api/dev/characters/:id/stats` body `{ hp?, ki?, exp? }`, Bearer, chủ nhân vật hoặc `ADMIN` (role đọc lại từ DB, tài khoản không `BANNED`; sai → 404, A-206). Nhân vật online: sửa entity trong RAM, `player:stats` (và `entity:update { eid, level }` khi đổi cấp) đi ở bước 4 của tick kế tiếp (A-205), rồi lưu ngay qua `PersistenceService.saveNow` (`'gone'` → 404, lỗi ghi → 503); offline: ghi DB trong khoá theo tài khoản sau khi chờ bản lưu đang chờ (≤ 5 s, quá hạn → 503); trả 200 sau khi lưu xong (thứ tự ở mục 12); ghi audit `dev.stats.set`. Module `dev-tools` không được đăng ký khi điều kiện không thoả, nên route trả 404 như mọi đường dẫn lạ.

### 16.3 `window.__DW_DEBUG__` và `data-testid` (D-18)

Chỉ có khi `import.meta.env.DEV`; bản build production loại bỏ hoàn toàn. Cài bằng `Object.defineProperty(window, '__DW_DEBUG__', { get })`, mỗi lần đọc trả về một bản sao đã `Object.freeze` của trạng thái frame vừa vẽ (ghi mỗi frame ở bước 5 mục 6.4, không lấy mẫu thưa), nên chỉ đọc được. Tiêu chí "không có bước nhảy > 32 px giữa 2 frame" (D-01, [ROADMAP.md](ROADMAP.md) NT1-23 (b)) được đo bằng cách đọc `__DW_DEBUG__` đúng 1 lần mỗi frame trong vòng `requestAnimationFrame` và so 2 lần đọc liên tiếp.

```ts
interface DwDebug {
  readonly map: { mapId: string; instanceId: string } | null;
  readonly tick: number;                                   // tick server ước lượng
  readonly renderTick: number;                             // tick đang nội suy entity khác: clock.renderTick(now) của frame (RenderClock, D-54, PROTOCOL.md mục 7.4)
  readonly latestSnapshotTick: number;                     // tick của snapshot mới nhất đã nhận
  readonly self: {
    eid: number; predicted: { x: number; y: number }; server: { x: number; y: number };
    ackSeq: number; pendingInputs: number; corrections: number;
    correctionsOver2Px: number; textureKey: string; anim: number; flags: number; // dev (A-229)
    recentStepY: readonly number[];                        // y dự đoán sau mỗi bước 50 ms gần nhất (tối đa 64)
    render: { x: number; y: number }; nameplate: string; nameplateVisible: boolean; snaps: number; // M4: vị trí vẽ, số lần reconcile đặt thẳng
  } | null;
  readonly entities: ReadonlyArray<{ eid: number; name: string; level: number; x: number; y: number; serverX: number; serverY: number;
    anim: number; flags: number; mode: 'interp' | 'hold' | 'extrap' | 'snap'; textureKey: string | null;
    nameplate: string; nameplateVisible: boolean }>;    // M4: x/y (và anim/flags) = mẫu đã nội suy đang vẽ, trễ ≈ 100 ms; serverX/serverY = mẫu server mới nhất (A-315)
  readonly fps: number;                                    // khung World thật sự vẽ mỗi giây (sau FramePacer, A-271)
  readonly pingMs: number | null;                          // null trước time:pong đầu tiên
  readonly transition: {                                   // performance.now() của lần chuyển map gần nhất
    mapEnterAt: number | null; readyAckAt: number | null; fadeInDoneAt: number | null;
    loadMs: number | null; buildMs: number | null; phase: string; count: number;   // dev (A-229)
  };
  readonly textureCount: number;                           // số texture trong Phaser TextureManager (bỏ key '__*')
  readonly connection: ConnectionState;                    // mục 13.1
  readonly socketErrors: number;                           // dev: số event `error` đã nhận
  readonly camera: { scrollX: number; scrollY: number; viewW: number; viewH: number; zoom: number; mapW: number; mapH: number };
  readonly parallax: { far: Rect; near: Rect; skyFillH: number }; // hình chữ nhật đặt lớp, tính từ góc trên trái khung nhìn (px thế giới)
  readonly audio: { unlocked: boolean; music: string | null; musicVolume: number; sfxVolume: number; sfxPlayed: number;
    musicGain: number | null; sfxGain: number | null };    // M4: gain thật của từng kênh, null trước khi mở khoá âm thanh
  // M4 (A-315):
  readonly frame: number;                                  // tăng 1 mỗi frame vẽ
  readonly now: number;                                    // performance.now() của frame
  readonly views: { active: number; pooled: number; pendingTextures: number };
  readonly interp: { bufferMs: number | null; lastDelayMs: number | null;
    renderClock: { jumps: number; jumpMaxTicks: number; holds: number; holdMs: number; brakeMs: number; anchors: number } }; // D-54, chỉ báo cáo
  readonly session: { welcomes: number; resumed: boolean | null;
    enter: { reason: string; mapId: string; instanceId: string; spawn: { x: number; y: number } } | null };
  readonly smoothness: DwDebugSmoothness;                  // số đo D-01, bên dưới
}
```

Kiểu đầy đủ ở `apps/client/src/game/debug/debug-types.ts` (`DwDebugSnapshot`); mã cài đặt (`game/debug/dw-debug.ts`) chỉ được nạp bằng import động trong nhánh `import.meta.env.DEV`, nên bản build production không chứa tên biến (NT1-40). Getter trả `null` trước frame đầu tiên; `camera.zoom` là zoom của camera Phaser (= zoom CSS × DPR); `textureCount` gồm cả texture canvas mà Phaser tự tạo cho `Text` (nameplate, kể cả 32 view cấp sẵn từ M4) và hai TileSprite parallax ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-229, A-260, A-306). `pnpm scan:bundle` (`tools/bundle-scan`, P1-50) build bản production rồi quét `apps/client/dist` (trừ `dist/e2e`): có chuỗi `__DW_DEBUG__`, chunk `dw-debug`, file `.map` hoặc source map nhúng là lỗi (NT1-40); cùng lệnh đó kiểm giá trị secret của NT1-46 ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-375).

Ngoài các trường của D-18, tài liệu này thêm `renderTick`, `latestSnapshotTick`, `entities[].serverX/serverY`, `transition` và `textureCount` (chỉ ở dev) để đo [ROADMAP.md](ROADMAP.md) NT1-19, NT1-20, NT1-23: độ trễ nội suy = `(latestSnapshotTick − renderTick) × 50 ms` ([PROTOCOL.md](PROTOCOL.md) mục 7.4; tiêu chí D-01 tính tại lúc áp dụng mỗi snapshot, A-303); độ lệch D-01 của người khác = khoảng cách từ `x, y` tới `serverX, serverY`, của chính mình = từ `self.predicted` tới `self.server`; thời gian chuyển map = `fadeInDoneAt − mapEnterAt` (server gửi `map:enter` ngay trong tick phát hiện chạm portal, mục 8.2 bước 3, nên mốc này chỉ trễ hơn lúc phát hiện bằng thời gian truyền gói).

`data-testid` viết kebab-case theo mẫu `<màn-hình>-<phần-tử>`. Danh sách D-18 (ví dụ `login-username`, `char-play`, `hud-hp-bar`, `chat-input`, `reconnect-overlay`, `joystick`, `btn-jump`, `rotate-device-overlay`) cộng các id trong [MASTER_SPEC.md](MASTER_SPEC.md) Phần 17 (kể cả hai thanh âm lượng `settings-music-volume`, `settings-sfx-volume` của D-45), cộng `char-create-gender-male`, `char-create-gender-female` ([MASTER_SPEC.md](MASTER_SPEC.md) Phần 4.5, D-40, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-124). Tài liệu này thêm `reconnect-retry` và `kicked-dialog` (AR-16). M3 thêm ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-235): `hud`, `hud-top-left`, `hud-top-right`, `hud-name`, `hud-level`, `hud-map-name`, `hud-instance`, `hud-minimap-self`, `hud-minimap-player`, `hud-minimap-portal` (mỗi điểm có `data-world-x`/`data-world-y`; khung `hud-minimap` có `data-map-width`/`data-map-height`), `character-info-window` (+ `-close`), `character-info-name|race|level|hp|ki|exp|power|potential|gold|atk|def|crit|dodge`, `world-map-window` (+ `-close`), `world-map-node`, `world-map-current`, `btn-menu`, `touch-menu`, `btn-fullscreen`, `joystick-base`, `joystick-knob`, `game-loading`, `game-error`, `game-error-message`, `game-reload`, `game-retry`, `game-back` (chỉ trong khung lỗi), `char-select-notice`, `system-notice`; bỏ `game-character` của màn Game tạm M2 (A-165). M4 thêm (A-315, [MASTER_SPEC.md](MASTER_SPEC.md) Phần 17): `chat`, `chat-toggle`, `chat-unread`, `chat-peek`, `chat-peek-line`, `chat-line` (`data-channel`, `data-from-eid`, `data-mine`), `chat-line-from`, `chat-line-text`, `chat-counter`, `chat-notice` (`data-code`, `data-until`), `settings-window` (+ `-close`), `settings-music-volume-value`, `settings-sfx-volume-value`, `settings-show-names`, `settings-control-mode` (+ `-auto`, `-pc`, `-mobile`), `settings-to-character-select`, `settings-logout`, `settings-error`, `hud-btn-settings`, `reconnect-overlay-message` (`reconnect-overlay` có `data-state`, `data-cause`, `data-attempt`), `kicked-dialog-close`, `kicked-dialog-message`, `kicked-dialog-back`, `kicked-dialog-reenter` (`kicked-dialog` có `data-reason`). `e2e/support/test-ids.ts` liệt kê các id này, `characterInfoField()` và `FORBIDDEN_FEATURE_TIDS`/`FORBIDDEN_FEATURE_LABELS` (id và nhãn của tính năng chưa có, NT1-34). Các id của màn đăng nhập, đăng ký, điều khoản, quên/đặt lại mật khẩu, bảo trì, chọn/tạo/xoá nhân vật (M2) liệt kê ở [MASTER_SPEC.md](MASTER_SPEC.md) Phần 3 và 4.5, đầy đủ ở [ASSUMPTIONS.md](ASSUMPTIONS.md) A-175; lỗi theo ô dùng mẫu `<testid-của-ô>-error` (ví dụ `login-username-error`, `char-create-name-error`); danh sách mà E2E dùng nằm ở `e2e/support/test-ids.ts`. Danh sách id của D-18 nằm ở `D18_TEST_IDS` (`e2e/support/test-ids.ts`) và các trường bắt buộc ở `D18_DEBUG_FIELDS` (`e2e/support/debug-contract.ts`); `e2e/debug-contract.spec.ts` (M5) đi qua các màn tới khi thấy từng id, còn `tools/bundle-scan/d18-contract.spec.mjs` đối chiếu hai danh sách này với dòng D-18 của DECISIONS.md ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-374).

Số đo D-01 (M4, NT1-23, chỉ ở dev): `smoothness` cộng dồn suốt màn Game; mỗi `session:welcome`/`map:enter` chỉ khởi động lại 2 s chờ (`measuring = false`) và bỏ vị trí của frame trước, không xoá phân phối ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-303, A-304). Mỗi chỉ số là một `DwDebugDistribution { count, min, max, mean, p05, p50, p95, over }`, trong đó `over` là số mẫu vi phạm ngưỡng D-01 (phân vị chỉ để tham khảo):
- `interpDelayMs` (a): `(snapshot.tick − renderTick) × 50 ms` tính lúc áp dụng mỗi `world:snapshot`, với `renderTick(now)` đọc ngay sau `noteSnapshot` cùng `now` ([PROTOCOL.md](PROTOCOL.md) mục 7.4); `over` = mẫu ngoài [70, 130]. Từ D-54 đồng hồ vẽ giữ mọi mẫu này trong [75, 125] theo cấu trúc, nên `over` của (a) bằng 0 do thiết kế, không phải phép kiểm độc lập (A-385). `interpDelayFrameMs`: cùng công thức đọc mỗi frame, nay trong 25–125 ms, chỉ để tham khảo (D-49).
- `stepPx.self`, `stepPx.others` (b): mọi cặp frame vẽ liên tiếp, kể cả khi có frame bị giật; chỉ bỏ gián đoạn do server (frame đầu sau `entity:spawn`, đặt thẳng khi hai mẫu server lệch > 96 px, frame có `session:welcome`/`map:enter` mới); `over` = bước > 32 px; reconcile snap của mình được tính, `self.snaps` phải bằng 0.
- `fps` (c): mỗi cửa sổ 1 s; `over` = cửa sổ < 55.
- `driftPx.self`, `driftPx.others` (d): chỉ ở trạng thái ổn định (đứng đất ở cả vị trí vẽ lẫn mẫu server mới nhất, anim IDLE/WALK/RUN, không gián đoạn trong 500 ms trước đó); `over` = lệch > 33 px.
- `excluded`, `modes` (số frame `interp`/`hold`/`extrap`/`snap` của người khác), `violations` (50 vi phạm đầu: `metric`, `subject` — eid hoặc `'self'`, `value`, `frame`, `now`).
- `violationLog` (QA-P1-18, chỉ để báo cáo, không phải cổng, không đổi `over`; `game/runtime/violation-log.ts`, kiểu ở `game/debug/debug-violation-types.ts`; [ASSUMPTIONS.md](ASSUMPTIONS.md) A-389): `cap` = 20 vi phạm đầu tiên của màn Game cho mỗi loại, mỗi mục có `at` (`now` của trang) và `epochMs` = `performance.timeOrigin + at` để đối chiếu hai trang và log server. `delay` (a): `{ delayMs, tick, renderTick, targetTick, gapMs, sinceFrameMs, frame, at, epochMs }` (`targetTick` là đích của đồng hồ vẽ cùng `now`; `gapMs` từ lần áp dụng snapshot trước, `sinceFrameMs` từ frame vẽ gần nhất, `null` khi chưa có). `step` (b), `drift` (d): `{ subject, px, frameGapMs, frame, at, epochMs }`. `fps` (c): `{ fps, frames, startAt, endAt, startEpochMs, endEpochMs, longestGapMs, longestGapEndAt, before, after, frame }`, trong đó `before`/`after` = `{ medianMs, intervals }` là trung vị khoảng cách frame vẽ trong 2 s trước và 2 s sau cửa sổ (vòng 1 024 mốc frame cố định ở `game/runtime/frame-timeline.ts`; `after` là `null` tới khi đủ 2 s; đổi tần số quét màn hình làm hai số khác nhau). `snap`: `{ count, errPx, measuring, frame, at, epochMs }`, mỗi lần reconcile của mình phải đặt thẳng (sai lệch ≥ `RECONCILE_SNAP_PX`; cổng `self.snaps` = 0), ghi ở frame vẽ kế tiếp; `count` = `self.snaps` sau lần đó, `measuring` false nghĩa là lần đặt thẳng nằm trong 2 s khởi động (cổng vẫn tính). Chỉ cấp phát khi có vi phạm. `e2e/smoothness.spec.ts` ghi các mục này, cùng dữ liệu "trang khựng" của e2e (tác vụ dài, LoAF, nhịp rAF theo lúc callback chạy kèm khoảng theo mốc `t` của rAF để đối chiếu, trễ hẹn giờ, heap qua CDP của cả hai trang trong ±1,5 s quanh mỗi cụm vi phạm), vào khối "NT1-23 vi phạm và trang khựng (chỉ báo cáo)" của `test-results/perf-summary.json`.
- `extras` (M5, chỉ để báo cáo, không phải cổng; TEST_PLAN mục 5.6.1, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-354): `starved { frames, stretches, longestMs, longestAt }`: frame đang đo có `renderTick` vượt `latestSnapshotTick` (nội suy phải ngoại suy hoặc đứng) và quãng liền nhau dài nhất; `driftAirPx.self`, `driftAirPx.others` `{ count, maxPx, dyPx, anim, subject, at }`: lệch lớn nhất ngoài trạng thái ổn định (nhảy, rơi), kèm độ lệch theo trục y (`dyPx`) và anim lúc đó; `negativeDelay { count, measuring, minMs, minSinceResetMs, minAt }`: mẫu `interpDelayMs` âm, giá trị nhỏ nhất và số ms từ `session:welcome`/`map:enter` gần nhất tới mẫu đó. Từ D-54 `starved` và `negativeDelay` bình thường bằng 0 (tick vẽ đã neo ≤ `latestSnapshotTick` − 0,5); khác 0 là dấu hiệu sai hợp đồng gọi ([PROTOCOL.md](PROTOCOL.md) mục 7.4 phần 6). Thêm cho D-54: `targetDelay { min, outside70_130 }`: cùng mẫu với `interpDelayMs` lúc đang đo nhưng tính bằng `targetTick` (công thức cũ `arrivalTick − 2`), giá trị nhỏ nhất và số mẫu ngoài [70, 130] ms, tức điều công thức cũ đã đo, để các lần snapshot tới muộn mà đồng hồ vẽ đã hấp thụ vẫn hiện trong báo cáo.
- `interp.renderClock` (D-54, chỉ để báo cáo): bộ đếm của đồng hồ vẽ, tăng đơn điệu suốt màn Game, không đặt lại khi neo lại: `jumps` (số lần nhảy tới trần lúc ghi nhận snapshot), `jumpMaxTicks` (cú nhảy lớn nhất, tick), `holds` (số lần chạm sàn rồi đứng chờ dữ liệu), `holdMs`, `brakeMs` (tổng ms đứng ở sàn, hãm), `anchors` (số lần neo: snapshot đầu sau welcome, `map:enter`). `e2e/debug-contract.spec.ts` kiểm các trường này có mặt, đúng kiểu và `anchors` ≥ 1; `e2e/smoothness.spec.ts` ghi chúng cùng `targetDelay` vào bảng số đo và mục `data` của `test-results/perf-summary.json`, không ngưỡng (D-56 (6)).

Cách đọc D-01 khi demo (ROADMAP mục 5.4): ở trình duyệt B sau khoảng 2 phút A di chuyển, mọi `over` của `smoothness` (`interpDelayMs`, `stepPx.self/others`, `fps`, `driftPx.self/others`) phải bằng 0 và `self.snaps` bằng 0 ở cả hai trang; `violations` liệt kê lần vi phạm nếu có, `violationLog` kèm giá trị và mốc giờ; `interpDelayFrameMs` báo để tham khảo (D-49). `extras` chỉ ghi vào báo cáo, không có ngưỡng (TEST_PLAN mục 5.6.1).

Kiểm thử "2 trình duyệt" (D-06): `CORS_ORIGINS` mặc định gồm cả `http://localhost:5173` và `http://127.0.0.1:5173`, nên Playwright hoặc QA mở hai origin này là có 2 phiên độc lập trên cùng máy. QA chạy stack riêng (cổng khác, DB `dragonworld_qa`, Redis DB khác) chỉ bằng cách đổi env (D-17), không phải sửa code.

### 16.4 Xử lý lỗi tập trung

- `AppError(code, httpStatus, message?, details?)` là lỗi nghiệp vụ duy nhất được throw. `AllExceptionsFilter` (global) trả phong bì của [PROTOCOL.md](PROTOCOL.md) mục 10.1: `{ error: { code, message, details? } }`. Lỗi không xác định thì log stack ở mức `error`, trả 500 `INTERNAL`, body không chứa stack, SQL hay đường dẫn file.
- `ZodError` → 400 `VALIDATION_FAILED` kèm `details.fields`; vượt ngưỡng ở `RateLimitGuard` → 429 `RATE_LIMITED` + `Retry-After`; route không tồn tại → 404 `NOT_FOUND`; bảo trì → 503 `MAINTENANCE`. Bảng ánh xạ đầy đủ: [PROTOCOL.md](PROTOCOL.md) mục 10.2.
- Redis hoặc PostgreSQL không sẵn sàng → 503 `SERVICE_UNAVAILABLE` (AR-12; mã đã có trong bảng [PROTOCOL.md](PROTOCOL.md) mục 10.2).
- Socket: handler có ack trả `{ ok: false, code, message? }`; handler không có ack thì emit `error { code, message, event? }`, tối đa 1 lần mỗi mã mỗi giây. Mã nào tính vi phạm thì theo đúng cột "Tính vi phạm" của bảng [PROTOCOL.md](PROTOCOL.md) mục 3.3 (D-08), không phải mọi lỗi do client: ví dụ `MAP_MISMATCH`, `CHAT_EMPTY`, `CHAT_TOO_LONG`, `PAYLOAD_TOO_LARGE` không tính; `move:input` khi chưa ở trong map bị bỏ lặng lẽ và không tính (D-29, D-36).

## 17. Chiến lược scale

| Mức | Topology | Năng lực (ước lượng, đo lại ở GĐ9) | Khi nào chuyển |
|---|---|---|---|
| S0 (GĐ1–GĐ8) | 1 tiến trình NestJS (API + gateway + loop), 1 Postgres, 1 Redis | GĐ1 nghiệm thu 20 bot/1 map (D-05); dư địa thiết kế ~200 CCU/tiến trình (A-35) | — |
| S1 (GĐ9) | Tách tầng API stateless (N bản, sau load balancer) khỏi game server; cùng codebase, chọn vai trò bằng env `APP_ROLE=all\|api\|game` (AR-29); Socket.IO Redis adapter | 1 game server ~200–300 CCU; API scale theo CPU | Tick p99 > 25 ms hoặc CPU tiến trình > 60% |
| S2 (GĐ9) | Nhiều game server, mỗi server sở hữu một tập map (`shard:map:{mapId}` → `GAME_INSTANCE_ID`); đổi map sang shard khác bằng handoff + transfer ticket | K × 200–300 CCU; mục tiêu kiểm thử GĐ9: 200 bot / 4 instance | Tổng map vượt sức một tiến trình |
| S3 (sau GĐ9) | Postgres primary + read replica + PgBouncer; Redis Sentinel (HA) hoặc Cluster | > 1.000 CCU | DB/Redis thành nút thắt |

```mermaid
flowchart TB
  CL["Client trình duyệt"]
  LB["Load balancer / reverse proxy<br/>TLS, /api và /socket.io"]
  subgraph APIT["Tầng API stateless (N bản)"]
    API1["api-1"]
    API2["api-2"]
  end
  subgraph GAMET["Game server, sharding theo map"]
    G1["game-1<br/>dawn_village, windy_meadow"]
    G2["game-2<br/>nhóm map 2"]
    G3["game-3<br/>map boss và sự kiện"]
  end
  subgraph REDIST["Redis Sentinel hoặc Cluster"]
    RK["presence, rate limit, auth:revoked<br/>shard:map:{mapId}, transfer:{ticket}"]
    RPS["pub/sub chat:world, chat:pm:{characterId}<br/>content:reload, admin:broadcast, admin:kick<br/>Socket.IO Redis adapter"]
  end
  subgraph PGT["PostgreSQL"]
    PGB["PgBouncer"]
    PGP[("Primary")]
    PGR[("Read replica")]
  end
  CL --> LB
  LB --> API1 & API2
  LB -->|"WebSocket theo shard"| G1
  LB --> G2 & G3
  API1 & API2 & G1 & G2 & G3 --> RK
  G1 & G2 & G3 --- RPS
  API1 & API2 & G1 & G2 & G3 --> PGB
  PGB --> PGP
  PGB -.->|"truy vấn chỉ đọc"| PGR
  PGP -.->|"streaming replication"| PGR
```

Handoff khi đổi map sang shard khác (S2):
1. `game-1` phát hiện portal, đọc `shard:map:{targetMap}` = `game-2`.
2. **Await** lưu nhân vật vào DB với map và spawn đích; gỡ entity, despawn.
3. Cập nhật presence; `SET transfer:{ticket}` với TTL 30 s.
4. Gửi event chuyển shard (tên đặt ở GĐ9) chứa URL + ticket.
5. Client kết nối `game-2` với `auth.transferTicket`.
6. `game-2` chạy `GETDEL` ticket, so khớp account/nhân vật, nạp từ DB, gửi `session:welcome` + `map:enter { reason: 'portal' }`.

Các lựa chọn ở GĐ1 giúp scale được về sau:
- `GAME_INSTANCE_ID` có trong presence, log và metrics; presence nằm ở Redis. Muốn phát hiện đăng nhập trùng giữa nhiều tiến trình chỉ cần thêm một kênh pub/sub để kick (GĐ9), không phải đổi mô hình.
- REST hoàn toàn stateless (JWT + Redis). Map đọc từ file trong `@dw/shared`, nên tiến trình nào cũng nạp được bất kỳ map nào.
- `ChatBus` có hai bản `LocalChatBus` (GĐ1) và `RedisChatBus` (GĐ6/9); `DomainEventBus` có thể được bắc cầu qua Redis.
- Không có trạng thái toàn cục trong tiến trình ngoài MapInstance và registry socket (dựng lại được). `eid` chỉ cần duy nhất trong một tiến trình (D-32).
- Vị trí và trạng thái được lưu ở mọi điểm chuyển, nên handoff chỉ là "lưu → cấp ticket → nạp".

## 18. Hiệu năng client (Phần 21)

| Hạng mục | Cách làm cụ thể |
|---|---|
| Atlas | Key texture cố định từ GĐ1 theo [ASSETS.md](ASSETS.md) mục 4.5 (nguồn sự thật duy nhất): lớp `char_{race}_body_g{g}`, `char_{race}_hair_{n}_back_g{g}`, `char_{race}_hair_{n}_front_g{g}`; texture đã phối màu `char_{race}_h{hairStyle}_c{hairColor}_o{outfitColor}_g{g}` (`g` = 0 nam, 1 nữ, D-40; sinh lười khi cần; frame `{state}_{i}`, ví dụ `run_0`; animation `{textureKey}_{state}`); `tiles_{theme}`, `bg_{theme}_far`, `bg_{theme}_near`, `decor_{kind}`, `fx_{name}` (GĐ1: `fx_portal`), `ui_{name}`. GĐ1 sinh placeholder bằng code đúng key/frame này. Atlas thật (JSON Hash cho `this.load.atlas`, mỗi trang ≤ 2048×2048, padding 2 px, extrude 1 px) thay vào mà không sửa gameplay. Nguồn gốc và giấy phép: [ASSETS.md](ASSETS.md) (D-25) |
| Pooling | `entity-registry.ts` tái sử dụng `PlayerView` (sprite + nameplate `Text`), cấp sẵn 32, giữ tối đa `MAP_INSTANCE_CAPACITY` view rảnh (view thừa bị huỷ); chữ nameplate chỉ vẽ lại khi chữ đổi (`entity:update`); view rảnh dừng animation; view lấy từ pool luôn được bind lại, và trỏ sang texture mới khi key nhân vật đã bị giải phóng sau 30 s rồi sinh lại (A-172). Mỗi frame sinh mới tối đa 2 texture nhân vật (`CHARACTER_TEXTURE_BUILDS_PER_FRAME`; texture đã có trong cache lấy ngay), entity chờ texture vẫn có điểm mini-map. Vì 32 view cấp sẵn có sẵn `Text`, `__DW_DEBUG__.textureCount` tăng cố định 32 khi dựng `WorldScene` ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-306); kiểm rò texture so trước/sau. GĐ2: `DamageNumberPool` (BitmapText chữ số), `EffectPool` (Sprite) qua `Group.get()` + `setActive/setVisible` |
| Texture theo map | Đếm tham chiếu theo key; giải phóng khi rời map (mục 6.5). Heap không tăng mãi khi qua lại portal (TC-P1-PERF-03/04) |
| devicePixelRatio | `DPR = Math.min(window.devicePixelRatio \|\| 1, 2)`; kích thước canvas nội bộ = kích thước CSS × DPR (`Phaser.Scale.NONE` + `zoom: 1 / DPR`, mục 6.4); zoom camera = clamp(chiều cao CSS / 640, 1, 3) × DPR |
| FPS mục tiêu | Desktop ≥ 55 (D-01, D-05); điện thoại tầm trung ≥ 30 fps với 30 người chơi trong tầm nhìn (A-36). Ngân sách logic mỗi frame ≤ 3 ms (prediction, interpolation, nameplate) |
| Đo FPS khi tải | `pnpm bots` mở trình quan sát bằng thư viện Playwright: Chromium bản đầy đủ headless mới, dựng hình bằng GPU (`channel: 'chromium'` hoặc `DW_E2E_CHANNEL`, A-353), trỏ vào client đang chạy (mặc định Vite dev :5173). Desktop là `Desktop Chrome` 1280×720 DPR 1; mobile là 740×360, `isMobile` + `hasTouch`, DPR 2,625, CPU throttle 4× qua CDP sau khi đã vào thế giới. Mỗi giây đọc `__DW_DEBUG__.frame` và `performance.now()`; FPS cửa sổ = Δframe × 1000 / Δt. Đạt khi MỌI cửa sổ 1 s ≥ 55 (desktop) hoặc ≥ 30 (mobile), cùng luật NT1-23 (c); báo cáo kèm min, p05, trung bình, số người chơi trong khung hình, renderer WebGL và bản sao `smoothness` ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-380, A-381) |
| Chế độ tiết kiệm | Thiết bị `pointer: coarse` có FPS trung bình < 45 trong 5 s → hạ DPR về 1 (AR-30; chưa làm ở GĐ1, NT1-37 đo ở DPR 2, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-382) |
| Cấp phát | Không tạo object trong vòng lặp frame: tái sử dụng mảng giải mã snapshot, mẫu nội suy lấy từ pool |
| Tải trang | Chunk Phaser tách riêng, chỉ nạp khi vào Game (AR-22); mục tiêu tới màn đăng nhập ≤ 3 s, vào map ≤ 2 s trên localhost (TC-P1-PERF-05) |
| Mobile | `touch-action: none`; chặn pinch/double-tap zoom, kéo trang, menu chuột phải; joystick động nửa trái + nút nhảy bên phải (DOM React, nút ≥ 48×48 CSS px); safe-area; overlay `rotate-device-overlay` khi màn hình dọc và tạm dừng điều khiển (A-16); nút toàn màn hình chỉ hiện khi `document.fullscreenEnabled` (A-92, D-07) |
| Tab ẩn | rAF dừng nên vòng bước cố định dừng và client ngừng gửi input; server không step tối đa 10 tick rồi chạy input trung tính, nhân vật rơi xuống nếu đang trên không rồi đứng yên (D-35); quá `IDLE_TIMEOUT_MS` không hoạt động thì `IDLE_TIMEOUT` |

## 19. ADR ngắn

| ADR | Quyết định | Phương án đã xét | Lý do chọn |
|---|---|---|---|
| 01 | Một tiến trình NestJS (API + gateway + loop) ở GĐ1 | Tách microservice từ đầu; server game riêng | Ít thành phần, debug dễ, input vào loop không qua mạng; ranh giới module và `GAME_INSTANCE_ID` giữ đường tách ở GĐ9 |
| 02 | Server authoritative, tick cố định 20 Hz, client chỉ gửi input | Client gửi vị trí, server kiểm tra; lockstep | Chống hack vị trí/tốc độ tận gốc; 20 Hz đủ cho side-scroller và vừa băng thông D-05 |
| 03 | Socket.IO 4.8 | WebSocket thô (`ws`), WebRTC DataChannel | Có sẵn room, ack, reconnect, fallback polling, middleware handshake; tốn thêm vài chục byte mỗi gói, được bù bằng mảng gọn |
| 04 | Snapshot JSON dạng mảng gọn + delta + keyframe | MessagePack/Protobuf, bitpacking | Đọc được khi debug, test dễ; ~9.4 KB/s đã đạt D-05; nhị phân để GĐ9 nếu đo thấy cần |
| 05 | Vật lý riêng, tất định trong `@dw/shared` | Arcade Physics của Phaser ở client + bản riêng ở server | Một code cho cả hai phía nên dự đoán khớp server; chạy được trên Node không cần DOM |
| 06 | Prediction + reconciliation cho mình, nội suy 100 ms cho người khác | Chỉ nội suy (input trễ); dead reckoning | Phản hồi tức thì cho mình; người khác mượt, đo được theo D-01 |
| 07 | RAM là nguồn đúng khi online + autosave 10 s rải đều; GĐ3+ vật phẩm/tiền ghi DB trước | Ghi DB mỗi thay đổi; chỉ lưu khi thoát | Tick không chờ DB; mất tối đa 10 s di chuyển khi sập (D-02); tài sản quan trọng vẫn an toàn |
| 08 | Redis cho presence, rate limit, khoá, thu hồi phiên | Bảng Postgres; bộ nhớ trong tiến trình | TTL sẵn có, O(1), dùng chung giữa nhiều tiến trình khi scale |
| 09 | Khu 50 người + AOI lưới 512 px có hysteresis | Một room không giới hạn; broadcast cả map | Giới hạn chi phí O(n²) và băng thông; không nhấp nháy ở mép tầm |
| 10 | Access JWT trong RAM + refresh cookie httpOnly xoay vòng | Token trong localStorage; chỉ dùng session phía server | Chống XSS lấy token lâu dài; xác thực socket không cần DB mỗi lần; phát hiện token bị đánh cắp |
| 11 | Map Tiled JSON trong git, template gameplay trong DB | Toàn bộ trong DB; toàn bộ trong file | Hình học cần version cùng code và có validator trong CI; số liệu gameplay cần admin sửa (GĐ8) |
| 12 | zustand vanilla + event bus có kiểu làm cầu React ↔ Phaser | Redux; registry của Phaser; React context | Nhẹ; dùng được ngoài React nên `game/` không import React; kiểu chặt, test được |

## 20. Phụ lục — điểm kiến trúc bổ sung (chờ xác nhận)

| Mã | Nội dung |
|---|---|
| AR-01 | Production phục vụ `apps/client/dist` qua reverse proxy cùng origin, chuyển `/api`, `/health`, `/socket.io` tới NestJS |
| AR-02 | Store zustand tạo bằng `zustand/vanilla` trong `state/`; hook React tách ra `state/hooks.ts` để `game/` đọc store mà không import React |
| AR-03 | Bàn phím và cảm ứng ghi bitmask vào `input/input-state.ts`; joystick và nút nhảy là component React DOM |
| AR-04 | Endpoint dev (D-16, D-19) gom vào module `modules/dev-tools/`, chỉ đăng ký khi đủ điều kiện |
| AR-05 | `MetricsService` ở `modules/world/`; đếm byte qua `packetCreate`/`packet` bằng `TrafficMeter` (chỉ development), bộ đếm cộng dồn `MetricsTotals` + cửa sổ trượt của `GET /api/dev/metrics` (P1-35, đã làm; các trường ở PROTOCOL.md mục 10.5) |
| AR-06 | `DomainEventBus` có kiểu trong `common/events/` cho thông báo ngược chiều (ví dụ `SessionRevoked`) |
| AR-07 | `WorldTransport`: gateway gắn `Namespace` `/game` (đối tượng NestJS truyền vào `afterInit` khi gateway khai báo namespace) vào world module; option engine Socket.IO đọc từ config qua `GameIoAdapter` ([PROTOCOL.md](PROTOCOL.md) mục 1.4) |
| AR-08 | Client chỉ emit `move:input` và `chat:send` khi `connection === 'active'` (sang `active` ngay khi nhận ack `map:ready { ok: true }`, không chờ snapshot đầu, D-29) và xoá `socket.sendBuffer` khi mất kết nối |
| AR-09 | Thêm module `friend/` (GĐ6) cho `friend:*` |
| AR-10 | Trường `instanceId` trong hash presence = `GAME_INSTANCE_ID` (tiến trình), khác `instanceId` của khu bản đồ |
| AR-11 | Khu 1 tạo sẵn lúc khởi động, không huỷ; khu từ 2 trở lên huỷ sau 60 s trống; khu mới lấy số nhỏ nhất chưa dùng |
| AR-12 | Redis/Postgres không sẵn sàng: route REST cần chúng trả 503 `SERVICE_UNAVAILABLE` (mã đã có trong `ApiErrorCode`, [PROTOCOL.md](PROTOCOL.md) mục 10.2); ioredis `enableOfflineQueue: false`, `maxRetriesPerRequest: 1` |
| AR-13 | Postgres down: game tiếp tục trong RAM, lưu lại với backoff tối đa 30 s; bản chưa lưu được ghi vào log khi tắt server |
| AR-14 | Handshake của nhân vật còn bản chờ lưu phải chờ flush (≤ 5 s) |
| AR-15 | Ghi log `character.position_reset` mỗi khi vị trí nạp không hợp lệ bị đặt lại (quy tắc đặt lại theo DATABASE.md mục 11.4) |
| AR-16 | Overlay mất kết nối hiện sau 1 s; nút "Thử lại" sau 60 s; thêm `data-testid` `reconnect-retry`, `kicked-dialog` |
| AR-17 | GĐ1 `trust proxy = false`, IP lấy từ socket TCP (`req.socket.remoteAddress`, `socket.handshake.address`), không tin `X-Forwarded-For`, proxy Vite không bật `xfwd`; GĐ9 sau reverse proxy: `trust proxy` = danh sách IP proxy cụ thể qua env `TRUST_PROXY_IPS`, không dùng `'loopback'` |
| AR-18 | `docker-compose.yml` có `name: dragonworld` |
| AR-19 | `pnpm bootstrap` sinh ngẫu nhiên `SEED_ADMIN_PASSWORD` và `SEED_BOT_PASSWORD` khi tạo `.env`; `.env` đã có thì điền hai khoá này khi đang trống hoặc thiếu (không đổi giá trị đã có, log chỉ in tên khoá, không in giá trị; [ASSUMPTIONS.md](ASSUMPTIONS.md) A-192); thiếu `SEED_ADMIN_PASSWORD` thì `pnpm db:seed` bỏ qua admin và log cảnh báo kèm cách sửa (chạy `pnpm bootstrap`, hoặc tự đặt `SEED_ADMIN_PASSWORD` trong `apps/server/.env` hay biến môi trường rồi chạy `pnpm db:seed`); thiếu `SEED_BOT_PASSWORD` thì `pnpm seed:bots` thoát mã 1; production không tạo admin và `seed:bots` từ chối chạy ([DATABASE.md](DATABASE.md) mục 11.3, NT1-41) |
| AR-20 | Production: thiếu biến bắt buộc thì thoát mã 1; `JWT_ACCESS_SECRET` và `REFRESH_TOKEN_SECRET` ≥ 32 ký tự (D-17, D-43); `COOKIE_SECURE` phải `true` |
| AR-21 | `NODE_ENV=test` dùng `DATABASE_URL_TEST` và Redis DB 1 |
| AR-22 | Phaser nạp lười (chunk riêng) khi vào màn Game |
| AR-23 | Dev có thể dùng `pino-pretty` (devDependency) |
| AR-24 | Scheduler cho dồn tối đa 3 tick; chậm hơn thì bỏ tick, có metric `tick.skipped` |
| AR-25 | Hàm băm của `saveOffsetTick` là `fnv1a32`; mỗi nhân vật chỉ một lệnh ghi đang chạy, bản mới nhất thắng |
| AR-26 | Tắt server êm: flush ≤ 10 s, toàn bộ ≤ 15 s |
| AR-27 | Test tất định chéo engine bằng vector vàng (Vitest + Playwright 3 engine) |
| AR-28 | Đã thay bằng D-35: thiếu input thì không step tối đa 10 tick, input tới muộn được step bù trong ngân sách; tràn hàng đợi bỏ lặng lẽ, không tính vi phạm (PROTOCOL.md 3.5, 7.2) |
| AR-29 | GĐ9: env `APP_ROLE=all\|api\|game`; `transfer:{ticket}` TTL 30 s, dùng một lần |
| AR-30 | Thiết bị cảm ứng có FPS < 45 trong 5 s thì hạ DPR về 1 (chưa làm ở GĐ1, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-382) |
| AR-31 | Đã đóng: hằng `RECONNECT_DELAY_MS`, `RECONNECT_GRACE_SLOTS_MS`, `RECONNECT_SLOT_JITTER_MS`, `RECONNECT_OPEN_TIMEOUT_MS`, `RECONNECT_DELAY_MAX_MS`, `RECONNECT_RANDOMIZATION_FACTOR` trong `@dw/shared/constants/net.ts` (lịch D-55); giá trị chỉ ghi ở [PROTOCOL.md](PROTOCOL.md) mục 1.4 và 4 (TC-P1-NET-08) |
| AR-32 | CSP cho client tĩnh ở production (mục 14) |
| AR-33 | Scheduler bỏ k tick: `tick` vẫn cộng k (bám đồng hồ), `onSkip(k)` cộng k ngân sách (trần 25, D-35) cho mọi entity `ACTIVE` có `readyReceived = true` và lưu bù slot autosave của các tick bị bỏ; đồng hồ client nhanh hơn server vài phần triệu thì thỉnh thoảng một input vượt ngân sách bị bỏ (vẫn được ack), không cần cơ chế xả tồn đọng riêng (mục 8.3, [PROTOCOL.md](PROTOCOL.md) mục 7.2) |
