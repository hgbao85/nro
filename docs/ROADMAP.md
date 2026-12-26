# DRAGON WORLD — Lộ trình phát triển (ROADMAP)

| Thuộc tính | Giá trị |
|---|---|
| Phiên bản | 1.0 |
| Ngày | 2026-11-27 |
| Trạng thái | GĐ0 (tài liệu) đã hoàn tất và sửa theo báo cáo QA GĐ0; trưởng dự án đã cho bắt đầu GĐ1 ngay sau commit sửa lỗi |
| Căn cứ | Yêu cầu GĐ0 của trưởng dự án (đã đưa vào [MASTER_SPEC.md](MASTER_SPEC.md) và các tài liệu liên quan); quyết định D-01..D-52 trong [DECISIONS.md](DECISIONS.md) |
| Liên quan | [MASTER_SPEC.md](MASTER_SPEC.md) · [ARCHITECTURE.md](ARCHITECTURE.md) · [DATABASE.md](DATABASE.md) · [PROTOCOL.md](PROTOCOL.md) · [ASSUMPTIONS.md](ASSUMPTIONS.md) · [ASSETS.md](ASSETS.md) · [LEGAL.md](LEGAL.md) · kế hoạch kiểm thử của QA [qa/TEST_PLAN.md](qa/TEST_PLAN.md) (chỉ đọc) |

Quy ước đọc:
- "GĐn" là Giai đoạn n. `D-xx` là quyết định đã chốt của trưởng dự án; `A-xx` là giả định ở [ASSUMPTIONS.md](ASSUMPTIONS.md). Khi file này mâu thuẫn với [DECISIONS.md](DECISIONS.md) thì DECISIONS.md đúng.
- **Không có ngày lịch.** Kích thước chỉ là tương đối: nhiệm vụ S < M < L; giai đoạn S < M < L < XL (GĐ1 là mốc so sánh, cỡ XL).
- Tiêu chí nghiệm thu GĐ1 đã chốt theo D-01..D-57. Con số trong tiêu chí GĐ2–GĐ9 là **đề xuất của đội dev**: được chốt hoặc sửa ở bước "Lập kế hoạch" của chính giai đoạn đó; nếu trưởng dự án đổi thì ghi thành `D-xx` mới.
- Mã tiêu chí: `NT<n>-<số>` (nghiệm thu GĐ n), `NTC-<số>` (tiêu chí chung cho mọi GĐ từ GĐ2). Mã nhiệm vụ GĐ1: `P1-<số>`. Mã rủi ro: `R<n>-<số>`.

---

## 1. Nguyên tắc

### 1.1 Phát triển theo lát cắt dọc (vertical slice)

- Mỗi giai đoạn giao một lát cắt **chạy được từ đầu tới cuối**: `packages/shared` (hằng số, zod schema, logic thuần) → `apps/server` (module NestJS, migration Prisma, Redis) → `apps/client` (UI React + Phaser) → test → hướng dẫn. Không làm "toàn bộ backend trước, frontend sau".
- Trong một giai đoạn cũng chia lát: mỗi mốc nội bộ (ví dụ M1..M5 của GĐ1, mục 5) kết thúc ở trạng thái chạy được và demo được.
- Một tính năng chỉ xuất hiện trên UI khi đã có logic server thật: **không hiển thị bất kỳ phần tử nào của tính năng chưa có logic, kể cả dạng disabled hay "sắp ra mắt"** (D-07).
- Server authoritative: client chỉ gửi ý định (input có `seq`, yêu cầu thao tác); mọi kết quả (vị trí, HP, KI, EXP, vàng, sát thương, vật phẩm) do server tính ([ARCHITECTURE.md](ARCHITECTURE.md), [PROTOCOL.md](PROTOCOL.md)).

### 1.2 Năm điều kiện bắt buộc của mỗi giai đoạn (MASTER_SPEC Phần 24)

| Điều kiện | Cách đáp ứng, đo được |
|---|---|
| Chạy được | Trên clone sạch Windows 11, đúng 4 lệnh `docker compose up -d` → `pnpm install` → `pnpm bootstrap` → `pnpm dev` (D-03, D-33); không bước thủ công nào khác |
| Kiểm tra được | `pnpm typecheck`, `pnpm lint` (kèm quét bản quyền), `pnpm build`, `pnpm test` (= `test:unit` + `test:e2e`, D-04) đều sạch; số đo hiệu năng đọc được từ metrics dev (D-19) |
| Có hướng dẫn sử dụng | `README.md` có mục "Hướng dẫn chạy GĐn" (cài đặt, chơi thử PC/mobile, thử 2 trình duyệt theo D-06, chạy test, bot tải, xử lý sự cố) |
| Có test | Mỗi tiêu chí nghiệm thu `NTn-xx` có ít nhất một test tự động hoặc một bước demo có bằng chứng (mục 6) |
| Không phá vỡ chức năng đã hoàn thành | Test của mọi GĐ trước vẫn chạy và xanh (không xoá, không `skip`); QA chạy lại bộ `[R]`; migration chỉ thêm (forward-only), dữ liệu GĐ trước vẫn dùng được; đổi giao thức phá vỡ tương thích thì tăng `PROTOCOL_VERSION` |

### 1.3 Định nghĩa Hoàn thành (Definition of Done — Phần 23)

Một tính năng chỉ "xong" khi đạt đủ 8 tiêu chí (chi tiết cách chứng minh ở [MASTER_SPEC.md](MASTER_SPEC.md) Phần 23):

| # | Tiêu chí | Bằng chứng trong báo cáo giai đoạn |
|---|---|---|
| 1 | Có giao diện | Ảnh chụp màn hình/cửa sổ; chuỗi trong `apps/client/src/i18n/vi.ts`; `data-testid` cho phần tử quan trọng (D-18) |
| 2 | Có logic hoạt động | Logic nằm ở server (module tương ứng); logic thuần có unit test |
| 3 | Có kết nối backend nếu cần | Event/endpoint có trong [PROTOCOL.md](PROTOCOL.md), payload validate bằng zod (D-08) |
| 4 | Có lưu dữ liệu nếu cần | Migration Prisma; dữ liệu còn sau restart (D-02) |
| 5 | Có kiểm tra lỗi | Ack `{ ok: false, code }`, event `error { code, message }`, UI báo lỗi tiếng Việt |
| 6 | Có xử lý mất kết nối | Hành vi khi mất mạng giữa thao tác được mô tả và test (reconnect trong grace, D-10) |
| 7 | Có test | Unit + integration/e2e xanh (D-04) |
| 8 | Có thể chơi thử thực tế | Có trong kịch bản demo và README; thử bằng 2 trình duyệt (D-06) |

Điều kiện kèm theo cho mọi giai đoạn: D-07 (không phần tử giả); quét bản quyền theo [LEGAL.md](LEGAL.md) sạch (D-22); tên package `@dw/*`, không dùng chữ viết tắt trùng tên thư mục repo trong code, DB hay chữ hiển thị (D-23); asset mới ghi ở [ASSETS.md](ASSETS.md) (D-25); không file nguồn nào vượt 400 dòng (mục tiêu ≤ 300), không `any`; tài liệu (PROTOCOL, DATABASE, ARCHITECTURE, ASSUMPTIONS) cập nhật cùng commit với code đổi hằng số/event/bảng.

### 1.4 Quy trình mỗi giai đoạn

```mermaid
flowchart LR
    S1["Bước 1<br/>Lập kế hoạch"] --> S2["Bước 2<br/>Triển khai"]
    S2 --> S3["Bước 3<br/>Kiểm thử"]
    S3 --> S4["Bước 4<br/>Demo"]
    S4 --> S5["Bước 5<br/>Trưởng dự án review"]
    S5 -->|Duyệt| S6["Bước 6<br/>Commit cục bộ"]
    S5 -->|Yêu cầu sửa| S2
    S6 --> S7["DỪNG<br/>chờ lệnh bắt đầu GĐ kế tiếp"]
```

| Bước | Việc phải làm | Đầu ra |
|---|---|---|
| 1. Lập kế hoạch | Chi tiết hoá danh sách nhiệm vụ của GĐ (như mục 4 cho GĐ1), chốt con số tiêu chí nghiệm thu, liệt kê migration/event mới | Mục GĐn trong file này được cập nhật; câu hỏi mở gửi trưởng dự án; trưởng dự án duyệt kế hoạch |
| 2. Triển khai | Làm theo mốc nội bộ; mỗi mốc chạy được; cập nhật tài liệu cùng lúc với code | Code + test + tài liệu |
| 3. Kiểm thử | `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm test` 3 lần liên tiếp, coverage, kịch bản tải; tự đối chiếu từng `NTn-xx` | Kết quả lệnh, số đo |
| 4. Demo | Chạy kịch bản demo của GĐ (GĐ1: mục 5.6) trên clone sạch | Bằng chứng: log, ảnh, số đo |
| 5. Review | Gửi báo cáo nghiệm thu (mục 6); QA kiểm độc lập theo [qa/TEST_PLAN.md](qa/TEST_PLAN.md) khi trưởng dự án giao; sửa theo yêu cầu | Báo cáo `docs/reports/PHASE-<n>-DEV-REPORT.md` |
| 6. Commit cục bộ | Chỉ khi trưởng dự án đồng ý; Conventional Commits (`feat(server): ...`); không push; không có thay đổi trong `qa/`, `docs/qa/` (D-21); không có `.env` hay secret | Commit trên máy, mã commit ghi vào báo cáo |

**Quy tắc dừng:** kết thúc bước 5 (hoặc bước 6 khi được duyệt), đội dev **dừng hẳn**: không bắt đầu nhiệm vụ nào của giai đoạn kế tiếp, không "làm trước một chút", kể cả tài liệu. Chỉ tiếp tục khi trưởng dự án duyệt bằng văn bản. Nếu QA cần mã commit cố định để kiểm (TEST_PLAN mục 2.3), đội dev chỉ tạo commit ứng viên khi trưởng dự án yêu cầu.

### 1.5 Quy tắc xuyên suốt

- **Bản quyền:** game nguyên bản; quy tắc và danh sách từ cấm chỉ nằm ở [LEGAL.md](LEGAL.md) (D-22). Từ GĐ1, `pnpm lint` chạy script quét bản quyền đọc danh sách từ LEGAL.md và bỏ qua đúng file đó.
- **Asset:** GĐ1 dùng placeholder sinh bằng code; asset ngoài chỉ dùng khi giấy phép thuộc [ASSETS.md](ASSETS.md) mục 1.1, hoặc thuộc mục 1.2 và được trưởng dự án duyệt từng trường hợp; nguồn và giấy phép chỉ ghi ở [ASSETS.md](ASSETS.md) (D-25); file này không lặp lại bảng đăng ký.
- **QA:** `qa/` và `docs/qa/` thuộc QA; đội dev chỉ thêm `qa` vào `pnpm-workspace.yaml` (D-21).
- **Cấu hình:** mọi thông số vận hành đọc từ env có mặc định dev (D-17); hằng số vật lý và tick nằm trong `@dw/shared`, không cấu hình bằng env.
- **Phiên bản ghim:** Node 22 LTS, pnpm 9.15, TypeScript 5.8, React 19, Vite 6, Phaser 3.90, NestJS 11, Socket.IO 4.8, Prisma 6, PostgreSQL 16, Redis 7, zod 3, Vitest 3, Playwright 1, ESLint 9, Prettier 3; nâng major chỉ ở GĐ9 (A-27).
- **Script đa nền tảng:** script `pnpm` viết bằng Node, chạy được trong PowerShell 5.1, cmd và Git Bash; không dùng `rm -rf`, `cp`, `VAR=x cmd` trong `package.json` (A-61).
- **Migration:** không sửa migration đã áp dụng; seed idempotent (chạy lại không nhân đôi dữ liệu).

---

## 2. Tổng quan giai đoạn

### 2.1 Bảng giai đoạn

| GĐ | Tên | Mục tiêu | Module chính (Phần 22) | Phụ thuộc | Cỡ |
|---|---|---|---|---|---|
| GĐ0 | Tài liệu | Phân tích yêu cầu, kiến trúc, DB, giao thức, lộ trình, giả định, bản quyền, asset | `docs/*`, bản nháp `CLAUDE.md`, `.gitignore`, `.gitattributes` | — | M |
| GĐ1 | Nền móng + tài khoản + nhân vật + thế giới + di chuyển multiplayer | Đăng ký/đăng nhập, tạo nhân vật 3 tộc, chạy nhảy trên 2 map Tiled, thấy nhau và chat bản đồ, server authoritative, đo được độ mượt và tải | AuthModule (+ `account`), CharacterModule, WorldModule, MapModule, MovementModule, ChatModule (bản đồ); hỗ trợ `session`, `server-status`, `audit`, `health`, `dev-tools` | GĐ0 | XL |
| GĐ2 | Chiến đấu cơ bản + quái | Đánh thường, kỹ năng khởi đầu mỗi tộc, quái có AI, EXP/cấp/tiềm năng, hồi HP/KI, chết/hồi sinh | CombatModule, MonsterModule | GĐ1 | L |
| GĐ3 | Vật phẩm, túi đồ, trang bị | Inventory lưới, trang bị đổi chỉ số, quái rơi đồ, tiền tệ có ledger, không thể nhân đôi vật phẩm | ItemModule, InventoryModule, EquipmentModule | GĐ2 | L |
| GĐ4 | NPC, nhiệm vụ, cửa hàng | NPC có hội thoại và chức năng, nhiệm vụ 5 loại, cửa hàng, đổi vật phẩm, NPC dịch chuyển, phương tiện, map theo tộc, hướng dẫn tân thủ | NPCModule (gồm cửa hàng), QuestModule | GĐ2, GĐ3 | L |
| GĐ5 | Kỹ năng, đệ tử, boss, Huyết Nộ | Hệ kỹ năng đầy đủ 5 nhóm, đệ tử có AI, boss nhiều giai đoạn có xếp hạng sát thương, biến hình Huyết Tộc | SkillModule, PetModule, BossModule | GĐ3, GĐ4 | XL |
| GĐ6 | Chat đầy đủ, tổ đội, bang hội, bạn bè, đổi khu | Chat thế giới/riêng/tổ đội/bang, tổ đội chia EXP, bang hội có cấp bậc, bạn bè, đổi khu thủ công | ChatModule (đầy đủ), PartyModule, GuildModule, `friend` | GĐ2 | L |
| GĐ7 | Giao dịch, PK, nâng cấp | Giao dịch hai bên an toàn, PK có luật vùng, nâng cấp trang bị trong transaction | TradeModule, UpgradeModule, CombatModule (PK) | GĐ2, GĐ3, GĐ4 | L |
| GĐ8 | Admin Panel + nội dung + sự kiện | Trang quản trị riêng, phân quyền, quản lý nội dung và máy chủ, sự kiện | AdminModule, `apps/admin` (`@dw/admin`) | GĐ5, GĐ6, GĐ7 | L |
| GĐ9 | Tối ưu + hardening + scale + vận hành | Nhiều game server theo map, tải 200 bot, thiết bị thật, nâng major dependencies, backup/giám sát production | Toàn hệ thống | GĐ8 | XL |

**Nghiệm thu GĐ0** (chỉ tài liệu, không có code): (1) có đủ các file ở cột Module chính của dòng GĐ0, [MASTER_SPEC.md](MASTER_SPEC.md) giữ đủ Phần 1–24; (2) quét bản quyền theo đúng cách so khớp ở [LEGAL.md](LEGAL.md) mục 2 và 5 cho 0 kết quả ngoài LEGAL.md; (3) mọi liên kết tương đối và mọi tham chiếu mục/Phần/mã (`D-xx`, `A-xx`, `AR-xx`, `Q-xx`, `P1-xx`, `NT1-xx`, `AS-xxx`) trỏ tới chỗ có thật; (4) repo chưa có code, `package.json` hay lockfile; (5) trưởng dự án duyệt bộ tài liệu.

### 2.2 Sơ đồ phụ thuộc

Thứ tự **thực hiện** là tuần tự GĐ1 → GĐ9, mỗi lần một giai đoạn (mục 1.4). Mũi tên dưới đây là **phụ thuộc kỹ thuật**: dùng để biết thay đổi ở một giai đoạn ảnh hưởng tới giai đoạn nào khi chạy hồi quy.

```mermaid
flowchart LR
    GD0["GĐ0<br/>Tài liệu"] --> GD1["GĐ1<br/>Nền móng, auth, nhân vật,<br/>world, multiplayer"]
    GD1 --> GD2["GĐ2<br/>Chiến đấu + quái"]
    GD2 --> GD3["GĐ3<br/>Vật phẩm + trang bị"]
    GD2 --> GD4["GĐ4<br/>NPC + nhiệm vụ + cửa hàng"]
    GD3 --> GD4
    GD3 --> GD5["GĐ5<br/>Kỹ năng + đệ tử + boss"]
    GD4 --> GD5
    GD2 --> GD6["GĐ6<br/>Chat đầy đủ + tổ đội + bang"]
    GD2 --> GD7["GĐ7<br/>Giao dịch + PK + nâng cấp"]
    GD3 --> GD7
    GD4 --> GD7
    GD5 --> GD8["GĐ8<br/>Admin Panel + sự kiện"]
    GD6 --> GD8
    GD7 --> GD8
    GD8 --> GD9["GĐ9<br/>Tối ưu, hardening, scale"]
```

### 2.3 Phân bổ yêu cầu MASTER_SPEC (Phần 1–24) vào giai đoạn

| Phần | Yêu cầu | Giai đoạn |
|---|---|---|
| 1 | Mục tiêu cốt lõi | Pixel art 2D, side-scrolling, di chuyển tự do, multiplayer realtime, tài khoản và lưu trữ lâu dài, PC + điện thoại: GĐ1; quái và chiến đấu realtime: GĐ2; 3 chủng tộc: GĐ1 (chọn, chỉ số gốc), GĐ2/GĐ5 (lối đánh); nâng cấp sức mạnh: GĐ2 (cấp, tiềm năng), GĐ7 (nâng cấp trang bị); trang bị, vật phẩm: GĐ3; kỹ năng: GĐ2 (khởi đầu), GĐ5 (đầy đủ); NPC, nhiệm vụ: GĐ4; boss: GĐ5; bản đồ: GĐ1, mở rộng GĐ4–GĐ5; giao dịch, PK: GĐ7; tổ đội, bang hội: GĐ6; không nút giả: mọi GĐ (D-07) |
| 2 | Công nghệ (React, TS, Phaser 3, Vite, Canvas, CSS, Node, NestJS, Socket.IO, REST, PostgreSQL, Prisma, Redis, server authoritative) | GĐ1; tách API/game server: GĐ9 |
| 3 | Màn đăng nhập: logo, hình nền, đăng nhập, đăng ký, quên mật khẩu, ghi nhớ, thông báo bảo trì, thông báo sự kiện, điều khoản; PC + mobile; hash mật khẩu; giới hạn đăng nhập sai | GĐ1 |
| 4 | Tạo nhân vật: 3 tộc, giới tính, ngoại hình, màu da, kiểu tóc, trang phục, chỉ số khởi đầu, đặt tên, xem trước, tạo, chọn, nhiều nhân vật theo giới hạn | GĐ1 (giới tính chỉ là ngoại hình, D-40); bộ kỹ năng và phong cách chiến đấu riêng: GĐ2 (kỹ năng khởi đầu), GĐ5 (đầy đủ) |
| 5 | Thế giới: background, tilemap, địa hình, mặt đất, nền trước/sau, cây, nhà, điểm xuất hiện, cổng, vùng an toàn/chiến đấu, camera follow + bounds, collision, gravity, parallax, animation, tải tài nguyên theo map, cấu hình JSON, kiểm điều kiện vào map, hiệu ứng chuyển cảnh | GĐ1; quái trên map: GĐ2; NPC trên map, NPC dịch chuyển, phương tiện di chuyển: GĐ4 |
| 6 | Trạng thái nhân vật và chỉ số | Idle/Run/Walk/Jump/Fall: GĐ1; Attack/Hurt/Die/Revive: GĐ2; Skill: GĐ2 (khởi đầu), GĐ5. Chỉ số HP, KI, sức đánh, giáp, chí mạng, né, sức mạnh, tiềm năng, EXP, cấp: lưu và hiển thị từ GĐ1, có tác dụng từ GĐ2. Tăng cấp, tăng chỉ số, phân phối tiềm năng, hồi HP/KI, hồi sinh, trạng thái chiến đấu: GĐ2. Thông tin nhân vật: GĐ1 (chỉ đọc), GĐ2 (phân phối tiềm năng) |
| 7 | Chiến đấu | Đánh thường (animation, phạm vi, hồi chiêu, sát thương, hiệu ứng va chạm) và cấm client gửi sát thương: GĐ2; kỹ năng 5 nhóm, 9 thuộc tính, 5 kiểm tra phía server: GĐ5 |
| 8 | Quái vật | Thuộc tính, AI 7 trạng thái (`IDLE`, `PATROL`, `CHASE`, `ATTACK`, `RETURN`, `DEAD`, `RESPAWN`) bao phủ 8 hành vi của Phần 8, nhiều loại trên một map, giới hạn quái hoạt động: GĐ2; bảng rơi vật phẩm: GĐ3 |
| 9 | Boss | HP lớn, nhiều kỹ năng, animation riêng, phạm vi, hồi sinh, phần thưởng, xếp hạng sát thương, theo giờ, ở map đặc biệt, nhiều giai đoạn, đánh nhiều người: GĐ5; xuất hiện theo sự kiện do admin tạo: GĐ8 |
| 10 | Vật phẩm và trang bị | Inventory lưới, 9 loại, 9 thuộc tính, nhặt/dùng/trang bị/tháo/vứt/bán/khoá/sắp xếp/xem thông tin, đồng bộ server, chống nhân đôi: GĐ3; chống nhân đôi khi giao dịch: GĐ7 |
| 11 | Nâng cấp trang bị trong transaction | GĐ7; chỉnh tỉ lệ và chi phí từ admin: GĐ8 (trước đó chỉnh qua seed) |
| 12 | Đệ tử | GĐ5 |
| 13 | NPC và nhiệm vụ | NPC (vị trí, tên, hình, hội thoại, chức năng); giao nhiệm vụ, bán vật phẩm, đổi vật phẩm, dịch chuyển, hướng dẫn người mới; nhiệm vụ chính tuyến, phụ, hằng ngày, thu thập, đánh quái: GĐ4; nhiệm vụ boss: GĐ5; NPC nâng cấp: GĐ7 |
| 14 | Multiplayer realtime | Hiển thị người khác, đồng bộ di chuyển + animation, tên, cấp, chat bản đồ, quản lý kết nối/session/room, đồng bộ định kỳ, interpolation, kiểm tra dữ liệu, tự reconnect, mất kết nối, khôi phục trạng thái, AOI: GĐ1; đồng bộ chiến đấu, hiển thị sát thương: GĐ2; chat thế giới, chat riêng, tổ đội, bang hội: GĐ6; PK, giao dịch: GĐ7 |
| 15 | Giao dịch | GĐ7 |
| 16 | Tổ đội và bang hội | Tổ đội, bang hội, chat bang: GĐ6; sự kiện bang hội: GĐ8 (dùng `game_events`) |
| 17 | Giao diện game | Vùng bản đồ, nhân vật giữa camera, thanh HP/KI/EXP, khung chat, thông báo hệ thống, mini-map, nút bản đồ, nút nhân vật: GĐ1; nút đánh thường, thanh kỹ năng (ô kỹ năng khởi đầu): GĐ2; nút túi đồ: GĐ3; nút nhiệm vụ: GĐ4; thanh kỹ năng đầy đủ, nút kỹ năng: GĐ5. Cửa sổ thông tin nhân vật, bản đồ, cài đặt: GĐ1; túi đồ: GĐ3; nhiệm vụ, cửa hàng: GĐ4; kỹ năng, đệ tử: GĐ5; bạn bè, bang hội, tổ đội: GĐ6 |
| 18 | Điều khiển PC và mobile | PC: A/D, ←/→, Space, Shift, Enter, Esc, C, M, O, chuột cho mọi UI: GĐ1; J, K, chọn mục tiêu bằng chuột: GĐ2; I: GĐ3; Q: GĐ4; L và phím cửa sổ kỹ năng/đệ tử: GĐ5; phím cửa sổ bạn bè/bang/tổ đội: GĐ6. Mobile: joystick trái, nút nhảy, nút mở giao diện, nhiều kích thước màn hình, màn ngang, không phụ thuộc hover, chặn thao tác trình duyệt, chế độ điều khiển theo thiết bị: GĐ1; nút đánh: GĐ2; nút kỹ năng: GĐ2 (1 nút), GĐ5 (đủ) |
| 19 | Admin Panel, phân quyền | GĐ8 (vai trò và `RolesGuard` có từ GĐ1) |
| 20 | Lưu trữ và bảo mật | Tài khoản, nhân vật, chỉ số, EXP, migration, phân quyền, rate limit, validate, chống spam, chống replay (`seq`, xoay vòng refresh token), log hoạt động quan trọng (`audit_logs`), không secret ở frontend: GĐ1; vật phẩm, trang bị, tiền tệ có ledger, kiểm quyền sở hữu, idempotency `requestId`, backup dev `pnpm db:backup`: GĐ3; nhiệm vụ: GĐ4; kỹ năng: GĐ5; bang hội: GĐ6; giao dịch: GĐ7; backup production + PITR: GĐ9 |
| 21 | Hiệu năng | Mục tiêu FPS PC và điện thoại, tối ưu mạng (AOI, delta, keyframe), giới hạn tần suất gửi, giới hạn người mỗi instance, tải/giải phóng theo map, texture thủ tục đăng ký đúng key atlas: GĐ1; pooling hiệu ứng, giới hạn quái hoạt động: GĐ2; atlas pixel art thật, thiết bị thật, tải lớn: GĐ9 |
| 22 | Kiến trúc mã nguồn theo module FE/BE | GĐ1 dựng khung; mỗi GĐ thêm module ở cột "Module chính" bảng 2.1 |
| 23 | Tiêu chuẩn hoàn thành | Mục 1.3, áp dụng mọi GĐ |
| 24 | Quy trình phát triển | Phân tích, kiến trúc, cấu trúc dự án, DB, giao thức, tài liệu, danh sách nhiệm vụ: GĐ0; phát triển theo giai đoạn: mục 1.4 |

---

## 3. Chi tiết từng giai đoạn

### 3.0 Tiêu chí chung cho mọi giai đoạn từ GĐ2 (NTC)

1. **NTC-01** — 4 lệnh khởi động (D-03, D-33) vẫn chạy trên clone sạch; migration mới áp được lên DB của giai đoạn trước, tài khoản/nhân vật/vị trí cũ vẫn dùng được (QA TC-P1-REG-04).
2. **NTC-02** — `pnpm typecheck` 0 lỗi, `pnpm lint` 0 lỗi (kèm quét bản quyền), `pnpm build` thành công, `pnpm test` 3/3 lần pass.
3. **NTC-03** — Mọi tiêu chí `NT` của các giai đoạn trước còn đạt; không test cũ nào bị xoá hoặc `skip`; bộ `[R]` của QA đạt.
4. **NTC-04** — D-07: chỉ thêm phần tử UI cho tính năng có logic trong giai đoạn này; `e2e/no-fake-elements.spec.ts` được cập nhật danh sách cấm và vẫn xanh.
5. **NTC-05** — Hiệu năng không lùi: kịch bản D-05 (20 bot) vẫn đạt; kịch bản tải riêng của giai đoạn đạt.
6. **NTC-06** — Mọi event/endpoint mới có zod schema, rate limit, test "client gửi kết quả/chỉ số bị bỏ qua" và có trong [PROTOCOL.md](PROTOCOL.md); bảng mới có trong [DATABASE.md](DATABASE.md); README có "Hướng dẫn chạy GĐn".

### 3.1 GĐ1 — Nền móng + tài khoản + nhân vật + thế giới + di chuyển multiplayer

**Mục tiêu.** Người chơi trên PC hoặc điện thoại đăng ký, đăng nhập, tạo nhân vật thuộc một trong ba tộc (Nhân Tộc `HUMAN`, Linh Tộc `SPIRIT`, Huyết Tộc `BLOOD`), vào `dawn_village`, chạy nhảy trên tilemap có va chạm, qua cổng sang `windy_meadow`, thấy người chơi khác di chuyển mượt và chat bản đồ với họ. Server là nguồn sự thật duy nhất. Nền móng (monorepo, hạ tầng, test, đo lường, công cụ dev) đủ chắc để GĐ2–GĐ9 chỉ thêm module.

**Phạm vi** (khớp phạm vi GĐ1 của trưởng dự án, [MASTER_SPEC.md](MASTER_SPEC.md) Phần 3–6, 14, 17–18 và [PROTOCOL.md](PROTOCOL.md)):

*Hạ tầng và công cụ*
- Monorepo pnpm 9.15: `@dw/shared`, `@dw/server`, `@dw/client` (M5 thêm `@dw/load-bot` ở `tools/load-bot`); `pnpm-workspace.yaml` gồm `apps/*`, `packages/*`, `tools/load-bot` (từ M5), `qa` (D-21); TS strict + `noUncheckedIndexedAccess` + `exactOptionalPropertyTypes`; ESLint 9 + Prettier 3.
- Docker Compose: `postgres:16-alpine` (DB `dragonworld`, user `dw`, init script tạo thêm `dragonworld_test`), `redis:7-alpine`, `axllent/mailpit` (SMTP 1025, UI 8025); volume có tên; file init LF (D-24).
- Lệnh: `pnpm bootstrap` (D-03, D-33), `pnpm dev`, `pnpm build`, `pnpm test:unit` / `pnpm test:e2e` / `pnpm test` (D-04), `pnpm test:perf` (đo hiệu năng E2E, chỉ Chromium, chạy khi máy rảnh, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-349), `pnpm typecheck`, `pnpm lint` (gồm `pnpm lint:copyright`, D-22), `pnpm format`, `pnpm db:migrate`, `pnpm db:seed`, `pnpm db:reset`, `pnpm seed:bots` (D-20), `pnpm bots`, `pnpm scan:bundle` (quét bundle production, P1-50).
- Mọi thông số đọc từ env có mặc định dev, `apps/server/.env.example` đầy đủ (D-17).

*Tài khoản* (REST `/api/auth/*`, `/api/public/*`)
- Đăng ký: username 4–20 ký tự `[a-z0-9_]`, email lowercase unique, mật khẩu 8–128 ký tự, argon2id (`memoryCost=19456`, `timeCost=2`, `parallelism=1`), bắt buộc chấp nhận điều khoản (`acceptTerms`, `termsVersion`).
- Đăng nhập bằng username hoặc email; "Ghi nhớ đăng nhập" bằng refresh token trong cookie httpOnly `dw_rt` (30 ngày; không ghi nhớ thì cookie phiên, server giới hạn 12 giờ), xoay vòng và phát hiện dùng lại ở mọi thế hệ (D-12, D-43); access token JWT 15 phút chỉ trong RAM.
- Khoá tạm 5 lần sai / 15 phút theo tài khoản, chỉ chặn đăng nhập (không chặn refresh, không đá người đang chơi, D-44); rate limit theo IP cho từng route auth, ngưỡng qua env (D-13).
- Quên mật khẩu qua Mailpit, token 30 phút, dùng một lần; đặt lại thì thu hồi mọi phiên (D-13) và kick socket (D-30).
- Thông báo bảo trì/sự kiện từ bảng `announcements` (`MAINTENANCE` / `EVENT`, có seed); `MAINTENANCE_MODE=true` chặn đăng nhập trừ `ADMIN`, đổi cần restart (D-14, D-31); điều khoản trong `server_settings`.

*Nhân vật* (REST `/api/characters`)
- Danh sách, tạo, xem trước trực tiếp, chọn để vào game, xoá mềm có gõ lại tên; tên 3–16 ký tự theo D-15; tối đa `MAX_CHARACTERS_PER_ACCOUNT=3`; chỉ số gốc theo `packages/shared/src/race/races.ts`; ngoại hình `{ gender MALE|FEMALE, hairStyle 0..3, hairColor 0..3, outfitColor 0..2 }`; giới tính chọn "Nam"/"Nữ", bắt buộc, chỉ là ngoại hình, placeholder 2 dáng (D-40); mọi tộc xuất hiện ở `dawn_village` spawn `default`.

*Thế giới*
- 2 map Tiled JSON: `dawn_village` "Làng Bình Minh" 120×20 tile (3840 px, D-09) và `windy_meadow` "Đồng Cỏ Gió" 140×24 tile; đủ layer và object theo [MASTER_SPEC.md](MASTER_SPEC.md) Phần 5; validator dùng chung.
- Vật lý dùng chung `stepPlayer` (gravity 1800, chạy 220, đi bộ 110, nhảy 620, rơi tối đa 900 px/s, coyote/jump buffer 100 ms), tile 1 rắn / 2 platform một chiều, tường vô hình hai bên, rơi khỏi đáy về spawn `default`.
- Camera follow + bounds + zoom = clamp(chiều cao viewport CSS / 640, 1, 3) × DPR ([ARCHITECTURE.md](ARCHITECTURE.md) mục 6.4, 18), parallax 2 lớp (`far` 0.15, `near` 0.45), cổng chuyển map có fade 300 ms, tải asset theo map qua `map-asset-manifest.ts`; texture placeholder sinh bằng code, đăng ký đúng key của atlas thật.
- Animation `IDLE`, `WALK`, `RUN`, `JUMP`, `FALL` + hướng mặt.
- Âm thanh sinh bằng code (D-45; AS-009, AS-010 ở [ASSETS.md](ASSETS.md)): mỗi map một nhạc nền theo property `music`, tiếng nhảy và tiếng bấm nút; mọi âm thanh (nhạc nền và hiệu ứng) chỉ phát sau thao tác đầu tiên của người chơi (chính sách autoplay của trình duyệt); Cài đặt ([MASTER_SPEC.md](MASTER_SPEC.md) Phần 17) có hai thanh âm lượng riêng (nhạc và hiệu ứng), mỗi thanh đổi gain thật và lưu `localStorage` (D-07, D-25).

*Multiplayer* (Socket.IO namespace `/game`)
- Handshake `auth { token, characterId, protocolVersion: 1, clientVersion }` (hàm, lấy token mới mỗi lần reconnect) và các mã `connect_error` ở [PROTOCOL.md](PROTOCOL.md); một socket game mỗi tài khoản, đăng nhập nơi khác thì `kicked LOGGED_IN_ELSEWHERE` (D-10); giới hạn số lần kết nối (D-28).
- Room `map:{mapId}:{instanceNo}`, sức chứa 50, tự xếp instance; game loop 20 Hz bù trôi; xử lý input có `seq` + token bucket + ngân sách di chuyển (D-35); snapshot 20 Hz delta + keyframe 1 s kèm tick và ack seq (D-09); AOI 1000/700 px + hysteresis 200 px (D-09); chỉ gửi trường công khai (D-32).
- Client prediction + reconciliation cho nhân vật mình, interpolation 100 ms cho entity khác, đồng bộ đồng hồ `time:ping` mỗi 2 s; tên + cấp trên đầu.
- Chat bản đồ: 1–200 ký tự, 5 tin / 10 giây, không lưu lịch sử, escape HTML (D-11).
- Chống lạm dụng: token bucket 30 input/giây sức chứa 60 (D-35), payload ≤ 1 KB, zod, 10 vi phạm / 10 giây → kick (D-08); khi chưa ở trong map (chưa nhận `map:ready` cho `map:enter` gần nhất, [PROTOCOL.md](PROTOCOL.md) mục 3.4): `move:input` bị bỏ lặng lẽ (không vi phạm, không `error`), event game khác (ví dụ `chat:send`) → `NOT_IN_GAME` và tính vi phạm, `time:ping` và `map:ready` luôn được nhận; client ngừng gửi `move:input` từ lúc nhận `map:enter` tới khi `map:ready` được ack `{ ok: true }` (D-29); idle 30 phút → `IDLE_TIMEOUT`.
- Reconnect: `LINKDEAD` giữ 10 giây (D-10); ngắt chủ động thì gỡ ngay (D-26); tự kết nối lại có backoff; hai tài khoản trong cùng trình duyệt thì tab bị đổi tài khoản tự đăng xuất (D-27).
- Lưu vị trí định kỳ 10 giây, rải đều, ngoài tick; lưu khi đổi map/rời game; SIGINT/SIGTERM flush rồi `kicked SERVER_SHUTDOWN` (D-02).

*HUD và UI*
- Màn hình: Boot → Đăng nhập (logo "Dragon World", hình nền thế giới, đăng nhập, ghi nhớ, đăng ký, quên mật khẩu, thông báo bảo trì/sự kiện, điều khoản) → Đặt lại mật khẩu → Chọn/Tạo nhân vật → Game.
- HUD: thanh HP/KI/EXP thật từ `player:stats`, tên + cấp, tên map + khu, ping, khung chat thu gọn được, toast `system:notice`, mini-map (mình + người khác trong AOI + portal), nút Thông tin nhân vật (chỉ đọc), Bản đồ thế giới (2 map, vị trí hiện tại), Cài đặt (thanh âm lượng nhạc và thanh âm lượng hiệu ứng, D-45; hiện tên, chế độ điều khiển auto/PC/mobile, đăng xuất). Không có nút đánh/kỹ năng/túi đồ/nhiệm vụ (D-07).

*Điều khiển*
- PC: A/D hoặc ←/→ di chuyển, Space (hoặc W/↑) nhảy, giữ Shift đi bộ, Enter mở/gửi chat, Esc đóng cửa sổ, C/M/O mở cửa sổ; đang gõ chat thì phím không điều khiển nhân vật; chuột dùng được cho mọi UI.
- Mobile (`pointer: coarse`): joystick động nửa trái, nút nhảy bên phải, nút menu, `touch-action: none`, chặn pinch/double-tap/kéo trang/menu ngữ cảnh, lớp phủ "Xoay ngang thiết bị" khi dọc, nút toàn màn hình (chỉ khi `document.fullscreenEnabled`, A-92), safe-area, nút ≥ 48×48 CSS px. Trình duyệt hỗ trợ: Chrome/Edge/Firefox 2 bản mới nhất, Chrome Android, Safari iOS 16+.

*Khả năng kiểm thử*
- `window.__DW_DEBUG__` và `data-testid` (D-18); `GET /health` + metrics dev (D-19); công cụ dev đổi HP/KI/EXP (D-16); `pnpm seed:bots` (D-20); bot tải `tools/load-bot` (D-05).

**Ngoài phạm vi GĐ1**

| Hạng mục | Giai đoạn |
|---|---|
| Đánh thường, kỹ năng khởi đầu, quái, EXP từ chiến đấu, hồi HP/KI, chết/hồi sinh, rơi xuyên platform (DOWN+JUMP) | GĐ2 |
| Vật phẩm, túi đồ, trang bị, rơi/nhặt đồ, ledger tiền tệ (GĐ1 chỉ hiển thị `gold`) | GĐ3 |
| NPC, nhiệm vụ, cửa hàng, NPC dịch chuyển, phương tiện, map theo tộc, hướng dẫn tân thủ | GĐ4 |
| Hệ kỹ năng đầy đủ, đệ tử, boss, Huyết Nộ (A-13) | GĐ5 |
| Chat thế giới/riêng/tổ đội/bang, lịch sử chat, lọc từ ngữ, báo cáo chat, bạn bè, tổ đội, bang hội, đổi khu thủ công (A-10, A-11) | GĐ6 |
| Giao dịch, PK, nâng cấp | GĐ7 |
| Admin Panel, bật/tắt bảo trì lúc đang chạy, ban qua giao diện (GĐ1 không có CLI bảo trì; ban chỉ đặt trực tiếp trong DB khi test) | GĐ8 |
| Xác minh email (A-44), nhiều game server, 200 bot, thiết bị thật, nâng major dependencies | GĐ9 |
| Tiếng Anh, PWA | Backlog (mục 7) |

**Deliverables**

| Đường dẫn | Nội dung |
|---|---|
| `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `eslint.config.js`, `.prettierrc`, `.nvmrc` | Gốc monorepo; workspace gồm `qa` (D-21) |
| `docker-compose.yml`, `docker/postgres/init/01-create-test-db.sql` | Postgres/Redis/Mailpit; tạo DB `dragonworld_test` (LF, D-24) |
| `tools/bootstrap/`, `tools/copyright-scan/`, `tools/load-bot/`, `tools/bundle-scan/` | `pnpm bootstrap` (D-03, D-33), `pnpm lint:copyright` (D-22), `pnpm bots` (D-05; package `@dw/load-bot`), `pnpm scan:bundle` (D-18, NT1-40, NT1-46) |
| `packages/shared/src/constants/`, `protocol/`, `physics/`, `map/`, `race/`, `character/`, `config/` | Hằng số, event + zod schema + mã lỗi, `stepPlayer`, parser/validator Tiled, 3 tộc, luật tên, bảng EXP tạm (D-37) |
| `packages/shared/content/maps/dawn_village.tmj`, `windy_meadow.tmj` | 2 map GĐ1 |
| `apps/server/prisma/schema.prisma`, `migrations/`, `seed.ts`, `seed-bots.ts` | 7 bảng GĐ1 (`accounts`, `auth_sessions`, `password_reset_tokens`, `characters`, `server_settings`, `announcements`, `audit_logs`), seed, bot (D-20) |
| `apps/server/src/infra/`, `src/common/` | config (zod env), prisma, redis, mail, logger; guard JWT/role, `ZodValidationPipe`, rate limit, exception filter |
| `apps/server/src/modules/` `auth`, `account`, `character`, `world`, `map`, `movement`, `chat`, `session`, `server-status`, `audit`, `health`, `dev-tools` | Module GĐ1; `dev-tools` chứa `POST /api/dev/characters/:id/stats` (D-16) và `GET /api/dev/metrics` (D-19) |
| `apps/server/test/*.int-spec.ts` | Integration test (DB `dragonworld_test`, Redis `/1`) |
| `apps/client/src/` `app`, `net`, `state`, `features`, `game`, `input`, `i18n` | Client theo cấu trúc ở [ARCHITECTURE.md](ARCHITECTURE.md) |
| `apps/client/src/**/*.spec.ts` | Unit test logic thuần của client, đặt cạnh code ([ARCHITECTURE.md](ARCHITECTURE.md) mục 4) |
| `playwright.config.ts`, `e2e/*.spec.ts` | E2E, Playwright tự bật stack bằng `webServer` (D-04) |
| `apps/server/.env.example` | Mọi biến D-17 với giá trị dev an toàn |
| `README.md` | "Hướng dẫn chạy GĐ1" (tiêu đề "Dragon World", D-23) |
| `docs/*` (cập nhật), `docs/reports/PHASE-1-DEV-REPORT.md` | Tài liệu khớp code; báo cáo nghiệm thu (mục 6) |

**Tiêu chí nghiệm thu đo được**

Mọi tiêu chí phải "Đạt" mới nghiệm thu GĐ1. Các case có yếu tố mạng/ngẫu nhiên chạy ít nhất 10 lần, 10/10 mới Đạt (theo quy ước của QA).

| Mã | Tiêu chí (đạt khi) | Cách đo | Căn cứ |
|---|---|---|---|
| NT1-01 | Trên clone sạch (Windows 11, PowerShell 5.1, Docker Desktop đang chạy) chỉ cần đúng 4 lệnh theo thứ tự `docker compose up -d` → `pnpm install` → `pnpm bootstrap` → `pnpm dev`; sau đó `http://localhost:5173` hiện màn đăng nhập. Không bước thủ công nào khác (không tự copy `.env`, không tự migrate/seed) | Đếm bước, đo thời gian; QA SET-01..05 | D-03, D-33 |
| NT1-02 | Thiếu `apps/server/.env` thì server vẫn khởi động bằng mặc định dev; `NODE_ENV=production` mà thiếu `JWT_ACCESS_SECRET` hoặc `REFRESH_TOKEN_SECRET` (D-43) thì server thoát mã ≠ 0 và log tên biến thiếu | Integration `test/config.int-spec.ts` (thiếu cả hai secret, secret ngắn) + unit `load-config.spec.ts` (thiếu từng secret một) và `env-file.spec.ts` (không có `.env` → không nạp gì) + chạy tay: `node dist/main.js` trong thư mục trống, không biến môi trường → `server.listening { port: 3000 }`, `GET /health` 200 | D-03, D-17, D-43 |
| NT1-03 | Chạy lại `docker compose up -d`, `pnpm bootstrap`, `pnpm dev` lần 2: không lỗi; `.env` không bị ghi đè; số dòng `announcements`, `server_settings`, tài khoản `ADMIN` không đổi | So số dòng trước/sau; QA SET-09 | D-03, D-33 |
| NT1-04 | `pnpm typecheck` 0 lỗi; `pnpm lint` 0 lỗi; `pnpm build` thành công; không file nguồn nào > 400 dòng (trừ dữ liệu/sinh tự động); 0 chỗ dùng `any` | ESLint `max-lines`, `@typescript-eslint/no-explicit-any` | [MASTER_SPEC.md](MASTER_SPEC.md) Phần 22 |
| NT1-05 | Trên clone sạch, `pnpm test:unit` pass khi Docker **tắt** (không cần build tay `@dw/shared`); `pnpm test:e2e` (Vitest integration server + Playwright) pass khi Docker chạy, dùng DB `dragonworld_test` và Redis `redis://localhost:6379/1`, Playwright tự bật server + client bằng `webServer`; trước khi chạy spec, `globalSetup` của Playwright reset DB `dragonworld_test` + Redis `/1` rồi seed tối thiểu (điều khoản, thông báo) bằng cùng hàm reset với Vitest integration ([DATABASE.md](DATABASE.md) mục 8.6); `test:e2e` tự chạy `playwright install chromium firefox webkit` trước Playwright (lần đầu cần mạng); `pnpm test` chạy cả hai; chạy `pnpm test` 3 lần liên tiếp trên cùng một mã: 3/3 pass, không kể lượt "không tính" theo D-57 (lượt đỏ chỉ vì một test WebKit hỏng lúc tạo trang, trace không có request mạng; phải chạy bù nguyên gate và ghi vào báo cáo); số dòng các bảng trong DB `dragonworld` trước và sau bằng nhau; Docker tắt thì `pnpm test:e2e` báo lỗi rõ trong ≤ 30 s, không treo | Lệnh + đếm dòng; gate `pnpm test:e2e` chỉ kiểm hành vi trên Chromium, Firefox và WebKit, ngưỡng thời gian trong gate là giới hạn chống treo không phụ thuộc tốc độ máy; ngưỡng thời gian của các tiêu chí khác (NT1-15, NT1-19, NT1-22, NT1-23, NT1-25, NT1-29, NT1-30, NT1-33, NT1-35, P1-42) đo riêng bằng `pnpm test:perf` khi máy rảnh và đưa vào mục "Số đo hiệu năng" của báo cáo nghiệm thu (mục 6) ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-349, A-350); QA BLD-04, BLD-07, BLD-08 | D-04, D-57 |
| NT1-06 | Độ phủ dòng (Vitest coverage v8, ngưỡng làm fail lệnh): `packages/shared/src/physics/**` ≥ 90%; `apps/server/src/modules/auth/**` ≥ 80% | Báo cáo coverage | Mục 3.1 "Test bắt buộc GĐ1" |
| NT1-07 | Đăng ký hợp lệ lưu hash bắt đầu bằng `$argon2id$v=19$m=19456,t=2,p=1`; không có mật khẩu rõ trong DB hay log; mật khẩu ngoài 8–128 ký tự, username sai `[a-z0-9_]{4,20}` hoặc `termsVersion` sai kiểu/độ dài → 400 `VALIDATION_FAILED` theo trường; thiếu `acceptTerms` hoặc khác `true` → 400 `TERMS_NOT_ACCEPTED`; `termsVersion` khác bản hiện hành → 409 `TERMS_OUTDATED`; mọi trường hợp đều bị từ chối **trước khi hash**; trường thừa (`role`, `gold`) → 400; 10 request song song cùng email → đúng 1 tài khoản; DB lưu `termsVersion`, `termsAcceptedAt` | Integration `test/auth.int-spec.ts` (đếm số lần gọi argon2id: mọi ca bị từ chối 0 lần, đăng ký hợp lệ đúng 1 lần) + `test/password-reset.int-spec.ts` (bắt log pino ở mức trace qua đăng ký, đăng nhập, quên/đặt lại mật khẩu: log không chứa mật khẩu hay token) ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-362); QA AUTH-01..04 | [PROTOCOL.md](PROTOCOL.md) mục 10 |
| NT1-08 | Khoá tạm: 5 lần sai mật khẩu trong 15 phút → lần đăng nhập thứ 6 trong 15 phút (kể cả mật khẩu đúng) trả **429 `TOO_MANY_ATTEMPTS`** kèm thời gian còn lại; sau 15 phút đăng nhập được; chuỗi 4 sai → 1 đúng → 4 sai không bị khoá; khoá theo tài khoản dù đổi IP; ngưỡng đổi được qua `LOGIN_MAX_FAILS`, `LOGIN_FAIL_WINDOW_MIN`, `LOGIN_LOCK_MIN`; khoá tạm chỉ chặn đăng nhập: trong lúc tài khoản bị khoá, refresh bằng cookie `dw_rt` của phiên đã đăng nhập trước đó vẫn 200 (token được xoay) và socket game đang mở của tài khoản không bị ngắt (D-44) | Integration `test/auth-lockout.int-spec.ts` (TTL ngắn qua env; máy không gọi được `[::1]` thì vế đổi IP chỉ được ghi chú, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-363); QA AUTH-07 | D-13, D-17, D-44 |
| NT1-09 | Rate limit theo IP từng route auth theo env `RL_*`: vượt ngưỡng → 429 + header `Retry-After`; header `X-Forwarded-For` giả không né được; thông báo lỗi chung không lộ tài khoản có tồn tại hay không | Integration; QA AUTH-06, AUTH-08 | D-13, D-17 |
| NT1-10 | Cookie `dw_rt` có `HttpOnly`, `SameSite=Strict`, `Path=/api/auth`, `Secure` khi `COOKIE_SECURE=true`; "Ghi nhớ" → `Max-Age` 30 ngày lúc đăng nhập, mỗi lần xoay `Max-Age` = thời gian còn lại của phiên (không vượt `expiresAt`); không ghi nhớ → cookie phiên, server từ chối sau 12 giờ; access token 15 phút không nằm trong `localStorage`/`sessionStorage`; refresh xoay vòng (`gen` tăng 1, D-43); trình lại token của **bất kỳ** thế hệ cũ nào (ví dụ token cấp lúc đăng nhập, sau 3 lần xoay) → 401 `REFRESH_INVALID`, cả phiên (`sid`) bị thu hồi (`TOKEN_REUSE`, audit `auth.refresh.reuse_detected`), token mới nhất của phiên cũng 401 và socket của `sid` nhận `kicked SESSION_REVOKED`; 2 request song song cùng một token → đúng 1 request 200, request kia 401 và phiên bị thu hồi; token bị sửa 1 ký tự (MAC sai) hoặc ký bằng khoá khác → 401 nhưng phiên **không** bị thu hồi (token thật vẫn refresh được); `MAINTENANCE_MODE=true` + restart → refresh của tài khoản không phải `ADMIN` trả 503 `MAINTENANCE`, không có `Set-Cookie`, tắt bảo trì + restart → refresh bằng chính token đó trả 200; `status = BANNED` → refresh 403 `ACCOUNT_BANNED`, token không bị xoay; request dùng cookie với `Origin` ngoài `CORS_ORIGINS` → 403 | Integration (`test/auth.int-spec.ts`, `test/auth-refresh.int-spec.ts`: cookie, xoay vòng, `exp − iat` của access token = 900 s; `test/gateway-session.int-spec.ts`: dùng lại token thế hệ cũ → socket của `sid` nhận `kicked SESSION_REVOKED`) + e2e; QA AUTH-05, 09, 10, 11, SEC-02 | D-12, D-43 |
| NT1-11 | Quên mật khẩu: mail tới Mailpit ≤ 5 s, link `${PUBLIC_APP_URL}/reset-password?token=...`; token dùng một lần, hết hạn sau 30 phút; đặt lại thành công → mọi phiên cũ bị thu hồi và socket đang mở nhận `kicked` (D-30); email không tồn tại nhận phản hồi giống hệt (200, cùng body) | Integration đọc API Mailpit (`test/password-reset.int-spec.ts`) + `test/gateway-session.int-spec.ts` (socket đang mở nhận `kicked SESSION_REVOKED` sau khi đặt lại mật khẩu); QA AUTH-13..15 | D-13, D-30 |
| NT1-12 | Màn đăng nhập hiển thị thông báo bảo trì/sự kiện lấy từ `GET /api/public/status` (seed có 3 thông báo theo [DATABASE.md](DATABASE.md) mục 11.2: 1 `MAINTENANCE` và 1 `EVENT` đang bật được trả về, 1 `EVENT` đã tắt không được trả về), nội dung có HTML hiển thị dạng chữ, danh sách rỗng không vỡ khung; `MAINTENANCE_MODE=true` + restart → đăng ký, đăng nhập REST, refresh và kết nối game của mọi role trừ `ADMIN` bị từ chối mã `MAINTENANCE` (đăng ký luôn bị từ chối; refresh bị từ chối không xoay token, D-43), `ADMIN` vẫn vào được; modal điều khoản lấy từ `GET /api/public/terms` | Integration + e2e + unit `login-screen.spec.tsx` (danh sách rỗng, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-365); QA AUTH-16, AUTH-17 | D-14, D-31, D-43 |
| NT1-13 | Tên nhân vật theo `toCharacterName` ([DATABASE.md](DATABASE.md) mục 11.5): 3–16 code point sau NFC + trim, gồm chữ Latin, chữ có dấu tiếng Việt, `0–9`, `_`. `POST /api/characters` trả 400 `NAME_INVALID` khi sai luật (ví dụ `ab`, tên 17 ký tự, `Lá Xanh` có khoảng trắng, `Мир` chữ Cyrillic, `x²y`), tên thô dài hơn 64 code unit → 400 `VALIDATION_FAILED` (QA-P0-58) và 400 `NAME_RESERVED` khi là tên cấm D-42 (ví dụ `G_M`, `Àdmin`, `Ad_min`, `NULL`, `Bot001`, tên chứa từ Danh sách A do test dựng lúc chạy); `Lá_Xanh`, `Admin2`, `Botanist` hợp lệ; nhân vật bot của `pnpm seed:bots` là ngoại lệ có chủ đích (NT1-41); trùng không phân biệt hoa thường và NFC/NFD → 409 `NAME_TAKEN`; UI và server dùng cùng `name-rules.ts` và `reserved-names.ts`; danh sách base64 khớp bảng Danh sách A của [LEGAL.md](LEGAL.md) mục 2 (thiếu 0, thừa 0) | Unit + integration; QA CHAR-03, 04, 14 | D-15, D-42 |
| NT1-14 | Tối đa 3 nhân vật còn sống; 10 request tạo song song khi đang có 2 → đúng 1 thành công; xoá mềm phải gõ đúng tên, tên được giải phóng ngay (tạo lại cùng tên thành công); id đã xoá không vào game được; tài khoản khác thao tác id của mình → 404, không lộ dữ liệu | Integration; QA CHAR-07, 10, 11 | D-15 |
| NT1-15 | Chỉ số cấp 1 do server cấp khớp `races.ts` (HUMAN HP 200 / KI 200 / ATK 20 / DEF 10 / CRIT 3% / DODGE 3%; SPIRIT 180 / 280 / 16 / 9 / 2% / 4%; BLOOD 170 / 180 / 26 / 8 / 5% / 2%); nhân vật nam và nữ cùng tộc có chỉ số cấp 1 như nhau; `appearance.gender` thiếu hoặc khác `MALE`/`FEMALE` → 400 `VALIDATION_FAILED`; chỉ số/vị trí client gửi kèm bị từ chối; đổi tộc/giới tính/kiểu tóc/màu → preview cập nhật ≤ 100 ms và sprite trong game dùng cùng texture key với preview (key có hậu tố `_g0` cho nam, `_g1` cho nữ); nhân vật nữ hiện dáng nữ ở preview, trong game và ở client người chơi khác (`entity:spawn`) | Integration + e2e (`e2e/characters.spec.ts`, test nhân vật nữ `@sla`; ngưỡng preview ≤ 100 ms đo ở `pnpm test:perf`, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-366); QA CHAR-01, 02, 06 | D-15, D-40 |
| NT1-16 | `validate-map.ts` pass cho 2 map trong `test:unit`; `dawn_village` 120×20 tile = 3840 px ≥ 3 × 1200 px; `windy_meadow` 140×24 tile; mỗi map có spawn `default` | Unit; QA WLD-01 | D-09 |
| NT1-17 | Vật lý: đỉnh nhảy 107 ± 2 px; tốc độ chạy 220 px/s và đi bộ 110 px/s (sai số ≤ 1%); rơi ở 900 px/s không xuyên sàn dày 1 tile; cùng chuỗi input cho trạng thái giống hệt từng bit ở Node, Chromium, Firefox và WebKit (golden run 10.000 bước, [ARCHITECTURE.md](ARCHITECTURE.md) mục 9.6) | Unit (`player-physics.golden.spec.ts`) + `e2e/physics-parity.spec.ts` (từ M5: gói `golden-replay.ts` lúc chạy test, bản không minify và bản minify, đối chiếu với bản build CJS `packages/shared/dist`, [ARCHITECTURE.md](ARCHITECTURE.md) mục 9.6 ý 5, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-367); QA WLD-02..04 | [PROTOCOL.md](PROTOCOL.md) mục 4 và 7 |
| NT1-18 | Camera không lộ vùng ngoài map ở 1366×768, 1920×1080, 740×360 (kể cả sau resize); 2 lớp parallax (`far` 0.15, `near` 0.45) không hở mép; ở 1280×720 HUD (chat thu gọn) chiếm ≤ 15% diện tích màn hình | E2E chụp màn hình + đo DOM; QA WLD-06, 07, HUD-05 | [MASTER_SPEC.md](MASTER_SPEC.md) Phần 5, 17 |
| NT1-19 | Chuyển map qua portal: từ lúc client nhận `map:enter` (`mapEnterAt`) tới khi fade-in xong (`fadeInDoneAt`) **≤ 2 s trên localhost**; không kích hoạt lại trong `PORTAL_COOLDOWN_MS`; chưa đạt `minLevel` hoặc map đích đủ `MAX_INSTANCES_PER_MAP` khu đầy → đẩy lùi + `system:notice` `warning` tối đa 1 lần mỗi `PORTAL_COOLDOWN_MS`, không vượt sức chứa khu; respawn giữ nguyên khu; input trong `LOADING` bị bỏ; map trong DB đổi; không có event nào cho client tự đặt map, vị trí hay room | `__DW_DEBUG__.transition`: `fadeInDoneAt − mapEnterAt` ([ARCHITECTURE.md](ARCHITECTURE.md) mục 16.3); QA WLD-08, 09, AC-11, 12 | [PROTOCOL.md](PROTOCOL.md) mục 5 và 8.2; D-29, D-38 |
| NT1-20 | Tải theo map: ở `dawn_village` không có request tới `windy_meadow.tmj`; vào `windy_meadow` chỉ tạo texture còn thiếu; sau 10 vòng qua lại, số texture trong Phaser `TextureManager` không tăng | Network log + `__DW_DEBUG__.textureCount`; QA WLD-10 | [MASTER_SPEC.md](MASTER_SPEC.md) Phần 5 |
| NT1-21 | Mini-map có đúng 1 điểm cho mình, 1 điểm cho mỗi người chơi trong AOI và 1 điểm cho mỗi portal; điểm di chuyển khi người chơi di chuyển | E2E đếm phần tử trong `hud-minimap` | [MASTER_SPEC.md](MASTER_SPEC.md) Phần 17 |
| NT1-22 | "2 trình duyệt" = 2 trình duyệt, 2 profile, hoặc `localhost` và `127.0.0.1`: 2 tài khoản cùng instance thấy nhau ≤ 1 s, có tên + cấp trên đầu | E2E 2 browser context; QA MP-02 | D-06 |
| NT1-23 | "Mượt", đo bằng `__DW_DEBUG__` trong 2 phút trên localhost với mạng ổn định: (a) độ trễ nội suy entity khác **100 ± 30 ms**; (b) không có bước nhảy **> 1 tile (32 px) giữa 2 frame** liên tiếp; (c) **FPS ≥ 55** trên desktop; (d) ở trạng thái ổn định, vị trí hiển thị lệch vị trí server **không quá quãng đường đi trong 150 ms** (≈ 33 px ở 220 px/s), kiểm cho cả nhân vật mình và người khác; trường đo ở [ARCHITECTURE.md](ARCHITECTURE.md) mục 16.3 | `e2e/smoothness.spec.ts` (test `@perf`, chạy bằng `pnpm test:perf`: Chromium dựng hình bằng GPU, 1 worker, máy rảnh, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-349, A-353; lượt bị thao tác ngoài làm hỏng thì đỏ là "không hợp lệ", không tính là lỗi mượt): đọc `__DW_DEBUG__.smoothness` ở cả hai trang, mọi `over` = 0 và `self.snaps` = 0; (a) đo lúc áp dụng mỗi snapshot ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-303), (b) (c) (d) theo A-304 (cách đo đã duyệt bằng D-49); từ D-54 `renderTick` là đồng hồ vẽ ([PROTOCOL.md](PROTOCOL.md) mục 7.4): mọi mẫu (a) nằm trong 75–125 ms theo cấu trúc, nên (a) được thoả bởi thiết kế, còn (b) (c) (d) là phép kiểm độc lập (A-385); số đo bổ sung chỉ để báo cáo (`smoothness.extras`: frame cạn dữ liệu và quãng dài nhất, lệch lúc nhảy/rơi, mẫu độ trễ âm, độ trễ theo đích `targetDelay` của công thức cũ; bộ đếm `interp.renderClock`; số frame bị loại theo A-304 so với số sự kiện gián đoạn thật) được ghi vào bảng số đo và mục `data` của `test-results/perf-summary.json`, không phải cổng (TEST_PLAN mục 5.6.1, A-354, D-56 (6)); chi tiết từng vi phạm (giá trị và mốc giờ, `smoothness.violationLog`) cùng dữ liệu "trang khựng" của cả hai trang (tác vụ dài, LoAF, nhịp rAF, trễ hẹn giờ của luồng chính, heap qua CDP) được ghi vào khối "NT1-23 vi phạm và trang khựng (chỉ báo cáo)" của `perf-summary.json`, không ngưỡng, không loại mẫu hay cửa sổ nào (QA-P1-18, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-389); nghiệm thu: loạt 10 lượt khi máy rảnh đạt 10/10 (D-54); QA MP-03 | D-01, D-49, D-54 |
| NT1-24 | Animation `IDLE`/`WALK`/`RUN`/`JUMP`/`FALL` và hướng mặt của người khác đúng (anim trong snapshot bằng `deriveAnim` của server) | Integration + quan sát; QA MP-03 | [PROTOCOL.md](PROTOCOL.md) mục 4 và 7 |
| NT1-25 | Đổi map: người ở map cũ thấy biến mất ≤ 1 s; người ở map mới thấy xuất hiện; client ở map 1 nhận 0 snapshot/chat của map 2 | Integration 3 client (`apps/server/test/portal.int-spec.ts`: ≤ 1 s theo tick server và theo giờ nhận, cách ly snapshot/spawn/chat, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-370) + e2e `two-players.spec.ts` NT1-25 (`@sla`): từ tick server lúc A chạm cổng (đổi sang `performance.now()` của trang B) tới lúc trang B nhận `entity:despawn` của A, ngưỡng ≤ 1 s kiểm ở `pnpm test:perf`, gate chỉ kiểm giới hạn chống treo (A-369, TEST_PLAN mục 5.6.1); QA MP-05, 06 | [PROTOCOL.md](PROTOCOL.md) mục 5 và 8.2 |
| NT1-26 | AOI (dx, dy là khoảng cách tuyệt đối theo trục): spawn khi dx ≤ 1000 và dy ≤ 700; despawn khi dx > 1200 hoặc dy > 900; dao động trong khoảng 1000–1200 px sinh 0 cặp spawn/despawn; đổi `AOI_RADIUS_X` qua env có hiệu lực sau restart | Unit + integration; QA MP-07 | D-09, D-17 |
| NT1-27 | Snapshot: 20 ± 1 `world:snapshot`/giây, mỗi gói có tick server và ack seq; mỗi entity có keyframe ≥ 1 lần/giây; chỉ chứa trường công khai (không email, `accountId`, `characterId` của người khác) | Integration ghi frame (`apps/server/test/snapshot-rate.int-spec.ts`, mặc định 12 s, `DW_SNAPSHOT_RECORD_S=60` cho 60 s của QA MP-18, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-371); QA MP-18, AC-17 | D-09, D-32 |
| NT1-28 | Input: vượt token bucket (nạp 30 input/giây, sức chứa 60 mỗi socket, D-35) bị bỏ với `RATE_LIMITED`; tràn hàng đợi 20 input bỏ input cũ nhất, không `error`, không vi phạm; vượt ngân sách liên tục quá 2 s → `INPUT_OVER_BUDGET`; message > 1024 byte bị từ chối; sai schema, event lạ, `__proto__` bị bỏ + log có cấu trúc `{ code, socketId, accountId, characterId, event }` + event `error { code, message }`; 10 vi phạm trong 10 giây → `kicked { reason: 'PROTOCOL_VIOLATION' }` + audit; ở `windy_meadow` (4480 px), xuất phát sát biên trái (spawn `from_dawn_village`) ngay sau ack `map:ready` `{ ok: true }`, giữ RIGHT, gửi 1000 input/giây trong 10 giây (chạy với `VIOLATION_KICK_COUNT=1000` để không bị kick giữa chừng) thì quãng đường ngang đo bằng `x` trong `world:snapshot` ≤ 220 × 10 × 1,05 = 2310 px; phép đo chỉ hợp lệ khi lượt đối chứng cùng điểm xuất phát và hướng, gửi đều 20 input/giây trong 10 giây, đi được ≥ 2090 px (tường hay địa hình không chặn trước khi hết 10 s); với ngưỡng mặc định thì socket bị `kicked PROTOCOL_VIOLATION` vào khoảng giây 5–6, luôn trước 10 s (trần 1 vi phạm/1000 ms tính riêng cho `RATE_LIMITED` và `INPUT_OVER_BUDGET`, [PROTOCOL.md](PROTOCOL.md) mục 3.5); input trùng/cũ/phát lại không thêm quãng đường; `move:input` khi chưa ở trong map (`readyReceived = false`: trước `map:ready` đầu tiên, khi `LOADING`, kể cả khi server đã tự kích hoạt entity sau `MAP_READY_TIMEOUT_MS`, D-36) bị bỏ lặng lẽ, không tính vi phạm, không có `error`; `chat:send` lúc đó → `NOT_IN_GAME` và tính vi phạm; qua portal 10/10 lần liên tiếp không bị `kicked PROTOCOL_VIOLATION` (D-29) | Integration `anti-abuse`, `input-abuse` ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-372, A-373); QA AC-01..13 | D-08, D-29, D-35, D-36 |
| NT1-29 | Một socket mỗi tài khoản: kết nối thứ hai → kết nối cũ nhận `kicked { reason: 'LOGGED_IN_ELSEWHERE' }` ≤ 1 s; không bao giờ có 2 entity cùng nhân vật; access token hết hạn giữa phiên không làm đứt socket; reconnect luôn lấy token mới (refresh qua REST nếu hết hạn); quá 10 lần kết nối/phút/tài khoản hoặc 60 lần/phút/IP → `RATE_LIMITED` (D-28); các mã từ chối handshake khác: NT1-49; đăng xuất thu hồi phiên và kick socket: NT1-50 | Integration (`reconnect` đóng transport sau `exp` + 5 s lệch đồng hồ cho phép rồi mới chờ `AUTH_EXPIRED`, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-320) + `e2e/kicked.spec.ts`; QA MP-10, AC-14, AC-15, NET-05 | D-10, D-28, D-30 |
| NT1-30 | Reconnect trong grace 10 s: cắt mạng client 5 s (test đóng transport phía client và chặn tự nối lại trong thời gian cần đo, nên server thấy `transport close` ngay; mọi mốc thời gian tính từ lúc server nhận `disconnect`) → tự kết nối lại, nhận `session:welcome { resumed: true }`, vị trí sau khi nối lại bằng vị trí entity trên server ngay trước khi nối lại (không nạp lại từ DB, **không mất vị trí**); trong lúc mất, entity `LINKDEAD` chạy input trung tính (D-35) nên người khác thấy nhân vật rơi xuống nếu đang trên không rồi đứng yên, cờ `LINKDEAD` bật; 10/10 lần. Lịch tự nối lại theo D-55 ([PROTOCOL.md](PROTOCOL.md) mục 1.4, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-386): luôn ≥ 2 lần thử trước khi hết grace 10 s; cắt 5 s thì lần thử đầu sau khi có mạng bắt đầu ≤ 6 s khi các lần thử hỏng ngay, ≤ 7,5 s khi mỗi lần treo tới hết hạn mở engine 3 s; ≤ 8 lần bắt đầu kết nối trong mọi cửa sổ 60 s (D-28); kiểm bằng unit `reconnect-backoff.spec.ts`, `game-socket-reconnect-schedule.spec.ts` và e2e cắt mạng thật `network-cut.spec.ts`; kết quả mong đợi theo độ dài cắt (3; 5; 7; 9 s) ở [PROTOCOL.md](PROTOCOL.md) mục 1.4. Mất > 10 s → entity bị gỡ, nối lại nạp từ DB. Đăng xuất hoặc đóng tab (`client namespace disconnect`) → người khác thấy biến mất ≤ 1 s (D-26); vị trí khi vào lại theo NT1-51. Entity `LINKDEAD` rơi khỏi đáy map → đặt lại ngay về spawn `default` của khu hiện tại (`vx = vy = 0`), vẫn `LINKDEAD`, không đổi map hay khu (nối lại trong grace → `map:enter { reason: 'resume' }` cùng `instanceId`, vị trí ở spawn `default`); entity `LINKDEAD` chạm portal → không chuyển map, không đẩy lùi, không `system:notice` (D-39) | `e2e/network-cut.spec.ts` (phép kiểm ca 5 s bằng cắt mạng thật: lúc cắt server thấy `transport close` ngay, trong 5 s mọi lần thử của client bị từ chối ngay nên client đi đúng lịch D-55, không lần nào bị giữ; kiểm ≥ 2 lần bị từ chối và đi đúng đường hỏng nhanh (mỗi WebSocket bị từ chối kéo theo một XHR long-polling bị từ chối), welcome đầu tiên `resumed: true` trước grace, `map:enter` `'resume'`, vị trí lệch ≤ 1 px; ma trận độ dài cắt tuỳ chọn `DW_CUT_MATRIX`; [ASSUMPTIONS.md](ASSUMPTIONS.md) A-387) + `e2e/reconnect.spec.ts` (biến thể mạng treo: lần nối lại bị giữ ở CONNECTING rồi thả ở 5 s; LINKDEAD ở người khác, lớp phủ; cắt transport bằng `page.routeWebSocket`, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-314); ở cả hai, lượt có welcome muộn hoặc không resume, hay mất kết nối lần nữa trước khi lớp phủ ẩn, là lỗi khi ping trước lượt bình thường, chỉ làm lại khi server từ chối rõ vì bận hoặc ping chưa ổn, lượt bị làm lại có JSON đính kèm; ở gate hai test này chạy riêng 1 worker sau pha song song Chromium + Firefox (A-349, A-387) + integration `reconnect` (nhánh D-39 dùng map fixture có hố và portal); QA NET-03, MP-09 | D-10, D-26, D-35, D-39, D-55 |
| NT1-31 | Khôi phục vị trí: tắt server bình thường (Ctrl+C / SIGTERM) khi 2 người chơi online → client nhận `kicked { reason: 'SERVER_SHUTDOWN' }`, tự kết nối lại (backoff) khi server lên, vị trí lệch **≤ 1 tile**; server sập (`taskkill /F`) → lệch **không quá quãng đường của 1 chu kỳ lưu** (`AUTOSAVE_INTERVAL_MS=10000` → ≤ 2200 px ở 220 px/s); 10/10 lần; không tick nào > 50 ms do ghi DB; lưu khi người chơi tự thoát: NT1-51 | Integration `persistence` (autosave, tắt êm trong tiến trình, PostgreSQL chết) + `persistence-process` (bản build chạy làm tiến trình con: sập thật, tắt êm qua IPC, khởi động lại, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-301; D-52: mã thoát 0 khi lưu đủ, mã 1 khi PostgreSQL chết lúc tắt) + demo tay Ctrl+C và `taskkill /F` (A-299; cách kiểm đã duyệt bằng D-52); QA NET-01, 02, MP-12..14, PERF-06 | D-02, D-52 |
| NT1-32 | Chat bản đồ: 1–200 ký tự sau trim (rỗng hoặc 201 ký tự → `{ ok: false }`); tin thứ 6 trong 10 giây → `RATE_LIMITED` và người gửi thấy thông báo; `<img src=x onerror=alert(1)>` hiển thị dạng chữ, không thực thi; người vào sau thấy 0 tin cũ; tên người gửi do server gắn; khác instance không nhận | Integration + e2e; QA CHAT-01..08 | D-11 |
| NT1-33 | HUD HP/KI/EXP và vàng trong cửa sổ Thông tin nhân vật (chỉ đọc, D-34) khớp tuyệt đối `player:stats`; `level` và `expToNext` theo bảng EXP của `config/progression.ts` (D-37); gọi `POST /api/dev/characters/:id/stats` → HUD đổi ≤ 500 ms, DB đổi, audit `dev.stats.set`; endpoint trả 404 khi `NODE_ENV` khác `development` hoặc `DEV_TOOLS` khác `true`; người không phải chủ nhân vật và không phải `ADMIN` bị từ chối | Integration + e2e; QA HUD-01, 02 | D-16, D-34, D-37 |
| NT1-34 | Không nút giả: DOM ở mọi màn hình không có phần tử nào (kể cả disabled, ẩn, "sắp ra mắt") cho đánh thường, kỹ năng, túi đồ, nhiệm vụ, cửa hàng, đệ tử, bạn bè, bang hội, tổ đội, giao dịch; mọi phần tử bấm được gây hành động thật (nút chọn giới tính "Nam"/"Nữ" có ở GĐ1, đổi preview và `appearance.gender` gửi khi tạo, D-40; hai thanh âm lượng riêng có ở GĐ1 (D-45): `settings-music-volume` đổi gain thật của nhạc nền, `settings-sfx-volume` đổi gain thật của tiếng nhảy và tiếng bấm nút, cả hai lưu `localStorage` và giữ sau khi tải lại trang, không phát âm thanh nào (nhạc nền lẫn hiệu ứng) trước thao tác đầu tiên của người chơi; nút toàn màn hình chỉ hiện khi `document.fullscreenEnabled`) | `e2e/no-fake-elements.spec.ts`; QA UI-01, WLD-18, HUD-08 | D-07, D-40, D-45 |
| NT1-35 | Bàn phím: A/D, ←/→ di chuyển; Space/W/↑ nhảy; giữ Shift đi bộ 110 px/s; Enter mở/gửi chat; Esc đóng; C/M/O mở cửa sổ; đang gõ chat thì nhân vật đứng yên; giữ D rồi mất focus → nhân vật dừng trên mọi màn hình ≤ 200 ms; Space/mũi tên không cuộn trang | E2E; QA CTL-01..05, CHAT-08 | [MASTER_SPEC.md](MASTER_SPEC.md) Phần 18 |
| NT1-36 | Cảm ứng: thiết bị `pointer: coarse` có `joystick` động nửa trái + `btn-jump` + nút menu; desktop dùng chuột không hiện; vừa giữ joystick vừa chạm nhảy thì vừa chạy vừa nhảy; nghiêng < 50% → đi bộ; nút ≥ 48×48 CSS px; không cuộn/zoom/kéo tải lại/menu ngữ cảnh; màn dọc hiện `rotate-device-overlay` và tạm dừng điều khiển, xoay lại không tải lại trang | `e2e/mobile-landscape.spec.ts` (bố cục, chạm, chặn cử chỉ; ba trình duyệt) và `e2e/mobile-touch-cdp.spec.ts` (kéo joystick, đa chạm qua CDP; chỉ Chromium, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-350); QA MOB-01..05 | [MASTER_SPEC.md](MASTER_SPEC.md) Phần 18 |
| NT1-37 | **≥ 30 fps trên điện thoại tầm trung** (Android 4 GB RAM, Chrome mới) **với 30 người chơi trong tầm nhìn**. GĐ1 đo bằng Chromium giả lập: viewport 740×360, CPU throttle 4×, 30 bot (`SEED_BOT_COUNT=30` rồi chạy lại `pnpm seed:bots`; lần chạy tải đặt `RL_LOGIN_PER_10MIN_PER_IP=1000`, [ARCHITECTURE.md](ARCHITECTURE.md) mục 15.2; `--spread 600`); có thiết bị thật thì đo thêm, không có thì ghi rủi ro G-29 (kiểm thiết bị thật ở GĐ9) | `pnpm bots --count 30 --map dawn_village --duration 300 --spread 600 --observer mobile` (trình quan sát Playwright + CDP: Chromium headless mới dùng GPU, 740×360, DPR 2,625, CPU throttle 4×, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-380..A-382); JSON `criteria['NT1-37']` | [MASTER_SPEC.md](MASTER_SPEC.md) Phần 21, A-36 |
| NT1-38 | Tải: `pnpm seed:bots`, đặt `RL_LOGIN_PER_10MIN_PER_IP=1000` cho lần chạy tải (20 bot cộng trình duyệt quan sát cùng IP vượt mặc định 20 lần đăng nhập/10 phút), rồi `pnpm bots --count 20 --map dawn_village --duration 300 --spread 600` → **tick 20 ± 1 Hz, thời gian tick p99 ≤ 25 ms, ≤ 20 KB/s dữ liệu xuống mỗi client** (≤ 3 KB/s lên, đề xuất của đội dev, A-34), **FPS client ≥ 55** ở trình duyệt desktop quan sát 20 bot, 0 bot bị ngắt | `tools/load-bot` (`pnpm bots`, trình quan sát desktop mặc định) + `GET /api/dev/metrics`; JSON `dw-load-report/1`, `criteria['NT1-38']` ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-376..A-381); QA PERF-01..03 | D-05, A-34 |
| NT1-39 | `GET /health` trả 200 `{ status: 'ok', db: 'up', redis: 'up', uptimeSec, version }`; dừng Redis → 503 với `status: 'degraded'`, `redis: 'down'` trong ≤ 5 s; metrics dev (tần số tick, p50/p95/p99, số socket, room, entity theo room, byte gửi) ghi log mỗi 10 s và có ở `GET /api/dev/metrics`, endpoint này trả 404 khi tắt cờ | Integration (`health`; `dev-tools`: 404 khi tắt cờ; `dev-metrics`: endpoint và byte) + unit `metrics.service.spec` (dòng log mỗi `METRICS_LOG_INTERVAL_MS`) | D-19 |
| NT1-40 | Ở dev, `window.__DW_DEBUG__` có đủ `map`, `tick`, `self { eid, predicted, server, ackSeq, pendingInputs, corrections }`, `entities`, `fps`, `pingMs`, `connection`; bản `pnpm build` không có (`undefined`, chuỗi `__DW_DEBUG__` không có trong bundle); đủ mọi `data-testid` liệt kê ở D-18 | E2E `e2e/debug-contract.spec.ts` (3 trình duyệt: hợp đồng `__DW_DEBUG__` và 23 `data-testid` của D-18, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-374) + `pnpm scan:bundle` (bản production không có chuỗi `__DW_DEBUG__`, A-375); chốt tĩnh `tools/bundle-scan/d18-contract.spec.mjs` trong `pnpm test:unit` | D-18 |
| NT1-41 | `pnpm seed:bots` tạo `bot001`…`bot020` (mặc định `SEED_BOT_COUNT=20`), mỗi tài khoản 1 nhân vật, mật khẩu lấy từ `SEED_BOT_PASSWORD` (thiếu biến → thoát kèm lỗi, không có mật khẩu mặc định trong code); chạy lại không tạo trùng; nhân vật `Bot001`… tạo qua đường seed nội bộ, cố ý bỏ qua kiểm tên dành riêng của D-42 ([DATABASE.md](DATABASE.md) mục 11.3), còn người chơi tạo `bot123` qua API → 400 `NAME_RESERVED` (người chơi không giả được bot) | Integration; QA CHAR-17 | D-20, D-42, D-46 |
| NT1-42 | Mọi biến của D-17 có trong `apps/server/.env.example` với giá trị dev an toàn, không có secret thật; đổi `MAX_CHARACTERS_PER_ACCOUNT=2` hoặc `AOI_RADIUS_X=500` rồi restart → giá trị mới có hiệu lực | Script so biến; QA SET-12, CHAR-13 | D-17 |
| NT1-43 | `pnpm-workspace.yaml` gồm `apps/*`, `packages/*`, `qa`; đội dev không có thay đổi nào trong `qa/` và `docs/qa/` | Đọc file + `git status` hai thư mục | D-21 |
| NT1-44 | Quét bản quyền sạch theo quy tắc [LEGAL.md](LEGAL.md): `pnpm lint:copyright` 0 kết quả ngoài `docs/LEGAL.md`; tiêu đề trang và README là "Dragon World"; package `@dw/*`; UI dùng Nhân Tộc / Linh Tộc / Huyết Tộc, code dùng `HUMAN` / `SPIRIT` / `BLOOD`; mọi asset có dòng trong [ASSETS.md](ASSETS.md); bảng màu `outfitColor` trong `races.ts` khớp [ASSETS.md](ASSETS.md) mục 4.7: trang phục Nhân Tộc không có màu cam (cả màu chính lẫn đai/viền), không tộc nào phối võ phục cam với áo lót/đai/cổ tay xanh lam ([LEGAL.md](LEGAL.md) mục 4, ở mọi giai đoạn theo D-47) | Script + QA IP-01..07 | D-22, D-23, D-25, D-41, D-47 |
| NT1-45 | File init container và `*.sh` là LF sau khi clone trên máy `core.autocrlf=true`; `docker compose up -d` không lỗi CRLF | QA SET-02 | D-24 |
| NT1-46 | Bảo mật web: bundle client không chứa giá trị `JWT_ACCESS_SECRET`, `REFRESH_TOKEN_SECRET`, `SEED_ADMIN_PASSWORD`, `SEED_BOT_PASSWORD`; header có `X-Content-Type-Options: nosniff`, không có `X-Powered-By`; body JSON > 16 KB → 413; phản hồi lỗi không có stack trace, SQL hay đường dẫn file | Integration + `pnpm scan:bundle` (quét bundle, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-375); QA SEC-03, 04, 06, 07 | [PROTOCOL.md](PROTOCOL.md) mục 10 và 11 |
| NT1-47 | README "Hướng dẫn chạy GĐ1" đúng từng bước (QA làm theo không thiếu bước); hằng số, tên event, tên bảng trong `docs/` khớp code | QA SET-11, REG-01, REG-02 | [MASTER_SPEC.md](MASTER_SPEC.md) Phần 24 |
| NT1-48 | Hai tài khoản cùng trình duyệt: tab 1 đăng nhập A, tab 2 đăng nhập B (cookie `dw_rt` bị ghi đè); lần refresh kế tiếp của tab 1 trả `account.id` ≠ `tabAccountId` → tab 1 bỏ access token vừa nhận, đăng xuất ngay, ngắt socket, hiện "Phiên đăng nhập đã thay đổi ở tab khác", không gọi `/api/auth/logout`, không gửi thêm input nào cho nhân vật của A | E2E 2 tab cùng browser context (`e2e/two-players.spec.ts`): tab 1 bị ép refresh lúc nối lại bằng một `connect_error AUTH_EXPIRED` giả trên route WebSocket thay cho `ACCESS_TOKEN_TTL_SEC` nhỏ ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-314); nhánh refresh chủ động do unit `api-client.spec.ts` kiểm; QA MP-11 | D-27 |
| NT1-49 | Socket `/game` từ chối handshake đúng mã `connect_error` theo [PROTOCOL.md](PROTOCOL.md) mục 2.2–2.3 (các trường khác của `auth` hợp lệ): thiếu `token`, token sai định dạng, sai chữ ký (ký bằng secret khác), `alg: none` → `AUTH_INVALID`; token hết hạn → `AUTH_EXPIRED`; token của `sid` đã thu hồi (sau đăng xuất) → `AUTH_INVALID`; `protocolVersion` khác `PROTOCOL_VERSION` hoặc `clientVersion` thấp hơn `MIN_CLIENT_VERSION` → `PROTOCOL_MISMATCH`; `characterId` không phải UUID, thuộc tài khoản khác hoặc đã xoá mềm → `CHARACTER_NOT_FOUND`; tài khoản `BANNED` với JWT hợp lệ → `ACCOUNT_BANNED` (JWT sai của tài khoản `BANNED` vẫn là `AUTH_INVALID`, không lộ trạng thái tài khoản); map đã lưu của nhân vật đã có đủ `MAX_INSTANCES_PER_MAP` khu và khu nào cũng đầy (test hạ `MAP_INSTANCE_CAPACITY`, `MAX_INSTANCES_PER_MAP` qua env) → `SERVER_FULL`; Redis dừng (`docker compose stop redis` hoặc `REDIS_URL` trỏ cổng đóng) → `INTERNAL` (fail-closed, A-51), Redis có lại thì kết nối được. Mỗi trường hợp: client không nhận event nào (không `session:welcome`, `map:enter`, `world:snapshot`), server không tạo entity, không ghi `presence:acc:{accountId}`, Socket.IO client không tự kết nối lại (`socket.active === false`); chạy lại toàn bộ với transport chỉ polling (`transports: ['polling']`) cho cùng mã và cùng kết quả | Integration `gateway-handshake` (websocket và polling); QA MP-01, AC-18 | [PROTOCOL.md](PROTOCOL.md) mục 2.2, 2.3; D-10, D-12; A-51 |
| NT1-50 | Đăng xuất (`POST /api/auth/logout` kèm cookie `dw_rt` và `Origin` hợp lệ, [PROTOCOL.md](PROTOCOL.md) mục 10.5) → 204, cookie `dw_rt` bị xoá (`Max-Age=0`); gửi lại cookie cũ tới `POST /api/auth/refresh` → 401 `REFRESH_INVALID`; access token cũ còn hạn gọi API → 401 `AUTH_INVALID` ngay ở request đầu tiên sau đăng xuất (không chờ token hết hạn; `auth:revoked:sid:{sid}` TTL 905 s); đăng xuất ở một tab trong khi tab khác dùng chung cookie đang chơi → socket của phiên đó nhận `kicked { reason: 'SESSION_REVOKED' }` ≤ 1 s ([PROTOCOL.md](PROTOCOL.md) mục 5.15), nhân vật được lưu và gỡ, kết nối lại bằng access token cũ → `connect_error` `AUTH_INVALID`; phiên khác của cùng tài khoản (`sid` khác, đăng nhập ở trình duyệt khác) vẫn refresh được; gọi đăng xuất lần nữa vẫn 204 | Integration `apps/server/test/auth-refresh.int-spec.ts` (phần REST: 204, xoá cookie, refresh bằng cookie cũ 401 `REFRESH_INVALID`, access token cũ 401 `AUTH_INVALID` ngay, TTL `auth:revoked:sid` 905 s, phiên khác vẫn refresh, gọi lại 204) + `apps/server/test/gateway-session.int-spec.ts` (socket cùng `sid`: `kicked SESSION_REVOKED` ≤ 1 s tính từ lúc gửi đăng xuất, dòng `characters` được lưu đúng map và vị trí, entity bị gỡ, kết nối lại bằng access token cũ → `AUTH_INVALID`; [ASSUMPTIONS.md](ASSUMPTIONS.md) A-364); QA AUTH-11, AC-15 | D-12, D-30; [PROTOCOL.md](PROTOCOL.md) mục 8.6 |
| NT1-51 | Lưu vị trí khi người chơi thoát: nhân vật đứng yên trên nền ở `windy_meadow` (đã qua portal, khác spawn `default` của `dawn_village`) rồi thoát theo một trong 3 cách: (a) đăng xuất trong Cài đặt; (b) đóng tab (`socket.disconnect()` trong `pagehide`, lý do `client namespace disconnect`, D-26); (c) mất kết nối mà gói DISCONNECT không tới server (test đóng transport phía client như NT1-30) và chờ quá grace 10 s. Đăng nhập lại, chọn cùng nhân vật → `map:enter` có `mapId` = `windy_meadow`, `spawn` lệch vị trí server ngay trước khi thoát **≤ 1 tile (32 px)**; dòng `characters` đã có vị trí lúc thoát ≤ 1 s sau khi ngắt ở (a), (b) và ≤ 1 s sau khi hết grace ở (c); 10/10 lần mỗi cách | `e2e/settings.spec.ts` (a), `e2e/reconnect.spec.ts` (b) (c) (so `__DW_DEBUG__.self.server` trước khi thoát với `map:enter` sau khi vào lại) + integration `persistence` (đọc DB); QA MP-13 | D-10, D-26; [DATABASE.md](DATABASE.md) mục 11.4 |

Truy vết quyết định → tiêu chí: D-01 → NT1-23; D-02 → NT1-31; D-03 → NT1-01..03; D-04 → NT1-05; D-05 → NT1-38; D-06 → NT1-22; D-07 → NT1-34; D-08 → NT1-28; D-09 → NT1-16, NT1-26, NT1-27; D-10 → NT1-29, NT1-30, NT1-49, NT1-51; D-11 → NT1-32; D-12 → NT1-10, NT1-49, NT1-50; D-13 → NT1-08, NT1-09, NT1-11; D-14 → NT1-12; D-15 → NT1-13..15; D-16 → NT1-33; D-17 → NT1-02, NT1-42; D-18 → NT1-40; D-19 → NT1-39; D-20 → NT1-41; D-21 → NT1-43; D-22/D-23/D-25 → NT1-44; D-24 → NT1-45; D-26 → NT1-30, NT1-51; D-27 → NT1-48; D-28 → NT1-29; D-29 → NT1-19, NT1-28; D-30 → NT1-11, NT1-29, NT1-50; D-31 → NT1-12; D-32 → NT1-27; D-33 → NT1-01, NT1-03; D-34 → NT1-33; D-35 → NT1-28, NT1-30; D-36 → NT1-28; D-37 → NT1-33; D-38 → NT1-19; D-39 → NT1-30; D-40 → NT1-15, NT1-34; D-41 → NT1-44; D-42 → NT1-13, NT1-41; D-46 → NT1-41; D-47 → NT1-44; D-43 (chi tiết của D-12) → NT1-02, NT1-10, NT1-12; D-44 (chi tiết của D-13, D-43) → NT1-08; D-45 → NT1-34; D-49 (cách đo D-01) → NT1-23; D-52 (cách kiểm D-02 và mã thoát) → NT1-31; D-54 (đồng hồ vẽ `renderTick`, thay một vế của D-49) → NT1-23; D-55 (lịch nối lại trong grace) → NT1-30; D-57 (cách tính lượt gate đỏ do WebKit, bổ sung D-56) → NT1-05.

**Test bắt buộc GĐ1**

- Unit — `pnpm test:unit`, không cần Docker:
  - `packages/shared/src/physics/player-physics.spec.ts`, `player-physics.golden.spec.ts` (golden run 10.000 bước đọc từ `physics/__fixtures__/golden-run.json`, cùng fixture với `e2e/physics-parity.spec.ts`), `collision-grid.spec.ts`, `aabb.spec.ts` (coverage `physics/**` ≥ 90%).
  - `packages/shared/src/map/parse-tiled-map.spec.ts`, `validate-map.spec.ts` (fixture lỗi + 2 map thật).
  - `packages/shared/src/protocol/schemas.spec.ts`; `character/name-rules.spec.ts`, `character/reserved-names.spec.ts`, `character/stats.spec.ts`; `race/races.spec.ts`.
  - `apps/server/src/modules/auth/refresh-token.spec.ts` (D-43: định dạng `v1.{sid}.{gen}.{nonce}.{mac}`, MAC sai, so hằng thời gian, `gen` ở biên).
  - `apps/server/src/modules/movement/input-processor.spec.ts` (D-35: token bucket 30/giây sức chứa 60, hàng đợi 20 bỏ lặng lẽ, ngân sách 25 bắt đầu 5, không step ≤ 10 tick rồi trung tính, `INPUT_OVER_BUDGET` sau 2 s; seq); `world/aoi-grid.spec.ts`, `world/drift-corrected-scheduler.spec.ts` (đồng hồ giả, 20 ± 1 Hz; bỏ tick thì `tick` vẫn bám đồng hồ và `onSkip` cộng ngân sách), `world/snapshot-builder.spec.ts` (delta, keyframe, trường công khai).
  - `apps/client/src/` (đặt cạnh code): `game/systems/prediction-system.spec.ts`, `game/systems/interpolation-system.spec.ts`, `net/clock-sync.spec.ts`, `net/api-client.spec.ts` (refresh một lần cho nhiều 401 đồng thời; tab đổi tài khoản thì đăng xuất, D-27), `input/keyboard-controls.spec.ts`, `input/joystick.spec.ts`.
  - `tools/copyright-scan/scan.spec.ts` (chuẩn hoá bỏ dấu, không phân biệt hoa thường, bỏ qua đúng `docs/LEGAL.md`).
  - Từ M5: `tools/bundle-scan/*.spec.mjs` (quét bundle, secret, CLI, cảnh báo bản build cũ; `d18-contract.spec.mjs` đối chiếu `D18_TEST_IDS`, `D18_DEBUG_FIELDS` với dòng D-18 của DECISIONS.md); `packages/shared/src/protocol/wire-bytes.spec.ts`, `dev-metrics.spec.ts` (P1-35); `tools/load-bot/src/*.spec.ts` (tham số, env, dải, RNG, hành vi, lịch chat, thống kê và luật p99, FPS và số người trong khung hình, phán định, hợp đồng báo cáo; chạy trong `pnpm test:unit`, không cần Docker).
- Integration — nhóm `pnpm test:e2e`, cần Docker, DB `dragonworld_test`, Redis `/1` (D-04): `apps/server/test/` `config`, `health`, `auth`, `auth-guards` (JwtAuthGuard, RolesGuard, `@CurrentAuth`), `auth-refresh` (xoay vòng, dùng lại, đăng xuất, bảo trì), `auth-lockout` (kể cả refresh vẫn 200 khi đang khoá tạm, D-44), `password-reset` (đọc API Mailpit), `server-status`, `characters`, `dev-tools` (kể cả `GET /api/dev/metrics` → 404 khi tắt cờ), `dev-metrics` (P1-35, NT1-39: `GET /api/dev/metrics` không cần Bearer, đúng `DevMetricsResponseSchema`, socket/khu/entity theo room, byte và packet từng client khớp số đo phía client, công thức `engineFrameBytes` khớp byte TCP thật qua proxy đếm, query sai → 400), `gateway-handshake`, `gateway-session` (NT1-10, NT1-11, NT1-50 phía socket: dùng lại token cũ, đặt lại mật khẩu, đăng xuất → socket của phiên nhận `kicked SESSION_REVOKED`), `gateway-multiplayer` (2 client thấy nhau, AOI; socket đang mở không bị ngắt khi tài khoản bị khoá tạm, NT1-08, D-44), `portal` (kể cả nhánh `minLevel` không đạt, dùng map fixture có `minLevel` > 1; nhánh map đích đầy với `MAP_INSTANCE_CAPACITY=1`, `MAX_INSTANCES_PER_MAP=1`; respawn giữ nguyên khu; D-38; M5: NT1-25 người ở map cũ thấy despawn ≤ 1 s theo tick server và giờ nhận, hai map không nhận snapshot/spawn/chat của nhau, A-370), `chat`, `anti-abuse`, `input-abuse` (M5: NT1-28 phần input trên socket thật: token bucket → `RATE_LIMITED` tính ≤ 1 lần/1000 ms, tràn hàng đợi 20 bỏ input cũ nhất lặng lẽ, `INPUT_OVER_BUDGET` sau 2 s, flood 1000 input/s ở `windy_meadow` ≤ 2310 px với lượt đối chứng ≥ 2090 px, ngưỡng mặc định kick ở giây 5–6, phát lại seq không thêm quãng đường, `__proto__` + log có cấu trúc, biên 1024/1025 byte; A-372, A-373), `snapshot-rate` (M5: NT1-27 bộ ghi frame 12 s, đặt `DW_SNAPSHOT_RECORD_S=60` cho 60 s của QA MP-18, A-371), `reconnect`, `persistence` (đóng app bình thường, giả lập sập, người chơi đăng xuất hoặc đóng tab theo NT1-51), `persistence-process` (M4: NT1-31 với bản build `dist/main.js` chạy làm tiến trình con, sập thật và tắt êm qua IPC, A-301; M5, D-52: tắt êm lưu đủ → `shutdown.complete { unsaved: 0, exitCode: 0 }`, mã thoát 0; tắt êm khi PostgreSQL chết (cắt `TcpProxy`) → vẫn `kicked SERVER_SHUTDOWN`, log error `persistence.unsaved_on_shutdown` đúng nhân vật, `shutdown.complete { unsaved: 1, exitCode: 1 }`, mã thoát 1 < 15 s), `observer` (M4: NT1-24, NT1-26 phía server), `seed-bots` (NT1-41: chạy lại không trùng; nhân vật bot tạo qua đường seed nội bộ, người chơi tạo `bot123` → `NAME_RESERVED`, D-42) — đuôi `.int-spec.ts`.
- E2E Playwright — nhóm `pnpm test:e2e`: `e2e/full-flow.spec.ts` (đăng ký → tạo nhân vật → vào game → di chuyển, kiểm **vị trí do server xác nhận** đổi → qua portal), `two-players.spec.ts` (thấy nhau, biến mất khi đổi map, 2 tài khoản cùng trình duyệt theo NT1-48; D-01 ở `smoothness.spec.ts`, chat ở `chat.spec.ts`), `mobile-landscape.spec.ts`, `no-fake-elements.spec.ts`, `reconnect.spec.ts`, `physics-parity.spec.ts`; từ M2 thêm `e2e/auth.spec.ts` (đăng ký qua modal điều khoản, đăng nhập có/không ghi nhớ, đăng xuất, sai mật khẩu, khoá tạm, quên/đặt lại mật khẩu qua Mailpit, thông báo bảo trì/sự kiện) và `e2e/characters.spec.ts` (xem trước, 3 tộc × giới tính, giới hạn 3, trùng tên, xoá gõ lại tên; từ M5 thêm test nhân vật nữ `@sla`: preview đổi ≤ 100 ms đo trong trang, sprite trong game và ở người chơi khác cùng texture key `_g1`, NT1-15). Từ M3 thêm `e2e/world-hud.spec.ts` (HUD khớp tuyệt đối `player:stats`, công cụ dev ≤ 500 ms, bảng EXP), `world-presence.spec.ts` (người khác và chấm mini-map, đóng tab), `world-controls.spec.ts` (tốc độ chạy/đi bộ theo input đã được ack, đỉnh nhảy, mất focus, cửa sổ khoá phím), `world-camera.spec.ts` (zoom phủ kín, parallax), `world-portal.spec.ts` (portal ≤ 2 s, 10 vòng không rò texture, rơi hố `windy_meadow` hồi sinh cùng khu), `world-audio.spec.ts` (mở khoá âm thanh, sfx) và `world-prediction.spec.ts` (2 phút, `@perf`, chỉ chạy ở `pnpm test:perf`); `mobile-landscape.spec.ts` có phần M3 (joystick, `btn-jump`, `btn-menu`, chặn cử chỉ, lớp phủ xoay, toàn màn hình). Từ M4 thêm `e2e/two-players.spec.ts` (NT1-22, NT1-24, NT1-25, NT1-48), `smoothness.spec.ts` (NT1-23, `@perf`), `world-aoi.spec.ts` (NT1-26), `chat.spec.ts` (NT1-32, NT1-35), `settings.spec.ts` (NT1-34, NT1-51 (a), đăng xuất lỗi), `reconnect.spec.ts` (NT1-30, NT1-51 (b) (c), máy chủ khởi động lại, refresh 503; từ M5 thêm refresh trả lời sau 20 s và mất phản hồi refresh sau khi server đã xoay — QA-P1-14), `kicked.spec.ts` (NT1-29, AR-16), `no-fake-elements.spec.ts` (NT1-34), `mobile-touch-cdp.spec.ts` (NT1-36 phần kéo/đa chạm; NT1-35 và QA-P1-15 chat cảm ứng) và `system-notice-layout.spec.ts` (QA-P1-11). Từ M5 có `e2e/full-flow.spec.ts` (P1-52: đăng ký và tạo nhân vật qua giao diện, vào game ở spawn mặc định của `dawn_village`, vị trí do server xác nhận đổi đúng số bước `stepPlayer` của input đã ack, đi bộ tới portal sang `windy_meadow`, không có `move:input` từ `map:enter` tới ack ok của `map:ready`, `GET /api/characters` trả `mapId` mới; không tag, số đo chỉ để tham khảo, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-368), `e2e/physics-parity.spec.ts` (NT1-17: golden run 10.000 bước trùng khít fixture trong Chromium, Firefox, WebKit, cả bản gói không minify và bản minify, đối chiếu thêm với bản build CJS `packages/shared/dist` mà server chạy, A-367) và `e2e/debug-contract.spec.ts` (NT1-40: hợp đồng `__DW_DEBUG__` và 23 `data-testid` của D-18, A-374); `two-players.spec.ts` đo NT1-25 từ tick server lúc A chạm cổng (A-369); `mobile-landscape.spec.ts` thêm ca chạm `btn-jump` lúc đang gõ chat thì hết gõ và nhảy ngay (QA-P1-15). Các spec mới của M5 chạy cả ba trình duyệt, không có ngoại lệ A-350. Vòng sửa sau nghiệm thu GĐ1 thêm `e2e/network-cut.spec.ts` (NT1-30 cắt mạng thật 5 s: mọi lần thử trong lúc cắt bị từ chối ngay; ma trận độ dài cắt tuỳ chọn `DW_CUT_MATRIX`, chọn bằng `--grep "ma trận"`; cả ba trình duyệt; QA-P1-16, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-387); test NT1-30 cũ của `reconnect.spec.ts` thành biến thể "mạng treo". Phạm vi trình duyệt: mọi spec chạy Chromium, Firefox, WebKit, trừ các ngoại lệ có lý do kỹ thuật ở [ASSUMPTIONS.md](ASSUMPTIONS.md) A-350 (`mobile-touch-cdp.spec.ts` chỉ Chromium; WebKit của Playwright trên Windows bỏ phần cần Web Audio; đóng tab trên Firefox/WebKit chấp nhận đường dự phòng LINKDEAD khi trình duyệt dỡ trang mà gói `41/game` không tới server, Chromium luôn đòi gỡ ngay). Gate chỉ kiểm hành vi; test tag `@sla` có phần đo, kiểm với giới hạn chống treo ở gate và với đúng ngưỡng ở `pnpm test:perf`; test `@perf` chỉ chạy ở `pnpm test:perf` (A-349); mọi spec màn Game dùng fixture `e2e/support/fixtures.ts` để không để lại entity `LINKDEAD` (A-314).
- Tải (chạy tay, không thuộc `pnpm test`): `pnpm bots --count 20 --map dawn_village --duration 300 --spread 600` (NT1-38, trình quan sát desktop) và `pnpm bots --count 30 --map dawn_village --duration 300 --spread 600 --observer mobile` (NT1-37). Kết quả `load-results/<UTC>-<map>-c<N>-<observer>.json` (`dw-load-report/1`) được chép vào `docs/reports/phase-1/` rồi đính vào báo cáo.
- Quét bundle (chạy tay, không thuộc `pnpm test`): `pnpm scan:bundle` (NT1-40, NT1-46); không chạy cùng lúc với Playwright, chép `test-results/bundle-scan.json` trước lượt Playwright kế tiếp ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-375).

**Rủi ro & giảm thiểu**

| Mã | Rủi ro | Mức | Giảm thiểu |
|---|---|---|---|
| R1-01 | `pnpm setup` là lệnh có sẵn của pnpm 9 (cấu hình `PNPM_HOME`) và được ưu tiên hơn script cùng tên trong `package.json`, nên script khởi tạo đặt tên `setup` sẽ không chạy | Cao | **Đã xử lý bằng D-33:** script khởi tạo tên là `bootstrap` (`pnpm bootstrap`). P1-04 vẫn kiểm trên clone sạch rằng `pnpm bootstrap` chạy đúng script của dự án |
| R1-02 | `setTimeout` trên Windows có độ phân giải khoảng 15,6 ms làm tick dao động | Trung bình | Scheduler bù trôi theo `performance.now()`; nếu trễ thì chạy bù tối đa `MAX_CATCH_UP_TICKS = 3` tick ([ARCHITECTURE.md](ARCHITECTURE.md) mục 8.3, AR-24), chậm hơn thì bỏ tick và tăng metric `tick.skipped`; đo ngay từ M3 |
| R1-03 | Vật lý lệch giữa Node và trình duyệt làm reconciliation chỉnh liên tục | Trung bình | Chỉ dùng phép tính cơ bản (A-29); golden run chạy ở Node, Chromium, Firefox và WebKit (`physics-parity.spec.ts`) |
| R1-04 | Bot tải chạy cùng máy với server làm méo số đo | Trung bình | Bot chạy tiến trình riêng; báo cáo kèm CPU/RAM; tải lớn ở GĐ9 |
| R1-05 | Không có thiết bị iOS/Android thật, không đo được mạng di động (G-29) | Trung bình | Giả lập CDP (A-36, A-37); kiểm thiết bị thật ở GĐ9; WebKit của Playwright (cài theo NT1-05) |
| R1-06 | Safari iOS trên iPhone không hỗ trợ Fullscreen API cho phần tử thường; thanh địa chỉ đổi chiều cao viewport | Trung bình | Ẩn nút toàn màn hình khi không hỗ trợ (D-07); dùng `100dvh` và safe-area |
| R1-07 | Native/binary dependency (argon2, Prisma engine) cài lỗi trên Windows hoặc sau proxy | Thấp | `@node-rs/argon2` có bản build sẵn; README ghi cách cấu hình proxy cho Prisma |
| R1-08 | QA thay đổi `qa/package.json` làm đổi `pnpm-lock.yaml` | Thấp | Đội dev không sửa `qa/` (D-21); báo QA khi lockfile đổi do workspace `qa` |
| R1-09 | Trùng cổng giữa stack dev (3000/5173), stack e2e và stack riêng của QA (ví dụ 3100/5273) | Thấp | Stack e2e dùng cổng mặc định 3001/5180, đổi được bằng env `DW_E2E_SERVER_PORT` / `CLIENT_PORT` (QA-P1-05); chạy song song với lượt e2e khác cần bản checkout và DB, Redis test riêng ([ARCHITECTURE.md](ARCHITECTURE.md) mục 15.3); `reuseExistingServer: false` |
| R1-10 | Rate limit chặn test e2e và bot | Trung bình | Bot dùng tài khoản seed (D-20); `webServer` của e2e nới ngưỡng `RL_*` qua env |
| R1-11 | Tab chạy nền rồi quay lại, client dồn input | Thấp | Client giới hạn số bước bù; server có ngân sách di chuyển tối đa 25 bước, tổng bước ≤ số tick + 5 (D-35); QA WLD-13 |
| R1-12 | Server dùng bản build CJS của shared, client dùng source: dễ lệch khi quên build | Trung bình | `pnpm dev` chạy shared watch trước server (A-30); `pnpm typecheck` kiểm cả hai phía |
| R1-13 | Phình phạm vi, thêm UI cho tính năng chưa có logic | Trung bình | `no-fake-elements.spec.ts` chạy trong `pnpm test`; review theo D-07 |

### 3.2 GĐ2 — Chiến đấu cơ bản + quái

**Mục tiêu.** Vòng lặp chơi đầu tiên: đánh quái ở `windy_meadow` → nhận EXP và vàng → lên cấp → phân phối tiềm năng; hồi HP/KI; chết và hồi sinh. Mọi kết quả chiến đấu do server tính.

**Phạm vi**
- Đánh thường: client gửi ý định `combat:attack` (phím J, nút đánh trên mobile, chuột chọn mục tiêu); server kiểm hồi chiêu (đề xuất 500 ms), hộp va chạm trước mặt theo `FACING_LEFT`, vùng an toàn; công thức trong `apps/server/src/modules/combat/` theo [MASTER_SPEC.md](MASTER_SPEC.md) Phần 7 (RNG phía server, có seed khi test); phát `combat:hit` (sát thương, chí mạng, trượt), `entity:hp`; animation `ATTACK`, `HURT`; số sát thương bay lên và nháy trắng mục tiêu dùng pool.
- Kỹ năng khởi đầu: mỗi tộc 1 kỹ năng (id nháp `HUMAN_COMBO_STRIKE`, `SPIRIT_RUNE_BOLT`, `BLOOD_REND` theo MASTER_SPEC Phần 4.3; tên hiển thị là nháp, A-21), phím K và 1 nút trên mobile, tốn KI, có hồi chiêu, anim `SKILL`; định nghĩa trong config `packages/shared/src/skill/starter-skills.ts`, chuyển sang `skill_templates` ở GĐ5.
- Quái: bảng `monster_templates`, `map_spawns` (seed từ `packages/shared/content/seed/`); ≥ 3 loại quái nguyên bản trong vùng `combat` của `windy_meadow`; AI 7 trạng thái (`IDLE`, `PATROL`, `CHASE`, `ATTACK`, `RETURN`, `DEAD`, `RESPAWN`) bao phủ 8 hành vi ở MASTER_SPEC Phần 8, quyết định AI 10 Hz, vật lý mỗi tick bằng cùng collision grid; quái "ngủ" khi không có người chơi lân cận; tối đa 60 quái hoạt động mỗi instance; quái gửi qua `entity:spawn` `kind: 'monster'` và `world:snapshot`.
- EXP, cấp, sức mạnh, tiềm năng: `player:exp`; lên cấp theo bảng EXP trong `config/progression.ts` (bảng tạm của D-37 được chốt lại ở GĐ2); mỗi EXP cộng cùng lượng vào `power` và `potential` (A-05); phân phối tiềm năng vào HP/KI/ATK/DEF bằng event đề xuất `player:allocate` (ack); cửa sổ Thông tin nhân vật có phân phối tiềm năng.
- Hồi HP/KI ngoài trạng thái chiến đấu (bật khi gây/nhận sát thương, tắt sau 5 giây), Linh Tộc +50% hồi KI; đề xuất thêm cờ `IN_COMBAT=8`, `DEAD=16` vào `flags`.
- Chết và hồi sinh: HP về 0 → `entity:die`, anim `DIE`, khoá điều khiển; nút "Hồi sinh" → `player:revive` với `mode: 'town'` → về spawn an toàn (hồi sinh tại chỗ `mode: 'here'` chỉ có khi có vật phẩm hồi sinh từ GĐ3 trở đi; chưa có thì không hiện lựa chọn đó, D-07) (map property mới `respawnMap`/`respawnSpawn`, mặc định `dawn_village`/`default`) với 50% HP/KI, `map:enter` lý do `respawn`, anim `REVIVE`; GĐ2 không phạt EXP khi chết.
- Vàng từ quái cộng cho người hạ gục, ghi DB ngay bằng `UPDATE characters SET gold = gold + $n` ngoài tick rồi mới cập nhật RAM và `player:stats` (autosave không bao giờ ghi `gold`, [ARCHITECTURE.md](ARCHITECTURE.md) mục 8.5); `currency_ledger` và transaction có sổ cái bắt đầu từ GĐ3 (A-54).
- Rơi xuyên platform một chiều bằng DOWN+JUMP (bit `DOWN=32` đã dự trữ, A-08).
- Bot tải biết đánh quái.

**Việc mang từ GĐ1 sang** (đề xuất của đội dev và QA ngày 26/12/2026, chưa phải quyết định trừ mục ghi mã D-xx; chốt ở bước "Lập kế hoạch" của GĐ2)
- `pnpm bots` in thêm p50 và p95 của thời gian tick, bên cạnh p99 (đã chốt ở D-56 ý (2)).
- Thay vế (a) của NT1-23 (đề xuất của QA, `docs/qa/P1-ACCEPTANCE.md` mục K2). Sau D-54, đồng hồ vẽ giữ mẫu trong 75–125 ms theo cấu trúc nên vế này luôn đạt. Hai số đo thay thế: `holdMs` và `jumps` của đồng hồ vẽ trong cửa sổ 2 phút; độ muộn của snapshot so với nhịp 50 ms (p99, lớn nhất). Đổi tiêu chí và đặt ngưỡng cần D-xx mới.
- Sửa đồng hồ vẽ khi tick từ 2^25, tức server chạy liên tục khoảng 19,4 ngày (A-385), kèm unit test với tick lớn.
- Tìm nguyên nhân vế (c) của NT1-23, hai trang cùng đứng hình (A-389): chưa có sửa mã, trên mã có D-54 trượt 2 trong 29 lượt đo của hai đội. Dùng phép đối chứng trang trống của QA (`qa/e2e/g2-raf-control.mjs`) để biết nguyên nhân nằm trong hay ngoài game.

**Ngoài phạm vi:** rơi vật phẩm và nhặt đồ (GĐ3); hệ kỹ năng đầy đủ, học kỹ năng, L và các ô kỹ năng khác (GĐ5); boss, đệ tử (GĐ5); đánh người chơi khác (GĐ7); bù trễ bằng tua lại vị trí (cân nhắc ở GĐ9).

**Deliverables:** `apps/server/src/modules/combat/`, `apps/server/src/modules/monster/`; `packages/shared/src/skill/starter-skills.ts`, `packages/shared/content/seed/monsters.json`, `map-spawns.json`; migration GĐ2 (`monster_templates`, `map_spawns`; các cột `hp_points`, `ki_points`, `atk_points`, `def_points` đã có từ migration GĐ1 theo DATABASE.md); client `game/entities/monster-view.ts`, `game/systems/combat-fx-system.ts` (pool), `features/combat/`, nút đánh + ô kỹ năng khởi đầu trên HUD, cửa sổ nhân vật có phân phối tiềm năng; cập nhật PROTOCOL/DATABASE/ASSETS; README "Hướng dẫn chạy GĐ2".

**Tiêu chí nghiệm thu đo được** (NTC-01..06 cộng):
1. **NT2-01** — Payload `combat:attack` kèm trường `damage`, `hp`, `targetHp` bị từ chối schema; 1000 đòn với seed RNG cố định cho kết quả trùng golden file.
2. **NT2-02** — Gửi 10 `combat:attack` trong một chu kỳ hồi chiêu → đúng 1 đòn được xử lý, 9 ack `{ ok: false, code: 'COOLDOWN' }`; 1000 lệnh/giây → tính vi phạm D-08, sát thương mỗi giây không tăng.
3. **NT2-03** — Mục tiêu ngoài hộp va chạm quá dung sai 8 px → không trúng; đòn trong vùng `safe` → `SAFE_ZONE`, 0 sát thương.
4. **NT2-04** — AI: unit test cho từng chuyển trạng thái; quái bị kéo xa điểm gốc quá 600 px quay về và hồi đầy HP ≤ 5 s; hồi sinh sau `respawnMs` (của `map_spawns`, NULL thì lấy của `monster_templates`) ± 1 tick.
5. **NT2-05** — Số quái hoạt động mỗi instance ≤ 60; instance không có người chơi → 0 quái chạy AI (đọc từ metrics).
6. **NT2-06** — Hạ quái → `player:exp` bằng EXP của template; lên cấp đúng ngưỡng bảng EXP; `power` và `potential` tăng đúng lượng EXP; giá trị còn sau tắt server bình thường (D-02).
7. **NT2-07** — Phân phối tiềm năng: xin quá số `potential` hiện có → `INSUFFICIENT_POTENTIAL`; 20 request song song không tiêu quá số tiềm năng; chỉ số dẫn xuất cập nhật qua `player:stats`.
8. **NT2-08** — Sau 5 s ngoài chiến đấu HP/KI tăng đúng tốc độ cấu hình trong `stats.ts` (± 1 tick); trong chiến đấu không hồi.
9. **NT2-09** — HP = 0 → mọi client trong AOI nhận `entity:die` ≤ 100 ms trên localhost; người chết không di chuyển, không tấn công; hồi sinh đúng map/spawn với 50% HP/KI.
10. **NT2-10** — Quái chuyển động đạt D-01 (không bước nhảy > 32 px giữa 2 frame); số sát thương hiện trên mọi màn hình trong AOI.
11. **NT2-11** — 20 bot đánh quái + 60 quái trên 1 instance trong 5 phút: tick 20 ± 1 Hz, p99 ≤ 25 ms, ≤ 25 KB/s xuống mỗi client; số GameObject của client không tăng quá 5% sau phút đầu (pool hoạt động).
12. **NT2-12** — DOWN+JUMP trên platform một chiều thì rơi xuống; trên tile rắn thì không xuyên; coverage `physics/**` vẫn ≥ 90%.
13. **NT2-13** — Mobile 740×360: nút đánh và nút kỹ năng ≥ 48×48 px, không chồng joystick; giữ joystick + chạm nút đánh đồng thời hoạt động.

**Test bắt buộc:** unit công thức sát thương, máy trạng thái AI, hồi phục, EXP/cấp, rơi xuyên platform; integration `combat`, `monster-ai`, `death-revive`, `allocate` (2 socket); e2e `e2e/combat-flow.spec.ts` (hạ quái → EXP → lên cấp → phân phối tiềm năng); tải 20 bot + 60 quái.

**Rủi ro & giảm thiểu**
- R2-01 AI quái làm tăng thời gian tick → AI 10 Hz, quái ngủ theo ô lưới AOI, đo p99 sau mỗi loại quái mới.
- R2-02 Trúng/trượt thấy không công bằng khi trễ mạng → dung sai 8 px, kiểm tầm bằng vị trí server; tua lại vị trí để GĐ9 nếu số đo cần.
- R2-03 BigInt làm chậm đường nóng → chỉ cập nhật `exp`, `power`, `potential` khi có sự kiện, không tính mỗi tick.
- R2-04 Cân bằng chỉ số sai → bảng số liệu ở seed JSON, chỉnh được không đổi code.

### 3.3 GĐ3 — Vật phẩm, túi đồ, trang bị

**Mục tiêu.** Hệ vật phẩm bền vững, không thể nhân đôi; túi đồ dạng lưới; trang bị đổi chỉ số phía server; quái rơi đồ; tiền tệ có sổ cái.

**Phạm vi**
- Bảng `item_templates`, `item_instances`, `item_ledger`, `currency_ledger` (theo [DATABASE.md](DATABASE.md)); seed template từ `packages/shared/content/seed/items.json`.
- 9 loại: áo, quần, găng, giày, trang sức (5 ô trang bị), tiêu hao, nhiệm vụ, đặc biệt, nguyên liệu nâng cấp; thuộc tính: Item ID, tên, icon, mô tả, độ hiếm (5 bậc nháp), chỉ số, giá trị, loại, điều kiện dùng (cấp, tộc).
- Túi đồ 40 ô (8 × 5, MASTER_SPEC Phần 10); `inv:snapshot` khi vào game, `inv:changed` sau mỗi thay đổi.
- Thao tác: `inv:use`, `inv:equip`, `inv:unequip`, `inv:drop` (= huỷ vật phẩm, ghi ledger, A-12), `inv:sell` (bán nhanh cho hệ thống), `inv:lock`, `inv:sort`, `inv:move`; mỗi request mang `requestId` uuid, idempotent qua Redis `idem:{requestId}` 5 phút; hàng đợi tuần tự theo nhân vật; `prisma.$transaction`, cột `version` cho optimistic lock, khoá dòng theo id tăng dần.
- Rơi đồ: bảng rơi của `monster_templates`; đồ rơi chỉ ở RAM (`loot:spawn`, A-56), đề xuất ưu tiên người hạ gục 30 s, biến mất sau 60 s; `loot:pickup` (khoảng cách ≤ 64 px) tạo dòng DB trong transaction.
- Tiền tệ: `gold` qua `currency_ledger`, trừ bằng update có điều kiện `WHERE gold >= amount`; ghi DB trước rồi mới cập nhật RAM.
- Tiêu hao: bình hồi HP/KI hồi một phần (đề xuất 30% trong 3 s) với hồi chiêu dùng (đề xuất 10 s), không hồi đầy tức thì (LEGAL.md mục 4).
- UI: nút túi đồ + phím I; lưới 40 ô, ô trang bị, tooltip/cửa sổ chi tiết (chạm để xem, không phụ thuộc hover), kéo thả bằng chuột và chạm giữ; trang bị hiển thị trên sprite (lớp màu/phụ kiện thủ tục cho cả hai dáng nam/nữ theo D-40, ghi ở ASSETS.md).
- Đối soát: lệnh `pnpm ledger:check` và job mỗi giờ so `item_ledger` với `item_instances`, `currency_ledger` với `gold`; `pnpm db:backup` (pg_dump dev).

**Ngoài phạm vi:** cửa hàng NPC, kho đồ `STORAGE` qua NPC (GĐ4); giao dịch (GĐ7); nâng cấp (GĐ7); vứt đồ ra đất cho người khác nhặt (không làm, A-12).

**Deliverables:** `apps/server/src/modules/item/`, `inventory/`, `equipment/`; `packages/shared/src/item/` (type, luật xếp chồng, điều kiện dùng); seed `items.json`; migration GĐ3 (gồm CHECK `quantity > 0` bằng SQL thô, unique `(ownerCharacterId, location, slot)`); `tools/ledger-check/`; script `pnpm db:backup`; client `features/inventory/`; README "Hướng dẫn chạy GĐ3".

**Tiêu chí nghiệm thu đo được** (NTC-01..06 cộng):
1. **NT3-01** — 100 request cùng `requestId` gửi song song → đúng 1 lần áp dụng, 99 lần trả lại kết quả đã lưu, ledger có đúng 1 dòng.
2. **NT3-02** — 2 request khác `requestId` cùng bán một vật phẩm → 1 thành công, 1 bị từ chối; vàng cộng đúng một lần.
3. **NT3-03** — Bot thực hiện 1000 thao tác túi đồ ngẫu nhiên, kill cứng server ngẫu nhiên 10 lần: `pnpm ledger:check` 0 chênh lệch; không vật phẩm nào ở 2 vị trí; ràng buộc unique và CHECK không bị vi phạm.
4. **NT3-04** — Trang bị/tháo đổi chỉ số dẫn xuất phía server (thấy qua `player:stats` và sát thương); không đạt cấp/tộc → `REQUIREMENT_NOT_MET`.
5. **NT3-05** — Đồ khoá không vứt, không bán được; stack không vượt `maxStack` của template.
6. **NT3-06** — Đồ rơi: người khác nhặt trong 30 s đầu → `LOOT_RESERVED`; sau 30 s ai cũng nhặt được; biến mất sau 60 s; túi đầy → `INVENTORY_FULL`, đồ còn trên đất.
7. **NT3-07** — Thao tác vật phẩm của nhân vật khác → `ITEM_NOT_FOUND`, không lộ thông tin.
8. **NT3-08** — Mất kết nối giữa thao tác → sau reconnect `inv:snapshot` khớp DB 100%; gửi lại cùng `requestId` không áp dụng lần hai.
9. **NT3-09** — `inv:sort` cho kết quả xác định (cùng túi → cùng thứ tự); bình hồi phục hồi đúng lượng và tôn trọng hồi chiêu.
10. **NT3-10** — `pnpm db:backup` tạo file dump; khôi phục vào DB trống cho dữ liệu khớp (đếm dòng các bảng).
11. **NT3-11** — Thao tác túi đồ p95 ≤ 50 ms phía server (DB local); 20 bot mỗi giây 1 thao tác: tick p99 vẫn ≤ 25 ms.

**Test bắt buộc:** unit luật xếp chồng, sắp xếp, điều kiện dùng; integration `inventory` (đủ 8 thao tác), `loot`, `idempotency`, `concurrency` (song song); script dupe-stress kill cứng; e2e `e2e/inventory-flow.spec.ts` (hạ quái → nhặt → mặc → chỉ số đổi → bán).

**Rủi ro & giảm thiểu**
- R3-01 Lỗi nhân đôi do race condition → hàng đợi theo nhân vật + transaction + `version` + test song song bắt buộc.
- R3-02 Deadlock khi khoá nhiều dòng → khoá theo id tăng dần, retry tối đa 3 lần.
- R3-03 Ghi DB làm chậm phản hồi → thao tác chạy ngoài tick, client hiển thị trạng thái chờ theo `requestId`.
- R3-04 Kéo thả trên mobile khó dùng → chạm để chọn rồi chạm ô đích thay cho kéo dài.

### 3.4 GĐ4 — NPC, nhiệm vụ, cửa hàng

**Mục tiêu.** Thế giới có NPC hội thoại và chức năng thật; nhiệm vụ dẫn dắt người chơi; mua bán; di chuyển xa bằng NPC và phương tiện; người mới có hướng dẫn và làng theo tộc.

**Phạm vi**
- NPC: `npc_templates`, `npc_placements`; hội thoại dạng cây lựa chọn; `npc:interact` (khoảng cách ≤ 96 px), `npc:dialog`, `npc:choose`; ảnh NPC thủ tục hoặc CC0 (ASSETS.md).
- Chức năng NPC: giao/nhận nhiệm vụ; cửa hàng (`shops`, `shop_items`, `shop:open`, `shop:buy`, `shop:sell`); đổi vật phẩm (công thức đổi, transaction); dịch chuyển (danh sách điểm đến, phí vàng, kiểm điều kiện); hướng dẫn người mới; thủ kho (vị trí `STORAGE` đã có trong thiết kế `item_instances`).
- Phương tiện di chuyển: NPC trạm phương tiện chạy tuyến cố định giữa các map xa; server khoá điều khiển, phát hoạt cảnh 3–5 s, thu phí, rồi chuyển map; đề xuất mở rộng `reason` của `map:enter` thêm `teleport` và `vehicle` (cập nhật PROTOCOL.md).
- Điều kiện vào map mở rộng: `minLevel` và nhiệm vụ yêu cầu (property mới `requiredQuest` của portal và điểm đến).
- Nhiệm vụ: `quest_templates`, `character_quests`; loại chính tuyến, phụ, hằng ngày (reset 00:00 giờ Việt Nam, A-17), thu thập, đánh quái, nói chuyện, tới địa điểm; điều kiện, mục tiêu, tiến độ do server cập nhật, phần thưởng (EXP, vàng, vật phẩm trong transaction), trạng thái; `quest:list`, `quest:accept`, `quest:progress`, `quest:complete`, `quest:abandon`; nút nhiệm vụ + phím Q + theo dõi nhiệm vụ trên HUD.
- Map theo tộc: 3 làng khởi đầu nguyên bản (mỗi tộc 1; id và tên chốt ở bước lập kế hoạch GĐ4, qua quét D-22); nhân vật mới vào làng của tộc mình; `dawn_village` thành khu trung tâm chung; nhân vật cũ giữ vị trí đã lưu (A-04).
- Hướng dẫn tân thủ: chuỗi ≥ 6 bước (di chuyển, nhảy, qua cổng, đánh quái, nhặt và mặc đồ, nói chuyện với NPC, mua đồ), có thể bỏ qua.
- Nạp lại nội dung (NPC, cửa hàng, nhiệm vụ) không restart: kênh `content:reload`, ở dev gọi bằng lệnh `pnpm content:reload` (UI quản trị ở GĐ8).

**Ngoài phạm vi:** NPC nâng cấp (GĐ7); nhiệm vụ boss (GĐ5); giao diện sửa nội dung (GĐ8).

**Deliverables:** `apps/server/src/modules/npc/` (gồm `shop/`, `exchange/`, `transport/`), `quest/`; seed `npcs.json`, `shops.json`, `quests.json`; 3+ map `.tmj` mới; client `features/npc/`, `features/quest/`, cửa sổ cửa hàng; README "Hướng dẫn chạy GĐ4".

**Tiêu chí nghiệm thu đo được** (NTC-01..06 cộng):
1. **NT4-01** — Tương tác NPC ngoài 96 px → `OUT_OF_RANGE`; chọn lựa chọn không thuộc nút hội thoại hiện tại → bị từ chối.
2. **NT4-02** — Mua: trừ vàng và tạo vật phẩm trong một transaction; 50 request mua song song khi chỉ đủ tiền cho 10 món → đúng 10 món; bán cộng đúng giá `shop_items`; `pnpm ledger:check` 0 chênh lệch.
3. **NT4-03** — Đổi vật phẩm thiếu nguyên liệu → từ chối, không mất gì; thành công → ledger ghi cả hai chiều.
4. **NT4-04** — NPC dịch chuyển: trừ phí, kiểm cấp/nhiệm vụ, chuyển map ≤ 2 s trên localhost; không đủ điều kiện → `system:notice`, không trừ phí.
5. **NT4-05** — Phương tiện: thời gian hoạt cảnh đúng cấu hình ± 1 tick; input bị bỏ trong lúc đi; mất kết nối giữa chừng → reconnect ở map đích.
6. **NT4-06** — Tiến độ nhiệm vụ chỉ tăng do sự kiện server (hạ quái, nhặt đồ, nói chuyện, tới nơi); gửi `quest:complete` 20 lần song song → thưởng đúng 1 lần.
7. **NT4-07** — Nhiệm vụ ngày reset đúng 00:00 giờ Việt Nam (test với đồng hồ giả).
8. **NT4-08** — Tạo nhân vật mới mỗi tộc → xuất hiện ở làng của tộc đó; nhân vật tạo ở GĐ1–GĐ3 không bị dời.
9. **NT4-09** — Người chơi mới hoàn thành chuỗi tân thủ chỉ bằng UI (e2e) trong ≤ 10 phút chơi; mỗi bước có chỉ dẫn trên HUD.
10. **NT4-10** — Đổi giá cửa hàng trong DB + `content:reload` → áp dụng ≤ 5 s, không restart.

**Test bắt buộc:** unit máy trạng thái hội thoại, bộ đếm tiến độ, reset ngày; integration `npc`, `shop`, `exchange`, `teleport`, `transport`, `quest`; e2e `e2e/newbie-tutorial.spec.ts`; tải 20 bot làm nhiệm vụ đánh quái.

**Rủi ro & giảm thiểu**
- R4-01 Khối lượng nội dung (hội thoại, nhiệm vụ) lớn → nội dung là JSON seed có validator, tách khỏi code.
- R4-02 Tên NPC/map/nhiệm vụ vô tình giống tác phẩm khác → quét D-22 + duyệt tay theo LEGAL.md mục 4 trước khi seed.
- R4-03 Chuỗi tân thủ hỏng khi đổi nội dung → e2e tân thủ chạy trong `pnpm test`.

### 3.5 GĐ5 — Kỹ năng, đệ tử, boss, Huyết Nộ

**Mục tiêu.** Chiều sâu chiến đấu: bộ kỹ năng riêng theo tộc, đệ tử đồng hành, boss có cơ chế, biến hình Huyết Tộc.

**Phạm vi**
- Kỹ năng: `skill_templates`, `character_skills` (chuyển 3 kỹ năng khởi đầu GĐ2 vào); mỗi kỹ năng có ID, tên, cấp, sát thương, KI tiêu hao, hồi chiêu, phạm vi, hiệu ứng, animation; 5 nhóm tấn công, năng lượng, phòng thủ, đặc biệt, diện rộng; mỗi tộc 4 kỹ năng theo bảng nháp MASTER_SPEC Phần 4.3 (tên chính thức chốt ở GĐ5, A-21).
- Server kiểm trước khi thực hiện: có kỹ năng, đủ KI, hết hồi chiêu, mục tiêu hợp lệ, khoảng cách hợp lệ; `skill:cast`, `skill:learn` (tại NPC hoặc sách kỹ năng là vật phẩm GĐ3), `skill:cooldowns`.
- Thanh kỹ năng đầy đủ: phím K, L và các ô số (đề xuất 1, 2, 3), cửa sổ kỹ năng (phím đề xuất U); mobile có nút kỹ năng quanh nút nhảy.
- Đệ tử: bảng `pets`, tối đa 1 mỗi nhân vật, nhận qua chuỗi nhiệm vụ; cấp, HP, KI, sức đánh, kỹ năng, trang phục, trạng thái; `pet:summon`, `pet:command` (`FOLLOW`, `ATTACK`, `ASSIST`, `REST`), `pet:stats`; AI và vật lý (`stepPlayer`) chạy phía server; sát thương bằng cùng công thức combat; cửa sổ đệ tử (phím đề xuất P).
- Boss: `boss_templates`, `boss_schedules`, `boss_kill_logs`, `boss_damage_entries`; HP lớn, ≥ 3 kỹ năng, animation riêng, phạm vi, thời gian hồi sinh, phần thưởng; xuất hiện theo lịch (giờ Việt Nam), ở map đặc biệt mới có điều kiện vào, và qua hàm kích hoạt dành cho sự kiện (dùng ở GĐ8); nhiều giai đoạn theo ngưỡng % HP (đề xuất 70% và 30%); kỹ năng diện rộng đánh nhiều người; `boss:spawned`, `boss:phase`, `boss:ranking` (mỗi 1 s), `boss:defeated`; thưởng cho người đóng góp ≥ 1% sát thương và còn trong instance khi boss chết.
- Nhiệm vụ boss (loại mục tiêu `BOSS` trong `quest_templates`).
- Huyết Nộ (chỉ `BLOOD`): `player:transform`; cơ chế nháp theo MASTER_SPEC Phần 4.4 (tốn 30% KI tối đa, 20 s, ATK +30%, DEF −20%, hồi chiêu 120 s), hình ảnh nguyên bản theo MASTER_SPEC.

**Ngoài phạm vi:** công cụ tạo sự kiện kích hoạt boss (GĐ8); đệ tử thứ hai, nuôi nhiều đệ tử (backlog).

**Deliverables:** `apps/server/src/modules/skill/`, `pet/`, `boss/`; `packages/shared/src/skill/` (type `SkillTemplate`, hình học vùng tác dụng); seed `skills.json`, `bosses.json`; map đấu boss; client `features/skill/`, `features/pet/`, HUD bảng xếp hạng boss; README "Hướng dẫn chạy GĐ5".

**Tiêu chí nghiệm thu đo được** (NTC-01..06 cộng):
1. **NT5-01** — `skill:cast` sai điều kiện → ack mã tương ứng (`SKILL_NOT_OWNED`, `NOT_ENOUGH_KI`, `COOLDOWN`, `INVALID_TARGET`, `OUT_OF_RANGE`), 0 sát thương, không trừ KI.
2. **NT5-02** — Hồi chiêu đúng ± 1 tick; 1000 `skill:cast`/giây → vi phạm D-08, không tăng sát thương.
3. **NT5-03** — Kỹ năng diện rộng trúng mọi mục tiêu trong vùng và không trúng ngoài vùng (unit test hình học, sai số 0 px).
4. **NT5-04** — Đệ tử: không thể có 2; khi xa chủ > 600 px thì về cạnh chủ; sát thương mỗi giây của đệ tử ≤ giới hạn cấu hình (đo 60 s); EXP và cấp còn sau restart.
5. **NT5-05** — Boss theo lịch xuất hiện đúng giờ ± 1 s và có `system:notice` toàn server; đổi giai đoạn đúng ngưỡng, mọi client trong instance nhận `boss:phase`.
6. **NT5-06** — `boss:ranking` khớp tổng `boss_damage_entries`; thưởng chỉ người hợp lệ, đúng 1 lần (restart server ngay sau khi boss chết không trao lại và không mất thưởng).
7. **NT5-07** — Huyết Nộ: tộc khác gửi `player:transform` → từ chối; không đủ KI → từ chối; hết thời gian → chỉ số trở lại đúng giá trị trước.
8. **NT5-08** — 20 bot + 1 boss + 20 đệ tử trong 1 instance: tick p99 ≤ 25 ms, ≤ 30 KB/s xuống mỗi client.
9. **NT5-09** — Mobile 740×360: nút đánh, nhảy và mọi ô kỹ năng ≥ 48×48 px, không chồng joystick.

**Test bắt buộc:** unit kiểm tra điều kiện kỹ năng, hình học vùng, AI đệ tử, chia thưởng boss; integration `skill`, `pet`, `boss-schedule`, `boss-reward`; e2e `e2e/boss-fight.spec.ts` (3 người chơi, xếp hạng, nhận thưởng); tải theo NT5-08.

**Rủi ro & giảm thiểu**
- R5-01 Boss + đệ tử làm tăng tải → AI đệ tử 10 Hz, gộp `combat:hit` theo tick, đo p99.
- R5-02 Tên và hình kỹ năng gần với tác phẩm khác → rà soát theo LEGAL.md mục 4 trước khi chốt (A-21).
- R5-03 Mất cân bằng giữa 3 tộc → số liệu ở `skill_templates`, chỉnh không cần deploy.

### 3.6 GĐ6 — Chat đầy đủ, tổ đội, bang hội, bạn bè, đổi khu

**Mục tiêu.** Lớp xã hội: nói chuyện toàn server và riêng tư, chơi theo nhóm, tổ chức bang hội, giữ liên lạc bạn bè, chọn khu.

**Phạm vi**
- Chat: `chat:send` thêm kênh `world` (đề xuất cấp ≥ 5, 1 tin / 10 s), `private` (tới nhân vật đang online; offline → `TARGET_OFFLINE`), `party`, `guild`; Redis pub/sub `chat:world`, `chat:pm:{characterId}` (sẵn cho nhiều instance); lọc từ ngữ theo danh sách cấu hình; báo cáo tin nhắn (`chat_reports`); chặn nhận tin từ một người; kênh `world` và `guild` giữ 50 tin gần nhất trong Redis để gửi khi vào game (chưa lưu DB).
- Bạn bè: `friendships`, nhóm event `friend:*` (gửi lời mời, chấp nhận, xoá, chặn, danh sách); tối đa 100; trạng thái online; cửa sổ bạn bè (phím đề xuất F).
- Tổ đội (RAM/Redis, A-55): `party:invite`, `party:accept`, `party:leave`, `party:kick`, `party:state`; tối đa 5; EXP chia cho thành viên còn sống cùng instance và trong AOI của quái, theo tỉ lệ cấp (MASTER_SPEC Phần 16); hiển thị thành viên + HP (cập nhật ≤ 1 lần/giây); trưởng nhóm rời thì chuyển cho thành viên kế tiếp; cửa sổ tổ đội (phím đề xuất T).
- Bang hội: `guilds`, `guild_members`, `guild_logs`; `guild:create` (tốn vàng, có cấp tối thiểu), `guild:invite`, `guild:join`, `guild:leave`, `guild:rank` (4 bậc nháp: Bang chủ, Phó bang, Trưởng lão, Thành viên), `guild:members`, `guild:chat`; ma trận quyền theo cấp bậc; mọi thay đổi ghi `guild_logs`; tên bang theo luật tên + quét từ cấm; cửa sổ bang (phím đề xuất G).
- Tên nhân vật: thêm lọc từ thô tục khi tạo nhân vật (phần D-42 để tới GĐ6), dùng chung danh sách lọc với chat; tên đã đặt trước đó không tự đổi.
- Bong bóng chat trên đầu nhân vật ([DECISIONS.md](DECISIONS.md) D-51; GĐ1 không có): viết đặc tả trước khi làm — thời gian hiện, độ dài tối đa và cách cắt, cách xếp khi nhiều tin chồng nhau, ẩn theo tuỳ chọn hiện tên và cấp, kênh nào hiện bong bóng; chữ hiển thị thuần như khung chat (không diễn giải HTML).
- Đổi khu: `zone:switch` (danh sách instance của map + số người; thành công → `map:enter` với lý do mới `zone` theo [PROTOCOL.md](PROTOCOL.md) mục 12), hồi chiêu 10 s, không đổi khi đang chiến đấu.

**Ngoài phạm vi:** sự kiện bang hội (GĐ8); xử lý báo cáo chat bằng giao diện quản trị (GĐ8); chat thoại (backlog).

**Deliverables:** `apps/server/src/modules/chat/` (mở rộng), `party/`, `guild/`, `friend/`; `world/` thêm đổi khu; migration GĐ6 (`friendships`, `guilds`, `guild_members`, `guild_logs`, `chat_reports`); client `features/chat/` nhiều tab, `features/party/`, `features/guild/`, `features/friend/`; README "Hướng dẫn chạy GĐ6".

**Tiêu chí nghiệm thu đo được** (NTC-01..06 cộng):
1. **NT6-01** — Mỗi kênh chat có rate limit riêng (vượt → `RATE_LIMITED`); tin `guild` chỉ thành viên nhận; `private` tới người offline → `TARGET_OFFLINE`; người bị chặn gửi tin → người nhận không thấy.
2. **NT6-02** — Flood 200 tin `world`/giây từ 20 bot: không tin nào bị nhân đôi qua pub/sub, tick p99 ≤ 25 ms.
3. **NT6-03** — Tổ đội: lời mời hết hạn sau 30 s; nhóm thứ 6 bị từ chối `PARTY_FULL`; EXP chia đúng công thức (unit test với 5 cấp khác nhau, sai số 0); HP thành viên trên HUD lệch giá trị server ≤ 1 s.
4. **NT6-04** — Bang hội: thao tác vượt quyền cấp bậc → `FORBIDDEN`; mọi thay đổi thành viên có dòng `guild_logs`; tạo bang trừ vàng qua `currency_ledger`.
5. **NT6-05** — Bạn bè: trạng thái online/offline đổi trên màn hình bạn ≤ 2 s; tối đa 100 bạn.
6. **NT6-06** — Đổi khu: sang instance đích ≤ 2 s trên localhost; người ở khu cũ thấy biến mất ≤ 1 s; đang chiến đấu → `IN_COMBAT`.
7. **NT6-07** — Báo cáo chat lưu đủ người báo, người bị báo, nội dung, thời điểm; tin chứa từ trong danh sách lọc hiển thị đã che.

**Test bắt buộc:** unit chia EXP, ma trận quyền bang, bộ lọc từ (chat và tên nhân vật); integration `chat-channels`, `party`, `guild`, `friend`, `zone-switch`; e2e `e2e/social.spec.ts` (3 người chơi: lập tổ đội, chat riêng, vào bang); tải flood chat.

**Rủi ro & giảm thiểu**
- R6-01 Kiểm duyệt nội dung chưa có chính sách (Q-07) → chốt chính sách trước GĐ6; có báo cáo và chặn ngay từ GĐ6.
- R6-02 Pub/sub làm nhân đôi tin khi sau này có nhiều instance → mỗi tin có id, client bỏ id trùng; test ở GĐ9.

### 3.7 GĐ7 — Giao dịch, PK, nâng cấp trang bị

**Mục tiêu.** Kinh tế người chơi an toàn (giao dịch, nâng cấp không mất/nhân đôi vật phẩm) và đối kháng người chơi có luật.

**Phạm vi**
- Giao dịch: `trade:request`, `trade:respond`, `trade:offer`, `trade:confirm`, `trade:cancel`, `trade:state`, `trade:completed`; máy trạng thái `REQUESTED` → `OPEN` → `LOCKED` → `CONFIRMED` → `COMPLETED`/`CANCELLED` (MASTER_SPEC Phần 15); điều kiện cùng instance, cách ≤ 200 px, không đang chiến đấu, hết hạn sau 120 s không thao tác; thêm vật phẩm (không khoá, không phải vật phẩm nhiệm vụ) và vàng; đổi đề nghị thì huỷ khoá của cả hai; kiểm lại sở hữu, số lượng, `version`, ô trống, đủ tiền trong transaction Serializable (retry 3 lần), khoá `FOR UPDATE` theo id tăng dần; `trade_logs`, `trade_log_items` + ledger; huỷ khi mất kết nối hoặc đổi map.
- PK: `pk:mode` (hoà bình / PK), `pk:challenge` (thách đấu 1-1 có chấp nhận, đếm ngược 3 s, kết thúc khi một bên còn 1 HP, không chết); chỉ gây sát thương người chơi trong vùng `combat`; không trong `safe`; bảo vệ người dưới cấp tối thiểu (đề xuất cấp 20); hạ người chơi ở chế độ PK không rơi đồ ở GĐ7, có ghi audit.
- Nâng cấp: `upgrade_rules` (nguyên liệu, chi phí, tỉ lệ, cấp +1 → +10 nháp, hậu quả thất bại); `upgrade:preview`, `upgrade:execute` (kèm `requestId`), `upgrade:result`; NPC thợ rèn (chức năng "Nâng cấp" Phần 13); transaction Serializable, RNG phía server bằng `crypto.randomInt`; hiệu ứng hình ảnh theo cấp và thông báo kết quả; tỉ lệ/chi phí chỉnh qua seed + `content:reload` (giao diện ở GĐ8).

**Ngoài phạm vi:** bang chiến, chợ/đấu giá, rơi đồ khi chết vì PK (backlog).

**Deliverables:** `apps/server/src/modules/trade/`, `upgrade/`, `combat/` (thêm `pk/`); migration GĐ7 (`trade_logs`, `trade_log_items`, `upgrade_rules`); seed `upgrade-rules.json`; client `features/trade/`, `features/upgrade/`, chọn chế độ PK trên HUD; README "Hướng dẫn chạy GĐ7".

**Tiêu chí nghiệm thu đo được** (NTC-01..06 cộng):
1. **NT7-01** — 20 bot thực hiện 1000 giao dịch ngẫu nhiên, kill cứng server ngẫu nhiên 10 lần: `pnpm ledger:check` 0 chênh lệch; tổng vàng và số vật phẩm toàn hệ thống được bảo toàn.
2. **NT7-02** — Đổi đề nghị sau khi khoá → khoá của cả hai bị huỷ; ở `LOCKED`, `trade:offer` bị từ chối; client gửi vật phẩm không sở hữu hoặc đã khoá → từ chối.
3. **NT7-03** — Hai giao dịch đồng thời dùng cùng một vật phẩm → đúng 1 hoàn tất; mỗi giao dịch hoàn tất có 1 dòng `trade_logs` và đủ dòng `trade_log_items`.
4. **NT7-04** — PK: 0 sát thương trong vùng `safe`, với người ở chế độ hoà bình, với người dưới cấp bảo vệ; thách đấu kết thúc đúng khi còn 1 HP.
5. **NT7-05** — Nâng cấp 10.000 lần trên môi trường test: tỉ lệ thành công thực tế lệch ≤ 2 điểm phần trăm so với `upgrade_rules`; hậu quả thất bại đúng cấu hình; lỗi DB giữa chừng → rollback, không mất nguyên liệu; 20 request song song cùng vật phẩm → xử lý tuần tự, không dùng trùng nguyên liệu.
6. **NT7-06** — Giao dịch và nâng cấp p95 ≤ 100 ms phía server; tick p99 vẫn ≤ 25 ms trong lúc chạy NT7-01.

**Test bắt buộc:** unit máy trạng thái giao dịch, luật PK, bảng tỉ lệ; integration `trade`, `trade-concurrency`, `pk`, `upgrade`; script stress dupe kill cứng; e2e `e2e/trade-flow.spec.ts` (2 trình duyệt).

**Rủi ro & giảm thiểu**
- R7-01 Lỗ hổng nhân đôi qua giao dịch → Serializable + kiểm lại toàn bộ trước khi hoàn tất + stress test bắt buộc trước nghiệm thu.
- R7-02 PK gây quấy rối người mới → bảo vệ theo cấp, vùng `safe`, chế độ hoà bình mặc định.
- R7-03 Tỉ lệ nâng cấp gây tranh cãi → tỉ lệ hiển thị công khai ở `upgrade:preview`, kết quả ghi log.

### 3.8 GĐ8 — Admin Panel + quản lý nội dung + sự kiện

**Mục tiêu.** Vận hành game không cần sửa code hay DB tay: quản trị người chơi, nội dung, máy chủ và sự kiện, có phân quyền và nhật ký.

**Phạm vi**
- Ứng dụng `apps/admin` (`@dw/admin`, React + Vite, cổng dev 5174) và `apps/server/src/modules/admin/`; đăng nhập bằng tài khoản `MODERATOR`/`GM`/`ADMIN`; `PLAYER` nhận 403 ở mọi API admin; ma trận quyền theo [MASTER_SPEC.md](MASTER_SPEC.md) Phần 19; bắt buộc xác thực 2 lớp (TOTP) cho `GM` và `ADMIN` (đề xuất A-49).
- Chức năng: quản lý tài khoản (tìm, xem, khoá tạm/vĩnh viễn bằng `account_bans`, thu hồi phiên); nhân vật (xem, sửa chỉ số/vị trí có ghi trước/sau, đổi tên); bản đồ (điều kiện vào, `map_spawns`, đặt NPC); quái, boss (template + lịch), NPC, vật phẩm, nhiệm vụ, kỹ năng, tỉ lệ nâng cấp (bản nháp → publish qua `content:reload`); sự kiện `game_events` (nhân EXP, nhân rơi đồ, boss sự kiện, sự kiện bang hội); máy chủ (bật/tắt bảo trì lúc đang chạy kèm đếm ngược và kick, D-31; quản lý `announcements`; `admin:broadcast`, `admin:kick`); người chơi online (`online:chars`); nhật ký (`audit_logs`, ledger, `trade_logs`, `chat_reports`) có lọc.
- Mọi thao tác admin ghi `audit_logs` kèm giá trị trước/sau.

**Ngoài phạm vi:** bảng số liệu kinh doanh, ứng dụng admin trên điện thoại (backlog).

**Deliverables:** `apps/admin/`, `apps/server/src/modules/admin/`; migration GĐ8 (`account_bans`, `game_events`, trường 2FA); `e2e/admin/*.spec.ts`; README "Hướng dẫn chạy GĐ8" (gồm cách tạo tài khoản quản trị).

**Tiêu chí nghiệm thu đo được** (NTC-01..06 cộng):
1. **NT8-01** — Test tự động liệt kê mọi route admin × 4 vai trò: kết quả khớp 100% ma trận quyền; `PLAYER` → 403 ở mọi route.
2. **NT8-02** — Khoá tài khoản → socket đang mở nhận `kicked { reason: 'ACCOUNT_BANNED' }` ≤ 1 s; đăng nhập và kết nối game bị từ chối `ACCOUNT_BANNED`; hết hạn khoá tạm thì đăng nhập lại được.
3. **NT8-03** — Bật bảo trì với đếm ngược 5 phút → người chơi nhận `system:notice` ở các mốc 5/1 phút và 10 giây, tới 0 thì mọi người trừ `ADMIN` bị `kicked { reason: 'MAINTENANCE' }`, không cần restart server.
4. **NT8-04** — Publish nội dung → server áp dụng ≤ 5 s không restart; nội dung sai validator bị chặn publish.
5. **NT8-05** — Sự kiện nhân EXP ×2 đo được: cùng một quái cho đúng gấp đôi EXP trong thời gian sự kiện; hết giờ tự trở lại.
6. **NT8-06** — 100% thao tác ghi của admin có dòng `audit_logs` với giá trị trước/sau; `GM`/`ADMIN` chưa bật 2FA không đăng nhập được trang quản trị.
7. **NT8-07** — Bundle client của người chơi không chứa mã hay route của trang quản trị.

**Test bắt buộc:** unit ma trận quyền, validator nội dung, đếm ngược bảo trì; integration `admin-rbac`, `admin-ban`, `admin-content-publish`, `admin-events`; e2e trang quản trị (đăng nhập 2FA, khoá tài khoản, publish).

**Rủi ro & giảm thiểu**
- R8-01 Tài khoản quản trị bị chiếm → 2FA, rate limit riêng, audit đầy đủ.
- R8-02 Publish nội dung lỗi làm hỏng game đang chạy → validator dùng chung + bản nháp + publish nguyên khối, giữ bản trước để quay lại.

### 3.9 GĐ9 — Tối ưu, hardening, scale nhiều instance, vận hành

**Mục tiêu.** Sẵn sàng vận hành thật: chịu tải lớn, nhiều game server, an toàn, có backup và giám sát, dependencies ở major mới.

**Phạm vi**
- Tách API HTTP stateless (scale ngang) khỏi game server; nhiều game server, mỗi server sở hữu một tập map (bảng phân công Redis `shard:map:{mapId}`); đổi map sang shard khác bằng handoff (lưu DB → transfer ticket `transfer:{ticket}` ngắn hạn → client nối lại tới server đích); Socket.IO Redis adapter; pub/sub cho chat thế giới/riêng/bang, `admin:broadcast`, `content:reload` qua nhiều instance ([ARCHITECTURE.md](ARCHITECTURE.md)).
- PostgreSQL primary + read replica + PgBouncer; Redis Sentinel hoặc Cluster.
- Tải lớn: 200 bot / 4 instance (đề xuất của đội dev, A-35; chốt ở bước Lập kế hoạch GĐ9, Q-03).
- Kiểm trên thiết bị iOS/Android thật và mạng di động thật (G-29, A-37).
- Tối ưu client: atlas pixel art thật (đóng gói texture, giữ nguyên key đã đăng ký từ GĐ1), ngân sách kích thước bundle, rà soát pooling, test rò bộ nhớ 30 phút; cân nhắc tua lại vị trí khi kiểm trúng nếu số đo cần.
- Nâng major: Vite, NestJS, Prisma, Vitest, zod, Socket.IO lên bản mới; đánh giá TypeScript 7; Phaser giữ 3.x theo yêu cầu spec (A-27).
- Vận hành: pg_dump hằng ngày giữ 14 bản + WAL archiving/PITR + thử khôi phục hằng tháng; log audit giữ 180 ngày, ledger vĩnh viễn; metrics dạng Prometheus + cảnh báo; runbook sự cố; CI từ xa chạy `pnpm test` mỗi commit (A-71).
- Hardening: CSP chặt, xác minh email (A-44, Q-05), rà soát theo OWASP ASVS mức 2, pentest nội bộ, `pnpm audit --prod` không còn lỗ hổng critical/high khai thác được.

**Ngoài phạm vi:** mọi tính năng gameplay mới (đưa vào backlog, mục 7).

**Deliverables:** cấu hình triển khai container, `apps/server` chia 2 entrypoint (API, game), tài liệu vận hành `docs/OPERATIONS.md`, bảng điều khiển giám sát, báo cáo tải, báo cáo kiểm thiết bị thật, báo cáo bảo mật.

**Tiêu chí nghiệm thu đo được** (NTC-01..06 cộng):
1. **NT9-01** — 200 bot trên 4 instance trong 30 phút: mỗi instance tick 20 ± 1 Hz, p99 ≤ 25 ms; 0 bot bị ngắt; RSS không tăng quá 20% sau khi ổn định.
2. **NT9-02** — Đổi map sang shard khác ≤ 3 s trong mạng LAN; 0 mất vật phẩm, vị trí lệch ≤ 1 tile.
3. **NT9-03** — Tắt cứng một game server → map của nó được giao cho server khác và người chơi tự kết nối lại ≤ 30 s, vị trí lệch không quá D-02.
4. **NT9-04** — Khôi phục từ backup + PITR về một thời điểm chọn trước: mất dữ liệu ≤ 5 phút (RPO), khôi phục xong ≤ 1 giờ (RTO).
5. **NT9-05** — Thiết bị thật: Android tầm trung và iPhone (iOS 16+) đạt ≥ 30 fps với 30 người trong tầm nhìn; mạng 4G thật chơi được với RTT ≤ 200 ms (A-38).
6. **NT9-06** — Sau khi nâng major: toàn bộ test các GĐ trước xanh, D-01 và D-05 vẫn đạt.
7. **NT9-07** — `pnpm audit --prod` 0 critical/high khai thác được; checklist ASVS mức 2 đạt hoặc có ngoại lệ được trưởng dự án duyệt; CI từ xa xanh.

**Test bắt buộc:** tải 200 bot; chaos test tắt instance; diễn tập khôi phục backup; kiểm thiết bị thật; hồi quy toàn bộ sau nâng cấp.

**Rủi ro & giảm thiểu**
- R9-01 Nâng major gây vỡ hàng loạt → nâng từng gói một, mỗi lần chạy đủ bộ test.
- R9-02 Handoff giữa shard mất trạng thái → transfer ticket ngắn hạn, lưu DB trước khi chuyển, test chaos.
- R9-03 Chưa chọn nơi host và mục tiêu CCU (Q-03) → chốt trước khi bắt đầu GĐ9.

---

## 4. Danh sách nhiệm vụ GĐ1 chi tiết

Cột "Mốc" chỉ mốc nội bộ ở mục 5. Cỡ tương đối: S < M < L.

| ID | Nhóm | Mô tả | Phụ thuộc | Cỡ | Mốc | Tiêu chí xong |
|---|---|---|---|---|---|---|
| P1-01 | Hạ tầng | Khung monorepo: `package.json` gốc (`engines.node >=22.12`, `packageManager` pnpm 9.15), `pnpm-workspace.yaml` gồm `apps/*`, `packages/*`, `qa` (D-21), `tsconfig.base.json` strict + `noUncheckedIndexedAccess` + `exactOptionalPropertyTypes`, `.nvmrc`, 3 package rỗng `@dw/shared`, `@dw/server`, `@dw/client` | — | S | M1 | `pnpm install` pass trên clone sạch; không có file nào trong `qa/` bị tạo/sửa |
| P1-02 | Hạ tầng | `eslint.config.js` (ESLint 9 flat + typescript-eslint), `.prettierrc`; rule `max-lines` (cảnh báo 300, lỗi 400), `no-explicit-any`, `no-restricted-imports` (`packages/shared` cấm `phaser`, `@nestjs/*`, DOM; `apps/client/src/game/**` cấm `react`); script `typecheck`, `lint`, `format` | P1-01 | S | M1 | `pnpm lint`, `pnpm typecheck` 0 lỗi; file mẫu vi phạm bị báo lỗi |
| P1-03 | Hạ tầng | `docker-compose.yml` (postgres, redis, mailpit, volume có tên, healthcheck, bind `127.0.0.1`), `docker/postgres/init/01-create-test-db.sql` tạo `dragonworld_test` (LF, D-24) | — | S | M1 | 3 service healthy ≤ 60 s; có DB `dragonworld` và `dragonworld_test` |
| P1-04 | Hạ tầng | `pnpm bootstrap` (D-03, D-33) bằng `tools/bootstrap/`: copy `apps/server/.env.example` → `.env` nếu chưa có (sinh ngẫu nhiên `SEED_ADMIN_PASSWORD`, `SEED_BOT_PASSWORD` theo [ARCHITECTURE.md](ARCHITECTURE.md); `.env` đã có thì chỉ điền hai khoá này khi đang trống hoặc thiếu, không đổi giá trị đã có), build `@dw/shared` (`pnpm --filter @dw/shared build`), chờ Postgres sẵn sàng (≤ 60 s), `prisma migrate deploy`, `db:seed`; thông báo lỗi tiếng Việt; kiểm chứng rủi ro R1-01 | P1-03, P1-15 | S | M1 | Chạy 2 lần liên tiếp exit 0; lần 2 không đổi `.env`, không nhân đôi seed; kết luận R1-01 ghi vào báo cáo |
| P1-05 | Hạ tầng | `pnpm dev` (build `@dw/shared` một lần, rồi chạy song song shared `tsc --watch` ra CJS `packages/shared/dist`, server watch :3000 theo dõi cả `packages/shared/dist`, client Vite :5173 với proxy `/api`, `/socket.io`); `build`, `typecheck`, `test:unit`, `test:e2e`, `seed:bots` build `@dw/shared` trước, `pnpm build`, `pnpm db:migrate`, `db:seed`, `db:reset` | P1-01 | M | M1 | Ctrl+C giải phóng cổng 3000/5173 ≤ 5 s; `pnpm build` exit 0; trên clone sạch `pnpm typecheck` và `pnpm test:unit` chạy được ngay sau `pnpm install`, không cần build tay |
| P1-06 | Hạ tầng | Quét bản quyền `tools/copyright-scan/` (D-22): đọc danh sách từ bảng trong `docs/LEGAL.md`, quét nội dung + tên file (bỏ `node_modules`, `dist`, `.git`), chuẩn hoá bỏ dấu, không phân biệt hoa thường, bỏ ký tự ngăn cách, từ hạn chế theo ranh giới từ; bỏ qua đúng `docs/LEGAL.md`; `pnpm lint:copyright` nằm trong `pnpm lint` | P1-02 | S | M1 | Fixture tạm chứa từ cấm → exit 1 kèm file:dòng; repo sạch → exit 0; unit test chuẩn hoá |
| P1-07 | Shared | `constants/game.ts`, `net.ts`, `auth.ts`: `TICK_RATE`, `TICK_MS`, `TILE_SIZE`, hitbox 20×44, `GRAVITY`, `RUN_SPEED`, `WALK_SPEED`, `JUMP_VELOCITY`, `MAX_FALL_SPEED`, `AIR_ACCEL`, `COYOTE_TIME_MS`, `JUMP_BUFFER_MS`, `INTERP_DELAY_MS`, bitmask nút, `AnimId`, `flags`, `PROTOCOL_VERSION`, `INPUT_BUCKET_CAPACITY`, `INPUT_QUEUE_MAX`, `MAX_INPUTS_PER_TICK`, `INPUT_BUDGET_MAX`, `INPUT_BUDGET_START`, `INPUT_STALL_MAX_TICKS`, `INPUT_OVER_BUDGET_GRACE_MS`, `INPUT_OVER_BUDGET_GAP_MS` (D-35), `RECONNECT_RANDOMIZATION_FACTOR`, `MAP_READY_TIMEOUT_MS`, `PORTAL_COOLDOWN_MS`, `PING_INTERVAL_MS` | P1-01 | S | M1 | Test giá trị khớp bảng hằng số ở PROTOCOL.md |
| P1-08 | Shared | `protocol/events.ts`, `payloads.ts`, `codes.ts` (`ErrorCode`), `schemas.ts` (zod `.strict()` cho `move:input` dạng tuple `[seq, buttons]`, `map:ready`, `chat:send`, `time:ping` và body REST auth/nhân vật) | P1-07 | M | M1 | Unit test nhận payload hợp lệ, từ chối trường thừa, sai kiểu, `__proto__`, số ngoài phạm vi |
| P1-09 | Shared | `physics/aabb.ts`, `collision-grid.ts`, `player-physics.ts` (`stepPlayer`, `deriveAnim`): va chạm tách trục, quét mọi tile trong bước, platform một chiều, coyote/jump buffer, tăng tốc trên không, biên map | P1-07 | L | M1 | Không dùng `Math.random`, `Date`, hàm siêu việt (rule ESLint) |
| P1-10 | Test | Test vật lý: golden run 10.000 bước, trọng lực, rơi tối đa, đỉnh nhảy 107 ± 2 px, tường/trần, platform một chiều, không xuyên ở 45 px/tick, coyote/buffer, biên, rơi khỏi đáy | P1-09 | M | M1 | `pnpm test:unit` xanh; coverage `physics/**` ≥ 90% dòng |
| P1-11 | Shared | `map/tiled-types.ts`, `parse-tiled-map.ts`, `map-registry.ts`, `validate-map.ts` + test (portal trỏ map/spawn tồn tại, có spawn `default`, spawn không trong tile rắn và không chồng portal, layer khớp kích thước, đủ layer và property bắt buộc) | P1-07 | M | M1 | ≥ 6 fixture lỗi đều bị bắt với thông điệp có tên map/object |
| P1-12 | Shared | Soạn `dawn_village.tmj` (120×20, spawn `default`, `from_windy_meadow`, portal `to_windy_meadow` (`minLevel` 1), vùng `safe` toàn map, decor nhà/cây/biển) và `windy_meadow.tmj` (140×24, platform nhiều tầng, đồi, vùng `combat` + `safe` quanh cổng, spawn `default`, `from_dawn_village`, portal `to_dawn_village`, `minLevel` 1); tileset nhúng (A-22) | P1-11 | M | M1 | Validator pass trong `test:unit`; mở được bằng Tiled; tên/chữ nguyên bản |
| P1-13 | Shared | `race/races.ts` (3 tộc, tên hiển thị, chỉ số gốc, bảng màu `hairColor`/`outfitColor`, tông da), `character/name-rules.ts` (`toCharacterName`, D-15), `character/reserved-names.ts` (tên cấm 2 lớp, Danh sách A dạng base64, D-42), `config/progression.ts` (bảng EXP tạm `expThreshold(n) = 50 × n × (n − 1)`, cấp tối đa 100, D-37), `character/stats.ts` (chỉ số dẫn xuất, `level`/`expToNext` đọc từ `config/progression.ts`) + test | P1-07 | M | M1 | ≥ 15 ca luật tên (dấu tiếng Việt, NFD → NFC, khoảng trắng, chữ hệ khác, tên cấm lớp 1 và lớp 2, độ dài 2/3/16/17); danh sách base64 khớp [LEGAL.md](LEGAL.md) mục 2; chỉ số khớp [MASTER_SPEC.md](MASTER_SPEC.md) Phần 4.1 |
| P1-14 | Server | Bootstrap NestJS: `main.ts`, `app.module.ts`, `infra/config` (zod env D-17, production thiếu `JWT_ACCESS_SECRET` hoặc `REFRESH_TOKEN_SECRET` thì thoát), `infra/logger` (nestjs-pino, che token/mật khẩu), `helmet`, `cookie-parser`, CORS theo `CORS_ORIGINS` (D-06), giới hạn body JSON 16 KB, `ZodValidationPipe`, exception filter | P1-05, P1-08 | M | M1 | Server chạy khi không có `.env`; production thiếu secret → exit ≠ 0; body 1 MB → 413 |
| P1-15 | Server | `prisma/schema.prisma` 7 bảng GĐ1, migration đầu tiên, `seed.ts` idempotent (điều khoản `terms.version`/`terms.content`, 3 thông báo theo [DATABASE.md](DATABASE.md) mục 11.2 (2 đang bật, 1 đã tắt), tài khoản `ADMIN` khi có `SEED_ADMIN_PASSWORD`), `infra/prisma` | P1-14 | M | M1 | `prisma migrate deploy` trên DB trống tạo đủ 7 bảng GĐ1 cùng ràng buộc của `p1_constraints`; seed 2 lần không nhân đôi; `pnpm db:reset` (phá dữ liệu) do người dùng tự kiểm, session Code không tự chạy |
| P1-16 | Server | `infra/redis` (ioredis, `REDIS_URL` có DB index), `common/rate-limit` (cửa sổ trượt `rl:{scope}:{key}`, 429 + `Retry-After`, ngưỡng env), `infra/mail` (nodemailer → Mailpit), `modules/audit` | P1-14 | M | M1 | Integration rate limit với ngưỡng env nhỏ; mail đọc được qua API Mailpit |
| P1-17 | Server | `modules/health`: `GET /health` (không prefix `/api`), 200 hoặc 503 (D-19) | P1-15, P1-16 | S | M1 | Dừng Redis → 503 `degraded`; bật lại → 200 |
| P1-18 | Server | `POST /api/auth/register` (argon2id, luật username/email/mật khẩu, `acceptTerms`, `termsVersion`, 503 `MAINTENANCE` khi `MAINTENANCE_MODE=true`, cookie `dw_rt` có `gen = 0`, audit) | P1-15, P1-16 | M | M2 | NT1-07 đạt |
| P1-19 | Server | `POST /api/auth/login` + khoá tạm (`auth:fail:acc:{accountId}`, `auth:lock:acc:{accountId}`), cookie `dw_rt` (token `gen = 0`, D-43), `rememberMe`, chặn khi `MAINTENANCE_MODE` trừ `ADMIN`, audit thành công/thất bại | P1-18 | M | M2 | NT1-08 phần đăng nhập, NT1-09 đạt |
| P1-20 | Server | `POST /api/auth/refresh` (token `v1.{sid}.{gen}.{nonce}.{mac}` ký HMAC-SHA256 bằng `REFRESH_TOKEN_SECRET`, cột `currentGen`; dùng lại ở mọi thế hệ → thu hồi phiên; MAC sai → 401, không thu hồi; ban và bảo trì kiểm trước khi xoay; `Max-Age` = thời gian còn lại; kiểm `Origin`; D-43), `POST /api/auth/logout`, `GET /api/auth/me`, guard JWT (kiểm `auth:revoked:sid:{sid}`), guard role | P1-19 | M | M2 | NT1-10, NT1-50 đạt; NT1-08 phần refresh (refresh vẫn 200 khi đang khoá tạm, D-44); unit `modules/auth/refresh-token.spec.ts` (định dạng, MAC sai, so hằng thời gian, `gen` ở biên) |
| P1-21 | Server | `POST /api/auth/forgot-password`, `POST /api/auth/reset-password` (token 256-bit lưu SHA-256, 30 phút, một lần, yêu cầu mới vô hiệu token cũ chưa dùng, thu hồi mọi phiên, kick socket D-30) | P1-16, P1-20 | M | M2 | NT1-11 đạt |
| P1-22 | Server | `modules/server-status`: `GET /api/public/status`, `GET /api/public/terms`, `MAINTENANCE_MODE` (D-14) | P1-15 | S | M2 | Payload đúng PROTOCOL.md; NT1-12 phần REST đạt |
| P1-23 | Server | `modules/character`: `GET/POST/DELETE /api/characters` (D-15), giới hạn an toàn khi song song (transaction + khoá dòng tài khoản), tên chuẩn hoá unique, xoá mềm giải phóng tên, gõ lại tên, audit; xoá nhân vật đang online thì kick socket | P1-13, P1-20 | M | M2 | NT1-13, NT1-14, NT1-15 phần server đạt |
| P1-24 | Server | `modules/dev-tools`: `POST /api/dev/characters/:id/stats` `{ hp?, ki?, exp? }` (D-16), chỉ đăng ký khi `NODE_ENV=development` và `DEV_TOOLS=true` | P1-23, P1-32 | S | M3 | 404 khi thiếu một trong hai cờ; đổi HP → `player:stats` tới client ≤ 1 tick; audit `dev.stats.set` |
| P1-25 | Server | `pnpm seed:bots` (`apps/server/prisma/seed-bots.ts`, D-20, D-46): `bot001`…, `SEED_BOT_COUNT`, mỗi tài khoản 1 nhân vật, mật khẩu từ `SEED_BOT_PASSWORD`; nhân vật `Bot001`… tạo qua đường seed nội bộ (`buildStarterCharacter`, không gọi `toCharacterName`), cố ý bỏ qua kiểm tên dành riêng của D-42; integration test `seed-bots` (tên bot đúng, chạy lại không trùng, người chơi tạo `bot123` → `NAME_RESERVED`) | P1-23 | S | M2 | NT1-41 đạt |
| P1-26 | Server | `modules/session`: namespace `/game`, handshake (JWT, sở hữu `characterId`, `protocolVersion`, `MAINTENANCE`, `ACCOUNT_BANNED`, `SERVER_FULL`, `RATE_LIMITED` D-28), presence `presence:acc:{accountId}` (TTL 60 s, làm mới 20 s), `online:chars`, `kicked LOGGED_IN_ELSEWHERE` (D-10), `maxHttpBufferSize` 1024 (D-08), bộ đếm vi phạm + event `error`, cổng trạng thái khi chưa ở trong map (`move:input` bỏ lặng lẽ, không vi phạm; event game khác → `NOT_IN_GAME` + tính vi phạm; D-29), `IDLE_TIMEOUT`, `time:ping`/`time:pong`, `session:welcome` | P1-08, P1-20 | L | M3 | NT1-49 đạt (integration cho từng mã `connect_error`, cả websocket và polling); kết nối cũ nhận `kicked` ≤ 1 s; NT1-08 phần socket (socket đang mở không bị ngắt khi tài khoản bị khoá tạm, D-44) |
| P1-27 | Server | `modules/map` (nạp + validate 2 map khi khởi động, collision grid) và `modules/world` (`MapInstance`, cấp instance theo `MAP_INSTANCE_CAPACITY`, room `map:{mapId}:{instanceNo}`, `GameLoopService` bù trôi 50 ms, đo thời gian tick, cảnh báo > 25 ms) | P1-11, P1-12, P1-26 | L | M3 | Unit scheduler 20 ± 1 Hz trong 60 s với đồng hồ giả; instance thứ 2 được tạo khi capacity (env = 2) đầy |
| P1-28 | Server | `modules/movement` theo D-35 ([PROTOCOL.md](PROTOCOL.md) mục 7.2): token bucket 30 input/giây sức chứa 60 mỗi socket, hàng đợi ≤ 20 (tràn bỏ input cũ nhất lặng lẽ), `seq` tăng dần, ≤ 3 input/tick, ngân sách di chuyển trần 25 bắt đầu 5, thiếu input thì không step tối đa 10 tick rồi bước trung tính, `INPUT_OVER_BUDGET` khi vượt ngân sách liên tục quá 2 s, gọi `stepPlayer`, `lastProcessedSeq`; `seq` bắt đầu lại mỗi lần kết nối (A-42) | P1-09, P1-27 | M | M3 | Unit: 1000 input/giây trong 10 s → quãng đường ≤ 220 × 10 × 1,05 px; tổng bước ≤ số tick + 5 |
| P1-29 | Server | AOI + snapshot: lưới 512 px, vào/ra theo `AOI_RADIUS_X`, `AOI_RADIUS_Y`, `AOI_HYSTERESIS_PX` (D-09), `entity:spawn`/`entity:despawn`, `world:snapshot` `[tick, ackSeq, self, entities]` chỉ entity đã đổi + keyframe 1 s, `SNAPSHOT_EVERY_N_TICKS`, chỉ trường công khai (D-32) | P1-27, P1-28 | L | M3 | Unit biên 1000/1200 và 700/900; snapshot trung bình với 20 entity đổi ≤ 800 byte |
| P1-30 | Server | Chuyển map: phát hiện chồng lấn portal mỗi tick, kiểm `minLevel` (không đạt → đẩy lùi + `system:notice`) và map đích đã đủ `MAX_INSTANCES_PER_MAP` khu đầy (→ huỷ chuyển, đẩy lùi + `system:notice`, không bao giờ vượt sức chứa khu), respawn giữ nguyên khu (D-38), `PORTAL_COOLDOWN_MS`, trạng thái `LOADING`, `map:enter` → `map:ready` (ack), quá `MAP_READY_TIMEOUT_MS` vẫn kích hoạt, lưu map mới | P1-29 | M | M3 | Integration: B ở map cũ nhận `entity:despawn` ≤ 1 s, C ở map mới nhận `entity:spawn` |
| P1-31 | Server | `modules/chat`: `chat:send` (ack), trim 1–200, lọc ký tự điều khiển, 5 tin / 10 s (D-11), `chat:message` cho cả instance, kênh `system` | P1-26, P1-27 | S | M4 | NT1-32 phần server đạt |
| P1-32 | Server | `player:stats` khi vào map và khi đổi (BigInt dạng chuỗi), `entity:update` khi tên/cấp đổi | P1-27 | S | M3 | Giá trị `player:stats` bằng dòng `characters` trong DB |
| P1-33 | Server | Lưu và tắt an toàn (D-02): autosave nhân vật "bẩn" mỗi `AUTOSAVE_INTERVAL_MS`, rải đều, ngoài tick; lưu khi đổi map/rời game; SIGINT/SIGTERM theo [ARCHITECTURE.md](ARCHITECTURE.md) mục 8.6: ngừng nhận kết nối, flush tối đa 10 s, `kicked SERVER_SHUTDOWN`, toàn bộ quy trình ≤ 15 s rồi thoát (AR-26) | P1-15, P1-27 | M | M4 | NT1-31 phần server đạt trong integration `persistence` |
| P1-34 | Server | Reconnect (D-10, D-26): `LINKDEAD` giữ `RECONNECT_GRACE_MS`, gắn socket mới → `session:welcome { resumed: true }` + spawn lại AOI; `client namespace disconnect` → lưu + gỡ ngay; hết grace → lưu, gỡ entity, xoá presence | P1-26, P1-33 | M | M4 | Integration: ngắt 5 s → resumed, vị trí giữ nguyên; ngắt 11 s → entity bị gỡ; NT1-51 phần server đạt trong integration `persistence` |
| P1-35 | Server | Metrics dev (D-19): tần số tick, p50/p95/p99, số socket, room, entity theo room, byte gửi (tổng + trung bình mỗi client mỗi giây); log mỗi `METRICS_LOG_INTERVAL_MS`; `GET /api/dev/metrics` | P1-27, P1-29 | S | M5 | 404 khi tắt cờ; số liệu khớp số đo của bot ± 5% |
| P1-36 | Client | Khung client: Vite 6 + React 19, `app/` (Boot → Login → CharacterSelect → Game), `i18n/vi.ts`, zustand stores, `net/api-client.ts` (access token trong RAM; refresh một lần cho nhiều 401 đồng thời; tab đổi tài khoản thì đăng xuất, D-27), proxy Vite, `index.html` (tiêu đề "Dragon World", meta viewport chặn zoom) | P1-05, P1-08 | M | M2 | Unit `api-client.spec.ts` xanh |
| P1-37 | Client | `features/auth/`: Đăng nhập (logo, hình nền thế giới, ghi nhớ, khung thông báo bảo trì/sự kiện), Đăng ký (modal điều khoản), Quên mật khẩu, Đặt lại mật khẩu; validate bằng schema dùng chung, lỗi theo trường, chống bấm 2 lần, `data-testid` (D-18), ô nhập `font-size` ≥ 16 px | P1-36, P1-18..P1-22 | M | M2 | E2E đăng ký → đăng nhập → quên/đặt lại mật khẩu xanh |
| P1-38 | Client | `features/character/`: danh sách, tạo (3 tộc, giới tính "Nam"/"Nữ" theo D-40, 4 kiểu tóc, 4 màu tóc, 3 màu trang phục, xem trước trực tiếp), xoá có gõ lại tên, vào game; thông báo lỗi giới hạn/trùng tên | P1-37, P1-23, P1-39 | M | M2 | Preview cập nhật ≤ 100 ms; texture key preview = trong game |
| P1-39 | Client | `game/assets/procedural/` sinh tileset, nền `far`/`near` theo `bgTheme`, spritesheet nhân vật theo tộc × giới tính (2 dáng, D-40) × ngoại hình × 5 anim, sinh lười khi cần, portal, decor; `map-asset-manifest.ts` theo map; texture key theo quy ước [ASSETS.md](ASSETS.md) mục 4.5 (trùng key atlas tương lai); cập nhật trạng thái các dòng đăng ký asset ở ASSETS.md (D-25) | P1-07, P1-13 | M | M2 | Test: mọi key trong manifest của 2 map đều được sinh; key nhân vật có hậu tố `_g0`/`_g1` và chỉ được sinh khi có entity hoặc preview cần (D-40); thiết kế đúng MASTER_SPEC Phần 4.2 |
| P1-40 | Client | `game/scenes/boot-scene.ts`, `world-scene.ts` (tilemap, parallax 0.15/0.45, camera follow + deadzone + bounds + zoom, `pixelArt`, `roundPixels`), `transition-scene.ts` (fade 300 ms), tải lười `.tmj` qua `?url`, giải phóng texture không dùng chung, `bridge/game-events.ts`, âm thanh sinh bằng code (D-45, AS-009, AS-010): nhạc nền theo `music` của map, tiếng nhảy, tiếng bấm nút, hai kênh gain nhạc/hiệu ứng, chỉ phát sau thao tác đầu tiên | P1-12, P1-39 | L | M3 | NT1-18, NT1-20 đạt |
| P1-41 | Client | `net/game-socket.ts` (`auth` là hàm, backoff theo hằng `RECONNECT_*`, giá trị ở [PROTOCOL.md](PROTOCOL.md) mục 1.4; từ D-55 lịch theo mốc trong grace và hạn mở engine 3 s cho lần thử theo mốc), `net/clock-sync.ts` (ping 2 s, offset theo RTT nhỏ nhất trong 10 mẫu), xử lý `map:enter` (ngừng gửi `move:input` và `chat:send`, xoá buffer dự đoán, tới khi `map:ready` được ack `{ ok: true }`, D-29, D-36), `kicked`, `error`, `connect_error`; `socket.disconnect()` khi đăng xuất và `pagehide` (D-26) | P1-26, P1-36 | M | M3 | Unit `clock-sync.spec.ts`; tắt server 2 phút → trung bình ≤ 1 lần thử/giây |
| P1-42 | Client | `game/systems/input-system.ts`, `prediction-system.ts`: bước cố định 50 ms, `move:input` mỗi bước, buffer pending, replay sau snapshot, < 0,5 px bỏ qua, < 64 px làm mượt 100 ms, ≥ 64 px snap, nội suy render theo alpha, đếm `corrections` | P1-09, P1-41 | L | M3 | Unit replay khớp server với 100 input ngẫu nhiên; localhost 2 phút ≤ 2 lần chỉnh > 2 px |
| P1-43 | Client | `interpolation-system.ts` (render ở tick ước lượng − 100 ms, nội suy tuyến tính, ngoại suy ≤ 100 ms rồi đứng yên; từ D-54 tick vẽ là đồng hồ vẽ `net/render-clock.ts`, [PROTOCOL.md](PROTOCOL.md) mục 7.4), `entities/entity-registry.ts` (pool view), `player-view.ts` (sprite + tên + cấp, anim, hướng mặt) | P1-39, P1-41 | M | M4 | Unit: trễ nội suy 100 ± 30 ms, không bước nhảy > 32 px/frame; NT1-23 đạt |
| P1-44 | Client | `features/hud/`: thanh HP/KI/EXP, tên + cấp, tên map + khu, `hud-ping`, toast `system-notice`, `hud-minimap`, cửa sổ Thông tin nhân vật (chỉ đọc) và Bản đồ thế giới (`features/world-map/`) | P1-32, P1-40 | M | M3 | NT1-21, NT1-33 phần UI đạt; không chồng nút cảm ứng ở 740×360 |
| P1-45 | Client | `features/chat/`: thu gọn được, Enter mở/gửi, Esc đóng, render text thuần (không dùng HTML thô), giữ tối đa 100 dòng, báo khi bị giới hạn | P1-31, P1-44 | S | M4 | NT1-32 phần UI đạt |
| P1-46 | Client | `features/settings/`: hai thanh âm lượng riêng (D-45) `settings-music-volume` (nhạc) và `settings-sfx-volume` (hiệu ứng), đều đổi gain thật; hiện tên, chế độ điều khiển auto/PC/mobile, đăng xuất; lưu `localStorage` (cả hai mức âm lượng) có bọc try/catch | P1-40, P1-44 | S | M4 | Mỗi tuỳ chọn có hiệu lực ngay; hai mức âm lượng giữ sau khi tải lại trang; đăng xuất → người khác thấy biến mất ≤ 1 s |
| P1-47 | Client | `input/keyboard-controls.ts` dùng `KeyboardEvent.code`: A/D, ←/→, Space, W/↑, Shift, Enter, Esc, C, M, O; chặn cuộn trang; nhả mọi phím khi `blur`/`visibilitychange` | P1-42 | S | M3 | NT1-35 đạt |
| P1-48 | Client | `input/touch-controls`: joystick động nửa trái (vùng chết 15%, < 50% → `WALK`), nút nhảy, nút menu, đa chạm, `touch-action: none`, `overscroll-behavior: none`, chặn pinch/double-tap/menu ngữ cảnh, `rotate-device-overlay`, nút toàn màn hình khi được hỗ trợ, safe-area, nút ≥ 48×48 px | P1-42, P1-44 | M | M3 | NT1-36 đạt |
| P1-49 | Client | `reconnect-overlay` (đang kết nối lại / đã kết nối), thông điệp theo lý do `kicked`; refresh lỗi phân nhánh theo mã ([PROTOCOL.md](PROTOCOL.md) mục 2.4, QA-P0-55): 401 `REFRESH_INVALID` → xoá token trong RAM, về Đăng nhập; 403 `ACCOUNT_BANNED` → về Đăng nhập kèm thông báo; 503 `MAINTENANCE` (connect_error hoặc refresh) → màn bảo trì; 503 `SERVICE_UNAVAILABLE`, 429, 500 hoặc lỗi mạng → giữ overlay, thử lại với backoff, không đăng xuất, không gửi token rỗng | P1-41 | S | M4 | E2E cắt mạng 5 s (đóng transport bằng `page.routeWebSocket`, `setOffline` chỉ chặn REST, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-314) → overlay hiện rồi tắt, vị trí giữ nguyên; refresh giả lập trả 503 `SERVICE_UNAVAILABLE` trong lúc nối lại → overlay vẫn hiện, không về Đăng nhập, server có lại thì vào lại game |
| P1-50 | Client | `window.__DW_DEBUG__` chỉ khi `import.meta.env.DEV` (đủ trường D-18); rà soát đủ `data-testid` | P1-42..P1-49 | S | M5 | NT1-40 đạt |
| P1-51 | Test | Integration server `apps/server/test/*.int-spec.ts` (danh sách ở mục 3.1) trên `dragonworld_test` + Redis `/1`, Vitest + `unplugin-swc`, chạy tuần tự từng file, dọn dữ liệu giữa các file bằng `resetTestData()` ([DATABASE.md](DATABASE.md) mục 8.6) | P1-18..P1-35 | L | M5 | Xanh trong `pnpm test:e2e`; coverage `modules/auth/**` ≥ 80% |
| P1-52 | Test | E2E: `playwright.config.ts` ở gốc, `webServer` bật server bằng bản build (`pnpm build:shared && pnpm --filter @dw/server exec tsc -p tsconfig.build.json && pnpm --filter @dw/server start`, tức `node --enable-source-maps dist/main.js`; không watch, không `prisma generate`) với `NODE_ENV=development`, `PORT` = `DW_E2E_SERVER_PORT` (mặc định 3001), `DATABASE_URL` = giá trị của `DATABASE_URL_TEST` (mặc định DB `dragonworld_test`), `REDIS_URL` = `REDIS_URL` trong env của tiến trình hoặc mặc định `redis://localhost:6379/1` (cấu hình từ chối chạy nếu DB không phải `*_test` hoặc Redis không phải DB index 1, AR-21; stack thứ hai dùng đích riêng, [ARCHITECTURE.md](ARCHITECTURE.md) mục 15.3), `CORS_ORIGINS=http://localhost:5180,http://127.0.0.1:5180`, `PUBLIC_APP_URL=http://localhost:5180` (5180 là `CLIENT_PORT` mặc định; đổi `CLIENT_PORT` thì hai giá trị này đổi theo), `DEV_TOOLS=true`, nới `RL_*`, ghim `MAINTENANCE_MODE=false`, `COOKIE_SECURE=false`, `MAX_CHARACTERS_PER_ACCOUNT=3`, `LOGIN_MAX_FAILS=5`, `LOGIN_FAIL_WINDOW_MIN=15`, `LOGIN_LOCK_MIN=15`, `LOG_LEVEL=warn` (riêng `LOG_LEVEL` ghi đè được bằng env), heartbeat `SOCKET_PING_INTERVAL_MS=10000` / `SOCKET_PING_TIMEOUT_MS=20000` ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-349); và client là bản build (`vite build --outDir dist/e2e`, `NODE_ENV=development`) phục vụ bằng `vite preview` với `CLIENT_PORT` (mặc định 5180), `PORT` = cổng server E2E (proxy trỏ tới server E2E, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-176); `reuseExistingServer: false`; client nghe `127.0.0.1` ([ARCHITECTURE.md](ARCHITECTURE.md) mục 15.4) nên `webServer.url` của client là `http://127.0.0.1:5180`; `globalSetup: './e2e/global-setup.ts'` chạy `prisma migrate deploy` rồi gọi cùng hàm `resetTestData()` với P1-51 (Playwright bật `webServer` trước `globalSetup`, nên lần reset chạy khi server e2e đã bật nhưng chưa có client nào kết nối; reset `dragonworld_test` + Redis `/1`, seed điều khoản và thông báo, [DATABASE.md](DATABASE.md) mục 8.6), mỗi spec tự tạo tài khoản và tên nhân vật riêng; 6 spec ở mục 3.1 (D-04; `full-flow.spec.ts` và `physics-parity.spec.ts` có từ M5, chạy cả ba trình duyệt); `auth.spec.ts` và `characters.spec.ts` (đã có từ M2, nghiệm thu P1-37/P1-38); `DW_E2E_CHANNEL` chạy project `chromium` trên Edge/Chrome cài sẵn ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-176); `playwright.perf.config.ts` dùng lại cấu hình này cho `pnpm test:perf` (A-349) | P1-36..P1-50 | L | M5 | 3 lần liên tiếp xanh; DB `dragonworld` không đổi |
| P1-53 | Test | `tools/load-bot` (package `@dw/load-bot`; `pnpm bots --count N --map <mapId> --duration <giây> --spread <px> [--observer desktop\|mobile\|none]`). Dùng tài khoản `pnpm seed:bots`, đăng nhập bằng mật khẩu, nên lần chạy tải đặt `RL_LOGIN_PER_10MIN_PER_IP=1000` ([ARCHITECTURE.md](ARCHITECTURE.md) mục 15.2). Bot chạy, đi bộ, nhảy, chat ngẫu nhiên có seed trong dải `--spread` và đếm byte bằng `engineFrameBytes`. Một trình quan sát Chromium dùng GPU đo FPS. JSON `dw-load-report/1` ghi tick Hz (mọi cửa sổ 10 s và trung bình), p99, B/s xuống/lên mỗi client (bot và server), số lần ngắt, FPS (min/p05/trung bình), người chơi trong khung hình, `smoothness`, khớp byte server–bot (P1-35), kèm `GET /api/dev/metrics` ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-376..A-382) | P1-25, P1-35 | M | M5 | NT1-38 đạt; file JSON đính vào báo cáo |
| P1-54 | Docs | README "Hướng dẫn chạy GĐ1": điều kiện tiên quyết (Node ≥ 22.12, pnpm 9.15, Docker Desktop, các cổng), 4 lệnh khởi động (D-03, D-33), tài khoản dev, chơi thử PC/mobile, 2 trình duyệt (D-06), Mailpit, test, bot, xử lý sự cố; cập nhật PROTOCOL/ARCHITECTURE/DATABASE/ASSUMPTIONS nếu thực tế lệch | P1-53 | S | M5 | Người chưa biết dự án làm theo không thiếu bước (QA SET-11) |
| P1-55 | Docs | Chạy kịch bản demo mục 5.6 trên clone sạch; viết `docs/reports/PHASE-1-DEV-REPORT.md` theo mục 6 | P1-54 | S | M5 | Mọi `NT1-xx` có trạng thái + bằng chứng |

---

## 5. Mốc nội bộ GĐ1

```mermaid
flowchart LR
    M1["M1<br/>Nền móng chạy được"] --> M2["M2<br/>Auth + nhân vật"]
    M2 --> M3["M3<br/>World một người"]
    M3 --> M4["M4<br/>Multiplayer"]
    M4 --> M5["M5<br/>Hoàn thiện + test"]
```

Cuối mỗi mốc: `pnpm typecheck`, `pnpm lint`, `pnpm test` xanh ở phạm vi đã làm; demo ngắn cho trưởng dự án nếu được yêu cầu; không chuyển mốc khi mốc trước còn lỗi chặn.

### 5.1 M1 — Nền móng chạy được
- **Nhiệm vụ:** P1-01..P1-17.
- **Demo:** clone sạch → 4 lệnh khởi động (D-03, D-33) → `GET /health` trả 200 (`db: 'up'`, `redis: 'up'`); `pnpm test:unit` xanh với test vật lý + validator 2 map, coverage `physics/**` ≥ 90%; `pnpm lint` (kèm quét bản quyền) xanh; dừng Redis thì `/health` trả 503; kết luận rủi ro R1-01 (`pnpm bootstrap`).

### 5.2 M2 — Tài khoản + nhân vật
- **Nhiệm vụ:** P1-18..P1-23, P1-25, P1-36..P1-39.
- **Demo:** đăng ký (modal điều khoản), đăng nhập có/không "ghi nhớ", khoá ở lần thứ 6 (429 `TOO_MANY_ATTEMPTS`), quên/đặt lại mật khẩu qua Mailpit, thông báo bảo trì/sự kiện trên màn đăng nhập, `MAINTENANCE_MODE=true` chặn người chơi; tạo nhân vật 3 tộc với xem trước trực tiếp, giới hạn 3, trùng tên, xoá có gõ lại tên; `pnpm seed:bots`.

### 5.3 M3 — World một người
- **Nhiệm vụ:** P1-24, P1-26..P1-30, P1-32, P1-40..P1-42, P1-44, P1-47, P1-48.
- **Demo:** vào `dawn_village`, chạy/đi bộ/nhảy bằng bàn phím và cảm ứng (viewport 740×360), camera + parallax, rơi khỏi đáy về spawn, qua cổng sang `windy_meadow` có fade ≤ 2 s, HUD HP/KI/EXP thật, công cụ dev đổi HP thì HUD đổi, mini-map; số tick 20 ± 1 Hz đọc từ log.

### 5.4 M4 — Multiplayer
- **Nhiệm vụ:** P1-31, P1-33, P1-34, P1-43, P1-45, P1-46, P1-49.
- **Demo:** 2 trình duyệt (`localhost` và `127.0.0.1`, D-06) thấy nhau, số đo D-01 từ `__DW_DEBUG__`; AOI spawn/despawn khi đi xa > 1200 px; chat bản đồ + rate limit + HTML hiển thị dạng chữ; đăng nhập cùng tài khoản nơi khác → `LOGGED_IN_ELSEWHERE`; cắt mạng 5 s → resume; Ctrl+C server và `taskkill /F` → về đúng vị trí theo D-02.
- **Trạng thái:** P1-31, P1-33, P1-34, P1-43, P1-45, P1-46, P1-49 đã làm ở M4 (commit `ec89721`); Q-18..Q-21 đã được trưởng dự án trả lời bằng D-49..D-52 ở M5 (cách đo NT1-23, nút "Về chọn nhân vật", không có bong bóng chat ở GĐ1, cách kiểm NT1-31 và mã thoát khi còn bản chưa lưu).
- **Đóng sai lệch tạm của M3** (SD-1..SD-4 trong báo cáo M3 và commit `ce490d6`; ghi lại ở đây theo QA-P1-09): SD-1 (mọi lý do ngắt đều lưu và gỡ ngay, chưa có `LINKDEAD`) đóng bằng P1-34 theo đúng D-26 ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-285..A-290); SD-2 (`chat:send` hợp lệ nhận ack `INTERNAL`) đóng bằng P1-31, P1-45; SD-3 (chưa có lối thoát trong màn Game) đóng bằng cửa sổ Cài đặt có "Về chọn nhân vật" và "Đăng xuất" (P1-46, A-310; Q-19 đã trả lời bằng D-50) và `kicked-dialog` (P1-49, A-312); SD-4 (NT1-18 với khung chat thu gọn, NT1-34 hai thanh âm lượng, NT1-35 Enter/O và đứng yên khi gõ, hộp thoại bị ngắt của AR-16) đóng bằng P1-45, P1-46, P1-49 (NT1-18 đo lại với khung chat thu gọn ở `e2e/world-camera.spec.ts`).
- **Lỗi của QA ở smoke M3** (`docs/qa/P1-M3-SMOKE.md`), sửa trong M4: QA-P1-09 (ý trên), QA-P1-10 (số `textureCount` theo từng map, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-260, A-306), QA-P1-11 (toast trên màn thấp, A-351), QA-P1-12 (gate hành vi tách khỏi `pnpm test:perf`, A-349, NT1-05), QA-P1-13 (phạm vi trình duyệt của E2E, A-350).

### 5.5 M5 — Hoàn thiện + test
- **Nhiệm vụ:** P1-35, P1-50..P1-55.
- **Demo:** `pnpm test` 3 lần xanh; coverage; bot tải 20 bot theo D-05 và 30 bot giả lập mobile; `__DW_DEBUG__` có ở dev và không có ở bản build; quét bản quyền; README; báo cáo nghiệm thu.
- **Trạng thái:** code, test và tài liệu của M5 đã làm: P1-35 (metrics dev đủ trường, `GET /api/dev/metrics`, 404 khi tắt cờ; ở integration `dev-metrics`, byte khớp đúng từng byte với số đo phía client và khớp byte TCP thật trong một khung heartbeat; phần ± 5 % so với bot được đo lại khi chạy `pnpm bots`); P1-50 (kiểm bằng `e2e/debug-contract.spec.ts` và `pnpm scan:bundle`, `tools/bundle-scan`); P1-51 (integration mới `dev-metrics`, `input-abuse`, `snapshot-rate`; mở rộng `auth`, `auth-refresh`, `auth-lockout`, `password-reset`, `gateway-session`, `gateway-handshake`, `portal`; cùng các unit mới, lấp chỗ thiếu của NT1-02, 07, 08, 10, 11, 12, 25, 27, 28, 49, 50); P1-52 (`e2e/full-flow.spec.ts`, `physics-parity.spec.ts`, test nhân vật nữ `@sla` cho NT1-15; NT1-25 đo từ tick server lúc A chạm cổng, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-369); P1-53 (bot tải `tools/load-bot`, lệnh `pnpm bots`, trình quan sát desktop và mobile); P1-54 (README "Hướng dẫn chạy GĐ1"). D-49..D-52 đã áp dụng vào code và tài liệu (D-52: tắt êm mà còn bản chưa lưu thì thoát mã 1). Số đo D-01 bổ sung `smoothness.extras` chỉ để báo cáo, không thêm cổng (A-354). Nghiệm thu đã chạy: đội dev 18/12 đạt 50/51, QA 23/12 đạt 49/51 (NT1-23 và NT1-30 Không đạt, `docs/qa/P1-ACCEPTANCE.md`). Vòng sửa theo D-53..D-56 đã đo lại hai tiêu chí này; số đo chỉ ghi ở báo cáo P1-55 (`docs/reports/PHASE-1-DEV-REPORT.md` mục 12). QA kiểm lại trên `01ab1ed` ngày 26/12: đạt 51/51, NT1-05 tính theo D-57 (`docs/qa/P1-ACCEPTANCE.md` mục K1–K7). GĐ1 chờ trưởng dự án duyệt.
- **Lỗi của QA ở smoke M4** (`docs/qa/P1-M4-SMOKE.md`), sửa trong M5: QA-P1-14 (client không tự huỷ refresh; CONNECT watchdog tính từ lúc gửi gói CONNECT; mất phiên hiện "Phiên đăng nhập đã kết thúc", không phải "Máy chủ đang gặp sự cố"; [ASSUMPTIONS.md](ASSUMPTIONS.md) A-355, A-356; rủi ro còn lại, mất hẳn phản hồi sau khi server đã xoay token, đã chốt ở D-53: giữ D-43, người chơi đăng nhập lại), QA-P1-15 (chạm joystick/nút nhảy kết thúc gõ chat rồi điều khiển ngay, A-309).

### 5.6 Kịch bản demo GĐ1 (checklist nghiệm thu)

- [ ] Clone sạch vào thư mục ngắn, Docker Desktop đang chạy, chạy đúng 4 lệnh khởi động (D-03, D-33); ghi thời gian từng lệnh.
- [ ] Mở `http://localhost:5173`: thấy logo "Dragon World", hình nền, thông báo bảo trì/sự kiện từ seed.
- [ ] Đăng ký tài khoản A (chấp nhận điều khoản); đăng nhập có "ghi nhớ"; đóng và mở lại trình duyệt vẫn đăng nhập.
- [ ] Sai mật khẩu 5 lần ở tài khoản phụ, lần 6 nhận thông báo khoá (429 `TOO_MANY_ATTEMPTS`).
- [ ] Quên mật khẩu → mở Mailpit (`http://localhost:8025`) → đặt mật khẩu mới → đăng nhập bằng mật khẩu mới.
- [ ] Tạo 3 nhân vật (HUMAN, SPIRIT, BLOOD) với ngoại hình khác nhau, có cả "Nam" và "Nữ" (D-40); thử tạo nhân vật thứ 4 và thấy lỗi; xoá một nhân vật bằng cách gõ lại tên rồi tạo lại cùng tên.
- [ ] Vào game: chạy, đi bộ (Shift), nhảy, rơi xuống vực, camera tới hai mép map; parallax 2 lớp trôi khác tốc độ.
- [ ] Qua cổng sang `windy_meadow` và quay về; đo thời gian chuyển ≤ 2 s.
- [ ] Âm thanh (D-45): chưa thao tác thì không có âm thanh nào; sau thao tác đầu tiên có nhạc nền, mỗi map một bài; nhảy và bấm nút có tiếng; mở Cài đặt (O), kéo riêng thanh nhạc và thanh hiệu ứng, âm lượng đổi đúng kênh; tải lại trang vẫn giữ hai mức.
- [ ] Gọi `POST /api/dev/characters/:id/stats` đổi HP → thanh HP đổi ngay.
- [ ] Mở trình duyệt thứ hai ở `http://127.0.0.1:5173` với tài khoản B: hai bên thấy nhau, có tên + cấp, chuyển động mượt (số đo D-01 chỉ xét bằng project `perf`, NT1-23; D-56).
- [ ] Chat qua lại; gửi 6 tin trong 10 giây thấy bị giới hạn; gửi `<b>x</b>` thấy hiển thị dạng chữ.
- [ ] B đi xa hơn 1200 px → A không còn thấy B; quay lại gần → thấy lại.
- [ ] Đăng nhập tài khoản A ở trình duyệt thứ ba → phiên cũ nhận thông báo đăng nhập nơi khác.
- [ ] Ngắt mạng trình duyệt B 5 giây → overlay kết nối lại → B ở đúng chỗ cũ.
- [ ] Ctrl+C server rồi bật lại: cả hai tự kết nối lại, lệch ≤ 1 tile; lặp lại bằng `taskkill /F`: lệch ≤ quãng đường 10 giây.
- [ ] Đứng yên ở `windy_meadow`, đăng xuất trong Cài đặt rồi đăng nhập lại; lần khác đóng tab rồi mở lại: đúng map, lệch ≤ 1 tile (NT1-51).
- [ ] Viewport mobile ngang 740×360 (giả lập cảm ứng): joystick + nút nhảy dùng được cùng lúc; xoay dọc thấy lớp phủ "Xoay ngang thiết bị".
- [ ] `pnpm seed:bots`, dừng `pnpm dev` đang chạy, rồi trong terminal riêng `$env:DEV_TOOLS='true'; $env:RL_LOGIN_PER_10MIN_PER_IP='1000'; pnpm dev`, rồi `pnpm bots --count 20 --map dawn_village --duration 300 --spread 600`: mã thoát 0 và tóm tắt in `NT1-38: ĐẠT` (`verdict.criteria['NT1-38'].status` là `pass`), ghi tick Hz, p99, KB/s, FPS (NT1-38).
- [ ] `$env:SEED_BOT_COUNT='30'; pnpm seed:bots` rồi `pnpm bots --count 30 --map dawn_village --duration 300 --spread 600 --observer mobile`: tóm tắt in `NT1-37: ĐẠT`, FPS ≥ 30, 30 người trong khung hình, 0 bot bị ngắt (NT1-37).
- [ ] `pnpm test` 3 lần liên tiếp xanh (cách tính lượt: D-57); `pnpm lint` (kèm quét bản quyền) xanh; `pnpm build` xanh; `pnpm scan:bundle` mã thoát 0 (NT1-40, NT1-46); `pnpm test:perf` khi máy rảnh (bảng số đo cho mục 6).

---

## 6. Quy trình báo cáo nghiệm thu với trưởng dự án

**Khi nào:** cuối bước 4 (Demo) của mỗi giai đoạn, trước khi xin commit. Không gửi báo cáo khi còn tiêu chí "Không đạt" mà chưa ghi lý do và đề xuất.

**Ở đâu:** `docs/reports/PHASE-<n>-DEV-REPORT.md` (báo cáo của đội dev; báo cáo độc lập của QA là `docs/qa/PHASE-<n>-REPORT.md`, do QA viết, đội dev không sửa). Dòng đầu tin nhắn gửi trưởng dự án là kết luận ngắn.

**Nội dung bắt buộc:**

| # | Mục | Nội dung |
|---|---|---|
| 1 | Kết luận | `GĐ<n>: SẴN SÀNG NGHIỆM THU` hoặc `CHƯA SẴN SÀNG` + số tiêu chí Đạt/Không đạt |
| 2 | Môi trường | Ngày, OS, Node, pnpm, Docker, trình duyệt, cổng; mã commit ứng viên nếu đã có |
| 3 | Danh sách file | File/thư mục thêm, sửa, xoá theo nhóm (shared/server/client/test/docs/tools), số dòng thay đổi; xác nhận không đụng `qa/`, `docs/qa/` (D-21) |
| 4 | Lệnh đã chạy | Đúng thứ tự, kèm exit code và thời gian: 4 lệnh khởi động (D-03, D-33), `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm test` (3 lần), `pnpm test:perf`, `pnpm scan:bundle`, `pnpm bots` (NT1-38 và NT1-37) |
| 5 | Kết quả test | Số test unit/integration/e2e, pass/fail/skip, thời gian; coverage theo ngưỡng; test chập chờn (nếu có) và cách xử lý |
| 6 | Bảng tiêu chí nghiệm thu | Mỗi `NT<n>-xx`: Đạt/Không đạt, bằng chứng (log, ảnh, JSON số đo), test liên quan |
| 7 | Số đo hiệu năng | Tick Hz, p50/p95/p99, KB/s xuống/lên mỗi client, FPS desktop và mobile giả lập, CPU/RAM server; bảng số đo E2E của `pnpm test:perf` (in cuối lượt và ghi `test-results/perf-summary.json`, kèm % bận CPU lúc đo, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-349; NT1-23 kèm khối chỉ báo cáo "NT1-23 vi phạm và trang khựng", A-389) |
| 8 | Quét bản quyền | Output `pnpm lint:copyright`; asset mới đã đăng ký ở ASSETS.md |
| 9 | Hạn chế đã biết | Điều chưa làm hoặc làm chưa tốt, ảnh hưởng, giai đoạn dự kiến xử lý |
| 10 | Sai lệch so với tài liệu | Bảng: chỗ lệch, tài liệu (file + mục), lý do, đề xuất (sửa tài liệu, hoặc xin `D-xx` mới); tài liệu đã cập nhật trong cùng thay đổi |
| 11 | Quyết định cần trưởng dự án | Câu hỏi mở, đề xuất quyết định mới (trưởng dự án cấp mã D-xx), rủi ro cần chấp nhận |
| 12 | Việc dọn dẹp | Tiến trình đã tắt, cổng trống, dữ liệu test đã xoá |

Mẫu khung báo cáo:

```markdown
# GĐ<n> — Báo cáo nghiệm thu của đội dev
GĐ<n>: SẴN SÀNG NGHIỆM THU — <x>/<y> tiêu chí Đạt

## 1. Môi trường
## 2. Danh sách file thay đổi
## 3. Lệnh đã chạy và kết quả
## 4. Kết quả test và coverage
## 5. Bảng tiêu chí nghiệm thu
| Mã | Trạng thái | Bằng chứng | Test |
|---|---|---|---|
## 6. Số đo hiệu năng
## 7. Quét bản quyền
## 8. Hạn chế đã biết
## 9. Sai lệch so với tài liệu
## 10. Quyết định cần trưởng dự án
## 11. Dọn dẹp
```

**Phản hồi của trưởng dự án:** "Duyệt" (đội dev commit cục bộ rồi dừng), "Duyệt có điều kiện" (ghi rõ việc phải sửa và hạn trong giai đoạn kế tiếp) hoặc "Yêu cầu sửa" (quay lại bước 2). Quyết định mới phát sinh do session chính ghi vào [DECISIONS.md](DECISIONS.md).

---

## 7. Backlog ngoài kế hoạch

Các mục dưới đây **không** thuộc GĐ1–GĐ9. Muốn đưa vào phải có quyết định của trưởng dự án và được xếp vào một giai đoạn cụ thể.

| Mục | Mô tả | Lý do chưa làm / điều kiện để đưa vào |
|---|---|---|
| PWA | Cài game lên màn hình chính, manifest, service worker cho vỏ ứng dụng | Game cần kết nối liên tục; chỉ làm khi có nhu cầu cài đặt rõ ràng |
| Tiếng Anh (i18n) | `apps/client/src/i18n/en.ts`, chọn ngôn ngữ, server trả mã lỗi để client dịch (A-15) | Người chơi mục tiêu ban đầu ở Việt Nam |
| Thanh toán tiền thật | Nạp đá quý (`gems`), cửa hàng trả phí | **Không nằm trong kế hoạch** (A-06, Q-02); cần quyết định kinh doanh, tư vấn pháp lý, đối soát với `currency_ledger` |
| Tông da tuỳ chọn | Trường `skinTone` trong `appearance` | A-23, Q-09 |
| Ứng dụng native | Đóng gói WebView lên kho ứng dụng | Sau khi bản web ổn định trên thiết bị thật (GĐ9) |
| Tay cầm | Gamepad API | Chưa có yêu cầu |
| Đăng nhập bằng tài khoản ngoài | OAuth (A-49) | Cần chính sách dữ liệu cá nhân |
| Hộp thư trong game, chợ/đấu giá | Gửi đồ cho người offline, mua bán bất đồng bộ | Cần cơ chế chống nhân đôi tương đương giao dịch |
| Bảng xếp hạng, thành tựu, danh hiệu | Xếp hạng theo `power`, cấp | Sau khi kinh tế và chiến đấu ổn định |
| Thời trang | Trang phục chỉ đổi ngoại hình | Phụ thuộc quyết định kiếm tiền (Q-02) |
| Bang chiến, chiến trường liên server | PvP quy mô lớn | Cần sharding GĐ9 |
| Chat thoại | Voice chat | Chi phí hạ tầng và kiểm duyệt |
| Chống bot đăng ký tự host | Thử thách tính toán khi đăng ký | Chỉ khi bị spam đăng ký; không gửi dữ liệu người dùng cho bên thứ ba |
| Nhạc và pixel art thuê sáng tác | Thay placeholder bằng tác phẩm đặt làm | Q-04; mọi nguồn ghi ở ASSETS.md (D-25) |
| Trang quản trị trên điện thoại | Bố cục admin cho màn nhỏ | Sau GĐ8 |
| Tự xoá tài khoản | Người chơi tự yêu cầu xoá dữ liệu | A-52, Q-06; cần chính sách dữ liệu cá nhân |
