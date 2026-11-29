import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { describe, expect, it, vi } from 'vitest';
import type { AppConfig } from '../../infra/config/app-config';
import { loadConfig } from '../../infra/config/load-config';
import type { PrismaService } from '../../infra/prisma/prisma.service';
import type { RedisService } from '../../infra/redis/redis.service';
import { AppError } from '../errors/app-error';
import type { AppRequest } from '../http/app-request';
import { AccessTokenVerifier } from './access-token-verifier';
import { authContextOf } from './current-auth.decorator';
import { bearerTokenOf, JwtAuthGuard } from './jwt-auth.guard';
import { PendingRevocations } from './pending-revocations';
import { revokedSessionKey, revokedSessionTtlSec } from './revoked-session';
import { Roles } from './roles.decorator';
import { RolesGuard } from './roles.guard';

const SECRET = 'unit-test-access-secret-0123456789abcdef';
const config: AppConfig = loadConfig({ JWT_ACCESS_SECRET: SECRET });
const ACC = '6f1c0000-0000-4000-8000-000000000001';
const SID = '6f1c0000-0000-4000-8000-000000000002';
const signed = (role = 'PLAYER') =>
  new JwtService({ secret: SECRET }).sign({ sub: ACC, sid: SID, role }, { expiresIn: 900 });

const ctxFor = (req: AppRequest, handler: () => void = () => undefined, cls: object = Object): ExecutionContext =>
  ({
    getHandler: () => handler,
    getClass: () => cls,
    switchToHttp: () => ({ getRequest: () => req }),
  }) as unknown as ExecutionContext;

const reqWith = (authorization?: string): AppRequest =>
  ({ headers: authorization === undefined ? {} : { authorization } }) as unknown as AppRequest;

async function codeOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (err) {
    if (err instanceof AppError) return err.code;
    throw err;
  }
  return 'OK';
}

function guardWith(exists: () => Promise<number>, ready = true, pending = new PendingRevocations()) {
  const redis = { isReady: ready, client: { exists: vi.fn(exists) } } as unknown as RedisService;
  return new JwtAuthGuard(new AccessTokenVerifier(config), redis, pending);
}

describe('JwtAuthGuard', () => {
  it('Bearer hợp lệ, sid chưa thu hồi → gán req.auth', async () => {
    const req = reqWith(`Bearer ${signed()}`);
    expect(await guardWith(async () => 0).canActivate(ctxFor(req))).toBe(true);
    expect(req.auth).toEqual({ accountId: ACC, sessionId: SID, role: 'PLAYER' });
    expect(authContextOf(req)).toEqual({ accountId: ACC, sid: SID, role: 'PLAYER' });
  });

  it('thiếu/sai Bearer → AUTH_INVALID; sid đã thu hồi → AUTH_INVALID', async () => {
    const guard = guardWith(async () => 0);
    expect(await codeOf(guard.canActivate(ctxFor(reqWith())))).toBe('AUTH_INVALID');
    expect(await codeOf(guard.canActivate(ctxFor(reqWith(`Basic ${signed()}`))))).toBe('AUTH_INVALID');
    expect(await codeOf(guard.canActivate(ctxFor(reqWith('Bearer abc.def.ghi'))))).toBe('AUTH_INVALID');
    const revoked = guardWith(async () => 1);
    expect(await codeOf(revoked.canActivate(ctxFor(reqWith(`Bearer ${signed()}`))))).toBe('AUTH_INVALID');
  });

  it('hết hạn → AUTH_EXPIRED', async () => {
    const now = Math.floor(Date.now() / 1000);
    const expired = new JwtService({ secret: SECRET }).sign({
      sub: ACC,
      sid: SID,
      role: 'PLAYER',
      iat: now - 100,
      exp: now - 50,
    });
    expect(await codeOf(guardWith(async () => 0).canActivate(ctxFor(reqWith(`Bearer ${expired}`))))).toBe(
      'AUTH_EXPIRED',
    );
  });

  it('Redis chưa sẵn sàng hoặc lỗi → SERVICE_UNAVAILABLE (fail-closed)', async () => {
    const token = `Bearer ${signed()}`;
    expect(await codeOf(guardWith(async () => 0, false).canActivate(ctxFor(reqWith(token))))).toBe(
      'SERVICE_UNAVAILABLE',
    );
    const broken = guardWith(async () => Promise.reject(new Error('down')));
    expect(await codeOf(broken.canActivate(ctxFor(reqWith(token))))).toBe('SERVICE_UNAVAILABLE');
  });

  it('sid vừa thu hồi mà Redis chưa ghi được key → AUTH_INVALID, kể cả khi Redis đang lỗi; quá hạn thì bỏ', async () => {
    const pending = new PendingRevocations();
    pending.add(SID, Date.now() + 60_000);
    const token = `Bearer ${signed()}`;
    expect(await codeOf(guardWith(async () => 0, false, pending).canActivate(ctxFor(reqWith(token))))).toBe(
      'AUTH_INVALID',
    );
    expect(await codeOf(guardWith(async () => 0, true, pending).canActivate(ctxFor(reqWith(token))))).toBe(
      'AUTH_INVALID',
    );
    pending.settle({ sid: SID, untilMs: 1 }); // hạn khác: không bỏ mục mới hơn
    expect(pending.has(SID)).toBe(true);
    expect(pending.has(SID, Date.now() + 61_000)).toBe(false);
    expect(pending.size).toBe(0);
  });

  it('khởi động chưa nạp lại xong (A-181): token cấp trước lúc khởi động → 503, token cấp sau → qua; nạp xong → qua', async () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const issuedAt = (iat: number) =>
      `Bearer ${new JwtService({ secret: SECRET }).sign({ sub: ACC, sid: SID, role: 'PLAYER', iat }, { expiresIn: 900 })}`;
    const pending = new PendingRevocations();
    pending.beginReload((nowSec - 10) * 1000);
    const guard = guardWith(async () => 0, true, pending);
    expect(await codeOf(guard.canActivate(ctxFor(reqWith(issuedAt(nowSec - 60)))))).toBe('SERVICE_UNAVAILABLE');
    expect(await codeOf(guard.canActivate(ctxFor(reqWith(issuedAt(nowSec - 10)))))).toBe('SERVICE_UNAVAILABLE');
    expect(await codeOf(guard.canActivate(ctxFor(reqWith(issuedAt(nowSec - 9)))))).toBe('OK');
    pending.add(SID, Date.now() + 60_000); // sid đã biết là thu hồi: vẫn 401, không phải 503
    expect(await codeOf(guard.canActivate(ctxFor(reqWith(issuedAt(nowSec - 60)))))).toBe('AUTH_INVALID');
    const fresh = new PendingRevocations();
    fresh.beginReload((nowSec - 10) * 1000);
    fresh.finishReload();
    expect(
      await codeOf(guardWith(async () => 0, true, fresh).canActivate(ctxFor(reqWith(issuedAt(nowSec - 60))))),
    ).toBe('OK');
  });

  it('bearerTokenOf và key/TTL thu hồi', () => {
    expect(bearerTokenOf('Bearer a.b.c')).toBe('a.b.c');
    expect(bearerTokenOf('bearer a.b.c')).toBeUndefined();
    expect(bearerTokenOf(undefined)).toBeUndefined();
    expect(revokedSessionKey(SID)).toBe(`auth:revoked:sid:${SID}`);
    expect(revokedSessionTtlSec(config)).toBe(905);
  });

  it('authContextOf không có req.auth → AUTH_INVALID', () => {
    expect(() => authContextOf(reqWith())).toThrow(AppError);
  });
});

class Probe {
  @Roles('ADMIN', 'GM')
  adminOnly(): void {}
  open(): void {}
}

describe('RolesGuard', () => {
  const prismaWith = (row: { role: string; status: string } | null) =>
    ({ account: { findUnique: vi.fn(async () => row) } }) as unknown as PrismaService;
  const authed = (): AppRequest => {
    const req = reqWith();
    req.auth = { accountId: ACC, sessionId: SID, role: 'ADMIN' };
    return req;
  };
  const reflector = new Reflector();

  it('role đọc lại từ DB (không tin claim): claim ADMIN nhưng DB PLAYER → FORBIDDEN', async () => {
    const guard = new RolesGuard(reflector, prismaWith({ role: 'PLAYER', status: 'ACTIVE' }));
    expect(await codeOf(guard.canActivate(ctxFor(authed(), Probe.prototype.adminOnly, Probe)))).toBe('FORBIDDEN');
  });

  it('role hợp lệ → cho qua và cập nhật req.auth.role theo DB', async () => {
    const req = authed();
    const guard = new RolesGuard(reflector, prismaWith({ role: 'GM', status: 'ACTIVE' }));
    expect(await guard.canActivate(ctxFor(req, Probe.prototype.adminOnly, Probe))).toBe(true);
    expect(req.auth?.role).toBe('GM');
  });

  it('không có @Roles → cho qua; thiếu req.auth → AUTH_INVALID; BANNED → ACCOUNT_BANNED; mất tài khoản → AUTH_INVALID', async () => {
    const ok = new RolesGuard(reflector, prismaWith({ role: 'PLAYER', status: 'ACTIVE' }));
    expect(await ok.canActivate(ctxFor(reqWith(), Probe.prototype.open, Probe))).toBe(true);
    expect(await codeOf(ok.canActivate(ctxFor(reqWith(), Probe.prototype.adminOnly, Probe)))).toBe('AUTH_INVALID');
    const banned = new RolesGuard(reflector, prismaWith({ role: 'ADMIN', status: 'BANNED' }));
    expect(await codeOf(banned.canActivate(ctxFor(authed(), Probe.prototype.adminOnly, Probe)))).toBe('ACCOUNT_BANNED');
    const gone = new RolesGuard(reflector, prismaWith(null));
    expect(await codeOf(gone.canActivate(ctxFor(authed(), Probe.prototype.adminOnly, Probe)))).toBe('AUTH_INVALID');
  });
});
