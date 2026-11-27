import { describe, expect, it } from 'vitest';
import { DEFAULT_DATABASE_URL, describeEndpoint, parseDatabaseUrl, resolveDatabaseUrl } from './database-url.mjs';
import { BootstrapError } from './errors.mjs';

describe('parseDatabaseUrl', () => {
  it('đọc host, cổng, user, database từ URL mặc định dev', () => {
    expect(parseDatabaseUrl(DEFAULT_DATABASE_URL)).toEqual({
      host: 'localhost',
      port: 5432,
      user: 'dw',
      database: 'dragonworld',
    });
  });

  it('cổng mặc định 5432, chấp nhận scheme postgres://', () => {
    expect(parseDatabaseUrl('postgres://dw:pw@db.internal/app')).toEqual({
      host: 'db.internal',
      port: 5432,
      user: 'dw',
      database: 'app',
    });
  });

  it('hỗ trợ IPv6 và ký tự mã hoá phần trăm', () => {
    expect(parseDatabaseUrl('postgresql://my%20user:p%40ss@[::1]:6543/my%2Ddb?schema=public')).toEqual({
      host: '::1',
      port: 6543,
      user: 'my user',
      database: 'my-db',
    });
    expect(describeEndpoint({ host: '::1', port: 6543 })).toBe('[::1]:6543');
    expect(describeEndpoint({ host: '127.0.0.1', port: 5432 })).toBe('127.0.0.1:5432');
  });

  it('thiếu user hoặc database thì dùng mặc định của Postgres', () => {
    expect(parseDatabaseUrl('postgresql://localhost:5432')).toEqual({
      host: 'localhost',
      port: 5432,
      user: 'postgres',
      database: 'postgres',
    });
  });

  it('URL sai: BootstrapError, không lộ mật khẩu trong thông điệp', () => {
    expect(() => parseDatabaseUrl('không phải url')).toThrow(BootstrapError);
    expect(() => parseDatabaseUrl('mysql://u:secretpw@localhost/db')).toThrow(/postgresql:\/\//);
    try {
      parseDatabaseUrl('mysql://u:secretpw@localhost/db');
    } catch (error) {
      expect(String(error)).not.toContain('secretpw');
      expect(error instanceof BootstrapError && error.hint).toContain('.env.example');
    }
  });
});

describe('resolveDatabaseUrl', () => {
  const fileVars = new Map([['DATABASE_URL', 'postgresql://dw:pw@localhost:5433/fromfile']]);

  it('biến môi trường của tiến trình được ưu tiên', () => {
    expect(resolveDatabaseUrl(fileVars, { DATABASE_URL: 'postgresql://x@h/fromenv' })).toEqual({
      url: 'postgresql://x@h/fromenv',
      source: 'process',
    });
  });

  it('không có trong môi trường thì lấy từ .env', () => {
    expect(resolveDatabaseUrl(fileVars, {})).toEqual({
      url: 'postgresql://dw:pw@localhost:5433/fromfile',
      source: 'file',
    });
    expect(resolveDatabaseUrl(fileVars, { DATABASE_URL: '  ' }).source).toBe('file');
  });

  it('không có ở đâu thì dùng mặc định dev', () => {
    expect(resolveDatabaseUrl(new Map(), {})).toEqual({ url: DEFAULT_DATABASE_URL, source: 'default' });
    expect(resolveDatabaseUrl(new Map([['DATABASE_URL', '']]), {}).source).toBe('default');
  });
});
