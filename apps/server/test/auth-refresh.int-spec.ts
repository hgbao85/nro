// P1-20: refresh xoay vòng + phát hiện dùng lại (NT1-10, D-12, D-43), đăng xuất (NT1-50, D-30),
// bảo trì và tài khoản bị cấm kiểm TRƯỚC khi xoay (NT1-12 phần REST, D-14, D-31, D-43).
import { createHmac } from 'node:crypto';
import type { Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { DomainEvent } from '../src/common/events/domain-events';
import { DomainEventBus } from '../src/common/events/domain-event-bus';
import { revokedSessionKey } from '../src/common/guards/revoked-session';
import { PrismaService } from '../src/infra/prisma/prisma.service';
import { RedisService } from '../src/infra/redis/redis.service';
import { AuditService } from '../src/modules/audit/audit.service';
import { sha256Hex } from '../src/modules/auth/refresh-token';
import {
  errorCodeOf,
  genOf,
  http,
  login,
  logout,
  newUser,
  refresh,
  refreshSetCookie,
  refreshTokenOf,
  registered,
  RELAXED_AUTH_ENV,
  sidOf,
} from './support/auth-http';
import { accessTokenParts } from './support/access-token-claims';
import { failNextMultiExec } from './support/redis-faults';
import { resetTestData } from './support/reset-test-data';
import { createTestApp, type TestApp } from './support/test-app';
import { waitFor } from './support/wait-for';

let t: TestApp;
let prisma: PrismaService;
let redis: Redis;
const events: DomainEvent[] = [];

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

const sessionOf = (sid: string) =>
  prisma.authSession.findUniqueOrThrow({
    where: { id: sid },
    select: { currentGen: true, refreshTokenHash: true, revokedAt: true, revokeReason: true, expiresAt: true },
  });

async function loggedIn(rememberMe: boolean) {
  const { user, accountId } = await registered(t.app, newUser('rf'));
  const res = await login(t.app, user.username, user.password, rememberMe);
  return {
    user,
    accountId,
    token: refreshTokenOf(res),
    accessToken: (res.body as { accessToken: string }).accessToken,
  };
}

/** Sửa 1 ký tự cuối của token (đổi mac). */
const flipLast = (token: string) => `${token.slice(0, -1)}${token.endsWith('A') ? 'B' : 'A'}`;

describe('POST /api/auth/refresh — xoay vòng (NT1-10)', () => {
  it('định dạng v1.{sid}.{gen}.{nonce}.{mac} 129–138 ký tự; mỗi lần gen +1; DB chỉ giữ currentGen + SHA-256 token hiện hành', async () => {
    const { accountId, token } = await loggedIn(true);
    expect(token).toMatch(/^v1\.[0-9a-f-]{36}\.0\.[A-Za-z0-9_-]{43}\.[A-Za-z0-9_-]{43}$/);
    expect(token.length).toBeGreaterThanOrEqual(129);
    expect(token.length).toBeLessThanOrEqual(138);
    let current = token;
    for (let gen = 1; gen <= 3; gen += 1) {
      const res = await refresh(t.app, current);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        accessToken: expect.any(String),
        account: expect.objectContaining({ id: accountId }),
      });
      current = refreshTokenOf(res);
      expect(genOf(current)).toBe(gen);
      const { claims } = accessTokenParts((res.body as { accessToken: string }).accessToken);
      expect([claims.sid, claims.exp - claims.iat]).toEqual([sidOf(token), 900]); // access token mới 15 phút
      expect(sidOf(current)).toBe(sidOf(token));
      const row = await sessionOf(sidOf(token));
      expect(row.currentGen).toBe(gen);
      expect(row.refreshTokenHash).toBe(sha256Hex(current));
    }
  });

  it('ghi nhớ: mỗi lần xoay Max-Age = thời gian còn lại của phiên (không gia hạn); không ghi nhớ: cookie phiên', async () => {
    const remembered = await loggedIn(true);
    const sid = sidOf(remembered.token);
    await prisma.authSession.update({ where: { id: sid }, data: { expiresAt: new Date(Date.now() + 3_600_000) } });
    const res = await refresh(t.app, remembered.token);
    const maxAge = Number(/Max-Age=(\d+)/.exec(refreshSetCookie(res) ?? '')?.[1]);
    expect(maxAge).toBeGreaterThan(3590);
    expect(maxAge).toBeLessThanOrEqual(3600);
    expect((await sessionOf(sid)).expiresAt.getTime()).toBeLessThan(Date.now() + 3_600_001);

    const session = await loggedIn(false);
    const r2 = await refresh(t.app, session.token);
    expect(r2.status).toBe(200);
    expect(refreshSetCookie(r2)).not.toMatch(/Max-Age|Expires/);
    // Server tự từ chối sau 12 giờ dù trình duyệt còn giữ cookie phiên.
    await prisma.authSession.update({
      where: { id: sidOf(session.token) },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const expired = await refresh(t.app, refreshTokenOf(r2));
    expect([expired.status, errorCodeOf(expired)]).toEqual([401, 'REFRESH_INVALID']);
    expect(refreshSetCookie(expired)).toBe('dw_rt=; Path=/api/auth; Max-Age=0; HttpOnly; SameSite=Strict');
  });

  it('trình lại token thế hệ cũ bất kỳ (gen 0 sau 3 lần xoay, hoặc N−1) → 401, thu hồi cả sid (TOKEN_REUSE), audit, kick', async () => {
    for (const back of [3, 1]) {
      const { accountId, token } = await loggedIn(true);
      const tokens = [token];
      for (let i = 0; i < 3; i += 1) tokens.push(refreshTokenOf(await refresh(t.app, tokens[i] ?? '')));
      const sid = sidOf(token);
      events.length = 0;
      const reused = await refresh(t.app, tokens[3 - back] ?? '');
      expect([reused.status, errorCodeOf(reused)]).toEqual([401, 'REFRESH_INVALID']);
      const row = await sessionOf(sid);
      expect(row.revokedAt).not.toBeNull();
      expect(row.revokeReason).toBe('TOKEN_REUSE');
      expect(await redis.exists(revokedSessionKey(sid))).toBe(1);
      expect(events).toEqual([{ type: 'SessionRevoked', sids: [sid], reason: 'TOKEN_REUSE' }]);
      const latest = await refresh(t.app, tokens[3] ?? '');
      expect([latest.status, errorCodeOf(latest)]).toEqual([401, 'REFRESH_INVALID']);
      await t.app.get(AuditService).flush();
      const audit = await prisma.auditLog.findMany({
        where: { actorAccountId: accountId, action: 'auth.refresh.reuse_detected' },
      });
      expect(audit).toHaveLength(1);
      expect(audit[0]?.targetId).toBe(sid);
    }
  });

  it('dùng lại token khi Redis lỗi đúng lúc ghi auth:revoked:sid → vẫn 401 REFRESH_INVALID, access token bị chặn ngay', async () => {
    const { token, accessToken } = await loggedIn(false);
    const next = refreshTokenOf(await refresh(t.app, token));
    const sid = sidOf(token);
    events.length = 0;
    failNextMultiExec(redis);
    const reused = await refresh(t.app, token);
    expect([reused.status, errorCodeOf(reused)]).toEqual([401, 'REFRESH_INVALID']);
    expect(events).toEqual([{ type: 'SessionRevoked', sids: [sid], reason: 'TOKEN_REUSE' }]);
    const me = await http(t.app).get('/api/auth/me').set('Authorization', `Bearer ${accessToken}`);
    expect([me.status, errorCodeOf(me)]).toEqual([401, 'AUTH_INVALID']);
    expect(errorCodeOf(await refresh(t.app, next))).toBe('REFRESH_INVALID');
    await waitFor(async () => (await redis.exists(revokedSessionKey(sid))) === 1, 5000);
  });

  it('2 request song song cùng một token → đúng 1 request 200, request kia 401 và phiên bị thu hồi', async () => {
    const { token } = await loggedIn(false);
    const results = await Promise.all([refresh(t.app, token), refresh(t.app, token)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 401]);
    expect((await sessionOf(sidOf(token))).revokeReason).toBe('TOKEN_REUSE');
  });

  it('MAC sai (sửa 1 ký tự mac, sửa gen giữ mac, khoá khác) → 401 nhưng KHÔNG thu hồi; token thật vẫn refresh được', async () => {
    const { token } = await loggedIn(false);
    const [, sid = '', , nonce = ''] = token.split('.');
    const otherMac = createHmac('sha256', 'attacker-secret-0123456789abcdef')
      .update(`${sid}|0|${nonce}`)
      .digest('base64url');
    const forged = [flipLast(token), token.replace('.0.', '.1.'), `v1.${sid}.0.${nonce}.${otherMac}`, 'garbage'];
    for (const bad of forged) {
      const res = await refresh(t.app, bad);
      expect([res.status, errorCodeOf(res)]).toEqual([401, 'REFRESH_INVALID']);
      expect(refreshSetCookie(res)).toContain('Max-Age=0');
    }
    expect((await sessionOf(sid)).revokedAt).toBeNull();
    expect((await refresh(t.app, token)).status).toBe(200);
  });

  it('thiếu cookie → 401 REFRESH_INVALID; Origin thiếu hoặc lạ → 403 ORIGIN_FORBIDDEN, không xoay', async () => {
    const missing = await refresh(t.app, null);
    expect([missing.status, errorCodeOf(missing)]).toEqual([401, 'REFRESH_INVALID']);
    const { token } = await loggedIn(false);
    for (const origin of [null, 'http://evil.test']) {
      const res = await refresh(t.app, token, origin);
      expect([res.status, errorCodeOf(res)]).toEqual([403, 'ORIGIN_FORBIDDEN']);
      expect(res.headers['set-cookie']).toBeUndefined();
    }
    expect((await sessionOf(sidOf(token))).currentGen).toBe(0);
    expect((await refresh(t.app, token, 'http://127.0.0.1:5173')).status).toBe(200);
  });

  it('BANNED → 403 ACCOUNT_BANNED, không Set-Cookie, không xoay; gỡ cấm → chính token đó 200', async () => {
    const { accountId, token } = await loggedIn(true);
    await prisma.account.update({ where: { id: accountId }, data: { status: 'BANNED' } });
    const res = await refresh(t.app, token);
    expect([res.status, errorCodeOf(res)]).toEqual([403, 'ACCOUNT_BANNED']);
    expect(res.headers['set-cookie']).toBeUndefined();
    expect((await sessionOf(sidOf(token))).currentGen).toBe(0);
    await prisma.account.update({ where: { id: accountId }, data: { status: 'ACTIVE' } });
    expect((await refresh(t.app, token)).status).toBe(200);
  });
});

describe('MAINTENANCE_MODE=true + restart (NT1-12 phần REST auth, D-14, D-31, D-43)', () => {
  it('register, login, refresh của PLAYER, MODERATOR, GM → 503 MAINTENANCE (refresh không xoay); ADMIN vẫn vào; tắt bảo trì → token cũ 200', async () => {
    const player = await loggedIn(true);
    const admin = await loggedIn(true);
    await prisma.account.update({ where: { id: admin.accountId }, data: { role: 'ADMIN' } });
    const staff = await Promise.all(
      (['MODERATOR', 'GM'] as const).map(async (role) => {
        const s = await loggedIn(true);
        await prisma.account.update({ where: { id: s.accountId }, data: { role } });
        return s;
      }),
    );
    const maint = await createTestApp({ ...RELAXED_AUTH_ENV, MAINTENANCE_MODE: 'true' });
    try {
      const reg = await http(maint.app)
        .post('/api/auth/register')
        .send({
          ...newUser('m'),
          acceptTerms: true,
          termsVersion: '1.0',
        });
      expect([reg.status, errorCodeOf(reg)]).toEqual([503, 'MAINTENANCE']);
      const lp = await login(maint.app, player.user.username);
      expect([lp.status, errorCodeOf(lp)]).toEqual([503, 'MAINTENANCE']);
      expect(refreshSetCookie(lp)).toBeUndefined();
      expect((await login(maint.app, admin.user.username)).status).toBe(200);

      const rp = await refresh(maint.app, player.token);
      expect([rp.status, errorCodeOf(rp)]).toEqual([503, 'MAINTENANCE']);
      expect(rp.headers['set-cookie']).toBeUndefined();
      expect((await sessionOf(sidOf(player.token))).currentGen).toBe(0);
      expect((await refresh(maint.app, admin.token)).status).toBe(200);
      for (const s of staff) {
        const ls = await login(maint.app, s.user.username);
        expect([ls.status, errorCodeOf(ls)]).toEqual([503, 'MAINTENANCE']);
        const rs = await refresh(maint.app, s.token);
        expect([rs.status, errorCodeOf(rs), rs.headers['set-cookie']]).toEqual([503, 'MAINTENANCE', undefined]);
        expect((await sessionOf(sidOf(s.token))).currentGen).toBe(0);
      }
    } finally {
      await maint.close();
    }
    const after = await refresh(t.app, player.token);
    expect(after.status).toBe(200);
    expect(genOf(refreshTokenOf(after))).toBe(1);
  });
});

describe('POST /api/auth/logout (NT1-50, D-30)', () => {
  it('204 + xoá cookie; refresh lại 401; access token cũ 401 AUTH_INVALID ngay; SessionRevoked; phiên khác vẫn sống; gọi lại 204', async () => {
    const a = await loggedIn(false);
    const other = refreshTokenOf(await login(t.app, a.user.username, a.user.password, false));
    expect((await http(t.app).get('/api/auth/me').set('Authorization', `Bearer ${a.accessToken}`)).status).toBe(200);
    events.length = 0;
    const out = await logout(t.app, a.token);
    expect(out.status).toBe(204);
    expect(refreshSetCookie(out)).toBe('dw_rt=; Path=/api/auth; Max-Age=0; HttpOnly; SameSite=Strict');
    const sid = sidOf(a.token);
    expect(events).toEqual([{ type: 'SessionRevoked', sids: [sid], reason: 'LOGOUT' }]);
    expect((await sessionOf(sid)).revokeReason).toBe('LOGOUT');
    const ttl = await redis.ttl(revokedSessionKey(sid));
    expect(ttl).toBeGreaterThan(895);
    expect(ttl).toBeLessThanOrEqual(905);

    const again = await refresh(t.app, a.token);
    expect([again.status, errorCodeOf(again)]).toEqual([401, 'REFRESH_INVALID']);
    const me = await http(t.app).get('/api/auth/me').set('Authorization', `Bearer ${a.accessToken}`);
    expect([me.status, errorCodeOf(me)]).toEqual([401, 'AUTH_INVALID']);
    expect((await refresh(t.app, other)).status).toBe(200);
    expect((await logout(t.app, a.token)).status).toBe(204);
    await t.app.get(AuditService).flush();
    expect(await prisma.auditLog.count({ where: { action: 'auth.logout', actorAccountId: a.accountId } })).toBe(1);
  });

  it('cookie hỏng hoặc thiếu → vẫn 204, không thu hồi gì; thiếu/lạ Origin → 403', async () => {
    const { token } = await loggedIn(false);
    events.length = 0;
    expect((await logout(t.app, flipLast(token))).status).toBe(204);
    expect((await logout(t.app, null)).status).toBe(204);
    expect(events).toHaveLength(0);
    expect((await sessionOf(sidOf(token))).revokedAt).toBeNull();
    for (const origin of [null, 'http://evil.test']) {
      const res = await logout(t.app, token, origin);
      expect([res.status, errorCodeOf(res)]).toEqual([403, 'ORIGIN_FORBIDDEN']);
    }
    expect((await sessionOf(sidOf(token))).revokedAt).toBeNull();
  });
});
