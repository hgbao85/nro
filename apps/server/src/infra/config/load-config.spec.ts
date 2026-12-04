import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { describe, expect, it, vi } from 'vitest';
import {
  DEV_DATABASE_URL,
  DEV_DATABASE_URL_TEST,
  DEV_JWT_ACCESS_SECRET,
  DEV_REDIS_URL,
  DEV_REFRESH_TOKEN_SECRET,
  TEST_REDIS_URL,
} from './dev-defaults';
import { envSchema } from './env.schema';
import { ConfigError, loadConfig, loadConfigOrExit, redisDbIndexOf, REQUIRED_IN_PRODUCTION } from './load-config';

const PROD_OK: Record<string, string> = {
  NODE_ENV: 'production',
  CORS_ORIGINS: 'https://game.example',
  DATABASE_URL: 'postgresql://app:pw@db:5432/dragonworld',
  REDIS_URL: 'redis://cache:6379/0',
  JWT_ACCESS_SECRET: 'a'.repeat(40),
  REFRESH_TOKEN_SECRET: 'b'.repeat(40),
  COOKIE_SECURE: 'true',
  MIN_CLIENT_VERSION: '0.1.0',
  SMTP_HOST: 'smtp.example',
  SMTP_PORT: '587',
  MAIL_FROM: 'Dragon World <no-reply@game.example>',
  PUBLIC_APP_URL: 'https://game.example',
};

function configErrorOf(fn: () => unknown): ConfigError {
  try {
    fn();
  } catch (err) {
    if (err instanceof ConfigError) return err;
    throw err;
  }
  throw new Error('expected ConfigError');
}

describe('loadConfig', () => {
  it('không có env nào → mặc định dev đầy đủ (D-03)', () => {
    const c = loadConfig({});
    expect(c.NODE_ENV).toBe('development');
    expect(c.PORT).toBe(3000);
    expect(c.DATABASE_URL).toBe(DEV_DATABASE_URL);
    expect(c.REDIS_URL).toBe(DEV_REDIS_URL);
    expect(c.CORS_ORIGINS).toEqual(['http://localhost:5173', 'http://127.0.0.1:5173']);
    expect(c.JWT_ACCESS_SECRET).toBe(DEV_JWT_ACCESS_SECRET);
    expect(c.REFRESH_TOKEN_SECRET).toBe(DEV_REFRESH_TOKEN_SECRET);
    expect(c.COOKIE_SECURE).toBe(false);
    expect(c.MAX_INSTANCES_PER_MAP).toBe(10);
    expect('INPUT_STALL_MAX_TICKS' in c).toBe(false); // hằng @dw/shared, không qua env (D-35, PROTOCOL.md mục 4)
    expect(c.ACCESS_TOKEN_TTL_SEC).toBe(900);
    expect(c.SEED_ADMIN_PASSWORD).toBeUndefined();
    expect(c.isDevelopment).toBe(true);
    expect(c.APP_VERSION).toMatch(/^\d+\.\d+\.\d+/);
    expect(Object.isFrozen(c)).toBe(true);
  });

  it('host mặc định: PostgreSQL 127.0.0.1 (compose chỉ bind IPv4, A-63; QA-P1-07), Redis và SMTP `localhost` (D-17)', () => {
    const c = loadConfig({});
    expect(new URL(c.DATABASE_URL).hostname).toBe('127.0.0.1');
    expect(new URL(c.DATABASE_URL_TEST).hostname).toBe('127.0.0.1');
    expect(new URL(c.REDIS_URL).hostname).toBe('localhost');
    expect(c.SMTP_HOST).toBe('localhost');
    expect(c.SMTP_PORT).toBe(1025);
  });

  it('chuỗi rỗng (KEY= trong .env) coi như chưa đặt', () => {
    const c = loadConfig({ SEED_ADMIN_PASSWORD: '', PORT: '' });
    expect(c.SEED_ADMIN_PASSWORD).toBeUndefined();
    expect(c.PORT).toBe(3000);
  });

  it('NODE_ENV=test → DATABASE_URL_TEST và Redis DB /1 (AR-21), REDIS_URL vẫn ghi đè được', () => {
    const c = loadConfig({ NODE_ENV: 'test', DATABASE_URL: DEV_DATABASE_URL });
    expect(c.DATABASE_URL).toBe(DEV_DATABASE_URL_TEST);
    expect(c.REDIS_URL).toBe(TEST_REDIS_URL);
    expect(loadConfig({ NODE_ENV: 'test', REDIS_URL: 'redis://127.0.0.1:6399/1' }).REDIS_URL).toBe(
      'redis://127.0.0.1:6399/1',
    );
    const custom = 'postgresql://dw:pw@localhost:5432/qa_test';
    expect(loadConfig({ NODE_ENV: 'test', DATABASE_URL_TEST: custom }).DATABASE_URL).toBe(custom);
  });

  it.each(['redis://localhost:6379/0', 'redis://localhost:6379', 'redis://localhost:6379/2'])(
    'NODE_ENV=test với REDIS_URL=%s (không phải DB 1) → ConfigError REDIS_URL (hàng rào AR-21)',
    (url) => {
      expect(configErrorOf(() => loadConfig({ NODE_ENV: 'test', REDIS_URL: url })).variables).toEqual(['REDIS_URL']);
    },
  );

  it('ngoài NODE_ENV=test, REDIS_URL dùng DB index nào cũng được', () => {
    expect(loadConfig({ REDIS_URL: 'redis://localhost:6379/3' }).REDIS_URL).toBe('redis://localhost:6379/3');
  });

  it('redisDbIndexOf: lấy DB index trong URL, không có path → 0, URL hỏng → NaN', () => {
    expect(redisDbIndexOf('redis://localhost:6379/1')).toBe(1);
    expect(redisDbIndexOf('redis://localhost:6379/')).toBe(0);
    expect(redisDbIndexOf('redis://localhost:6379')).toBe(0);
    expect(redisDbIndexOf('not a url')).toBeNaN();
  });

  it('parse số, boolean, danh sách origin', () => {
    const c = loadConfig({
      PORT: '4000',
      MAINTENANCE_MODE: 'true',
      CORS_ORIGINS: ' https://a.example , http://b.example:8080 ',
    });
    expect(c.PORT).toBe(4000);
    expect(c.MAINTENANCE_MODE).toBe(true);
    expect(c.CORS_ORIGINS).toEqual(['https://a.example', 'http://b.example:8080']);
  });

  it('giá trị sai → ConfigError chỉ nêu tên biến', () => {
    const err = configErrorOf(() =>
      loadConfig({ PORT: 'abc', CORS_ORIGINS: 'https://ok.example/,javascript:alert(1)', LOG_LEVEL: 'loud' }),
    );
    expect(err.variables).toEqual(['CORS_ORIGINS', 'LOG_LEVEL', 'PORT']);
    expect(err.message).not.toContain('javascript');
  });

  it('DEV_TOOLS chỉ bật khi NODE_ENV=development (D-16)', () => {
    expect(loadConfig({ DEV_TOOLS: 'true' }).DEV_TOOLS).toBe(true);
    expect(loadConfig({ NODE_ENV: 'test', DEV_TOOLS: 'true' }).DEV_TOOLS).toBe(false);
    expect(loadConfig({ ...PROD_OK, DEV_TOOLS: 'true' }).DEV_TOOLS).toBe(false);
  });
});

describe('loadConfig — production (AR-20)', () => {
  it('đủ biến hợp lệ → OK', () => {
    const c = loadConfig(PROD_OK);
    expect(c.isProduction).toBe(true);
    expect(c.COOKIE_SECURE).toBe(true);
  });

  it('thiếu mọi biến → liệt kê đúng các tên bắt buộc, không in giá trị', () => {
    const err = configErrorOf(() => loadConfig({ NODE_ENV: 'production' }));
    expect(err.variables).toEqual([...REQUIRED_IN_PRODUCTION].sort());
  });

  it.each([
    ['JWT_ACCESS_SECRET', { JWT_ACCESS_SECRET: 'x'.repeat(31) }],
    ['JWT_ACCESS_SECRET', { JWT_ACCESS_SECRET: DEV_JWT_ACCESS_SECRET }],
    ['REFRESH_TOKEN_SECRET', { REFRESH_TOKEN_SECRET: DEV_REFRESH_TOKEN_SECRET }],
    ['COOKIE_SECURE', { COOKIE_SECURE: 'false' }],
  ])('%s sai → ConfigError', (name, patch) => {
    const err = configErrorOf(() => loadConfig({ ...PROD_OK, ...patch }));
    expect(err.variables).toEqual([name]);
    for (const value of Object.values(patch)) expect(err.message).not.toContain(value);
  });

  it('hai secret giống nhau → lỗi cả hai', () => {
    const same = 'c'.repeat(48);
    const err = configErrorOf(() => loadConfig({ ...PROD_OK, JWT_ACCESS_SECRET: same, REFRESH_TOKEN_SECRET: same }));
    expect(err.variables).toEqual(['JWT_ACCESS_SECRET', 'REFRESH_TOKEN_SECRET']);
  });
});

describe('loadConfigOrExit', () => {
  it('lỗi cấu hình → ghi tên biến ra stderr rồi exit(1)', () => {
    const lines: string[] = [];
    const exit = vi.fn((code: number): never => {
      throw new Error(`exit ${code}`);
    });
    expect(() => loadConfigOrExit({ NODE_ENV: 'production' }, { exit, writeError: (l) => lines.push(l) })).toThrow(
      'exit 1',
    );
    expect(exit).toHaveBeenCalledWith(1);
    expect(lines.join('\n')).toContain('JWT_ACCESS_SECRET');
  });
});

describe('.env.example', () => {
  const file = join(__dirname, '..', '..', '..', '.env.example');
  const parsed = parseEnv(readFileSync(file, 'utf8'));

  it('có đúng mọi biến của schema', () => {
    expect(Object.keys(parsed).sort()).toEqual(Object.keys(envSchema.shape).sort());
  });

  it('schema có đúng các biến của bảng ARCHITECTURE.md mục 15.1', () => {
    const doc = readFileSync(join(__dirname, '..', '..', '..', '..', '..', 'docs', 'ARCHITECTURE.md'), 'utf8');
    const start = doc.indexOf('### 15.1 ');
    const table = doc.slice(start, doc.indexOf('\n### ', start + 1));
    const documented = table
      .split(/\r?\n/)
      .filter((row) => row.startsWith('| `'))
      .flatMap((row) => [...(row.split('|')[1] ?? '').matchAll(/`(\w+)`/g)].map((m) => m[1] ?? ''));
    expect(documented.sort()).toEqual(Object.keys(envSchema.shape).sort());
  });

  it('khớp mặc định trong code; SEED_*_PASSWORD để trống', () => {
    expect(parsed.SEED_ADMIN_PASSWORD).toBe('');
    expect(parsed.SEED_BOT_PASSWORD).toBe('');
    expect(loadConfig(parsed)).toEqual(loadConfig({}));
  });
});
