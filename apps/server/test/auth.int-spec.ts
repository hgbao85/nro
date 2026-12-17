// P1-18, P1-19: đăng ký NT1-07, đăng nhập + cookie NT1-09/NT1-10. Guard JWT/role: auth-guards.int-spec.ts.
// "Từ chối trước khi hash" (NT1-07) đếm số lần gọi hashPassword/verifyPassword thật (vi.fn bọc hàm gốc, argon2id vẫn
// chạy): mọi ca bị từ chối phải không gọi lần nào. Log không chứa mật khẩu: password-reset.int-spec.ts.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { TERMS_VERSION } from '../prisma/seed';
import { PrismaService } from '../src/infra/prisma/prisma.service';
import { AuditService } from '../src/modules/audit/audit.service';
import { hashPassword, verifyPassword } from '../src/modules/auth/password-hasher';
import { sha256Hex } from '../src/modules/auth/refresh-token';
import { accessTokenParts } from './support/access-token-claims';
import {
  errorCodeOf,
  http,
  login,
  newUser,
  register,
  registerBody,
  registered,
  RELAXED_AUTH_ENV,
  refreshSetCookie,
  refreshTokenOf,
  sidOf,
  TEST_ORIGIN,
} from './support/auth-http';
import { resetTestData } from './support/reset-test-data';
import { createTestApp, type TestApp } from './support/test-app';

vi.mock('../src/modules/auth/password-hasher', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/modules/auth/password-hasher')>();
  return { ...actual, hashPassword: vi.fn(actual.hashPassword), verifyPassword: vi.fn(actual.verifyPassword) };
});

let t: TestApp;
let prisma: PrismaService;
const argonCalls = (): number =>
  vi.mocked(hashPassword).mock.calls.length + vi.mocked(verifyPassword).mock.calls.length;

beforeAll(async () => {
  await resetTestData();
  t = await createTestApp({ ...RELAXED_AUTH_ENV, LOGIN_MAX_FAILS: '1000' });
  prisma = t.app.get(PrismaService);
});
afterAll(async () => {
  await t.close();
});

const auditActions = async (accountId: string | null): Promise<string[]> => {
  await t.app.get(AuditService).flush();
  const rows = await prisma.auditLog.findMany({ where: { actorAccountId: accountId }, orderBy: { id: 'asc' } });
  return rows.map((r) => r.action);
};

describe('POST /api/auth/register (NT1-07)', () => {
  it('hợp lệ → 201 AuthResponse + cookie phiên gen 0; hash argon2id; lưu termsVersion/termsAcceptedAt; audit', async () => {
    const user = newUser('reg');
    const hashesBefore = vi.mocked(hashPassword).mock.calls.length;
    const res = await http(t.app)
      .post('/api/auth/register')
      .send({ ...registerBody(user), email: `  ${user.email.toUpperCase()} ` });
    expect(res.status).toBe(201);
    expect(vi.mocked(hashPassword).mock.calls.length - hashesBefore).toBe(1); // bộ đếm thấy đúng lần hash thật
    expect(Object.keys(res.body as object).sort()).toEqual(['accessToken', 'account']);
    const body = res.body as { accessToken: string; account: Record<string, unknown> };
    expect(body.account).toEqual({
      id: expect.any(String),
      username: user.username,
      email: user.email,
      role: 'PLAYER',
    });
    const cookie = refreshSetCookie(res) ?? '';
    expect(cookie).toMatch(/^dw_rt=v1\.[0-9a-f-]{36}\.0\.[A-Za-z0-9_-]{43}\.[A-Za-z0-9_-]{43}; /);
    expect(cookie).toContain('Path=/api/auth');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
    expect(cookie).not.toMatch(/Max-Age|Expires|Secure/);

    const id = String(body.account.id);
    const row = await prisma.account.findUniqueOrThrow({ where: { id }, omit: { passwordHash: false } });
    expect(row.passwordHash.startsWith('$argon2id$v=19$m=19456,t=2,p=1$')).toBe(true);
    expect(row.passwordHash).not.toContain(user.password);
    expect(row.termsVersion).toBe(TERMS_VERSION);
    expect(row.termsAcceptedAt).toBeInstanceOf(Date);
    const token = refreshTokenOf(res);
    const session = await prisma.authSession.findUniqueOrThrow({
      where: { id: sidOf(token) },
      select: { accountId: true, currentGen: true, rememberMe: true, refreshTokenHash: true, expiresAt: true },
    });
    expect(session).toMatchObject({
      accountId: id,
      currentGen: 0,
      rememberMe: false,
      refreshTokenHash: sha256Hex(token),
    });
    const hours = (session.expiresAt.getTime() - Date.now()) / 3_600_000;
    expect(hours).toBeGreaterThan(11.9);
    expect(hours).toBeLessThanOrEqual(12);
    expect(await auditActions(id)).toEqual(['auth.register']);

    const me = await http(t.app).get('/api/auth/me').set('Authorization', `Bearer ${body.accessToken}`);
    expect(me.status).toBe(200);
    expect(me.body).toEqual({ account: body.account });
    // Access token 15 phút (NT1-10): exp − iat = ACCESS_TOKEN_TTL_SEC mặc định 900.
    const { alg, claims } = accessTokenParts(body.accessToken);
    expect([alg, claims.sub, claims.sid, claims.role]).toEqual(['HS256', id, sidOf(token), 'PLAYER']);
    expect(claims.exp - claims.iat).toBe(900);
    expect(t.config.ACCESS_TOKEN_TTL_SEC).toBe(900);
  });

  it('sai luật → 400 VALIDATION_FAILED theo trường, bị chặn trước khi hash, không tạo tài khoản', async () => {
    const base = registerBody(newUser('val'));
    const cases: Array<[string, Record<string, unknown>]> = [
      ['username', { username: 'UpperCase' }],
      ['username', { username: 'abc' }],
      ['username', { username: 'a'.repeat(21) }],
      ['username', { username: 'bad-name' }],
      ['email', { email: 'not-an-email' }],
      ['email', { email: `${'a'.repeat(250)}@x.test` }],
      ['password', { password: 'short77' }],
      ['password', { password: 'p'.repeat(129) }],
      ['password', { password: 'p'.repeat(10_240) }],
      ['termsVersion', { termsVersion: 1 }],
      ['termsVersion', { termsVersion: '' }],
      ['termsVersion', { termsVersion: 'v'.repeat(33) }],
    ];
    const before = await prisma.account.count();
    const argonBefore = argonCalls();
    for (const [field, patch] of cases) {
      const started = Date.now();
      const res = await http(t.app)
        .post('/api/auth/register')
        .send({ ...base, ...patch });
      expect(res.status, JSON.stringify(patch).slice(0, 60)).toBe(400);
      expect(errorCodeOf(res)).toBe('VALIDATION_FAILED');
      const fields = (res.body as { error: { details: { fields: Record<string, string[]> } } }).error.details.fields;
      expect(Object.keys(fields)).toContain(field);
      expect(Date.now() - started).toBeLessThan(1000);
    }
    expect(argonCalls() - argonBefore).toBe(0);
    expect(await prisma.account.count()).toBe(before);
  });

  it('acceptTerms thiếu/false/"true" → 400 TERMS_NOT_ACCEPTED; termsVersion cũ → 409 TERMS_OUTDATED', async () => {
    const user = newUser('terms');
    const { acceptTerms: _drop, ...noTerms } = registerBody(user);
    const argonBefore = argonCalls();
    for (const body of [noTerms, { ...noTerms, acceptTerms: false }, { ...noTerms, acceptTerms: 'true' }]) {
      const res = await http(t.app).post('/api/auth/register').send(body);
      expect(res.status).toBe(400);
      expect(errorCodeOf(res)).toBe('TERMS_NOT_ACCEPTED');
    }
    const outdated = await http(t.app).post('/api/auth/register').send(registerBody(user, '0.9'));
    expect(outdated.status).toBe(409);
    expect(errorCodeOf(outdated)).toBe('TERMS_OUTDATED');
    expect(argonCalls() - argonBefore).toBe(0);
    expect(await prisma.account.count({ where: { email: user.email } })).toBe(0);
  });

  it('trường thừa (role, isAdmin, gold, id) → 400 trước khi hash, DB không có tài khoản', async () => {
    const user = newUser('extra');
    const argonBefore = argonCalls();
    for (const patch of [{ role: 'ADMIN' }, { isAdmin: true }, { gold: 999 }, { id: user.username }]) {
      const res = await http(t.app)
        .post('/api/auth/register')
        .send({ ...registerBody(user), ...patch });
      expect(res.status).toBe(400);
      expect(errorCodeOf(res)).toBe('VALIDATION_FAILED');
    }
    expect(argonCalls() - argonBefore).toBe(0);
    expect(await prisma.account.count({ where: { email: user.email } })).toBe(0);
  });

  it('trùng (tuần tự): email khác hoa thường → 409 EMAIL_TAKEN; username trùng → 409 USERNAME_TAKEN; không hash', async () => {
    const { user } = await registered(t.app, newUser('dup'));
    const argonBefore = argonCalls();
    const sameEmail = { ...newUser('dup'), email: user.email.toUpperCase() };
    const r1 = await register(t.app, sameEmail);
    expect([r1.status, errorCodeOf(r1)]).toEqual([409, 'EMAIL_TAKEN']);
    const r2 = await register(t.app, { ...newUser('dup'), username: user.username });
    expect([r2.status, errorCodeOf(r2)]).toEqual([409, 'USERNAME_TAKEN']);
    expect(argonCalls() - argonBefore).toBe(0);
  });

  it('10 request song song cùng email → đúng 1 tài khoản (unique index); 10 request trùng tên đăng nhập → đúng 1', async () => {
    const email = newUser('par').email;
    const byEmail = await Promise.all(Array.from({ length: 10 }, () => register(t.app, { ...newUser('par'), email })));
    expect(byEmail.filter((r) => r.status === 201)).toHaveLength(1);
    expect(byEmail.filter((r) => r.status === 409 && errorCodeOf(r) === 'EMAIL_TAKEN')).toHaveLength(9);
    expect(await prisma.account.count({ where: { email } })).toBe(1);

    const username = newUser('pu').username;
    const byName = await Promise.all(Array.from({ length: 10 }, () => register(t.app, { ...newUser('pu'), username })));
    expect(byName.filter((r) => r.status === 201)).toHaveLength(1);
    expect(byName.filter((r) => errorCodeOf(r) === 'USERNAME_TAKEN')).toHaveLength(9);
  });

  it('Origin lạ → 403 ORIGIN_FORBIDDEN; Origin hợp lệ hoặc thiếu Origin → được', async () => {
    const res = await http(t.app)
      .post('/api/auth/register')
      .set('Origin', 'http://evil.test')
      .send(registerBody(newUser()));
    expect([res.status, errorCodeOf(res)]).toEqual([403, 'ORIGIN_FORBIDDEN']);
    const ok = await http(t.app).post('/api/auth/register').set('Origin', TEST_ORIGIN).send(registerBody(newUser()));
    expect(ok.status).toBe(201);
  });
});

describe('POST /api/auth/login (NT1-09, NT1-10 cookie)', () => {
  it('đăng nhập bằng username rồi email (gõ hoa + khoảng trắng); ghi nhớ → Max-Age 30 ngày, không → cookie phiên', async () => {
    const { user, accountId } = await registered(t.app, newUser('login'));
    const byName = await login(t.app, `  ${user.username.toUpperCase()} `, user.password, true);
    expect(byName.status).toBe(200);
    expect(byName.body).toEqual({
      accessToken: expect.any(String),
      account: expect.objectContaining({ id: accountId }),
    });
    expect(refreshSetCookie(byName)).toMatch(/; Max-Age=2592000$/);
    const { claims } = accessTokenParts((byName.body as { accessToken: string }).accessToken);
    expect([claims.sub, claims.sid, claims.exp - claims.iat]).toEqual([accountId, sidOf(refreshTokenOf(byName)), 900]);
    const byEmail = await login(t.app, user.email.toUpperCase(), user.password, false);
    expect(byEmail.status).toBe(200);
    expect(refreshSetCookie(byEmail)).not.toMatch(/Max-Age|Expires/);
    const rows = await prisma.authSession.findMany({
      where: { accountId },
      select: { rememberMe: true, currentGen: true },
    });
    expect(rows).toHaveLength(3); // đăng ký + 2 lần đăng nhập
    expect(rows.every((r) => r.currentGen === 0)).toBe(true);
    expect(await auditActions(accountId)).toEqual(['auth.register', 'auth.login.success', 'auth.login.success']);
  });

  it('sai mật khẩu và tài khoản không tồn tại: cùng 401 INVALID_CREDENTIALS, cùng body, thời gian tương đương', async () => {
    const { user } = await registered(t.app, newUser('same'));
    const timeOf = async (loginValue: string) => {
      const started = process.hrtime.bigint();
      const res = await login(t.app, loginValue, 'wrong-password-1');
      return { res, ms: Number(process.hrtime.bigint() - started) / 1e6 };
    };
    const known: number[] = [];
    const unknown: number[] = [];
    for (let i = 0; i < 6; i += 1) {
      const a = await timeOf(user.username);
      const b = await timeOf(`ghost_${i}_${user.username}`.slice(0, 20));
      expect(a.res.status).toBe(401);
      expect(b.res.status).toBe(401);
      expect(b.res.body).toEqual(a.res.body);
      expect(errorCodeOf(a.res)).toBe('INVALID_CREDENTIALS');
      known.push(a.ms);
      unknown.push(b.ms);
    }
    const median = (xs: number[]) => [...xs].sort((x, y) => x - y)[Math.floor(xs.length / 2)] ?? 0;
    expect(median(unknown)).toBeGreaterThan(median(known) * 0.4); // hash giả vẫn chạy argon2 verify
    const ghostAudit = await prisma.auditLog.findFirst({ where: { action: 'auth.login.fail', actorAccountId: null } });
    expect(JSON.stringify(ghostAudit?.metadata ?? {})).not.toContain('ghost_');
  });

  it('mật khẩu > 128 → 400 trước khi hash; BANNED: đúng mật khẩu → 403, sai → 401; Origin lạ → 403', async () => {
    const { user, accountId } = await registered(t.app, newUser('ban'));
    const argonBefore = argonCalls();
    const long = await login(t.app, user.username, 'p'.repeat(129));
    expect([long.status, errorCodeOf(long)]).toEqual([400, 'VALIDATION_FAILED']);
    expect(argonCalls() - argonBefore).toBe(0);
    await prisma.account.update({ where: { id: accountId }, data: { status: 'BANNED' } });
    const banned = await login(t.app, user.username);
    expect([banned.status, errorCodeOf(banned)]).toEqual([403, 'ACCOUNT_BANNED']);
    expect(refreshSetCookie(banned)).toBeUndefined();
    const wrong = await login(t.app, user.username, 'not-the-password');
    expect([wrong.status, errorCodeOf(wrong)]).toEqual([401, 'INVALID_CREDENTIALS']);
    const evil = await http(t.app)
      .post('/api/auth/login')
      .set('Origin', 'http://evil.test')
      .send({ login: user.username, password: user.password, rememberMe: false });
    expect([evil.status, errorCodeOf(evil)]).toEqual([403, 'ORIGIN_FORBIDDEN']);
  });

  it('COOKIE_SECURE=true → cookie có Secure', async () => {
    const secure = await createTestApp({ ...RELAXED_AUTH_ENV, COOKIE_SECURE: 'true' });
    try {
      const res = await register(secure.app, newUser('sec'));
      expect(refreshSetCookie(res)).toMatch(/; Secure$/);
    } finally {
      await secure.close();
    }
  });
});
