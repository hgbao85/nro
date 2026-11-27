// Chạy một lệnh pnpm con, in thẳng output ra terminal.
// `shell: true` để Windows (PowerShell 5.1, cmd, Git Bash) tìm được pnpm.cmd / pnpm.exe giống macOS/Linux.
// Lệnh là hằng số trong code (không ghép dữ liệu người dùng), nên chạy qua shell là an toàn.
import { spawn } from 'node:child_process';

/**
 * @param {string} command
 * @param {{ cwd: string, env?: Record<string, string | undefined>, spawnImpl?: typeof spawn }} options
 * @returns {Promise<{ code: number, error?: Error }>}
 */
export function runCommand(command, { cwd, env = process.env, spawnImpl = spawn }) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    let child;
    try {
      child = spawnImpl(command, { cwd, env, stdio: 'inherit', shell: true });
    } catch (error) {
      done({ code: 1, error: error instanceof Error ? error : new Error(String(error)) });
      return;
    }
    child.once('error', (error) => done({ code: 1, error }));
    child.once('exit', (code, signal) => done({ code: code ?? (signal ? 1 : 0) }));
  });
}
