# DRAGON WORLD — Đặc tả tổng (Master Spec)

| Thuộc tính | Giá trị |
|---|---|
| Phiên bản | 1.0 |
| Ngày | 2026-11-27 |
| Trạng thái | Đã áp dụng điều chỉnh của trưởng dự án |
| Giai đoạn hiện tại | GĐ0 (tài liệu) đã hoàn tất và sửa theo báo cáo QA GĐ0; trưởng dự án đã cho bắt đầu GĐ1 ngay sau commit sửa lỗi |
| Căn cứ | Yêu cầu GĐ0 của trưởng dự án (bản gốc không lưu trong repo; file này giữ đủ Phần 1–24) + điều chỉnh của trưởng dự án + [DECISIONS.md](DECISIONS.md) (D-01..D-52) |
| Quy tắc bản quyền | [LEGAL.md](LEGAL.md) (D-22) |

## Cách đọc tài liệu

File này là **đặc tả chính thức** của Dragon World: giữ đủ mọi yêu cầu của bản gốc (Phần 1 → Phần 24), đã gộp các điều chỉnh của trưởng dự án, đã bỏ mọi tham chiếu tới tài sản trí tuệ của bên thứ ba, và ghi rõ **giai đoạn triển khai** của từng phần. File trả lời câu hỏi "game phải có gì, làm ở giai đoạn nào". Chi tiết kỹ thuật (payload, schema, thuật toán) nằm ở các tài liệu chuyên đề bên dưới.

Ký hiệu dùng trong file:
- **GĐx**: giai đoạn x trong [ROADMAP.md](ROADMAP.md) (GĐ0 tài liệu → GĐ9 tối ưu và vận hành).
- **(D-xx)**: quyết định đã chốt trong [DECISIONS.md](DECISIONS.md). **(D-26..D-57)**: quyết định bổ sung đã được trưởng dự án duyệt, ghi ở mục 7 của DECISIONS.md.
- **Nháp**: giá trị thiết kế sơ bộ, chốt lại ở giai đoạn ghi kèm; khi chốt phải cập nhật file này.

Thứ tự ưu tiên khi các tài liệu mâu thuẫn: (1) [DECISIONS.md](DECISIONS.md); (2) [LEGAL.md](LEGAL.md) cho mọi vấn đề bản quyền; (3) file này (phạm vi) và các tài liệu chuyên đề (chi tiết). Mâu thuẫn giữa nhóm (3) phải báo trưởng dự án, không tự chọn một bên.

| Tài liệu | Nội dung | Ai đọc trước khi làm |
|---|---|---|
| [DECISIONS.md](DECISIONS.md) | Toàn văn D-01..D-57 | Mọi người |
| [LEGAL.md](LEGAL.md) | Quy tắc bản quyền, danh sách từ cấm (file duy nhất được ghi các từ đó) | Mọi người, nhất là họa sĩ và người viết nội dung |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Sơ đồ tổng thể, module FE/BE, game loop, room/AOI, Postgres/Redis, scale, reconnect, biến môi trường | Dev |
| [PROTOCOL.md](PROTOCOL.md) | Toàn bộ event Socket.IO và REST, payload TypeScript, rate limit, snapshot, đồng bộ tick | Dev client/server, QA |
| [DATABASE.md](DATABASE.md) | Prisma schema cho toàn game, bảng làm ở GĐ1, chiến lược chống nhân đôi vật phẩm, Redis key | Dev server |
| [ROADMAP.md](ROADMAP.md) | GĐ1 → GĐ9: phạm vi, ngoài phạm vi, tiêu chí nghiệm thu đo được | Mọi người |
| [ASSUMPTIONS.md](ASSUMPTIONS.md) | Mọi giả định đã đưa ra | Mọi người |
| [ASSETS.md](ASSETS.md) | Nơi duy nhất ghi nguồn gốc và giấy phép asset (D-25) | Họa sĩ, dev client |
| [qa/TEST_PLAN.md](qa/TEST_PLAN.md) | Kế hoạch kiểm thử (QA sở hữu, đội dev chỉ đọc — D-21) | Dev, QA |
| `CLAUDE.md` ở gốc repo | Hướng dẫn ngắn cho dev và agent (đã có trong repo; session chính cập nhật) | Dev, agent |

## Điều chỉnh so với bản yêu cầu gốc

1. **Tính nguyên bản.** Bản gốc mô tả phong cách và nguồn cảm hứng bằng tên một game khác. Bản này bỏ toàn bộ tham chiếu đó: Dragon World là game **nguyên bản** cùng thể loại MMORPG 2D side-scrolling cổ điển, không dùng tên, nhân vật, chủng tộc, bản đồ, vật phẩm, kỹ năng, hình ảnh, âm thanh hay giao diện của bất kỳ game/thương hiệu nào khác. Quy tắc chi tiết và cách kiểm tra chỉ nằm ở [LEGAL.md](LEGAL.md) (D-22).
2. **Ba chủng tộc mới.** Bản gốc có một chủng tộc người và hai chủng tộc mang tên thuộc tài sản trí tuệ của bên thứ ba. Thay bằng ba chủng tộc nguyên bản: Nhân Tộc (`HUMAN`), Linh Tộc (`SPIRIT`), Huyết Tộc (`BLOOD`), với thiết kế hình ảnh nguyên bản ở Phần 4.
3. **Tên và nhận diện.** Tên dự án là "DRAGON WORLD"; tiêu đề README là "Dragon World"; package dùng scope `@dw/*`; không dùng chữ viết tắt trùng tên thư mục repo trong code, tên package, tên DB hay chữ hiển thị (D-23).
4. **Công nghệ đã chốt.** Bản gốc cho phép "NestJS hoặc kiến trúc Node.js module hóa"; bản này chốt NestJS 11 trong monorepo pnpm workspaces, ghim phiên bản mọi thư viện chính (Phần 2). Ứng dụng admin `apps/admin` để tới GĐ8.
5. **Mô hình mạng đã chốt.** Server mô phỏng vật lý với tick cố định 20 Hz; client chỉ gửi input kèm sequence number; server không bao giờ nhận vị trí từ client; client dự đoán và đối chiếu (prediction + reconciliation) cho nhân vật mình, nội suy ~100 ms cho thực thể khác; code vật lý dùng chung, deterministic; room theo bản đồ, chỉ gửi dữ liệu trong AOI (Phần 2, Phần 14).
6. **Chính sách asset.** Chỉ dùng asset tự tạo (GĐ1: placeholder sinh bằng code) hoặc asset có giấy phép thuộc [ASSETS.md](ASSETS.md) mục 1.1; các trường hợp ở [ASSETS.md](ASSETS.md) mục 1.2 chỉ dùng khi trưởng dự án duyệt từng trường hợp; nguồn và giấy phép chỉ ghi ở [ASSETS.md](ASSETS.md) (D-25).
7. **Công cụ kiểm thử.** Vitest cho unit/integration, Playwright cho e2e; tách `pnpm test:unit` và `pnpm test:e2e`, `pnpm test` chạy cả hai (D-04); có bot tải `tools/load-bot` và công cụ dev phục vụ kiểm thử (D-16, D-18, D-19, D-20).
8. **Tài liệu trước (GĐ0).** Giai đoạn đầu chỉ viết tài liệu, không viết code, không tạo `package.json` hay cấu hình. Code bắt đầu từ GĐ1 sau khi bộ tài liệu được duyệt (Phần 24).
9. **Siết quy tắc "không có nút giả".** Không hiển thị bất kỳ phần tử nào của tính năng chưa có logic, kể cả dạng disabled hay "sắp ra mắt" (D-07).
10. **Phạm vi GĐ1 thu hẹp có chủ đích.** Giới tính nhân vật có từ GĐ1 nhưng chỉ là ngoại hình (D-40); chuyển bản đồ chỉ bằng cổng; HUD rút gọn; chỉ có chat bản đồ; bảo trì bật bằng biến môi trường `MAINTENANCE_MODE` (D-14).
11. **Lộ trình 10 giai đoạn** GĐ0 → GĐ9, mỗi giai đoạn có tiêu chí nghiệm thu đo được ([ROADMAP.md](ROADMAP.md): GĐ0 ở mục 2.1, GĐ1–GĐ9 ở mục 3).
12. **Quyền sở hữu của QA.** `qa/` và `docs/qa/` do QA sở hữu; đội dev không sửa, xoá hay commit thay đổi ở đó (D-21).

## Đội ngũ & vai trò

Trưởng dự án chốt quyết định (`D-xx`), duyệt tài liệu và phạm vi từng giai đoạn. Chín vai trò của bản gốc sở hữu các phần sau:

| Vai trò | Sở hữu trong dự án | Tài liệu / thư mục chính |
|---|---|---|
| Senior Game Developer | Kiến trúc tổng, quy ước code, review chéo, chia task theo giai đoạn; hằng số và vật lý dùng chung (`stepPlayer`) | [ARCHITECTURE.md](ARCHITECTURE.md), [ROADMAP.md](ROADMAP.md), `packages/shared/src/constants/`, `packages/shared/src/physics/` |
| Phaser 3 Developer | Scene, camera, parallax, render thực thể, dự đoán/nội suy phía client, tải asset theo map, placeholder sinh bằng code | `apps/client/src/game/` |
| Backend Developer | REST API, auth, tài khoản, nhân vật, bảo trì/thông báo, audit, health, hạ tầng config/mail/logger | `apps/server/src/modules/{auth,account,character,server-status,audit,health}/`, `apps/server/src/infra/` |
| Multiplayer Network Engineer | Game loop 20 Hz, MapInstance, AOI, hàng đợi input, snapshot, presence, reconnect, chat bản đồ, bot tải | [PROTOCOL.md](PROTOCOL.md), `apps/server/src/modules/{world,map,movement,session,chat}/`, `packages/shared/src/protocol/`, `tools/load-bot` |
| Database Architect | Prisma schema, migration, seed, Redis key, chống nhân đôi vật phẩm, backup | [DATABASE.md](DATABASE.md), `apps/server/prisma/`, `packages/shared/content/seed/` |
| Game UI/UX Designer | Màn hình React, HUD, cửa sổ, điều khiển cảm ứng, chuỗi tiếng Việt, `data-testid` (D-18), không có nút giả (D-07) | `apps/client/src/{app,features,input,i18n}/` |
| Pixel Art Game Artist | Thiết kế hình ảnh nguyên bản của chủng tộc, bản đồ, UI; đặc tả placeholder; bản đồ Tiled; sổ đăng ký asset | [ASSETS.md](ASSETS.md), `apps/client/src/game/assets/procedural/`, `packages/shared/content/maps/` |
| Game Security Engineer | Hash mật khẩu, JWT/refresh, rate limit, validate payload, chống gian lận (ngân sách di chuyển, D-35), review chống nhân đôi, bí mật, script quét bản quyền từ GĐ1 | `apps/server/src/common/`, [LEGAL.md](LEGAL.md) mục 5 |
| QA Tester | Kế hoạch và case kiểm thử, bộ test của QA, nghiệm thu từng giai đoạn | `docs/qa/`, `qa/` (D-21) |

---

## PHẦN 1. Mục tiêu cốt lõi

Dragon World là MMORPG 2D side-scrolling cổ điển chạy trên trình duyệt, dự án dài hạn có thể phát triển thành MMORPG thực sự, không phải website demo hay giao diện giả lập.

| # | Mục tiêu | Cách đáp ứng | GĐ |
|---|---|---|---|
| 1 | Đồ họa pixel art 2D cổ điển | Phaser `pixelArt: true`, `roundPixels`; GĐ1 dùng texture placeholder sinh bằng code, đăng ký đúng key mà atlas thật dùng sau này | GĐ1 (asset thật dần từ GĐ2) |
| 2 | Góc nhìn ngang side-scrolling | Bản đồ Tiled orthogonal, camera follow theo trục ngang, parallax 2 lớp | GĐ1 |
| 3 | Nhân vật di chuyển tự do trong bản đồ | Chạy, đi bộ, nhảy, rơi, đứng trên platform một chiều; vật lý server authoritative | GĐ1 |
| 4 | Quái vật và chiến đấu thời gian thực | Module Combat, Monster | GĐ2 |
| 5 | Ba chủng tộc với đặc điểm riêng | `HUMAN`, `SPIRIT`, `BLOOD`: chỉ số gốc và ngoại hình ở GĐ1; 1 kỹ năng khởi đầu mỗi tộc ở GĐ2; bộ kỹ năng đầy đủ và biến hình ở GĐ5 | GĐ1, GĐ2, GĐ5 |
| 6 | Hệ thống nâng cấp sức mạnh | EXP, cấp, Sức mạnh, Tiềm năng (GĐ2); nâng cấp trang bị (GĐ7) | GĐ2, GĐ7 |
| 7 | Trang bị, vật phẩm, kỹ năng | Item/Inventory/Equipment (GĐ3); kỹ năng đầy đủ (GĐ5) | GĐ3, GĐ5 |
| 8 | NPC, nhiệm vụ, boss, bản đồ | Bản đồ (GĐ1), NPC và nhiệm vụ (GĐ4), boss (GĐ5) | GĐ1, GĐ4, GĐ5 |
| 9 | Multiplayer realtime | Socket.IO, room theo map, AOI, snapshot 20 Hz | GĐ1 |
| 10 | Giao dịch, tổ đội, bang hội, PK | Tổ đội và bang hội (GĐ6); giao dịch và PK (GĐ7) | GĐ6, GĐ7 |
| 11 | Tài khoản và dữ liệu lưu trữ lâu dài | PostgreSQL + Prisma, autosave, backup | GĐ1 |
| 12 | Chơi được trên máy tính và điện thoại | Điều khiển PC và cảm ứng, màn hình ngang | GĐ1 |

Quy tắc xuyên suốt: không tạo nút bấm giả hoặc tính năng chỉ có giao diện mà không có logic thực tế; không hiển thị bất kỳ phần tử nào của tính năng chưa có logic, kể cả dạng disabled hay "sắp ra mắt" (D-07).

**Giai đoạn triển khai: GĐ1 → GĐ9** (theo cột GĐ của bảng trên).

## PHẦN 2. Công nghệ

### 2.1 Ngăn xếp công nghệ đã chốt

Ghim major đã biết rõ; các major mới hơn đã có nhưng chưa dùng. Nâng cấp major là task riêng ở GĐ9.

| Thành phần | Phiên bản ghim | Dùng cho |
|---|---|---|
| Node.js | 22 LTS (máy dev 22.13), `engines` >= 22.12 | Runtime server, tooling |
| pnpm | 9.15 (trường `packageManager`) | Monorepo workspaces |
| TypeScript | 5.8.x, `strict` | Toàn bộ code |
| React / React DOM | 19.x | UI màn hình và HUD |
| Vite | 6.x | Build và dev server client (cổng 5173) |
| Phaser | 3.90.x | Render game; `Phaser.AUTO` (WebGL, tự chuyển sang HTML5 Canvas nếu thiếu WebGL) |
| CSS | CSS Modules của Vite (`*.module.css`) + biến CSS | Giao diện React |
| zustand | 5.x | State client |
| NestJS (`@nestjs/*`) | 11.x | Server REST + gateway + game loop |
| Socket.IO (server + client) | 4.8.x | Realtime, namespace `/game` |
| Prisma + `@prisma/client` | 6.x | ORM PostgreSQL |
| PostgreSQL | 16 (`postgres:16-alpine`) | Dữ liệu bền |
| Redis | 7 (`redis:7-alpine`), client `ioredis` 5.x | Session, rate limit, presence |
| Mailpit | `axllent/mailpit` v1.x (SMTP 1025, UI 8025) | Mail khi dev |
| zod | 3.x | Validate payload dùng chung FE/BE |
| `@node-rs/argon2` | argon2id | Hash mật khẩu |
| `@nestjs/jwt` | HS256 | Access token |
| `nestjs-pino` + `pino` | — | Log JSON có cấu trúc |
| `helmet`, `cookie-parser`, `nodemailer` | — | Bảo mật HTTP, cookie, gửi mail |
| Vitest 3.x (+ `unplugin-swc`), Playwright 1.x, `supertest`, `socket.io-client` | — | Unit, integration, e2e |
| ESLint 9 (flat config) + typescript-eslint, Prettier 3 | — | Lint, format |

### 2.2 Cấu trúc monorepo (tóm tắt — chi tiết ở [ARCHITECTURE.md](ARCHITECTURE.md))

| Thư mục | Package | Nội dung | GĐ |
|---|---|---|---|
| `apps/client` | `@dw/client` | React 19 + Vite 6 + Phaser 3.90; import `@dw/shared` trực tiếp từ source TS qua alias Vite | GĐ1 |
| `apps/server` | `@dw/server` | NestJS 11: REST `/api`, gateway `/game`, game loop; dùng bản build CJS `packages/shared/dist` | GĐ1 |
| `packages/shared` | `@dw/shared` | TS thuần (không phụ thuộc Phaser/NestJS/DOM): hằng số, giao thức, vật lý, map, chủng tộc, công thức chỉ số; nội dung `content/maps/*.tmj`, `content/seed/*.json` | GĐ1 |
| `apps/admin` | `@dw/admin` | Admin Panel (React + Vite) — chưa tạo | GĐ8 |
| `qa` | (QA quản lý) | Package QA trong workspace (D-21) | GĐ1 |
| `e2e/`, `tools/`, `docs/` | — | Playwright, bot tải và script tiện ích, tài liệu | GĐ0–GĐ1 |

### 2.3 Nguyên tắc kiến trúc

1. **Client-server, server authoritative.** Mọi logic quan trọng chạy trên server. Client chỉ gửi yêu cầu điều khiển (input, yêu cầu hành động) và hiển thị kết quả.
2. Server xác thực **di chuyển** (GĐ1), **sát thương** (GĐ2), **vật phẩm** (GĐ3) và **giao dịch** (GĐ7). Client không bao giờ tự sửa HP, KI, EXP, vàng hay bất kỳ chỉ số nhân vật nào; không có event hay endpoint nào nhận các giá trị đó từ client (ngoại lệ duy nhất là công cụ dev D-16, tắt hoàn toàn ngoài môi trường dev).
3. GĐ1 chạy **một tiến trình NestJS** chứa REST API + Socket.IO gateway (namespace `/game`) + game loop, thiết kế sẵn để tách API stateless và nhiều game server theo map ở GĐ9.
4. Khi người chơi online, trạng thái trong RAM (`PlayerEntity`) là nguồn đúng; DB được ghi khi autosave mỗi 10 giây (D-02), đổi map, rời game và khi tắt server. Từ GĐ3, thao tác vật phẩm/tiền tệ quan trọng ghi DB trong transaction **trước** rồi mới cập nhật RAM.
5. PostgreSQL giữ dữ liệu bền; Redis giữ session thu hồi, rate limit, presence (sau này thêm idempotency, phân shard, pub/sub).
6. Mọi thông số vận hành đọc từ biến môi trường có giá trị mặc định cho dev, parse bằng zod ở `apps/server/src/infra/config` (D-17). Hằng số vật lý không cấu hình bằng env vì client phải dùng y hệt. Frontend chỉ có biến công khai `VITE_*`, không có bí mật.

### 2.4 Quy tắc mô hình mạng (bắt buộc)

1. Server mô phỏng với tick cố định 20 Hz (`TICK_RATE=20`, `TICK_MS=50`, dt cố định 0.05 s ở cả client và server), scheduler `setTimeout` bù trôi.
2. Client chỉ gửi `move:input` dạng `[seq, buttons]` 20 lần/giây. Server **không bao giờ** nhận vị trí từ client và không có event nào cho client đặt toạ độ, map hay room; cổng chuyển map do server tự phát hiện.
3. Vật lý `stepPlayer(state, buttons, grid, dtSec)` nằm ở `packages/shared/src/physics/`, là hàm thuần, deterministic (không `Math.random`, không `Date`), không phụ thuộc Phaser; server và client chạy cùng một code.
4. Nhân vật mình: client dự đoán bằng `stepPlayer` cục bộ, khi nhận snapshot thì đặt lại theo server, bỏ input có seq ≤ ack và phát lại phần còn lại; sai số < 0.5 px bỏ qua, < 64 px làm mượt trong 100 ms, ≥ 64 px snap ngay.
5. Thực thể khác: nội suy với độ trễ đích `INTERP_DELAY_MS=100` (= 2 tick), theo một đồng hồ vẽ chạy đều, kéo dần về đích và luôn nằm trong phần dữ liệu đã nhận (D-54, [PROTOCOL.md](PROTOCOL.md) mục 7.4); snapshot tới chậm thì đồng hồ vẽ hãm rồi đứng chờ thay vì ngoại suy (ngoại suy tối đa 100 ms rồi đứng yên chỉ còn là lưới an toàn trước khi đồng hồ vẽ neo). Tiêu chí "mượt" đo được theo D-01.
6. Snapshot `world:snapshot` gửi mỗi tick (`SNAPSHOT_EVERY_N_TICKS=1`, cấu hình được), kèm tick server và ack seq (D-09); chỉ gửi thực thể trong AOI đã thay đổi, mỗi thực thể gửi lại ít nhất 1 lần/giây.
7. Room Socket.IO theo bản đồ và khu: `map:{mapId}:{instanceNo}` (ví dụ `map:dawn_village:1`), sức chứa `MAP_INSTANCE_CAPACITY=50`; chỉ gửi dữ liệu trong AOI (D-09).
8. Chống spam và speedhack input theo D-35 (thay phần đếm input của D-08): token bucket mỗi socket nạp 30 token/giây, sức chứa `INPUT_BUCKET_CAPACITY=60` (hết token → `RATE_LIMITED`, tính vi phạm); mỗi input ứng với đúng 1 tick mô phỏng; hàng đợi `INPUT_QUEUE_MAX=20`, tràn thì bỏ input cũ nhất, không báo lỗi, không tính vi phạm; tối đa `MAX_INPUTS_PER_TICK=3`; ngân sách di chuyển mỗi tick +1, trần `INPUT_BUDGET_MAX=25`, vào map bắt đầu `INPUT_BUDGET_START=5`, mỗi bước mô phỏng −1; input vượt ngân sách bị bỏ nhưng vẫn được ack, chỉ tính vi phạm `INPUT_OVER_BUDGET` khi vượt liên tục trên 2 giây. Tick không có input thì không step tối đa `INPUT_STALL_MAX_TICKS=10` tick, sau đó chạy input trung tính (cũng tốn ngân sách); entity `LINKDEAD` hoặc chưa nhận `map:ready` (D-36) chạy input trung tính, không tính ngân sách; server bỏ tick thì được cộng ngân sách tương ứng (chi tiết [PROTOCOL.md](PROTOCOL.md) mục 7.2).
9. Mọi payload client → server validate bằng zod (`@dw/shared/protocol/schemas.ts`), tối đa 1 KB/message, `move:input` trung bình tối đa 30 input/giây/socket (token bucket sức chứa 60, D-35); vi phạm bị bỏ qua và ghi log có cấu trúc, 10 vi phạm trong 10 giây thì ngắt kết nối (D-08).

| Hằng số chính (`@dw/shared/constants`) | Giá trị |
|---|---|
| `PROTOCOL_VERSION` | 1 |
| `TILE_SIZE` | 32 px; hitbox người chơi 20×44 px, gốc toạ độ ở giữa đáy chân |
| `GRAVITY` / `MAX_FALL_SPEED` | 1800 px/s² / 900 px/s |
| `RUN_SPEED` / `WALK_SPEED` | 220 / 110 px/s |
| `JUMP_VELOCITY` | 620 px/s (đỉnh nhảy ≈ 107 px ≈ 3.3 tile) |
| `AIR_ACCEL` | 1400 px/s² |
| `COYOTE_TIME_MS` / `JUMP_BUFFER_MS` | 100 / 100 |
| `INPUT_QUEUE_MAX` / `MAX_INPUTS_PER_TICK` / `INPUT_BUDGET_MAX` / `INPUT_BUDGET_START` / `INPUT_STALL_MAX_TICKS` | 20 / 3 / 25 / 5 / 10 (D-35) |
| `MAP_READY_TIMEOUT_MS` / `PORTAL_COOLDOWN_MS` / `PING_INTERVAL_MS` | 15000 / 1000 / 2000 |
| AOI (env) | `AOI_RADIUS_X=1000`, `AOI_RADIUS_Y=700`, `AOI_HYSTERESIS_PX=200`, ô lưới 512 px (D-09) |
| `RECONNECT_GRACE_MS` / `AUTOSAVE_INTERVAL_MS` (env) | 10000 (D-10) / 10000 (D-02) |

**Giai đoạn triển khai: GĐ1** (dựng toàn bộ nền tảng); nâng major dependencies ở GĐ9.

## PHẦN 3. Giao diện đăng nhập

Luồng màn hình client: Boot → Login → CharacterSelect → Game (router trong `apps/client/src/app/`). Màn đăng nhập theo phong cách MMORPG 2D cổ điển.

| Thành phần | Đặc tả | `data-testid` |
|---|---|---|
| Logo game | Chữ "Dragon World" dựng bằng font có giấy phép mở (nguồn ở [ASSETS.md](ASSETS.md)), không dùng biểu tượng gợi tác phẩm khác | — |
| Hình nền thế giới | Phong cảnh parallax sinh bằng code theo `bgTheme` của `dawn_village` | — |
| Đăng nhập | Ô `login` (username hoặc email), mật khẩu, "Ghi nhớ đăng nhập" → `POST /api/auth/login` | `login-username`, `login-password`, `login-remember`, `login-submit`, `login-error`, `login-notice`, `login-to-register`, `login-to-forgot` |
| Đăng ký | Username 4–20 ký tự `[a-z0-9_]` (chỉ chữ thường, chữ hoa bị từ chối), email, mật khẩu 8–128 ký tự, bắt buộc tick chấp nhận điều khoản → `POST /api/auth/register` với `acceptTerms: true`, `termsVersion` | `register-username`, `register-email`, `register-password`, `register-terms`, `register-view-terms`, `register-error`, `register-submit` |
| Quên mật khẩu | Nhập email → `POST /api/auth/forgot-password`, luôn trả 200 (không lộ tài khoản tồn tại); mail chứa link `${PUBLIC_APP_URL}/reset-password?token=...`; trang đặt lại gọi `POST /api/auth/reset-password` | `forgot-email`, `forgot-submit`; trang đặt lại: `reset-password`, `reset-submit` |
| Ghi nhớ tài khoản | Có ghi nhớ → cookie refresh `dw_rt` bền 30 ngày; không ghi nhớ → cookie phiên, server đặt hạn tối đa 12 giờ (D-12). Client không lưu mật khẩu hay token vào localStorage | `login-remember` |
| Thông báo bảo trì | Lấy từ `GET /api/public/status` (`maintenance`); khi `MAINTENANCE_MODE=true` đăng nhập trả lỗi `MAINTENANCE` cho mọi role trừ `ADMIN` (D-14) | `system-notice` |
| Thông báo sự kiện | Danh sách `announcements` loại `EVENT` từ `GET /api/public/status` (D-14) | `login-events`, `login-announcement` |
| Điều khoản sử dụng | `GET /api/public/terms` → `{ version, contentMarkdown }`, nội dung lưu ở `server_settings` (`terms.version`, `terms.content`) (D-14) | `terms-modal`, `terms-content`, `terms-accept` |

Yêu cầu:
- **Đẹp và cổ điển:** khung cửa sổ pixel, bảng màu thống nhất với HUD; toàn bộ chuỗi tiếng Việt nằm trong `apps/client/src/i18n/vi.ts`.
- **Hỗ trợ PC và mobile:** màn đăng nhập, đăng ký và chọn nhân vật dùng được cả màn hình dọc lẫn ngang (từ 360 px chiều rộng); chỉ màn Game bắt buộc màn hình ngang (Phần 18).
- **Xác thực qua backend:** mọi thao tác đi qua REST `/api/auth/*`; access token JWT 15 phút giữ trong RAM client, tự refresh qua `POST /api/auth/refresh` (rotation, phát hiện dùng lại token ở bất kỳ thế hệ cũ nào thì thu hồi cả họ token — D-12, D-43).
- **Hash mật khẩu an toàn:** argon2id `memoryCost=19456 KiB, timeCost=2, parallelism=1`.
- **Giới hạn đăng nhập sai:** 5 lần sai trong 15 phút trên một tài khoản → khoá đăng nhập 15 phút (chỉ chặn đăng nhập: không chặn refresh, không đá người đang chơi, D-44), đăng nhập đúng thì reset bộ đếm; rate limit theo IP cho từng route auth, ngưỡng cấu hình bằng env; thông báo lỗi chung "Sai tài khoản hoặc mật khẩu" / "Thử lại sau ít phút" (D-13).
- **Không lưu mật khẩu dạng văn bản:** DB chỉ lưu hash; refresh token và token đặt lại mật khẩu chỉ lưu SHA-256; log `pino` che (redact) các trường `password`, `newPassword`, `token` và cookie.
- Token đặt lại mật khẩu sống 30 phút, dùng một lần; đặt lại mật khẩu thì thu hồi mọi phiên cũ (D-13).
- Hai tài khoản trong cùng trình duyệt: nếu refresh trả về tài khoản khác tài khoản của tab thì tab đó đăng xuất ngay và báo "Phiên đăng nhập đã thay đổi ở tab khác" (D-27).

**Giai đoạn triển khai: GĐ1.**

## PHẦN 4. Tạo nhân vật

Sau khi đăng nhập, người chơi vào màn chọn nhân vật; nếu chưa có nhân vật thì chuyển thẳng sang màn tạo nhân vật.

### 4.1 Ba chủng tộc

Chỉ số gốc cấp 1 đặt trong config `packages/shared/src/race/races.ts` (D-15).

| id | Tên | Vai trò / lối chơi | HP | KI | ATK | DEF | CRIT | DODGE | Phong cách chiến đấu |
|---|---|---|---|---|---|---|---|---|---|
| `HUMAN` | Nhân Tộc | Cân bằng, dễ chơi, phù hợp người mới | 200 | 200 | 20 | 10 | 3% | 3% | Võ thuật cận chiến tầm ngắn đến trung, chuỗi đòn liên hoàn, có đòn phòng thủ chủ động |
| `SPIRIT` | Linh Tộc | KI cao, hồi phục và hỗ trợ (+50% tốc độ hồi KI) | 180 | 280 | 16 | 9 | 2% | 4% | Phép rune tầm xa, hồi máu, kết giới; đứng sau tuyến đầu |
| `BLOOD` | Huyết Tộc | Sức đánh cao, HP thấp hơn, về sau có biến hình "Huyết Nộ" (GĐ5) | 170 | 180 | 26 | 8 | 5% | 2% | Cận chiến bùng nổ, đổi máu lấy sát thương, rủi ro cao |

### 4.2 Thiết kế hình ảnh nguyên bản

Hướng mỹ thuật nhân vật là **anime võ thuật** (D-48): tỉ lệ chibi (đầu lớn, khoảng 1 : 2 so với chiều cao), mắt anime to có điểm sáng, mày đậm xếch (nét quyết tâm), viền chọn lọc, cel-shading 2 tông; cả 3 tộc mặc võ phục (áo võ cộc tay hoặc sát nách, đai thắt nút buông 2 vạt, băng quấn cổ tay/cổ chân, giày vải); đứng thế thủ, chạy đổ người về trước. Chi tiết vẽ ở [ASSETS.md](ASSETS.md) mục 4.2, 4.3, 4.7.

| id | Màu da | Kiểu tóc (`hairStyle` 0..3, chuẩn ở [ASSETS.md](ASSETS.md) mục 4.7) | Trang phục | Màu chủ đạo | Ràng buộc |
|---|---|---|---|---|---|
| `HUMAN` | Tông da người đa dạng (GĐ1: da sáng ấm, bóng không ngả cam) | 0 nhọn vuốt ngược về sau, 1 ngắn xù + khăn buộc trán, 2 đuôi ngựa buộc cao, 3 dài buộc thấp sau gáy | Võ phục cổ điển cộc tay, cổ vạt chéo, đai thắt nút | Đỏ thẫm / lam chàm / xanh rêu, viền trắng hoặc đen (D-48) | Tóc thường, không hiệu ứng phát sáng; trang phục không dùng màu cam, kể cả đai và viền (D-41) |
| `SPIRIT` | Bạc nhạt / oải hương, phát sáng nhẹ; hoa văn rune phát quang trên trán và tay | 0 dài thẳng kẹp pha lê, 1 đuôi ngựa buộc cao chuỗi hạt pha lê, 2 tết dài một bên vòng pha lê, 3 mái nhọn vuốt ngược + bờm dài; mọi kiểu có bờm tóc dài phủ lưng | Võ phục pha áo choàng tu sĩ: nam áo sát nách, khăn chéo ngực bay ra sau lưng, vạt choàng tới gối; nữ áo cộc tay cổ tay áo loe, áo choàng tới mắt cá xẻ tà trước; cả hai có băng cổ tay, cổ chân | Trắng ngà / tím nhạt / lam đêm, viền ngọc lam hoặc bạc | Không dùng da xanh lá, không râu ăng-ten; nam và nữ khác rõ ở bóng đen |
| `BLOOD` | Xám tro / đồng sẫm; vân đỏ như mạch máu chạy dọc tay và cổ; mắt đỏ; hai sừng ngắn cong, dày | 0 ngắn nhọn vuốt ngược, 1 dài vuốt ngược giữa hai sừng, 2 buộc đuôi thấp, 3 tết hai bên | Võ phục sát nách viền đỏ thẫm, giáp xương + da thuộc ở một vai và ống tay bên đó, tay trần | Đen sắt / xám thép / đồng sẫm, viền đỏ thẫm hoặc đen | Không có đuôi, không thiết bị đo sức mạnh đeo ở mắt, không giáp vai đối xứng kiểu "chiến binh vũ trụ" |

Mỗi tộc có bảng màu riêng cho `hairColor` (4 màu) và `outfitColor` (3 màu), mã màu chốt trong `races.ts`. Màu tóc gồm màu tự nhiên và màu anime rực (đỏ son, lam đậm, tím, ngọc lam, bạc, trắng); GĐ1 không có màu tóc vàng/hoàng kim. Ba điều cấm về tóc ở [LEGAL.md](LEGAL.md) mục 4 (D-48): tóc vàng/hoàng kim chỉ được ở kiểu buộc hoặc rủ, không bao giờ ở kiểu nhọn/dựng; không tóc đen nhiều chỏm nhọn toả đều; không tóc dựng thẳng như ngọn lửa; không bảng màu nào tạo ra các tổ hợp này (unit test quét mọi tổ hợp preset). Không tộc nào, ở bất kỳ giai đoạn nào, phối võ phục màu cam với áo lót, đai hoặc cổ tay màu xanh lam (D-41, D-47). GĐ1 mỗi tộc dùng một tông da mặc định; tuỳ chọn tông da (nhất là cho Nhân Tộc) thêm sau bằng trường mới trong `appearance`. Hào quang tụ KI (GĐ2+) theo tộc: Nhân Tộc trắng–lam nhạt, Linh Tộc ngọc lam, Huyết Tộc đỏ thẫm; cấm hào quang vàng. Nguồn và giấy phép của mọi sprite/placeholder ghi ở [ASSETS.md](ASSETS.md) (D-25); các thiết kế phải tránh liệt kê ở [LEGAL.md](LEGAL.md) mục 4.

### 4.3 Bộ kỹ năng riêng (nháp — kỹ năng khởi đầu GĐ2 là `HUMAN_COMBO_STRIKE`, `SPIRIT_RUNE_BOLT`, `BLOOD_REND`; cả bộ chốt ở GĐ5 trong `skill_templates`)

| Tộc | id nháp | Tên | Nhóm (Phần 7) | Mô tả |
|---|---|---|---|---|
| `HUMAN` | `HUMAN_COMBO_STRIKE` | Liên Hoàn Quyền | Tấn công | Chuỗi 3 đòn tay cận chiến, đòn cuối đẩy lùi |
| `HUMAN` | `HUMAN_DASH_KICK` | Phi Cước | Tấn công | Lướt ngang 3 tile rồi đá, xuyên qua mục tiêu đầu tiên |
| `HUMAN` | `HUMAN_IRON_GUARD` | Thiết Thủ | Phòng thủ | Giảm sát thương nhận vào trong 3 giây |
| `HUMAN` | `HUMAN_GROUND_QUAKE` | Địa Chấn Quyền | Diện rộng | Đấm xuống đất tạo sóng chấn quanh mình |
| `SPIRIT` | `SPIRIT_RUNE_BOLT` | Phù Văn Tiễn | Năng lượng | Mũi tên rune bay thẳng tầm xa |
| `SPIRIT` | `SPIRIT_MEND` | Linh Quang Hồi Phục | Đặc biệt | Hồi HP cho bản thân hoặc đồng đội trong tầm |
| `SPIRIT` | `SPIRIT_CRYSTAL_WARD` | Kết Giới Pha Lê | Phòng thủ | Khiên pha lê hấp thụ một lượng sát thương |
| `SPIRIT` | `SPIRIT_STAR_SHARDS` | Mưa Tinh Thạch | Diện rộng | Mảnh tinh thạch rơi xuống một vùng phía trước |
| `BLOOD` | `BLOOD_REND` | Huyết Trảo | Tấn công | Cào xé cận chiến, gây chảy máu theo thời gian |
| `BLOOD` | `BLOOD_HORN_CHARGE` | Song Giác Xung Kích | Tấn công | Lao húc bằng sừng, hất ngã mục tiêu |
| `BLOOD` | `BLOOD_PACT` | Huyết Khế | Đặc biệt | Đổi một phần HP lấy sức đánh tạm thời |
| `BLOOD` | `BLOOD_BURST` | Huyết Bạo | Diện rộng | Vân máu bùng nổ gây sát thương quanh mình |

### 4.4 Biến hình "Huyết Nộ" (chỉ Huyết Tộc, GĐ5)

- Hình ảnh nguyên bản: vân đỏ trên da sáng rực và lan lên mặt, mắt đỏ cháy, hai sừng dài thêm và toả khói đỏ thẫm, giáp tấm nứt lộ ánh đỏ bên trong. Không dùng hào quang vàng hay đổi màu tóc.
- Cơ chế (nháp): kích hoạt tốn 30% KI tối đa, kéo dài 20 giây, ATK +30%, DEF −20%, hồi chiêu 120 giây; điều kiện cấp tối thiểu chốt ở GĐ5.
- Server quyết định toàn bộ: kiểm KI, hồi chiêu, điều kiện; client chỉ gửi yêu cầu và nhận `player:transform`.

### 4.5 Quy tắc tạo và quản lý nhân vật

| Hạng mục | Quy tắc |
|---|---|
| Tên nhân vật | 3–16 ký tự (đếm code point sau chuẩn hoá NFC và trim) gồm chữ Latin, chữ có dấu tiếng Việt, chữ số `0–9` và `_`, không khoảng trắng, không nhận chữ của hệ chữ khác (regex ở [DATABASE.md](DATABASE.md) mục 11.5); không trùng, không phân biệt hoa thường (so trên dạng lowercase NFC lưu ở một cột unique, tên cột ở [DATABASE.md](DATABASE.md)); tên cấm 2 lớp trong `packages/shared/src/character/reserved-names.ts`: tên dành riêng (admin, gm, system, moderator, `bot` + chữ số...) so khớp nguyên tên và từ Danh sách A của [LEGAL.md](LEGAL.md) so chuỗi con, cả hai trả `NAME_RESERVED`; lọc từ thô tục từ GĐ6 (D-15, D-42) |
| Ngoại hình | `appearance` JSON `{ gender: 'MALE' \| 'FEMALE', hairStyle: 0..3, hairColor: 0..3, outfitColor: 0..2 }` (D-40), là JSON có version để mở rộng mà không đổi schema (chi tiết ở [DATABASE.md](DATABASE.md)) |
| Giới tính | GĐ1 **có** chọn giới tính (D-40): hai nút "Nam" (`MALE`) và "Nữ" (`FEMALE`), nhãn lấy từ `i18n/vi.ts`; bắt buộc khi tạo (thiếu hoặc sai giá trị → 400 `VALIDATION_FAILED`); form chọn sẵn "Nam" ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-124). Chỉ là ngoại hình: không ảnh hưởng chỉ số, hitbox hay vật lý. Placeholder có 2 dáng (nữ vai hẹp hơn, tỉ lệ đầu và tóc khác), cả 4 kiểu tóc dùng được cho cả hai giới ([ASSETS.md](ASSETS.md) mục 4.2, 4.7). `data-testid`: `char-create-gender-male`, `char-create-gender-female` |
| Xem trước | Preview dùng chung bộ sinh texture với trong game (`apps/client/src/game/assets/procedural/`) nên ngoại hình trong game khớp preview; đổi tộc/giới tính/tóc/màu thì preview đổi ngay. `data-testid`: `char-create-preview` (canvas, thuộc tính `data-texture-key` = key texture ở [ASSETS.md](ASSETS.md) mục 4.5); nút ngoại hình `char-create-hair-style-{0..3}`, `char-create-hair-color-{0..3}`, `char-create-outfit-color-{0..2}`, trạng thái chọn bằng `aria-pressed` |
| Tạo | `POST /api/characters` `{ name, race, appearance }`, 10 lần/giờ/tài khoản; server cấp chỉ số gốc theo `races.ts`, không nhận chỉ số từ client. `data-testid`: `char-create-name`, `char-create-race-human` (tương tự cho `spirit`, `blood`), `char-create-submit`, `char-create-error`, `char-create-name-error` |
| Giới hạn | Tối đa `MAX_CHARACTERS_PER_ACCOUNT=3` nhân vật còn sống (không tính đã xoá), cấu hình bằng env (D-15, D-17) |
| Danh sách và chọn | `GET /api/characters`; chọn nhân vật rồi bấm vào game → kết nối socket với `characterId` (`char-list-item`, `char-play`, `char-create`, `char-logout`) |
| Xoá | `DELETE /api/characters/:id` `{ confirmName }`: phải gõ lại đúng tên; xoá mềm (`deletedAt`), giải phóng tên ngay (cột tên chuẩn hoá unique đặt về `NULL`), ghi audit (`char-delete`, `char-delete-dialog`, `char-delete-input`, `char-delete-confirm`; nút xác nhận chỉ bấm được khi gõ đúng tên) (D-15) |
| Điểm xuất hiện | GĐ1 mọi tộc xuất hiện ở `dawn_village` spawn `default`; bản đồ khởi đầu riêng theo tộc ở GĐ4 |

**Giai đoạn triển khai: GĐ1** (tạo/xem trước/danh sách/chọn/xoá, chỉ số gốc, ngoại hình gồm giới tính); GĐ2 (1 kỹ năng khởi đầu mỗi tộc); GĐ5 (bộ kỹ năng riêng đầy đủ, Huyết Nộ); GĐ4 (bản đồ theo tộc).

## PHẦN 5. Hệ thống game world

Thế giới 2D gồm nhiều khu vực; mỗi bản đồ có cấu hình dữ liệu riêng: hình học ở file Tiled JSON trong git (`packages/shared/content/maps/*.tmj`), dữ liệu gameplay (đặt quái, NPC) ở DB, seed từ `packages/shared/content/seed/*.json`.

### 5.1 Thành phần bản đồ → cách thể hiện

| Thành phần (bản gốc) | Cách thể hiện | GĐ |
|---|---|---|
| Background, nền trước và nền sau | Parallax lớp xa `far` (`scrollFactor` 0.15, trời/núi) và lớp gần `near` (0.45, đồi/cây): hệ số cuộn cố định trong code client theo [ASSETS.md](ASSETS.md) mục 4.9, texture của từng lớp lấy từ thuộc tính map `parallaxFar`/`parallaxNear`; tile layer `background_decor`, `foreground_decor` | GĐ1 |
| Tilemap, địa hình, mặt đất | Tile layer `ground` (hiển thị) + `collision` (ẩn: 1 = rắn, 2 = platform một chiều) | GĐ1 |
| Cây cối, nhà cửa | Object layer `decor` (point, property `kind`: tree/house/sign/rock...) | GĐ1 |
| Điểm xuất hiện | Object layer `spawns` (point, `name`; property tuỳ chọn `facing`: `left` hoặc `right`, mặc định `right`, dùng cho `map:enter.spawn.facing`); mọi map có spawn `default` | GĐ1 |
| Điểm chuyển bản đồ | Object layer `portals` (rectangle, properties `targetMap`, `targetSpawn`, `minLevel`) | GĐ1 |
| Khu vực an toàn / chiến đấu | Object layer `zones` (rectangle, property `type`: `safe` hoặc `combat`) | GĐ1 (PK bị chặn trong `safe` từ GĐ7) |
| Quái vật | Bảng `map_spawns` (DB), spawn qua `entity:spawn` với `kind: 'monster'` | GĐ2 |
| NPC | Bảng `npc_placements` (DB) | GĐ4 |

Map properties bắt buộc (kèm kiểu thuộc tính Tiled để validator dùng chung ở mục 5.3 kiểm cả kiểu): `displayName` (`string`), `bgTheme` (`string`, chủ đề map: `village`, `meadow`), `parallaxFar`, `parallaxNear` (`string`: **texture key** `bg_{theme}_far`, `bg_{theme}_near` theo [ASSETS.md](ASSETS.md) mục 4.5, không phải hệ số cuộn), `music` (`string`: key `bgm_{theme}`), `version` (`int`).

### 5.2 Bản đồ GĐ1

| mapId | Tên hiển thị | Kích thước | Đặc điểm | Spawn | Portal |
|---|---|---|---|---|---|
| `dawn_village` | Làng Bình Minh | 120×20 tile (3840×640 px), rộng ≥ 3 lần bán kính ra AOI 1200 px để kiểm được AOI (D-09) | Toàn map là vùng an toàn; nhà, cây, biển chỉ đường | `default`, `from_windy_meadow` | `to_windy_meadow` ở mép phải, `minLevel` = 1 |
| `windy_meadow` | Đồng Cỏ Gió | 140×24 tile (4480×768 px) | Platform một chiều nhiều tầng, đồi; vùng `combat` (chưa có quái tới GĐ2) và vùng `safe` quanh cổng | `default`, `from_dawn_village` | `to_dawn_village` ở mép trái, `minLevel` = 1 |

### 5.3 Yêu cầu kỹ thuật

- **Tilemap:** Tiled JSON (`.tmj`), orthogonal, tile 32×32, tileset placeholder sinh bằng code.
- **Camera:** follow nhân vật với deadzone nhỏ; giới hạn camera (bounds) đúng kích thước map; `roundPixels`; zoom = clamp(chiều cao viewport CSS / 640, 1, 3) × DPR, với DPR = `min(devicePixelRatio, 2)` vì canvas vẽ theo pixel thiết bị ([ARCHITECTURE.md](ARCHITECTURE.md) mục 6.4, 18).
- **Collision, gravity, physics:** theo `stepPlayer` dùng chung (Phần 2.4); va chạm tách trục X trước rồi Y, quét mọi tile hitbox đi qua trong một bước; platform một chiều chỉ đỡ khi đang rơi và đáy chân bước trước ≤ mặt platform; tường vô hình hai bên mép map; rơi khỏi đáy map → về spawn `default` của chính khu đang ở (respawn giữ nguyên khu, D-38; entity `LINKDEAD` theo D-39). Rơi xuyên platform (DOWN+JUMP) để sau.
- **Parallax:** 2 lớp như bảng 5.1.
- **Animation nhân vật:** `IDLE`, `WALK`, `RUN`, `JUMP`, `FALL` ở GĐ1 (Phần 6), server suy ra bằng `deriveAnim(state)` dùng chung.
- **Tải tài nguyên theo bản đồ:** `apps/client/src/game/assets/map-asset-manifest.ts` khai báo texture cần cho từng map; vào map mới chỉ tải phần còn thiếu; rời map giải phóng texture không dùng chung; client lấy URL map bằng `import url from '@dw/shared/content/maps/x.tmj?url'` và tải lười. Không tải toàn bộ tài nguyên game cùng một lúc.
- **Validator dùng chung** `packages/shared/src/map/validate-map.ts` (chạy trong test CI): mọi portal trỏ tới map/spawn tồn tại; có spawn `default`; spawn không nằm trong tile rắn và không chồng lên portal; kích thước layer khớp map; có đủ map properties bắt buộc và đúng kiểu (mục 5.1). Validator GĐ1 kiểm thêm: `parallaxFar`/`parallaxNear`/`music` đúng bằng `bg_{bgTheme}_far`, `bg_{bgTheme}_near`, `bgm_{bgTheme}`; đúng 2 tileset nhúng theo [ASSETS.md](ASSETS.md) mục 4.8; layer `collision` chỉ có 0/1/2 và layer hiển thị chỉ dùng gid 3..18; `ground` có ô đúng chỗ `collision` khác 0; spawn đứng đúng trên mặt một tile; hình dạng object (point cho spawn và decor, rectangle không xoay cho portal và zone); tên spawn/portal bắt buộc và không trùng, id object không trùng; `minLevel` là số nguyên ≥ 1; `type` của zone là `safe`/`combat`; `kind` của decor là `tree`/`house`/`sign`/`rock`; mọi object nằm trong map. Lỗi được gom đủ (không dừng ở lỗi đầu), mỗi lỗi nêu map và object/layer/property. Hai map GĐ1 được sinh bằng code ở `packages/shared/content/maps/tools/` ([ASSETS.md](ASSETS.md) AS-005).

### 5.4 Chuyển bản đồ

| Cách chuyển | Đặc tả | GĐ |
|---|---|---|
| Cổng dịch chuyển | Server tự phát hiện hitbox chồng lên portal mỗi tick; trạng thái `LOADING` → `map:enter` → client tải asset, dựng scene → `map:ready` → `ACTIVE`; quá `MAP_READY_TIMEOUT_MS` (15 s) server vẫn kích hoạt; `PORTAL_COOLDOWN_MS` = 1000: trong khoảng này sau mỗi `map:enter`, chạm portal không có tác dụng gì (không đẩy lùi, không thông báo) (D-38); entity `LINKDEAD` chạm portal cũng bỏ qua: không chuyển, không đẩy lùi, không thông báo (D-39) | GĐ1 |
| Kiểm tra điều kiện vào bản đồ | Kiểm `minLevel` và sức chứa map đích trước khi chuyển. Chưa đạt `minLevel`, hoặc map đích đã có đủ `MAX_INSTANCES_PER_MAP` (10) khu và khu nào cũng đầy (`MAP_INSTANCE_CAPACITY` = 50) → đẩy người chơi lùi ra sát ngoài portal (`vx = 0`) + `system:notice` mức `warning` tối đa 1 lần mỗi `PORTAL_COOLDOWN_MS`; không bao giờ cho vượt sức chứa khu (D-38) | GĐ1 |
| Hiệu ứng chuyển cảnh | Fade-out 300 ms khi nhận `map:enter`, fade-in sau snapshot đầu tiên ở map mới (`transition-scene.ts`) | GĐ1 |
| NPC dịch chuyển | Chức năng "Dịch chuyển" của NPC (Phần 13), server kiểm điều kiện như portal | GĐ4 |
| Phương tiện di chuyển | Trạm phương tiện do NPC quản lý, chuyển giữa các bản đồ xa kèm hoạt cảnh; về mặt server là một dạng dịch chuyển có điều kiện và phí | GĐ4 |

**Giai đoạn triển khai: GĐ1** (2 map, collision, camera, parallax, portal, fade, tải asset theo map); GĐ2 (quái trên map); GĐ4 (NPC, NPC dịch chuyển, phương tiện, map theo tộc).

## PHẦN 6. Hệ thống nhân vật

### 6.1 Trạng thái và animation (`AnimId`)

| AnimId | Trạng thái | GĐ |
|---|---|---|
| 0 `IDLE` / 1 `WALK` / 2 `RUN` / 3 `JUMP` / 4 `FALL` | Đứng, đi bộ, chạy, nhảy, rơi — mỗi trạng thái một animation riêng | GĐ1 |
| 5 `ATTACK` / 7 `HURT` / 8 `DIE` / 9 `REVIVE` | Đánh, bị đánh, chết, hồi sinh | GĐ2 |
| 6 `SKILL` | Dùng kỹ năng | GĐ2 (kỹ năng khởi đầu) / GĐ5 (đầy đủ) |

Cờ trạng thái trong `flags`: `FACING_LEFT=1`, `GROUNDED=2`, `LINKDEAD=4`.

### 6.2 Chỉ số

| Chỉ số | Trường | Ý nghĩa | GĐ hiển thị / có logic |
|---|---|---|---|
| HP | `hp`, `hpMax` | Máu | GĐ1 hiển thị (dữ liệu thật từ server); GĐ2 thay đổi do chiến đấu |
| KI | `ki`, `kiMax` | Năng lượng dùng kỹ năng | GĐ1 hiển thị; GĐ2/GĐ5 tiêu hao |
| Sức đánh | `ATK` | Sát thương cơ bản | GĐ1 (chỉ số gốc), GĐ2 |
| Giáp | `DEF` | Giảm sát thương nhận vào | GĐ1 (chỉ số gốc), GĐ2 |
| Chí mạng | `CRIT` | Tỉ lệ đòn chí mạng (%) | GĐ1 (chỉ số gốc), GĐ2 |
| Né tránh | `DODGE` | Tỉ lệ né (%) | GĐ1 (chỉ số gốc), GĐ2 |
| Sức mạnh | `power` (BigInt, gửi dạng chuỗi) | Chỉ số tổng thể để xếp hạng và làm điều kiện; mỗi EXP nhận được cũng cộng vào đây | GĐ1 hiển thị, GĐ2 tăng |
| Tiềm năng | `potential` (BigInt) | Điểm tiêu để tăng HP/KI/ATK/DEF; mỗi EXP nhận được cũng cộng vào đây | GĐ1 hiển thị, GĐ2 phân phối |
| Kinh nghiệm | `exp`, `expToNext` (BigInt) | Tích luỹ để lên cấp theo bảng EXP | GĐ1 hiển thị, GĐ2 tăng |
| Cấp độ | `level` | Tính từ `exp` theo bảng EXP tạm trong `packages/shared/src/config/progression.ts` (D-37: `expThreshold(n) = 50 × n × (n − 1)`, cấp tối đa 100, chốt lại ở GĐ2) | GĐ1 hiển thị, GĐ2 tăng |

Ý nghĩa chi tiết của Sức mạnh/Tiềm năng là giả định, chốt ở GĐ2 ([ASSUMPTIONS.md](ASSUMPTIONS.md)). Vì GĐ1 chưa có chiến đấu, công cụ dev `POST /api/dev/characters/:id/stats` (chỉ bật khi `NODE_ENV=development` và `DEV_TOOLS=true`) đổi HP/KI/EXP phía server, đẩy `player:stats` ngay và ghi audit `dev.stats.set`, để kiểm HUD hiển thị dữ liệu thật (D-16).

### 6.3 Hệ thống

| Hệ thống | Đặc tả | GĐ |
|---|---|---|
| Thông tin nhân vật | Cửa sổ chỉ đọc: tên, tộc, cấp, HP, KI, EXP, Sức mạnh, Tiềm năng, vàng (từ `player:stats`, GĐ1 luôn 0, D-34) và ATK/DEF/CRIT/DODGE gốc của tộc (từ `races.ts`, GĐ1 chưa có trang bị nên chưa đổi) | GĐ1 |
| Tăng cấp, tăng chỉ số | Server cộng EXP, tính cấp theo bảng EXP, đẩy `player:exp` và `player:stats` | GĐ2 |
| Phân phối tiềm năng | Người chơi tiêu `potential` để tăng HP/KI/ATK/DEF; server kiểm đủ điểm, ghi DB | GĐ2 |
| Hồi HP, hồi KI | Hồi theo thời gian khi ngoài trạng thái chiến đấu; Linh Tộc hồi KI +50%; tốc độ hồi chốt trong `character/stats.ts` | GĐ2 |
| Hồi sinh | Chết → `entity:die`; hồi sinh bằng `player:revive` tại spawn an toàn của map | GĐ2 |
| Trạng thái chiến đấu | Bật khi gây hoặc nhận sát thương, tắt sau 5 giây không giao chiến (nháp); khi đang chiến đấu không hồi HP/KI tự nhiên | GĐ2 |

**Giai đoạn triển khai: GĐ1** (5 animation di chuyển, hiển thị chỉ số thật, cửa sổ thông tin chỉ đọc); **GĐ2** (phần còn lại).

## PHẦN 7. Hệ thống chiến đấu

Chiến đấu realtime, mọi kết quả do server tính. Client chỉ gửi ý định (`combat:attack`, `skill:cast`); server trả `combat:hit` (sát thương, chí mạng, trượt), `entity:hp`, `entity:die`.

**Đánh thường (GĐ2):**
- Có animation (`ATTACK`), phạm vi đánh (hộp va chạm trước mặt theo hướng `FACING_LEFT`), thời gian hồi chiêu, tính sát thương trên server, hiệu ứng va chạm (số sát thương bay lên, nháy trắng mục tiêu, dùng pooling — Phần 21).
- Công thức (nháp, chốt ở GĐ2 trong `apps/server/src/modules/combat/`): `damage = max(1, floor(ATK × hệ số đòn − DEF × 0.5))`; chí mạng × 1.5; né tránh → trượt. Dùng RNG phía server, client không bao giờ gửi kết quả sát thương.
- Server dùng vị trí hiện tại của server khi kiểm tầm; bù trễ bằng tua lại vị trí (rewind) chỉ cân nhắc ở GĐ9.

**Kỹ năng (GĐ2: mỗi tộc 1 kỹ năng khởi đầu `HUMAN_COMBO_STRIKE`, `SPIRIT_RUNE_BOLT`, `BLOOD_REND` trong `packages/shared/src/skill/starter-skills.ts`; GĐ5: hệ kỹ năng đầy đủ trong `skill_templates`):**
- Năm nhóm: tấn công, năng lượng, phòng thủ, đặc biệt, diện rộng (bộ nháp theo tộc ở Phần 4.3).
- Mỗi kỹ năng có: ID, tên, cấp độ, sát thương, KI tiêu hao, thời gian hồi chiêu, phạm vi, hiệu ứng, animation — lưu ở `skill_templates`, kỹ năng đã học ở `character_skills`.

```ts
// Nháp, chốt ở GĐ5; tên cột chuẩn của skill_templates nằm ở DATABASE.md
// (để trong packages/shared vì client cần hiển thị tên, hồi chiêu, tầm)
interface SkillTemplate {
  id: string;            // ví dụ 'SPIRIT_RUNE_BOLT'
  race: 'HUMAN' | 'SPIRIT' | 'BLOOD';
  name: string;          // tiếng Việt, hiển thị
  category: 'ATTACK' | 'ENERGY' | 'DEFENSE' | 'SPECIAL' | 'AREA';
  maxLevel: number;
  damageMul: number[];   // hệ số sát thương theo cấp kỹ năng
  kiCost: number[];      // KI tiêu hao theo cấp
  cooldownMs: number[];
  rangePx: number;
  effect: string | null; // mã hiệu ứng: 'BLEED', 'SHIELD', 'HEAL'...
  animKey: string;       // key animation trong atlas
}
```

**Server bắt buộc kiểm trước khi thực hiện:** người chơi có kỹ năng đó không; có đủ KI không; kỹ năng có đang hồi chiêu không; mục tiêu có hợp lệ không (còn sống, cùng instance, không trong vùng `safe` nếu là người chơi); khoảng cách có hợp lệ không. Sai bất kỳ điều kiện nào → từ chối với mã lỗi trong ack, không trừ KI. Client không được tự gửi kết quả sát thương.

PK (đánh người chơi khác) là phần mở rộng của module Combat ở GĐ7 (`pk:mode`, `pk:challenge`).

**Giai đoạn triển khai: GĐ2** (đánh thường + kỹ năng khởi đầu), **GĐ5** (kỹ năng đầy đủ), **GĐ7** (PK).

## PHẦN 8. Hệ thống quái vật

Mỗi quái vật (bảng `monster_templates`) có: ID, tên, cấp độ, HP, sức đánh, phòng thủ, EXP, vàng, bảng rơi vật phẩm, tầm phát hiện, phạm vi tấn công. Vị trí và số lượng quái theo bản đồ ở `map_spawns`; nhiều loại quái trên cùng một bản đồ. Quái hiển thị qua `entity:spawn` với `kind: 'monster'`, nằm trong AOI như người chơi.

AI quái (chạy trên server, trong tick của MapInstance):

```mermaid
stateDiagram-v2
    [*] --> IDLE
    IDLE --> PATROL : hết thời gian chờ
    PATROL --> IDLE : tới điểm tuần tra
    IDLE --> CHASE : phát hiện người chơi
    PATROL --> CHASE : phát hiện người chơi
    CHASE --> ATTACK : mục tiêu trong tầm đánh
    ATTACK --> CHASE : mục tiêu ra khỏi tầm đánh
    CHASE --> RETURN : mất mục tiêu hoặc quá xa điểm gốc
    ATTACK --> RETURN : mục tiêu chết hoặc rời map
    RETURN --> IDLE : về tới điểm gốc
    IDLE --> DEAD : HP về 0
    PATROL --> DEAD : HP về 0
    CHASE --> DEAD : HP về 0
    ATTACK --> DEAD : HP về 0
    DEAD --> RESPAWN : hết thời gian hồi sinh
    RESPAWN --> IDLE : xuất hiện lại tại điểm spawn
```

Ánh xạ yêu cầu gốc: đứng yên = `IDLE`; đi tuần tra = `PATROL`; phát hiện và tiếp cận = `CHASE`; tấn công = `ATTACK`; quay về vị trí ban đầu = `RETURN` (hồi đầy HP khi về tới); chết = `DEAD`; hồi sinh = `RESPAWN`.

Giới hạn hiệu năng (nháp, chốt ở GĐ2): tối đa 60 quái hoạt động mỗi MapInstance; AI ra quyết định mỗi 2 tick (10 Hz), vật lý vẫn mỗi tick; quái ở ô lưới không có người chơi lân cận thì "ngủ" (không chạy AI, chỉ đếm thời gian hồi sinh). EXP, vàng và đồ rơi do server tính và trao (đồ rơi chỉ tồn tại trong RAM tới khi được nhặt — Phần 10).

**Giai đoạn triển khai: GĐ2.**

## PHẦN 9. Hệ thống boss

Boss (bảng `boss_templates`) có: HP lớn, nhiều kỹ năng, animation riêng, phạm vi tấn công, thời gian hồi sinh, phần thưởng, bảng xếp hạng sát thương (`boss_damage_entries`).

| Khả năng | Đặc tả |
|---|---|
| Xuất hiện theo thời gian | Lịch ở `boss_schedules`; server spawn và phát `boss:spawned` |
| Xuất hiện theo sự kiện | Gắn với `game_events` (sự kiện do admin tạo — GĐ8) |
| Xuất hiện ở bản đồ đặc biệt | Map riêng có điều kiện vào (`minLevel` hoặc vật phẩm) |
| Nhiều giai đoạn chiến đấu | Chuyển giai đoạn theo ngưỡng % HP, phát `boss:phase` |
| Tấn công nhiều người chơi | Kỹ năng diện rộng và chọn nhiều mục tiêu trong tầm |
| Bảng xếp hạng sát thương | Cập nhật định kỳ qua `boss:ranking`; lưu khi boss chết vào `boss_kill_logs` |

Phần thưởng do server xác định và chỉ trao cho người chơi hợp lệ: đóng góp ≥ 1% tổng sát thương (nháp) và còn ở cùng instance khi boss chết; trao trong transaction, phát `boss:defeated`.

**Giai đoạn triển khai: GĐ5** (boss theo sự kiện dùng công cụ sự kiện của GĐ8).

## PHẦN 10. Hệ thống vật phẩm và trang bị

Túi đồ dạng lưới (nháp: 40 ô, 8 cột × 5 hàng; mở rộng sau).

| Loại vật phẩm (bản gốc) | Ô trang bị / cách dùng |
|---|---|
| Áo, Quần, Găng, Giày, Trang sức | Ô trang bị tương ứng (`location = EQUIPPED`) |
| Vật phẩm tiêu hao | Dùng trực tiếp (hồi HP/KI có giới hạn và hồi chiêu — không hồi đầy tức thì) |
| Vật phẩm nhiệm vụ | Gắn với nhiệm vụ, không bán, không giao dịch |
| Vật phẩm đặc biệt | Hiệu ứng riêng do server định nghĩa |
| Vật phẩm nâng cấp | Nguyên liệu cho Phần 11 |

Mỗi vật phẩm (bảng `item_templates`) có: Item ID, tên, icon, mô tả, độ hiếm (5 bậc nháp: Thường, Tốt, Hiếm, Sử thi, Huyền thoại), chỉ số, giá trị, loại, điều kiện sử dụng (cấp, tộc). Mỗi vật phẩm người chơi sở hữu là một dòng `item_instances` có UUID riêng. Tên enum chốt ở [DATABASE.md](DATABASE.md).

| Chức năng | Event (đều mang `requestId` uuid để idempotent) |
|---|---|
| Nhặt đồ | `loot:spawn` (S→C), `loot:pickup` |
| Sử dụng / Trang bị / Tháo trang bị | `inv:use`, `inv:equip`, `inv:unequip` |
| Vứt đồ (= huỷ vật phẩm, ghi ledger) | `inv:drop` |
| Bán đồ (bán nhanh cho hệ thống; bán ở cửa hàng NPC là GĐ4) | `inv:sell` |
| Khoá đồ (đồ khoá không bán, vứt, giao dịch được) | `inv:lock` |
| Sắp xếp túi đồ / di chuyển ô | `inv:sort`, `inv:move` |
| Xem thông tin vật phẩm | Tooltip/cửa sổ chi tiết từ `inv:snapshot` và template |

Đồng bộ với server: `inv:snapshot` khi vào game, `inv:changed` sau mỗi thay đổi. **Không để nhân đôi vật phẩm** khi dùng, bán hoặc giao dịch: mỗi thay đổi nhiều dòng trong `prisma.$transaction`; cột `version` để optimistic lock; khoá dòng `SELECT ... FOR UPDATE` theo thứ tự id tăng dần; hàng đợi thao tác tuần tự theo từng nhân vật; `requestId` lưu Redis 5 phút; tiền trừ bằng update có điều kiện; `item_ledger` append-only ghi mọi tạo/xoá/di chuyển; đồ rơi chỉ tạo dòng DB khi nhặt. Chi tiết ở [DATABASE.md](DATABASE.md).

**Giai đoạn triển khai: GĐ3.**

## PHẦN 11. Hệ thống nâng cấp

Nâng cấp trang bị gồm: nguyên liệu, chi phí (vàng), tỷ lệ thành công, cấp nâng cấp (nháp: +1 → +10), hiệu ứng nâng cấp (chỉ số tăng theo cấp, hiệu ứng hình ảnh khi thành công/thất bại), thông báo kết quả. Hậu quả khi thất bại (chỉ mất nguyên liệu và vàng, hay tụt cấp) cấu hình theo từng dòng `upgrade_rules`.

- Luồng: `upgrade:preview` (server trả nguyên liệu, chi phí, tỷ lệ hiện hành) → `upgrade:execute` (kèm `requestId`) → `upgrade:result`.
- Server xử lý trong transaction Serializable (retry tối đa 3 lần khi lỗi serialization), kiểm quyền sở hữu, khoá dòng vật phẩm và nguyên liệu, quay số bằng RNG phía server, ghi `item_ledger` và `currency_ledger` — không mất hay nhân đôi vật phẩm.
- Tỷ lệ và chi phí nằm ở `upgrade_rules`, chỉnh từ Admin Panel (GĐ8) rồi "publish" (`content:reload`); trước GĐ8 chỉnh qua seed.

**Giai đoạn triển khai: GĐ7** (chỉnh tỷ lệ từ admin ở GĐ8).

## PHẦN 12. Hệ thống đệ tử

Mỗi người chơi sở hữu tối đa một đệ tử (bảng `pets`). Đệ tử có: cấp độ, HP, KI, sức đánh, kỹ năng, trang phục, trạng thái. Ngoại hình đệ tử là thiết kế nguyên bản làm ở GĐ5, ghi nguồn ở [ASSETS.md](ASSETS.md).

| Khả năng | Đặc tả |
|---|---|
| Đi theo chủ nhân | Server mô phỏng đệ tử bằng cùng `stepPlayer`, giữ khoảng cách sau lưng chủ |
| Hỗ trợ chiến đấu / tấn công mục tiêu | Lệnh `pet:command` (nháp: `FOLLOW`, `ATTACK`, `ASSIST`, `REST`) |
| Nhận kinh nghiệm, tăng cấp | Server chia EXP theo quy tắc, đẩy `pet:stats` |
| Hành vi AI riêng | Máy trạng thái phía server tương tự quái (Phần 8) |

Đệ tử không được tạo sát thương vượt quy tắc server: sát thương tính bằng cùng công thức combat với chỉ số của chính đệ tử, chịu hồi chiêu và tầm như người chơi; client chỉ hiển thị. Triệu hồi/cất đệ tử: `pet:summon`.

**Giai đoạn triển khai: GĐ5.**

## PHẦN 13. Hệ thống NPC và nhiệm vụ

NPC (bảng `npc_templates`, vị trí ở `npc_placements`) có: vị trí, tên, hình ảnh, hội thoại, chức năng. Tương tác: `npc:interact` → `npc:dialog` → `npc:choose`; server kiểm khoảng cách tới NPC (nháp: ≤ 96 px) trước mọi chức năng.

| Chức năng NPC | Đặc tả | GĐ |
|---|---|---|
| Giao nhiệm vụ | `quest:list`, `quest:accept` | GĐ4 |
| Bán vật phẩm | Cửa hàng `shops`, `shop_items`; `shop:open`, `shop:buy`, `shop:sell` | GĐ4 |
| Đổi vật phẩm | Công thức đổi do server kiểm, trong transaction | GĐ4 |
| Dịch chuyển | Như portal (Phần 5.4) | GĐ4 |
| Nâng cấp | Mở giao diện Phần 11 | GĐ7 |
| Hướng dẫn người mới | Chuỗi nhiệm vụ tân thủ dạy di chuyển, đánh quái, dùng túi đồ | GĐ4 |

Loại nhiệm vụ: chính tuyến, phụ, hằng ngày (reset 00:00 giờ Việt Nam, UTC+7 — nháp), thu thập, đánh quái, boss (GĐ5). Mỗi nhiệm vụ (bảng `quest_templates`, tiến độ ở `character_quests`) có: điều kiện nhận, mục tiêu, tiến độ (server cập nhật, đẩy `quest:progress`), phần thưởng (server trao trong transaction khi `quest:complete`), trạng thái hoàn thành; người chơi có thể huỷ (`quest:abandon`).

**Giai đoạn triển khai: GĐ4** (nhiệm vụ boss GĐ5, NPC nâng cấp GĐ7).

## PHẦN 14. Multiplayer realtime

Đây là một trong những hệ thống quan trọng nhất: nhiều người chơi cùng tham gia một bản đồ, server là nguồn dữ liệu chính xác duy nhất cho trạng thái game.

| Tính năng | Cách làm | GĐ |
|---|---|---|
| Hiển thị người chơi khác | `entity:spawn` / `entity:despawn` theo AOI | GĐ1 |
| Đồng bộ di chuyển | `move:input` → server mô phỏng → `world:snapshot` 20 Hz | GĐ1 |
| Đồng bộ animation | `anim` trong snapshot (`IDLE`/`WALK`/`RUN`/`JUMP`/`FALL`) | GĐ1 |
| Hiển thị tên, cấp | Nameplate trên đầu; đổi qua `entity:update` | GĐ1 |
| Chat bản đồ | `chat:send` kênh `map`, gửi cả instance | GĐ1 |
| Đồng bộ chiến đấu, hiển thị sát thương | `combat:hit`, `entity:hp` | GĐ2 |
| Chat thế giới, chat riêng | `chat:send` kênh `world`, `private` (Redis pub/sub khi nhiều instance) | GĐ6 |
| Tổ đội, bang hội | Phần 16 | GĐ6 |
| PK, giao dịch | Phần 7, Phần 15 | GĐ7 |

Kiến trúc multiplayer (chi tiết ở [PROTOCOL.md](PROTOCOL.md) và [ARCHITECTURE.md](ARCHITECTURE.md)):
- **Socket.IO:** namespace `/game`, path `/socket.io`, ưu tiên transport `websocket`; `auth` là hàm trả `{ token, characterId, protocolVersion: 1, clientVersion }` để mỗi lần reconnect lấy access token mới. Lỗi handshake: `AUTH_INVALID`, `AUTH_EXPIRED`, `CHARACTER_NOT_FOUND`, `ACCOUNT_BANNED`, `MAINTENANCE`, `PROTOCOL_MISMATCH`, `SERVER_FULL`, `RATE_LIMITED` (D-28), `INTERNAL` (Redis/PostgreSQL lỗi, fail-closed).
- **Quản lý kết nối:** giới hạn 10 lần kết nối/phút/tài khoản và 60 lần/phút/IP (D-28); idle 30 phút không có `move:input` nào với `buttons ≠ 0` và không chat → `kicked` lý do `IDLE_TIMEOUT` ([PROTOCOL.md](PROTOCOL.md) mục 5.15).
- **Quản lý session:** mỗi tài khoản chỉ một socket game và một nhân vật online (presence Redis `presence:acc:{accountId}`); đăng nhập nơi thứ hai đá phiên cũ bằng `kicked` `{ reason: 'LOGGED_IN_ELSEWHERE', message }` (D-10). Phiên bị thu hồi (đăng xuất, đặt lại mật khẩu, ban) thì socket bị kick ngay; access token hết hạn tự nhiên thì socket vẫn sống (D-10, D-30).
- **Room theo bản đồ:** `map:{mapId}:{instanceNo}`; vào map thì xếp vào instance đầu tiên chưa đầy (`MAP_INSTANCE_CAPACITY` = 50); đầy hết thì tạo instance mới, nhưng mỗi map tối đa `MAX_INSTANCES_PER_MAP` = 10 khu. Đủ 10 khu mà khu nào cũng đầy thì không bao giờ cho vượt sức chứa: handshake trả `SERVER_FULL`; qua portal thì bị đẩy lùi ra sát ngoài portal (`vx = 0`) + `system:notice` mức `warning` tối đa 1 lần mỗi `PORTAL_COOLDOWN_MS`. Trong `PORTAL_COOLDOWN_MS` sau mỗi `map:enter`, chạm portal không làm gì; respawn (rơi khỏi đáy map) giữ nguyên khu (D-38). Đổi khu thủ công (`zone:switch`) ở GĐ6.
- **Đồng bộ trạng thái định kỳ:** snapshot mỗi tick, delta + keyframe 1 lần/giây (D-09); `player:stats` khi vào map và khi thay đổi.
- **Interpolation ở client:** 100 ms cho thực thể khác; prediction + reconciliation cho nhân vật mình (Phần 2.4); tiêu chí mượt D-01.
- **Kiểm tra dữ liệu ở server:** zod, 1 KB, token bucket 30 input/giây (D-35), vi phạm có cấu trúc, 10 vi phạm/10 giây → `kicked` `PROTOCOL_VIOLATION` (D-08); event lỗi chuẩn S→C `error { code, message }`; khi chưa ở trong map (chưa nhận `map:ready` cho `map:enter` gần nhất: trước `map:ready` đầu tiên của kết nối, đang `LOADING`, hoặc server đã tự kích hoạt sau `MAP_READY_TIMEOUT_MS` mà chưa nhận `map:ready` (`readyReceived = false`, D-36); định nghĩa đầy đủ ở [PROTOCOL.md](PROTOCOL.md) mục 3.4): `move:input` bị bỏ lặng lẽ, không tính vi phạm, không gửi `error`; event game khác (ví dụ `chat:send`) bị bỏ, trả `NOT_IN_GAME` (ack `{ ok: false, code: 'NOT_IN_GAME' }` hoặc `error`) và tính vi phạm; `time:ping`, `map:ready` luôn được nhận; client ngừng gửi `move:input` và `chat:send` từ lúc nhận `map:enter` tới khi `map:ready` được ack `{ ok: true }` và xoá bộ đệm dự đoán khi bắt đầu chuyển map (D-29).
- **Tự động reconnect và xử lý mất kết nối:** mất kết nối → thực thể chuyển `LINKDEAD`, ở lại trong map với input trung tính (rơi xuống nếu đang trên không rồi đứng yên, D-35), giữ 10 giây (`RECONNECT_GRACE_MS=10000`, D-10); client hiện lớp phủ `reconnect-overlay` và tự kết nối lại. Ngắt chủ động (`client namespace disconnect` khi đăng xuất hoặc `pagehide`) thì lưu và gỡ thực thể ngay (D-26).
- **Khôi phục trạng thái người chơi:** kết nối lại trong thời gian grace → gắn socket mới vào thực thể cũ, `session:welcome` với `resumed: true`, spawn lại AOI; hết grace → lưu DB, xoá thực thể và presence. Server restart: tắt bình thường lệch ≤ 1 tile, sập lệch ≤ quãng đường của 1 chu kỳ lưu 10 giây (D-02).
- **Không broadcast toàn bộ:** chỉ gửi dữ liệu trong phạm vi bản đồ và AOI (vào tầm khi |dx| ≤ 1000 và |dy| ≤ 700, ra tầm khi |dx| > 1200 hoặc |dy| > 900); chat bản đồ gửi cả instance. Snapshot và spawn chỉ chứa trường công khai: `eid` runtime, tên, tộc, cấp, ngoại hình, vị trí, anim, flags — không email, accountId hay characterId của người khác (D-32).
- **Chat bản đồ:** 1–200 ký tự sau trim, tối đa 5 tin/10 giây mỗi nhân vật (bộ đếm gắn với `PlayerEntity`, không đặt lại khi reconnect/resume, [PROTOCOL.md](PROTOCOL.md) mục 5.5), lọc ký tự điều khiển, không lưu lịch sử ở GĐ1, client render text thuần (escape HTML) (D-11).
- **Kiểm thử "2 trình duyệt":** 2 trình duyệt, 2 profile, hoặc `localhost` và `127.0.0.1`; dev cho phép CORS cả hai origin (D-06).

**Giai đoạn triển khai: GĐ1** (nền tảng multiplayer + chat bản đồ); GĐ2 (đồng bộ chiến đấu); GĐ6 (chat đầy đủ, tổ đội, bang hội, đổi khu); GĐ7 (PK, giao dịch); GĐ9 (nhiều game server, sharding theo map).

## PHẦN 15. Hệ thống giao dịch

Người chơi có thể: mời giao dịch (`trade:request`), chấp nhận (`trade:respond`), thêm vật phẩm và thêm tiền tệ (`trade:offer`), xác nhận (`trade:confirm`), huỷ (`trade:cancel`); server đẩy `trade:state` và `trade:completed`.

```mermaid
stateDiagram-v2
    [*] --> REQUESTED
    REQUESTED --> OPEN : bên nhận đồng ý
    REQUESTED --> CANCELLED : từ chối hoặc hết hạn
    OPEN --> LOCKED : cả hai bấm khoá
    OPEN --> CANCELLED : huỷ hoặc rời xa
    LOCKED --> CONFIRMED : cả hai xác nhận
    LOCKED --> CANCELLED : một bên huỷ
    CONFIRMED --> COMPLETED : transaction thành công
    CONFIRMED --> CANCELLED : kiểm tra lại thất bại
    COMPLETED --> [*]
    CANCELLED --> [*]
```

Yêu cầu:
- Hai bên phải xác nhận; mọi thay đổi đề nghị ở trạng thái `OPEN` xoá cờ khoá của cả hai bên.
- Khoá giao dịch trong thời gian xác nhận: ở `LOCKED` server từ chối mọi `trade:offer`; vật phẩm đang nằm trong giao dịch không dùng, bán, vứt được.
- Kiểm tra lại vật phẩm trước khi hoàn tất: quyền sở hữu, số lượng, `version`, khoá đồ (`inv:lock`), đủ ô trống, đủ tiền.
- Dùng database transaction Serializable, khoá dòng `FOR UPDATE` theo id tăng dần, retry tối đa 3 lần.
- Nhật ký giao dịch: `trade_logs`, `trade_log_items` + `item_ledger`, `currency_ledger`.
- Chống nhân đôi vật phẩm (Phần 10) và chống sửa dữ liệu từ client: server giữ bản đề nghị chuẩn, client chỉ gửi id vật phẩm và số lượng, mọi trạng thái do server phát.
- Điều kiện (nháp): hai bên cùng instance, cách nhau ≤ 200 px, không ai đang chiến đấu; phiên giao dịch hết hạn sau 120 giây không thao tác.

**Giai đoạn triển khai: GĐ7.**

## PHẦN 16. Hệ thống tổ đội và bang hội

**Tổ đội** (chỉ tồn tại trong RAM/Redis, không lưu DB): mời thành viên (`party:invite`, `party:accept`), rời tổ đội (`party:leave`), trưởng nhóm mời ra (`party:kick`), phân chia EXP theo quy tắc, hiển thị thành viên và theo dõi HP thành viên (`party:state`). Nháp: tối đa 5 người; EXP từ quái chia cho thành viên còn sống trong cùng instance và trong AOI của quái, chia theo tỉ lệ cấp.

**Bang hội** (bảng `guilds`, `guild_members`, `guild_logs`): tạo bang (`guild:create`, tốn vàng), tham gia (`guild:invite`, `guild:join`), rời bang (`guild:leave`), cấp bậc (`guild:rank`; nháp 4 bậc: Bang chủ, Phó bang, Trưởng lão, Thành viên), quản lý thành viên (`guild:members`), chat bang (`guild:chat`, kênh `guild`), sự kiện bang hội (dùng `game_events`, công cụ tạo sự kiện ở GĐ8). Mọi thay đổi thành viên/cấp bậc ghi `guild_logs`.

Bạn bè (`friend:*`, bảng `friendships`) làm cùng giai đoạn để có cửa sổ Bạn bè (Phần 17).

**Giai đoạn triển khai: GĐ6** (sự kiện bang hội cần công cụ sự kiện của GĐ8).

## PHẦN 17. Giao diện game

Phong cách 2D MMORPG cổ điển; UI React chồng lên canvas Phaser, giao tiếp qua event bus có kiểu `apps/client/src/game/bridge/game-events.ts`. Phần tử nào chưa có logic thì **không hiển thị** (D-07).

| # | Thành phần màn chơi (bản gốc) | Xuất hiện từ | Đặc tả | `data-testid` |
|---|---|---|---|---|
| 1 | Khu vực bản đồ ở giữa | GĐ1 | Canvas Phaser toàn màn hình, zoom theo Phần 5.3 | — |
| 2 | Nhân vật ở trung tâm camera | GĐ1 | Camera follow; ở mép map camera dừng theo bounds | — |
| 3 | Thanh HP | GĐ1 | `hp/hpMax` từ `player:stats` | `hud-hp-bar` |
| 4 | Thanh KI | GĐ1 | `ki/kiMax` từ `player:stats` | `hud-ki-bar` |
| 5 | Thanh EXP | GĐ1 | `exp`, `expToNext` (BigInt dạng chuỗi) và `level`; công thức thanh ở [PROTOCOL.md](PROTOCOL.md) mục 5.13 | `hud-exp-bar` |
| 6 | Thanh kỹ năng | GĐ2 (1 ô kỹ năng khởi đầu), GĐ5 (đầy đủ) | Chỉ chứa kỹ năng có logic thật | — |
| 7 | Nút đánh thường | GĐ2 | Gửi `combat:attack` | — |
| 8 | Nút sử dụng kỹ năng | GĐ2 (1 nút), GĐ5 (đủ) | Gửi `skill:cast` | — |
| 9 | Nút túi đồ | GĐ3 | Mở cửa sổ Túi đồ | — |
| 10 | Nút nhân vật | GĐ1 | Mở cửa sổ Thông tin nhân vật (chỉ đọc) | `hud-btn-character` |
| 11 | Nút nhiệm vụ | GĐ4 | Mở cửa sổ Nhiệm vụ | — |
| 12 | Nút bản đồ | GĐ1 | Mở Bản đồ thế giới (2 map, vị trí hiện tại) | `hud-btn-world-map` |
| 13 | Khung chat | GĐ1 | Chat bản đồ, thu gọn được (mặc định thu gọn, xem nhanh 3 dòng mới; [ASSUMPTIONS.md](ASSUMPTIONS.md) A-307, A-309) | `chat`, `chat-toggle`, `chat-unread`, `chat-peek`, `chat-peek-line`, `chat-log`, `chat-line` (`chat-line-from`, `chat-line-text`), `chat-input`, `chat-counter`, `chat-send`, `chat-notice` |
| 14 | Thông báo hệ thống | GĐ1 | Toast từ `system:notice` và tin kênh `system` | `system-notice` |
| 15 | Mini-map | GĐ1 | Vị trí mình + người khác trong AOI + portal | `hud-minimap` |

Phần tử HUD bổ sung ở GĐ1: tên + cấp nhân vật; tên map + khu (instance); ping (`hud-ping`, đo bằng `time:ping`/`time:pong`); nút Cài đặt (`hud-btn-settings`); lớp phủ mất kết nối (`reconnect-overlay`).

`data-testid` của HUD ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-235): gốc `hud`; vùng `hud-top-left` gồm `hud-name`, `hud-level`, `hud-hp-bar`, `hud-ki-bar`, `hud-exp-bar`; vùng `hud-top-right` gồm `hud-minimap` (điểm `hud-minimap-self`, `hud-minimap-player`, `hud-minimap-portal`, mỗi điểm có `data-world-x`/`data-world-y`), `hud-map-name`, `hud-instance`, `hud-ping` và hàng nút (desktop: `hud-btn-character`, `hud-btn-world-map`, `hud-btn-settings`; chế độ cảm ứng: `btn-fullscreen`). Thanh HP/KI có `role="progressbar"`, `aria-valuenow`/`aria-valuemax`, `data-value`, `data-max`; thanh EXP có thêm `data-level` và `data-ratio` (6 chữ số thập phân) để so khớp tuyệt đối với `player:stats` (NT1-33). Cửa sổ Thông tin nhân vật `character-info-window` (+ `-close`) có các dòng `character-info-name|race|level|hp|ki|exp|power|potential|gold|atk|def|crit|dodge`, mỗi dòng có `data-value` là giá trị gốc (A-266). Bản đồ thế giới `world-map-window` (+ `-close`) có một `world-map-node` cho mỗi map; nút của map hiện tại có `aria-current="location"` và chứa `world-map-current`. Toast `system-notice` có `role="status"` và `data-kind`. Màn Game: `game-screen`, `game-host`, `game-loading`, khung lỗi `game-error` (`game-error-message`, `game-reload`, `game-retry`, `game-back`); thông báo khi rời màn Game về Chọn nhân vật: `char-select-notice` (A-222). Từ M4 (A-315): cửa sổ Cài đặt `settings-window` (+ `-close`) gồm `settings-music-volume` (+ `-value`), `settings-sfx-volume` (+ `-value`), `settings-show-names`, `settings-control-mode` (`-auto`, `-pc`, `-mobile`), `settings-to-character-select`, `settings-logout`, `settings-error`; lớp phủ mất kết nối `reconnect-overlay` (`data-state`, `data-cause`, `data-attempt`) gồm `reconnect-overlay-message` và `reconnect-retry`; hộp thoại bị ngắt `kicked-dialog` (`data-reason`) gồm `kicked-dialog-close`, `kicked-dialog-message`, `kicked-dialog-back`, `kicked-dialog-reenter` (A-312).

| Cửa sổ | Xuất hiện từ | Nội dung |
|---|---|---|
| Thông tin nhân vật | GĐ1 (chỉ đọc); GĐ2 phân phối tiềm năng | Phần 6.3 |
| Bản đồ | GĐ1 | Bản đồ thế giới, vị trí hiện tại |
| Cài đặt | GĐ1 | Hai thanh âm lượng riêng (D-45): nhạc (`settings-music-volume`) và hiệu ứng (`settings-sfx-volume`); hiện tên, chế độ điều khiển (auto/PC/mobile), về chọn nhân vật ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-310, [DECISIONS.md](DECISIONS.md) D-50), đăng xuất |
| Túi đồ | GĐ3 | Lưới vật phẩm, ô trang bị |
| Nhiệm vụ, Cửa hàng | GĐ4 | Phần 13 |
| Kỹ năng | GĐ5 | Kỹ năng đã học, cấp, hồi chiêu |
| Đệ tử | GĐ5 | Phần 12 |
| Bạn bè, Bang hội, Tổ đội | GĐ6 | Phần 16 |

Âm thanh GĐ1 (D-45) sinh bằng code (Web Audio, đăng ký ở [ASSETS.md](ASSETS.md) AS-009, AS-010): mỗi map một nhạc nền theo property `music` (`bgm_village`, `bgm_meadow`), tiếng nhảy `sfx_jump` và tiếng bấm nút `sfx_ui_click`. Mọi âm thanh, cả nhạc nền lẫn hiệu ứng, chỉ phát sau thao tác đầu tiên của người chơi (chính sách autoplay của trình duyệt). Cài đặt có **hai** thanh âm lượng riêng: nhạc (`settings-music-volume`, gain của nhạc nền) và hiệu ứng (`settings-sfx-volume`, gain của tiếng nhảy và tiếng bấm nút). Cả hai phải có tác dụng thật (D-07): kéo thanh nào thì kênh đó đổi ngay; mỗi giá trị lưu `localStorage` (đọc/ghi bọc try/catch) và giữ sau khi tải lại trang.

Bố cục (không che khuất khu vực chơi): góc trên trái là thanh HP/KI/EXP + tên/cấp; góc trên phải là mini-map, tên map/khu, ping và hàng nút menu; góc dưới trái là khung chat thu gọn được; toast ở giữa phía trên. Vùng 60% giữa màn hình không đặt phần tử cố định; ở 1280×720 HUD (khi chat thu gọn) chiếm không quá 15% diện tích màn hình. Trên mobile, cụm nút cảm ứng nằm ở hai góc dưới (Phần 18).

**Giai đoạn triển khai: GĐ1** (HUD và cửa sổ GĐ1 như bảng); các nút và cửa sổ khác xuất hiện đúng giai đoạn có logic.

## PHẦN 18. Điều khiển PC và mobile

Có chế độ điều khiển tương ứng với thiết bị: tự nhận thiết bị cảm ứng bằng media query `pointer: coarse`; người chơi đổi được trong Cài đặt (auto/PC/mobile).

| Phím (PC) | Hành động | GĐ |
|---|---|---|
| A/D hoặc ←/→ | Di chuyển (bit `LEFT=1`, `RIGHT=2`) | GĐ1 |
| Space (hoặc W/↑) | Nhảy (`JUMP=4`) | GĐ1 |
| Shift (giữ) | Đi bộ (`WALK=8`) | GĐ1 |
| Enter | Mở ô chat / gửi tin; khi đang gõ chat, phím không điều khiển nhân vật; focus đang ở một nút thì Enter chỉ bấm nút đó ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-308) | GĐ1 |
| Esc | Đóng cửa sổ đang mở, rồi menu cảm ứng, rồi thu gọn khung chat; trong ô chat thì bỏ focus và thu gọn (A-308) | GĐ1 |
| C / M / O | Thông tin nhân vật / Bản đồ / Cài đặt | GĐ1 |
| J | Đánh thường (`ATTACK=64` đang dự trữ) | GĐ2 |
| K | Kỹ năng khởi đầu | GĐ2 |
| L | Kỹ năng | GĐ5 |
| I / Q | Túi đồ / Nhiệm vụ | GĐ3 / GĐ4 |
| Phím tắt các cửa sổ còn lại | Chốt cùng giai đoạn của cửa sổ đó | GĐ5–GĐ6 |

Hỗ trợ chuột: từ GĐ1 mọi nút, cửa sổ và ô chat dùng được bằng chuột; chọn mục tiêu bằng chuột từ GĐ2. Bit `UP=16`, `DOWN=32` dự trữ.

| Mobile | Đặc tả | GĐ | `data-testid` |
|---|---|---|---|
| Joystick ảo bên trái | Joystick động, đế (`joystick-base`) và núm (`joystick-knob`) xuất hiện tại điểm chạm trong nửa trái màn hình, dưới dải HUD trên; chỉ dùng độ lệch ngang so với bán kính 56 CSS px: dưới 15 % đứng yên, 15–50 % đi bộ (`WALK`), từ 50 % chạy; kéo ra ngoài vùng vẫn điều khiển tới khi nhả ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-227) | GĐ1 | `joystick` |
| Nút nhảy | Góc dưới phải, 72×72, cách mép 16 px cộng vùng an toàn; giữ là giữ `JUMP`; chạm nhanh vẫn nhảy (A-230); không phát tiếng bấm nút | GĐ1 | `btn-jump` |
| Nút mở giao diện | Nút menu 48×48 ngay trên nút nhảy, mở `touch-menu` chứa đúng `hud-btn-character`, `hud-btn-world-map`, `hud-btn-settings` (cùng id với bản desktop, một hàng) | GĐ1 | `btn-menu` |
| Nút chat | Nút tròn 48×48 bên trái `btn-jump`, cùng đáy, không nằm trong nửa joystick; chạm mở khung chat và focus ô nhập để bàn phím ảo hiện; xem nhanh và khung mở rộng neo dưới góc trên trái HUD, xem nhanh không bắt chạm; gửi xong giữ ô nhập và bàn phím ảo để gửi tiếp; chạm joystick hoặc `btn-jump` lúc đang gõ thì kết thúc gõ (bỏ focus ô nhập, hạ bàn phím ảo) và chính lần chạm đó điều khiển nhân vật; khung chat vẫn mở, giữ chữ đang soạn (QA-P1-15) ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-309) | GĐ1 | `chat-toggle` |
| Nút đánh, các nút kỹ năng | Bên phải, quanh nút nhảy | GĐ2 (nút đánh + 1 nút kỹ năng khởi đầu) / GĐ5 (đủ nút kỹ năng) | — |
| Màn hình ngang | Màn hình dọc → lớp phủ "Xoay ngang thiết bị" và tạm dừng điều khiển | GĐ1 | `rotate-device-overlay` |
| Nhiều kích thước màn hình | Zoom theo chiều cao viewport; hỗ trợ safe-area (tai thỏ); nút toàn màn hình, chỉ hiện ở chế độ cảm ứng và khi `document.fullscreenEnabled` là `true` (Safari trên iPhone không hỗ trợ; không có nút giả, D-07, A-92) | GĐ1 | `btn-fullscreen` |
| Không phụ thuộc hover | Mọi thông tin hiển thị bằng chạm/bấm, không có tooltip chỉ hiện khi hover | GĐ1 | — |
| Không để trình duyệt chiếm thao tác | `touch-action: none`; chặn pinch-zoom, double-tap zoom, kéo trang, menu chuột phải. Cụ thể: `touch-action: none` trên gốc màn Game; `overscroll-behavior: none`, `user-select: none`, `-webkit-touch-callout: none` trên html/body khi màn Game mở; chặn `gesturestart`, `dblclick`, `contextmenu`, `touchmove` nhiều ngón (A-263) | GĐ1 | — |
| Kích thước nút | Tối thiểu 48×48 CSS px | GĐ1 | — |

Bố cục cảm ứng ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-226): góc dưới trái là vùng joystick (nửa trái màn hình, từ dưới dải HUD trên). Góc dưới phải là `btn-jump` 72×72, cách mép 16 px cộng vùng an toàn; `btn-menu` 48×48 nằm ngay trên nó; `touch-menu` mở thành một hàng phía trên `btn-menu`, căn phải (A-264). `btn-fullscreen` 48×48 nằm ở hàng nút góc trên phải. Hàng nút desktop không hiện ở chế độ cảm ứng. Mọi nút tối thiểu 48×48 CSS px; ở 740×360 không phần tử nào chồng nhau. Lớp phủ `rotate-device-overlay` chỉ hiện ở chế độ cảm ứng khi màn hình dọc (A-228).

Phím đọc theo `KeyboardEvent.code` (không phụ thuộc bố cục phím, bộ gõ); phím kèm Ctrl/Meta/Alt bị bỏ qua; Space và mũi tên không cuộn trang; mất focus, ẩn tab hoặc mở cửa sổ thì nhả mọi phím; cửa sổ Thông tin nhân vật, Bản đồ hoặc Cài đặt đang mở, hoặc đang gõ trong ô chat, thì phím di chuyển bị khoá ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-224, A-308).

Trình duyệt hỗ trợ: Chrome/Edge/Firefox 2 bản mới nhất, Chrome Android, Safari iOS 16+.

**Giai đoạn triển khai: GĐ1** (phím và điều khiển cảm ứng cho di chuyển, nhảy, chat, cửa sổ GĐ1); các phím/nút chiến đấu theo GĐ2, GĐ3, GĐ4, GĐ5.

## PHẦN 19. Admin Panel

Trang quản trị riêng `apps/admin` (`@dw/admin`, React + Vite), gọi API admin của server; chỉ tài khoản có role phù hợp mới truy cập; tài khoản `PLAYER` nhận 403 ở mọi API admin.

| Chức năng | `MODERATOR` | `GM` | `ADMIN` |
|---|---|---|---|
| Quản lý tài khoản | Xem | Xem | Sửa |
| Quản lý nhân vật | Xem | Sửa | Sửa |
| Quản lý bản đồ (điều kiện vào, đặt quái/NPC; hình học map vẫn ở file Tiled trong git) | — | Sửa | Sửa |
| Quản lý quái vật, boss, NPC, vật phẩm, nhiệm vụ, kỹ năng | — | Sửa bản nháp | Sửa + publish (`content:reload`) |
| Quản lý sự kiện (`game_events`) | — | Sửa | Sửa |
| Quản lý máy chủ (bảo trì có đếm ngược, `admin:broadcast`, `admin:kick`) | — | — | Có |
| Xem người chơi online (`online:chars`) | Có | Có | Có |
| Xem nhật ký hoạt động (`audit_logs`, báo cáo chat `chat_reports`) | Báo cáo chat | Có | Có |
| Khoá tài khoản vi phạm (`account_bans`) | Khoá tạm | Khoá tạm | Khoá tạm và vĩnh viễn |

Mọi thao tác admin ghi `audit_logs`. Trước GĐ8: bảo trì bật bằng `MAINTENANCE_MODE=true` (cần restart server), thông báo nằm trong bảng `announcements` có seed; không có CLI bảo trì (D-14, D-31).

**Giai đoạn triển khai: GĐ8** (GĐ1 chỉ có bảo trì bằng env và thông báo seed).

## PHẦN 20. Lưu trữ và bảo mật

| Dữ liệu cần lưu | Bảng (chi tiết ở [DATABASE.md](DATABASE.md)) | GĐ |
|---|---|---|
| Tài khoản | `accounts`, `auth_sessions`, `password_reset_tokens` | GĐ1 |
| Nhân vật, chỉ số, EXP | `characters` (giá trị lớn dùng BigInt) | GĐ1 |
| Vật phẩm, trang bị | `item_templates`, `item_instances`, `item_ledger` | GĐ3 |
| Tiền tệ | `characters.gold` (BigInt), `gems` (Int), `currency_ledger` | GĐ1 (vàng hiển thị, D-34), GĐ3 (ledger) |
| Kỹ năng | `skill_templates`, `character_skills` | GĐ5 |
| Nhiệm vụ | `quest_templates`, `character_quests` | GĐ4 |
| Giao dịch | `trade_logs`, `trade_log_items` | GĐ7 |
| Bang hội | `guilds`, `guild_members`, `guild_logs` | GĐ6 |
| Nhật ký | `audit_logs` (GĐ1), `boss_kill_logs` (GĐ5), log JSON `nestjs-pino` | GĐ1 |

| Yêu cầu | Cách đáp ứng |
|---|---|
| Database transaction | `prisma.$transaction`; Serializable cho giao dịch và nâng cấp, retry tối đa 3 lần (GĐ3+) |
| Backup dữ liệu | Dev: `pnpm db:backup` (pg_dump), có từ GĐ3 ([ROADMAP.md](ROADMAP.md) NT3-10). Production: pg_dump hằng ngày giữ 14 bản + WAL archiving/PITR, thử khôi phục hằng tháng; log audit giữ 180 ngày, ledger giữ vĩnh viễn |
| Migration | Prisma Migrate (`pnpm db:migrate`, `pnpm db:reset`); ràng buộc CHECK viết bằng SQL thô trong migration |
| Phân quyền | Role `PLAYER`, `MODERATOR`, `GM`, `ADMIN`; guard JWT + guard role ở `apps/server/src/common/` |
| Rate limiting | REST và kết nối socket (handshake): cửa sổ trượt trên Redis `rl:{scope}:{key}` (D-13, D-28). Event socket (`move:input`, `chat:send`, `time:ping`, `map:ready`): bộ đếm trong RAM của server game (token bucket hoặc vòng đệm), không gọi Redis mỗi message; `move:input` theo D-35. Mọi ngưỡng cấu hình bằng env (D-17); bảng đầy đủ ở [PROTOCOL.md](PROTOCOL.md) mục 9 |
| Validate input | zod schema dùng chung (`ZodValidationPipe` cho REST, validate mọi event socket) (D-08) |
| Chống spam | Chat 5 tin/10 giây (D-11); 10 vi phạm/10 giây → kick (D-08); idle 30 phút → `IDLE_TIMEOUT` |
| Chống replay request | `seq` tăng dần cho `move:input`; refresh token xoay vòng, dùng lại ở mọi thế hệ → thu hồi cả họ (D-12, D-43); token đặt lại mật khẩu dùng một lần (D-13); `requestId` idempotency `idem:{requestId}` 5 phút (GĐ3+) |
| Kiểm tra quyền sở hữu vật phẩm | Mọi thao tác kiểm `ownerCharacterId` trong transaction có khoá dòng; hàng đợi thao tác tuần tự theo nhân vật (GĐ3+) |
| Ghi log hoạt động quan trọng | `audit_logs`: đăng nhập thành công/thất bại, xoá nhân vật, kick vi phạm, `dev.stats.set`, thao tác admin |
| Không để bí mật ở frontend | Client chỉ có biến `VITE_*` công khai; access token chỉ trong RAM; refresh token trong cookie httpOnly `dw_rt` (`SameSite=Strict`, `Path=/api/auth`, `Secure` ở production); `.env` không commit; ở production thiếu `JWT_ACCESS_SECRET` hoặc `REFRESH_TOKEN_SECRET` thì server từ chối khởi động (D-03, D-17) |

Bổ sung: `helmet`; CORS theo danh sách `CORS_ORIGINS`; endpoint dùng cookie kiểm header `Origin`; thu hồi sớm access token bằng `auth:revoked:sid:{sid}`; công cụ dev (`/api/dev/*`) trả 404 khi không phải `NODE_ENV=development` + `DEV_TOOLS=true` (D-16, D-19).

**Giai đoạn triển khai: GĐ1** (nền tảng lưu trữ và bảo mật); mỗi giai đoạn sau bổ sung bảng và kiểm tra của mình.

## PHẦN 21. Hiệu năng

| Mục tiêu (bản gốc) | Chỉ tiêu / cách làm | GĐ |
|---|---|---|
| Chạy ổn định trên PC phổ thông | FPS ≥ 55 trên desktop (D-01, D-05) | GĐ1 |
| Hỗ trợ điện thoại cấu hình trung bình | ≥ 30 fps trên điện thoại tầm trung (ví dụ Android 4 GB RAM, Chrome mới) với 30 người chơi trong tầm nhìn | GĐ1 (kiểm thiết bị thật ở GĐ9) |
| Tối ưu sprite và texture | `pixelArt: true`, texture placeholder sinh một lần rồi cache theo key; tải và giải phóng theo map | GĐ1 |
| Sử dụng asset atlas | GĐ1 đăng ký placeholder đúng key của atlas thật; atlas thật thay vào sau mà không đổi code gameplay | GĐ1 → GĐ2+ |
| Hạn chế object không cần thiết | Client chỉ giữ thực thể trong AOI; despawn thì huỷ hoặc trả về pool | GĐ1 |
| Pooling | `entity-registry.ts` tái sử dụng `player-view` (sprite + nameplate); từ GĐ2 pool cho số sát thương và hiệu ứng va chạm | GĐ1, GĐ2 |
| Tối ưu mạng | Snapshot mảng gọn, chỉ thực thể đã đổi + keyframe 1 giây, làm tròn số; ≤ 20 KB/s xuống mỗi client khi 20 người trong AOI (D-05); ≤ 3 KB/s lên (đề xuất của đội dev, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-34) | GĐ1 |
| Giới hạn tần suất gửi dữ liệu | `move:input` 20/s (server nhận trung bình tối đa 30/s, token bucket sức chứa 60, D-35), chat 5/10 s, `time:ping` mỗi 2 s, `map:ready` 2/s (D-08, D-11) | GĐ1 |
| Tối ưu số lượng entity mỗi bản đồ | `MAP_INSTANCE_CAPACITY=50` người mỗi khu; AOI; giới hạn quái hoạt động mỗi instance (Phần 8) | GĐ1, GĐ2 |
| Tải và giải phóng tài nguyên | `map-asset-manifest.ts` (Phần 5.3) | GĐ1 |
| Server | Tick 20 ± 1 Hz, thời gian tick p99 ≤ 25 ms với 20 bot trên 1 map (D-05); autosave bất đồng bộ, rải đều, không tick nào > 50 ms vì ghi DB | GĐ1 |
| Quan sát | `GET /health`; metrics dev (tần số tick, p50/p95/p99, số socket, room, thực thể, byte gửi) ghi log mỗi 10 giây và `GET /api/dev/metrics` (D-19); `window.__DW_DEBUG__` ở client dev (D-18) | GĐ1 |
| Tải lớn | 200 bot / 4 instance, nhiều game server | GĐ9 |

Không đánh đổi tính chính xác để lấy hiệu năng: không bỏ validate, không tin dữ liệu client, không giảm tick dưới 20 Hz; tối ưu bằng AOI, delta, pooling và chia instance.

**Giai đoạn triển khai: GĐ1** (chỉ tiêu D-05), **GĐ9** (tối ưu, tải lớn, thiết bị thật).

## PHẦN 22. Kiến trúc mã nguồn

Code tổ chức theo module; frontend chia module tương ứng; không viết mọi logic trong một file; không tạo file lớn chứa nhiều hệ thống không liên quan; dùng type và interface TypeScript rõ ràng. Chi tiết ở [ARCHITECTURE.md](ARCHITECTURE.md).

| Module (bản gốc) | Server `apps/server/src/modules/` | Client `apps/client/src/` | GĐ |
|---|---|---|---|
| AuthModule | `auth/` (+ `account/`) | `features/auth/`, `net/api-client.ts` | GĐ1 |
| CharacterModule | `character/` | `features/character/` | GĐ1 |
| WorldModule | `world/` (MapInstance, GameLoopService, AOI) | `game/scenes/world-scene.ts`, `features/world-map/` | GĐ1 |
| MapModule | `map/` (đọc/parse/validate Tiled, portal) | `game/assets/map-asset-manifest.ts`, `game/scenes/transition-scene.ts` | GĐ1 |
| MovementModule | `movement/` (hàng đợi input, ngân sách di chuyển) | `game/systems/` (input, prediction, interpolation, camera, parallax), `input/` | GĐ1 |
| ChatModule | `chat/` | `features/chat/` | GĐ1 (bản đồ), GĐ6 (đầy đủ) |
| CombatModule | `combat/` | `features/combat/` + hiển thị trong `game/` | GĐ2 (PK ở GĐ7) |
| MonsterModule | `monster/` | `game/entities/` | GĐ2 |
| ItemModule, InventoryModule, EquipmentModule | `item/`, `inventory/`, `equipment/` | `features/inventory/` | GĐ3 |
| NPCModule, QuestModule | `npc/`, `quest/` | `features/npc/`, `features/quest/` | GĐ4 |
| SkillModule, PetModule, BossModule | `skill/`, `pet/`, `boss/` | `features/skill/`, `features/pet/` | GĐ5 |
| PartyModule, GuildModule | `party/`, `guild/` | `features/party/`, `features/guild/` | GĐ6 |
| TradeModule, UpgradeModule | `trade/`, `upgrade/` | `features/trade/`, `features/upgrade/` | GĐ7 |
| AdminModule | `admin/` | ứng dụng riêng `apps/admin` | GĐ8 |

Module hỗ trợ của GĐ1 (không có trong danh sách gốc): `session` (gateway, presence, reconnect), `server-status` (bảo trì + thông báo), `audit`, `health`, `dev-tools` (chỉ đăng ký khi `NODE_ENV=development` và `DEV_TOOLS=true`: `POST /api/dev/characters/:id/stats`, `GET /api/dev/metrics` — D-16, D-19); hạ tầng `infra/{config,prisma,redis,mail,logger}`; `common/` (guard JWT, guard role, `ZodValidationPipe`, rate limit Redis, exception filter). Client: `app/`, `net/` (`api-client.ts`, `game-socket.ts`, `clock-sync.ts`), `state/` (zustand stores), `i18n/vi.ts`; thư mục `game/` không import React.

Quy ước code: TS `strict` + `noUncheckedIndexedAccess` + `exactOptionalPropertyTypes`; file kebab-case (`movement.service.ts`); class/type PascalCase; hằng UPPER_SNAKE_CASE; mỗi file một trách nhiệm, mục tiêu ≤ 300 dòng, giới hạn cứng 400 dòng (trừ file dữ liệu/sinh tự động); không dùng `any` (dùng `unknown` + zod); identifier tiếng Anh, chuỗi UI tiếng Việt qua `i18n/vi.ts`; Conventional Commits (`feat(server): ...`); test unit `*.spec.ts` đặt cạnh code, integration `test/*.int-spec.ts`; `.gitattributes` `* text=auto eol=lf`, bắt buộc LF cho `*.sh` và file init đưa vào container (D-24).

**Giai đoạn triển khai: GĐ1** (khung monorepo + module GĐ1); mỗi module sau tạo đúng giai đoạn ở cột GĐ.

## PHẦN 23. Tiêu chuẩn hoàn thành (Definition of Done)

Một tính năng chỉ được coi là hoàn thành khi đạt **đủ 8 tiêu chí** dưới đây. Không được tự nhận hoàn thành khi mới có giao diện.

| # | Tiêu chí | Cách chứng minh |
|---|---|---|
| 1 | Có giao diện | Màn hình/cửa sổ thật, chuỗi trong `i18n/vi.ts`, phần tử quan trọng có `data-testid` (D-18) |
| 2 | Có logic hoạt động | Logic chạy trên server (server authoritative); logic thuần có unit test |
| 3 | Có kết nối backend nếu cần | Event/endpoint đúng [PROTOCOL.md](PROTOCOL.md), payload validate bằng zod |
| 4 | Có lưu dữ liệu nếu cần | Migration Prisma; dữ liệu còn sau khi restart server (D-02) |
| 5 | Có kiểm tra lỗi | Ack `{ ok: false, code }`, event `error { code, message }`, UI báo lỗi tiếng Việt, không lộ thông tin nhạy cảm |
| 6 | Có xử lý mất kết nối | Hành vi đúng khi mất mạng giữa chừng: reconnect trong grace, khôi phục trạng thái (D-10) |
| 7 | Có test | Unit (`pnpm test:unit`) và integration/e2e (`pnpm test:e2e`) xanh (D-04); case `[R]` liên quan của QA đạt |
| 8 | Có thể chơi thử thực tế | Chạy theo D-03, D-33, thử bằng 2 trình duyệt (D-06), có hướng dẫn trong README/`CLAUDE.md` |

Điều kiện kèm theo: không có phần tử của tính năng chưa có logic (D-07); `pnpm typecheck` và `pnpm lint` sạch; quét bản quyền theo [LEGAL.md](LEGAL.md) không có kết quả; asset mới đã ghi ở [ASSETS.md](ASSETS.md) (D-25); tài liệu liên quan (PROTOCOL, DATABASE, ASSUMPTIONS) đã cập nhật; không phá vỡ chức năng đã hoàn thành (chạy lại bộ hồi quy `[R]`); đạt tiêu chí nghiệm thu đo được của giai đoạn trong [ROADMAP.md](ROADMAP.md) (D-01, D-02, D-05).

**Giai đoạn triển khai: áp dụng cho mọi giai đoạn từ GĐ1.**

## PHẦN 24. Quy trình phát triển

Không triển khai tất cả cùng một lúc. GĐ0 hoàn thành 7 bước chuẩn bị của bản gốc **dưới dạng tài liệu**:

| Bước (bản gốc) | Kết quả GĐ0 |
|---|---|
| 1. Phân tích toàn bộ yêu cầu | File này + [ASSUMPTIONS.md](ASSUMPTIONS.md) |
| 2. Thiết kế kiến trúc | [ARCHITECTURE.md](ARCHITECTURE.md) |
| 3. Tạo cấu trúc dự án | Cây thư mục dự kiến trong [ARCHITECTURE.md](ARCHITECTURE.md) và `CLAUDE.md`; thư mục và file thật tạo ở đầu GĐ1 |
| 4. Thiết kế database | [DATABASE.md](DATABASE.md) |
| 5. Thiết kế giao thức multiplayer | [PROTOCOL.md](PROTOCOL.md) |
| 6. Tạo tài liệu kỹ thuật | Toàn bộ `docs/` gồm cả [DECISIONS.md](DECISIONS.md), [LEGAL.md](LEGAL.md), [ASSETS.md](ASSETS.md) |
| 7. Tạo danh sách nhiệm vụ phát triển | [ROADMAP.md](ROADMAP.md) |

```mermaid
flowchart LR
    G0["GĐ0<br/>Tài liệu"] --> G1["GĐ1<br/>Nền móng, auth,<br/>nhân vật, world,<br/>di chuyển multiplayer"]
    G1 --> G2["GĐ2<br/>Chiến đấu, quái,<br/>EXP, cấp, tiềm năng,<br/>hồi HP/KI, hồi sinh"]
    G2 --> G3["GĐ3<br/>Vật phẩm, túi đồ,<br/>trang bị, nhặt/rơi đồ"]
    G3 --> G4["GĐ4<br/>NPC, nhiệm vụ, cửa hàng,<br/>tân thủ, map theo tộc"]
    G4 --> G5["GĐ5<br/>Kỹ năng, đệ tử,<br/>boss, Huyết Nộ"]
    G5 --> G6["GĐ6<br/>Chat đầy đủ, tổ đội,<br/>bang hội, bạn bè, đổi khu"]
    G6 --> G7["GĐ7<br/>Giao dịch, PK,<br/>nâng cấp trang bị"]
    G7 --> G8["GĐ8<br/>Admin Panel,<br/>nội dung, sự kiện"]
    G8 --> G9["GĐ9<br/>Tối ưu, hardening,<br/>scale nhiều instance"]
```

GĐ0 không viết code, không tạo `package.json` hay cấu hình. GĐ9 gồm cả nâng major dependencies và chuẩn bị vận hành.

Mỗi giai đoạn phải: có code thực tế; chạy được; kiểm tra được; có hướng dẫn sử dụng; có test; không phá vỡ chức năng đã hoàn thành (QA chạy lại bộ `[R]`). Phạm vi, ngoài phạm vi và tiêu chí nghiệm thu đo được của từng giai đoạn ở [ROADMAP.md](ROADMAP.md). Yêu cầu chưa rõ → đưa ra giả định hợp lý và ghi vào [ASSUMPTIONS.md](ASSUMPTIONS.md) thay vì tạo hệ thống mâu thuẫn; quyết định mới chỉ trưởng dự án thêm vào [DECISIONS.md](DECISIONS.md).

**Giai đoạn triển khai: GĐ0 → GĐ9.**

---

## Quy trình bắt đầu

1. **Đọc tài liệu theo thứ tự:** [DECISIONS.md](DECISIONS.md) → [LEGAL.md](LEGAL.md) → file này → [ARCHITECTURE.md](ARCHITECTURE.md) → [PROTOCOL.md](PROTOCOL.md) → [DATABASE.md](DATABASE.md) → [ROADMAP.md](ROADMAP.md) → [ASSUMPTIONS.md](ASSUMPTIONS.md) → [ASSETS.md](ASSETS.md) → [qa/TEST_PLAN.md](qa/TEST_PLAN.md) (chỉ đọc).
2. **Kết thúc GĐ0:** trưởng dự án duyệt bộ tài liệu, kể cả các sửa theo báo cáo QA GĐ0 (D-39..D-43); `CLAUDE.md` đã có ở gốc repo và do session chính cập nhật. Chưa có quyết định duyệt thì không viết code. *(Đã xong: trưởng dự án giao danh sách sửa theo báo cáo QA GĐ0 kèm lệnh bắt đầu GĐ1 ngay sau commit sửa lỗi; QA kiểm lại bản sửa song song.)*
3. **Mở đầu GĐ1 — dựng khung:** `pnpm-workspace.yaml` gồm `apps/*`, `packages/*`, `qa` (D-21); `package.json` gốc với `packageManager` pnpm 9.15 và `engines` Node >= 22.12; `tsconfig.base.json` strict; `eslint.config.js`, `.prettierrc`; `docker-compose.yml` (postgres, redis, mailpit, volume có tên, init script tạo DB `dragonworld_test`); `apps/server/.env.example`; script quét bản quyền trong bước lint theo [LEGAL.md](LEGAL.md) mục 5.
4. **Thứ tự xây dựng GĐ1** (task chi tiết và tiêu chí ở [ROADMAP.md](ROADMAP.md)): (a) `@dw/shared` — hằng số, `stepPlayer`, collision grid, parse/validate map, schema giao thức, `races.ts`, luật tên, kèm unit test; (b) server hạ tầng + auth + nhân vật + bảo trì/thông báo + health; (c) client màn Boot/Login/CharacterSelect; (d) world: MapInstance, game loop 20 Hz, movement, AOI, portal, session/presence/reconnect; (e) client game: scene, prediction/reconciliation, interpolation, camera, parallax, tải asset theo map; (f) chat bản đồ, HUD, công cụ dev (D-16, D-18, D-19); (g) điều khiển mobile; (h) `pnpm seed:bots` (tài khoản `bot001`…, số lượng `SEED_BOT_COUNT`, mật khẩu từ `SEED_BOT_PASSWORD` — D-20), `tools/load-bot`, đo theo D-05.
5. **Lệnh khởi động chuẩn (D-03, D-33):** `docker compose up -d` → `pnpm install` → `pnpm bootstrap` → `pnpm dev` (server :3000, client :5173). Test (D-04): `pnpm test:unit` (không cần Docker), `pnpm test:e2e` (cần Docker), `pnpm test` chạy cả hai.
6. **Kết thúc mỗi giai đoạn:** mọi tính năng đạt Definition of Done (Phần 23); đạt tiêu chí nghiệm thu trong [ROADMAP.md](ROADMAP.md); QA xác nhận theo [qa/TEST_PLAN.md](qa/TEST_PLAN.md); cập nhật file này nếu giá trị "nháp" đã được chốt.
