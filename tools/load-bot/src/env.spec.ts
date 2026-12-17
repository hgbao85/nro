import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { LoadEnvError, readServerEnvFile, redact, resolveLoadEnv, resolveTargets } from './env';

const PASSWORD = 'mat-khau-thu-123';

describe('resolveLoadEnv', () => {
  it('mặc định dev khi chỉ có mật khẩu', () => {
    const env = resolveLoadEnv({}, { SEED_BOT_PASSWORD: PASSWORD });
    expect(env).toEqual({
      botPassword: PASSWORD,
      serverPort: 3000,
      clientPort: 5173,
      corsOrigins: ['http://localhost:5173', 'http://127.0.0.1:5173'],
      seedBotCount: 20,
      socketConnectPerMinPerIp: 60,
      channel: null,
      serverUrl: null,
      clientUrl: null,
    });
  });

  it('env của tiến trình thắng file, kể cả khi rỗng (rỗng = mặc định)', () => {
    const env = resolveLoadEnv(
      { PORT: '3100', CLIENT_PORT: '', SEED_BOT_COUNT: '30', DW_E2E_CHANNEL: 'msedge' },
      { SEED_BOT_PASSWORD: PASSWORD, PORT: '3999', CLIENT_PORT: '5999', CORS_ORIGINS: 'http://a:1, http://b:2' },
    );
    expect(env.serverPort).toBe(3100);
    expect(env.clientPort).toBe(5173);
    expect(env.seedBotCount).toBe(30);
    expect(env.socketConnectPerMinPerIp).toBe(60);
    expect(env.channel).toBe('msedge');
    expect(env.corsOrigins).toEqual(['http://a:1', 'http://b:2']);
  });

  it('thiếu hoặc sai độ dài mật khẩu → lỗi chỉ nêu tên biến', () => {
    expect(() => resolveLoadEnv({}, {})).toThrow(LoadEnvError);
    expect(() => resolveLoadEnv({}, {})).toThrow(/SEED_BOT_PASSWORD/);
    const short = 'ngan';
    try {
      resolveLoadEnv({ SEED_BOT_PASSWORD: short }, {});
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(LoadEnvError);
      expect((error as Error).message).toContain('SEED_BOT_PASSWORD');
      expect((error as Error).message).not.toContain(short);
    }
  });

  it('cổng, số bot, kênh, URL sai → LoadEnvError', () => {
    const base = { SEED_BOT_PASSWORD: PASSWORD };
    expect(() => resolveLoadEnv({ ...base, PORT: '70000' }, {})).toThrow(/PORT/);
    expect(() => resolveLoadEnv({ ...base, SEED_BOT_COUNT: '0' }, {})).toThrow(/SEED_BOT_COUNT/);
    expect(() => resolveLoadEnv({ ...base, RL_SOCKET_CONNECT_PER_MIN_PER_IP: '0' }, {})).toThrow(
      /RL_SOCKET_CONNECT_PER_MIN_PER_IP/,
    );
    expect(() => resolveLoadEnv({ ...base, DW_E2E_CHANNEL: 'firefox' }, {})).toThrow(/DW_E2E_CHANNEL/);
    expect(() => resolveLoadEnv({ ...base, DW_LOAD_SERVER_URL: 'abc' }, {})).toThrow(/DW_LOAD_SERVER_URL/);
  });
});

describe('resolveTargets', () => {
  const env = resolveLoadEnv({}, { SEED_BOT_PASSWORD: PASSWORD, PORT: '3001', CLIENT_PORT: '5180' });

  it('mặc định localhost theo PORT/CLIENT_PORT', () => {
    expect(resolveTargets({ server: null, client: null }, env)).toEqual({
      serverUrl: 'http://localhost:3001',
      clientUrl: 'http://localhost:5180',
    });
  });

  it('tham số dòng lệnh > env DW_LOAD_*_URL > mặc định', () => {
    const withEnv = { ...env, serverUrl: 'http://10.0.0.2:3000', clientUrl: 'http://10.0.0.2:5173' };
    expect(resolveTargets({ server: null, client: null }, withEnv).serverUrl).toBe('http://10.0.0.2:3000');
    expect(resolveTargets({ server: 'http://x:1', client: 'http://y:2' }, withEnv)).toEqual({
      serverUrl: 'http://x:1',
      clientUrl: 'http://y:2',
    });
  });
});

describe('readServerEnvFile, redact', () => {
  it('đọc file .env; không có file → {}', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'dw-load-env-'));
    try {
      const file = path.join(dir, '.env');
      expect(readServerEnvFile(file)).toEqual({});
      writeFileSync(file, `PORT=3002\nSEED_BOT_PASSWORD="${PASSWORD}"\n`);
      expect(readServerEnvFile(file)).toEqual({ PORT: '3002', SEED_BOT_PASSWORD: PASSWORD });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('che mọi lần xuất hiện của bí mật', () => {
    expect(redact(`fill("${PASSWORD}") rồi ${PASSWORD}`, PASSWORD)).toBe('fill("***") rồi ***');
    expect(redact('không đổi', '')).toBe('không đổi');
  });
});
