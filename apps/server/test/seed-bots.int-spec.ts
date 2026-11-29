// P1-25: `pnpm seed:bots` (DATABASE.md mục 11.3; D-20, D-46; NT1-41, TC-P1-CHAR-17). Chạy đúng script
// `prisma/seed-bots.ts` bằng tsx trong tiến trình con với NODE_ENV=test (DB `dragonworld_test`, không nạp `.env`).
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import * as path from 'node:path';
import { RACES } from '@dw/shared';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedBots } from '../prisma/seeds/bots.seed';
import { withPrismaEnvGuard } from '../src/infra/prisma/prisma-dotenv-guard';
import { PrismaService } from '../src/infra/prisma/prisma.service';
import { hashPassword, verifyPassword } from '../src/modules/auth/password-hasher';
import { createTestPlayer } from './support/player-fixtures';
import { resetTestData, SERVER_ROOT } from './support/reset-test-data';
import { createTestApp, type TestApp } from './support/test-app';
import { resolveTestTargets } from './support/test-targets';

const SCRIPT = path.join(SERVER_ROOT, 'prisma', 'seed-bots.ts');
const TSX_CLI = require.resolve('tsx/cli', { paths: [SERVER_ROOT] });
const PASSWORD = `t-${randomBytes(12).toString('base64url')}`; // sinh mỗi lượt, không hardcode
const RUN_TIMEOUT_MS = 120_000;

interface RunResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

function childEnv(overrides: Readonly<Record<string, string>>): NodeJS.ProcessEnv {
  const targets = resolveTestTargets();
  const env: NodeJS.ProcessEnv = { ...process.env };
  delete env.SEED_BOT_PASSWORD;
  delete env.SEED_BOT_COUNT;
  return {
    ...env,
    NODE_ENV: 'test',
    DATABASE_URL_TEST: targets.databaseUrl,
    REDIS_URL: targets.redisUrl,
    ...overrides,
  };
}

function runSeedBots(overrides: Readonly<Record<string, string>>): Promise<RunResult> {
  return new Promise((resolve) => {
    const options = { cwd: SERVER_ROOT, env: childEnv(overrides), timeout: RUN_TIMEOUT_MS };
    execFile(process.execPath, [TSX_CLI, SCRIPT], options, (err, stdout, stderr) => {
      const exitCode = err === null ? 0 : typeof err.code === 'number' ? err.code : 1;
      resolve({ exitCode, stdout, stderr });
    });
  });
}

const BOT_EMAIL = /^bot\d{3}@bots\.dragonworld\.local$/;

describe('pnpm seed:bots', () => {
  let db: PrismaClient;
  let t: TestApp;

  const bots = () =>
    db.account.findMany({
      where: { email: { endsWith: '@bots.dragonworld.local' } },
      orderBy: { username: 'asc' },
      include: { characters: { where: { deletedAt: null } } },
    });

  beforeAll(async () => {
    await resetTestData();
    db = withPrismaEnvGuard(() => new PrismaClient({ datasourceUrl: resolveTestTargets().databaseUrl }));
    t = await createTestApp({});
  });
  afterAll(async () => {
    await t?.close();
    await db?.$disconnect();
  });

  it(
    'thiếu SEED_BOT_PASSWORD → thoát mã khác 0, báo tên biến, không tạo gì',
    async () => {
      const res = await runSeedBots({});
      expect(res.exitCode).not.toBe(0);
      expect(res.stderr).toContain('SEED_BOT_PASSWORD');
      expect(await bots()).toHaveLength(0);
    },
    RUN_TIMEOUT_MS,
  );

  it(
    'NODE_ENV=production → từ chối, không in mật khẩu, không tạo gì',
    async () => {
      const res = await runSeedBots({ NODE_ENV: 'production', SEED_BOT_PASSWORD: PASSWORD });
      expect(res.exitCode).not.toBe(0);
      expect(res.stderr).toContain('production');
      expect(res.stdout + res.stderr).not.toContain(PASSWORD);
      expect(await bots()).toHaveLength(0);
    },
    RUN_TIMEOUT_MS,
  );

  it(
    'mặc định 20: bot001…bot020, mỗi tài khoản đúng 1 nhân vật Bot001…, mật khẩu từ env (argon2id)',
    async () => {
      const res = await runSeedBots({ SEED_BOT_PASSWORD: PASSWORD });
      expect(res.exitCode, res.stderr).toBe(0);
      expect(res.stdout + res.stderr).not.toContain(PASSWORD);
      const rows = await bots();
      expect(rows.map((a) => a.username)).toEqual(
        Array.from({ length: 20 }, (_, i) => `bot${String(i + 1).padStart(3, '0')}`),
      );
      for (const [i, a] of rows.entries()) {
        const no = String(i + 1).padStart(3, '0');
        expect(a).toMatchObject({
          usernameNormalized: `bot${no}`,
          email: `bot${no}@bots.dragonworld.local`,
          role: 'PLAYER',
        });
        expect(a.email).toMatch(BOT_EMAIL);
        expect(a.passwordHash.startsWith('$argon2id$v=19$m=19456,t=2,p=1$')).toBe(true);
        expect(a.characters).toHaveLength(1);
        const c = a.characters[0];
        const race = (['HUMAN', 'SPIRIT', 'BLOOD'] as const)[i % 3] ?? 'HUMAN';
        expect(c).toMatchObject({
          name: `Bot${no}`,
          nameNormalized: `bot${no}`,
          race,
          level: 1,
          mapId: 'dawn_village',
        });
        expect(c?.hp).toBe(RACES[race].baseStats.hp);
        expect((c?.appearance as { gender: string }).gender).toBe(i % 2 === 0 ? 'MALE' : 'FEMALE');
      }
      expect(await verifyPassword(rows[0]?.passwordHash ?? '', PASSWORD)).toBe(true);
    },
    RUN_TIMEOUT_MS,
  );

  it(
    'chạy lại không tạo trùng (cùng id); SEED_BOT_COUNT=22 chỉ thêm 2',
    async () => {
      const before = await bots();
      expect((await runSeedBots({ SEED_BOT_PASSWORD: PASSWORD })).exitCode).toBe(0);
      const again = await bots();
      expect(again.map((a) => [a.id, a.characters.map((c) => c.id)])).toEqual(
        before.map((a) => [a.id, a.characters.map((c) => c.id)]),
      );
      expect(await db.character.count()).toBe(20);
      expect((await runSeedBots({ SEED_BOT_PASSWORD: PASSWORD, SEED_BOT_COUNT: '22' })).exitCode).toBe(0);
      expect((await bots()).map((a) => a.characters.length)).toEqual(Array(22).fill(1));
    },
    RUN_TIMEOUT_MS,
  );

  it(
    'nhân vật bot đã xoá mềm → seed tạo lại đúng 1; tài khoản botNNN không phải bot (email khác) bị bỏ qua',
    async () => {
      const bot1 = (await bots())[0];
      if (bot1 === undefined) throw new Error('chưa có bot001');
      await db.character.updateMany({
        where: { accountId: bot1.id, deletedAt: null },
        data: { deletedAt: new Date(), nameNormalized: null, version: { increment: 1 } },
      });
      const stranger = await db.account.create({
        data: {
          username: 'bot023',
          usernameNormalized: 'bot023',
          email: 'nguoi_choi@example.test',
          passwordHash: 'unchanged-hash',
          termsVersion: '1.0',
          termsAcceptedAt: new Date(),
        },
      });
      const result = await seedBots(db, { count: 23, passwordHash: await hashPassword(PASSWORD) });
      expect(result).toEqual({
        createdAccounts: 0,
        updatedAccounts: 22,
        createdCharacters: 1,
        skippedUsernames: ['bot023'],
      });
      expect(await db.character.count({ where: { accountId: bot1.id, deletedAt: null, name: 'Bot001' } })).toBe(1);
      const untouched = await db.account.findUniqueOrThrow({
        where: { id: stranger.id },
        include: { characters: true },
      });
      expect([untouched.passwordHash, untouched.characters.length]).toEqual(['unchanged-hash', 0]);
    },
    RUN_TIMEOUT_MS,
  );

  it.each(['bot123', 'Bot_001', 'Bot001', 'BOT7'])(
    'người chơi tạo %s qua API → 400 NAME_RESERVED (người chơi không giả được bot)',
    async (name) => {
      const p = await createTestPlayer(t.app.get(PrismaService), t.config);
      const res = await request(t.app.getHttpServer())
        .post('/api/characters')
        .set('Authorization', p.bearer)
        .send({ name, race: 'HUMAN', appearance: { gender: 'MALE', hairStyle: 0, hairColor: 0, outfitColor: 0 } });
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: { code: 'NAME_RESERVED', message: expect.any(String) } });
    },
  );
});
