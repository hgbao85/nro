// Server thật (`apps/server/dist/main.js`) chạy làm tiến trình con cho integration test NT1-31 (A-301): `PORT=0`,
// DB `dragonworld_test`, Redis /1, log JSON mức info đọc từ stdout. Sẵn sàng = dòng `server.listening { port, pid }`.
// "Sập" = `child.kill('SIGKILL')` (Windows: TerminateProcess, như `taskkill /F`); "tắt êm" = gửi tên tín hiệu qua IPC
// cho file nạp trước `ipc-signal-bridge.cjs` phát lại trong tiến trình con (Windows không gửi được SIGINT êm từ ngoài).
import { type ChildProcess, fork } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import * as path from 'node:path';
import { RELAXED_SOCKET_ENV } from './socket-env';
import { testConfig } from './test-app';
import { assertTestDatabaseUrl, assertTestRedisUrl, resolveTestTargets } from './test-targets';

const SERVER_DIR = path.resolve(__dirname, '..', '..'); // thư mục apps/server
const MAIN_JS = path.join(SERVER_DIR, 'dist', 'main.js');
const BRIDGE = path.join(__dirname, 'ipc-signal-bridge.cjs');
const BUILD_COMMAND = 'pnpm --filter @dw/server exec tsc -p tsconfig.build.json';
const TAIL_LINES = 50;

export interface ServerProcessExit {
  code: number | null;
  signal: NodeJS.Signals | null;
  /** `Date.now()` lúc tiến trình đã thoát và stdout/stderr đã đóng. */
  at: number;
}

/** Một dòng log JSON của server kèm thời điểm test đọc được. */
export type ServerLogLine = Record<string, unknown> & { readonly receivedAt: number };

export interface ServerProcess {
  /** `http://127.0.0.1:<port từ server.listening>`. */
  readonly baseUrl: string;
  readonly pid: number;
  /** Dòng JSON của stdout (luôn được đọc hết). */
  readonly logs: readonly ServerLogLine[];
  readonly exited: Promise<ServerProcessExit>;
  /** Dòng log đầu tiên (kể cả đã có) thoả `predicate`; quá hạn → reject kèm phần cuối output. */
  waitForLog(predicate: (line: ServerLogLine) => boolean, timeoutMs?: number): Promise<ServerLogLine>;
  /** Gửi tên tín hiệu qua IPC; file nạp trước phát lại trong tiến trình con. */
  signal(sig: 'SIGINT' | 'SIGTERM'): void;
  /** `child.kill('SIGKILL')`. */
  crash(): void;
  /** Sập nếu còn chạy, chờ thoát. */
  dispose(): Promise<void>;
}

function* sourceFiles(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* sourceFiles(full);
    else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts')) yield full;
  }
}

/** `dist` có đủ và mới hơn mọi `src/**\/*.ts` (không tính spec); không thì throw kèm đúng lệnh build. */
export function assertServerBuildFresh(): void {
  if (!existsSync(MAIN_JS)) throw new Error(`Thiếu ${MAIN_JS}. Build server trước: ${BUILD_COMMAND}`);
  const srcDir = path.join(SERVER_DIR, 'src');
  for (const file of sourceFiles(srcDir)) {
    const out = path.join(SERVER_DIR, 'dist', path.relative(srcDir, file)).replace(/\.ts$/, '.js');
    if (!existsSync(out) || statSync(out).mtimeMs < statSync(file).mtimeMs) {
      throw new Error(`Bản build server cũ hơn ${path.relative(SERVER_DIR, file)}. Build lại: ${BUILD_COMMAND}`);
    }
  }
}

function parseLine(line: string): Record<string, unknown> | null {
  if (!line.startsWith('{')) return null;
  try {
    const value: unknown = JSON.parse(line);
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

class ChildServer implements ServerProcess {
  baseUrl = '';
  readonly pid: number;
  readonly logs: ServerLogLine[] = [];
  readonly exited: Promise<ServerProcessExit>;
  private readonly tail: string[] = [];
  private readonly waiters = new Set<() => void>();
  private exitInfo: ServerProcessExit | null = null;

  constructor(private readonly child: ChildProcess) {
    if (child.pid === undefined) throw new Error('server-process: fork không có pid');
    this.pid = child.pid;
    // 'close' (sau 'exit' và sau khi stdout/stderr đóng): mọi dòng log cuối đã được đọc khi `exited` xong.
    this.exited = new Promise<ServerProcessExit>((resolve) => {
      child.once('close', (code: number | null, signal: NodeJS.Signals | null) => {
        this.exitInfo = { code, signal, at: Date.now() };
        resolve(this.exitInfo);
        this.notify();
      });
    });
    this.pipe(child.stdout, true);
    this.pipe(child.stderr, false);
  }

  waitForLog(predicate: (line: ServerLogLine) => boolean, timeoutMs = 20_000): Promise<ServerLogLine> {
    return new Promise<ServerLogLine>((resolve, reject) => {
      const check = (): boolean => {
        const found = this.logs.find(predicate);
        if (found === undefined) return false;
        clearTimeout(timer);
        this.waiters.delete(waiter);
        resolve(found);
        return true;
      };
      const waiter = (): void => void check();
      const timer = setTimeout(() => {
        this.waiters.delete(waiter);
        reject(new Error(`server-process: quá ${timeoutMs} ms chờ dòng log.\n${this.outputTail()}`));
      }, timeoutMs);
      if (!check()) this.waiters.add(waiter);
    });
  }

  signal(sig: 'SIGINT' | 'SIGTERM'): void {
    this.child.send(sig);
  }

  crash(): void {
    if (this.exitInfo === null) this.child.kill('SIGKILL');
  }

  async dispose(): Promise<void> {
    this.crash();
    await this.exited;
  }

  isRunning(): boolean {
    return this.exitInfo === null;
  }

  outputTail(): string {
    return this.tail.join('\n');
  }

  private pipe(stream: NodeJS.ReadableStream | null, json: boolean): void {
    if (stream === null) return;
    let buffered = '';
    stream.setEncoding('utf8');
    stream.on('data', (chunk: string) => {
      buffered += chunk;
      const lines = buffered.split(/\r?\n/);
      buffered = lines.pop() ?? '';
      for (const line of lines) this.accept(line, json);
    });
    stream.on('end', () => {
      if (buffered !== '') this.accept(buffered, json);
      buffered = '';
    });
  }

  private accept(line: string, json: boolean): void {
    this.tail.push(line);
    if (this.tail.length > TAIL_LINES) this.tail.shift();
    const parsed = json ? parseLine(line) : null;
    if (parsed === null) return;
    this.logs.push({ ...parsed, receivedAt: Date.now() });
    this.notify();
  }

  private notify(): void {
    for (const w of [...this.waiters]) w();
  }
}

/** fork `dist/main.js`; chờ `server.listening` (thoát sớm hoặc quá hạn → reject kèm 50 dòng cuối stdout/stderr). */
export async function startServerProcess(
  env: Readonly<Record<string, string>> = {},
  readyTimeoutMs = 60_000,
): Promise<ServerProcess> {
  const targets = resolveTestTargets();
  assertTestDatabaseUrl(targets.databaseUrl);
  assertTestRedisUrl(targets.redisUrl);
  const child = fork(MAIN_JS, [], {
    cwd: SERVER_DIR,
    execArgv: ['--enable-source-maps', '--require', BRIDGE],
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: '0',
      DATABASE_URL_TEST: targets.databaseUrl,
      REDIS_URL: targets.redisUrl,
      LOG_LEVEL: 'info',
      JWT_ACCESS_SECRET: testConfig().JWT_ACCESS_SECRET,
      ...RELAXED_SOCKET_ENV,
      ...env,
    },
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
  });
  const server = new ChildServer(child);
  const listening = server.waitForLog((l) => l.msg === 'server.listening', readyTimeoutMs);
  const early = server.exited.then((exit) => {
    throw new Error(`server-process: thoát trước khi listen (${JSON.stringify(exit)}).\n${server.outputTail()}`);
  });
  try {
    const line = await Promise.race([listening, early]);
    if (typeof line.port !== 'number') throw new Error(`server.listening thiếu port.\n${server.outputTail()}`);
    server.baseUrl = `http://127.0.0.1:${line.port}`;
    return server;
  } catch (err) {
    if (server.isRunning()) await server.dispose();
    throw err;
  } finally {
    early.catch(() => undefined);
    listening.catch(() => undefined);
  }
}
