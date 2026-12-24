# DRAGON WORLD — Thiết kế cơ sở dữ liệu

| Thuộc tính | Giá trị |
|---|---|
| Phiên bản | 1.0 (Giai đoạn 0 — chỉ tài liệu) |
| Ngày | 2026-11-27 |
| Công nghệ | PostgreSQL 16 (`postgres:16-alpine`), Prisma 6.x (`prisma` + `@prisma/client`), Redis 7 (`ioredis` 5.x) |
| Kiểm tra schema | Khối schema ở mục 3 đã chạy **`prisma validate (Prisma 6)`** thành công (CLI 6.19.3, 2026-11-27) và đã qua `prisma format` |
| Quyết định áp dụng | D-02, D-03, D-04, D-07, D-08, D-10, D-11, D-12, D-13, D-14, D-15, D-16, D-17, D-20, D-22, D-25, D-26, D-28, D-30, D-31, D-32, D-33, D-34, D-37, D-40, D-42, D-43, D-44, D-46 — toàn văn ở [DECISIONS.md](DECISIONS.md) |
| Tài liệu liên quan | [MASTER_SPEC.md](MASTER_SPEC.md) · [ARCHITECTURE.md](ARCHITECTURE.md) · [PROTOCOL.md](PROTOCOL.md) · [ROADMAP.md](ROADMAP.md) · [ASSUMPTIONS.md](ASSUMPTIONS.md) · [ASSETS.md](ASSETS.md) · [LEGAL.md](LEGAL.md) |

**Mục lục:** 1. Tổng quan & quy ước · 2. Bảng theo giai đoạn · 3. Prisma schema toàn game · 4. Giải thích từng nhóm bảng · 5. Phạm vi Giai đoạn 1 · 6. Chống dupe vật phẩm · 7. Hướng dẫn transaction · 8. Migration · 9. Backup & lưu giữ · 10. Redis · 11. Seed GĐ1 & lưu vị trí · 12. Dữ liệu nhạy cảm

---

## 1. Tổng quan & quy ước

### 1.1 Ai giữ dữ liệu nào

| Nơi | Giữ gì | Ghi chú |
|---|---|---|
| PostgreSQL | Mọi dữ liệu bền: tài khoản, phiên, nhân vật, vật phẩm, tiền tệ, sổ cái, template nội dung, log | Nguồn sự thật khi nhân vật không online |
| RAM game server (`PlayerEntity`) | Vị trí, HP/KI, EXP, cấp, tiềm năng, tiến độ nhiệm vụ của người đang chơi | Nguồn đúng khi đang chơi; ghi xuống DB theo mục 11.4 (D-02) |
| Redis | Đếm sai mật khẩu, khoá tạm, rate limit, presence, sid bị thu hồi, idempotency | Mất Redis không mất dữ liệu game (mục 10.2) |
| File Tiled trong git | Hình học map, spawn, portal, zone | `packages/shared/content/maps/*.tmj`; DB chỉ lưu `mapId` dạng chuỗi (`dawn_village`) |
| JSON seed trong git | Template gameplay ban đầu | `packages/shared/content/seed/*.json`, nạp bằng seed (mục 8.5) |

Nguyên tắc bắt buộc:

1. **Server authoritative:** client không ghi trực tiếp cột nào; mọi ghi DB đi qua service NestJS trong `apps/server/src/modules/*`.
2. **Từ GĐ3, tiền tệ và vật phẩm ghi DB trong transaction TRƯỚC**, thành công mới cập nhật RAM và gửi `inv:changed`.
3. **Tổ đội (party) không có bảng:** chỉ ở RAM/Redis. **Túi đồ/trang bị không có bảng riêng:** là `item_instances.location` (`INVENTORY` | `EQUIPPED` | `STORAGE`).
4. **Nội dung nguyên bản:** tên vật phẩm, quái, NPC, kỹ năng trong seed phải tuân [LEGAL.md](LEGAL.md) (D-22). Cột `spriteKey`/`iconKey`/`animKey` chỉ chứa key texture; nguồn gốc và giấy phép asset chỉ ghi ở [ASSETS.md](ASSETS.md) (D-25).

### 1.2 Quy ước đặt tên và kiểu dữ liệu

| Hạng mục | Quy ước | Ví dụ |
|---|---|---|
| Model | PascalCase số ít | `AuthSession` |
| Tên bảng | `@@map` snake_case số nhiều; riêng 2 sổ cái giữ tên số ít `item_ledger`, `currency_ledger` như [MASTER_SPEC.md](MASTER_SPEC.md) Phần 20 | `auth_sessions` |
| Tên cột | field camelCase + `@map` snake_case (field một từ không cần `@map`) | `refreshTokenHash` → `refresh_token_hash` |
| Khoá chính thực thể chính | `String @id @default(uuid()) @db.Uuid` | `accounts.id`, `item_instances.id` |
| Khoá chính bảng log/sổ cái | `BigInt @id @default(autoincrement())` | `audit_logs`, `item_ledger`, `currency_ledger`, `trade_logs`, `guild_logs`, `boss_kill_logs` |
| Khoá chính template nội dung | `String @id @db.VarChar(64)`, mã snake_case `^[a-z0-9_]{3,64}$`, **bất biến** | `meadow_slime`, `cloth_top_1` |
| Thời gian | `DateTime @db.Timestamptz(3)`, lưu UTC; ngày reset nhiệm vụ hằng ngày theo `Asia/Ho_Chi_Minh` | `created_at` |
| Số lớn | `BigInt` cho vàng, EXP, sức mạnh, tiềm năng, HP boss; gửi qua socket dạng chuỗi (`player:stats`) | `characters.gold` |
| Tỉ lệ | `Int` basis point (10000 = 100%), không dùng float | `success_rate_bp = 3500` |
| Khoá chuẩn hoá | cột `*Normalized` (NFC + lowercase), `@unique` | `username_normalized`, `name_normalized` |
| Xoá | nhân vật/bang: xoá mềm; sổ cái: không bao giờ xoá; token/phiên: xoá cứng khi hết hạn lưu giữ | `characters.deleted_at` |
| `onDelete` | `Cascade`: phiên, token, dữ liệu phụ thuộc thuần (quest, skill, pet, thành viên bang); `Restrict`: vật phẩm, sổ cái, giao dịch, template; `SetNull`: tham chiếu "ai làm" | xem schema |
| Optimistic lock | `version Int @default(0)` trên `characters`, `item_instances`, `guilds` (+ `upgrade_rules` cho admin) | mục 6.2 |
| JSON | mọi cột `Json` có zod schema dùng chung trong `@dw/shared`; cấu trúc có thể đổi thì có trường `v` | `appearance = { v: 1, ... }` |
| Tên ràng buộc | mặc định Prisma: `{bảng}_pkey`, `{bảng}_{cột}_key`, `{bảng}_{cột}_idx`, `{bảng}_{cột}_fkey` | `characters_name_normalized_key` |

> **Tên cột chuẩn hoá:** cách đặt tên ban đầu cho cột tên chuẩn hoá dùng một hậu tố ngắn là `Key`. Khi máy quét bản quyền chuẩn hoá NFD, bỏ dấu, bỏ hoa thường và bỏ ký tự ngăn cách (TC-P1-IP-01 trong `docs/qa/TEST_PLAN.md`), ghép `name` với hậu tố `Key` tạo ra một chuỗi thuộc danh sách cấm của [LEGAL.md](LEGAL.md). Vì vậy tài liệu này dùng `nameNormalized` / `name_normalized` (nhân vật, bang) và `usernameNormalized` / `username_normalized` (tài khoản), cùng ngữ nghĩa: NFC + lowercase, `@unique`. Chỉ `nameNormalized` được phép `NULL`: đặt `NULL` khi nhân vật bị xoá mềm (D-15) hoặc bang bị giải tán, để giải phóng tên; `usernameNormalized` luôn có giá trị vì tài khoản không có xoá mềm. Code và tài liệu khác phải dùng đúng các tên này.

### 1.3 Sơ đồ ER — 7 bảng Giai đoạn 1 (rút gọn)

Sơ đồ chỉ vẽ quan hệ và các cột chính, **không đủ mọi cột** (ví dụ không vẽ `accounts.password_changed_at`, `auth_sessions.created_at`). Danh sách cột đầy đủ là khối Prisma schema ở mục 3; khi hai nơi khác nhau, mục 3 đúng.

```mermaid
erDiagram
    ACCOUNTS ||--o{ AUTH_SESSIONS : "có phiên"
    ACCOUNTS ||--o{ PASSWORD_RESET_TOKENS : "yêu cầu đặt lại"
    ACCOUNTS ||--o{ CHARACTERS : "sở hữu tối đa 3 còn sống"
    ACCOUNTS |o--o{ AUDIT_LOGS : "thực hiện"
    CHARACTERS |o--o{ AUDIT_LOGS : "liên quan"
    ACCOUNTS |o--o{ ANNOUNCEMENTS : "tạo"
    ACCOUNTS |o--o{ SERVER_SETTINGS : "sửa lần cuối"

    ACCOUNTS {
        uuid id PK
        varchar username
        varchar username_normalized UK
        varchar email UK
        varchar password_hash "argon2id"
        enum role "PLAYER MODERATOR GM ADMIN"
        enum status "ACTIVE BANNED"
        varchar terms_version
        timestamptz terms_accepted_at
        timestamptz last_login_at
    }
    AUTH_SESSIONS {
        uuid id PK "chính là JWT sid"
        uuid account_id FK
        char refresh_token_hash UK "SHA-256"
        int current_gen "thế hệ token hiện hành, D-43"
        boolean remember_me
        timestamptz expires_at
        timestamptz last_used_at
        timestamptz revoked_at
        enum revoke_reason
        varchar user_agent
        inet ip
    }
    PASSWORD_RESET_TOKENS {
        uuid id PK
        uuid account_id FK
        char token_hash UK "SHA-256"
        timestamptz expires_at "30 phút"
        timestamptz used_at "dùng 1 lần"
    }
    CHARACTERS {
        uuid id PK
        uuid account_id FK
        varchar name
        varchar name_normalized UK "NULL khi đã xoá"
        enum race "HUMAN SPIRIT BLOOD"
        jsonb appearance
        int level
        bigint exp
        bigint power
        bigint potential
        int hp
        int ki
        bigint gold
        int gems
        varchar map_id
        float pos_x
        float pos_y
        enum facing
        int version
        timestamptz deleted_at
    }
    SERVER_SETTINGS {
        varchar key PK "terms"
        jsonb value "version và content"
        uuid updated_by_id FK
    }
    ANNOUNCEMENTS {
        uuid id PK
        enum kind "MAINTENANCE EVENT"
        varchar title
        varchar body "văn bản thuần"
        int priority
        boolean is_active
        timestamptz starts_at
        timestamptz ends_at
    }
    AUDIT_LOGS {
        bigint id PK
        varchar action
        uuid actor_account_id FK
        uuid character_id FK
        inet ip
        jsonb metadata
        timestamptz created_at
    }
```

### 1.4 Sơ đồ ER — thực thể chính toàn game

```mermaid
erDiagram
    ACCOUNT ||--o{ AUTH_SESSION : "đăng nhập"
    ACCOUNT ||--o{ CHARACTER : "sở hữu"
    ACCOUNT ||--o{ ACCOUNT_BAN : "bị cấm"
    CHARACTER ||--o{ ITEM_INSTANCE : "sở hữu"
    ITEM_TEMPLATE ||--o{ ITEM_INSTANCE : "là mẫu của"
    CHARACTER ||--o{ ITEM_LEDGER : "lịch sử vật phẩm"
    CHARACTER ||--o{ CURRENCY_LEDGER : "lịch sử tiền"
    CHARACTER ||--o{ CHARACTER_SKILL : "đã học"
    SKILL_TEMPLATE ||--o{ CHARACTER_SKILL : "định nghĩa"
    CHARACTER ||--o{ CHARACTER_QUEST : "đã nhận"
    QUEST_TEMPLATE ||--o{ CHARACTER_QUEST : "định nghĩa"
    NPC_TEMPLATE |o--o{ QUEST_TEMPLATE : "giao nhiệm vụ"
    NPC_TEMPLATE ||--o{ NPC_PLACEMENT : "đặt trên map"
    NPC_TEMPLATE |o--o{ SHOP : "mở cửa hàng"
    SHOP ||--o{ SHOP_ITEM : "bán"
    ITEM_TEMPLATE ||--o{ SHOP_ITEM : "được bán"
    MONSTER_TEMPLATE ||--o{ MAP_SPAWN : "sinh tại"
    BOSS_TEMPLATE ||--o{ BOSS_SCHEDULE : "lịch xuất hiện"
    BOSS_TEMPLATE ||--o{ BOSS_KILL_LOG : "lượt xuất hiện"
    BOSS_KILL_LOG ||--o{ BOSS_DAMAGE_ENTRY : "xếp hạng sát thương"
    CHARACTER ||--o{ BOSS_DAMAGE_ENTRY : "gây sát thương"
    CHARACTER ||--o| PET : "có đệ tử"
    GUILD ||--o{ GUILD_MEMBER : "gồm"
    CHARACTER ||--o| GUILD_MEMBER : "tham gia"
    GUILD ||--o{ GUILD_LOG : "nhật ký"
    CHARACTER ||--o{ FRIENDSHIP : "kết bạn"
    CHARACTER ||--o{ TRADE_LOG : "giao dịch"
    TRADE_LOG ||--o{ TRADE_LOG_ITEM : "chuyển"
    ITEM_TEMPLATE |o--o{ UPGRADE_RULE : "vật phẩm bảo vệ"
    GAME_EVENT |o--o{ BOSS_SCHEDULE : "kích hoạt"
    ANNOUNCEMENT |o--o{ GAME_EVENT : "thông báo"
    CHARACTER ||--o{ CHAT_REPORT : "báo cáo"
    CHAT_REPORT |o--o{ ACCOUNT_BAN : "dẫn tới"
```

---

## 2. Bảng theo giai đoạn

Một bảng chỉ được migrate ở giai đoạn ghi trong cột GĐ (mục 5, mục 8). Cột/quan hệ ghi chú `// [GĐn]` trong schema được thêm bằng migration của GĐn.

| Model | Bảng | GĐ | Mục đích |
|---|---|---|---|
| `Account` | `accounts` | GĐ1 | Tài khoản, vai trò, trạng thái, phiên bản điều khoản đã chấp nhận |
| `AuthSession` | `auth_sessions` | GĐ1 | Phiên đăng nhập = một họ refresh token, `id` = `sid` (D-12) |
| `PasswordResetToken` | `password_reset_tokens` | GĐ1 | Token đặt lại mật khẩu: hash, 30 phút, dùng 1 lần (D-13) |
| `Character` | `characters` | GĐ1 | Nhân vật: tộc, ngoại hình, chỉ số, tiền, vị trí đã lưu |
| `ServerSetting` | `server_settings` | GĐ1 | Key → JSON; GĐ1 chỉ có `terms` (D-14, D-31) |
| `Announcement` | `announcements` | GĐ1 | Thông báo `MAINTENANCE` / `EVENT` (D-14) |
| `AuditLog` | `audit_logs` | GĐ1 | Nhật ký kiểm toán: đăng nhập, nhân vật, kick, công cụ dev |
| `MonsterTemplate` | `monster_templates` | GĐ2 | Mẫu quái: chỉ số, EXP, vàng, bảng rơi, AI |
| `MapSpawn` | `map_spawns` | GĐ2 | Vùng sinh quái và số quái tối đa trên map |
| `ItemTemplate` | `item_templates` | GĐ3 | Mẫu vật phẩm 9 loại |
| `ItemInstance` | `item_instances` | GĐ3 | Từng vật phẩm có UUID: túi đồ, trang bị, rương |
| `ItemLedger` | `item_ledger` | GĐ3 | Sổ cái vật phẩm append-only |
| `CurrencyLedger` | `currency_ledger` | GĐ3 | Sổ cái vàng/đá quý append-only |
| `NpcTemplate` | `npc_templates` | GĐ4 | Mẫu NPC: hội thoại, chức năng |
| `NpcPlacement` | `npc_placements` | GĐ4 | Vị trí NPC trên map, đích dịch chuyển |
| `Shop` | `shops` | GĐ4 | Cửa hàng gắn NPC |
| `ShopItem` | `shop_items` | GĐ4 | Mặt hàng: giá, đổi vật phẩm, giới hạn ngày |
| `QuestTemplate` | `quest_templates` | GĐ4 | Mẫu nhiệm vụ chính/phụ/hằng ngày |
| `CharacterQuest` | `character_quests` | GĐ4 | Nhiệm vụ đã nhận và tiến độ |
| `SkillTemplate` | `skill_templates` | GĐ5 | Mẫu kỹ năng theo tộc và theo cấp |
| `CharacterSkill` | `character_skills` | GĐ5 | Kỹ năng đã học, cấp, ô phím tắt |
| `Pet` | `pets` | GĐ5 | Đệ tử (tối đa 1 mỗi nhân vật) |
| `BossTemplate` | `boss_templates` | GĐ5 | Mẫu boss: giai đoạn, bảng thưởng |
| `BossSchedule` | `boss_schedules` | GĐ5 | Lịch xuất hiện boss (cột `game_event_id` thêm ở GĐ8) |
| `BossKillLog` | `boss_kill_logs` | GĐ5 | Mỗi lượt boss xuất hiện |
| `BossDamageEntry` | `boss_damage_entries` | GĐ5 | Xếp hạng sát thương, trạng thái trao thưởng |
| `Guild` | `guilds` | GĐ6 | Bang hội |
| `GuildMember` | `guild_members` | GĐ6 | Thành viên và cấp bậc |
| `GuildLog` | `guild_logs` | GĐ6 | Nhật ký bang |
| `Friendship` | `friendships` | GĐ6 | Bạn bè, lời mời, chặn |
| `ChatReport` | `chat_reports` | GĐ6 | Báo cáo tin nhắn vi phạm |
| `TradeLog` | `trade_logs` | GĐ7 | Nhật ký phiên giao dịch |
| `TradeLogItem` | `trade_log_items` | GĐ7 | Vật phẩm đã chuyển trong giao dịch |
| `UpgradeRule` | `upgrade_rules` | GĐ7 | Tỉ lệ, chi phí, nguyên liệu nâng cấp (admin chỉnh) |
| `GameEvent` | `game_events` | GĐ8 | Sự kiện game do admin tạo |
| `AccountBan` | `account_bans` | GĐ8 | Lịch sử cấm chơi / cấm chat |

Không có bảng: **Party** (GĐ6, RAM/Redis), **Inventory/Equipment** (GĐ3, = `item_instances.location`), **Map** (file Tiled), **lịch sử chat** (không lưu ở GĐ1 theo D-11; từ GĐ6 chỉ lưu bản chụp trong `chat_reports`).

---

## 3. Prisma schema toàn game

Đây là bản thiết kế cho **toàn bộ game**. File thật `apps/server/prisma/schema.prisma` chỉ chứa phần của các giai đoạn đã triển khai (mục 5). Khối dưới đây đã chạy `prisma validate (Prisma 6)` thành công: `DATABASE_URL="postgresql://u:p@localhost:5432/db" npx -y prisma@6 validate --schema schema.prisma`.

```prisma
// DRAGON WORLD — schema Prisma dự kiến cho TOÀN game (tài liệu thiết kế, xem docs/DATABASE.md).
// File thật apps/server/prisma/schema.prisma CHỈ chứa model của các giai đoạn đã triển khai.
// Nhãn "/// [GĐn]" trên enum/model = giai đoạn tạo migration; chú thích "// [GĐn]" cuối dòng = cột/quan hệ thêm ở giai đoạn đó.
// CHECK, partial index, trigger append-only: SQL thô trong migration (DATABASE.md mục 8.3).

generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

// ============================== ENUM ==============================

/// [GĐ1] Vai trò tài khoản, đưa vào claim `role` của access token
enum AccountRole {
  PLAYER
  MODERATOR
  GM
  ADMIN
}

/// [GĐ1] Trạng thái tài khoản (cờ tra nhanh; lịch sử cấm ở account_bans từ GĐ8)
enum AccountStatus {
  ACTIVE
  BANNED
}

/// [GĐ1] Lý do thu hồi một phiên (họ refresh token)
enum SessionRevokeReason {
  LOGOUT
  TOKEN_REUSE
  PASSWORD_RESET
  ACCOUNT_BANNED
  ADMIN
}

/// [GĐ1] Loại thông báo ở màn đăng nhập (D-14)
enum AnnouncementKind {
  MAINTENANCE
  EVENT
}

/// [GĐ1] Chủng tộc: Nhân Tộc, Linh Tộc, Huyết Tộc
enum CharacterRace {
  HUMAN
  SPIRIT
  BLOOD
}

/// [GĐ1] Hướng mặt khi lưu vị trí
enum Facing {
  LEFT
  RIGHT
}

/// [GĐ2] Hành vi gốc của quái khi chưa phát hiện người chơi
enum MonsterAiType {
  STATIC
  PATROL
}

/// [GĐ3] Loại vật phẩm (Phần 10)
enum ItemCategory {
  TOP
  BOTTOM
  GLOVES
  BOOTS
  ACCESSORY
  CONSUMABLE
  QUEST
  SPECIAL
  MATERIAL
}

/// [GĐ3] Độ hiếm
enum ItemRarity {
  COMMON
  UNCOMMON
  RARE
  EPIC
  LEGENDARY
}

/// [GĐ3] Quy tắc ràng buộc vật phẩm vào nhân vật
enum ItemBindType {
  NONE
  ON_PICKUP
  ON_EQUIP
}

/// [GĐ3] Vị trí của item_instances
enum ItemLocation {
  INVENTORY
  EQUIPPED
  STORAGE
}

/// [GĐ3] Nguồn tạo ra một item_instances
enum ItemCreatedReason {
  STARTER
  LOOT
  SHOP_BUY
  EXCHANGE
  QUEST_REWARD
  BOSS_REWARD
  EVENT_REWARD
  STACK_SPLIT
  ADMIN_GRANT
}

/// [GĐ3] Hành động ghi vào item_ledger
enum ItemLedgerAction {
  CREATE
  DESTROY
  CONSUME
  SELL
  MOVE
  EQUIP
  UNEQUIP
  SPLIT
  MERGE
  TRADE_OUT
  TRADE_IN
  UPGRADE
  LOCK
  UNLOCK
  ADMIN_ADJUST
}

/// [GĐ3] Loại tiền tệ
enum CurrencyType {
  GOLD
  GEMS
}

/// [GĐ3] Hành động ghi vào currency_ledger
enum CurrencyLedgerAction {
  STARTER
  LOOT_PICKUP
  ITEM_SELL
  SHOP_BUY
  NPC_SERVICE
  QUEST_REWARD
  BOSS_REWARD
  EVENT_REWARD
  SKILL_LEARN
  TRADE_OUT
  TRADE_IN
  UPGRADE_COST
  GUILD_CREATE
  GUILD_DONATE
  ADMIN_ADJUST
}

/// [GĐ4] Chức năng NPC (Phần 13)
enum NpcFunction {
  QUEST
  SHOP
  EXCHANGE
  TELEPORT
  UPGRADE
  TUTORIAL
  STORAGE
}

/// [GĐ4] Loại nhiệm vụ (thu thập/đánh quái/boss là loại MỤC TIÊU trong objectives)
enum QuestType {
  MAIN
  SIDE
  DAILY
}

/// [GĐ4] Trạng thái nhiệm vụ của nhân vật
enum QuestStatus {
  IN_PROGRESS
  COMPLETED
  CLAIMED
  ABANDONED
}

/// [GĐ5] Nhóm kỹ năng (Phần 7)
enum SkillKind {
  ATTACK
  ENERGY
  DEFENSE
  SPECIAL
  AREA
}

/// [GĐ5] Kiểu mục tiêu của kỹ năng
enum SkillTargetType {
  SELF
  ENEMY
  ALLY
  AREA
}

/// [GĐ5] Chế độ hành vi đệ tử = giá trị của lệnh pet:command (MASTER_SPEC Phần 12)
enum PetStance {
  FOLLOW
  ATTACK
  ASSIST
  REST
}

/// [GĐ5] Cách lên lịch boss
enum BossScheduleType {
  INTERVAL
  DAILY_TIMES
  EVENT
}

/// [GĐ5] Kết thúc một lượt boss
enum BossOutcome {
  KILLED
  DESPAWNED
}

/// [GĐ6] Cấp bậc bang hội
enum GuildRank {
  LEADER
  VICE_LEADER
  ELDER
  MEMBER
}

/// [GĐ6] Hành động ghi guild_logs
enum GuildLogAction {
  CREATE
  JOIN
  LEAVE
  KICK
  PROMOTE
  DEMOTE
  TRANSFER_LEADER
  NOTICE_UPDATE
  DONATE
  LEVEL_UP
  DISBAND
}

/// [GĐ6] Trạng thái quan hệ bạn bè
enum FriendshipStatus {
  PENDING
  ACCEPTED
  BLOCKED
}

/// [GĐ6] Kênh chat (GĐ1 chỉ có MAP)
enum ChatChannel {
  MAP
  WORLD
  PRIVATE
  PARTY
  GUILD
}

/// [GĐ6] Lý do báo cáo chat
enum ChatReportReason {
  SPAM
  ABUSE
  SCAM
  CHEATING
  OTHER
}

/// [GĐ6] Trạng thái xử lý báo cáo
enum ChatReportStatus {
  OPEN
  REVIEWING
  ACTIONED
  DISMISSED
}

/// [GĐ7] Kết quả phiên giao dịch
enum TradeLogStatus {
  COMPLETED
  CANCELLED
  FAILED
}

/// [GĐ7] Hình phạt khi nâng cấp thất bại (không bao giờ phá huỷ vật phẩm)
enum UpgradeFailPenalty {
  KEEP_LEVEL
  DOWNGRADE_ONE
  RESET_TO_ZERO
}

/// [GĐ8] Loại sự kiện game
enum GameEventKind {
  EXP_BOOST
  DROP_BOOST
  GOLD_BOOST
  BOSS_INVASION
  GUILD_EVENT
  CUSTOM
}

/// [GĐ8] Phạm vi lệnh cấm
enum BanScope {
  GAME
  CHAT
}

// ============================== GĐ1 ==============================

/// [GĐ1] Tài khoản đăng nhập. passwordHash bị omit toàn cục, không bao giờ trả ra API.
model Account {
  id                 String        @id @default(uuid()) @db.Uuid
  username           String        @db.VarChar(20) // luôn chữ thường: 4–20 ký tự [a-z0-9_] (mục 4.1)
  usernameNormalized String        @unique @map("username_normalized") @db.VarChar(20) // = username (username luôn chữ thường, mục 4.1)
  email              String        @unique @db.VarChar(254) // đã trim + lowercase trước khi lưu
  passwordHash       String        @map("password_hash") @db.VarChar(255) // chuỗi PHC "$argon2id$..."
  role               AccountRole   @default(PLAYER)
  status             AccountStatus @default(ACTIVE)
  termsVersion       String        @map("terms_version") @db.VarChar(32)
  termsAcceptedAt    DateTime      @map("terms_accepted_at") @db.Timestamptz(3)
  passwordChangedAt  DateTime?     @map("password_changed_at") @db.Timestamptz(3)
  lastLoginAt        DateTime?     @map("last_login_at") @db.Timestamptz(3)
  createdAt          DateTime      @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt          DateTime      @updatedAt @map("updated_at") @db.Timestamptz(3)

  sessions            AuthSession[]
  passwordResetTokens PasswordResetToken[]
  characters          Character[]
  auditLogs           AuditLog[]           @relation("AuditActor")
  announcements       Announcement[]       @relation("AnnouncementCreatedBy")
  settingsUpdated     ServerSetting[]      @relation("SettingUpdatedBy")
  reportsHandled      ChatReport[]         @relation("ReportHandledBy") // [GĐ6]
  upgradeRulesUpdated UpgradeRule[]        @relation("UpgradeRuleUpdatedBy") // [GĐ7]
  gameEventsCreated   GameEvent[]          @relation("GameEventCreatedBy") // [GĐ8]
  bans                AccountBan[]         @relation("BanTarget") // [GĐ8]
  bansIssued          AccountBan[]         @relation("BanIssuedBy") // [GĐ8]
  bansRevoked         AccountBan[]         @relation("BanRevokedBy") // [GĐ8]

  @@index([createdAt])
  @@map("accounts")
}

/// [GĐ1] Phiên đăng nhập = một họ refresh token; id chính là claim `sid` của JWT (D-12).
model AuthSession {
  id               String               @id @default(uuid()) @db.Uuid
  accountId        String               @map("account_id") @db.Uuid
  refreshTokenHash String               @unique @map("refresh_token_hash") @db.Char(64) // SHA-256 hex của token hiện hành
  currentGen       Int                  @default(0) @map("current_gen") // thế hệ của token hiện hành, cũng là số lần đã xoay; token có MAC đúng mà gen < currentGen → TOKEN_REUSE (D-43)
  rememberMe       Boolean              @map("remember_me")
  expiresAt        DateTime             @map("expires_at") @db.Timestamptz(3) // tuyệt đối: +30 ngày hoặc +12 giờ
  lastUsedAt       DateTime             @default(now()) @map("last_used_at") @db.Timestamptz(3)
  revokedAt        DateTime?            @map("revoked_at") @db.Timestamptz(3)
  revokeReason     SessionRevokeReason? @map("revoke_reason")
  userAgent        String?              @map("user_agent") @db.VarChar(256) // cắt còn 256 ký tự
  ip               String?              @db.Inet
  createdAt        DateTime             @default(now()) @map("created_at") @db.Timestamptz(3)

  account Account @relation(fields: [accountId], references: [id], onDelete: Cascade)

  @@index([accountId, revokedAt])
  @@index([expiresAt])
  @@map("auth_sessions")
}

/// [GĐ1] Token đặt lại mật khẩu: 256-bit, lưu SHA-256, hạn 30 phút, dùng một lần (D-13).
model PasswordResetToken {
  id        String    @id @default(uuid()) @db.Uuid
  accountId String    @map("account_id") @db.Uuid
  tokenHash String    @unique @map("token_hash") @db.Char(64)
  expiresAt DateTime  @map("expires_at") @db.Timestamptz(3)
  usedAt    DateTime? @map("used_at") @db.Timestamptz(3)
  requestIp String?   @map("request_ip") @db.Inet
  createdAt DateTime  @default(now()) @map("created_at") @db.Timestamptz(3)

  account Account @relation(fields: [accountId], references: [id], onDelete: Cascade)

  @@index([accountId, createdAt])
  @@index([expiresAt])
  @@map("password_reset_tokens")
}

/// [GĐ1] Nhân vật. Cột "RAM sở hữu" ghi bằng autosave 10 s (D-02); gold/gems chỉ đổi trong transaction (từ GĐ3).
model Character {
  id             String        @id @default(uuid()) @db.Uuid
  accountId      String        @map("account_id") @db.Uuid
  name           String        @db.VarChar(16) // sau NFC + trim; 3–16 code point theo CHARACTER_NAME_REGEX (mục 11.5, D-15)
  nameNormalized String?       @unique @map("name_normalized") @db.VarChar(16) // lowercase(NFC(name)); NULL khi xoá mềm (D-15)
  race           CharacterRace
  appearance     Json // { v: 1, gender: 'MALE' | 'FEMALE', hairStyle: 0..3, hairColor: 0..3, outfitColor: 0..2 } (D-40)
  level          Int           @default(1)
  exp            BigInt        @default(0)
  power          BigInt        @default(0)
  potential      BigInt        @default(0)
  hp             Int
  ki             Int
  hpPoints       Int           @default(0) @map("hp_points")
  kiPoints       Int           @default(0) @map("ki_points")
  atkPoints      Int           @default(0) @map("atk_points")
  defPoints      Int           @default(0) @map("def_points")
  gold           BigInt        @default(0) // CHECK (gold >= 0)
  gems           Int           @default(0) // CHECK (gems >= 0)
  mapId          String        @default("dawn_village") @map("map_id") @db.VarChar(64)
  posX           Float         @map("pos_x")
  posY           Float         @map("pos_y") // y = đáy chân
  facing         Facing        @default(RIGHT)
  playTimeSec    Int           @default(0) @map("play_time_sec")
  version        Int           @default(0) // optimistic lock cho cột DB sở hữu (gold, gems, xoá)
  lastLoginAt    DateTime?     @map("last_login_at") @db.Timestamptz(3)
  deletedAt      DateTime?     @map("deleted_at") @db.Timestamptz(3)
  createdAt      DateTime      @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt      DateTime      @updatedAt @map("updated_at") @db.Timestamptz(3)
  inventorySize  Int           @default(40) @map("inventory_size") // [GĐ3] số ô túi đồ: 40 = 8 cột × 5 hàng (MASTER_SPEC Phần 10), slot 0..inventorySize-1
  storageSize    Int           @default(40) @map("storage_size") // [GĐ3] số ô rương (slot 0..storageSize-1)

  account                   Account           @relation(fields: [accountId], references: [id], onDelete: Restrict)
  auditLogs                 AuditLog[]
  items                     ItemInstance[] // [GĐ3]
  itemLedger                ItemLedger[]      @relation("ItemLedgerCharacter") // [GĐ3]
  itemLedgerCounterpart     ItemLedger[]      @relation("ItemLedgerCounterpart") // [GĐ3]
  currencyLedger            CurrencyLedger[]  @relation("CurrencyLedgerCharacter") // [GĐ3]
  currencyLedgerCounterpart CurrencyLedger[]  @relation("CurrencyLedgerCounterpart") // [GĐ3]
  quests                    CharacterQuest[] // [GĐ4]
  skills                    CharacterSkill[] // [GĐ5]
  pet                       Pet? // [GĐ5]
  bossKills                 BossKillLog[]     @relation("BossKiller") // [GĐ5]
  bossDamage                BossDamageEntry[] // [GĐ5]
  guildMember               GuildMember? // [GĐ6]
  guildLogsActor            GuildLog[]        @relation("GuildLogActor") // [GĐ6]
  guildLogsTarget           GuildLog[]        @relation("GuildLogTarget") // [GĐ6]
  friendshipsA              Friendship[]      @relation("FriendshipA") // [GĐ6]
  friendshipsB              Friendship[]      @relation("FriendshipB") // [GĐ6]
  friendshipsActed          Friendship[]      @relation("FriendshipActor") // [GĐ6]
  reportsFiled              ChatReport[]      @relation("ReportReporter") // [GĐ6]
  reportsReceived           ChatReport[]      @relation("ReportTarget") // [GĐ6]
  tradesAsA                 TradeLog[]        @relation("TradeLogA") // [GĐ7]
  tradesAsB                 TradeLog[]        @relation("TradeLogB") // [GĐ7]
  tradeItemsGiven           TradeLogItem[]    @relation("TradeItemFrom") // [GĐ7]
  tradeItemsReceived        TradeLogItem[]    @relation("TradeItemTo") // [GĐ7]

  @@index([accountId, deletedAt])
  @@index([power(sort: Desc)])
  @@map("characters")
}

/// [GĐ1] Cấu hình key → JSON. GĐ1 chỉ có key "terms" = { version, content } (D-14, D-31).
model ServerSetting {
  key         String   @id @db.VarChar(64)
  value       Json
  updatedById String?  @map("updated_by_id") @db.Uuid
  createdAt   DateTime @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt   DateTime @updatedAt @map("updated_at") @db.Timestamptz(3)

  updatedBy Account? @relation("SettingUpdatedBy", fields: [updatedById], references: [id], onDelete: SetNull)

  @@map("server_settings")
}

/// [GĐ1] Thông báo bảo trì/sự kiện cho màn đăng nhập và GET /api/public/status (D-14). Văn bản thuần, không HTML.
model Announcement {
  id          String           @id @default(uuid()) @db.Uuid
  kind        AnnouncementKind
  title       String           @db.VarChar(120)
  body        String           @db.VarChar(2000)
  priority    Int              @default(0) // lớn hơn hiện trước
  isActive    Boolean          @default(true) @map("is_active")
  startsAt    DateTime?        @map("starts_at") @db.Timestamptz(3) // NULL = hiện ngay
  endsAt      DateTime?        @map("ends_at") @db.Timestamptz(3) // NULL = không hết hạn
  createdById String?          @map("created_by_id") @db.Uuid
  createdAt   DateTime         @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt   DateTime         @updatedAt @map("updated_at") @db.Timestamptz(3)

  createdBy  Account?    @relation("AnnouncementCreatedBy", fields: [createdById], references: [id], onDelete: SetNull)
  gameEvents GameEvent[] // [GĐ8]

  @@index([isActive, kind, startsAt])
  @@map("announcements")
}

/// [GĐ1] Nhật ký kiểm toán: chỉ INSERT (bảo đảm bằng `REVOKE UPDATE` ở production, mục 12.3; không dùng trigger vì FK SetNull), giữ 180 ngày.
model AuditLog {
  id             BigInt   @id @default(autoincrement())
  action         String   @db.VarChar(64) // "domain.action[.result]", ví dụ auth.login.fail, dev.stats.set
  actorAccountId String?  @map("actor_account_id") @db.Uuid
  characterId    String?  @map("character_id") @db.Uuid
  targetType     String?  @map("target_type") @db.VarChar(32)
  targetId       String?  @map("target_id") @db.VarChar(64)
  ip             String?  @db.Inet
  userAgent      String?  @map("user_agent") @db.VarChar(256)
  metadata       Json? // không bao giờ chứa mật khẩu, token, hash
  createdAt      DateTime @default(now()) @map("created_at") @db.Timestamptz(3)

  actor     Account?   @relation("AuditActor", fields: [actorAccountId], references: [id], onDelete: SetNull)
  character Character? @relation(fields: [characterId], references: [id], onDelete: SetNull)

  @@index([actorAccountId, createdAt])
  @@index([action, createdAt])
  @@index([createdAt])
  @@map("audit_logs")
}

// ============================== GĐ2 ==============================

/// [GĐ2] Mẫu quái (Phần 8). Seed từ packages/shared/content/seed/monsters.json.
model MonsterTemplate {
  id               String        @id @db.VarChar(64) // mã nội dung, ví dụ "meadow_slime"
  name             String        @db.VarChar(64)
  level            Int
  hpMax            Int           @map("hp_max")
  atk              Int
  def              Int
  critBp           Int           @default(0) @map("crit_bp") // basis point: 500 = 5%
  expReward        Int           @map("exp_reward")
  goldMin          Int           @default(0) @map("gold_min")
  goldMax          Int           @default(0) @map("gold_max")
  dropTable        Json          @default("[]") @map("drop_table") // [{ itemTemplateId, chanceBp, min, max }] (dùng từ GĐ3)
  aiType           MonsterAiType @default(PATROL) @map("ai_type")
  detectRangePx    Int           @map("detect_range_px")
  attackRangePx    Int           @map("attack_range_px")
  moveSpeed        Int           @map("move_speed") // px/s
  attackCooldownMs Int           @map("attack_cooldown_ms")
  respawnMs        Int           @map("respawn_ms")
  hitboxW          Int           @map("hitbox_w")
  hitboxH          Int           @map("hitbox_h")
  spriteKey        String        @map("sprite_key") @db.VarChar(64)
  isActive         Boolean       @default(true) @map("is_active")
  createdAt        DateTime      @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt        DateTime      @updatedAt @map("updated_at") @db.Timestamptz(3)

  spawns MapSpawn[]

  @@map("monster_templates")
}

/// [GĐ2] Vùng sinh quái trên một map (hình học map vẫn ở file Tiled).
model MapSpawn {
  id                String   @id @default(uuid()) @db.Uuid
  mapId             String   @map("map_id") @db.VarChar(64)
  monsterTemplateId String   @map("monster_template_id") @db.VarChar(64)
  areaX             Int      @map("area_x") // mép trái vùng sinh (px)
  areaW             Int      @map("area_w") // bề rộng vùng sinh (px)
  groundY           Int      @map("ground_y") // y chân quái (px)
  maxAlive          Int      @map("max_alive")
  respawnMs         Int?     @map("respawn_ms") // NULL = lấy của template
  isActive          Boolean  @default(true) @map("is_active")
  createdAt         DateTime @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt         DateTime @updatedAt @map("updated_at") @db.Timestamptz(3)

  monster MonsterTemplate @relation(fields: [monsterTemplateId], references: [id], onDelete: Restrict)

  @@index([mapId, isActive])
  @@map("map_spawns")
}

// ============================== GĐ3 ==============================

/// [GĐ3] Mẫu vật phẩm (Phần 10).
model ItemTemplate {
  id              String         @id @db.VarChar(64) // ví dụ "cloth_top_1"
  name            String         @db.VarChar(64)
  description     String         @default("") @db.VarChar(500)
  iconKey         String         @map("icon_key") @db.VarChar(64)
  category        ItemCategory
  rarity          ItemRarity     @default(COMMON)
  maxStack        Int            @default(1) @map("max_stack") // 1 = không cộng dồn
  stats           Json           @default("{}") // { atk?, def?, hpMax?, kiMax?, critBp?, dodgeBp? }
  requiredLevel   Int            @default(1) @map("required_level")
  requiredRace    CharacterRace? @map("required_race") // NULL = mọi tộc
  sellPrice       BigInt         @default(0) @map("sell_price")
  useEffect       Json?          @map("use_effect") // CONSUMABLE: { type: "RESTORE_HP_PCT", value: 30, durationMs: 5000 }
  useCooldownMs   Int            @default(0) @map("use_cooldown_ms")
  bindType        ItemBindType   @default(NONE) @map("bind_type")
  tradable        Boolean        @default(true)
  sellable        Boolean        @default(true)
  destroyable     Boolean        @default(true)
  maxUpgradeLevel Int            @default(0) @map("max_upgrade_level")
  isActive        Boolean        @default(true) @map("is_active")
  createdAt       DateTime       @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt       DateTime       @updatedAt @map("updated_at") @db.Timestamptz(3)

  instances          ItemInstance[]
  ledger             ItemLedger[]
  shopItems          ShopItem[] // [GĐ4]
  tradeItems         TradeLogItem[] // [GĐ7]
  upgradeProtections UpgradeRule[]  @relation("UpgradeProtectionItem") // [GĐ7]

  @@index([category])
  @@map("item_templates")
}

/// [GĐ3] Một vật phẩm cụ thể có UUID riêng — nền tảng chống dupe (mục 6).
model ItemInstance {
  id               String            @id @default(uuid()) @db.Uuid
  templateId       String            @map("template_id") @db.VarChar(64)
  ownerCharacterId String            @map("owner_character_id") @db.Uuid
  location         ItemLocation
  slot             Int // CHECK (slot >= 0); EQUIPPED: 0 TOP, 1 BOTTOM, 2 GLOVES, 3 BOOTS, 4 ACCESSORY
  quantity         Int               @default(1) // CHECK (quantity > 0)
  version          Int               @default(0) // optimistic lock
  upgradeLevel     Int               @default(0) @map("upgrade_level")
  isLocked         Boolean           @default(false) @map("is_locked")
  boundToCharacter Boolean           @default(false) @map("bound_to_character")
  options          Json              @default("[]") // dòng chỉ số ngẫu nhiên: [{ stat: "atk", value: 3 }]
  createdReason    ItemCreatedReason @map("created_reason")
  sourceRef        String?           @map("source_ref") @db.VarChar(80) // "monster:meadow_slime", "boss_kill_log:42"...
  createdAt        DateTime          @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt        DateTime          @updatedAt @map("updated_at") @db.Timestamptz(3)

  template ItemTemplate @relation(fields: [templateId], references: [id], onDelete: Restrict)
  owner    Character    @relation(fields: [ownerCharacterId], references: [id], onDelete: Restrict)

  @@unique([ownerCharacterId, location, slot])
  @@index([templateId])
  @@map("item_instances")
}

/// [GĐ3] Sổ cái vật phẩm append-only (trigger chặn UPDATE/DELETE), giữ vĩnh viễn.
model ItemLedger {
  id                     BigInt           @id @default(autoincrement())
  action                 ItemLedgerAction
  reason                 String           @db.VarChar(64) // "inv:drop", "upgrade:material", "trade:complete"...
  characterId            String           @map("character_id") @db.Uuid
  itemInstanceId         String           @map("item_instance_id") @db.Uuid // KHÔNG FK: instance có thể đã bị xoá
  templateId             String           @map("template_id") @db.VarChar(64)
  quantityDelta          Int              @map("quantity_delta") // theo góc nhìn characterId: +nhận, −mất, 0 di chuyển
  quantityAfter          Int              @map("quantity_after") // số lượng instance sau thao tác, 0 = đã xoá
  fromLocation           ItemLocation?    @map("from_location")
  fromSlot               Int?             @map("from_slot")
  toLocation             ItemLocation?    @map("to_location")
  toSlot                 Int?             @map("to_slot")
  upgradeLevelAfter      Int?             @map("upgrade_level_after")
  counterpartCharacterId String?          @map("counterpart_character_id") @db.Uuid
  requestId              String?          @map("request_id") @db.Uuid
  refType                String?          @map("ref_type") @db.VarChar(32) // trade_log | boss_kill_log | shop_item | quest | audit_log
  refId                  String?          @map("ref_id") @db.VarChar(64)
  meta                   Json? // nâng cấp: { ruleId, rateBp, roll, result }
  createdAt              DateTime         @default(now()) @map("created_at") @db.Timestamptz(3)

  character   Character    @relation("ItemLedgerCharacter", fields: [characterId], references: [id], onDelete: Restrict)
  counterpart Character?   @relation("ItemLedgerCounterpart", fields: [counterpartCharacterId], references: [id], onDelete: Restrict)
  template    ItemTemplate @relation(fields: [templateId], references: [id], onDelete: Restrict)

  @@index([characterId, createdAt])
  @@index([itemInstanceId, id])
  @@index([requestId])
  @@map("item_ledger")
}

/// [GĐ3] Sổ cái tiền tệ append-only (trigger chặn UPDATE/DELETE), giữ vĩnh viễn.
model CurrencyLedger {
  id                     BigInt               @id @default(autoincrement())
  characterId            String               @map("character_id") @db.Uuid
  currency               CurrencyType
  action                 CurrencyLedgerAction
  reason                 String               @db.VarChar(64)
  delta                  BigInt // âm = trừ, dương = cộng
  balanceAfter           BigInt               @map("balance_after") // lấy từ RETURNING của UPDATE có điều kiện
  counterpartCharacterId String?              @map("counterpart_character_id") @db.Uuid
  requestId              String?              @map("request_id") @db.Uuid
  refType                String?              @map("ref_type") @db.VarChar(32)
  refId                  String?              @map("ref_id") @db.VarChar(64)
  createdAt              DateTime             @default(now()) @map("created_at") @db.Timestamptz(3)

  character   Character  @relation("CurrencyLedgerCharacter", fields: [characterId], references: [id], onDelete: Restrict)
  counterpart Character? @relation("CurrencyLedgerCounterpart", fields: [counterpartCharacterId], references: [id], onDelete: Restrict)

  @@index([characterId, currency, id])
  @@index([requestId])
  @@map("currency_ledger")
}

// ============================== GĐ4 ==============================

/// [GĐ4] Mẫu NPC (Phần 13).
model NpcTemplate {
  id        String        @id @db.VarChar(64)
  name      String        @db.VarChar(64)
  title     String?       @db.VarChar(64) // ví dụ "Thợ rèn"
  spriteKey String        @map("sprite_key") @db.VarChar(64)
  dialog    Json // { start: "n1", nodes: { n1: { text, choices: [{ label, next?, action? }] } } }
  functions NpcFunction[]
  isActive  Boolean       @default(true) @map("is_active")
  createdAt DateTime      @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt DateTime      @updatedAt @map("updated_at") @db.Timestamptz(3)

  placements   NpcPlacement[]
  shops        Shop[]
  questsGiven  QuestTemplate[] @relation("QuestGiver")
  questsTurnIn QuestTemplate[] @relation("QuestTurnIn")

  @@map("npc_templates")
}

/// [GĐ4] Vị trí đặt NPC trên map.
model NpcPlacement {
  id              String   @id @default(uuid()) @db.Uuid
  npcTemplateId   String   @map("npc_template_id") @db.VarChar(64)
  mapId           String   @map("map_id") @db.VarChar(64)
  x               Int
  y               Int
  facing          Facing   @default(LEFT)
  interactRangePx Int      @default(96) @map("interact_range_px")
  teleportTargets Json     @default("[]") @map("teleport_targets") // [{ mapId, spawn, goldCost, minLevel }]
  isActive        Boolean  @default(true) @map("is_active")
  createdAt       DateTime @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt       DateTime @updatedAt @map("updated_at") @db.Timestamptz(3)

  npc NpcTemplate @relation(fields: [npcTemplateId], references: [id], onDelete: Restrict)

  @@index([mapId, isActive])
  @@map("npc_placements")
}

/// [GĐ4] Cửa hàng (bán và đổi vật phẩm).
model Shop {
  id            String   @id @db.VarChar(64) // ví dụ "dawn_village_general"
  name          String   @db.VarChar(64)
  npcTemplateId String?  @map("npc_template_id") @db.VarChar(64)
  isActive      Boolean  @default(true) @map("is_active")
  createdAt     DateTime @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt     DateTime @updatedAt @map("updated_at") @db.Timestamptz(3)

  npc   NpcTemplate? @relation(fields: [npcTemplateId], references: [id], onDelete: SetNull)
  items ShopItem[]

  @@map("shops")
}

/// [GĐ4] Mặt hàng trong cửa hàng; costItems khác rỗng = đổi vật phẩm.
model ShopItem {
  id                     String       @id @default(uuid()) @db.Uuid
  shopId                 String       @map("shop_id") @db.VarChar(64)
  itemTemplateId         String       @map("item_template_id") @db.VarChar(64)
  currency               CurrencyType @default(GOLD)
  price                  BigInt // CHECK (price >= 0)
  costItems              Json         @default("[]") @map("cost_items") // [{ itemTemplateId, quantity }]
  minLevel               Int          @default(1) @map("min_level")
  dailyLimitPerCharacter Int?         @map("daily_limit_per_character") // NULL = không giới hạn
  sortOrder              Int          @default(0) @map("sort_order")
  isActive               Boolean      @default(true) @map("is_active")
  createdAt              DateTime     @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt              DateTime     @updatedAt @map("updated_at") @db.Timestamptz(3)

  shop         Shop         @relation(fields: [shopId], references: [id], onDelete: Cascade)
  itemTemplate ItemTemplate @relation(fields: [itemTemplateId], references: [id], onDelete: Restrict)

  @@unique([shopId, itemTemplateId])
  @@map("shop_items")
}

/// [GĐ4] Mẫu nhiệm vụ: chính tuyến, phụ, hằng ngày; mục tiêu KILL/COLLECT/BOSS/TALK/REACH_LEVEL.
model QuestTemplate {
  id             String    @id @db.VarChar(64)
  name           String    @db.VarChar(80)
  description    String    @db.VarChar(1000)
  type           QuestType
  objectives     Json // [{ kind: "KILL", targetId: "meadow_slime", count: 10 }]
  requirements   Json      @default("{}") // { minLevel?, race? }
  rewards        Json // { exp, gold, items: [{ itemTemplateId, quantity }] }
  prerequisiteId String?   @map("prerequisite_id") @db.VarChar(64)
  giverNpcId     String?   @map("giver_npc_id") @db.VarChar(64)
  turnInNpcId    String?   @map("turn_in_npc_id") @db.VarChar(64)
  sortOrder      Int       @default(0) @map("sort_order")
  isActive       Boolean   @default(true) @map("is_active")
  createdAt      DateTime  @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt      DateTime  @updatedAt @map("updated_at") @db.Timestamptz(3)

  prerequisite    QuestTemplate?   @relation("QuestChain", fields: [prerequisiteId], references: [id], onDelete: SetNull)
  unlocks         QuestTemplate[]  @relation("QuestChain")
  giverNpc        NpcTemplate?     @relation("QuestGiver", fields: [giverNpcId], references: [id], onDelete: SetNull)
  turnInNpc       NpcTemplate?     @relation("QuestTurnIn", fields: [turnInNpcId], references: [id], onDelete: SetNull)
  characterQuests CharacterQuest[]

  @@index([type, isActive])
  @@map("quest_templates")
}

/// [GĐ4] Nhiệm vụ của một nhân vật; tiến độ giữ trong RAM, ghi theo autosave và khi đổi trạng thái.
model CharacterQuest {
  id              String      @id @default(uuid()) @db.Uuid
  characterId     String      @map("character_id") @db.Uuid
  questTemplateId String      @map("quest_template_id") @db.VarChar(64)
  status          QuestStatus @default(IN_PROGRESS)
  progress        Json        @default("[]") // cùng thứ tự objectives: [3, 0]
  cycleKey        String      @map("cycle_key") @db.VarChar(16) // "once" hoặc ngày "2026-11-27" (DAILY)
  acceptedAt      DateTime    @default(now()) @map("accepted_at") @db.Timestamptz(3)
  completedAt     DateTime?   @map("completed_at") @db.Timestamptz(3)
  claimedAt       DateTime?   @map("claimed_at") @db.Timestamptz(3)
  updatedAt       DateTime    @updatedAt @map("updated_at") @db.Timestamptz(3)

  character Character     @relation(fields: [characterId], references: [id], onDelete: Cascade)
  quest     QuestTemplate @relation(fields: [questTemplateId], references: [id], onDelete: Restrict)

  @@unique([characterId, questTemplateId, cycleKey])
  @@index([characterId, status])
  @@map("character_quests")
}

// ============================== GĐ5 ==============================

/// [GĐ5] Mẫu kỹ năng (Phần 7); thông số theo từng cấp nằm trong levels.
model SkillTemplate {
  id               String          @id @db.VarChar(64)
  name             String          @db.VarChar(64)
  description      String          @db.VarChar(500)
  race             CharacterRace? // NULL = kỹ năng chung
  kind             SkillKind
  targetType       SkillTargetType @map("target_type")
  maxLevel         Int             @map("max_level")
  levels           Json // [{ level, damagePct, kiCost, cooldownMs, rangePx, areaPx, effect? }]
  learnRequirement Json            @default("{}") @map("learn_requirement") // { minLevel, goldCost, itemTemplateId? }
  animKey          String          @map("anim_key") @db.VarChar(64)
  iconKey          String          @map("icon_key") @db.VarChar(64)
  sortOrder        Int             @default(0) @map("sort_order")
  isActive         Boolean         @default(true) @map("is_active")
  createdAt        DateTime        @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt        DateTime        @updatedAt @map("updated_at") @db.Timestamptz(3)

  characterSkills CharacterSkill[]

  @@index([race, isActive])
  @@map("skill_templates")
}

/// [GĐ5] Kỹ năng nhân vật đã học; hồi chiêu chỉ ở RAM.
model CharacterSkill {
  characterId     String   @map("character_id") @db.Uuid
  skillTemplateId String   @map("skill_template_id") @db.VarChar(64)
  level           Int      @default(1)
  hotbarSlot      Int?     @map("hotbar_slot") // 0..4, NULL = không gắn
  learnedAt       DateTime @default(now()) @map("learned_at") @db.Timestamptz(3)
  updatedAt       DateTime @updatedAt @map("updated_at") @db.Timestamptz(3)

  character Character     @relation(fields: [characterId], references: [id], onDelete: Cascade)
  skill     SkillTemplate @relation(fields: [skillTemplateId], references: [id], onDelete: Restrict)

  @@id([characterId, skillTemplateId])
  @@unique([characterId, hotbarSlot])
  @@map("character_skills")
}

/// [GĐ5] Đệ tử — mỗi nhân vật tối đa một (Phần 12).
model Pet {
  id               String    @id @default(uuid()) @db.Uuid
  ownerCharacterId String    @unique @map("owner_character_id") @db.Uuid
  name             String    @db.VarChar(16)
  appearance       Json // { v: 1, form: 0..2, colorVariant: 0..3, outfit: 0..2 }
  level            Int       @default(1)
  exp              BigInt    @default(0)
  hp               Int
  ki               Int
  hpMax            Int       @map("hp_max")
  kiMax            Int       @map("ki_max")
  atk              Int
  def              Int
  skills           Json      @default("[]") // id skill_templates đã mở, tối đa 4
  stance           PetStance @default(FOLLOW)
  createdAt        DateTime  @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt        DateTime  @updatedAt @map("updated_at") @db.Timestamptz(3)

  owner Character @relation(fields: [ownerCharacterId], references: [id], onDelete: Cascade)

  @@map("pets")
}

/// [GĐ5] Mẫu boss (Phần 9): nhiều giai đoạn, bảng thưởng theo hạng sát thương.
model BossTemplate {
  id                   String   @id @db.VarChar(64)
  name                 String   @db.VarChar(64)
  level                Int
  hpMax                BigInt   @map("hp_max")
  atk                  Int
  def                  Int
  phases               Json // [{ untilHpPct: 60, skillIds: ["boss_slam"], speedMul: 1.2 }]
  rewardTable          Json     @map("reward_table") // [{ rankFrom, rankTo, gold, exp, items: [{ itemTemplateId, quantity, chanceBp }] }]
  minDamageBpForReward Int      @default(100) @map("min_damage_bp_for_reward") // 100 = 1% tổng sát thương
  despawnAfterMs       Int      @map("despawn_after_ms")
  hitboxW              Int      @map("hitbox_w")
  hitboxH              Int      @map("hitbox_h")
  spriteKey            String   @map("sprite_key") @db.VarChar(64)
  isActive             Boolean  @default(true) @map("is_active")
  createdAt            DateTime @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt            DateTime @updatedAt @map("updated_at") @db.Timestamptz(3)

  schedules BossSchedule[]
  kills     BossKillLog[]

  @@map("boss_templates")
}

/// [GĐ5] Lịch xuất hiện boss.
model BossSchedule {
  id             String           @id @default(uuid()) @db.Uuid
  bossTemplateId String           @map("boss_template_id") @db.VarChar(64)
  mapId          String           @map("map_id") @db.VarChar(64)
  spawnX         Int              @map("spawn_x")
  spawnY         Int              @map("spawn_y")
  type           BossScheduleType
  intervalMin    Int?             @map("interval_min") // INTERVAL: phút sau khi lượt trước kết thúc
  dailyTimes     Json?            @map("daily_times") // DAILY_TIMES: ["12:00", "20:00"]
  timezone       String           @default("Asia/Ho_Chi_Minh") @db.VarChar(40)
  nextSpawnAt    DateTime?        @map("next_spawn_at") @db.Timestamptz(3)
  lastSpawnAt    DateTime?        @map("last_spawn_at") @db.Timestamptz(3)
  isActive       Boolean          @default(true) @map("is_active")
  createdAt      DateTime         @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt      DateTime         @updatedAt @map("updated_at") @db.Timestamptz(3)
  gameEventId    String?          @map("game_event_id") @db.Uuid // [GĐ8] type = EVENT: chỉ xuất hiện khi sự kiện đang chạy

  boss      BossTemplate  @relation(fields: [bossTemplateId], references: [id], onDelete: Restrict)
  gameEvent GameEvent?    @relation(fields: [gameEventId], references: [id], onDelete: SetNull) // [GĐ8]
  kills     BossKillLog[]

  @@index([isActive, nextSpawnAt])
  @@map("boss_schedules")
}

/// [GĐ5] Một lượt boss xuất hiện (bị hạ hoặc biến mất).
model BossKillLog {
  id                BigInt      @id @default(autoincrement())
  bossTemplateId    String      @map("boss_template_id") @db.VarChar(64)
  scheduleId        String?     @map("schedule_id") @db.Uuid
  mapId             String      @map("map_id") @db.VarChar(64)
  instanceNo        Int         @map("instance_no")
  outcome           BossOutcome
  killerCharacterId String?     @map("killer_character_id") @db.Uuid // đòn kết liễu
  totalDamage       BigInt      @map("total_damage")
  participantCount  Int         @map("participant_count")
  spawnedAt         DateTime    @map("spawned_at") @db.Timestamptz(3)
  endedAt           DateTime    @map("ended_at") @db.Timestamptz(3)
  createdAt         DateTime    @default(now()) @map("created_at") @db.Timestamptz(3)

  boss          BossTemplate      @relation(fields: [bossTemplateId], references: [id], onDelete: Restrict)
  schedule      BossSchedule?     @relation(fields: [scheduleId], references: [id], onDelete: SetNull)
  killer        Character?        @relation("BossKiller", fields: [killerCharacterId], references: [id], onDelete: Restrict)
  damageEntries BossDamageEntry[]

  @@index([bossTemplateId, endedAt])
  @@map("boss_kill_logs")
}

/// [GĐ5] Bảng xếp hạng sát thương của một lượt boss; rewardGrantedAt chống trao thưởng hai lần.
model BossDamageEntry {
  id              BigInt    @id @default(autoincrement())
  bossKillLogId   BigInt    @map("boss_kill_log_id")
  characterId     String    @map("character_id") @db.Uuid
  damage          BigInt
  rank            Int
  reward          Json? // { gold, exp, items: [{ itemTemplateId, quantity, itemInstanceId }] }
  rewardGrantedAt DateTime? @map("reward_granted_at") @db.Timestamptz(3)

  killLog   BossKillLog @relation(fields: [bossKillLogId], references: [id], onDelete: Cascade)
  character Character   @relation(fields: [characterId], references: [id], onDelete: Restrict)

  @@unique([bossKillLogId, characterId])
  @@index([characterId])
  @@map("boss_damage_entries")
}

// ============================== GĐ6 ==============================

/// [GĐ6] Bang hội (Phần 16).
model Guild {
  id             String    @id @default(uuid()) @db.Uuid
  name           String    @db.VarChar(20)
  nameNormalized String?   @unique @map("name_normalized") @db.VarChar(20) // NULL khi giải tán → giải phóng tên
  notice         String    @default("") @db.VarChar(500)
  level          Int       @default(1)
  exp            BigInt    @default(0)
  fund           BigInt    @default(0) // quỹ bang, CHECK (fund >= 0)
  memberLimit    Int       @default(20) @map("member_limit")
  version        Int       @default(0)
  disbandedAt    DateTime? @map("disbanded_at") @db.Timestamptz(3)
  createdAt      DateTime  @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt      DateTime  @updatedAt @map("updated_at") @db.Timestamptz(3)

  members GuildMember[]
  logs    GuildLog[]

  @@map("guilds")
}

/// [GĐ6] Thành viên bang; khoá chính characterId → mỗi nhân vật tối đa một bang.
model GuildMember {
  characterId  String    @id @map("character_id") @db.Uuid
  guildId      String    @map("guild_id") @db.Uuid
  rank         GuildRank @default(MEMBER) // partial unique: một LEADER mỗi bang
  contribution BigInt    @default(0)
  joinedAt     DateTime  @default(now()) @map("joined_at") @db.Timestamptz(3)

  character Character @relation(fields: [characterId], references: [id], onDelete: Cascade)
  guild     Guild     @relation(fields: [guildId], references: [id], onDelete: Cascade)

  @@index([guildId, rank])
  @@map("guild_members")
}

/// [GĐ6] Nhật ký bang hội.
model GuildLog {
  id                BigInt         @id @default(autoincrement())
  guildId           String         @map("guild_id") @db.Uuid
  action            GuildLogAction
  actorCharacterId  String?        @map("actor_character_id") @db.Uuid
  targetCharacterId String?        @map("target_character_id") @db.Uuid
  data              Json? // { rankFrom, rankTo } | { amount } | { notice }
  createdAt         DateTime       @default(now()) @map("created_at") @db.Timestamptz(3)

  guild  Guild      @relation(fields: [guildId], references: [id], onDelete: Cascade)
  actor  Character? @relation("GuildLogActor", fields: [actorCharacterId], references: [id], onDelete: SetNull)
  target Character? @relation("GuildLogTarget", fields: [targetCharacterId], references: [id], onDelete: SetNull)

  @@index([guildId, createdAt])
  @@map("guild_logs")
}

/// [GĐ6] Quan hệ bạn bè/chặn, một dòng cho mỗi cặp: characterAId < characterBId (CHECK).
model Friendship {
  id               String           @id @default(uuid()) @db.Uuid
  characterAId     String           @map("character_a_id") @db.Uuid
  characterBId     String           @map("character_b_id") @db.Uuid
  status           FriendshipStatus
  actorCharacterId String           @map("actor_character_id") @db.Uuid // người gửi lời mời hoặc người chặn
  createdAt        DateTime         @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt        DateTime         @updatedAt @map("updated_at") @db.Timestamptz(3)

  characterA Character @relation("FriendshipA", fields: [characterAId], references: [id], onDelete: Cascade)
  characterB Character @relation("FriendshipB", fields: [characterBId], references: [id], onDelete: Cascade)
  actor      Character @relation("FriendshipActor", fields: [actorCharacterId], references: [id], onDelete: Cascade)

  @@unique([characterAId, characterBId])
  @@index([characterBId, status])
  @@map("friendships")
}

/// [GĐ6] Báo cáo tin nhắn chat; nội dung lấy từ bộ đệm RAM của server, không lấy từ client.
model ChatReport {
  id                  String           @id @default(uuid()) @db.Uuid
  reporterCharacterId String           @map("reporter_character_id") @db.Uuid
  reportedCharacterId String           @map("reported_character_id") @db.Uuid
  channel             ChatChannel
  reason              ChatReportReason
  note                String?          @db.VarChar(300) // ghi chú của người báo cáo
  messageText         String           @map("message_text") @db.VarChar(200)
  messageAt           DateTime         @map("message_at") @db.Timestamptz(3)
  context             Json             @default("[]") // tối đa 20 tin trước đó: [{ fromName, text, ts }]
  status              ChatReportStatus @default(OPEN)
  handledById         String?          @map("handled_by_id") @db.Uuid
  handledAt           DateTime?        @map("handled_at") @db.Timestamptz(3)
  resolutionNote      String?          @map("resolution_note") @db.VarChar(500)
  createdAt           DateTime         @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt           DateTime         @updatedAt @map("updated_at") @db.Timestamptz(3)

  reporter  Character    @relation("ReportReporter", fields: [reporterCharacterId], references: [id], onDelete: Restrict)
  reported  Character    @relation("ReportTarget", fields: [reportedCharacterId], references: [id], onDelete: Restrict)
  handledBy Account?     @relation("ReportHandledBy", fields: [handledById], references: [id], onDelete: SetNull)
  bans      AccountBan[] // [GĐ8]

  @@index([status, createdAt])
  @@index([reportedCharacterId])
  @@map("chat_reports")
}

// ============================== GĐ7 ==============================

/// [GĐ7] Nhật ký giao dịch giữa hai người chơi; tradeId UNIQUE chặn hoàn tất hai lần.
model TradeLog {
  id           BigInt         @id @default(autoincrement())
  tradeId      String         @unique @map("trade_id") @db.Uuid // id phiên giao dịch trong RAM
  status       TradeLogStatus
  characterAId String         @map("character_a_id") @db.Uuid
  characterBId String         @map("character_b_id") @db.Uuid
  goldFromA    BigInt         @default(0) @map("gold_from_a")
  goldFromB    BigInt         @default(0) @map("gold_from_b")
  mapId        String         @map("map_id") @db.VarChar(64)
  instanceNo   Int            @map("instance_no")
  failReason   String?        @map("fail_reason") @db.VarChar(64)
  startedAt    DateTime       @map("started_at") @db.Timestamptz(3)
  createdAt    DateTime       @default(now()) @map("created_at") @db.Timestamptz(3)

  characterA Character      @relation("TradeLogA", fields: [characterAId], references: [id], onDelete: Restrict)
  characterB Character      @relation("TradeLogB", fields: [characterBId], references: [id], onDelete: Restrict)
  items      TradeLogItem[]

  @@index([characterAId, createdAt])
  @@index([characterBId, createdAt])
  @@map("trade_logs")
}

/// [GĐ7] Vật phẩm đã chuyển trong một giao dịch (ảnh chụp lúc hoàn tất).
model TradeLogItem {
  id              BigInt @id @default(autoincrement())
  tradeLogId      BigInt @map("trade_log_id")
  fromCharacterId String @map("from_character_id") @db.Uuid
  toCharacterId   String @map("to_character_id") @db.Uuid
  itemInstanceId  String @map("item_instance_id") @db.Uuid // KHÔNG FK, giống item_ledger
  itemTemplateId  String @map("item_template_id") @db.VarChar(64)
  quantity        Int
  upgradeLevel    Int    @map("upgrade_level")
  options         Json

  tradeLog     TradeLog     @relation(fields: [tradeLogId], references: [id], onDelete: Restrict)
  from         Character    @relation("TradeItemFrom", fields: [fromCharacterId], references: [id], onDelete: Restrict)
  to           Character    @relation("TradeItemTo", fields: [toCharacterId], references: [id], onDelete: Restrict)
  itemTemplate ItemTemplate @relation(fields: [itemTemplateId], references: [id], onDelete: Restrict)

  @@index([tradeLogId])
  @@index([itemInstanceId])
  @@map("trade_log_items")
}

/// [GĐ7] Luật nâng cấp theo loại trang bị và cấp hiện tại; admin chỉnh được (Phần 11).
model UpgradeRule {
  id                       String             @id @default(uuid()) @db.Uuid
  category                 ItemCategory // chỉ TOP, BOTTOM, GLOVES, BOOTS, ACCESSORY
  fromLevel                Int                @map("from_level") // nâng từ fromLevel lên fromLevel + 1
  successRateBp            Int                @map("success_rate_bp") // 0..10000
  goldCost                 BigInt             @map("gold_cost")
  materials                Json               @default("[]") // [{ itemTemplateId, quantity }]
  failPenalty              UpgradeFailPenalty @default(KEEP_LEVEL) @map("fail_penalty")
  protectionItemTemplateId String?            @map("protection_item_template_id") @db.VarChar(64)
  isActive                 Boolean            @default(true) @map("is_active")
  version                  Int                @default(0)
  updatedById              String?            @map("updated_by_id") @db.Uuid
  createdAt                DateTime           @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt                DateTime           @updatedAt @map("updated_at") @db.Timestamptz(3)

  protectionItem ItemTemplate? @relation("UpgradeProtectionItem", fields: [protectionItemTemplateId], references: [id], onDelete: SetNull)
  updatedBy      Account?      @relation("UpgradeRuleUpdatedBy", fields: [updatedById], references: [id], onDelete: SetNull)

  @@unique([category, fromLevel])
  @@map("upgrade_rules")
}

// ============================== GĐ8 ==============================

/// [GĐ8] Sự kiện game do admin tạo (nhân EXP/rơi đồ, boss xâm lược...).
model GameEvent {
  id             String        @id @default(uuid()) @db.Uuid
  code           String        @unique @db.VarChar(64)
  name           String        @db.VarChar(120)
  description    String        @default("") @db.VarChar(1000)
  kind           GameEventKind
  config         Json          @default("{}") // { multiplierBp: 15000, mapIds?: [...], bossTemplateIds?: [...] }
  startsAt       DateTime      @map("starts_at") @db.Timestamptz(3)
  endsAt         DateTime      @map("ends_at") @db.Timestamptz(3)
  isActive       Boolean       @default(false) @map("is_active")
  announcementId String?       @map("announcement_id") @db.Uuid
  createdById    String?       @map("created_by_id") @db.Uuid
  createdAt      DateTime      @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt      DateTime      @updatedAt @map("updated_at") @db.Timestamptz(3)

  announcement  Announcement?  @relation(fields: [announcementId], references: [id], onDelete: SetNull)
  createdBy     Account?       @relation("GameEventCreatedBy", fields: [createdById], references: [id], onDelete: SetNull)
  bossSchedules BossSchedule[]

  @@index([isActive, startsAt, endsAt])
  @@map("game_events")
}

/// [GĐ8] Lệnh cấm tài khoản (GAME = cấm chơi, CHAT = cấm chat); accounts.status là cờ tra nhanh.
model AccountBan {
  id           String    @id @default(uuid()) @db.Uuid
  accountId    String    @map("account_id") @db.Uuid
  scope        BanScope
  reason       String    @db.VarChar(500)
  startsAt     DateTime  @default(now()) @map("starts_at") @db.Timestamptz(3)
  expiresAt    DateTime? @map("expires_at") @db.Timestamptz(3) // NULL = vĩnh viễn
  issuedById   String?   @map("issued_by_id") @db.Uuid
  chatReportId String?   @map("chat_report_id") @db.Uuid
  revokedAt    DateTime? @map("revoked_at") @db.Timestamptz(3)
  revokedById  String?   @map("revoked_by_id") @db.Uuid
  revokeReason String?   @map("revoke_reason") @db.VarChar(500)
  createdAt    DateTime  @default(now()) @map("created_at") @db.Timestamptz(3)

  account    Account     @relation("BanTarget", fields: [accountId], references: [id], onDelete: Restrict)
  issuedBy   Account?    @relation("BanIssuedBy", fields: [issuedById], references: [id], onDelete: SetNull)
  revokedBy  Account?    @relation("BanRevokedBy", fields: [revokedById], references: [id], onDelete: SetNull)
  chatReport ChatReport? @relation(fields: [chatReportId], references: [id], onDelete: SetNull)

  @@index([accountId, scope, revokedAt])
  @@index([expiresAt])
  @@map("account_bans")
}
```

---

## 4. Giải thích từng nhóm bảng

### 4.1 Tài khoản & phiên (GĐ1)

- `accounts.username` **luôn là chữ thường**: regex chỉ nhận 4–20 ký tự `[a-z0-9_]`, nhập chữ hoa bị từ chối 400 `VALIDATION_FAILED`, server không tự đổi sang chữ thường ([PROTOCOL.md](PROTOCOL.md) mục 10.5). Vì vậy `username_normalized` luôn bằng `username`; cột vẫn giữ (`@unique`, CHECK `accounts_username_normalized_lower_check` ở mục 8.3) theo quy ước `*Normalized` (mục 1.2) để sau này nới luật username mà không đổi schema. Đăng nhập tra `username_normalized` bằng chuỗi đã trim + lowercase, nên gõ chữ hoa lúc đăng nhập vẫn khớp. `email` được trim + lowercase rồi mới lưu, `@unique`. Mười request đăng ký song song cùng email chỉ tạo được 1 dòng; lỗi Prisma `P2002` được đổi thành HTTP 409.
- `role` đi vào access token `{ sub: accountId, sid: sessionId, role }`. `status = BANNED` chặn đăng nhập REST, refresh (kiểm trước khi xoay nên token không bị xoay, D-43) và handshake (`ACCOUNT_BANNED`). GĐ1 không có thao tác cấm lúc chạy: khi test, đặt `status` trực tiếp trong DB, có hiệu lực ở lần handshake/refresh kế tiếp ([PROTOCOL.md](PROTOCOL.md) mục 8.6). Từ GĐ8, Admin API ghi `account_bans`, đặt `BANNED`, thu hồi mọi phiên và phát `admin:kick` (nội bộ, qua Redis pub/sub) để socket đang mở nhận `kicked { reason: 'ACCOUNT_BANNED' }` ngay (D-30).
- `termsVersion`, `termsAcceptedAt` lưu lúc đăng ký (body có `termsVersion` phải bằng `server_settings.terms.version`).
- `auth_sessions`: mỗi lần đăng nhập tạo 1 dòng. `expiresAt` là hạn **tuyệt đối**: `rememberMe = true` → +`REFRESH_TTL_REMEMBER_DAYS` (30 ngày), `false` → +`REFRESH_TTL_SESSION_HOURS` (12 giờ) dù cookie là cookie phiên (D-12). Xoay vòng không gia hạn `expiresAt`, nên mỗi lần xoay, cookie `dw_rt` của phiên "ghi nhớ" được đặt `Max-Age` = `floor((expiresAt − now) / 1000)` giây (thời gian còn lại), không đặt lại 30 ngày ([PROTOCOL.md](PROTOCOL.md) mục 10.4). Đăng nhập/đăng ký: server sinh `id = randomUUID()` trước, cấp token bằng `issueRefreshToken(secret, id, 0)` (đoạn mã dưới) rồi tạo dòng với `currentGen = 0` và `refreshTokenHash` = SHA-256 của token đó (D-43).
- Thu hồi phiên (logout, reset mật khẩu, cấm, phát hiện dùng lại): đặt `revokedAt`, `revokeReason`, ghi Redis `auth:revoked:sid:{sid}` với TTL = `ACCESS_TOKEN_TTL_SEC` + 5 s (905 s), cố định, tính từ **sau** commit — cận trên của thời hạn còn lại của mọi access token thuộc `sid` đó, vì `auth_sessions` không lưu `exp` của access token cấp gần nhất (+5 s bù lệch giờ ký); vì vậy hạn không tính từ mốc `revokedAt` (có thể lấy trước khi băm mật khẩu hay chờ khoá dòng), kick socket của phiên đó (D-30). Đặt lại mật khẩu thu hồi **mọi** phiên của tài khoản (D-13); đăng nhập đã verify bằng mật khẩu cũ mà đặt lại commit trước lúc tạo phiên thì không tạo được phiên (mục 7, A-182). Redis lỗi lúc ghi key sau khi DB đã commit: sid nằm trong danh sách chờ trong RAM (guard vẫn chặn), event kick vẫn phát, key được ghi lại nền (TTL = phần còn lại) tới khi được hoặc hết 905 s kể từ sau commit; request không trả lỗi. Khởi động lại: nạp từ DB các phiên tiến trình trước đã thu hồi trong 905 s gần nhất (chờ lần nạp đầu tối đa 2 s trước khi listen), DB lỗi thì thử lại tới khi được; tới khi nạp xong, guard trả 503 cho access token cấp trước lúc khởi động (A-181).
- `password_reset_tokens`: tạo token mới thì đặt `usedAt = now()` cho các token chưa dùng của cùng tài khoản (chỉ token mới nhất còn hiệu lực), trong transaction khoá dòng `accounts` (`SELECT … FOR UPDATE`) để yêu cầu đồng thời không để lại 2 token sống (A-182). Tiêu thụ token bằng `UPDATE ... WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()`, đếm đúng 1 dòng mới tiếp tục.

Định dạng, kiểm MAC và xoay vòng refresh token (D-43; compare-and-swap, an toàn khi 2 request đến cùng lúc). Thứ tự các bước đúng như [PROTOCOL.md](PROTOCOL.md) mục 10.5; định dạng cookie `dw_rt` ở mục 10.4 của file đó:

```ts
// apps/server/src/modules/auth/refresh-token.ts (GĐ1): v1.{sid}.{gen}.{nonce}.{mac}, mac = HMAC-SHA256(REFRESH_TOKEN_SECRET, sid|gen|nonce)
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const REFRESH_TOKEN_RE =
  /^v1\.([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(0|[1-9][0-9]{0,9})\.([A-Za-z0-9_-]{43})\.([A-Za-z0-9_-]{43})$/;
const MAX_GEN = 2_147_483_647; // giới hạn kiểu Int (int4) của current_gen

export const sha256Hex = (raw: string): string => createHash('sha256').update(raw).digest('hex');

const macOf = (secret: string, sid: string, gen: number, nonce: string): string =>
  createHmac('sha256', secret).update(`${sid}|${gen}|${nonce}`, 'utf8').digest('base64url'); // 32 byte → 43 ký tự

export const issueRefreshToken = (secret: string, sid: string, gen: number): string => {
  const nonce = randomBytes(32).toString('base64url'); // 256-bit → 43 ký tự
  return `v1.${sid}.${gen}.${nonce}.${macOf(secret, sid, gen, nonce)}`;
};

/** null = sai định dạng hoặc MAC sai → 401 REFRESH_INVALID, KHÔNG thu hồi phiên nào (D-43). */
export const verifyRefreshToken = (secret: string, raw: string): { sid: string; gen: number } | null => {
  const m = REFRESH_TOKEN_RE.exec(raw);
  if (!m) return null;
  const [, sid = '', genText = '', nonce = '', mac = ''] = m;
  const gen = Number(genText);
  if (gen > MAX_GEN) return null;
  const expected = macOf(secret, sid, gen, nonce);
  // Hai chuỗi đều đúng 43 ký tự ASCII (regex) nên timingSafeEqual không ném lỗi độ dài;
  // so chuỗi đã mã hoá nên biến thể base64url không chuẩn của cùng MAC cũng bị từ chối.
  return timingSafeEqual(Buffer.from(mac, 'ascii'), Buffer.from(expected, 'ascii')) ? { sid, gen } : null;
};
```

```ts
// Mã minh hoạ. Mã thật (GĐ1): apps/server/src/modules/auth/auth-session.service.ts (AuthSessionService.rotate); thu hồi phiên ở
// session-revoker.service.ts (SessionRevoker: markRevoked trong transaction; propagate sau commit = PendingRevocations + SessionRevoked + Redis auth:revoked:sid, Redis lỗi thì RevokedKeyOutbox ghi lại nền, A-181).
// Kiểu thành công của mã thật: { ok: true; account; session: { sessionId, refreshToken, rememberMe, expiresAt, issuedAt } }.
type RotateFail = { ok: false; code: 'REFRESH_INVALID' | 'ACCOUNT_BANNED' | 'MAINTENANCE' }; // 401 + xoá cookie / 403 / 503, hai mã sau không Set-Cookie
type RotateResult = RotateFail | { ok: true; account: AccountDto; sessionId: string; rememberMe: boolean; expiresAt: Date; newRefreshToken: string };

export const rotateRefreshToken = async (deps: AuthDeps, rawToken: string): Promise<RotateResult> => {
  const { prisma, config } = deps;
  // 1. Định dạng + MAC (so hằng thời gian). Sai → 401, không thu hồi gì: kẻ thứ ba không giả token để đá phiên người khác
  const parsed = verifyRefreshToken(config.REFRESH_TOKEN_SECRET, rawToken);
  if (!parsed) return { ok: false, code: 'REFRESH_INVALID' };

  // 2. Đọc phiên theo sid; refreshTokenHash bị omit toàn cục nên phải select rõ (mục 12.2)
  const now = new Date();
  const session = await prisma.authSession.findUnique({
    where: { id: parsed.sid },
    select: {
      id: true, currentGen: true, refreshTokenHash: true, rememberMe: true, revokedAt: true, expiresAt: true,
      account: { select: { id: true, username: true, email: true, role: true, status: true } },
    },
  });
  if (!session || session.revokedAt !== null || session.expiresAt <= now) return { ok: false, code: 'REFRESH_INVALID' };

  // 3. MAC đúng nhưng thế hệ cũ (cách bao nhiêu vòng cũng vậy) = dùng lại → thu hồi cả họ token (D-12, D-43)
  if (parsed.gen < session.currentGen) {
    // revokeSession chỉ ghi khi revokedAt còn NULL: revokeReason, audit 'auth.refresh.reuse_detected', Redis auth:revoked:sid 905 s, kick SESSION_REVOKED (D-30)
    await revokeSession(deps, session.id, 'TOKEN_REUSE');
    return { ok: false, code: 'REFRESH_INVALID' };
  }
  const oldHash = sha256Hex(rawToken);
  if (parsed.gen > session.currentGen || oldHash !== session.refreshTokenHash) {
    return { ok: false, code: 'REFRESH_INVALID' }; // không thu hồi; chỉ xảy ra khi lộ REFRESH_TOKEN_SECRET → log warn
  }

  // 4. Ban và bảo trì kiểm TRƯỚC khi xoay (cùng thứ tự với login): 403/503 không xoay, không Set-Cookie, token cũ vẫn dùng được (D-43).
  //    "Khoá tài khoản" của D-43 chỉ là BANNED (D-44); khoá tạm auth:lock:acc (D-13) không chặn refresh, không đá người đang chơi (D-44)
  if (session.account.status === 'BANNED') return { ok: false, code: 'ACCOUNT_BANNED' };
  if (config.MAINTENANCE_MODE && session.account.role !== 'ADMIN') return { ok: false, code: 'MAINTENANCE' };

  // 5. Compare-and-swap: thắng thì currentGen + 1 và hash của token mới
  const newRaw = issueRefreshToken(config.REFRESH_TOKEN_SECRET, session.id, parsed.gen + 1);
  const { count } = await prisma.authSession.updateMany({
    where: { id: session.id, currentGen: parsed.gen, refreshTokenHash: oldHash, revokedAt: null },
    data: { currentGen: parsed.gen + 1, refreshTokenHash: sha256Hex(newRaw), lastUsedAt: now },
  });
  if (count !== 1) {                                       // thua compare-and-swap: request khác mang đúng token này đã xoay trước
    await revokeSession(deps, session.id, 'TOKEN_REUSE'); // coi là dùng lại như bước 3, không có khoảng ân hạn (D-43, PROTOCOL.md mục 10.5)
    return { ok: false, code: 'REFRESH_INVALID' };
  }
  // Controller: Set-Cookie dw_rt = newRefreshToken; rememberMe → Max-Age = Math.floor((expiresAt − now) / 1000), không ghi nhớ → cookie phiên (PROTOCOL.md mục 10.4)
  return { ok: true, account: toAccountDto(session.account), sessionId: session.id, rememberMe: session.rememberMe, expiresAt: session.expiresAt, newRefreshToken: newRaw };
};
```

### 4.2 Nhân vật (GĐ1)

- Chỉ số gốc của từng tộc **không** nằm trong DB mà ở `packages/shared/src/race/races.ts` (D-15); DB lưu HP/KI hiện tại, điểm tiềm năng đã cộng (`hpPoints`, `kiPoints`, `atkPoints`, `defPoints`) và `level`/`exp`/`power`/`potential`. HP/KI tối đa tính bằng `packages/shared/src/character/stats.ts`. `level` luôn khớp `exp` theo bảng EXP dùng chung `packages/shared/src/config/progression.ts` (D-37): `level` là cấp n lớn nhất (tối đa 100) có `expThreshold(n) ≤ exp`. Nơi bảo đảm là server: mỗi lần `exp` đổi (công cụ dev ở GĐ1, EXP từ quái từ GĐ2), server tính lại `level` từ `progression.ts` trước khi ghi DB, có unit test của `progression.ts`. DB chỉ chặn khoảng `1 ≤ level ≤ 100` bằng CHECK (mục 8.3), không kiểm `level` khớp `exp`, vì bảng EXP còn chốt lại ở GĐ2 và đổi CHECK phải viết migration.
- Tạo nhân vật: server tự cấp chỉ số, `mapId = 'dawn_village'`, toạ độ spawn `default`; mọi trường thừa client gửi kèm (chỉ số, vị trí, `gold`...) bị từ chối 400 `VALIDATION_FAILED` vì schema `.strict()` ([PROTOCOL.md](PROTOCOL.md) mục 10.1, TC-P1-CHAR-06).
- Giới hạn `MAX_CHARACTERS_PER_ACCOUNT=3` nhân vật còn sống (D-15) được bảo đảm cả khi request song song bằng khoá dòng tài khoản:

```ts
// apps/server/src/modules/character/character.service.ts (GĐ1)
const created = await this.prisma.$transaction(async (tx) => {
  await tx.$queryRaw`SELECT id FROM accounts WHERE id = ${accountId}::uuid FOR UPDATE`; // tuần tự hoá theo tài khoản
  const alive = await tx.character.count({ where: { accountId, deletedAt: null } });
  if (alive >= this.config.MAX_CHARACTERS_PER_ACCOUNT) throw new CharacterLimitReachedError();
  return tx.character.create({ data: buildStarterCharacter({ accountId, name, nameNormalized, race, appearance }) });
}); // P2002 trên name_normalized → tên đã có người dùng → HTTP 409
```

- `buildStarterCharacter` (`character-factory.ts`) nhận `Appearance` dạng wire (không có `v`, [PROTOCOL.md](PROTOCOL.md) mục 4) cho cả REST lẫn seed (mục 11.3) và ghi cột `appearance` là `{ v: 1, ...appearance }` (parse bằng zod schema JSON trong `@dw/shared`); mapper dựng `CharacterSummary`, `session:welcome`, `entity:spawn` bỏ `v` trước khi gửi và giữ nguyên `gender`. `gender` (`'MALE' | 'FEMALE'`, D-40) bắt buộc ở cả dạng wire lẫn JSON trong DB; JSON vẫn là `v: 1` vì D-40 có trước khi có dữ liệu thật, nên không cần migrate ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-124).
- `version` tăng mỗi khi đổi cột do DB sở hữu (`gold`, `gems`, xoá mềm). Autosave không đụng các cột này (mục 11.4) nên không có "lost update" giữa autosave và giao dịch tiền.
- `@@index([power(sort: Desc)])` phục vụ bảng xếp hạng sức mạnh (truy vấn luôn kèm `deleted_at IS NULL`).

### 4.3 Template nội dung (GĐ2–GĐ8)

- Gồm `monster_templates`, `item_templates`, `skill_templates`, `quest_templates`, `npc_templates`, `shops`, `shop_items`, `boss_templates`, `map_spawns`, `npc_placements`, `upgrade_rules`. Khoá chính là **mã nội dung** (`meadow_slime`) để seed `upsert` theo mã, JSON tham chiếu chéo đọc được và mã giống nhau ở mọi môi trường. Mã không bao giờ đổi (FK `Restrict`, sổ cái lưu mã).
- Cột JSON (`dropTable`, `levels`, `objectives`, `rewards`, `dialog`, `phases`, `materials`...) được validate bằng zod trong `packages/shared/src/content/` khi seed và khi admin lưu; validator kiểm luôn tham chiếu chéo (mọi `itemTemplateId` trong `dropTable` phải tồn tại).
- Server nạp toàn bộ template vào RAM lúc khởi động; admin "publish" (GĐ8) → pub/sub `content:reload` → mọi instance nạp lại. Cờ `isActive = false` thay cho xoá.

### 4.4 Vật phẩm (GĐ3)

- 9 loại `ItemCategory`: `TOP`, `BOTTOM`, `GLOVES`, `BOOTS`, `ACCESSORY` (trang bị); `CONSUMABLE`, `QUEST`, `SPECIAL`, `MATERIAL`. Ô trang bị cố định: `EQUIPPED` slot 0 = TOP, 1 = BOTTOM, 2 = GLOVES, 3 = BOOTS, 4 = ACCESSORY.
- `INVENTORY` slot `0..characters.inventorySize-1` (mặc định 40, lưới 8 × 5 theo [MASTER_SPEC.md](MASTER_SPEC.md) Phần 10), `STORAGE` slot `0..storageSize-1` (mặc định 40). `@@unique([ownerCharacterId, location, slot])` bảo đảm một ô chỉ có một vật phẩm.
- Cộng dồn: `maxStack > 1` thì `quantity` tối đa `maxStack`; trang bị luôn `maxStack = 1`. `quantity > 0` bằng CHECK; về 0 thì **xoá dòng** và ghi sổ cái.
- `bindType = ON_PICKUP` → `boundToCharacter = true` ngay khi tạo; `ON_EQUIP` → bật khi mặc lần đầu. Vật phẩm đã ràng buộc, đang `isLocked` hoặc template `tradable = false` không vào được giao dịch; `isLocked` còn chặn bán và vứt.
- `options` là dòng chỉ số ngẫu nhiên sinh bằng RNG phía server lúc tạo. `createdReason` + `sourceRef` cho biết vật phẩm từ đâu ra (`LOOT` + `monster:meadow_slime`).
- `item_ledger.quantityDelta` theo góc nhìn `characterId` của dòng: `CREATE` +q; `DESTROY`/`SELL`/`CONSUME` −n; `SPLIT`: nguồn −n, stack mới +n; `MERGE`: nguồn −a, đích +a; `TRADE_OUT` −q (người cho) rồi `TRADE_IN` +q (người nhận); `MOVE`/`EQUIP`/`UNEQUIP`/`LOCK`/`UNLOCK`/`UPGRADE` = 0. Nhờ vậy tổng `quantityDelta` theo `itemInstanceId` luôn bằng `quantity` hiện tại (0 nếu đã xoá) — cơ sở của job đối soát (mục 6.11). `itemInstanceId` **không có FK** vì instance có thể đã bị xoá nhưng lịch sử phải còn.
- `currency_ledger.balanceAfter` lấy từ `RETURNING gold` của chính câu UPDATE trừ/cộng tiền nên luôn khớp thứ tự thực tế.

### 4.5 Kỹ năng (GĐ5)

- `skill_templates.race = NULL` là kỹ năng chung; `kind` theo Phần 7 (`ATTACK`, `ENERGY`, `DEFENSE`, `SPECIAL`, `AREA`). `levels` là mảng thông số theo cấp `{ level, damagePct, kiCost, cooldownMs, rangePx, areaPx, effect? }`; server dùng các số này để kiểm KI, hồi chiêu, tầm đánh.
- Biến hình "Huyết Nộ" của Huyết Tộc (GĐ5) là một kỹ năng `SPECIAL` có `effect.type = 'TRANSFORM'`; trạng thái đang biến hình chỉ ở RAM (`player:transform`).
- `character_skills` khoá chính kép `(characterId, skillTemplateId)`; `hotbarSlot` 0..4 unique theo nhân vật (NULL được lặp). Hồi chiêu chỉ ở RAM, không ghi DB.

### 4.6 Nhiệm vụ (GĐ4)

- `quest_templates.type` = `MAIN`/`SIDE`/`DAILY`; loại mục tiêu (thu thập, đánh quái, boss, nói chuyện, đạt cấp) nằm trong `objectives[].kind` = `COLLECT`/`KILL`/`BOSS`/`TALK`/`REACH_LEVEL`. Chuỗi nhiệm vụ chính tuyến dùng `prerequisiteId`.
- `character_quests.cycleKey = 'once'` cho nhiệm vụ không lặp, `'YYYY-MM-DD'` (giờ `Asia/Ho_Chi_Minh`, reset 00:00) cho `DAILY`; unique `(characterId, questTemplateId, cycleKey)` chặn nhận trùng trong một chu kỳ. Bỏ nhiệm vụ rồi nhận lại cùng chu kỳ = cập nhật dòng `ABANDONED` về `IN_PROGRESS` và xoá tiến độ.
- Luồng trạng thái: `IN_PROGRESS` → `COMPLETED` (đủ mục tiêu) → `CLAIMED` (đã nhận thưởng). Tiến độ tăng trong RAM và ghi theo autosave; nhận thưởng là transaction: `UPDATE character_quests SET status = 'CLAIMED' WHERE id = $1 AND status = 'COMPLETED'` (đúng 1 dòng) + tạo vật phẩm/cộng vàng + sổ cái. Vật phẩm `QUEST` bị thu khi nộp được ghi `CONSUME`.

### 4.7 NPC & cửa hàng (GĐ4)

- `npc_templates.functions` là mảng enum: `QUEST`, `SHOP`, `EXCHANGE`, `TELEPORT`, `UPGRADE`, `TUTORIAL`, `STORAGE`. `dialog` là cây hội thoại; lựa chọn chỉ trỏ tới hành động có thật phía server (D-07).
- `npc_placements.teleportTargets` = `[{ mapId, spawn, goldCost, minLevel }]`; server kiểm điều kiện, trừ vàng (`NPC_SERVICE`) rồi chuyển map như portal.
- `shop_items`: `costItems` rỗng = mua bằng `currency`; khác rỗng = đổi vật phẩm (nộp thêm nguyên liệu). `dailyLimitPerCharacter` đếm từ `item_ledger` (`refType = 'shop_item'`, `refId`, `created_at >= 00:00 hôm nay`), không cần bảng đếm riêng.

### 4.8 Quái & boss (GĐ2, GĐ5)

- `monster_templates` chứa đủ thuộc tính Phần 8; HP hiện tại, vị trí, trạng thái AI của quái chỉ ở RAM, không ghi DB. `map_spawns.maxAlive` giới hạn số quái hoạt động mỗi vùng; tổng quái mỗi instance còn bị chặn bởi hằng số trong code (ARCHITECTURE).
- `boss_schedules.type`: `INTERVAL` (sau `intervalMin` phút kể từ lượt trước kết thúc), `DAILY_TIMES` (`["12:00","20:00"]` theo `timezone`), `EVENT` (chỉ khi `game_events` liên kết đang chạy, GĐ8). `nextSpawnAt` được tính lại sau mỗi lượt.
- Mỗi lượt boss ghi 1 dòng `boss_kill_logs` và N dòng `boss_damage_entries` khi kết thúc. Thưởng do server tính theo `rewardTable` + `minDamageBpForReward`; trao từng người trong transaction riêng với điều kiện `reward_granted_at IS NULL` (chống trao 2 lần khi retry/restart).

### 4.9 Đệ tử (GĐ5)

- `pets.ownerCharacterId @unique` → mỗi nhân vật tối đa 1 đệ tử. Lưu cấp, EXP, HP/KI hiện tại và chỉ số; `skills` là mảng mã kỹ năng đã mở (tối đa 4); `stance` = `FOLLOW`/`ATTACK`/`ASSIST`/`REST` (giá trị của `pet:command`, [MASTER_SPEC.md](MASTER_SPEC.md) Phần 12).
- Trang phục đệ tử là `appearance` (ngoại hình nguyên bản, không phải vật phẩm). Sát thương đệ tử do server tính cùng công thức chiến đấu, không nhận số liệu từ client.

### 4.10 Xã hội: bang hội, bạn bè (GĐ6)

- `guilds.nameNormalized` lowercase unique, đặt `NULL` khi giải tán để giải phóng tên (giống nhân vật). Tạo bang trừ vàng (`GUILD_CREATE`); góp quỹ trừ vàng nhân vật và cộng `fund` trong cùng transaction (`GUILD_DONATE`).
- `guild_members.characterId` là khoá chính → một nhân vật thuộc tối đa 1 bang. Một bang chỉ có 1 `LEADER` (partial unique index, mục 8.3). Vào bang: khoá dòng `guilds` `FOR UPDATE`, đếm thành viên < `memberLimit`, tăng `version`.
- `friendships` một dòng cho mỗi cặp, `characterAId < characterBId` (CHECK), `actorCharacterId` = người mời hoặc người chặn. Chat riêng/thế giới đi qua Redis pub/sub, không lưu lịch sử.

### 4.11 Giao dịch (GĐ7)

- Phiên giao dịch (mời, thêm đồ, khoá, xác nhận) sống trong RAM; DB chỉ được ghi một lần lúc hoàn tất (mục 6.8). `trade_logs.tradeId @unique` = id phiên RAM → hoàn tất lần thứ hai cho cùng phiên lỗi `P2002` và rollback.
- Chỉ giao dịch nguyên stack và vàng; **đá quý (`gems`) không giao dịch được**. `trade_log_items` chụp lại `quantity`, `upgradeLevel`, `options` lúc chuyển. Phiên huỷ/thất bại ghi `status = CANCELLED`/`FAILED` + `failReason` (không có `trade_log_items`).

### 4.12 Nâng cấp (GĐ7)

- `upgrade_rules` unique `(category, fromLevel)`: tỉ lệ `successRateBp`, `goldCost`, `materials`, `failPenalty` (`KEEP_LEVEL`, `DOWNGRADE_ONE`, `RESET_TO_ZERO`) — **không có hình phạt phá huỷ vật phẩm**. `protectionItemTemplateId` (nếu dùng) tiêu hao 1 cái và giữ nguyên cấp khi thất bại.
- Admin sửa luật qua Admin Panel (GĐ8) với optimistic lock `version`; server dùng bản cache RAM, nạp lại khi `content:reload`. Thuật toán ở mục 6.9.

### 4.13 Sự kiện (GĐ8)

- `game_events` có khung `startsAt`/`endsAt` + `isActive` (admin publish). `config` theo `kind`, ví dụ `EXP_BOOST` → `{ multiplierBp: 15000, mapIds: ['windy_meadow'] }`. Server đọc sự kiện đang chạy từ cache RAM, nạp lại khi `content:reload`.
- `announcementId` liên kết thông báo `EVENT` hiển thị ở màn đăng nhập; `boss_schedules.gameEventId` cho boss chỉ xuất hiện trong sự kiện.

### 4.14 Log & kiểm duyệt (GĐ1, GĐ6, GĐ8)

- `audit_logs.action` dạng `domain.action[.result]`. Danh mục GĐ1: `auth.register`, `auth.login.success`, `auth.login.fail`, `auth.login.locked`, `auth.logout`, `auth.refresh.reuse_detected`, `auth.password_reset.request`, `auth.password_reset.complete`, `character.create`, `character.delete`, `session.kick` (`metadata.reason` = lý do của event `kicked`, ví dụ `PROTOCOL_VIOLATION` sau 10 vi phạm/10 giây theo D-08), `dev.stats.set` (D-16). Đăng nhập sai với tài khoản không tồn tại: `actorAccountId = NULL`, **không** lưu chuỗi đăng nhập đã gõ.
- `chat_reports` (GĐ6): client chỉ gửi id tin nhắn; server lấy `messageText` + tối đa 20 tin trước đó (`context`) từ bộ đệm vòng trong RAM của kênh, nên nội dung không bị client làm giả.
- `account_bans` (GĐ8): `scope = GAME` (cấm chơi, đồng bộ `accounts.status = BANNED`, thu hồi phiên theo D-30) hoặc `CHAT` (cấm chat). Job mỗi phút gỡ cờ `BANNED` khi lệnh cấm hết hạn và không còn lệnh `GAME` nào hiệu lực.

---

## 5. Phạm vi Giai đoạn 1

File `apps/server/prisma/schema.prisma` của GĐ1 chứa **đúng** các phần sau và không gì khác:

| Loại | Có trong GĐ1 |
|---|---|
| `generator` / `datasource` | `generator client { provider = "prisma-client-js" }`, `datasource db { provider = "postgresql", url = env("DATABASE_URL") }` |
| Enum (6) | `AccountRole`, `AccountStatus`, `SessionRevokeReason`, `AnnouncementKind`, `CharacterRace`, `Facing` |
| Model (7) | `Account`, `AuthSession`, `PasswordResetToken`, `Character`, `ServerSetting`, `Announcement`, `AuditLog` |
| Bỏ khỏi model GĐ1 | mọi field có chú thích `// [GĐ3]`…`// [GĐ8]`: các quan hệ ngược của `Account` (`reportsHandled`, `upgradeRulesUpdated`, `gameEventsCreated`, `bans`, `bansIssued`, `bansRevoked`), của `Character` (từ `items` tới `tradeItemsReceived`), `Announcement.gameEvents`, và 2 cột `characters.inventory_size`, `characters.storage_size` |
| Migration | `<timestamp>_p1_init` (Prisma sinh) và `<timestamp>_p1_constraints` (SQL thô GĐ1, mục 8.3) |

Tập con này (lấy schema mục 3, giữ các khối `/// [GĐ1]`, bỏ mọi dòng `// [GĐ2]`…`// [GĐ8]`) cũng đã chạy `prisma validate (Prisma 6)` thành công.

Schema thật **chỉ chứa model của các giai đoạn đã triển khai**. Khi bắt đầu GĐn, đội dev chép model/enum gắn nhãn `[GĐn]` và các field `// [GĐn]` từ mục 3 vào file thật, chạy `pnpm db:migrate --name p<n>_<mô_tả>` và bổ sung SQL thô của GĐn. Không tạo trước bảng của giai đoạn sau (bảng rỗng vẫn phải migrate, test và bảo trì). Nếu thiết kế thay đổi khi triển khai, cập nhật mục 3 của file này trong cùng commit.

---

## 6. Chiến lược chống dupe vật phẩm

### 6.1 Các lớp bảo vệ

| # | Lớp | Chặn được gì |
|---|---|---|
| 1 | Mỗi vật phẩm là 1 dòng `item_instances` có UUID; stack dùng `quantity` (CHECK > 0) | Hai "bản sao" không thể cùng tồn tại dưới một id |
| 2 | Unique `(ownerCharacterId, location, slot)` | Hai vật phẩm trong một ô; đặt đồ vào ô "ma" |
| 3 | `version` + `updateMany({ where: { id, version } })`, kiểm `count` | Hai thao tác đọc cùng trạng thái rồi cùng ghi |
| 4 | `$transaction` (Serializable cho trade/nâng cấp, retry ≤ 3 lần với `P2034`) + `SELECT ... FOR UPDATE` theo id tăng dần | Ghi dở dang; deadlock; race giữa nhiều dòng |
| 5 | Hàng đợi thao tác tuần tự theo nhân vật trong server | Spam click / nhiều event cùng lúc của một người |
| 6 | `requestId` (uuid) idempotency lưu Redis 5 phút | Client gửi lại (retry, reconnect) làm thao tác chạy 2 lần |
| 7 | Tiền trừ bằng UPDATE có điều kiện `WHERE gold >= amount` + CHECK `gold >= 0` | Âm tiền, tiêu cùng một số vàng 2 lần |
| 8 | `item_ledger`, `currency_ledger` append-only + job đối soát | Phát hiện mọi sai lệch còn sót |
| 9 | Đồ rơi chỉ ở RAM; chỉ tạo dòng DB khi nhặt (trong transaction) | Nhặt 2 lần; dupe do crash giữa rơi và nhặt |

"Vứt đồ" (`inv:drop`) = **huỷ** vật phẩm: xoá dòng (hoặc giảm `quantity`) + ghi `DESTROY`; không tạo đồ rơi trên đất cho người khác nhặt.

### 6.2 Optimistic lock

```ts
// apps/server/src/modules/inventory/item-mutations.ts (GĐ3)
import type { ItemLocation } from '@prisma/client';
import type { TxClient } from '../../infra/prisma/tx-retry';

export class ItemConflictError extends Error {
  constructor(readonly itemId: string) {
    super(`item ${itemId} đã thay đổi`);
  }
}

/** Chỉ ghi khi dòng còn đúng version đã đọc; 0 dòng = có thao tác khác chen vào → huỷ cả transaction. */
export async function moveItem(
  tx: TxClient,
  item: { id: string; version: number },
  to: { location: ItemLocation; slot: number },
): Promise<void> {
  const { count } = await tx.itemInstance.updateMany({
    where: { id: item.id, version: item.version },
    data: { location: to.location, slot: to.slot, version: { increment: 1 } },
  });
  if (count !== 1) throw new ItemConflictError(item.id);
}
```

Xung đột không retry tự động: server rollback, trả ack `{ ok: false, code }` (mã lỗi chính thức trong `@dw/shared/protocol/codes.ts`, xem [PROTOCOL.md](PROTOCOL.md)) và gửi lại `inv:snapshot` để client đồng bộ.

### 6.3 Transaction Serializable + retry

```ts
// apps/server/src/infra/prisma/tx-retry.ts
import { Prisma, type PrismaClient } from '@prisma/client';

export type TxClient = Prisma.TransactionClient;

/** P2034 = write conflict/deadlock; P2010 + SQLSTATE 40001/40P01 = serialization failure/deadlock trong $queryRaw. */
export function isRetryableTxError(err: unknown): boolean {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (err.code === 'P2034') return true;
  const sqlState = (err.meta as { code?: unknown } | undefined)?.code;
  return err.code === 'P2010' && (sqlState === '40001' || sqlState === '40P01');
}

export async function withTxRetry<T>(
  prisma: PrismaClient,
  fn: (tx: TxClient) => Promise<T>,
  opts: { isolationLevel?: Prisma.TransactionIsolationLevel; maxRetries?: number } = {},
): Promise<T> {
  const isolationLevel = opts.isolationLevel ?? Prisma.TransactionIsolationLevel.Serializable;
  const maxRetries = opts.maxRetries ?? 3; // tổng tối đa 4 lần chạy
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await prisma.$transaction(fn, { isolationLevel, maxWait: 2_000, timeout: 5_000 });
    } catch (err) {
      if (!isRetryableTxError(err) || attempt >= maxRetries) throw err;
      const backoffMs = 20 * 2 ** attempt + Math.floor(Math.random() * 20); // 20, 40, 80 ms + jitter
      await new Promise((resolve) => setTimeout(resolve, backoffMs));
    }
  }
}
```

Quy tắc: hàm `fn` **không** có tác dụng phụ ngoài DB (không emit socket, không sửa RAM, không ghi Redis) vì có thể chạy lại; chỉ cập nhật RAM/emit sau khi `withTxRetry` trả về.

### 6.4 Khoá dòng `SELECT ... FOR UPDATE`

Thứ tự khoá toàn hệ thống: **`accounts` → `characters` → `guilds` → `item_instances`**, trong mỗi bảng theo `id` tăng dần. Mọi đoạn code tuân cùng thứ tự nên không thể deadlock vòng.

```ts
// apps/server/src/infra/prisma/row-locks.ts
import type { ItemLocation } from '@prisma/client';
import type { TxClient } from './tx-retry';

export type LockedCharacter = { id: string; gold: bigint; gems: number; version: number; inventory_size: number };
export type LockedItem = {
  id: string; owner_character_id: string; template_id: string; location: ItemLocation; slot: number;
  quantity: number; version: number; upgrade_level: number; is_locked: boolean; bound_to_character: boolean;
};

const uniqueSorted = (ids: readonly string[]): string[] => [...new Set(ids)].sort();

export function lockCharacters(tx: TxClient, ids: readonly string[]): Promise<LockedCharacter[]> {
  return tx.$queryRaw<LockedCharacter[]>`
    SELECT id, gold, gems, version, inventory_size FROM characters
    WHERE id = ANY(${uniqueSorted(ids)}::uuid[]) AND deleted_at IS NULL
    ORDER BY id FOR UPDATE`;
}

export function lockItems(tx: TxClient, ids: readonly string[]): Promise<LockedItem[]> {
  return tx.$queryRaw<LockedItem[]>`
    SELECT id, owner_character_id, template_id, location, slot, quantity, version,
           upgrade_level, is_locked, bound_to_character
    FROM item_instances
    WHERE id = ANY(${uniqueSorted(ids)}::uuid[])
    ORDER BY id FOR UPDATE`;
}
```

UPDATE viết bằng SQL thô phải tự đặt `updated_at = now()` (Prisma `@updatedAt` chỉ áp dụng cho API model). Ví dụ trừ vàng có điều kiện:

```ts
export async function debitGold(tx: TxClient, characterId: string, amount: bigint): Promise<bigint> {
  const rows = await tx.$queryRaw<{ gold: bigint }[]>`
    UPDATE characters SET gold = gold - ${amount}, version = version + 1, updated_at = now()
    WHERE id = ${characterId}::uuid AND gold >= ${amount} AND deleted_at IS NULL
    RETURNING gold`;
  const updated = rows[0];
  if (!updated) throw new InsufficientGoldError(characterId);
  return updated.gold; // → currency_ledger.balanceAfter
}
```

### 6.5 Idempotency bằng `requestId`

Mọi event GĐ3+ làm đổi vật phẩm/tiền (`inv:*`, `shop:buy|sell`, `quest:complete`, `upgrade:execute`, `trade:confirm`) mang `requestId` (uuid v4 do client sinh). Server kiểm trước khi xếp vào hàng đợi:

```ts
// apps/server/src/common/idempotency/idempotency.service.ts (GĐ3)
const IDEM_TTL_SEC = 300; // 5 phút
type IdemRecord<R> = { s: 'P'; c: string } | { s: 'D'; c: string; r: R };

export class IdempotencyService {
  constructor(
    private readonly redis: Redis,
    private readonly log: PinoLogger, // nestjs-pino
  ) {}

  async run<R>(characterId: string, requestId: string, exec: () => Promise<R>): Promise<R | IdemRejection> {
    const key = `idem:${requestId}`;
    const claimed = await this.redis.set(key, JSON.stringify({ s: 'P', c: characterId }), 'EX', IDEM_TTL_SEC, 'NX');
    if (claimed === null) {
      const raw = await this.redis.get(key);
      const rec = raw === null ? null : (JSON.parse(raw) as IdemRecord<R>);
      if (rec === null || rec.c !== characterId) return { ok: false, code: 'REQUEST_ID_REUSED' };
      if (rec.s === 'D') return rec.r; // trả lại đúng kết quả cũ, KHÔNG chạy lại
      return { ok: false, code: 'REQUEST_IN_PROGRESS' };
    }
    let result: R;
    try {
      result = await exec(); // gồm cả kết quả nghiệp vụ { ok: false, code } → cũng được lưu
    } catch (err) {
      await this.redis.del(key); // exec lỗi hạ tầng (DB down, timeout) → transaction chưa commit: cho phép gửi lại cùng requestId
      throw err;
    }
    // Transaction đã commit: KHÔNG được xoá key nữa. Giữ bản 'P' nếu lưu lỗi → gửi lại nhận REQUEST_IN_PROGRESS, không chạy lại.
    try {
      // JSON.stringify nằm trong try: lỗi đồng bộ (BigInt) cũng bị bắt như lỗi Redis
      await this.redis.set(key, JSON.stringify({ s: 'D', c: characterId, r: result }), 'EX', IDEM_TTL_SEC);
    } catch (e: unknown) {
      this.log.warn({ err: e, requestId }, 'idem.store_failed');
    }
    return result;
  }
}
```

Quy tắc bắt buộc cho `exec`:

- `R` phải JSON-serializable: BigInt (vàng, EXP) đổi sang chuỗi trước khi trả, giống `player:stats`; nếu không, `JSON.stringify` ném lỗi **sau** khi transaction đã commit.
- Trong `exec`, nếu `item_ledger` hoặc `currency_ledger` đã có dòng `request_id = requestId` (cả hai đều có `@@index([requestId])`) thì trả kết quả "đã áp dụng" thay vì chạy lại — lớp chặn cuối khi key Redis đã mất hoặc hết 300 s.

Hai mã `REQUEST_IN_PROGRESS` và `REQUEST_ID_REUSED` là đề xuất bổ sung vào `@dw/shared/protocol/codes.ts` ở GĐ3 ([PROTOCOL.md](PROTOCOL.md) giữ danh sách chính thức). `requestId` còn được ghi vào `item_ledger.requestId`/`currency_ledger.requestId` để truy vết. Nếu Redis mất dữ liệu trong 5 phút đó, lớp 3 (version) và lớp 7 (UPDATE có điều kiện) vẫn chặn được dupe, còn quy tắc kiểm `request_id` trong sổ cái ở trên chặn việc một yêu cầu (ví dụ "dùng 1 bình thuốc") bị thực hiện 2 lần.

### 6.6 Hàng đợi tuần tự theo nhân vật

```ts
// apps/server/src/common/concurrency/character-action-queue.ts (GĐ3)
export class CharacterActionQueue {
  private readonly tails = new Map<string, Promise<unknown>>();

  /** Các thao tác của CÙNG một nhân vật chạy lần lượt; nhân vật khác chạy song song. */
  run<T>(characterId: string, task: () => Promise<T>): Promise<T> {
    const prev = this.tails.get(characterId) ?? Promise.resolve();
    const result = prev.then(task, task);
    const tail = result.then(() => undefined, () => undefined);
    this.tails.set(characterId, tail);
    void tail.then(() => {
      if (this.tails.get(characterId) === tail) this.tails.delete(characterId);
    });
    return result;
  }

  /** Giao dịch: chiếm hàng đợi của nhiều nhân vật theo id tăng dần (cùng thứ tự với khoá DB). */
  runMany<T>(characterIds: readonly string[], task: () => Promise<T>): Promise<T> {
    const ids = [...new Set(characterIds)].sort();
    const step = (i: number): Promise<T> => {
      const id = ids[i];
      return id === undefined ? task() : this.run(id, () => step(i + 1));
    };
    return step(0);
  }
}
```

Áp dụng cho mọi thao tác đổi vật phẩm/tiền: `inv:*`, `loot:pickup`, `shop:*`, nhận thưởng quest, học kỹ năng, `upgrade:execute`, hoàn tất `trade`. Di chuyển (`move:input`) không đi qua hàng đợi. Mỗi task bị giới hạn 6 s (timeout transaction 5 s + 1 s). Một nhân vật chỉ online ở một game server (presence, sharding theo map ở GĐ9) nên hàng đợi trong RAM của tiến trình là đủ; giao dịch chỉ cho phép giữa hai người cùng một instance map.

### 6.7 Di chuyển, đổi chỗ, sắp xếp trong túi

PostgreSQL kiểm unique **theo từng dòng** trong một câu UPDATE, nên không thể đổi chỗ 2 vật phẩm bằng một câu. Dùng vùng ô tạm `SLOT_TEMP_OFFSET = 10000` (vẫn thoả CHECK `slot >= 0`) trong cùng transaction:

| Thao tác | Các bước (mỗi bước là `updateMany` có kiểm `version`) |
|---|---|
| Đổi chỗ A (ô 3) ↔ B (ô 7) | A → ô 10003; B → ô 3; A → ô 7 |
| Mặc trang bị I (túi ô 5) thay E (đang mặc ô 2) | E → (`INVENTORY`, 10005); I → (`EQUIPPED`, 2); E → (`INVENTORY`, 5); bật `boundToCharacter` nếu `ON_EQUIP` |
| `inv:sort` | `lockItems` mọi vật phẩm của vị trí đó; gộp stack cùng template (`MERGE`); một câu `UPDATE item_instances SET slot = slot + 10000, version = version + 1, updated_at = now() WHERE id = ANY($ids)` cho mọi vật phẩm đổi ô (số dòng phải bằng số id); rồi đặt ô đích từng vật phẩm |
| Gộp stack S vào T | T.quantity += a (tối đa `maxStack`); S bị xoá nếu hết, ngược lại giảm; 2 dòng `MERGE` |

Sau commit không được còn ô ≥ 10000; job đối soát kiểm điều này (R5, mục 6.11).

### 6.8 Thuật toán hoàn tất giao dịch (GĐ7)

Trạng thái RAM (theo [MASTER_SPEC.md](MASTER_SPEC.md) Phần 15): `REQUESTED` → (bên nhận đồng ý) `OPEN` → (cả hai bấm khoá) `LOCKED` → (cả hai xác nhận) `CONFIRMED` → `COMPLETING` (nội bộ, đang chạy transaction) → `COMPLETED` | `CANCELLED`; khớp `TradeLogStatus.COMPLETED`/`CANCELLED`. Ở `OPEN`, mọi thay đổi đề nghị xoá cờ khoá của cả hai bên; ở `LOCKED`, server từ chối mọi `trade:offer`. Vật phẩm đang nằm trong đề nghị được đánh dấu `inTrade` trong RAM nên `inv:*` lên chúng bị từ chối. Đề nghị lưu ảnh chụp `{ itemId, templateId, version, quantity, slot }` lúc thêm; client chỉ gửi `itemId` và số vàng, server tự tra phần còn lại.

1. Khi bên thứ hai xác nhận: chuyển `COMPLETING` (chặn mọi thay đổi), gọi `queue.runMany([a, b], ...)`.
2. Kiểm lại ngoài DB: hai nhân vật còn online, cùng instance map, khoảng cách ≤ tầm giao dịch.
3. `withTxRetry(..., Serializable)`:
   1. `lockCharacters(tx, [a, b])` — khoá 2 nhân vật theo id.
   2. `lockItems(tx, offeredIds)` — khoá mọi vật phẩm đề nghị theo id.
   3. Kiểm từng vật phẩm: `owner_character_id` đúng bên đưa, `location = 'INVENTORY'`, `is_locked = false`, `bound_to_character = false`, template `tradable`, `version` và `quantity` khớp ảnh chụp. Kiểm `gold >= vàng đề nghị` cho mỗi bên. Kiểm bên nhận có đủ **ô trống thực sự** (không tính ô sắp được giải phóng) ≥ số vật phẩm nhận.
   4. `INSERT trade_logs (trade_id, status = 'COMPLETED', ...)` — trùng `trade_id` → `P2002` → rollback (đã hoàn tất trước đó).
   5. Chuyển vật phẩm A → B rồi B → A: `updateMany({ where: { id, ownerCharacterId: from, version, isLocked: false }, data: { ownerCharacterId: to, slot: freeSlot, version: { increment: 1 } } })`, `count` phải = 1.
   6. Mỗi vật phẩm ghi 2 dòng `item_ledger` theo thứ tự `TRADE_OUT` (người cho) rồi `TRADE_IN` (người nhận) với `refType = 'trade_log'`, `refId = trade_logs.id`, và 1 dòng `trade_log_items`.
   7. Vàng: `debitGold` bên cho + cộng bên nhận (`UPDATE ... SET gold = gold + $x ... RETURNING gold`), 2 dòng `currency_ledger` `TRADE_OUT`/`TRADE_IN` với `balanceAfter`.
4. Commit thành công → cập nhật túi đồ RAM của hai người, emit `trade:completed` + `inv:changed` cho từng người.
5. Thất bại nghiệp vụ (vật phẩm đã đổi, thiếu vàng, thiếu ô) → rollback, phiên `CANCELLED`, emit `trade:state` với trạng thái `CANCELLED` kèm mã lỗi (`trade:cancel` là event C→S, [PROTOCOL.md](PROTOCOL.md) mục 12), ghi `trade_logs` `status = 'FAILED'` + `failReason` trong transaction nhỏ riêng. Lỗi `P2034` lặp quá 3 lần → xử lý như thất bại.

### 6.9 Thuật toán nâng cấp (GĐ7)

```ts
// apps/server/src/modules/upgrade/upgrade.service.ts (GĐ7, rút gọn)
import { randomInt } from 'node:crypto';

async execute(characterId: string, cmd: { requestId: string; itemId: string; useProtection: boolean }) {
  return this.idem.run(characterId, cmd.requestId, () =>
    this.queue.run(characterId, () =>
      withTxRetry(this.prisma, async (tx) => {
        // fail(code) = kết quả nghiệp vụ { ok: false, code }; mã minh hoạ, danh sách chính thức ở codes.ts (PROTOCOL.md)
        const [ch] = await lockCharacters(tx, [characterId]);
        const peek = await tx.itemInstance.findFirst({
          where: { id: cmd.itemId, ownerCharacterId: characterId, location: 'INVENTORY' },
          select: { templateId: true, upgradeLevel: true },
        });
        if (!ch || !peek) return fail('ITEM_NOT_AVAILABLE');
        const tpl = this.content.itemTemplate(peek.templateId);
        const rule = this.content.upgradeRule(tpl.category, peek.upgradeLevel); // cache RAM của upgrade_rules
        if (!rule || peek.upgradeLevel >= tpl.maxUpgradeLevel) return fail('UPGRADE_MAX_LEVEL');

        // MỘT câu khoá vật phẩm đích + mọi stack nguyên liệu (+ bùa bảo vệ) trong túi, theo id tăng dần
        const protectionId = cmd.useProtection ? rule.protectionItemTemplateId : null;
        const materialTemplateIds = [...rule.materials.map((m) => m.itemTemplateId), ...(protectionId ? [protectionId] : [])];
        const locked = await tx.$queryRaw<LockedItem[]>`
          SELECT id, owner_character_id, template_id, location, slot, quantity, version, upgrade_level, is_locked, bound_to_character
          FROM item_instances
          WHERE owner_character_id = ${characterId}::uuid AND location = 'INVENTORY'
            AND (id = ${cmd.itemId}::uuid OR template_id = ANY(${materialTemplateIds}))
          ORDER BY id FOR UPDATE`;
        const target = locked.find((r) => r.id === cmd.itemId);
        if (!target || target.is_locked || target.upgrade_level !== peek.upgradeLevel) return fail('ITEM_NOT_AVAILABLE');
        const stacks = locked.filter((r) => r.id !== target.id && !r.is_locked);
        const plan = planConsumption(stacks, rule.materials, protectionId); // stack ít nhất dùng trước
        if (!plan.ok) return fail('NOT_ENOUGH_MATERIALS');

        const goldAfter = await debitGold(tx, characterId, rule.goldCost); // InsufficientGoldError → rollback, lớp ngoài đổi thành fail('NOT_ENOUGH_GOLD')
        await consumeStacks(tx, plan.consumptions, { requestId: cmd.requestId, reason: 'upgrade:material' }); // update/delete + CONSUME
        await tx.currencyLedger.create({ data: { characterId, currency: 'GOLD', action: 'UPGRADE_COST', reason: 'upgrade:cost', delta: -rule.goldCost, balanceAfter: goldAfter, requestId: cmd.requestId } });

        const roll = randomInt(0, 10_000); // RNG phía server, sau khi đã khoá + kiểm đủ điều kiện
        const success = roll < rule.successRateBp;
        const levelAfter = success ? target.upgrade_level + 1 : applyPenalty(target.upgrade_level, rule.failPenalty, plan.protectionUsed);
        const { count } = await tx.itemInstance.updateMany({
          where: { id: target.id, version: target.version },
          data: { upgradeLevel: levelAfter, version: { increment: 1 } },
        });
        if (count !== 1) throw new ItemConflictError(target.id);
        await tx.itemLedger.create({ data: {
          action: 'UPGRADE', reason: success ? 'upgrade:success' : 'upgrade:fail', characterId, itemInstanceId: target.id,
          templateId: target.template_id, quantityDelta: 0, quantityAfter: target.quantity, upgradeLevelAfter: levelAfter,
          requestId: cmd.requestId, meta: { ruleId: rule.id, rateBp: rule.successRateBp, roll, success, levelBefore: target.upgrade_level },
        } });
        return { ok: true as const, success, levelAfter, goldAfter: goldAfter.toString() };
      }),
    ),
  );
}
```

Điểm bắt buộc: nguyên liệu + vàng + kết quả nằm trong **một** transaction Serializable; kết quả RNG chỉ gửi cho client (`upgrade:result`) sau commit; transaction bị retry thì quay số lại (lần trước chưa commit, client chưa thấy). Tỉ lệ và chi phí đọc từ `upgrade_rules` (admin chỉnh), không bao giờ từ client.

### 6.10 Đồ rơi trên đất (GĐ3)

- Quái chết → server quay bảng rơi (`dropTable`, RNG server) → tạo `LootDrop { lootId, templateId, quantity, gold, x, y, ownerCharacterId, ownerUntil, expiresAt }` **chỉ trong RAM** của MapInstance, gửi `loot:spawn` trong AOI. Không ghi DB.
- `loot:pickup { requestId, lootId }`: kiểm khoảng cách và quyền nhặt (chủ trong `ownerUntil`, sau đó ai cũng được) → **gỡ drop khỏi Map RAM trước** (đánh dấu `claimed`, một tick chỉ một người thắng) → transaction: gộp vào stack cùng template (version) hoặc tạo `item_instances` mới (`createdReason = 'LOOT'`, `sourceRef = 'monster:<id>'`) + `CREATE`; vàng: cộng có `RETURNING` + `LOOT_PICKUP`.
- Transaction lỗi (túi đầy, lỗi DB) → trả drop về đất nếu chưa hết hạn. Server sập → drop trên đất mất (chấp nhận được, chưa ai sở hữu).

### 6.11 Job đối soát

`ReconciliationService` (`apps/server/src/modules/item/reconciliation.service.ts`, GĐ3) chạy mỗi 60 phút (env `RECONCILE_INTERVAL_MIN=60`), giữ `pg_try_advisory_lock(hashtext('dw:reconcile'))` để chỉ một instance chạy, trong transaction `RepeatableRead` để đọc một snapshot nhất quán. Chế độ tăng dần: chỉ xét instance/nhân vật có dòng sổ cái với `id` > checkpoint lần trước. Sai lệch → log `warn` + `audit_logs` `reconcile.mismatch` (metadata = dòng sai lệch); **không tự sửa**, GM xử lý (GĐ8).

```sql
-- R1. Số lượng thực tế phải bằng tổng quantity_delta (instance đã xoá phải có tổng = 0)
WITH ledger AS (
  SELECT item_instance_id, SUM(quantity_delta) AS qty
  FROM item_ledger
  GROUP BY item_instance_id
)
SELECT COALESCE(ii.id, l.item_instance_id) AS item_instance_id,
       ii.quantity AS actual_qty, l.qty AS ledger_qty
FROM item_instances ii
FULL OUTER JOIN ledger l ON l.item_instance_id = ii.id
WHERE COALESCE(ii.quantity, 0) <> COALESCE(l.qty, 0);

-- R2. Chủ sở hữu hiện tại phải là character_id của dòng sổ cái mới nhất
SELECT x.item_instance_id, x.ledger_owner, x.actual_owner
FROM (
  SELECT DISTINCT ON (l.item_instance_id)
         l.item_instance_id, l.character_id AS ledger_owner, ii.owner_character_id AS actual_owner
  FROM item_ledger l
  JOIN item_instances ii ON ii.id = l.item_instance_id
  ORDER BY l.item_instance_id, l.id DESC
) x
WHERE x.ledger_owner <> x.actual_owner;

-- R3. Vàng trên nhân vật phải bằng tổng delta GOLD trong currency_ledger
SELECT c.id, c.gold, COALESCE(s.total, 0) AS ledger_gold
FROM characters c
LEFT JOIN (
  SELECT character_id, SUM(delta) AS total
  FROM currency_ledger WHERE currency = 'GOLD'
  GROUP BY character_id
) s ON s.character_id = c.id
WHERE c.gold <> COALESCE(s.total, 0);

-- R4. Chuỗi balance_after liền mạch (mỗi dòng = dòng trước + delta)
SELECT id, character_id, currency
FROM (
  SELECT id, character_id, currency, balance_after, delta,
         LAG(balance_after) OVER (PARTITION BY character_id, currency ORDER BY id) AS prev_balance
  FROM currency_ledger
) t
WHERE prev_balance IS NOT NULL AND prev_balance + delta <> balance_after;

-- R5. Trạng thái không hợp lệ: vượt maxStack, kẹt ô tạm, ô ngoài kích thước túi
SELECT ii.id
FROM item_instances ii
JOIN item_templates t ON t.id = ii.template_id
JOIN characters c ON c.id = ii.owner_character_id
WHERE ii.quantity > t.max_stack
   OR ii.slot >= 10000
   OR (ii.location = 'INVENTORY' AND ii.slot >= c.inventory_size)
   OR (ii.location = 'STORAGE' AND ii.slot >= c.storage_size)
   OR (ii.location = 'EQUIPPED' AND ii.slot > 4);
```

Migration GĐ3 ghi dòng `STARTER` cho mọi nhân vật có `gold > 0` hoặc `gems > 0` tại thời điểm đó để R3 đúng ngay từ đầu.

---

## 7. Bảng hướng dẫn transaction

RC = `ReadCommitted` (mặc định PostgreSQL). "Retry" = số lần chạy lại tối đa bằng `withTxRetry` khi gặp `P2034`/40001/40P01.

| Thao tác | GĐ | Isolation | Khoá / điều kiện | Retry | Ghi chú |
|---|---|---|---|---|---|
| Đăng ký tài khoản | 1 | RC, 1 INSERT | unique `username_normalized`, `email` | 0 | `P2002` → 409 |
| Đăng nhập thành công | 1 | RC, interactive | `UPDATE accounts SET last_login_at WHERE id AND password_hash = hash vừa verify` (khoá dòng tới commit, xung đột với `FOR UPDATE` của đặt lại mật khẩu) | 0 | 0 dòng (mật khẩu vừa được đặt lại) → 401 `INVALID_CREDENTIALS`, không tạo phiên; 1 dòng → tạo `auth_sessions`; audit sau commit (A-182) |
| Refresh token | 1 | RC | compare-and-swap `WHERE id AND current_gen = gen AND refresh_token_hash = old AND revoked_at IS NULL` | 0 | MAC sai → 401, không đọc DB; `gen < current_gen` → thu hồi phiên `TOKEN_REUSE`; `BANNED`/bảo trì → 403/503, không ghi gì; thua compare-and-swap (`count = 0`) → thu hồi phiên `TOKEN_REUSE` (mục 4.1, D-43) |
| Đặt lại mật khẩu | 1 | RC, interactive | `UPDATE password_reset_tokens WHERE used_at IS NULL AND expires_at > now()` | 0 | đổi hash + thu hồi mọi phiên trong cùng tx (D-13) |
| Tạo nhân vật | 1 | RC, interactive | `SELECT ... FROM accounts ... FOR UPDATE`, đếm nhân vật còn sống | 0 | `P2002` `name_normalized` → 409 |
| Xoá nhân vật | 1 | RC, 1 UPDATE | `WHERE id AND account_id AND deleted_at IS NULL` | 0 | `name_normalized = NULL`, `version + 1` (D-15) |
| Autosave vị trí/chỉ số | 1 | không tx, 1 `updateMany`/nhân vật | `WHERE id AND deleted_at IS NULL` | 0 | lỗi → `PersistenceService` giữ bản chụp mới nhất, thử lại với backoff 1 → 2 → 4 ... tối đa 30 s, có jitter (`dirty` không đặt lại, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-295; D-02; [ARCHITECTURE.md](ARCHITECTURE.md) mục 8.5, 11.3) |
| Công cụ dev `stats` | 1 | nhân vật trong RAM: không tx, lưu qua `PersistenceService` như autosave; không có trong RAM: RC, mảng | — | 0 | + audit `dev.stats.set` (D-16): nhân vật trong RAM ghi audit qua `AuditService` sau khi lưu xong, không có trong RAM ghi audit cùng mảng; thứ tự theo [ARCHITECTURE.md](ARCHITECTURE.md) mục 12 |
| `inv:move` / `inv:sort` / `inv:lock` | 3 | RC | `version` (mục 6.2, 6.7); `inv:sort` khoá cả vị trí bằng `lockItems` | 0 | xung đột → gửi `inv:snapshot` |
| `inv:use` / `inv:drop` | 3 | RC | `version`, giảm `quantity` hoặc xoá | 0 | ledger `CONSUME` / `DESTROY` |
| `inv:equip` / `inv:unequip` | 3 | RC | `lockItems` 2 vật phẩm + `version` | 1 | deadlock hiếm → chạy lại 1 lần |
| `inv:sell` / `shop:sell` | 3–4 | RC | `version` + cộng vàng `RETURNING` | 0 | ledger `SELL` + `ITEM_SELL` |
| `loot:pickup` | 3 | RC | claim trong RAM trước; merge stack theo `version` | 0 | lỗi → trả drop về đất |
| `shop:buy` / đổi vật phẩm | 4 | RC | `debitGold` có điều kiện + `version` nguyên liệu | 0 | ledger `SHOP_BUY` |
| Nhận thưởng nhiệm vụ | 4 | RC | `UPDATE character_quests WHERE status = 'COMPLETED'` = 1 dòng | 0 | thưởng + ledger cùng tx |
| Học kỹ năng | 5 | RC | `debitGold` + unique `(character_id, skill_template_id)` | 0 | ledger `SKILL_LEARN` |
| Trao thưởng boss | 5 | RC, mỗi người 1 tx | `WHERE reward_granted_at IS NULL` = 1 dòng | 3 | idempotent khi restart |
| Tạo bang / vào bang / góp quỹ | 6 | RC | `FOR UPDATE` `characters` → `guilds`, `version`, `debitGold` | 1 | đếm thành viên < `member_limit` |
| Hoàn tất giao dịch | 7 | **Serializable** | `lockCharacters` → `lockItems` theo id | 3 | mục 6.8 |
| Nâng cấp | 7 | **Serializable** | `lockCharacters` → vật phẩm + nguyên liệu theo id | 3 | mục 6.9 |
| Admin sửa template / luật nâng cấp | 8 | RC | `version` optimistic | 0 | xung đột → admin tải lại |
| Admin cấp/thu vật phẩm, chỉnh vàng | 8 | **Serializable** | như giao dịch | 3 | ledger `ADMIN_ADJUST` + audit |
| Job đối soát | 3+ | **RepeatableRead**, chỉ đọc | advisory lock | 0 | mục 6.11 |

---

## 8. Chiến lược migration

### 8.1 Lệnh

| Lệnh | Prisma | Dùng khi |
|---|---|---|
| `pnpm db:migrate` | `prisma migrate dev` (trong `apps/server`) | Dev tạo/áp dụng migration mới; cần quyền tạo shadow DB (user `dw` ở docker là superuser) |
| `pnpm bootstrap` | `prisma migrate deploy` + `db:seed` (`prisma generate` khi cần, rồi `prisma db seed`) | Máy mới (D-03, D-33): không hỏi tương tác, không cần shadow DB; clone sạch chưa có Prisma Client nên seed sinh client trước |
| CI / staging / production | `prisma migrate deploy` | Chỉ áp dụng migration đã commit; không bao giờ chạy `migrate dev` |
| `pnpm db:reset` | `prisma migrate reset --force` | Xoá sạch DB dev, migrate lại, seed. Lệnh phá dữ liệu: chỉ người dùng chạy; session Code (AI agent) không tự chạy và không tự đặt biến đồng ý thay người dùng, vì từ Prisma 6.15 CLI chặn lệnh này khi phát hiện đang chạy dưới AI agent |
| `pnpm db:seed` | `tools/prisma-generate` (chạy `prisma generate` chỉ khi Prisma Client đã sinh cũ hoặc chưa có) rồi `prisma db seed` → `tsx prisma/seed.ts` | Chạy lại seed (idempotent); client đã khớp thì chạy được cả khi server đang chạy ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-388) |

`DATABASE_URL` dev mặc định: `postgresql://dw:dw_dev_password@127.0.0.1:5432/dragonworld?schema=public&connection_limit=10` (chỉ dev, D-17; host `127.0.0.1` vì PostgreSQL của compose chỉ bind IPv4, A-63, còn Prisma nối `localhost` qua `::1` trước nên chậm thêm khoảng 2 s mỗi kết nối trên Windows); test dùng `DATABASE_URL_TEST` trỏ DB `dragonworld_test` (D-04).

### 8.2 Đặt tên

- Thư mục migration theo mặc định Prisma `YYYYMMDDHHMMSS_<name>`; `<name>` = `p<GĐ>_<mô_tả_snake>`, ví dụ `20261205090000_p1_init`, `p1_constraints`, `p3_items`, `p3_item_constraints`.
- Tên index/unique/FK để Prisma đặt mặc định (`characters_name_normalized_key`, `item_instances_owner_character_id_location_slot_key`); không dùng `map:` tuỳ biến. Đối tượng SQL thô: CHECK `{bảng}_{quy_tắc}_check`, trigger `{bảng}_append_only`, partial index `{bảng}_{quy_tắc}_uniq`.

### 8.3 SQL thô bổ sung

Tạo bằng `pnpm db:migrate --create-only --name p<n>_<nhóm>_constraints`, viết SQL vào `migration.sql`, rồi `pnpm db:migrate`. Prisma 6 không quản lý CHECK/trigger/function nên không sinh lệnh xoá chúng. Partial index thì Prisma 6 không biểu diễn được trong schema và có thể đề xuất `DROP INDEX` ở migration sau: **mọi migration sinh ra phải được đọc lại**, dòng `DROP INDEX` nhắm vào đối tượng trong bảng này phải xoá trước khi commit.

| GĐ | Migration | Đối tượng |
|---|---|---|
| 1 | `p1_constraints` | CHECK trên `accounts`, `characters` (bên dưới) |
| 3 | `p3_item_constraints` | CHECK `item_instances`, `item_templates`; function `forbid_mutation()`; trigger append-only `item_ledger`, `currency_ledger`; backfill `STARTER` |
| 4 | `p4_shop_constraints` | `shop_items_price_check` (`price >= 0`) |
| 6 | `p6_social_constraints` | `guilds_fund_check`, `friendships_pair_order_check`, `guild_members_one_leader_uniq` |
| 7 | `p7_trade_constraints` | `upgrade_rules_rate_check`, `trade_logs_gold_check`; trigger append-only `trade_logs`, `trade_log_items` |

```sql
-- p1_constraints (GĐ1)
ALTER TABLE accounts   ADD CONSTRAINT accounts_username_normalized_lower_check CHECK (username_normalized = lower(username_normalized));
ALTER TABLE accounts   ADD CONSTRAINT accounts_email_lower_check        CHECK (email = lower(email));
ALTER TABLE characters ADD CONSTRAINT characters_gold_check             CHECK (gold >= 0);
ALTER TABLE characters ADD CONSTRAINT characters_gems_check             CHECK (gems >= 0);
ALTER TABLE characters ADD CONSTRAINT characters_level_check            CHECK (level BETWEEN 1 AND 100); -- 100 = cấp tối đa (D-37); level khớp exp do server bảo đảm (mục 4.2)
ALTER TABLE characters ADD CONSTRAINT characters_stats_check            CHECK (hp >= 0 AND ki >= 0 AND exp >= 0 AND power >= 0 AND potential >= 0
                                                                              AND hp_points >= 0 AND ki_points >= 0 AND atk_points >= 0 AND def_points >= 0);
-- Còn sống ⇔ có name_normalized; đã xoá mềm ⇔ name_normalized NULL (D-15)
ALTER TABLE characters ADD CONSTRAINT characters_name_normalized_alive_check   CHECK ((deleted_at IS NULL) = (name_normalized IS NOT NULL));

-- p3_item_constraints (GĐ3)
ALTER TABLE item_instances ADD CONSTRAINT item_instances_quantity_check      CHECK (quantity > 0);
ALTER TABLE item_instances ADD CONSTRAINT item_instances_slot_check          CHECK (slot >= 0);
ALTER TABLE item_instances ADD CONSTRAINT item_instances_upgrade_level_check CHECK (upgrade_level >= 0);
ALTER TABLE item_templates ADD CONSTRAINT item_templates_max_stack_check     CHECK (max_stack >= 1);

CREATE FUNCTION forbid_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'bảng % chỉ cho phép INSERT (thao tác %)', TG_TABLE_NAME, TG_OP;
END;
$$;
CREATE TRIGGER item_ledger_append_only     BEFORE UPDATE OR DELETE ON item_ledger     FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER currency_ledger_append_only BEFORE UPDATE OR DELETE ON currency_ledger FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

-- p6_social_constraints (GĐ6) — ví dụ partial unique index: mỗi bang đúng 1 LEADER
CREATE UNIQUE INDEX guild_members_one_leader_uniq ON guild_members (guild_id) WHERE rank = 'LEADER';
ALTER TABLE friendships ADD CONSTRAINT friendships_pair_order_check CHECK (character_a_id < character_b_id);
ALTER TABLE guilds      ADD CONSTRAINT guilds_fund_check            CHECK (fund >= 0);
```

`audit_logs` không dùng trigger (FK `SetNull` cần UPDATE nội bộ); tính chỉ-INSERT được bảo đảm bằng quyền DB ở production (mục 12.3).

### 8.4 Quy tắc

1. **Không bao giờ sửa migration đã áp dụng** (đã merge vào `main` hoặc đã chạy ở bất kỳ môi trường chung nào): Prisma kiểm checksum và `migrate deploy` sẽ dừng. Sai thì viết migration mới sửa tiếp (fix-forward).
2. Mỗi migration nhỏ, một mục đích, commit cùng code dùng nó (Conventional Commits `feat(server): ...`).
3. Thay đổi có thể khoá bảng lớn (từ GĐ3): thêm cột `NULL`/có default trước, backfill theo lô 10 000 dòng, rồi mới thêm `NOT NULL`; index trên bảng lớn tạo bằng `CREATE INDEX CONCURRENTLY` trong migration riêng (không bọc transaction).
4. Đổi tên cột/bảng: viết tay `ALTER TABLE ... RENAME` (`--create-only`), không để Prisma sinh DROP + ADD làm mất dữ liệu.
5. CI chạy `prisma migrate deploy` trên DB trống rồi `prisma migrate diff --from-migrations prisma/migrations --to-schema-datamodel prisma/schema.prisma --shadow-database-url $DATABASE_URL_TEST --script`; output chỉ được rỗng hoặc chỉ gồm lệnh `DROP INDEX` của partial index liệt kê ở bảng 8.3, ngược lại CI fail (schema và migration lệch nhau).

### 8.5 Seed idempotent

- `apps/server/prisma/seed.ts` chỉ dùng `upsert` theo khoá tự nhiên (`key`, `id` cố định, `usernameNormalized`, mã template); chạy lại bao nhiêu lần cũng không nhân đôi dữ liệu.
- Template GĐ2–GĐ7: JSON trong git là nguồn sự thật → `upsert({ where: { id }, create: data, update: data })`. Từ GĐ8 (admin sửa trong DB): seed chỉ tạo mã còn thiếu (`update: {}`); Admin Panel có chức năng xuất JSON để đồng bộ ngược vào git.
- Không bao giờ hardcode mật khẩu: tài khoản dev lấy mật khẩu từ env (mục 11.3).

### 8.6 Reset DB test

- Vitest integration (`test:e2e`, D-04) dùng `globalSetup` `apps/server/test/global-setup.ts`: đặt `DATABASE_URL = DATABASE_URL_TEST`, **từ chối chạy nếu tên DB không kết thúc bằng `_test`**, chạy `prisma migrate deploy` (không phá dữ liệu) một lần mỗi lượt test; dữ liệu được dọn bằng `TRUNCATE` trước mỗi file (gạch đầu dòng dưới). Script tự động không dùng `prisma migrate reset`: từ Prisma 6.15 lệnh này bị CLI chặn khi chạy dưới AI agent nếu không có sự đồng ý của người dùng. DB test lệch migration (ví dụ migration đã sửa khi dev) thì người dùng tự reset bằng tay.
- Trước mỗi file test: gọi hàm dùng chung `resetTestData()` (`apps/server/test/support/reset-test-data.ts`): kiểm lại tên DB kết thúc bằng `_test` và Redis là DB index 1 (sai thì ném lỗi, không xoá gì), `TRUNCATE` mọi bảng trừ `_prisma_migrations` bằng `RESTART IDENTITY CASCADE` (trigger hàng không chạy với TRUNCATE), rồi gọi các hàm seed tối thiểu (`seedTerms`, `seedAnnouncements`) dùng chung với `seed.ts`; Redis test dùng DB index 1 (`redis://localhost:6379/1`, D-17) và `FLUSHDB`.
- Playwright (phần sau của `test:e2e`) khai báo `globalSetup: './e2e/global-setup.ts'` trong `playwright.config.ts`: dùng cùng `DATABASE_URL_TEST` và Redis `/1` với server do `webServer` bật ([ROADMAP.md](ROADMAP.md) P1-52), chạy `prisma migrate deploy` rồi gọi **cùng hàm** `resetTestData()` một lần mỗi lượt Playwright, nên lượt `pnpm test` thứ 2 và 3 không vướng tài khoản, tên nhân vật hay bộ đếm rate limit của lượt trước. Hàm chỉ đụng DB và Redis `/1`, chạy được dù server e2e đã bật hay chưa (lúc đó chưa có client nào kết nối). Không reset giữa các spec vì server dùng chung cả lượt (entity, presence trong RAM); mỗi spec tự tạo tài khoản và tên nhân vật riêng, không trùng spec khác.
- E2E (`e2e/support/db.ts`, M3) được ghi `map_id`, `pos_x`, `pos_y`, `facing` của nhân vật **chưa online** trên `dragonworld_test` trước khi bấm `char-play`, để đặt sát portal hoặc hố (bằng `updateMany` có điều kiện `deleted_at IS NULL`). Có chặn bằng `assertTestDatabaseUrl` và `resolveTestTargets`, không bao giờ chạm DB dev; server vẫn tự kiểm vị trí khi nạp (`MapService.resolveLoadPosition`).

---

## 9. Backup & lưu giữ dữ liệu

| Môi trường | Cách làm | Lưu giữ |
|---|---|---|
| Dev | `pnpm db:backup` (script `tools/db-backup.mjs`): `docker compose exec -T postgres pg_dump -U dw -d dragonworld -Fc -f /tmp/dw.dump` rồi `docker compose cp postgres:/tmp/dw.dump backups/dragonworld-YYYYMMDD-HHmmss.dump` (không dùng `>` vì PowerShell 5.1 làm hỏng file nhị phân). Khôi phục: `pg_restore -U dw -d dragonworld --clean --if-exists` | Thư mục `backups/` đã nằm trong `.gitignore` |
| Production | `pg_dump -Fc` hằng ngày lúc 03:00 (`Asia/Ho_Chi_Minh`), mã hoá, lưu ngoài máy chủ DB | **14 bản** gần nhất |
| Production | WAL archiving (`archive_mode = on`, `archive_timeout = 60s`) → khôi phục theo thời điểm (PITR) | Cửa sổ PITR 14 ngày; mục tiêu RPO ≤ 5 phút, RTO ≤ 1 giờ |
| Production | **Thử khôi phục hằng tháng** vào staging: restore bản dump mới nhất + PITR tới một mốc, chạy R1–R5 (mục 6.11) và so số dòng các bảng chính; ghi kết quả vào nhật ký vận hành | — |

| Dữ liệu | Thời gian giữ | Cách dọn |
|---|---|---|
| `audit_logs` | **180 ngày** | Job hằng ngày 04:00 xoá theo lô 10 000 dòng `WHERE created_at < now() - interval '180 days'` |
| `item_ledger`, `currency_ledger` | **Vĩnh viễn** | Không xoá; khi > 50 triệu dòng thì phân vùng theo tháng (GĐ9) |
| `trade_logs`, `trade_log_items` | Vĩnh viễn (như sổ cái) | Không xoá |
| `auth_sessions` | 30 ngày sau `expires_at` hoặc `revoked_at` | Job hằng ngày |
| `password_reset_tokens` | 24 giờ sau `expires_at` | Job hằng ngày |
| `boss_kill_logs` (+ `boss_damage_entries` cascade), `guild_logs`, `chat_reports` đã xử lý | 365 ngày | Job hằng ngày |
| `characters` đã xoá mềm | Vĩnh viễn | Sổ cái tham chiếu bằng FK `Restrict` |

---

## 10. Redis

### 10.1 Bảng key

| Key / kênh | Kiểu | TTL | GĐ | Dùng cho |
|---|---|---|---|---|
| `auth:fail:acc:{accountId}` | string (INCR) | 15 phút (`LOGIN_FAIL_WINDOW_MIN`), cửa sổ cố định: TTL chỉ đặt ở lần sai đầu (`SET {key} 0 EX {cửa sổ} NX` rồi `INCR`, trong script Lua trả chỗ của `auth:try:acc`), các lần sai sau không gia hạn | 1 | Đếm lần SAI đăng nhập (D-13); lần sai thứ `LOGIN_MAX_FAILS` thì đặt khoá và xoá bộ đếm; xoá khi đăng nhập đúng (A-180) |
| `auth:try:acc:{accountId}` | string (INCR/DECR) | 30 s, làm mới mỗi lần giữ chỗ | 1 | Số lần thử đã giữ chỗ còn đang verify mật khẩu (A-180): script Lua giữ chỗ (cùng kiểm `auth:lock:acc`) chỉ cho thêm khi `auth:fail` + `auth:try` < `LOGIN_MAX_FAILS`, không thì 429 `TOO_MANY_ATTEMPTS` với `Retry-After: 2`; trả chỗ sau verify, về 0 thì xoá; verify xong quá 20 s sau lúc giữ chỗ thì không trả chỗ (chỗ tự hết hạn) và kết quả bị bỏ, nên không bao giờ trừ nhầm vào chỗ của loạt giữ chỗ sau |
| `auth:lock:acc:{accountId}` | string | 15 phút (`LOGIN_LOCK_MIN`) | 1 | Khoá tạm sau `LOGIN_MAX_FAILS=5` lần sai (D-13) |
| `auth:fail:acc:nx:{sha256(loginKey)}` | string (INCR) | 15 phút (`LOGIN_FAIL_WINDOW_MIN`), cố định từ lần sai đầu như dòng `auth:fail:acc:{accountId}` | 1 | Đếm sai cho tên/email không tồn tại (khoá giả lập, [PROTOCOL.md](PROTOCOL.md) mục 10.2); `loginKey` = chuỗi đăng nhập đã trim + lowercase |
| `auth:try:acc:nx:{sha256(loginKey)}` | string (INCR/DECR) | 30 s, làm mới mỗi lần giữ chỗ | 1 | Lần thử đang verify cho tên/email không tồn tại, y như dòng `auth:try:acc:{accountId}` |
| `auth:lock:acc:nx:{sha256(loginKey)}` | string | 15 phút (`LOGIN_LOCK_MIN`) | 1 | Khoá giả lập sau `LOGIN_MAX_FAILS` lần sai; trả 429 `TOO_MANY_ATTEMPTS` kèm `Retry-After` như tài khoản thật |
| `auth:revoked:sid:{sid}` | string `"1"` | `ACCESS_TOKEN_TTL_SEC` + 5 s (905 s), cố định: cận trên của thời hạn còn lại của access token (mục 4.1) | 1 | Guard từ chối access token của phiên đã thu hồi (D-30) |
| `rl:{scope}:{key}` | sorted set (cửa sổ trượt) | = độ dài cửa sổ | 1 | Rate limit REST và kết nối socket (event socket đếm trong RAM, không dùng Redis, [PROTOCOL.md](PROTOCOL.md) mục 9), ví dụ `rl:auth_login_ip:203.0.113.5`, `rl:socket_acc:{accountId}` (tên scope đầy đủ theo [PROTOCOL.md](PROTOCOL.md) mục 9; D-28) |
| `presence:acc:{accountId}` | hash `{instanceId, socketId, characterId, mapId, since}` | 60 s, làm mới mỗi 20 s | 1 | Một tài khoản một nhân vật online (D-10) |
| `online:chars` | sorted set, score = lastSeen (ms) | không TTL; xoá member có score cũ hơn 60 s | 1 | Đếm/xem người online |
| `idem:{requestId}` | string JSON `{ s, c, r? }` | 300 s | 3 | Idempotency (mục 6.5) |
| `shard:map:{mapId}` | string → `GAME_INSTANCE_ID` (id tiến trình game server, ví dụ `game-1`; không phải id khu `instanceId` của map) | không TTL | 9 | Phân công map cho game server |
| `transfer:{ticket}` | string JSON | ngắn (đề xuất 30 s, chốt ở GĐ9) | 9 | Vé chuyển nhân vật giữa shard |
| `chat:world`, `chat:pm:{characterId}` | pub/sub | — | 6 | Chat thế giới / riêng |
| `content:reload` | pub/sub | — | 8 | Nạp lại template sau khi admin publish |
| `admin:broadcast` | pub/sub | — | 8 | Thông báo của admin tới mọi instance |
| `admin:kick` | pub/sub, payload `{ accountId, reason }` | — | 8 | Đá socket đang mở của tài khoản ở mọi instance khi Admin API ban hoặc thu hồi phiên: instance đang giữ socket gửi `kicked` rồi ngắt (mục 4.1, [PROTOCOL.md](PROTOCOL.md) mục 12, D-30) |

Redis cấu hình `maxmemory-policy noeviction`: key khoá/thu hồi không bao giờ bị đẩy ra âm thầm; hết bộ nhớ thì lệnh ghi lỗi và được log.

### 10.2 Không được chỉ lưu ở Redis

| Dữ liệu | Nguồn sự thật | Nếu Redis mất dữ liệu |
|---|---|---|
| Tài khoản, nhân vật, vị trí, chỉ số | PostgreSQL (+ RAM khi online) | Không ảnh hưởng |
| Vật phẩm, vàng, đá quý, sổ cái, giao dịch | PostgreSQL | Không ảnh hưởng |
| Phiên đăng nhập / refresh token | `auth_sessions` | Access token của phiên đã thu hồi còn dùng được tối đa 15 phút; refresh vẫn bị chặn vì kiểm DB |
| Lệnh cấm | `account_bans` + `accounts.status` | Không ảnh hưởng (guard đọc `status` khi đăng nhập/handshake) |
| Thành viên bang, bạn bè, tiến độ nhiệm vụ | PostgreSQL | Không ảnh hưởng |
| Bộ đếm sai mật khẩu, rate limit, presence, idempotency | **Chỉ Redis (chấp nhận)** | Bộ đếm về 0; presence tự dựng lại trong ≤ 20 s; idempotency còn lớp version/UPDATE có điều kiện |
| Party (GĐ6) | RAM/Redis (chấp nhận) | Tổ đội tan, người chơi lập lại |

---

## 11. Seed GĐ1 & lưu vị trí nhân vật

### 11.1 `server_settings` — chỉ key `terms` (D-14, D-31)

Bảo trì **không** nằm trong DB: là biến môi trường `MAINTENANCE_MODE=true` (đổi cần restart ở GĐ1, D-31), chặn đăng ký, đăng nhập REST, refresh và kết nối game của mọi tài khoản trừ role `ADMIN` (D-14); đăng ký luôn bị chặn vì tài khoản mới là `PLAYER`. Refresh bị chặn **trước** khi xoay token nên token cũ vẫn dùng được sau bảo trì (D-43, [PROTOCOL.md](PROTOCOL.md) mục 10.5).

```ts
// apps/server/prisma/seed.ts — phần terms (package server là CommonJS: dùng __dirname, không dùng import.meta)
import { readFile } from 'node:fs/promises';
import * as path from 'node:path';

export const TERMS_VERSION = '1.0';

export async function seedTerms(prisma: PrismaClient): Promise<void> {
  const content = await readFile(path.join(__dirname, 'seed-data', 'terms.vi.md'), 'utf8'); // Markdown tiếng Việt
  await prisma.serverSetting.upsert({
    where: { key: 'terms' },
    create: { key: 'terms', value: { version: TERMS_VERSION, content } },
    update: {}, // không ghi đè điều khoản đã sửa; đổi điều khoản = tăng version qua Admin (GĐ8)
  });
}
```

`GET /api/public/terms` trả `{ version, contentMarkdown }` từ dòng này.

### 11.2 `announcements` — model `Announcement`, enum `AnnouncementKind { MAINTENANCE EVENT }` (D-14)

| `id` (cố định để upsert) | `kind` | `title` | `body` | `priority` | `isActive` | `startsAt` / `endsAt` |
|---|---|---|---|---|---|---|
| `00000000-0000-4000-8000-000000000101` | `EVENT` | Lễ hội Bình Minh | Chào mừng đến Dragon World! Tuần đầu ra mắt: khám phá Làng Bình Minh và Đồng Cỏ Gió cùng bạn bè. | 10 | `true` | lúc seed / +30 ngày |
| `00000000-0000-4000-8000-000000000102` | `MAINTENANCE` | Bảo trì định kỳ | Máy chủ bảo trì định kỳ 02:00–03:00 thứ Hai hằng tuần. Vui lòng thoát game trước giờ bảo trì. | 5 | `true` | NULL / NULL |
| `00000000-0000-4000-8000-000000000103` | `EVENT` | Sự kiện đã kết thúc | Bản ghi mẫu đã tắt, dùng để kiểm bộ lọc `isActive`. | 0 | `false` | NULL / NULL |

```ts
// apps/server/prisma/seed.ts — phần announcements
export async function seedAnnouncements(prisma: PrismaClient, now = new Date()): Promise<void> {
  const rows: Array<Prisma.AnnouncementCreateInput & { id: string }> = buildSeedAnnouncements(now); // 3 dòng như bảng trên
  for (const row of rows) {
    await prisma.announcement.upsert({ where: { id: row.id }, create: row, update: {} });
  }
}
```

Truy vấn cho `GET /api/public/status`: thông báo `isActive = true` và chưa kết thúc (`endsAt IS NULL OR endsAt > now()`), sắp xếp `priority DESC, createdAt DESC` (trùng `priority` và `createdAt` thì sắp thêm theo `id` tăng dần), tối đa 10 dòng. `startsAt`/`endsAt` là khung thời gian mà thông báo nói tới (giờ bảo trì, thời gian sự kiện), nên thông báo sắp diễn ra vẫn hiển thị. `maintenance.active` = `MAINTENANCE_MODE`; `maintenance.message`/`startsAt`/`endsAt` lấy từ thông báo `MAINTENANCE` đang hiển thị có `priority` cao nhất (`message` = `body` của thông báo đó, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-149). `body` là văn bản thuần, client luôn render dạng text.

### 11.3 Tài khoản admin dev và bot (D-20, D-46)

| Tài khoản | Lệnh | Mật khẩu | Quy tắc |
|---|---|---|---|
| `admin` (`admin@dragonworld.local`, role `ADMIN`) | `pnpm db:seed` (gọi trong `pnpm bootstrap`) | env `SEED_ADMIN_PASSWORD` | Thiếu env → bỏ qua, log cảnh báo; `NODE_ENV=production` → không tạo; chạy lại → cập nhật hash theo env |
| `bot001` … `botNNN` (D-46: luôn 3 chữ số đệm 0, tối đa `bot999`; `bot001@bots.dragonworld.local`, role `PLAYER`) | `pnpm seed:bots` | env `SEED_BOT_PASSWORD` | Số lượng `SEED_BOT_COUNT=20` (1–999, đủ cho 200 bot của GĐ9); mỗi tài khoản đúng 1 nhân vật `Bot001`…, tạo qua đường seed nội bộ (`buildStarterCharacter`, ghi thẳng tên, không qua `toCharacterName`) nên **cố ý** bỏ qua kiểm tên dành riêng của D-42 (đoạn dưới khối code); thiếu env hoặc production → thoát với lỗi |

Tài khoản `botNNN` đã có mà email khác `botNNN@bots.dragonworld.local` bị bỏ qua (không đổi mật khẩu, không tạo nhân vật) và được liệt kê trong cảnh báo ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-151).

```ts
// Mã minh hoạ cho `pnpm seed:bots` (D-20, D-46). Mã thật: apps/server/prisma/seeds/bots.seed.ts (botIdentity, seedBots) và điểm vào
// apps/server/prisma/seed-bots.ts (import đầu tiên prisma-dotenv-guard, loadEnvFileIfPresent, từ chối NODE_ENV=production trước khi đọc
// cấu hình, loadConfig nên NODE_ENV=test dùng DATABASE_URL_TEST, hashPassword của password-hasher.ts).
import { hash } from '@node-rs/argon2';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { ARGON2_OPTIONS } from '../src/modules/auth/password-hasher'; // { memoryCost: 19456, timeCost: 2, parallelism: 1 } — mặc định argon2id
import { buildStarterCharacter } from '../src/modules/character/character-factory';
import { TERMS_VERSION } from './seed'; // seed.ts chỉ gọi main() khi require.main === module, nên import không chạy seed

const prisma = new PrismaClient();
const RACES = ['HUMAN', 'SPIRIT', 'BLOOD'] as const;

// Package server là CommonJS: tsx không cho top-level await trong file CJS → bọc trong main()
async function main(): Promise<void> {
  const env = z.object({
    NODE_ENV: z.string().default('development'),
    SEED_BOT_PASSWORD: z.string().min(8).max(128),
    SEED_BOT_COUNT: z.coerce.number().int().min(1).max(999).default(20),
  }).parse(process.env);
  if (env.NODE_ENV === 'production') throw new Error('seed:bots chỉ dành cho môi trường dev');

  const passwordHash = await hash(env.SEED_BOT_PASSWORD, ARGON2_OPTIONS); // một hash dùng chung cho mọi bot (chỉ dev)

  for (let i = 1; i <= env.SEED_BOT_COUNT; i += 1) {
    const no = String(i).padStart(3, '0');
    const username = `bot${no}`;
    await prisma.$transaction(async (tx) => {
      const account = await tx.account.upsert({
        where: { usernameNormalized: username },
        create: { username, usernameNormalized: username, email: `${username}@bots.dragonworld.local`, passwordHash,
                  role: 'PLAYER', termsVersion: TERMS_VERSION, termsAcceptedAt: new Date() },
        update: { passwordHash },
        select: { id: true },
      });
      const alive = await tx.character.count({ where: { accountId: account.id, deletedAt: null } });
      if (alive === 0) {
        const race = RACES[(i - 1) % RACES.length] ?? 'HUMAN';
        await tx.character.create({
          data: buildStarterCharacter({
            accountId: account.id, name: `Bot${no}`, nameNormalized: `bot${no}`, race, // không qua toCharacterName: seed bot bỏ qua kiểm tên dành riêng có chủ đích (`bot` + chữ số là tên dành riêng của D-42, D-46); name_normalized NOT NULL khi còn sống (characters_name_normalized_alive_check)
            appearance: { gender: i % 2 === 1 ? 'MALE' : 'FEMALE', hairStyle: 0, hairColor: 0, outfitColor: 0 }, // Appearance dạng wire (PROTOCOL.md mục 4); bot lẻ nam, bot chẵn nữ (D-40, A-124); factory tự thêm v: 1
          }),
        });
      }
    });
  }
}

void main()
  .catch((e: unknown) => { console.error(e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
```

`tools/load-bot` đăng nhập bằng các tài khoản này nên không bị rate limit đăng ký theo IP chặn.

**Tên bot và đường seed nội bộ (D-46, D-42).** Mẫu tên bot `bot001…botNNN` theo D-46 (tên nhân vật `Bot001…BotNNN`). Mẫu `bot` + chữ số là tên dành riêng lớp 1 của D-42, nên `POST /api/characters` và form tạo nhân vật luôn trả `NAME_RESERVED` cho tên dạng này: người chơi không thể đặt tên giả làm bot. Chỉ `pnpm seed:bots` tạo được nhân vật bot, qua đường seed nội bộ: script `seed-bots.ts` gọi thẳng `buildStarterCharacter` với tên định sẵn và cố ý không gọi `toCharacterName`. Script chỉ chạy bằng lệnh `pnpm seed:bots`, từ chối chạy ở production, không có endpoint nào đi qua nó. Có integration test (P1-25, [ROADMAP.md](ROADMAP.md) NT1-41): sau `pnpm seed:bots` có nhân vật `Bot001`… đúng tên; chạy lại không tạo trùng; người chơi tạo `bot123` hoặc `Bot_001` qua API → 400 `NAME_RESERVED`.

### 11.4 Lưu vị trí nhân vật (D-02, D-10, D-26)

| Cột | Ai sở hữu | Cách ghi |
|---|---|---|
| `map_id`, `pos_x`, `pos_y`, `facing`, `hp`, `ki`, `level`, `exp`, `power`, `potential`, `*_points`, `play_time_sec` | RAM (`PlayerEntity`) khi online | Autosave và các sự kiện lưu bên dưới (`saveRuntimeState` ghi đủ các cột này); ghi giá trị tuyệt đối |
| `last_login_at` | Server lúc nạp nhân vật | Ghi một lần khi handshake nạp nhân vật từ DB vào game (tạo entity mới; `resume` không ghi); autosave không ghi |
| `gold`, `gems` (và mọi vật phẩm) | DB | GĐ1: `gold` luôn 0, chỉ đọc khi nạp nhân vật và gửi qua `player:stats` để hiển thị (D-34). GĐ2: vàng từ quái cộng bằng `UPDATE characters SET gold = gold + $n` ngoài tick; từ GĐ3: chỉ trong transaction có điều kiện + sổ cái; autosave **không bao giờ** ghi |
| `name`, `name_normalized`, `deleted_at`, `version` | DB | API nhân vật |

| Sự kiện | Khi nào ghi |
|---|---|
| Autosave nhân vật "bẩn" | Mỗi `AUTOSAVE_INTERVAL_MS=10000` (D-02). Rải đều: mỗi entity có `saveOffsetTick = fnv1a32(characterId) % SAVE_SLOTS`, với `SAVE_SLOTS = AUTOSAVE_INTERVAL_MS / TICK_MS` (= 10000 / 50 = 200 với giá trị mặc định; [ARCHITECTURE.md](ARCHITECTURE.md) mục 8.5, AR-25); mỗi tick chỉ đẩy entity tới hạn vào hàng đợi ghi (gồm slot của các tick scheduler đã bỏ, mọi vòng đời `ACTIVE`/`LINKDEAD`/`LOADING`); worker ngoài tick ghi tối đa 4 câu song song, tick không bao giờ `await` DB. Ghi lỗi không đặt lại `dirty`: `PersistenceService` giữ bản chụp mới nhất của nhân vật và tự thử lại theo backoff; thay đổi mới đặt lại `dirty` và slot kế tiếp thay bản chờ bằng bản mới hơn. Autosave không đọc, không tăng cột `version` (mục 4.2; [ASSUMPTIONS.md](ASSUMPTIONS.md) A-295) |
| Qua portal | Ngay khi chuyển sang `LOADING`: lưu `mapId` + toạ độ spawn đích |
| Ngắt chủ động (`client namespace disconnect`) | Lưu và gỡ entity ngay (D-26) |
| Mất kết nối khác (`transport close`, `ping timeout`...) | Khi hết `RECONNECT_GRACE_MS=10000` (D-10): hết hạn được kiểm ở bước 1 của tick, entity bị gỡ ngay sau tick đó (10 000–10 050 ms sau `disconnect`), bản chụp được xếp hàng ghi lúc gỡ nên DB có vị trí ≤ 1 s sau đó khi PostgreSQL chạy (A-288). Phiên bị thu hồi khi đang `LINKDEAD` thì lưu ngay (A-290) |
| SIGINT, SIGTERM, SIGHUP, SIGBREAK | Ngừng nhận input → flush mọi người online, kể cả `LINKDEAD`/`LOADING` (`Promise.allSettled`, tối đa 10 câu song song, chờ ≤ 10 s; bản chưa lưu được ghi log error `persistence.unsaved_on_shutdown`) → `kicked { reason: 'SERVER_SHUTDOWN' }`. Lệch ≤ 1 tile (D-02; [ARCHITECTURE.md](ARCHITECTURE.md) mục 8.6) |
| Server sập | Mất tối đa 1 chu kỳ lưu: ≤ 10 s × 220 px/s = 2200 px (D-02) |

```ts
// apps/server/src/modules/character/character-persistence.service.ts (GĐ1)
async saveRuntimeState(e: PlayerEntity): Promise<'saved' | 'gone'> {
  const { count } = await this.prisma.character.updateMany({
    where: { id: e.characterId, deletedAt: null },
    data: {
      mapId: e.mapId, posX: round2(e.state.x), posY: round2(e.state.y),
      facing: e.state.facingLeft ? 'LEFT' : 'RIGHT',
      hp: e.hp, ki: e.ki, level: e.level, exp: e.exp, power: e.power, potential: e.potential,
      hpPoints: e.hpPoints, kiPoints: e.kiPoints, atkPoints: e.atkPoints, defPoints: e.defPoints, // đổi khi tiêu tiềm năng (GĐ2), lưu cùng potential
      playTimeSec: e.playTimeSecTotal,
    },
  });
  return count === 1 ? 'saved' : 'gone'; // 'gone' = nhân vật đã bị xoá mềm → gỡ entity, không ghi lại
}
```

Khi nạp nhân vật vào game: nếu `mapId` không có trong map registry → đặt về spawn `default` của `dawn_village`; nếu toạ độ ngoài biên map hoặc hitbox chồng tile rắn → đặt về spawn `default` của map đó.

### 11.5 Tên nhân vật, tên cấm & xoá mềm (D-15, D-42)

```ts
// packages/shared/src/character/name-rules.ts — nơi DUY NHẤT chuẩn hoá và kiểm tên nhân vật; form tạo nhân vật (client) và POST /api/characters (server) cùng gọi
import { isReservedName } from './reserved-names';

// Bộ chữ (D-15): chữ Latin, chữ có dấu tiếng Việt dạng NFC (Latin-1: À Á Â Ã È É Ê Ì Í Ò Ó Ô Õ Ù Ú Ý và chữ thường;
// Ă ă Đ đ Ĩ ĩ Ũ ũ Ơ ơ Ư ư; khối U+1EA0–U+1EF9), chữ số ASCII và '_'. Cờ u: {3,16} đếm code point.
// Không dùng \p{L}/\p{N}: chúng nhận mọi hệ chữ và số như '²', 'Ⅻ' (mở đường giả mạo tên dành riêng bằng chữ trông giống nhau).
export const CHARACTER_NAME_REGEX =
  /^[A-Za-z0-9_ÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝàáâãèéêìíòóôõùúýĂăĐđĨĩŨũƠơƯưẠ-ỹ]{3,16}$/u;

export type CharacterNameResult =
  | { ok: true; value: { name: string; nameNormalized: string } }
  | { ok: false; code: 'NAME_INVALID' | 'NAME_RESERVED' };

export function toCharacterName(raw: string): CharacterNameResult {
  const name = raw.normalize('NFC').trim(); // chuẩn hoá đúng một lần, chỉ ở đây
  if (!CHARACTER_NAME_REGEX.test(name)) return { ok: false, code: 'NAME_INVALID' };
  const nameNormalized = name.toLowerCase().normalize('NFC');
  if (!CHARACTER_NAME_REGEX.test(nameNormalized)) return { ok: false, code: 'NAME_INVALID' }; // kiểm lại độ dài và bộ chữ SAU lowercase
  if (isReservedName(nameNormalized)) return { ok: false, code: 'NAME_RESERVED' };
  return { ok: true, value: { name, nameNormalized } };
}
```

```ts
// packages/shared/src/character/reserved-names.ts — tên cấm 2 lớp (D-42); cả hai lớp → NAME_RESERVED
// Gấp chuỗi đúng như cách so của LEGAL.md mục 2: NFD, bỏ dấu (kể cả đ → d), chữ thường, bỏ '-', '_', '.' và khoảng trắng.
export function foldForReservedCheck(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[-_.\s]/g, '');
}

// Lớp 1: tên dành riêng, so KHỚP NGUYÊN TÊN sau khi gấp.
const RESERVED_EXACT: ReadonlySet<string> = new Set([
  'admin', 'administrator', 'gm', 'gamemaster', 'mod', 'moderator', 'system',
  'server', 'support', 'dragonworld', 'npc', 'null', 'undefined',
]);
const RESERVED_BOT = /^bot\d+$/; // 'bot' + ít nhất 1 chữ số (tên bot seed `bot001…botNNN`, D-42, D-46)

// Lớp 2: Danh sách A của LEGAL.md mục 2, CHỈ giữ dạng base64 UTF-8 (LEGAL.md mục 5), giải mã một lần khi nạp module.
const LIST_A_BASE64: readonly string[] = [/* mỗi phần tử = base64 của một ô Danh sách A; đổi LEGAL.md thì cập nhật cùng commit */];
const LIST_A: readonly string[] = LIST_A_BASE64.map((b64) =>
  foldForReservedCheck(new TextDecoder().decode(Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0)))));

export function isReservedName(nameNormalized: string): boolean {
  const folded = foldForReservedCheck(nameNormalized);
  return RESERVED_EXACT.has(folded) || RESERVED_BOT.test(folded) || LIST_A.some((term) => folded.includes(term));
}
```

- **Một chỗ chuẩn hoá:** chỉ `toCharacterName` chuẩn hoá (NFC rồi `trim`) và kiểm tên. Zod của `POST /api/characters` chỉ kiểm `name` là chuỗi dài tối đa 64 code unit (chặn thô trước chuẩn hoá, [PROTOCOL.md](PROTOCOL.md) mục 3.4, 10.5): dài hơn thì 400 `VALIDATION_FAILED`. Trong giới hạn đó, mọi tên sai luật trả 400 `NAME_INVALID` (không phải `VALIDATION_FAILED`) và tên cấm trả 400 `NAME_RESERVED` ([PROTOCOL.md](PROTOCOL.md) mục 10.2). Form tạo nhân vật gọi cùng hàm để báo lỗi trước khi gửi.
- **Một cách đếm:** độ dài đếm theo **code point** sau NFC + trim (cờ `u` của regex), khớp `VarChar(16)` của PostgreSQL vốn đếm ký tự. Mọi ký tự của bộ chữ đều thuộc BMP nên số code unit UTF-16 bằng số code point. Phải NFC trước: dạng NFD tách dấu thành ký tự kết hợp (không thuộc bộ chữ) và bị từ chối; sau NFC hai dạng cho cùng `nameNormalized` → unique bắt trùng không phân biệt hoa thường.
- **Bộ chữ (D-15):** chữ Latin `A–Z`, `a–z`, chữ có dấu tiếng Việt dạng NFC (`ă`, `â`, `đ`, `ê`, `ô`, `ơ`, `ư` và 5 dấu thanh, cả chữ hoa), chữ số `0–9` và `_`. Chữ của hệ chữ khác (Cyrillic, Hy Lạp, chữ toàn khổ...), chữ Latin có dấu không thuộc tiếng Việt (ví dụ `ä`, `ñ`) và số như `²`, `Ⅻ` → `NAME_INVALID`. Trong bộ chữ này `toLowerCase` không đổi độ dài; lần kiểm thứ hai trên `nameNormalized` vẫn giữ để giá trị ghi vào `VarChar(16)` luôn hợp lệ.
- **Tên cấm (D-42):** `isReservedName` nhận `nameNormalized` rồi gấp theo cách so của [LEGAL.md](LEGAL.md) mục 2. Lớp 1 so khớp nguyên tên với danh sách tên dành riêng hoặc mẫu `bot` + chữ số; lớp 2 tìm chuỗi con của từng từ Danh sách A. Ví dụ `G_M`, `Mod`, `Àdmin`, `Ad_min`, `NULL`, `Bot001` → `NAME_RESERVED`; `Admin2`, `Botanist`, `Bot` hợp lệ vì lớp 1 chỉ so nguyên tên. Lọc từ thô tục để tới GĐ6 ([ROADMAP.md](ROADMAP.md) mục 3.6).
- **Danh sách A trong code ([LEGAL.md](LEGAL.md) mục 5):** `reserved-names.ts` không giữ chữ rõ. `reserved-names.spec.ts` đọc các ô của bảng Danh sách A trong `docs/LEGAL.md` mục 2 lúc chạy test, gấp từng ô rồi so với danh sách đã giải mã: thiếu 0, thừa 0. Test lớp 2 dựng tên mẫu lúc chạy từ danh sách đã giải mã (thêm tiền tố, hậu tố, đổi hoa thường, chèn `_`; chỉ giữ mẫu 3–16 ký tự thuộc bộ chữ), nên file test cũng không chứa từ cấm dạng chữ rõ.
- **Seed bot bỏ qua kiểm tên dành riêng (D-42, D-46, có chủ đích):** `pnpm seed:bots` (mục 11.3) ghi thẳng `name`/`nameNormalized` qua `buildStarterCharacter`, không gọi `toCharacterName`. Seed khác muốn tạo nhân vật theo cùng cách (ví dụ nhân vật cho tài khoản admin) là giả định của đội dev ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-106), không thuộc D-46. Nhờ vậy nhân vật bot mang được tên dành riêng `bot` + chữ số mà người chơi không đặt được, nên người chơi không giả được bot; có test (mục 11.3). D-42 chỉ áp cho tên nhân vật; username theo luật riêng ở mục 4.1.
- Xoá mềm (`DELETE /api/characters/:id` với `{ confirmName }`): đọc nhân vật của chính tài khoản, so `confirmName.normalize('NFC').trim()` khớp chính xác (phân biệt hoa thường) với `name` hiện tại ([PROTOCOL.md](PROTOCOL.md) mục 10.5; không qua hàm `toCharacterName` vì tên đã đặt có thể nằm trong danh sách tên cấm mới), sai thì 400 `CONFIRM_NAME_MISMATCH`; đúng thì làm theo thứ tự của [PROTOCOL.md](PROTOCOL.md) mục 10.5 và [ARCHITECTURE.md](ARCHITECTURE.md) mục 12: (1) `updateMany({ where: { id, accountId, deletedAt: null }, data: { deletedAt: now, nameNormalized: null, version: { increment: 1 } } })` + audit `character.delete`; (2) phát domain event `CharacterDeleted { accountId, characterId }` qua `DomainEventBus`; nếu nhân vật đang online, gateway (M3) gửi `kicked { reason: 'CHARACTER_DELETED' }`, lưu (`saveRuntimeState` trả `'gone'`, không ghi lại, mục 11.4) và gỡ entity ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-152). Tên được giải phóng **ngay** vì `name_normalized = NULL` (unique cho phép nhiều NULL); `name` giữ nguyên cho lịch sử. Nếu vẫn còn một lần lưu chạy sau khi đã xoá mềm, `saveRuntimeState` trả `'gone'` và không ghi lại.

---

## 12. Dữ liệu nhạy cảm

### 12.1 Băm và token

| Dữ liệu | Lưu thế nào | Tham số |
|---|---|---|
| Mật khẩu | argon2id qua `@node-rs/argon2`, chuỗi PHC bắt đầu `$argon2id$` | `memoryCost=19456` KiB, `timeCost=2`, `parallelism=1`; độ dài 8–128 ký tự kiểm **trước** khi băm |
| Refresh token | Chỉ lưu SHA-256 hex (`char(64)`) của token hiện hành cùng `current_gen`; token gốc `v1.{sid}.{gen}.{nonce}.{mac}` (nonce 256-bit) chỉ nằm trong cookie `dw_rt` httpOnly | MAC HMAC-SHA256 bằng `REFRESH_TOKEN_SECRET`, so bằng `timingSafeEqual`; xoay vòng mỗi lần refresh, `gen` tăng 1 (D-12, D-43) |
| Token đặt lại mật khẩu | Chỉ lưu SHA-256 hex; token gốc chỉ có trong email | 256-bit, 30 phút, dùng 1 lần (D-13) |
| Access token JWT | Không lưu DB | HS256, 15 phút, `JWT_ACCESS_SECRET` chỉ ở server |

Đăng nhập với tài khoản không tồn tại vẫn chạy `verify` với một hash giả cố định để thời gian phản hồi không lộ tài khoản có tồn tại hay không.

### 12.2 PII tối thiểu và không bao giờ trả hash

- Chỉ thu: `username`, `email` (đăng nhập + đặt lại mật khẩu), `ip` và `userAgent` (cắt 256 ký tự) ở `auth_sessions`/`audit_logs` để chống lạm dụng — xoá theo bảng lưu giữ ở mục 9. Không thu tên thật, ngày sinh, số điện thoại, giới tính của người chơi (`appearance.gender` chỉ là ngoại hình của nhân vật trong game do người chơi tự chọn, D-40).
- Snapshot/spawn chỉ chứa trường công khai, dùng `eid` runtime thay cho UUID trong DB (D-32); API không bao giờ trả `email`/`accountId` của người khác.
- Prisma 6 `omit` toàn cục (GA từ Prisma 6.2) để hash không bao giờ lọt ra ngoài; chỉ `AuthService` bật lại khi cần:

```ts
// apps/server/src/infra/prisma/prisma.service.ts
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    super({
      omit: {
        account: { passwordHash: true },
        authSession: { refreshTokenHash: true },
        passwordResetToken: { tokenHash: true },
      },
    });
  }
  async onModuleInit(): Promise<void> { await this.$connect(); }
  async onModuleDestroy(): Promise<void> { await this.$disconnect(); }
}

// Chỉ trong AuthService.login:
const account = await this.prisma.account.findUnique({ where: { usernameNormalized }, omit: { passwordHash: false } });
```

- Controller không bao giờ trả thẳng object Prisma: luôn map qua DTO (`toAccountDto` = `{ id, username, email, role }`, khớp `AccountDto` ở [PROTOCOL.md](PROTOCOL.md) mục 10.3). Log `pino` redact đúng danh sách ở [PROTOCOL.md](PROTOCOL.md) mục 11.6; `audit_logs.metadata` không chứa mật khẩu, token hay hash.

### 12.3 Phân quyền truy cập

Theo vai trò ứng dụng (kiểm bằng guard role trong `apps/server/src/common`; tài khoản `PLAYER` không bao giờ vào được API quản trị). Ma trận chuẩn: [MASTER_SPEC.md](MASTER_SPEC.md) Phần 19; bảng dưới chỉ ánh xạ ma trận đó xuống bảng dữ liệu.

| Dữ liệu | PLAYER | MODERATOR | GM | ADMIN |
|---|---|---|---|---|
| Tài khoản | Của mình (`/api/auth/me`) | Xem username, trạng thái | Như MODERATOR | Toàn quyền (không đọc hash) |
| Nhân vật | Của mình (mọi truy vấn lọc theo `accountId` của JWT → chống IDOR) | Xem tên, cấp | Xem đủ, chỉnh vị trí khi kẹt map | Toàn quyền |
| Vật phẩm, sổ cái | Của mình qua `inv:snapshot` | — | Xem; cấp/thu có audit (`ADMIN_ADJUST`) | Toàn quyền |
| `chat_reports` | Tạo | Xử lý | Xử lý | Xử lý |
| `account_bans` | — | Khoá tạm (`GAME`/`CHAT`, bắt buộc `expiresAt`) | Khoá tạm | Khoá tạm và vĩnh viễn (`expiresAt = NULL`) |
| `audit_logs` | — | — (chỉ `chat_reports`) | Đọc | Đọc |
| Template (quái, boss, NPC, vật phẩm, nhiệm vụ, kỹ năng), `upgrade_rules` | — | — | Sửa bản nháp | Sửa và publish (`content:reload`) |
| `game_events` | — | — | Sửa | Sửa |
| `announcements`, `server_settings` | — | — | Xem | Sửa (thuộc "Quản lý máy chủ") |
| Bỏ qua `MAINTENANCE_MODE` | — | — | — | Có (D-14) |

"Sửa bản nháp" = ghi thay đổi template vào DB mà chưa nạp vào cache RAM; chỉ `ADMIN` publish (phát `content:reload`, mục 4.3). Cách tách bản nháp khỏi bản đang chạy để restart server không nạp nhầm bản nháp được chốt cùng Admin Panel ở GĐ8.

Quyền ở mức PostgreSQL (production; dev dùng user `dw` cho tất cả):

```sql
-- dw_migrator: sở hữu schema, chỉ dùng cho `prisma migrate deploy`
-- dw_app: tiến trình server
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO dw_app;
REVOKE UPDATE, DELETE ON item_ledger, currency_ledger, trade_logs, trade_log_items FROM dw_app;
REVOKE UPDATE ON audit_logs FROM dw_app;   -- DELETE chỉ để job lưu giữ 180 ngày
-- dw_readonly: phân tích trên read replica, không thấy hash/token
GRANT SELECT ON ALL TABLES IN SCHEMA public TO dw_readonly;
REVOKE SELECT ON accounts, auth_sessions, password_reset_tokens FROM dw_readonly;
GRANT SELECT (id, username, role, status, created_at) ON accounts TO dw_readonly;
```
