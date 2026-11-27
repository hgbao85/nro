import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// ARCHITECTURE.md mục 15.4: proxy /api và /socket.io tới server, alias @dw/shared về source TS.
const apiTarget = `http://localhost:${process.env.PORT ?? 3000}`;

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      // content/ nằm ở packages/shared/content (không nằm trong src/) — phải khớp trước alias gốc
      {
        find: /^@dw\/shared\/content\//,
        replacement: fileURLToPath(new URL('../../packages/shared/content/', import.meta.url)),
      },
      {
        find: /^@dw\/shared$/,
        replacement: fileURLToPath(new URL('../../packages/shared/src/index.ts', import.meta.url)),
      },
    ],
  },
  server: {
    port: Number(process.env.CLIENT_PORT ?? 5173),
    strictPort: true,
    host: '127.0.0.1', // Windows + Node 22: 'localhost' chỉ bind [::1], phá D-06
    proxy: {
      '/api': { target: apiTarget }, // không bật xfwd: GĐ1 không tin X-Forwarded-For (AR-17)
      '/socket.io': { target: apiTarget, ws: true },
    },
  },
});
