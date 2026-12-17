// Chốt 15 s cho tắt server êm (ARCHITECTURE.md mục 8.6 bước 7, AR-26; A-298): lần đầu nhận một tín hiệu tắt, hẹn
// `process.exit(1)` sau SHUTDOWN_TIMEOUT_MS kèm log `shutdown.timeout`. Tắt êm xong trước đó thì Nest gọi
// `process.exit(0)` (enableShutdownHooks với useProcessExit) nên hẹn giờ không bao giờ chạy. Hẹn giờ không `unref`: nếu
// vì lý do nào đó tiến trình còn sống sau 15 s thì vẫn bị dừng. Chỉ gọi từ main.ts (test dùng `app.close()`).
// `armShutdownExitCode` (D-52): Nest luôn gọi `process.exit(0)` khi tắt êm xong; lúc tiến trình thoát, nếu bước lưu còn
// bản chưa lưu được thì đổi mã 0 thành 1 (đặt `process.exitCode` trong listener `exit` có hiệu lực ở Node 22).
import type { Logger } from '@nestjs/common';
import { shutdownExitCode } from './modules/session';

/** Tín hiệu Nest nghe để tắt êm: Ctrl+C (SIGINT), SIGTERM (POSIX), đóng cửa sổ console (SIGHUP), Ctrl+Break (SIGBREAK). */
export const SHUTDOWN_SIGNALS: readonly string[] = ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK'];
export const SHUTDOWN_TIMEOUT_MS = 15_000; // AR-26

export interface ShutdownWatchdogDeps {
  signals: readonly string[];
  timeoutMs: number;
  /** `process.once`. */
  once(signal: string, fn: () => void): void;
  /** `setTimeout`, KHÔNG unref. */
  setTimer(fn: () => void, ms: number): void;
  /** `process.exit`. */
  exit(code: number): void;
  /** `new Logger('Shutdown').error`. */
  logError(fields: Record<string, unknown>): void;
}

/** Lần đầu nhận một tín hiệu: hẹn `exit(1)` sau `timeoutMs` kèm log `shutdown.timeout`. Tín hiệu sau không hẹn thêm. */
export function armShutdownWatchdog(deps: ShutdownWatchdogDeps): void {
  let armed = false;
  const arm = (): void => {
    if (armed) return;
    armed = true;
    deps.setTimer(() => {
      deps.logError({ msg: 'shutdown.timeout', timeoutMs: deps.timeoutMs });
      deps.exit(1);
    }, deps.timeoutMs);
  };
  for (const signal of deps.signals) deps.once(signal, arm);
}

export function processWatchdogDeps(logger: Logger): ShutdownWatchdogDeps {
  return {
    signals: SHUTDOWN_SIGNALS,
    timeoutMs: SHUTDOWN_TIMEOUT_MS,
    once: (signal, fn) => {
      process.once(signal, fn);
    },
    setTimer: (fn, ms) => {
      setTimeout(fn, ms);
    },
    exit: (code) => process.exit(code),
    logError: (fields) => logger.error(fields),
  };
}

export interface ExitCodeHookDeps {
  /** `process.on('exit', fn)`. */
  onExit(fn: (code: number) => void): void;
  /** `process.exitCode = code`. */
  setExitCode(code: number): void;
}

/** D-52: lúc thoát, mã 0 mà `lostData()` đúng thì thành 1; mã khác giữ nguyên. */
export function armShutdownExitCode(lostData: () => boolean, deps: ExitCodeHookDeps): void {
  deps.onExit((code) => {
    const next = shutdownExitCode(code, lostData());
    if (next !== code) deps.setExitCode(next);
  });
}

export const processExitCodeDeps: ExitCodeHookDeps = {
  onExit: (fn) => {
    process.on('exit', fn);
  },
  setExitCode: (code) => {
    process.exitCode = code;
  },
};
