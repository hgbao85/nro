#!/usr/bin/env node
// `node ../../tools/prisma-generate/index.mjs` trong script `db:seed` của @dw/server (QA-P1-17): chạy `prisma generate`
// chỉ khi Prisma Client đã sinh cũ hoặc chưa có. Chi tiết: ./ensure-client.mjs.
// Tuỳ chọn (dùng cho test): --server-dir <thư mục apps/server>.
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { DEFAULT_SERVER_DIR, main } from './ensure-client.mjs';

try {
  const { values } = parseArgs({ options: { 'server-dir': { type: 'string' } }, allowPositionals: false });
  process.exitCode = await main({ serverDir: resolve(values['server-dir'] ?? DEFAULT_SERVER_DIR) });
} catch (error) {
  console.error(`LỖI kiểm Prisma Client: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
