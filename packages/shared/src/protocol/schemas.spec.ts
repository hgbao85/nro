import { describe, expect, expectTypeOf, it } from 'vitest';
import type { z } from 'zod';
import { BUTTONS_MAX } from '../constants/game';
import { CHAT_RAW_MAX_LEN, INPUT_SEQ_MAX } from '../constants/net';
import { C2S } from './events';
import type { Appearance, ChatSendPayload, MapReadyPayload, MoveInput, TimePingPayload } from './payloads';
import {
  AppearanceSchema,
  C2S_PAYLOAD_SCHEMAS,
  ChatSendPayloadSchema,
  HandshakeCharacterSchema,
  HandshakeTokenSchema,
  HandshakeVersionSchema,
  MapReadyPayloadSchema,
  MoveInputSchema,
  StoredAppearanceSchema,
  TimePingPayloadSchema,
} from './schemas';

/** JSON.parse tạo khoá riêng `__proto__` như payload thật trên dây (object literal thì không). */
const fromJson = (s: string): unknown => JSON.parse(s);
const ok = (schema: z.ZodTypeAny, v: unknown): boolean => schema.safeParse(v).success;

describe('MoveInputSchema', () => {
  it('nhận tuple [seq, buttons] hợp lệ', () => {
    expect(MoveInputSchema.safeParse(fromJson('[1532, 6]'))).toEqual({ success: true, data: [1532, 6] });
    expect(ok(MoveInputSchema, [1, 0])).toBe(true);
    expect(ok(MoveInputSchema, [INPUT_SEQ_MAX, BUTTONS_MAX])).toBe(true);
  });

  it.each<[string, unknown]>([
    ['seq = 0', [0, 0]],
    ['seq âm', [-1, 0]],
    ['seq số thực', [1.5, 0]],
    ['seq > uint32', [INPUT_SEQ_MAX + 1, 0]],
    ['seq là chuỗi', ['1', 0]],
    ['seq Infinity (1e309)', fromJson('[1e309, 0]')],
    ['seq NaN', [Number.NaN, 0]],
    ['buttons > 127', [1, BUTTONS_MAX + 1]],
    ['buttons âm', [1, -1]],
    ['buttons số thực', [1, 0.5]],
    ['buttons Infinity', fromJson('[1, 1e309]')],
    ['tuple kèm toạ độ', [1, 0, 100, 200]],
    ['thiếu phần tử', [1]],
    ['object thay cho tuple', { seq: 1, buttons: 0 }],
    ['null', null],
  ])('từ chối %s', (_label, v) => {
    expect(ok(MoveInputSchema, v)).toBe(false);
  });
});

describe('MapReadyPayloadSchema', () => {
  const valid = { mapId: 'dawn_village', instanceId: 'dawn_village:1' };

  it('nhận payload hợp lệ', () => {
    expect(MapReadyPayloadSchema.parse(valid)).toEqual(valid);
    expect(ok(MapReadyPayloadSchema, { mapId: 'windy_meadow', instanceId: 'windy_meadow:9999' })).toBe(true);
  });

  it.each<[string, unknown]>([
    ['khoá thừa x', { ...valid, x: 10 }],
    ['khoá __proto__', fromJson('{"mapId":"dawn_village","instanceId":"dawn_village:1","__proto__":{"x":1}}')],
    ['khoá constructor', fromJson('{"mapId":"dawn_village","instanceId":"dawn_village:1","constructor":1}')],
    ['mapId chữ hoa', { ...valid, mapId: 'Dawn_Village' }],
    ['mapId quá 32 ký tự', { ...valid, mapId: 'a'.repeat(33) }],
    ['instanceNo = 0', { ...valid, instanceId: 'dawn_village:0' }],
    ['instanceNo 5 chữ số', { ...valid, instanceId: 'dawn_village:10000' }],
    ['instanceId thiếu số khu', { ...valid, instanceId: 'dawn_village' }],
    ['mapId là số', { ...valid, mapId: 1 }],
    ['thiếu instanceId', { mapId: 'dawn_village' }],
  ])('từ chối %s', (_label, v) => {
    expect(ok(MapReadyPayloadSchema, v)).toBe(false);
  });
});

describe('ChatSendPayloadSchema', () => {
  it('nhận tin hợp lệ, giới hạn thô 400 code unit', () => {
    expect(ok(ChatSendPayloadSchema, { channel: 'map', text: 'Chào cả làng!' })).toBe(true);
    expect(ok(ChatSendPayloadSchema, { channel: 'map', text: 'a'.repeat(CHAT_RAW_MAX_LEN) })).toBe(true);
    expect(ok(ChatSendPayloadSchema, { channel: 'map', text: '' })).toBe(true); // rỗng do chuẩn hoá xử lý (CHAT_EMPTY)
  });

  it.each<[string, unknown]>([
    ['text quá 400', { channel: 'map', text: 'a'.repeat(CHAT_RAW_MAX_LEN + 1) }],
    ['kênh world (GĐ6)', { channel: 'world', text: 'hi' }],
    ['text là số', { channel: 'map', text: 42 }],
    ['khoá thừa from', { channel: 'map', text: 'hi', from: { eid: 1 } }],
    ['khoá __proto__', fromJson('{"channel":"map","text":"hi","__proto__":{"admin":true}}')],
    ['thiếu channel', { text: 'hi' }],
  ])('từ chối %s', (_label, v) => {
    expect(ok(ChatSendPayloadSchema, v)).toBe(false);
  });
});

describe('TimePingPayloadSchema', () => {
  it('nhận clientTime số thực không âm', () => {
    expect(ok(TimePingPayloadSchema, { clientTime: 183245.7 })).toBe(true);
    expect(ok(TimePingPayloadSchema, { clientTime: 0 })).toBe(true);
    expect(ok(TimePingPayloadSchema, { clientTime: Number.MAX_SAFE_INTEGER })).toBe(true);
  });

  it.each<[string, unknown]>([
    ['số âm', { clientTime: -1 }],
    ['Infinity (1e309)', fromJson('{"clientTime":1e309}')],
    ['NaN', { clientTime: Number.NaN }],
    ['vượt MAX_SAFE_INTEGER', { clientTime: Number.MAX_SAFE_INTEGER * 2 }],
    ['chuỗi', { clientTime: '1' }],
    ['khoá thừa serverTime', { clientTime: 1, serverTime: 2 }],
    ['khoá constructor', fromJson('{"clientTime":1,"constructor":{}}')],
  ])('từ chối %s', (_label, v) => {
    expect(ok(TimePingPayloadSchema, v)).toBe(false);
  });
});

describe('Handshake', () => {
  it('kiểm phiên bản trên object auth đầy đủ, trả object chỉ gồm 2 trường', () => {
    const auth = { token: 't'.repeat(40), characterId: 'x', protocolVersion: 1, clientVersion: '0.1.0' };
    expect(HandshakeVersionSchema.parse(auth)).toEqual({ protocolVersion: 1, clientVersion: '0.1.0' });
    expect(ok(HandshakeVersionSchema, { protocolVersion: 1, clientVersion: '1.2.3-beta.1' })).toBe(true);
  });

  it.each<[string, unknown]>([
    ['protocolVersion 0', { protocolVersion: 0, clientVersion: '0.1.0' }],
    ['protocolVersion thực', { protocolVersion: 1.5, clientVersion: '0.1.0' }],
    ['protocolVersion Infinity', fromJson('{"protocolVersion":1e309,"clientVersion":"0.1.0"}')],
    ['clientVersion không phải semver', { protocolVersion: 1, clientVersion: 'abc' }],
    ['clientVersion quá dài', { protocolVersion: 1, clientVersion: `1.2.3-${'a'.repeat(30)}` }],
  ])('từ chối phiên bản: %s', (_label, v) => {
    expect(ok(HandshakeVersionSchema, v)).toBe(false);
  });

  it('kiểm token và characterId', () => {
    expect(ok(HandshakeTokenSchema, 'a'.repeat(16))).toBe(true);
    expect(ok(HandshakeTokenSchema, 'a'.repeat(15))).toBe(false);
    expect(ok(HandshakeTokenSchema, 'a'.repeat(1025))).toBe(false);
    expect(ok(HandshakeCharacterSchema, '5b0c6f9e-2d7a-4c1e-9f3b-8a2d4e6f1c3b')).toBe(true);
    expect(ok(HandshakeCharacterSchema, 'not-a-uuid')).toBe(false);
  });
});

describe('AppearanceSchema', () => {
  const valid = { gender: 'FEMALE', hairStyle: 3, hairColor: 3, outfitColor: 2 };

  it('nhận ngoại hình hợp lệ và dạng lưu DB có v: 1', () => {
    expect(ok(AppearanceSchema, valid)).toBe(true);
    expect(ok(StoredAppearanceSchema, { v: 1, ...valid })).toBe(true);
  });

  it.each<[string, unknown]>([
    ['thiếu gender', { hairStyle: 0, hairColor: 0, outfitColor: 0 }],
    ['gender lạ', { ...valid, gender: 'OTHER' }],
    ['hairStyle 4', { ...valid, hairStyle: 4 }],
    ['hairColor âm', { ...valid, hairColor: -1 }],
    ['outfitColor 3', { ...valid, outfitColor: 3 }],
    ['hairStyle số thực', { ...valid, hairStyle: 1.5 }],
    ['khoá thừa skinTone', { ...valid, skinTone: 1 }],
  ])('từ chối %s', (_label, v) => {
    expect(ok(AppearanceSchema, v)).toBe(false);
  });

  it('dạng lưu DB từ chối v khác 1', () => {
    expect(ok(StoredAppearanceSchema, { v: 2, ...valid })).toBe(false);
    expect(ok(StoredAppearanceSchema, valid)).toBe(false);
  });
});

describe('C2S_PAYLOAD_SCHEMAS', () => {
  it('có đúng một schema cho mỗi event C→S', () => {
    expect(Object.keys(C2S_PAYLOAD_SCHEMAS).sort()).toEqual(Object.values(C2S).sort());
  });
});

describe('kiểu suy ra từ schema khớp kiểu payload', () => {
  it('khớp tuyệt đối', () => {
    expectTypeOf<z.infer<typeof MoveInputSchema>>().toEqualTypeOf<MoveInput>();
    expectTypeOf<z.infer<typeof MapReadyPayloadSchema>>().toEqualTypeOf<MapReadyPayload>();
    expectTypeOf<z.infer<typeof ChatSendPayloadSchema>>().toEqualTypeOf<ChatSendPayload>();
    expectTypeOf<z.infer<typeof TimePingPayloadSchema>>().toEqualTypeOf<TimePingPayload>();
    expectTypeOf<z.infer<typeof AppearanceSchema>>().toEqualTypeOf<Appearance>();
  });
});
