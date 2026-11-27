// Zod schema cho payload socket C→S và handshake (PROTOCOL.md mục 2.1, 3.4, 5.3–5.6).
// Luật: object luôn .strict(); số luôn .int()/.finite() kèm min/max; chuỗi luôn có giới hạn độ dài; không z.any().
import { z } from 'zod';
import { BUTTONS_MAX, CHAT_RAW_MAX_LEN, INPUT_SEQ_MAX } from '../constants';
import { GENDERS, HAIR_COLOR_COUNT, HAIR_STYLE_COUNT, OUTFIT_COLOR_COUNT, RACE_IDS } from '../race/appearance-options';
import type { C2SEventName, ClientToServerEvents } from './events';

const MAP_ID_MAX_LEN = 32;
const INSTANCE_ID_MAX_LEN = 37; // mapId ≤ 32 + ':' + instanceNo ≤ 4 chữ số
const MAP_ID_REGEX = /^[a-z0-9_]{1,32}$/;
const INSTANCE_ID_REGEX = /^[a-z0-9_]{1,32}:[1-9]\d{0,3}$/;
const CLIENT_VERSION_REGEX = /^\d{1,3}\.\d{1,3}\.\d{1,4}(-[0-9A-Za-z.]{1,20})?$/;

// ---- Handshake: kiểm theo từng phần để trả đúng mã lỗi (mục 2.2) ----
// Không .strict(): schema này chỉ đọc 2 trường phiên bản trong object `auth` có thêm token, characterId;
// zod bỏ mọi khoá lạ và trả object mới, server chỉ dùng kết quả đã parse.
export const HandshakeVersionSchema = z.object({
  protocolVersion: z.number().int().min(1).max(65535),
  clientVersion: z.string().max(32).regex(CLIENT_VERSION_REGEX),
});
export const HandshakeTokenSchema = z.string().min(16).max(1024);
export const HandshakeCharacterSchema = z.string().uuid();

// ---- Kiểu cơ bản dùng chung với REST ----
export const RaceSchema = z.enum(RACE_IDS);
export const GenderSchema = z.enum(GENDERS);
export const AppearanceSchema = z
  .object({
    gender: GenderSchema, // bắt buộc, thiếu hoặc sai → VALIDATION_FAILED (D-40)
    hairStyle: z
      .number()
      .int()
      .min(0)
      .max(HAIR_STYLE_COUNT - 1),
    hairColor: z
      .number()
      .int()
      .min(0)
      .max(HAIR_COLOR_COUNT - 1),
    outfitColor: z
      .number()
      .int()
      .min(0)
      .max(OUTFIT_COLOR_COUNT - 1),
  })
  .strict();
/** Cột JSON `characters.appearance` trong DB: dạng wire + `v: 1` (DATABASE.md mục 4.2). */
export const StoredAppearanceSchema = AppearanceSchema.extend({ v: z.literal(1) }).strict();

// ---- C→S ----
export const MoveInputSchema = z.tuple([
  z.number().int().min(1).max(INPUT_SEQ_MAX), // seq uint32 ≥ 1
  z.number().int().min(0).max(BUTTONS_MAX), // bitmask 0..127
]); // zod 3 từ chối phần tử thừa: [seq, buttons, x] → INVALID_PAYLOAD

export const MapReadyPayloadSchema = z
  .object({
    mapId: z.string().max(MAP_ID_MAX_LEN).regex(MAP_ID_REGEX),
    instanceId: z.string().max(INSTANCE_ID_MAX_LEN).regex(INSTANCE_ID_REGEX),
  })
  .strict();

export const ChatSendPayloadSchema = z
  .object({
    channel: z.literal('map'), // GĐ6 mở rộng: 'world' | 'private' | 'party' | 'guild'
    text: z.string().max(CHAT_RAW_MAX_LEN), // giới hạn thô; độ dài thật kiểm sau chuẩn hoá (chat-text.ts)
  })
  .strict();

export const TimePingPayloadSchema = z
  .object({
    clientTime: z.number().finite().min(0).max(Number.MAX_SAFE_INTEGER),
  })
  .strict();

type C2SPayload<K extends C2SEventName> = Parameters<ClientToServerEvents[K]>[0];

/** Schema của tham số đầu tiên từng event C→S, dùng ở middleware `socket.use()` bước 4 (mục 3.4). */
export const C2S_PAYLOAD_SCHEMAS: { readonly [K in C2SEventName]: z.ZodType<C2SPayload<K>> } = {
  'move:input': MoveInputSchema,
  'map:ready': MapReadyPayloadSchema,
  'chat:send': ChatSendPayloadSchema,
  'time:ping': TimePingPayloadSchema,
};
