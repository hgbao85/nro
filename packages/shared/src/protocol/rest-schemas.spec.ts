import { describe, expect, expectTypeOf, it } from 'vitest';
import type { z } from 'zod';
import type {
  CreateCharacterRequest,
  DeleteCharacterRequest,
  ForgotPasswordRequest,
  LoginRequest,
  RegisterRequest,
  ResetPasswordRequest,
} from './rest-payloads';
import {
  CHARACTER_NAME_RAW_MAX_LEN,
  CharacterIdParamsSchema,
  CreateCharacterRequestSchema,
  DeleteCharacterRequestSchema,
  DevSetStatsRequestSchema,
  ForgotPasswordRequestSchema,
  LoginRequestSchema,
  RegisterRequestSchema,
  ResetPasswordRequestSchema,
} from './rest-schemas';

const fromJson = (s: string): unknown => JSON.parse(s);
const ok = (schema: z.ZodTypeAny, v: unknown): boolean => schema.safeParse(v).success;

describe('RegisterRequestSchema', () => {
  const valid = {
    username: 'lam_phong01',
    email: 'lam@example.com',
    password: 'mat-khau-dai',
    acceptTerms: true,
    termsVersion: '1',
  };

  it('nhận body hợp lệ, email được trim + lowercase', () => {
    const r = RegisterRequestSchema.parse({ ...valid, email: '  Lam@Example.COM ' });
    expect(r.email).toBe('lam@example.com');
    expect(ok(RegisterRequestSchema, { ...valid, password: 'p'.repeat(128) })).toBe(true);
  });

  it.each<[string, unknown]>([
    ['chữ hoa trong username (không tự đổi)', { ...valid, username: 'LamPhong' }],
    ['username 3 ký tự', { ...valid, username: 'abc' }],
    ['username 21 ký tự', { ...valid, username: 'a'.repeat(21) }],
    ['dấu tiếng Việt trong username', { ...valid, username: 'lâmphong' }],
    ['email sai', { ...valid, email: 'not-an-email' }],
    ['mật khẩu 7 ký tự', { ...valid, password: 'p'.repeat(7) }],
    ['mật khẩu 129 ký tự', { ...valid, password: 'p'.repeat(129) }],
    ['acceptTerms false', { ...valid, acceptTerms: false }],
    ['thiếu acceptTerms', { ...valid, acceptTerms: undefined }],
    ['termsVersion rỗng', { ...valid, termsVersion: '' }],
    ['khoá thừa role', { ...valid, role: 'ADMIN' }],
    ['khoá thừa gold', { ...valid, gold: 999 }],
    [
      'khoá __proto__',
      fromJson(
        '{"username":"lam_phong01","email":"a@b.co","password":"12345678","acceptTerms":true,"termsVersion":"1","__proto__":{"role":"ADMIN"}}',
      ),
    ],
  ])('từ chối %s', (_label, v) => {
    expect(ok(RegisterRequestSchema, v)).toBe(false);
  });
});

describe('LoginRequestSchema', () => {
  it('nhận body hợp lệ, login được trim + lowercase', () => {
    const r = LoginRequestSchema.parse({ login: '  Lam_Phong01 ', password: 'x', rememberMe: true });
    expect(r.login).toBe('lam_phong01');
  });

  it.each<[string, unknown]>([
    ['login rỗng', { login: '   ', password: 'x', rememberMe: false }],
    ['mật khẩu 129 ký tự', { login: 'a', password: 'p'.repeat(129), rememberMe: false }],
    ['rememberMe là chuỗi', { login: 'a', password: 'x', rememberMe: 'true' }],
    ['thiếu rememberMe', { login: 'a', password: 'x' }],
    ['khoá thừa', { login: 'a', password: 'x', rememberMe: false, otp: '1' }],
  ])('từ chối %s', (_label, v) => {
    expect(ok(LoginRequestSchema, v)).toBe(false);
  });
});

describe('quên / đặt lại mật khẩu', () => {
  const token = 'A'.repeat(21) + '-_' + 'z'.repeat(20);

  it('nhận body hợp lệ', () => {
    expect(ForgotPasswordRequestSchema.parse({ email: ' A@B.CO ' })).toEqual({ email: 'a@b.co' });
    expect(ok(ResetPasswordRequestSchema, { token, newPassword: '12345678' })).toBe(true);
  });

  it('từ chối body sai', () => {
    expect(ok(ForgotPasswordRequestSchema, { email: 'x' })).toBe(false);
    expect(ok(ForgotPasswordRequestSchema, { email: 'a@b.co', username: 'x' })).toBe(false);
    expect(ok(ResetPasswordRequestSchema, { token: token.slice(1), newPassword: '12345678' })).toBe(false);
    expect(ok(ResetPasswordRequestSchema, { token: `${token.slice(1)}+`, newPassword: '12345678' })).toBe(false);
    expect(ok(ResetPasswordRequestSchema, { token, newPassword: '1234567' })).toBe(false);
    expect(ok(ResetPasswordRequestSchema, { token, newPassword: '12345678', email: 'a@b.co' })).toBe(false);
  });
});

describe('CreateCharacterRequestSchema', () => {
  const valid = {
    name: 'Lâm_Phong',
    race: 'HUMAN',
    appearance: { gender: 'MALE', hairStyle: 1, hairColor: 2, outfitColor: 0 },
  };

  it('nhận body hợp lệ; tên chỉ kiểm kiểu (luật tên ở toCharacterName)', () => {
    expect(ok(CreateCharacterRequestSchema, valid)).toBe(true);
    expect(ok(CreateCharacterRequestSchema, { ...valid, name: ' x y '.repeat(10) })).toBe(true);
  });

  it('tên thô tối đa 64 code unit trước chuẩn hoá (QA-P0-58); 17–64 vẫn tới toCharacterName', () => {
    expect(CHARACTER_NAME_RAW_MAX_LEN).toBe(64);
    expect(ok(CreateCharacterRequestSchema, { ...valid, name: 'a'.repeat(64) })).toBe(true);
    expect(ok(CreateCharacterRequestSchema, { ...valid, name: 'a'.repeat(65) })).toBe(false);
  });

  it.each<[string, unknown]>([
    ['thiếu gender', { ...valid, appearance: { hairStyle: 1, hairColor: 2, outfitColor: 0 } }],
    ['gender sai', { ...valid, appearance: { ...valid.appearance, gender: 'male' } }],
    ['tộc lạ', { ...valid, race: 'ELF' }],
    ['hairStyle số thực', { ...valid, appearance: { ...valid.appearance, hairStyle: 1.5 } }],
    ['outfitColor ngoài phạm vi', { ...valid, appearance: { ...valid.appearance, outfitColor: 3 } }],
    ['appearance thừa khoá', { ...valid, appearance: { ...valid.appearance, v: 1 } }],
    ['gửi kèm chỉ số', { ...valid, hp: 9999 }],
    ['gửi kèm vị trí', { ...valid, posX: 0, mapId: 'windy_meadow' }],
    ['tên không phải chuỗi', { ...valid, name: 123 }],
  ])('từ chối %s', (_label, v) => {
    expect(ok(CreateCharacterRequestSchema, v)).toBe(false);
  });
});

describe('xoá nhân vật và params', () => {
  it('kiểm confirmName và id', () => {
    expect(ok(DeleteCharacterRequestSchema, { confirmName: 'Lâm_Phong' })).toBe(true);
    expect(ok(DeleteCharacterRequestSchema, { confirmName: 'x'.repeat(257) })).toBe(false);
    expect(ok(DeleteCharacterRequestSchema, { confirmName: 'x', force: true })).toBe(false);
    expect(ok(CharacterIdParamsSchema, { id: '5b0c6f9e-2d7a-4c1e-9f3b-8a2d4e6f1c3b' })).toBe(true);
    expect(ok(CharacterIdParamsSchema, { id: '../etc' })).toBe(false);
  });
});

describe('DevSetStatsRequestSchema', () => {
  it('nhận ít nhất một trường hợp lệ', () => {
    expect(ok(DevSetStatsRequestSchema, { hp: 10 })).toBe(true);
    expect(ok(DevSetStatsRequestSchema, { ki: 0, exp: '100' })).toBe(true);
    expect(ok(DevSetStatsRequestSchema, { exp: '9223372036854775807' })).toBe(true);
  });

  it.each<[string, unknown]>([
    ['body rỗng', {}],
    ['exp vượt bigint', { exp: '9223372036854775808' }],
    ['exp âm', { exp: '-1' }],
    ['exp là số', { exp: 100 }],
    ['exp thập phân', { exp: '1.5' }],
    ['exp không phải số', { exp: 'abc' }],
    ['exp rỗng', { exp: '' }],
    ['hp âm', { hp: -1 }],
    ['hp số thực', { hp: 1.5 }],
    ['hp Infinity (1e309)', fromJson('{"hp":1e309}')],
    ['khoá thừa gold', { hp: 1, gold: '1' }],
  ])('từ chối %s', (_label, v) => {
    expect(ok(DevSetStatsRequestSchema, v)).toBe(false);
  });
});

describe('kiểu suy ra từ schema khớp kiểu body REST', () => {
  it('khớp tuyệt đối', () => {
    expectTypeOf<z.infer<typeof RegisterRequestSchema>>().toEqualTypeOf<RegisterRequest>();
    expectTypeOf<z.infer<typeof LoginRequestSchema>>().toEqualTypeOf<LoginRequest>();
    expectTypeOf<z.infer<typeof ForgotPasswordRequestSchema>>().toEqualTypeOf<ForgotPasswordRequest>();
    expectTypeOf<z.infer<typeof ResetPasswordRequestSchema>>().toEqualTypeOf<ResetPasswordRequest>();
    expectTypeOf<z.infer<typeof CreateCharacterRequestSchema>>().toEqualTypeOf<CreateCharacterRequest>();
    expectTypeOf<z.infer<typeof DeleteCharacterRequestSchema>>().toEqualTypeOf<DeleteCharacterRequest>();
  });
});
