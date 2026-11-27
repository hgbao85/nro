// P1-14 / AR-20: tiến trình server thật với NODE_ENV=production thiếu secret → in TÊN biến ra stderr, thoát mã 1,
// không in giá trị. Chạy src/main.ts bằng tsx trong một thư mục trống (không có `.env`).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { SERVER_ROOT } from './support/reset-test-data';

const TSX_CLI = require.resolve('tsx/cli', { paths: [SERVER_ROOT] });
const MAIN = path.join(SERVER_ROOT, 'src', 'main.ts');
const TSCONFIG = path.join(SERVER_ROOT, 'tsconfig.json');
const emptyCwd = mkdtempSync(path.join(tmpdir(), 'dw-config-'));

function runMain(env: Record<string, string>): { status: number | null; stderr: string } {
  const base: Record<string, string> = {};
  for (const key of ['PATH', 'Path', 'SystemRoot', 'TEMP', 'TMP', 'HOME', 'USERPROFILE']) {
    const value = process.env[key];
    if (value !== undefined) base[key] = value;
  }
  const result = spawnSync(process.execPath, [TSX_CLI, '--tsconfig', TSCONFIG, MAIN], {
    cwd: emptyCwd,
    env: { ...base, ...env },
    encoding: 'utf8',
    timeout: 30_000,
  });
  return { status: result.status, stderr: result.stderr };
}

describe('Cấu hình production (AR-20)', { timeout: 60_000 }, () => {
  afterAll(() => rmSync(emptyCwd, { recursive: true, force: true }));

  it('thiếu JWT_ACCESS_SECRET và REFRESH_TOKEN_SECRET → exit 1, chỉ in tên biến', () => {
    const leaked = 'leaked-value-should-never-be-printed-0001';
    const { status, stderr } = runMain({
      NODE_ENV: 'production',
      MAIL_FROM: leaked,
      CORS_ORIGINS: 'https://game.example',
    });
    expect(status).toBe(1);
    expect(stderr).toContain('JWT_ACCESS_SECRET');
    expect(stderr).toContain('REFRESH_TOKEN_SECRET');
    expect(stderr).toContain('COOKIE_SECURE');
    expect(stderr).not.toContain(leaked);
    expect(stderr).not.toContain('https://game.example');
  });

  it('secret quá ngắn (< 32 ký tự) → exit 1 và nêu đúng tên biến', () => {
    const short = 'short-secret';
    const { status, stderr } = runMain({
      NODE_ENV: 'production',
      JWT_ACCESS_SECRET: short,
      REFRESH_TOKEN_SECRET: 'r'.repeat(40),
      COOKIE_SECURE: 'true',
    });
    expect(status).toBe(1);
    expect(stderr).toContain('JWT_ACCESS_SECRET');
    expect(stderr).not.toContain(short);
    expect(stderr).not.toContain('r'.repeat(40));
  });
});
