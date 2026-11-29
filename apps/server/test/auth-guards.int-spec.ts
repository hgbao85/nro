// P1-20: guard JWT + role + @CurrentAuth qua route thử (hợp đồng C2), GET /api/auth/me (TC-P1-AUTH-18, 21).
import { JwtService } from '@nestjs/jwt';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { revokedSessionKey } from '../src/common/guards/revoked-session';
import { PrismaService } from '../src/infra/prisma/prisma.service';
import { RedisService } from '../src/infra/redis/redis.service';
import { errorCodeOf, http, registered, RELAXED_AUTH_ENV, sidOf } from './support/auth-http';
import { AuthProbeModule } from './support/auth-probe.module';
import { resetTestData } from './support/reset-test-data';
import { createTestApp, type TestApp } from './support/test-app';

let t: TestApp;
let prisma: PrismaService;

beforeAll(async () => {
  await resetTestData();
  t = await createTestApp(RELAXED_AUTH_ENV, [AuthProbeModule]);
  prisma = t.app.get(PrismaService);
});
afterAll(async () => {
  await t.close();
});

describe('JwtAuthGuard / RolesGuard / @CurrentAuth (C2)', () => {
  const jwtSecret = () => t.config.JWT_ACCESS_SECRET;

  it('thiếu Bearer, sai chữ ký, alg none → 401 AUTH_INVALID; hết hạn → 401 AUTH_EXPIRED; không stack', async () => {
    const { accountId, accessToken } = await registered(t.app);
    const sid = (new JwtService().decode(accessToken) as { sid: string }).sid;
    const now = Math.floor(Date.now() / 1000);
    const forged = new JwtService({ secret: 'wrong-secret-0123456789abcdef!!' }).sign({
      sub: accountId,
      sid,
      role: 'ADMIN',
    });
    const head = Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url');
    const none = `${head}.${Buffer.from(JSON.stringify({ sub: accountId, sid, role: 'ADMIN', exp: now + 600 })).toString('base64url')}.`;
    const expired = new JwtService({ secret: jwtSecret() }).sign({
      sub: accountId,
      sid,
      role: 'PLAYER',
      iat: now - 100,
      exp: now - 60,
    });
    const cases: Array<[string | undefined, string]> = [
      [undefined, 'AUTH_INVALID'],
      [forged, 'AUTH_INVALID'],
      [none, 'AUTH_INVALID'],
      [expired, 'AUTH_EXPIRED'],
    ];
    for (const [token, code] of cases) {
      const req = http(t.app).get('/api/auth/me');
      const res = await (token === undefined ? req : req.set('Authorization', `Bearer ${token}`));
      expect([res.status, errorCodeOf(res)]).toEqual([401, code]);
      expect(JSON.stringify(res.body)).not.toMatch(/stack|at .*\.ts/);
    }
  });

  it('@CurrentAuth trả { accountId, sid, role }; @Roles đọc role từ DB; sid bị thu hồi → 401 ngay', async () => {
    const { accountId, accessToken, refreshToken } = await registered(t.app);
    const auth = (path: string) => http(t.app).get(path).set('Authorization', `Bearer ${accessToken}`);
    const who = await auth('/api/auth-probe/whoami');
    expect(who.body).toEqual({ accountId, sid: sidOf(refreshToken), role: 'PLAYER' });
    expect(errorCodeOf(await auth('/api/auth-probe/admin'))).toBe('FORBIDDEN');
    await prisma.account.update({ where: { id: accountId }, data: { role: 'ADMIN' } });
    const admin = await auth('/api/auth-probe/admin');
    expect([admin.status, (admin.body as { role: string }).role]).toEqual([200, 'ADMIN']);
    await t.app.get(RedisService).client.set(revokedSessionKey(sidOf(refreshToken)), '1', 'EX', 30);
    expect(errorCodeOf(await auth('/api/auth-probe/whoami'))).toBe('AUTH_INVALID');
  });
});
