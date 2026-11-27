import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Unit test cho script trong tools/ (bootstrap, copyright-scan). Chạy từ `pnpm test:unit` ở gốc.
export default defineConfig({
  root: fileURLToPath(new URL('..', import.meta.url)),
  test: {
    include: ['tools/**/*.spec.mjs'],
    environment: 'node',
    passWithNoTests: true,
  },
});
