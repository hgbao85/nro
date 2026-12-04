import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SECRET_BYTES, ensureEnvFile, fillSeedSecrets, generateSecret, parseEnvText } from './env-file.mjs';
import { BootstrapError } from './errors.mjs';

/** Mẫu .env.example theo hợp đồng với server builder: hai dòng SEED_* để trống. */
const EXAMPLE = [
  '# Dragon World server: file mẫu',
  'NODE_ENV=development',
  'DATABASE_URL=postgresql://dw:dw_dev_password@localhost:5432/dragonworld?schema=public&connection_limit=10',
  'JWT_ACCESS_SECRET=dev-only-access-secret-0123456789abcdef',
  '',
  '# Tài khoản seed (pnpm bootstrap tự sinh)',
  'SEED_ADMIN_PASSWORD=',
  'SEED_BOT_PASSWORD=',
  'SEED_BOT_COUNT=20',
  '',
].join('\n');

function counter() {
  let n = 0;
  return () => {
    n += 1;
    return `secret${n}`;
  };
}

describe('fillSeedSecrets', () => {
  it('điền secret vào hai dòng SEED_* trống, giữ nguyên mọi dòng khác và thứ tự', () => {
    const { text, generated } = fillSeedSecrets(EXAMPLE, counter());
    expect(generated).toEqual(['SEED_ADMIN_PASSWORD', 'SEED_BOT_PASSWORD']);
    const expected = EXAMPLE.replace('SEED_ADMIN_PASSWORD=', 'SEED_ADMIN_PASSWORD=secret1').replace(
      'SEED_BOT_PASSWORD=',
      'SEED_BOT_PASSWORD=secret2',
    );
    expect(text).toBe(expected);
  });

  it('coi giá trị "" hoặc khoảng trắng là trống, giữ chú thích cuối dòng', () => {
    const input = 'SEED_ADMIN_PASSWORD=""\nSEED_BOT_PASSWORD=   # tự sinh\n';
    expect(fillSeedSecrets(input, counter()).text).toBe(
      'SEED_ADMIN_PASSWORD=secret1\nSEED_BOT_PASSWORD=secret2 # tự sinh\n',
    );
  });

  it('không đổi khoá đã có giá trị', () => {
    const input = 'SEED_ADMIN_PASSWORD=my-own-password\nSEED_BOT_PASSWORD=\n';
    const { text, generated } = fillSeedSecrets(input, counter());
    expect(text).toBe('SEED_ADMIN_PASSWORD=my-own-password\nSEED_BOT_PASSWORD=secret1\n');
    expect(generated).toEqual(['SEED_BOT_PASSWORD']);
  });

  it('không nhầm khoá có tiền tố hoặc hậu tố khác', () => {
    const input = 'SEED_ADMIN_PASSWORD_OLD=\nX_SEED_BOT_PASSWORD=\nSEED_ADMIN_PASSWORD=\nSEED_BOT_PASSWORD=\n';
    const { text } = fillSeedSecrets(input, counter());
    expect(text).toBe(
      'SEED_ADMIN_PASSWORD_OLD=\nX_SEED_BOT_PASSWORD=\nSEED_ADMIN_PASSWORD=secret1\nSEED_BOT_PASSWORD=secret2\n',
    );
  });

  it('thêm khoá vào cuối khi file mẫu thiếu hẳn khoá đó', () => {
    const { text, generated } = fillSeedSecrets('PORT=3000', counter());
    expect(text).toBe('PORT=3000\nSEED_ADMIN_PASSWORD=secret1\nSEED_BOT_PASSWORD=secret2\n');
    expect(generated).toHaveLength(2);
  });

  it('giữ CRLF nếu file mẫu dùng CRLF', () => {
    const { text } = fillSeedSecrets('A=1\r\nSEED_ADMIN_PASSWORD=\r\nSEED_BOT_PASSWORD=\r\n', counter());
    expect(text).toBe('A=1\r\nSEED_ADMIN_PASSWORD=secret1\r\nSEED_BOT_PASSWORD=secret2\r\n');
  });
});

describe('generateSecret', () => {
  it('sinh chuỗi base64url từ 24 byte ngẫu nhiên, mỗi lần một khác', () => {
    const a = generateSecret();
    const b = generateSecret();
    expect(a).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(Buffer.from(a, 'base64url')).toHaveLength(SECRET_BYTES);
    expect(a.length).toBeGreaterThanOrEqual(32);
    expect(a).not.toBe(b);
  });

  it('sinh lại khi bộ lọc từ chối', () => {
    let calls = 0;
    const secret = generateSecret(() => {
      calls += 1;
      return calls >= 3;
    });
    expect(calls).toBe(3);
    expect(secret).toMatch(/^[A-Za-z0-9_-]{32}$/);
  });

  it('báo lỗi khi bộ lọc luôn từ chối', () => {
    expect(() => generateSecret(() => false)).toThrow();
  });
});

describe('ensureEnvFile', () => {
  let dir = '';
  let examplePath = '';
  let envPath = '';
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'dw-bootstrap-env-'));
    examplePath = join(dir, '.env.example');
    envPath = join(dir, '.env');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('tạo .env khi chưa có, với hai secret ngẫu nhiên khác nhau', async () => {
    writeFileSync(examplePath, EXAMPLE);
    const result = await ensureEnvFile({ examplePath, envPath, makeSecret: () => generateSecret() });
    expect(result).toEqual({ status: 'created', generated: ['SEED_ADMIN_PASSWORD', 'SEED_BOT_PASSWORD'] });
    const vars = parseEnvText(readFileSync(envPath, 'utf8'));
    const admin = vars.get('SEED_ADMIN_PASSWORD') ?? '';
    const bot = vars.get('SEED_BOT_PASSWORD') ?? '';
    expect(admin).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(bot).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(admin).not.toBe(bot);
    expect(vars.get('SEED_BOT_COUNT')).toBe('20');
    expect(readFileSync(examplePath, 'utf8')).toBe(EXAMPLE);
  });

  it('không bao giờ đổi giá trị đã có: .env đủ SEED_* thì không ghi file (khoá trống mới được điền, QA-P1-06)', async () => {
    writeFileSync(examplePath, EXAMPLE);
    const own = 'SEED_ADMIN_PASSWORD=my-own-password\nCUSTOM=1\nSEED_BOT_PASSWORD="bot pass" # của tôi\n';
    writeFileSync(envPath, own);
    const before = statSync(envPath).mtimeMs;
    const result = await ensureEnvFile({ examplePath, envPath, makeSecret: () => generateSecret() });
    expect(result).toEqual({ status: 'kept' });
    expect(readFileSync(envPath, 'utf8')).toBe(own);
    expect(statSync(envPath).mtimeMs).toBe(before);
  });

  it('chạy hai lần liên tiếp: lần hai giữ nguyên .env', async () => {
    writeFileSync(examplePath, EXAMPLE);
    await ensureEnvFile({ examplePath, envPath, makeSecret: () => generateSecret() });
    const first = readFileSync(envPath, 'utf8');
    expect(await ensureEnvFile({ examplePath, envPath, makeSecret: () => generateSecret() })).toEqual({
      status: 'kept',
    });
    expect(readFileSync(envPath, 'utf8')).toBe(first);
  });

  it('thiếu .env.example: báo BootstrapError tiếng Việt và không tạo .env', async () => {
    await expect(ensureEnvFile({ examplePath, envPath, makeSecret: () => 'x' })).rejects.toThrow(BootstrapError);
    await expect(ensureEnvFile({ examplePath, envPath, makeSecret: () => 'x' })).rejects.toThrow(/Không tìm thấy/);
    expect(() => statSync(envPath)).toThrow();
  });

  it('đã có .env thì không cần .env.example', async () => {
    writeFileSync(envPath, 'A=1\nSEED_ADMIN_PASSWORD=a-password\nSEED_BOT_PASSWORD=b-password\n');
    expect(await ensureEnvFile({ examplePath, envPath, makeSecret: () => 'x' })).toEqual({ status: 'kept' });
    writeFileSync(envPath, 'A=1\n');
    expect(await ensureEnvFile({ examplePath, envPath, makeSecret: () => 'x' })).toEqual({
      status: 'filled',
      generated: ['SEED_ADMIN_PASSWORD', 'SEED_BOT_PASSWORD'],
    });
  });
});

describe('parseEnvText', () => {
  it('đọc KEY=VALUE, bỏ chú thích và dòng trống, hỗ trợ export, dấu nháy, CRLF', () => {
    const vars = parseEnvText(
      '# chú thích\r\n\r\nA=1\r\nexport B = two \r\nC="có # dấu thăng"\r\nD=\'x y\'\r\nE=val # cuối dòng\r\nF=\r\nkhông hợp lệ\r\n',
    );
    expect(Object.fromEntries(vars)).toEqual({ A: '1', B: 'two', C: 'có # dấu thăng', D: 'x y', E: 'val', F: '' });
  });

  it('khoá lặp lại thì lấy giá trị sau cùng', () => {
    expect(parseEnvText('A=1\nA=2\n').get('A')).toBe('2');
  });
});
