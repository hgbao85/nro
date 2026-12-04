// Tài khoản `admin` (role ADMIN) cho dev (DATABASE.md mục 11.3, AR-19): mật khẩu từ env SEED_ADMIN_PASSWORD,
// không có mặc định trong code. Thiếu env → bỏ qua kèm cảnh báo; NODE_ENV=production → không tạo;
// chạy lại → chỉ cập nhật hash khi mật khẩu trong env đã đổi.
import { PASSWORD_MAX_LEN, PASSWORD_MIN_LEN } from '@dw/shared';
import type { PrismaClient } from '@prisma/client';
import { hashPassword, verifyPassword } from '../../src/modules/auth/password-hasher';
import { TERMS_VERSION } from './terms.seed';

export const ADMIN_USERNAME = 'admin';
export const ADMIN_EMAIL = 'admin@dragonworld.local';

export type AdminSeedResult =
  'created' | 'updated' | 'unchanged' | 'skipped_production' | 'skipped_no_password' | 'skipped_invalid_password';

export interface AdminSeedOptions {
  nodeEnv: 'development' | 'test' | 'production';
  password: string | undefined;
}

export async function seedAdmin(
  prisma: Pick<PrismaClient, 'account'>,
  options: AdminSeedOptions,
): Promise<AdminSeedResult> {
  if (options.nodeEnv === 'production') return 'skipped_production';
  const password = options.password;
  if (password === undefined || password.length === 0) return 'skipped_no_password';
  if (password.length < PASSWORD_MIN_LEN || password.length > PASSWORD_MAX_LEN) return 'skipped_invalid_password';

  const existing = await prisma.account.findUnique({
    where: { usernameNormalized: ADMIN_USERNAME },
    select: { id: true, passwordHash: true },
  });
  if (existing === null) {
    await prisma.account.create({
      data: {
        username: ADMIN_USERNAME,
        usernameNormalized: ADMIN_USERNAME,
        email: ADMIN_EMAIL,
        passwordHash: await hashPassword(password),
        role: 'ADMIN',
        termsVersion: TERMS_VERSION,
        termsAcceptedAt: new Date(),
      },
    });
    return 'created';
  }
  if (await verifyPassword(existing.passwordHash, password)) return 'unchanged';
  await prisma.account.update({
    where: { id: existing.id },
    data: { passwordHash: await hashPassword(password), role: 'ADMIN', passwordChangedAt: new Date() },
  });
  return 'updated';
}

export const ADMIN_SEED_MESSAGES: Readonly<Record<AdminSeedResult, string>> = {
  created: 'Đã tạo tài khoản admin.',
  updated: 'Đã cập nhật mật khẩu tài khoản admin theo SEED_ADMIN_PASSWORD.',
  unchanged: 'Tài khoản admin đã có, không đổi.',
  skipped_production: 'NODE_ENV=production: không tạo tài khoản admin.',
  // Đúng cả khi apps/server/.env đã có sẵn (QA-P1-06): bootstrap điền khoá SEED_* đang trống hoặc thiếu.
  skipped_no_password:
    'Cảnh báo: thiếu SEED_ADMIN_PASSWORD (chưa đặt hoặc để trống), bỏ qua tài khoản admin. Cách sửa: chạy ' +
    'pnpm bootstrap (điền mật khẩu ngẫu nhiên cho SEED_ADMIN_PASSWORD, SEED_BOT_PASSWORD đang trống hoặc thiếu ' +
    'trong apps/server/.env, không đổi giá trị đã có), hoặc tự đặt SEED_ADMIN_PASSWORD dài ' +
    `${PASSWORD_MIN_LEN}–${PASSWORD_MAX_LEN} ký tự trong apps/server/.env hay biến môi trường rồi chạy pnpm db:seed.`,
  skipped_invalid_password: `Cảnh báo: SEED_ADMIN_PASSWORD phải dài ${PASSWORD_MIN_LEN}–${PASSWORD_MAX_LEN} ký tự, bỏ qua tài khoản admin.`,
};
