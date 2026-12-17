import { defineConfig } from 'vitest/config';

// Unit test của @dw/load-bot: chỉ phần lõi thuần (tham số, env, dải, RNG, hành vi, thống kê, phán định, báo cáo).
// Không cần Docker, server hay trình duyệt (NT1-05); lượt tải thật chạy tay bằng `pnpm bots`.
export default defineConfig({
  test: {
    include: ['src/**/*.spec.ts'],
    environment: 'node',
  },
});
