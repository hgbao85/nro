// P1-21: quên / đặt lại mật khẩu qua Mailpit (NT1-11, D-13, D-30; QA AUTH-13..15). Socket đang mở bị kick sau khi đặt
// lại: gateway-session.int-spec.ts. Kèm kiểm log của cả luồng auth không chứa mật khẩu/token (NT1-07).
import type { Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { DomainEvent } from '../src/common/events/domain-events';
import { DomainEventBus } from '../src/common/events/domain-event-bus';
import { revokedSessionKey } from '../src/common/guards/revoked-session';
import { PrismaService } from '../src/infra/prisma/prisma.service';
import { RedisService } from '../src/infra/redis/redis.service';
import { AuditService } from '../src/modules/audit/audit.service';
import { LoginLockoutService, lockoutKeys } from '../src/modules/auth/login-lockout.service';
import { PasswordResetService } from '../src/modules/auth/password-reset.service';
import { sha256Hex } from '../src/modules/auth/refresh-token';
import {
  errorCodeOf,
  http,
  login,
  newUser,
  refresh,
  refreshTokenOf,
  registerBody,
  registered,
  RELAXED_AUTH_ENV,
  sidOf,
  type TestUser,
} from './support/auth-http';
import { countMessagesFor, messageIdsFor, resetLinkOf, waitForNewMessage } from './support/auth-mailpit';
import { captureAppLogs } from './support/log-capture';
import { failNextMultiExec } from './support/redis-faults';
import { resetTestData } from './support/reset-test-data';
import { createTestApp, type TestApp } from './support/test-app';
import { waitFor } from './support/wait-for';

let t: TestApp;
let prisma: PrismaService;
let redis: Redis;
const events: DomainEvent[] = [];
const NEW_PASSWORD = 'brand-new-secret-77';

beforeAll(async () => {
  await resetTestData();
  t = await createTestApp(RELAXED_AUTH_ENV);
  prisma = t.app.get(PrismaService);
  redis = t.app.get(RedisService).client;
  t.app.get(DomainEventBus).subscribe('SessionRevoked', (e) => events.push(e));
});
afterAll(async () => {
  await t.close();
});

const forgot = (email: string) => http(t.app).post('/api/auth/forgot-password').send({ email });
const reset = (token: string, newPassword = NEW_PASSWORD) =>
  http(t.app).post('/api/auth/reset-password').send({ token, newPassword });

/** Gửi quên mật khẩu, trả token trong ĐÚNG thư do yêu cầu này sinh ra (thư có ID mới, không đoán theo thời gian). */
async function requestToken(user: TestUser): Promise<string> {
  const before = await messageIdsFor(user.email);
  const res = await forgot(user.email);
  expect([res.status, res.body]).toEqual([200, { ok: true }]);
  await t.app.get(PasswordResetService).flush();
  const mail = await waitForNewMessage(user.email, before);
  return resetLinkOf(mail.text).token;
}

/** Hash của các token chưa dùng của tài khoản (yêu cầu mới nhất phải là token sống duy nhất). */
const liveTokenHashes = async (accountId: string): Promise<string[]> =>
  (await prisma.passwordResetToken.findMany({ where: { accountId, usedAt: null }, select: { tokenHash: true } })).map(
    (r) => r.tokenHash,
  );

describe('POST /api/auth/forgot-password + /api/auth/reset-password (NT1-11)', () => {
  it('mail tới Mailpit ≤ 5 s với link ${PUBLIC_APP_URL}/reset-password?token=<43>; DB chỉ lưu SHA-256, hạn 30 phút', async () => {
    const { user, accountId } = await registered(t.app, newUser('fp'));
    const started = Date.now();
    const res = await forgot(`  ${user.email.toUpperCase()} `);
    expect([res.status, res.body]).toEqual([200, { ok: true }]);
    const mail = await waitForNewMessage(user.email); // người nhận mới tinh: chưa có thư nào
    expect(Date.now() - started).toBeLessThan(5000);
    const { link, token } = resetLinkOf(mail.text);
    expect(link).toBe(`${t.config.PUBLIC_APP_URL}/reset-password?token=${token}`);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const rows = await prisma.passwordResetToken.findMany({
      where: { accountId },
      select: { tokenHash: true, expiresAt: true, usedAt: true },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.tokenHash).toBe(sha256Hex(token));
    const minutes = ((rows[0]?.expiresAt.getTime() ?? 0) - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(29.5);
    expect(minutes).toBeLessThanOrEqual(30);
  });

  it('email không tồn tại → phản hồi giống hệt (200, cùng body), không gửi thư', async () => {
    const ghost = newUser('nomail');
    const res = await forgot(ghost.email);
    expect([res.status, res.body]).toEqual([200, { ok: true }]);
    await t.app.get(PasswordResetService).flush();
    expect(await countMessagesFor(ghost.email)).toBe(0);
  });

  it('đặt lại → mật khẩu mới vào được, cũ 401; MỌI phiên bị thu hồi + auth:revoked:sid + SessionRevoked; audit', async () => {
    const { user, accountId, accessToken, refreshToken } = await registered(t.app, newUser('rp'));
    const second = refreshTokenOf(await login(t.app, user.username, user.password, true));
    for (let i = 0; i < 3; i += 1) await login(t.app, user.username, 'wrong-password-x'); // bộ đếm sai được gỡ sau reset
    const token = await requestToken(user);
    events.length = 0;
    const res = await reset(token);
    expect([res.status, res.body]).toEqual([200, { ok: true }]);

    const sids = [sidOf(refreshToken), sidOf(second)].sort();
    expect(events).toHaveLength(1);
    expect(events[0]?.type === 'SessionRevoked' && events[0].reason).toBe('PASSWORD_RESET');
    expect(events[0]?.type === 'SessionRevoked' ? [...events[0].sids].sort() : []).toEqual(sids);
    for (const sid of sids) {
      const row = await prisma.authSession.findUniqueOrThrow({ where: { id: sid }, select: { revokeReason: true } });
      expect(row.revokeReason).toBe('PASSWORD_RESET');
      expect(await redis.exists(revokedSessionKey(sid))).toBe(1);
    }
    expect(errorCodeOf(await refresh(t.app, second))).toBe('REFRESH_INVALID');
    const me = await http(t.app).get('/api/auth/me').set('Authorization', `Bearer ${accessToken}`);
    expect(errorCodeOf(me)).toBe('AUTH_INVALID');
    expect(await redis.exists(lockoutKeys({ kind: 'account', accountId }).fail)).toBe(0);

    expect(errorCodeOf(await login(t.app, user.username, user.password))).toBe('INVALID_CREDENTIALS');
    expect((await login(t.app, user.username, NEW_PASSWORD)).status).toBe(200);
    const row = await prisma.account.findUniqueOrThrow({
      where: { id: accountId },
      select: { passwordChangedAt: true },
    });
    expect(row.passwordChangedAt).toBeInstanceOf(Date);
    await t.app.get(AuditService).flush();
    const actions = (
      await prisma.auditLog.findMany({ where: { actorAccountId: accountId }, select: { action: true } })
    ).map((r) => r.action);
    expect(actions).toEqual(expect.arrayContaining(['auth.password_reset.request', 'auth.password_reset.complete']));
  });

  it('Redis lỗi đúng lúc ghi auth:revoked:sid: vẫn 200, access token cũ 401 ngay, SessionRevoked, key ghi lại sau', async () => {
    const { user, accessToken, refreshToken } = await registered(t.app, newUser('rb'));
    const sid = sidOf(refreshToken);
    const token = await requestToken(user);
    events.length = 0;
    failNextMultiExec(redis);
    const res = await reset(token);
    expect([res.status, res.body]).toEqual([200, { ok: true }]);
    expect(events).toEqual([{ type: 'SessionRevoked', sids: [sid], reason: 'PASSWORD_RESET' }]);
    const me = await http(t.app).get('/api/auth/me').set('Authorization', `Bearer ${accessToken}`);
    expect([me.status, errorCodeOf(me)]).toEqual([401, 'AUTH_INVALID']);
    await waitFor(async () => (await redis.exists(revokedSessionKey(sid))) === 1, 5000);
    expect(await redis.ttl(revokedSessionKey(sid))).toBeGreaterThan(890);
    expect((await login(t.app, user.username, NEW_PASSWORD)).status).toBe(200);
  });

  it('đặt lại commit sau khi mật khẩu cũ verify đúng, trước khi tạo phiên → 401, không phiên nào sống (A-182)', async () => {
    const { user, accountId } = await registered(t.app, newUser('rr'));
    const token = await requestToken(user);
    const lockout = t.app.get(LoginLockoutService);
    const settle = lockout.settle.bind(lockout);
    const spy = vi.spyOn(lockout, 'settle').mockImplementationOnce(async (ticket, correct) => {
      const outcome = await settle(ticket, correct);
      expect([correct, (await reset(token)).status]).toEqual([true, 200]); // đặt lại chen giữa verify và tạo phiên
      return outcome;
    });
    try {
      const res = await login(t.app, user.username, user.password);
      expect([res.status, errorCodeOf(res)]).toEqual([401, 'INVALID_CREDENTIALS']);
      expect(res.headers['set-cookie']).toBeUndefined();
    } finally {
      spy.mockRestore();
    }
    expect(await prisma.authSession.count({ where: { accountId, revokedAt: null } })).toBe(0);
    expect((await login(t.app, user.username, NEW_PASSWORD)).status).toBe(200);
  });

  it('3 yêu cầu quên mật khẩu đồng thời → chỉ còn đúng 1 token chưa dùng', async () => {
    const { user, accountId } = await registered(t.app, newUser('fc'));
    const responses = await Promise.all([forgot(user.email), forgot(user.email), forgot(user.email)]);
    expect(responses.map((r) => r.status)).toEqual([200, 200, 200]);
    await t.app.get(PasswordResetService).flush();
    expect(await prisma.passwordResetToken.count({ where: { accountId } })).toBe(3);
    expect(await prisma.passwordResetToken.count({ where: { accountId, usedAt: null } })).toBe(1);
  });

  it('token dùng lại, sửa 1 ký tự, hết hạn, hoặc cũ hơn token mới nhất → 400 RESET_TOKEN_INVALID', async () => {
    const { user, accountId } = await registered(t.app, newUser('rt'));
    const first = await requestToken(user);
    expect(await liveTokenHashes(accountId)).toEqual([sha256Hex(first)]);
    const latest = await requestToken(user);
    expect(latest).not.toBe(first);
    expect(await liveTokenHashes(accountId)).toEqual([sha256Hex(latest)]); // thư vừa đọc mang đúng token sống
    const old = await reset(first);
    expect([old.status, errorCodeOf(old)]).toEqual([400, 'RESET_TOKEN_INVALID']);
    const flipped = `${latest.slice(0, -1)}${latest.endsWith('A') ? 'B' : 'A'}`;
    expect(errorCodeOf(await reset(flipped))).toBe('RESET_TOKEN_INVALID');
    expect((await reset(latest)).status).toBe(200);
    expect(errorCodeOf(await reset(latest, 'another-pass-99'))).toBe('RESET_TOKEN_INVALID');

    const third = await requestToken(user);
    expect(await liveTokenHashes(accountId)).toEqual([sha256Hex(third)]);
    await prisma.passwordResetToken.updateMany({
      where: { accountId, usedAt: null },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect(errorCodeOf(await reset(third))).toBe('RESET_TOKEN_INVALID');
  });

  it('body sai: token không đủ 43 ký tự, mật khẩu ngoài 8–128 → 400 VALIDATION_FAILED', async () => {
    expect(errorCodeOf(await reset('short'))).toBe('VALIDATION_FAILED');
    expect(errorCodeOf(await reset('A'.repeat(43), 'short'))).toBe('VALIDATION_FAILED');
    expect(errorCodeOf(await reset('A'.repeat(43), 'p'.repeat(129)))).toBe('VALIDATION_FAILED');
    expect(errorCodeOf(await forgot('not-an-email'))).toBe('VALIDATION_FAILED');
  });
});

describe('Log không chứa mật khẩu rõ hay token (NT1-07; PROTOCOL.md mục 11.6)', () => {
  it('đăng ký, đăng nhập đúng/sai, body sai, quên + đặt lại mật khẩu ở mức log trace: không dòng nào chứa mật khẩu/token', async () => {
    const app = await createTestApp({ ...RELAXED_AUTH_ENV, LOG_LEVEL: 'trace' });
    const capture = await captureAppLogs(app.app);
    const secrets: string[] = [];
    try {
      const marks = ['Mk1-log-probe-7Q2x', 'Mk2-log-probe-8R3y', 'Mk3-log-probe-9S4z'] as const;
      const [first, wrong, renewed] = marks;
      const user = { ...newUser('logp'), password: first };
      const reg = await http(app.app).post('/api/auth/register').send(registerBody(user));
      expect(reg.status).toBe(201);
      const tooLong = await http(app.app)
        .post('/api/auth/register')
        .send({ ...registerBody(newUser('logp')), password: first.repeat(9), role: 'ADMIN' });
      expect(errorCodeOf(tooLong)).toBe('VALIDATION_FAILED');
      expect(errorCodeOf(await login(app.app, user.username, wrong))).toBe('INVALID_CREDENTIALS');
      const ok = await login(app.app, user.username, first, true);
      expect(ok.status).toBe(200);
      const before = await messageIdsFor(user.email);
      expect((await http(app.app).post('/api/auth/forgot-password').send({ email: user.email })).status).toBe(200);
      await app.app.get(PasswordResetService).flush();
      const { token } = resetLinkOf((await waitForNewMessage(user.email, before)).text);
      const bad = await http(app.app)
        .post('/api/auth/reset-password')
        .send({ token: 'A'.repeat(43), newPassword: renewed });
      expect(errorCodeOf(bad)).toBe('RESET_TOKEN_INVALID');
      const done = await http(app.app).post('/api/auth/reset-password').send({ token, newPassword: renewed });
      expect(done.status).toBe(200);
      const again = await login(app.app, user.username, renewed);
      expect(again.status).toBe(200);
      await app.app.get(AuditService).flush();
      secrets.push(...marks, token, refreshTokenOf(reg), refreshTokenOf(ok), refreshTokenOf(again));
      for (const res of [reg, ok, again]) secrets.push((res.body as { accessToken: string }).accessToken);
    } finally {
      capture.stop();
      await app.close();
    }
    const text = capture.text();
    expect(text).toContain('POST /api/auth/login 200'); // bộ bắt log thật sự nhận được log của các request trên
    expect(text).toContain('POST /api/auth/reset-password 200');
    for (const secret of secrets) expect(text.includes(secret), `log chứa ${secret.slice(0, 6)}…`).toBe(false);
  });
});

describe('Chống spam mail (QA AUTH-15, NT1-09)', () => {
  it('lần thứ 4 cho cùng email (kể cả email không tồn tại) và lần thứ 11 từ một IP → 429 RATE_LIMITED', async () => {
    await redis.del('rl:auth_forgot_ip:127.0.0.1', 'rl:auth_reset_ip:127.0.0.1');
    const strict = await createTestApp({}); // ngưỡng mặc định: 3/giờ/email, 10/giờ/IP, reset 10/giờ/IP
    try {
      const send = (email: string) => http(strict.app).post('/api/auth/forgot-password').send({ email });
      const ghost = newUser('spam').email;
      for (let i = 0; i < 3; i += 1) expect((await send(ghost)).status).toBe(200);
      const fourth = await send(ghost.toUpperCase());
      expect([fourth.status, errorCodeOf(fourth)]).toEqual([429, 'RATE_LIMITED']);
      expect(Number(fourth.headers['retry-after'])).toBeGreaterThanOrEqual(1);
      for (let i = 0; i < 6; i += 1) expect((await send(newUser(`ip${i}`).email)).status).toBe(200);
      const eleventh = await send(newUser('ip_last').email);
      expect([eleventh.status, errorCodeOf(eleventh)]).toEqual([429, 'RATE_LIMITED']);

      const resetOnce = () =>
        http(strict.app)
          .post('/api/auth/reset-password')
          .send({ token: 'A'.repeat(43), newPassword: NEW_PASSWORD });
      for (let i = 0; i < 10; i += 1) expect(errorCodeOf(await resetOnce())).toBe('RESET_TOKEN_INVALID');
      expect(errorCodeOf(await resetOnce())).toBe('RATE_LIMITED');
      await strict.app.get(PasswordResetService).flush();
    } finally {
      await strict.close();
    }
  });
});
