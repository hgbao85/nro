import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { readClientVersion } from './config/app-version';
import { readServerEnvFile, resolveDevServerPorts } from './config/dev-server-env';

// ARCHITECTURE.md mục 15.4: proxy /api và /socket.io tới server, alias @dw/shared về source TS.
// PORT và CLIENT_PORT đọc như server: env của tiến trình > apps/server/.env > mặc định dev (mục 15.1).
// VITE_APP_VERSION (biến công khai duy nhất của client) = version của package.json này.
const ports = resolveDevServerPorts(
  process.env,
  readServerEnvFile(fileURLToPath(new URL('../server/.env', import.meta.url))),
);
const apiTarget = `http://localhost:${ports.serverPort}`;
const appVersion = readClientVersion(fileURLToPath(new URL('./package.json', import.meta.url)));

export default defineConfig({
  plugins: [react()],
  define: {
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(appVersion),
  },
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
    port: ports.clientPort,
    strictPort: true,
    host: '127.0.0.1', // Windows + Node 22: 'localhost' chỉ bind [::1], phá D-06
    proxy: {
      '/api': { target: apiTarget }, // không bật xfwd: GĐ1 không tin X-Forwarded-For (AR-17)
      '/socket.io': { target: apiTarget, ws: true },
    },
  },
});
