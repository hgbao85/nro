// Schema S→C (PROTOCOL.md mục 5.7–5.16, mục 13, D-32): schema công khai chặt cho test, schema DEV dễ dãi cho client.
import { describe, expect, expectTypeOf, it } from 'vitest';
import type { z } from 'zod';
import { S2C } from './events';
import type {
  AckErr,
  ChatMessagePayload,
  ConnectErrorData,
  EntityDespawnPayload,
  EntitySpawn,
  EntitySpawnPayload,
  EntityUpdatePayload,
  ErrorPayload,
  KickedPayload,
  MapEnterPayload,
  PlayerStatsPayload,
  SessionWelcomePayload,
  SystemNoticePayload,
  TimePongPayload,
  WorldSnapshot,
} from './payloads';
import {
  AckResultSchema,
  ChatMessageDevSchema,
  ConnectErrorDataSchema,
  EntityDespawnDevSchema,
  EntitySpawnPayloadDevSchema,
  EntitySpawnPublicSchema,
  EntityUpdateDevSchema,
  ErrorDevSchema,
  KickedDevSchema,
  MapEnterDevSchema,
  PlayerStatsDevSchema,
  S2C_DEV_SCHEMAS,
  SessionWelcomeDevSchema,
  SystemNoticeDevSchema,
  TimePongDevSchema,
  WorldSnapshotDevSchema,
  WorldSnapshotStrictSchema,
} from './s2c-schemas';

const ok = (schema: z.ZodTypeAny, v: unknown): boolean => schema.safeParse(v).success;

/**
 * Bỏ chữ ký chỉ mục `[k: string]: unknown` mà `.passthrough()` thêm vào z.input (đệ quy): interface payload không gán
 * được cho kiểu có chữ ký chỉ mục, còn các khoá đã khai báo thì phải khớp đúng.
 */
type KnownKeys<T> = T extends readonly unknown[]
  ? { [I in keyof T]: KnownKeys<T[I]> }
  : T extends object
    ? { [K in keyof T as string extends K ? never : number extends K ? never : K]: KnownKeys<T[K]> }
    : T;
type DevInput<S extends z.ZodTypeAny> = KnownKeys<z.input<S>>;
const fromJson = (s: string): unknown => JSON.parse(s);

const APPEARANCE = { gender: 'MALE', hairStyle: 1, hairColor: 2, outfitColor: 0 } as const;
const SPAWN_ENTITY: EntitySpawn = {
  eid: 7,
  kind: 'player',
  name: 'Mây_Bạc',
  race: 'SPIRIT',
  level: 3,
  appearance: { gender: 'FEMALE', hairStyle: 2, hairColor: 1, outfitColor: 2 },
  x: 1610,
  y: 576,
  anim: 0,
  flags: 3,
};

/** Ví dụ JSON của PROTOCOL.md mục 5.7–5.16, theo tên event. */
const PROTOCOL_EXAMPLES: ReadonlyArray<[keyof typeof S2C_DEV_SCHEMAS, string]> = [
  [
    'session:welcome',
    '{ "protocolVersion": 1, "serverTime": 1795770000123, "tick": 48211.46, "tickRate": 20, "snapshotEveryNTicks": 1,' +
      ' "resumed": false, "you": { "eid": 17, "characterId": "5b0c…", "name": "Lâm_Phong", "race": "HUMAN", "level": 1,' +
      ' "appearance": { "gender": "MALE", "hairStyle": 1, "hairColor": 2, "outfitColor": 0 } },' +
      ' "limits": { "chatMaxLen": 200, "chatRateCount": 5, "chatRateWindowMs": 10000, "inputMaxPerSec": 30 } }',
  ],
  [
    'map:enter',
    '{ "mapId": "windy_meadow", "instanceId": "windy_meadow:1", "mapVersion": 3,' +
      ' "spawn": { "x": 96, "y": 640, "facing": "right" }, "reason": "portal" }',
  ],
  ['entity:spawn', JSON.stringify({ tick: 48212, entities: [SPAWN_ENTITY] })],
  ['entity:despawn', '{ "eids": [7, 12] }'],
  ['entity:update', '{ "eid": 17, "level": 5 }'],
  ['world:snapshot', '[48213, 1532, [1520.5, 576, 220, 0, 2], [[7, 1610, 576, 2, 2], [12, 980, 448, 3, 1]]]'],
  [
    'player:stats',
    '{ "hp": 200, "hpMax": 200, "ki": 200, "kiMax": 200, "exp": "0", "expToNext": "100", "level": 1,' +
      ' "power": "0", "potential": "0", "gold": "0" }',
  ],
  [
    'chat:message',
    '{ "channel": "map", "from": { "eid": 7, "name": "Mây_Bạc" }, "text": "Chào cả làng!", "ts": 1795770001250 }',
  ],
  ['system:notice', '{ "kind": "warning", "text": "Cần đạt cấp 10 để vào Đồi Thử Nghiệm", "ttlMs": 4000 }'],
  ['kicked', '{ "reason": "LOGGED_IN_ELSEWHERE", "message": "Tài khoản vừa đăng nhập ở nơi khác." }'],
  ['error', '{ "code": "RATE_LIMITED", "message": "Gửi input quá nhanh", "event": "move:input" }'],
  ['time:pong', '{ "clientTime": 183245.7, "serverTime": 1795770002004, "tick": 48250.37 }'],
];

describe('kiểu payload S→C tương thích với z.input của schema DEV', () => {
  it('mọi payload gán được cho đầu vào của schema', () => {
    expectTypeOf<SessionWelcomePayload>().toMatchTypeOf<DevInput<typeof SessionWelcomeDevSchema>>();
    expectTypeOf<MapEnterPayload>().toMatchTypeOf<DevInput<typeof MapEnterDevSchema>>();
    expectTypeOf<EntitySpawnPayload>().toMatchTypeOf<DevInput<typeof EntitySpawnPayloadDevSchema>>();
    expectTypeOf<EntityDespawnPayload>().toMatchTypeOf<DevInput<typeof EntityDespawnDevSchema>>();
    expectTypeOf<EntityUpdatePayload>().toMatchTypeOf<DevInput<typeof EntityUpdateDevSchema>>();
    expectTypeOf<WorldSnapshot>().toMatchTypeOf<DevInput<typeof WorldSnapshotDevSchema>>();
    expectTypeOf<PlayerStatsPayload>().toMatchTypeOf<DevInput<typeof PlayerStatsDevSchema>>();
    expectTypeOf<ChatMessagePayload>().toMatchTypeOf<DevInput<typeof ChatMessageDevSchema>>();
    expectTypeOf<SystemNoticePayload>().toMatchTypeOf<DevInput<typeof SystemNoticeDevSchema>>();
    expectTypeOf<KickedPayload>().toMatchTypeOf<DevInput<typeof KickedDevSchema>>();
    expectTypeOf<ErrorPayload>().toMatchTypeOf<DevInput<typeof ErrorDevSchema>>();
    expectTypeOf<TimePongPayload>().toMatchTypeOf<DevInput<typeof TimePongDevSchema>>();
    expectTypeOf<ConnectErrorData>().toMatchTypeOf<DevInput<typeof ConnectErrorDataSchema>>();
    expectTypeOf<AckErr>().toMatchTypeOf<DevInput<typeof AckResultSchema>>();
    expectTypeOf<{ ok: true }>().toMatchTypeOf<DevInput<typeof AckResultSchema>>();
    expectTypeOf<EntitySpawn>().toMatchTypeOf<DevInput<typeof EntitySpawnPublicSchema>>();
    expectTypeOf<WorldSnapshot>().toMatchTypeOf<DevInput<typeof WorldSnapshotStrictSchema>>();
  });

  it('có đúng một schema cho mỗi event S→C', () => {
    expect(Object.keys(S2C_DEV_SCHEMAS).sort()).toEqual(Object.values(S2C).sort());
  });
});

describe('schema DEV (dễ dãi, mục 13)', () => {
  it.each(PROTOCOL_EXAMPLES)('ví dụ của PROTOCOL.md cho %s hợp lệ', (event, json) => {
    expect(S2C_DEV_SCHEMAS[event].safeParse(fromJson(json)).error).toBeUndefined();
  });

  it('giá trị enum mới tới được nhánh mặc định của client', () => {
    expect(ok(KickedDevSchema, { reason: 'SOME_FUTURE_REASON', message: 'x' })).toBe(true);
    expect(ok(ErrorDevSchema, { code: 'SOME_FUTURE_CODE', message: 'x' })).toBe(true);
    expect(ok(SystemNoticeDevSchema, { kind: 'promo', text: 'x' })).toBe(true);
    expect(ok(ChatMessageDevSchema, { channel: 'world', text: 'x', ts: 1 })).toBe(true);
    const enter = fromJson(PROTOCOL_EXAMPLES[1]?.[1] ?? '{}') as Record<string, unknown>;
    expect(ok(MapEnterDevSchema, { ...enter, reason: 'teleport' })).toBe(true);
    expect(ok(EntitySpawnPayloadDevSchema, { tick: 1, entities: [{ ...SPAWN_ENTITY, anim: 12, kind: 'mob' }] })).toBe(
      true,
    );
  });

  it('trường và phần tử tuple thừa được giữ lại (passthrough, rest)', () => {
    const parsed = TimePongDevSchema.parse({ clientTime: 1, serverTime: 2, tick: 3, extra: true });
    expect(parsed).toMatchObject({ extra: true });
    expect(ok(WorldSnapshotDevSchema, [1, 0, [1, 2, 0, 0, 2, 'x'], [[7, 1, 2, 0, 0, 9]], 'tail'])).toBe(true);
  });

  it('thiếu trường bắt buộc hoặc sai kiểu vẫn bị bắt', () => {
    expect(ok(TimePongDevSchema, { clientTime: 1, serverTime: 2 })).toBe(false);
    expect(ok(TimePongDevSchema, { clientTime: Number.POSITIVE_INFINITY, serverTime: 2, tick: 3 })).toBe(false);
    expect(ok(KickedDevSchema, { reason: 'x'.repeat(65), message: '' })).toBe(false);
  });

  it.each(['-1', '1.5', '+3', '1e3', '', '123456789012345678901'])('BigInt chuỗi sai dạng "%s" bị từ chối', (v) => {
    const stats = fromJson(PROTOCOL_EXAMPLES[6]?.[1] ?? '{}') as Record<string, unknown>;
    expect(ok(PlayerStatsDevSchema, { ...stats, gold: v })).toBe(false);
  });
});

describe('schema công khai chặt (D-32)', () => {
  it('entity spawn đúng khoá công khai thì hợp lệ', () => {
    expect(EntitySpawnPublicSchema.safeParse(SPAWN_ENTITY).success).toBe(true);
  });

  it.each(['accountId', 'characterId', 'email'])('thừa khoá riêng tư %s → hỏng chặt, DEV vẫn nhận', (key) => {
    const leaked = { ...SPAWN_ENTITY, [key]: 'secret' };
    expect(ok(EntitySpawnPublicSchema, leaked)).toBe(false);
    expect(ok(EntitySpawnPayloadDevSchema, { tick: 1, entities: [leaked] })).toBe(true);
  });

  it('toạ độ entity số thực, level ngoài 1..100, anim/flags ngoài khoảng → hỏng', () => {
    expect(ok(EntitySpawnPublicSchema, { ...SPAWN_ENTITY, x: 1610.5 })).toBe(false);
    expect(ok(EntitySpawnPublicSchema, { ...SPAWN_ENTITY, level: 0 })).toBe(false);
    expect(ok(EntitySpawnPublicSchema, { ...SPAWN_ENTITY, level: 101 })).toBe(false);
    expect(ok(EntitySpawnPublicSchema, { ...SPAWN_ENTITY, anim: 16 })).toBe(false);
    expect(ok(EntitySpawnPublicSchema, { ...SPAWN_ENTITY, flags: 8 })).toBe(false);
    expect(ok(EntitySpawnPublicSchema, { ...SPAWN_ENTITY, appearance: { ...APPEARANCE, extra: 1 } })).toBe(false);
  });

  it('snapshot đúng bố cục mục 6.1 thì hợp lệ', () => {
    expect(ok(WorldSnapshotStrictSchema, fromJson(PROTOCOL_EXAMPLES[5]?.[1] ?? '[]'))).toBe(true);
    expect(ok(WorldSnapshotStrictSchema, [0, 0, [1.25, 2, 0, 0, 0], []])).toBe(true);
  });

  it('self 3 phần tử hỏng cả hai schema', () => {
    const bad = [1, 0, [1, 2, 3], []];
    expect(ok(WorldSnapshotStrictSchema, bad)).toBe(false);
    expect(ok(WorldSnapshotDevSchema, bad)).toBe(false);
  });

  it('entity x số thực hoặc phần tử thừa → hỏng chặt, DEV vẫn nhận', () => {
    const floatX = [1, 0, [1, 2, 0, 0, 2], [[7, 1610.4, 576, 2, 2]]];
    expect(ok(WorldSnapshotStrictSchema, floatX)).toBe(false);
    expect(ok(WorldSnapshotDevSchema, floatX)).toBe(true);
    expect(ok(WorldSnapshotStrictSchema, [1, 0, [1, 2, 0, 0, 2], [[7, 1, 2, 0, 0, 9]]])).toBe(false);
    expect(ok(WorldSnapshotStrictSchema, [1, 0, [1, 2, 0, 0, 2], [], 'tail'])).toBe(false);
  });
});

describe('ConnectErrorDataSchema và AckResultSchema', () => {
  it('connect_error.data: mã là chuỗi có giới hạn, message và retryAfterMs tuỳ chọn', () => {
    expect(ok(ConnectErrorDataSchema, { code: 'RATE_LIMITED', message: 'x', retryAfterMs: 1200 })).toBe(true);
    expect(ok(ConnectErrorDataSchema, { code: 'SOME_FUTURE_CODE' })).toBe(true);
    expect(ok(ConnectErrorDataSchema, { code: 'RATE_LIMITED', retryAfterMs: -1 })).toBe(false);
    expect(ok(ConnectErrorDataSchema, { message: 'x' })).toBe(false);
    expect(ok(ConnectErrorDataSchema, 'INTERNAL')).toBe(false);
  });

  it('ack ok hoặc lỗi kèm mã', () => {
    expect(ok(AckResultSchema, { ok: true })).toBe(true);
    expect(ok(AckResultSchema, { ok: false, code: 'MAP_MISMATCH' })).toBe(true);
    expect(ok(AckResultSchema, { ok: false, code: 'RATE_LIMITED', retryAfterMs: 500 })).toBe(true);
    expect(ok(AckResultSchema, { ok: false })).toBe(false);
    expect(ok(AckResultSchema, { ok: 'yes' })).toBe(false);
  });
});
