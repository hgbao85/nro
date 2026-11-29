// Lỗi Prisma P2002 (vi phạm unique index) khi đăng ký song song → 409 USERNAME_TAKEN / EMAIL_TAKEN
// (DATABASE.md mục 4.1: mười request song song cùng email chỉ tạo được 1 dòng).
import { Prisma } from '@prisma/client';

/** Trường/constraint bị trùng của lỗi P2002 (chuỗi, có thể rỗng); không phải P2002 → null. */
export function uniqueViolationTarget(err: unknown): string | null {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== 'P2002') return null;
  const target: unknown = err.meta?.target;
  if (Array.isArray(target)) return target.map((t) => String(t)).join(',');
  return typeof target === 'string' ? target : '';
}

/** P2002 trên `accounts.email` hoặc `accounts.username_normalized` → mã 409 tương ứng; lỗi khác → null. */
export function accountTakenCode(err: unknown): 'USERNAME_TAKEN' | 'EMAIL_TAKEN' | null {
  const target = uniqueViolationTarget(err);
  if (target === null) return null;
  const lower = target.toLowerCase();
  if (lower.includes('email')) return 'EMAIL_TAKEN';
  if (lower.includes('username')) return 'USERNAME_TAKEN';
  return null;
}
