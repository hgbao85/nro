// Zod schema cho payload S→C (PROTOCOL.md mục 5.7–5.16, mục 13). Hai họ:
// (a) Schema công khai chặt (`.strict()`, tuple đúng độ dài): chỉ dùng trong unit test của @dw/shared và test integration
//     của server để chứng minh D-32 (spawn/snapshot chỉ chứa trường công khai, toạ độ entity là số nguyên).
// (b) Schema DEV dễ dãi: client chỉ validate khi `import.meta.env.DEV`, chỉ ghi log, không bao giờ bỏ gói. Object
//     `.passthrough()`, tuple `.rest(z.unknown())`, trường dạng enum có thể mở rộng (lý do kick, mã lỗi, loại thông báo,
//     lý do map:enter, kênh chat, anim) là chuỗi/số có giới hạn chứ không phải enum đóng, để giá trị mới tới được nhánh
//     mặc định của client (mục 13).
import { z } from 'zod';
import { MAX_LEVEL } from '../config/progression';
import type { S2CEventName } from './events';
import { AppearanceSchema, GenderSchema, RaceSchema } from './schemas';

const UINT32_MAX = 4_294_967_295;
const CODE_MAX_LEN = 64;
const MESSAGE_MAX_LEN = 500;
const TEXT_MAX_LEN = 1_000;
const NAME_MAX_LEN = 32;
const ANIM_MAX = 15;
const FLAGS_MAX = 7;

const uint32 = (): z.ZodNumber => z.number().int().min(0).max(UINT32_MAX);
const finite = (): z.ZodNumber => z.number().finite();
const int = (): z.ZodNumber => z.number().int();
const code = (): z.ZodString => z.string().max(CODE_MAX_LEN);
/** BigInt dạng chuỗi thập phân không dấu (mục 1.2). */
const bigIntString = (): z.ZodString => z.string().regex(/^\d{1,20}$/);

// ---- (a) Schema công khai chặt (D-32) ----

/** Đúng các khoá công khai của một entity trong `entity:spawn` (mục 5.9); thừa khoá (accountId, email…) → hỏng. */
export const EntitySpawnPublicSchema = z
  .object({
    eid: z.number().int().min(1).max(UINT32_MAX),
    kind: z.literal('player'),
    name: z.string().max(NAME_MAX_LEN),
    race: RaceSchema,
    level: z.number().int().min(1).max(MAX_LEVEL),
    appearance: AppearanceSchema,
    x: int(),
    y: int(),
    anim: z.number().int().min(0).max(ANIM_MAX),
    flags: z.number().int().min(0).max(FLAGS_MAX),
  })
  .strict();

/** `[tick, ackSeq, self, entities]` đúng độ dài từng tuple; `self` 2 chữ số thập phân, entity số nguyên (mục 6.1–6.2). */
export const WorldSnapshotStrictSchema = z.tuple([
  uint32(),
  uint32(),
  z.tuple([finite(), finite(), finite(), finite(), z.number().int().min(0).max(FLAGS_MAX)]),
  z.array(
    z.tuple([
      z.number().int().min(1).max(UINT32_MAX),
      int(),
      int(),
      z.number().int().min(0).max(ANIM_MAX),
      z.number().int().min(0).max(FLAGS_MAX),
    ]),
  ),
]);

// ---- (b) Schema DEV dễ dãi (mục 13) ----

const AppearanceDevSchema = z
  .object({ gender: GenderSchema, hairStyle: int(), hairColor: int(), outfitColor: int() })
  .passthrough();

export const SessionWelcomeDevSchema = z
  .object({
    protocolVersion: int(),
    serverTime: finite(),
    tick: finite(),
    tickRate: int(),
    snapshotEveryNTicks: int(),
    resumed: z.boolean(),
    you: z
      .object({
        eid: int(),
        characterId: z.string().max(CODE_MAX_LEN),
        name: z.string().max(NAME_MAX_LEN),
        race: RaceSchema,
        level: int(),
        appearance: AppearanceDevSchema,
      })
      .passthrough(),
    limits: z
      .object({ chatMaxLen: int(), chatRateCount: int(), chatRateWindowMs: int(), inputMaxPerSec: int() })
      .passthrough()
      .optional(),
  })
  .passthrough();

export const MapEnterDevSchema = z
  .object({
    mapId: z.string().max(NAME_MAX_LEN),
    instanceId: z.string().max(CODE_MAX_LEN),
    mapVersion: int(),
    spawn: z.object({ x: finite(), y: finite(), facing: z.enum(['left', 'right']) }).passthrough(),
    reason: code(),
  })
  .passthrough();

const EntitySpawnDevSchema = z
  .object({
    eid: int(),
    kind: code(),
    name: z.string().max(NAME_MAX_LEN),
    race: RaceSchema,
    level: int(),
    appearance: AppearanceDevSchema,
    x: finite(),
    y: finite(),
    anim: z.number().int().min(0).max(255),
    flags: z.number().int().min(0),
  })
  .passthrough();

export const EntitySpawnPayloadDevSchema = z
  .object({ tick: finite(), entities: z.array(EntitySpawnDevSchema) })
  .passthrough();

export const EntityDespawnDevSchema = z.object({ eids: z.array(int()) }).passthrough();

export const EntityUpdateDevSchema = z
  .object({ eid: int(), level: int().optional(), name: z.string().max(NAME_MAX_LEN).optional() })
  .passthrough();

export const WorldSnapshotDevSchema = z
  .tuple([
    finite(),
    finite(),
    z.tuple([finite(), finite(), finite(), finite(), int()]).rest(z.unknown()),
    z.array(z.tuple([int(), finite(), finite(), int(), int()]).rest(z.unknown())),
  ])
  .rest(z.unknown());

export const PlayerStatsDevSchema = z
  .object({
    hp: int(),
    hpMax: int(),
    ki: int(),
    kiMax: int(),
    exp: bigIntString(),
    expToNext: bigIntString(),
    level: int(),
    power: bigIntString(),
    potential: bigIntString(),
    gold: bigIntString(),
  })
  .passthrough();

export const ChatMessageDevSchema = z
  .object({
    channel: code(),
    from: z
      .object({ eid: int(), name: z.string().max(NAME_MAX_LEN) })
      .passthrough()
      .optional(),
    text: z.string().max(TEXT_MAX_LEN),
    ts: finite(),
  })
  .passthrough();

export const SystemNoticeDevSchema = z
  .object({ kind: code(), text: z.string().max(TEXT_MAX_LEN), ttlMs: z.number().int().min(0).optional() })
  .passthrough();

export const KickedDevSchema = z.object({ reason: code(), message: z.string().max(MESSAGE_MAX_LEN) }).passthrough();

export const ErrorDevSchema = z
  .object({ code: code(), message: z.string().max(MESSAGE_MAX_LEN), event: z.string().max(CODE_MAX_LEN).optional() })
  .passthrough();

export const TimePongDevSchema = z.object({ clientTime: finite(), serverTime: finite(), tick: finite() }).passthrough();

/**
 * Schema DEV theo tên event S→C. Kiểu `z.ZodTypeAny`: với zod 3, `.optional()` suy ra `T | undefined`, không gán được
 * cho trường tuỳ chọn khi bật `exactOptionalPropertyTypes`; chiều tương thích được chứng minh trong `s2c-schemas.spec.ts`.
 */
export const S2C_DEV_SCHEMAS: { readonly [K in S2CEventName]: z.ZodTypeAny } = {
  'session:welcome': SessionWelcomeDevSchema,
  'map:enter': MapEnterDevSchema,
  'entity:spawn': EntitySpawnPayloadDevSchema,
  'entity:despawn': EntityDespawnDevSchema,
  'entity:update': EntityUpdateDevSchema,
  'world:snapshot': WorldSnapshotDevSchema,
  'player:stats': PlayerStatsDevSchema,
  'chat:message': ChatMessageDevSchema,
  'system:notice': SystemNoticeDevSchema,
  kicked: KickedDevSchema,
  error: ErrorDevSchema,
  'time:pong': TimePongDevSchema,
};

/** `connect_error.data` (mục 2.3); `code` là chuỗi có giới hạn để mã mới đi nhánh mặc định của client. */
export const ConnectErrorDataSchema = z
  .object({
    code: code(),
    message: z.string().max(MESSAGE_MAX_LEN).optional(),
    retryAfterMs: z.number().int().min(0).optional(),
  })
  .passthrough();

/** Kết quả ack `{ ok: true }` hoặc `{ ok: false, code, retryAfterMs? }` (mục 3.2). */
export const AckResultSchema = z.union([
  z.object({ ok: z.literal(true) }).passthrough(),
  z.object({ ok: z.literal(false), code: code(), retryAfterMs: z.number().int().min(0).optional() }).passthrough(),
]);
