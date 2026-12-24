import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { COMMANDS, DB_WAIT_INTERVAL_MS, DB_WAIT_TOTAL_MS, SEED_HINT, main } from './run-bootstrap.mjs';

const EXAMPLE = [
  'DATABASE_URL=postgresql://dw:dw_dev_password@127.0.0.1:5439/dragonworld?schema=public',
  'SEED_ADMIN_PASSWORD=',
  'SEED_BOT_PASSWORD=',
  '',
].join('\n');

let root = '';
let envPath = '';

/** Bộ phụ thuộc giả: ghi lại lệnh đã chạy, lần chờ DB và output. */
function fakes({ failCommand = '', dbReady = true, processEnv = {} } = {}) {
  const calls = { commands: [], envs: [], waits: [], out: [], err: [] };
  const deps = {
    rootDir: root,
    processEnv,
    log: (line) => calls.out.push(line),
    logError: (line) => calls.err.push(line),
    runCommand: async (command, options) => {
      calls.commands.push(command);
      calls.envs.push(options.env);
      return { code: command === failCommand ? 2 : 0 };
    },
    waitForPostgres: async (target, options) => {
      calls.waits.push({ target, totalMs: options.totalMs, intervalMs: options.intervalMs });
      return dbReady ? { ok: true, attempts: 1, reason: 'ready' } : { ok: false, attempts: 61, reason: 'ECONNREFUSED' };
    },
  };
  return { deps, calls };
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'dw-bootstrap-'));
  mkdirSync(join(root, 'apps', 'server'), { recursive: true });
  envPath = join(root, 'apps', 'server', '.env');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const writeExample = (text = EXAMPLE) => writeFileSync(join(root, 'apps', 'server', '.env.example'), text);
const ALL_COMMANDS = [COMMANDS.buildShared, COMMANDS.migrateDeploy, COMMANDS.seed];

describe('pnpm bootstrap', () => {
  it('lần đầu: tạo .env, build shared, chờ DB theo DATABASE_URL, migrate deploy rồi seed', async () => {
    writeExample();
    const { deps, calls } = fakes();
    expect(await main(deps)).toBe(0);
    expect(calls.commands).toEqual(ALL_COMMANDS);
    expect(calls.waits).toEqual([
      {
        target: { host: '127.0.0.1', port: 5439, user: 'dw', database: 'dragonworld' },
        totalMs: DB_WAIT_TOTAL_MS,
        intervalMs: DB_WAIT_INTERVAL_MS,
      },
    ]);
    expect(DB_WAIT_TOTAL_MS).toBe(60_000);
    expect(DB_WAIT_INTERVAL_MS).toBe(1_000);
    const env = readFileSync(envPath, 'utf8');
    expect(env).toMatch(/^SEED_ADMIN_PASSWORD=[A-Za-z0-9_-]{32}$/m);
    expect(env).toMatch(/^SEED_BOT_PASSWORD=[A-Za-z0-9_-]{32}$/m);
    expect(calls.out.join('\n')).toContain('Đã tạo apps/server/.env');
    expect(calls.out.join('\n')).not.toContain(env.match(/^SEED_ADMIN_PASSWORD=(.*)$/m)?.[1] ?? '?');
    expect(calls.err).toEqual([]);
  });

  it('lần hai: .env giữ nguyên từng byte, các bước vẫn chạy lại an toàn', async () => {
    writeExample();
    expect(await main(fakes().deps)).toBe(0);
    const first = readFileSync(envPath);
    const { deps, calls } = fakes();
    expect(await main(deps)).toBe(0);
    expect(readFileSync(envPath).equals(first)).toBe(true);
    expect(calls.commands).toEqual(ALL_COMMANDS);
    expect(calls.out.join('\n')).toContain('giữ nguyên, không ghi đè');
  });

  it('.env đã có với SEED_* trống/thiếu (QA-P1-06): điền, chỉ in tên khoá, không in giá trị; lần hai giữ nguyên', async () => {
    writeExample();
    const own = '# copy từ .env.example để đổi cổng\r\nPORT=13000\r\nSEED_ADMIN_PASSWORD=\r\n';
    writeFileSync(envPath, own);
    const markers = ['LeakCheckAdminValue0123456789abcd', 'LeakCheckBotValue0123456789abcdef'];
    const { deps, calls } = fakes();
    expect(await main({ ...deps, makeSecret: () => markers.shift() ?? 'unexpected' })).toBe(0);
    const env = readFileSync(envPath, 'utf8');
    expect(env).toBe(
      '# copy từ .env.example để đổi cổng\r\nPORT=13000\r\nSEED_ADMIN_PASSWORD=LeakCheckAdminValue0123456789abcd\r\n' +
        'SEED_BOT_PASSWORD=LeakCheckBotValue0123456789abcdef\r\n',
    );
    const output = [...calls.out, ...calls.err].join('\n');
    expect(output).toContain(
      'chỉ điền mật khẩu ngẫu nhiên cho khoá đang trống hoặc thiếu: SEED_ADMIN_PASSWORD, SEED_BOT_PASSWORD',
    );
    expect(output).not.toMatch(/LeakCheck/);
    expect(calls.commands).toEqual(ALL_COMMANDS);

    const again = fakes();
    expect(await main(again.deps)).toBe(0);
    expect(readFileSync(envPath, 'utf8')).toBe(env);
    expect(again.calls.out.join('\n')).toContain('giữ nguyên, không ghi đè');
  });

  it('SEED_* đặt ở biến môi trường của tiến trình: không điền khoá đó vào .env, không in giá trị', async () => {
    writeExample();
    writeFileSync(envPath, 'SEED_ADMIN_PASSWORD=\nSEED_BOT_PASSWORD=\n');
    const { deps, calls } = fakes({ processEnv: { SEED_ADMIN_PASSWORD: 'FromProcessEnvValue123' } });
    expect(await main({ ...deps, makeSecret: () => 'GeneratedBotValue0123456789abcdef' })).toBe(0);
    expect(readFileSync(envPath, 'utf8')).toBe(
      'SEED_ADMIN_PASSWORD=\nSEED_BOT_PASSWORD=GeneratedBotValue0123456789abcdef\n',
    );
    const output = calls.out.join('\n');
    expect(output).toContain('SEED_ADMIN_PASSWORD đã đặt ở biến môi trường của tiến trình');
    expect(output).not.toMatch(/FromProcessEnvValue|GeneratedBotValue/);
  });

  it('không điền được .env (file UTF-16): cảnh báo rồi vẫn chạy tiếp các bước', async () => {
    writeExample();
    writeFileSync(envPath, Buffer.from('SEED_ADMIN_PASSWORD=\r\n', 'utf16le'));
    const { deps, calls } = fakes();
    expect(await main(deps)).toBe(0);
    expect(calls.out.join('\n')).toContain('Cảnh báo: apps/server/.env có byte NUL');
    expect(calls.commands).toEqual(ALL_COMMANDS);
  });

  it('không truyền DATABASE_URL cho lệnh con khi .env đã có (Prisma tự đọc .env)', async () => {
    writeExample();
    const { deps, calls } = fakes({ processEnv: { PATH: 'x' } });
    await main(deps);
    for (const env of calls.envs.slice(1)) expect(env).toEqual({ PATH: 'x' });
  });

  it('.env không có DATABASE_URL: dùng mặc định dev cho bước chờ và truyền cho Prisma', async () => {
    writeExample('SEED_ADMIN_PASSWORD=\nSEED_BOT_PASSWORD=\n');
    const { deps, calls } = fakes();
    expect(await main(deps)).toBe(0);
    expect(calls.waits[0]?.target).toEqual({ host: '127.0.0.1', port: 5432, user: 'dw', database: 'dragonworld' });
    expect(calls.envs[1]?.DATABASE_URL).toMatch(/^postgresql:\/\/dw:/);
  });

  it('DATABASE_URL của môi trường được ưu tiên hơn .env', async () => {
    writeExample();
    const { deps, calls } = fakes({ processEnv: { DATABASE_URL: 'postgresql://u:p@db.local:7000/other' } });
    expect(await main(deps)).toBe(0);
    expect(calls.waits[0]?.target).toEqual({ host: 'db.local', port: 7000, user: 'u', database: 'other' });
  });

  it('thiếu .env.example: exit 1, thông báo tiếng Việt, không chạy lệnh nào', async () => {
    const { deps, calls } = fakes();
    expect(await main(deps)).toBe(1);
    expect(calls.commands).toEqual([]);
    expect(calls.err[0]).toContain('Không tìm thấy apps/server/.env.example');
    expect(calls.err[1]).toMatch(/^Gợi ý: /);
  });

  it('build shared lỗi: exit 1, không chờ DB', async () => {
    writeExample();
    const { deps, calls } = fakes({ failCommand: COMMANDS.buildShared });
    expect(await main(deps)).toBe(1);
    expect(calls.waits).toEqual([]);
    expect(calls.err[0]).toContain('Build @dw/shared thất bại');
  });

  it('PostgreSQL không lên trong 60 s: exit 1, gợi ý bật Docker, không migrate', async () => {
    writeExample();
    const { deps, calls } = fakes({ dbReady: false });
    expect(await main(deps)).toBe(1);
    expect(calls.commands).toEqual([COMMANDS.buildShared]);
    expect(calls.err[0]).toContain('127.0.0.1:5439');
    expect(calls.err[0]).not.toContain('dw_dev_password');
    expect(calls.err[1]).toContain('Chưa bật Docker? Mở Docker Desktop, chạy docker compose up -d');
  });

  it('migrate deploy lỗi: exit 1, không seed', async () => {
    writeExample();
    const { deps, calls } = fakes({ failCommand: COMMANDS.migrateDeploy });
    expect(await main(deps)).toBe(1);
    expect(calls.commands).toEqual([COMMANDS.buildShared, COMMANDS.migrateDeploy]);
    expect(calls.err[0]).toContain('prisma migrate deploy thất bại');
  });

  it('seed lỗi: exit 1, gợi ý nêu cả trường hợp pnpm dev giữ file engine của Prisma (QA-P1-17)', async () => {
    writeExample();
    const { deps, calls } = fakes({ failCommand: COMMANDS.seed });
    expect(await main(deps)).toBe(1);
    expect(calls.err[0]).toContain('Seed thất bại');
    expect(calls.err[1]).toBe(`Gợi ý: ${SEED_HINT}`);
    expect(SEED_HINT).toContain('Xem lỗi phía trên, sửa rồi chạy lại pnpm bootstrap');
    expect(SEED_HINT).toMatch(/EPERM.*file query_engine của Prisma: server đang chạy \(pnpm dev\)/);
    expect(SEED_HINT).toMatch(/dừng pnpm dev \(Ctrl\+C\) rồi chạy lại pnpm bootstrap\.$/);
  });

  it('DATABASE_URL sai: exit 1 trước khi chờ DB', async () => {
    writeExample('DATABASE_URL=mysql://u:p@localhost/db\nSEED_ADMIN_PASSWORD=\nSEED_BOT_PASSWORD=\n');
    const { deps, calls } = fakes();
    expect(await main(deps)).toBe(1);
    expect(calls.waits).toEqual([]);
    expect(calls.err[0]).toContain('DATABASE_URL');
  });

  it('không có lệnh phá dữ liệu trong quy trình', () => {
    expect(ALL_COMMANDS.join(' ')).not.toMatch(/reset|migrate dev|db:migrate/);
  });

  it('seed sinh Prisma Client khi cũ hoặc chưa có (clone sạch), client đã khớp thì bỏ qua (QA-P1-17)', () => {
    const pkg = JSON.parse(readFileSync(new URL('../../apps/server/package.json', import.meta.url), 'utf8'));
    expect(COMMANDS.seed).toBe('pnpm --filter @dw/server db:seed');
    expect(pkg.scripts['db:seed']).toBe('node ../../tools/prisma-generate/index.mjs && prisma db seed');
  });

  it('thông báo cuối in cổng thật từ apps/server/.env, env tiến trình thắng (QA-P1-03)', async () => {
    writeExample(`${EXAMPLE}PORT=13000
CLIENT_PORT=15173
`);
    const fromFile = fakes();
    expect(await main(fromFile.deps)).toBe(0);
    expect(fromFile.calls.out.at(-1)).toBe(
      'Xong. Chạy pnpm dev để bật server (http://localhost:13000) và client (http://localhost:15173).',
    );
    const fromProcess = fakes({ processEnv: { PORT: '3001' } });
    expect(await main(fromProcess.deps)).toBe(0);
    expect(fromProcess.calls.out.at(-1)).toBe(
      'Xong. Chạy pnpm dev để bật server (http://localhost:3001) và client (http://localhost:15173).',
    );
  });
});
