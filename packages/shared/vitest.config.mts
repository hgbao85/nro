import { defineConfig } from 'vitest/config';

// Unit test của @dw/shared. Coverage chỉ đo physics/** (ngưỡng ≥ 90% dòng, P1-10).
export default defineConfig({
  test: {
    include: ['src/**/*.spec.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: ['src/physics/**/*.ts'],
      exclude: ['src/physics/**/*.spec.ts'],
      reporter: ['text-summary'],
      thresholds: { lines: 90 },
    },
  },
});
