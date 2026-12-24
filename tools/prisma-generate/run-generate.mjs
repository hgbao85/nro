// Chạy `prisma generate` của CLI `prisma` đang cài (gọi thẳng bằng node, không qua shell: chạy như nhau trên PowerShell,
// cmd và Git Bash), in nguyên output của Prisma ra terminal, đồng thời giữ phần đuôi output để nhận ra lỗi khoá file
// engine (QA-P1-17): trên Windows, server đang chạy (`pnpm dev`, `node dist/main.js`) đã nạp file engine của Prisma, nên
// Prisma không đổi tên được bản mới chép (`EPERM: operation not permitted, rename '…query_engine-windows.dll.node.tmp…'`).
import { spawn } from 'node:child_process';

const TAIL_LIMIT = 64 * 1024;
const ANSI_ESCAPE = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');
const LOCK_CODE = /EPERM|EBUSY/;
const ENGINE_FILE = /query[_-]engine|\.(dll|so|dylib)\.node/i;

export const ENGINE_LOCK_MESSAGE = [
  'LỖI: prisma generate không ghi được file engine của Prisma (EPERM/EBUSY).',
  'Nguyên nhân: server đang chạy (pnpm dev hoặc node dist/main.js) giữ file engine của Prisma.',
  'Cách sửa: dừng pnpm dev (Ctrl+C) rồi chạy lại lệnh vừa chạy (pnpm db:seed hoặc pnpm bootstrap).',
];

/**
 * Output của Prisma có dòng báo EPERM/EBUSY trên file engine không.
 * @param {string} output
 */
export function isEngineLockError(output) {
  return output
    .replace(ANSI_ESCAPE, '')
    .split(/\r?\n/)
    .some((line) => LOCK_CODE.test(line) && ENGINE_FILE.test(line));
}

/**
 * @param {{
 *   cliEntry: string,
 *   cwd: string,
 *   env?: Record<string, string | undefined>,
 *   spawnImpl?: typeof spawn,
 *   stdout?: { write: (chunk: Buffer) => unknown },
 *   stderr?: { write: (chunk: Buffer) => unknown },
 * }} options
 * @returns {Promise<{ code: number, output: string, error?: Error }>}
 */
export function runPrismaGenerate({
  cliEntry,
  cwd,
  env = process.env,
  spawnImpl = spawn,
  stdout = process.stdout,
  stderr = process.stderr,
}) {
  return new Promise((resolve) => {
    let tail = '';
    let settled = false;
    const keep = (chunk) => {
      tail = (tail + chunk.toString('utf8')).slice(-TAIL_LIMIT);
    };
    const done = (result) => {
      if (settled) return;
      settled = true;
      resolve({ ...result, output: tail });
    };
    let child;
    try {
      child = spawnImpl(process.execPath, [cliEntry, 'generate'], { cwd, env, stdio: ['inherit', 'pipe', 'pipe'] });
    } catch (error) {
      done({ code: 1, error: error instanceof Error ? error : new Error(String(error)) });
      return;
    }
    child.stdout?.on('data', (chunk) => {
      stdout.write(chunk);
      keep(chunk);
    });
    child.stderr?.on('data', (chunk) => {
      stderr.write(chunk);
      keep(chunk);
    });
    child.once('error', (error) => done({ code: 1, error }));
    child.once('close', (code, signal) => done({ code: code ?? (signal ? 1 : 0) }));
  });
}
