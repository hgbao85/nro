// Dữ liệu test duy nhất cho mỗi lượt chạy (ROADMAP P1-52: mỗi spec tự tạo tài khoản và tên nhân vật riêng).
// Phần đổi được chỉ gồm chữ số: tên sinh ra không thể vô tình chứa từ cấm (LEGAL.md mục 5) hay khớp tên dành riêng.
import { test } from '@playwright/test';

let counter = 0;

/** 12 chữ số: 7 chữ số cuối của Date.now(), chỉ số worker, bộ đếm trong worker và 2 chữ số ngẫu nhiên. */
export function uniqueDigits(): string {
  counter = (counter + 1) % 100;
  const time = String(Date.now() % 10_000_000).padStart(7, '0');
  const worker = String(test.info().parallelIndex % 10);
  const seq = String(counter).padStart(2, '0');
  const rand = String(Math.floor(Math.random() * 100)).padStart(2, '0');
  return `${time}${worker}${seq}${rand}`;
}

export interface TestAccount {
  username: string;
  email: string;
  password: string;
}

/** Username 4–20 ký tự `[a-z0-9_]`, email miền `.test`, mật khẩu 8–128 ký tự (MASTER_SPEC Phần 3). */
export function newAccount(): TestAccount {
  const digits = uniqueDigits();
  return {
    username: `e2e_${digits}`,
    email: `e2e.${digits}@example.test`,
    password: `Pw-${digits}-ok`,
  };
}

/**
 * Tên nhân vật 3–16 ký tự (D-15): tiền tố chữ (≤ 4 ký tự, chỉ dùng tiền tố cố định trong spec) + 12 chữ số.
 * Viết hoa chữ đầu để kiểm trùng tên không phân biệt hoa thường bằng `toLowerCase()`.
 */
export function characterName(prefix: string): string {
  if (!/^[A-Za-z]{1,4}$/.test(prefix)) throw new Error(`Tiền tố tên nhân vật không hợp lệ: ${prefix}`);
  return `${prefix}${uniqueDigits()}`;
}
