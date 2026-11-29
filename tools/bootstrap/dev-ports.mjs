// Cổng server/client mà `pnpm dev` sẽ dùng, để thông báo cuối của bootstrap in đúng (QA-P1-03).
// Cùng thứ tự với server và apps/client/config/dev-server-env.ts: biến của tiến trình (kể cả rỗng) > apps/server/.env
// > mặc định dev; giá trị rỗng nghĩa là mặc định (ARCHITECTURE.md mục 15.1).

export const DEFAULT_SERVER_PORT = 3000;
export const DEFAULT_CLIENT_PORT = 5173;

/**
 * @param {string} name
 * @param {Record<string, string | undefined>} processEnv
 * @param {Map<string, string>} fileVars
 * @param {number} fallback
 * @returns {{ port: number } | { invalid: string }}
 */
function resolvePort(name, processEnv, fileVars, fallback) {
  const raw = Object.hasOwn(processEnv, name) ? processEnv[name] : fileVars.get(name);
  const value = raw?.trim() ?? '';
  if (value === '') return { port: fallback };
  const port = Number(value);
  if (!/^\d+$/.test(value) || port < 1 || port > 65_535) return { invalid: value };
  return { port };
}

/**
 * Dòng hướng dẫn cuối: URL server và client, hoặc cảnh báo khi cổng trong env không hợp lệ.
 * @param {Record<string, string | undefined>} processEnv
 * @param {Map<string, string>} fileVars biến đọc từ apps/server/.env
 * @returns {string[]}
 */
export function describeDevUrls(processEnv, fileVars) {
  const server = resolvePort('PORT', processEnv, fileVars, DEFAULT_SERVER_PORT);
  const client = resolvePort('CLIENT_PORT', processEnv, fileVars, DEFAULT_CLIENT_PORT);
  const lines = [];
  if ('port' in server && 'port' in client) {
    lines.push(
      `Xong. Chạy pnpm dev để bật server (http://localhost:${server.port}) và client (http://localhost:${client.port}).`,
    );
    return lines;
  }
  lines.push('Xong. Chạy pnpm dev để bật server và client.');
  if ('invalid' in server) {
    lines.push(`Cảnh báo: PORT="${server.invalid}" không phải cổng hợp lệ (1–65535); sửa trước khi chạy pnpm dev.`);
  }
  if ('invalid' in client) {
    lines.push(
      `Cảnh báo: CLIENT_PORT="${client.invalid}" không phải cổng hợp lệ (1–65535); sửa trước khi chạy pnpm dev.`,
    );
  }
  return lines;
}
