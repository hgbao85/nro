// Zod schema cho body/params REST GĐ1 (PROTOCOL.md mục 10). Mọi object .strict(): thừa trường → 400 VALIDATION_FAILED.
import { z } from 'zod';
import { EMAIL_MAX_LEN, PASSWORD_MAX_LEN, PASSWORD_MIN_LEN, USERNAME_MAX_LEN, USERNAME_REGEX } from '../constants/auth';
import { AppearanceSchema, RaceSchema } from './schemas';

export const TERMS_VERSION_MAX_LEN = 32;
export const RESET_TOKEN_REGEX = /^[A-Za-z0-9_-]{43}$/; // 32 byte base64url không padding
export const CHARACTER_NAME_RAW_MAX_LEN = 64; // giới hạn thô của name trước chuẩn hoá (PROTOCOL.md mục 3.4, 10.5)
export const CONFIRM_NAME_RAW_MAX_LEN = 256; // giới hạn thô; so khớp thật sau NFC + trim (DATABASE.md mục 11.5)
const INT32_MAX = 2_147_483_647;
const PG_BIGINT_MAX = 9_223_372_036_854_775_807n;

const EmailSchema = z.string().trim().toLowerCase().email().max(EMAIL_MAX_LEN);
const NewPasswordSchema = z.string().min(PASSWORD_MIN_LEN).max(PASSWORD_MAX_LEN); // chặn > 128 trước khi hash

// ---- Auth ----
export const RegisterRequestSchema = z
  .object({
    // 4–20 ký tự [a-z0-9_], luôn chữ thường: chữ hoa → VALIDATION_FAILED, server không tự đổi (A-127)
    username: z.string().max(USERNAME_MAX_LEN).regex(USERNAME_REGEX),
    email: EmailSchema,
    password: NewPasswordSchema,
    acceptTerms: z.literal(true), // lỗi ở trường này → TERMS_NOT_ACCEPTED (mục 10.2)
    termsVersion: z.string().min(1).max(TERMS_VERSION_MAX_LEN),
  })
  .strict();

export const LoginRequestSchema = z
  .object({
    login: z.string().trim().toLowerCase().min(1).max(EMAIL_MAX_LEN), // username hoặc email; tra bằng dạng trim + lowercase (A-127)
    password: z.string().min(1).max(PASSWORD_MAX_LEN), // sai độ dài vẫn là INVALID_CREDENTIALS ở server, chỉ chặn > 128
    rememberMe: z.boolean(),
  })
  .strict();

export const ForgotPasswordRequestSchema = z.object({ email: EmailSchema }).strict();

export const ResetPasswordRequestSchema = z
  .object({
    token: z.string().length(43).regex(RESET_TOKEN_REGEX),
    newPassword: NewPasswordSchema,
  })
  .strict();

// ---- Nhân vật ----
export const CreateCharacterRequestSchema = z
  .object({
    // Chặn thô trước chuẩn hoá (mọi chuỗi client gửi lên có .max(), PROTOCOL.md mục 3.4, QA-P0-58): > 64 code unit
    // → VALIDATION_FAILED. NFC + trim, độ dài 3–16, bộ chữ, tên cấm ở toCharacterName → NAME_INVALID / NAME_RESERVED
    // (DATABASE.md mục 11.5).
    name: z.string().max(CHARACTER_NAME_RAW_MAX_LEN),
    race: RaceSchema,
    appearance: AppearanceSchema,
  })
  .strict();

export const DeleteCharacterRequestSchema = z
  .object({ confirmName: z.string().max(CONFIRM_NAME_RAW_MAX_LEN) })
  .strict();

export const CharacterIdParamsSchema = z.object({ id: z.string().uuid() }).strict();

// ---- Công cụ dev (D-16) ----
const DEV_EXP_PATTERN = /^\d{1,19}$/;

export const DevSetStatsRequestSchema = z
  .object({
    hp: z.number().int().min(0).max(INT32_MAX).optional(), // kẹp về [0, hpMax] ở server
    ki: z.number().int().min(0).max(INT32_MAX).optional(), // kẹp về [0, kiMax] ở server
    exp: z
      .string()
      .regex(DEV_EXP_PATTERN)
      // zod 3 vẫn chạy refine khi regex đã sai: kiểm lại dạng trước BigInt() để '1.5'/'abc' thành 400, không ném lỗi
      .refine((s) => DEV_EXP_PATTERN.test(s) && BigInt(s) <= PG_BIGINT_MAX, 'exp vượt bigint')
      .optional(), // BigInt ≥ 0; cấp tính lại theo bảng EXP (D-37)
  })
  .strict()
  .refine((v) => v.hp !== undefined || v.ki !== undefined || v.exp !== undefined, 'Cần ít nhất một trường');
