import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';
import { PrismaClient } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { loadConfig, redisDbIndexOf } from '../config/load-config';
import { restoreEnv, snapshotEnv, withPrismaEnvGuard } from './prisma-dotenv-guard';
import { PrismaService } from './prisma.service';

// Cổng 1 luôn đóng: test chỉ dựng client hoặc thử kết nối (thất bại nhanh), không bao giờ chạm DB thật.
const UNUSED_DB_URL = 'postgresql://dw:unused@127.0.0.1:1/guard_probe_test?connect_timeout=2';
const SERVER_ENV_FILE = resolve(__dirname, '..', '..', '..', '.env');

function envEntries(): [string, string | undefined][] {
  return Object.entries(process.env).sort(([a], [b]) => a.localeCompare(b));
}

describe('restoreEnv', () => {
  it('gỡ biến mới thêm và trả lại giá trị cũ của biến bị ghi đè hoặc bị xoá', () => {
    const env: NodeJS.ProcessEnv = { PATH: '/bin', REDIS_URL: 'redis://localhost:6379/1', DB: 'p$w' };
    const before = snapshotEnv(env);
    env.JWT_ACCESS_SECRET = 'from-dotenv';
    env.REDIS_URL = 'redis://localhost:6379/0';
    delete env.DB;
    const changed = restoreEnv(before, env);
    expect(changed.sort()).toEqual(['DB', 'JWT_ACCESS_SECRET', 'REDIS_URL']);
    expect(env).toEqual({ PATH: '/bin', REDIS_URL: 'redis://localhost:6379/1', DB: 'p$w' });
  });

  it('env không đổi → không đụng gì', () => {
    const env: NodeJS.ProcessEnv = { A: '1' };
    expect(restoreEnv(snapshotEnv(env), env)).toEqual([]);
    expect(env).toEqual({ A: '1' });
  });
});

describe('withPrismaEnvGuard', () => {
  it('trả env về như trước kể cả khi hàm dựng ném lỗi', () => {
    const env: NodeJS.ProcessEnv = { A: '1' };
    expect(() =>
      withPrismaEnvGuard(() => {
        env.LEAKED = 'x';
        throw new Error('boom');
      }, env),
    ).toThrow('boom');
    expect(env).toEqual({ A: '1' });
  });

  it('new PrismaClient() trong guard không thêm/đổi biến nào; cấu hình test vẫn dùng Redis DB 1 (AR-21)', async () => {
    const before = envEntries();
    const prisma = withPrismaEnvGuard(() => new PrismaClient({ datasourceUrl: UNUSED_DB_URL }));
    expect(envEntries()).toEqual(before);
    // Khởi động engine (kết nối thất bại vì cổng 1 đóng) cũng không nạp lại .env.
    await expect(prisma.$connect()).rejects.toThrow();
    expect(envEntries()).toEqual(before);
    expect(redisDbIndexOf(loadConfig({ ...process.env, NODE_ENV: 'test' }).REDIS_URL)).toBe(1);
    await prisma.$disconnect();
  }, 15_000);

  it('dựng PrismaService không thêm/đổi biến nào', async () => {
    const before = envEntries();
    const service = new PrismaService(loadConfig({ NODE_ENV: 'test', DATABASE_URL_TEST: UNUSED_DB_URL }));
    expect(envEntries()).toEqual(before);
    await service.$disconnect();
  });

  // Chứng minh guard cần thiết: khi apps/server/.env có biến chưa có trong env, new PrismaClient() trần nạp lại nó.
  const fileKeys = existsSync(SERVER_ENV_FILE) ? Object.keys(parseEnv(readFileSync(SERVER_ENV_FILE, 'utf8'))) : [];
  const missingKeys = fileKeys.filter((key) => process.env[key] === undefined);
  it.runIf(missingKeys.length > 0)(
    'đối chứng: new PrismaClient() không có guard nạp lại apps/server/.env',
    async () => {
      const before = snapshotEnv();
      const prisma = new PrismaClient({ datasourceUrl: UNUSED_DB_URL });
      const added = restoreEnv(before);
      expect(added).toEqual(expect.arrayContaining(missingKeys));
      await prisma.$disconnect();
    },
  );
});
