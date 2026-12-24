// Bước đầu của `pnpm db:seed` (script `db:seed` của @dw/server; `pnpm bootstrap` bước 5 gọi lại script này): chỉ chạy
// `prisma generate` khi Prisma Client đã sinh cũ hoặc chưa có (QA-P1-17, ./client-state.mjs). Client đã khớp thì bỏ qua,
// nên `pnpm db:seed` chạy được khi `pnpm dev` đang chạy, như `pnpm seed:bots` (A-384). Phải generate mà file engine bị
// server đang chạy giữ (EPERM/EBUSY) thì in hướng dẫn dừng `pnpm dev` rồi chạy lại, mã thoát khác 0.
// Mã thoát: 0 = client đã khớp hoặc generate xong; khác 0 = generate lỗi (mã của Prisma) hoặc thiếu Prisma (1).
// Chỉ in đường dẫn, phiên bản và lý do; không đọc hay in biến môi trường.
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectClientFacts, decideGenerate } from './client-state.mjs';
import { ENGINE_LOCK_MESSAGE, isEngineLockError, runPrismaGenerate } from './run-generate.mjs';

export const DEFAULT_SERVER_DIR = resolve(fileURLToPath(new URL('../../apps/server', import.meta.url)));

/**
 * @param {{
 *   serverDir?: string,
 *   log?: (line: string) => void,
 *   logError?: (line: string) => void,
 *   collect?: typeof collectClientFacts,
 *   generate?: (options: { cliEntry: string, cwd: string }) => Promise<{ code: number, output: string, error?: Error }>,
 * }} [deps]
 * @returns {Promise<number>}
 */
export async function main(deps = {}) {
  const serverDir = deps.serverDir ?? DEFAULT_SERVER_DIR;
  const log = deps.log ?? ((line) => console.log(line));
  const logError = deps.logError ?? ((line) => console.error(line));
  const collect = deps.collect ?? collectClientFacts;
  const generate = deps.generate ?? runPrismaGenerate;

  const facts = collect(serverDir);
  const decision = decideGenerate(facts);
  if (!decision.generate) {
    log(`Prisma Client đã khớp prisma/schema.prisma và prisma ${facts.installedCliVersion}: bỏ qua prisma generate.`);
    return 0;
  }
  log(`Chạy prisma generate vì ${decision.reasons.join('; ')}.`);
  if (facts.cliEntry === null) {
    logError('LỖI: không tìm thấy prisma CLI từ apps/server. Chạy pnpm install rồi chạy lại lệnh này.');
    return 1;
  }
  const result = await generate({ cliEntry: facts.cliEntry, cwd: serverDir });
  if (result.error) {
    logError(`LỖI: không chạy được prisma generate (${result.error.message}).`);
    return 1;
  }
  if (result.code === 0) return 0;
  if (isEngineLockError(result.output)) {
    for (const line of ENGINE_LOCK_MESSAGE) logError(line);
  } else {
    logError(`LỖI: prisma generate thất bại (mã thoát ${result.code}). Xem lỗi của Prisma phía trên.`);
  }
  return result.code;
}
