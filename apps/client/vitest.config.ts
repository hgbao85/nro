// Vitest của client: môi trường mặc định `node` (test thuần TS: net/, state/, game/assets/procedural/…); test component
// React tự chọn jsdom bằng docblock `// @vitest-environment jsdom` ở đầu file. Dùng lại alias @dw/shared của Vite.
import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config';

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'node',
      include: ['src/**/*.spec.ts', 'src/**/*.spec.tsx', 'config/**/*.spec.ts'],
      restoreMocks: true,
      testTimeout: 15_000, // lưới an toàn khi nhiều gói chạy song song (`pnpm test:unit`); test nhanh vẫn phải nhanh
      unstubGlobals: true,
    },
  }),
);
