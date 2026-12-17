// P1-19: khoá tạm đăng nhập theo tài khoản (NT1-08, D-13, D-44) và rate limit IP của route auth (NT1-09).
// Thời gian trôi được giả lập bằng PEXPIRE trên key Redis thật (cửa sổ/khoá tính bằng phút trong env).
import type { AddressInfo } from 'node:net';
import type { Redis } from 'ioredis';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/infra/prisma/prisma.service';
import { RedisService } from '../src/infra/redis/redis.service';
import { AuditService } from '../src/modules/audit/audit.service';
import { LOGIN_BUSY_RETRY_AFTER_SEC, lockoutKeys } from '../src/modules/auth/login-lockout.service';
import {
  errorCodeOf,
  genOf,
  login,
  newUser,
  refresh,
  register,
  registered,
  RELAXED_AUTH_ENV,
  refreshTokenOf,
} from './support/auth-http';
import { resetTestData } from './support/reset-test-data';
import { createTestApp, type TestApp } from './support/test-app';

let t: TestApp;
let redis: Redis;
const WRONG = 'definitely-wrong-pw';

beforeAll(async () => {
  await resetTestData();
  t = await createTestApp(RELAXED_AUTH_ENV);
  redis = t.app.get(RedisService).client;
});
afterAll(async () => {
  await t.close();
});

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const accountKeys = (accountId: string) => lockoutKeys({ kind: 'account', accountId });

async function failTimes(loginValue: string, n: number, app = t): Promise<void> {
  for (let i = 0; i < n; i += 1) {
    const res = await login(app.app, loginValue, WRONG);
    expect([res.status, errorCodeOf(res)]).toEqual([401, 'INVALID_CREDENTIALS']);
  }
}

describe('Khoá tạm theo tài khoản (NT1-08)', () => {
  it('5 lần sai → lần 6 (kể cả đúng mật khẩu) 429 TOO_MANY_ATTEMPTS + Retry-After; hết khoá thì vào được', async () => {
    const { user, accountId } = await registered(t.app, newUser('lock'));
    await failTimes(user.username, 5);
    const locked = await login(t.app, user.username);
    expect([locked.status, errorCodeOf(locked)]).toEqual([429, 'TOO_MANY_ATTEMPTS']);
    const retryAfter = Number(locked.headers['retry-after']);
    expect(retryAfter).toBeGreaterThan(890);
    expect(retryAfter).toBeLessThanOrEqual(900);
    const keys = accountKeys(accountId);
    expect(await redis.pttl(keys.lock)).toBeGreaterThan(890_000);
    expect(await redis.exists(keys.fail)).toBe(0);
    expect(await redis.exists(keys.attempts)).toBe(0);
    // đổi sang email vẫn cùng khoá
    expect(errorCodeOf(await login(t.app, user.email))).toBe('TOO_MANY_ATTEMPTS');

    await redis.pexpire(keys.lock, 20); // giả lập hết 15 phút
    await sleep(60);
    expect((await login(t.app, user.username)).status).toBe(200);

    await t.app.get(AuditService).flush();
    const actions = await t.app.get(PrismaService).auditLog.findMany({
      where: { actorAccountId: accountId, action: { startsWith: 'auth.login' } },
      select: { action: true },
    });
    const count = (a: string) => actions.filter((r) => r.action === a).length;
    expect([count('auth.login.fail'), count('auth.login.locked'), count('auth.login.success')]).toEqual([5, 1, 1]);
  });

  it('chuỗi 4 sai → 1 đúng → 4 sai: không bị khoá (đúng thì reset bộ đếm)', async () => {
    const { user, accountId } = await registered(t.app, newUser('reset'));
    await failTimes(user.username, 4);
    expect((await login(t.app, user.username)).status).toBe(200);
    expect(await redis.exists(accountKeys(accountId).fail)).toBe(0);
    await failTimes(user.username, 4);
    expect((await login(t.app, user.username)).status).toBe(200);
  });

  it('3 sai rồi 1 đúng + 1 sai song song (A-180): không khoá, lần đăng nhập sau vẫn 200', async () => {
    for (let round = 0; round < 3; round += 1) {
      const { user, accountId } = await registered(t.app, newUser('race'));
      await failTimes(user.username, 3);
      const [ok, wrong] = await Promise.all([login(t.app, user.username), login(t.app, user.username, WRONG)]);
      expect([ok.status, wrong.status]).toEqual([200, 401]);
      const keys = accountKeys(accountId);
      expect(await redis.exists(keys.lock)).toBe(0);
      expect(await redis.exists(keys.attempts)).toBe(0);
      expect((await login(t.app, user.username)).status).toBe(200);
    }
  });

  it('đăng nhập đúng song song không đặt khoá; lần bị chặn (đang verify đủ chỗ) chỉ Retry-After ngắn', async () => {
    const { user, accountId } = await registered(t.app, newUser('para'));
    const results = await Promise.all(Array.from({ length: 7 }, () => login(t.app, user.username)));
    expect(results.filter((r) => r.status === 200).length).toBeGreaterThanOrEqual(5);
    for (const r of results.filter((x) => x.status !== 200)) {
      expect([r.status, errorCodeOf(r), r.headers['retry-after']]).toEqual([
        429,
        'TOO_MANY_ATTEMPTS',
        String(LOGIN_BUSY_RETRY_AFTER_SEC),
      ]);
    }
    expect(await redis.exists(accountKeys(accountId).lock)).toBe(0);
    expect(await redis.exists(accountKeys(accountId).attempts)).toBe(0);
    expect((await login(t.app, user.username)).status).toBe(200);
  });

  it('cửa sổ cố định tính từ lần sai đầu: 4 sai, quá cửa sổ, sai thêm 1 → không khoá', async () => {
    const { user, accountId } = await registered(t.app, newUser('window'));
    await failTimes(user.username, 4);
    const { fail } = accountKeys(accountId);
    const ttl = await redis.pttl(fail);
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(15 * 60_000);
    await redis.pexpire(fail, 20);
    await sleep(60);
    await failTimes(user.username, 1);
    expect(await redis.get(fail)).toBe('1');
    expect((await login(t.app, user.username)).status).toBe(200);
  });

  it('khoá theo tài khoản dù đổi IP (127.0.0.1 và ::1)', async ({ annotate }) => {
    const { user } = await registered(t.app, newUser('ip'));
    const server = await t.app.listen(0);
    const { port } = server.address() as AddressInfo;
    const via = (host: string) => request(`http://${host}:${port}`);
    const attempt = (host: string, password: string) =>
      via(host).post('/api/auth/login').send({ login: user.username, password, rememberMe: false });
    let v6 = true;
    try {
      await via('[::1]').get('/health');
    } catch {
      v6 = false; // máy không có IPv6 loopback: vẫn kiểm khoá qua 127.0.0.1, nhưng ghi rõ vế đổi IP chưa được kiểm
      await annotate('Không có IPv6 loopback (::1): vế "đổi IP" của NT1-08 chưa được kiểm trên máy này', 'warning');
    }
    const hosts = v6 ? ['127.0.0.1', '[::1]'] : ['127.0.0.1'];
    for (let i = 0; i < 5; i += 1)
      expect((await attempt(hosts[i % hosts.length] ?? '127.0.0.1', WRONG)).status).toBe(401);
    const res = await attempt(hosts[hosts.length - 1] ?? '127.0.0.1', user.password);
    expect([res.status, errorCodeOf(res)]).toEqual([429, 'TOO_MANY_ATTEMPTS']);
  });

  it('tài khoản không tồn tại cũng bị khoá giả lập nx, phản hồi y như tài khoản thật', async () => {
    const ghost = newUser('ghost');
    await failTimes(ghost.username, 5);
    const res = await login(t.app, ghost.username, WRONG);
    expect([res.status, errorCodeOf(res)]).toEqual([429, 'TOO_MANY_ATTEMPTS']);
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(890);
    const { lock } = lockoutKeys({ kind: 'unknown', loginKey: ghost.username });
    expect(lock).toMatch(/^auth:lock:acc:nx:[0-9a-f]{64}$/);
    expect(await redis.exists(lock)).toBe(1);
  });

  it('20 lần sai song song: chỉ LOGIN_MAX_FAILS lần được kiểm mật khẩu, khoá 1 lần, mật khẩu đúng sau đó 429', async () => {
    const { user, accountId } = await registered(t.app, newUser('burst'));
    const results = await Promise.all(Array.from({ length: 20 }, () => login(t.app, user.username, WRONG)));
    const tally = (code: string) => results.filter((r) => errorCodeOf(r) === code).length;
    expect([tally('INVALID_CREDENTIALS'), tally('TOO_MANY_ATTEMPTS')]).toEqual([5, 15]);
    for (const r of results.filter((x) => x.status === 429)) {
      expect(Number(r.headers['retry-after'])).toBeGreaterThan(0);
    }
    const res = await login(t.app, user.username);
    expect([res.status, errorCodeOf(res)]).toEqual([429, 'TOO_MANY_ATTEMPTS']);
    expect(await redis.pttl(accountKeys(accountId).lock)).toBeGreaterThan(890_000);
    await t.app.get(AuditService).flush();
    const locked = await t.app
      .get(PrismaService)
      .auditLog.count({ where: { actorAccountId: accountId, action: 'auth.login.locked' } });
    expect(locked).toBe(1);
  });

  it('đang khoá tạm: refresh bằng cookie của phiên đã đăng nhập trước vẫn 200 và xoay token (D-44)', async () => {
    const { user } = await registered(t.app, newUser('d44'));
    const before = refreshTokenOf(await login(t.app, user.username, user.password, true));
    await failTimes(user.username, 5);
    expect(errorCodeOf(await login(t.app, user.username))).toBe('TOO_MANY_ATTEMPTS');
    const res = await refresh(t.app, before);
    expect(res.status).toBe(200);
    expect(genOf(refreshTokenOf(res))).toBe(1);
  });

  it('ngưỡng đổi được qua env: LOGIN_MAX_FAILS=2, LOGIN_FAIL_WINDOW_MIN=1, LOGIN_LOCK_MIN=1', async () => {
    const strict = await createTestApp({
      ...RELAXED_AUTH_ENV,
      LOGIN_MAX_FAILS: '2',
      LOGIN_FAIL_WINDOW_MIN: '1',
      LOGIN_LOCK_MIN: '1',
    });
    try {
      const { user, accountId } = await registered(strict.app, newUser('env'));
      const keys = accountKeys(accountId);
      await failTimes(user.username, 1, strict);
      const windowMs = await redis.pttl(keys.fail); // cửa sổ 1 phút thay cho 15 phút mặc định
      expect(windowMs).toBeGreaterThan(0);
      expect(windowMs).toBeLessThanOrEqual(60_000);
      await redis.pexpire(keys.fail, 20); // giả lập hết cửa sổ 1 phút
      await sleep(60);
      await failTimes(user.username, 1, strict);
      expect(await redis.get(keys.fail)).toBe('1'); // cửa sổ mới đếm lại từ 1: chưa khoá
      expect(await redis.exists(keys.lock)).toBe(0);
      await failTimes(user.username, 1, strict);
      const res = await login(strict.app, user.username);
      expect([res.status, errorCodeOf(res)]).toEqual([429, 'TOO_MANY_ATTEMPTS']);
      expect(Number(res.headers['retry-after'])).toBeLessThanOrEqual(60);
      expect(await redis.pttl(keys.lock)).toBeLessThanOrEqual(60_000);
    } finally {
      await strict.close();
    }
  });
});

describe('Rate limit IP của route auth (NT1-09)', () => {
  it('register / login / refresh vượt ngưỡng env → 429 RATE_LIMITED + Retry-After; X-Forwarded-For không né được', async () => {
    const { user, refreshToken } = await registered(t.app, newUser('rl'));
    await redis.del('rl:auth_register_ip:127.0.0.1', 'rl:auth_login_ip:127.0.0.1', 'rl:auth_refresh_ip:127.0.0.1');
    const env = { RL_REGISTER_PER_HOUR_PER_IP: '2', RL_LOGIN_PER_10MIN_PER_IP: '3', RL_REFRESH_PER_MIN_PER_IP: '2' };
    const strict = await createTestApp(env);
    try {
      const xff = (i: number) => `203.0.113.${i}`;
      for (let i = 0; i < 2; i += 1) expect((await register(strict.app, newUser('rl'))).status).toBe(201);
      const reg = await request(strict.app.getHttpServer())
        .post('/api/auth/register')
        .set('X-Forwarded-For', xff(1))
        .send({
          username: 'rl_extra',
          email: 'rl.extra@example.test',
          password: 'x'.repeat(8),
          acceptTerms: true,
          termsVersion: '1.0',
        });
      expect([reg.status, errorCodeOf(reg)]).toEqual([429, 'RATE_LIMITED']);
      expect(Number(reg.headers['retry-after'])).toBeGreaterThanOrEqual(1);

      for (let i = 0; i < 3; i += 1) await login(strict.app, user.username, WRONG);
      const lg = await request(strict.app.getHttpServer())
        .post('/api/auth/login')
        .set('X-Forwarded-For', xff(2))
        .send({ login: user.username, password: user.password, rememberMe: false });
      expect([lg.status, errorCodeOf(lg)]).toEqual([429, 'RATE_LIMITED']);
      expect(lg.headers['retry-after']).toBeDefined();

      const first = await refresh(strict.app, refreshToken);
      expect(first.status).toBe(200);
      expect((await refresh(strict.app, refreshTokenOf(first))).status).toBe(200);
      const rf = await refresh(strict.app, 'v1.bad').set('X-Forwarded-For', xff(3));
      expect([rf.status, errorCodeOf(rf)]).toEqual([429, 'RATE_LIMITED']);
      expect(rf.headers['set-cookie']).toBeUndefined(); // bị chặn trước khi đụng cookie
    } finally {
      await strict.close();
    }
  });
});
