// LoginService với phụ thuộc giả (không cần Docker): thứ tự giữ chỗ → verify → ghi nhận (A-180) và tạo phiên trong
// transaction có điều kiện `password_hash` chưa đổi kể từ lúc verify (A-182).
import { describe, expect, it, vi } from 'vitest';
import { AppError } from '../../common/errors/app-error';
import { loadConfig } from '../../infra/config/load-config';
import type { PrismaService } from '../../infra/prisma/prisma.service';
import type { AuditService } from '../audit/audit.service';
import type { AuditEntry } from '../audit/audit-entry';
import { AccountRepository, type AccountWithHash } from '../account/account.repository';
import type { AccessTokenIssuer } from './access-token-issuer';
import { AuthSessionService } from './auth-session.service';
import type { DummyPasswordHash } from './dummy-password';
import type { AttemptOutcome, AttemptTicket, LoginLockoutService } from './login-lockout.service';
import { LoginService } from './login.service';
import { verifyPassword } from './password-hasher';
import type { SessionRevoker } from './session-revoker.service';

vi.mock('./password-hasher', () => ({ verifyPassword: vi.fn(async () => true) }));

const ACCOUNT: AccountWithHash = {
  id: '6f1c0000-0000-4000-8000-0000000000a1',
  username: 'tester',
  email: 'tester@example.test',
  role: 'PLAYER',
  status: 'ACTIVE',
  passwordHash: '$argon2id$v=19$m=19456,t=2,p=1$old-salt$old-hash',
};
const META = { ip: '127.0.0.1', userAgent: 'vitest' };
const INPUT = { login: 'tester', password: 'correct-password', rememberMe: false };

function setup(outcome: AttemptOutcome = { kind: 'success' }, passwordUnchanged = true) {
  const config = loadConfig({});
  const tx = {
    account: { updateMany: vi.fn(async () => ({ count: passwordUnchanged ? 1 : 0 })) },
    authSession: { create: vi.fn(async () => ({ id: 'created' })) },
  };
  const prisma = {
    account: { findUnique: vi.fn(async () => ACCOUNT) },
    $transaction: vi.fn(async (run: (client: typeof tx) => Promise<unknown>) => run(tx)),
  } as unknown as PrismaService;
  const ticket: AttemptTicket = { subject: { kind: 'account', accountId: ACCOUNT.id }, startedMs: 0 };
  const lockout = {
    reserveAttempt: vi.fn(async () => ({ kind: 'reserved', ticket })),
    settle: vi.fn(async () => outcome),
    releaseAttempt: vi.fn(async () => undefined),
  };
  const audited: AuditEntry[] = [];
  const audit = { record: (entry: AuditEntry) => audited.push(entry) } as unknown as AuditService;
  const tokens = { issue: vi.fn(() => 'access-token') };
  const sessions = new AuthSessionService(prisma, config, {} as unknown as SessionRevoker, audit);
  const service = new LoginService(
    config,
    prisma,
    new AccountRepository(prisma),
    lockout as unknown as LoginLockoutService,
    { get: async () => 'dummy-hash' } as unknown as DummyPasswordHash,
    sessions,
    tokens as unknown as AccessTokenIssuer,
    audit,
  );
  return { service, tx, lockout, ticket, tokens, audited };
}

async function errorOf(p: Promise<unknown>): Promise<AppError> {
  try {
    await p;
  } catch (err) {
    if (err instanceof AppError) return err;
    throw err;
  }
  throw new Error('không có lỗi');
}

const failReasons = (audited: AuditEntry[]) =>
  audited.filter((e) => e.action === 'auth.login.fail').map((e) => (e.meta as { reason: string }).reason);

describe('LoginService', () => {
  it('đúng mật khẩu: phiên + last_login_at trong một transaction, điều kiện password_hash = hash vừa verify', async () => {
    const { service, tx, lockout, ticket, audited } = setup();
    const result = await service.login(INPUT, META);
    expect(result.accessToken).toBe('access-token');
    expect(lockout.settle).toHaveBeenCalledWith(ticket, true);
    expect(tx.account.updateMany).toHaveBeenCalledWith({
      where: { id: ACCOUNT.id, passwordHash: ACCOUNT.passwordHash },
      data: { lastLoginAt: expect.any(Date) },
    });
    expect(tx.authSession.create).toHaveBeenCalledTimes(1);
    expect(audited.map((e) => e.action)).toEqual(['auth.login.success']);
  });

  it('đặt lại mật khẩu commit giữa verify và tạo phiên → 401 INVALID_CREDENTIALS, không tạo phiên, không cấp token', async () => {
    const { service, tx, tokens, audited } = setup({ kind: 'success' }, false);
    expect((await errorOf(service.login(INPUT, META))).code).toBe('INVALID_CREDENTIALS');
    expect(tx.authSession.create).not.toHaveBeenCalled();
    expect(tokens.issue).not.toHaveBeenCalled();
    expect(failReasons(audited)).toEqual(['INVALID_CREDENTIALS']);
  });

  it('verify quá hạn giữ chỗ → 503 SERVICE_UNAVAILABLE, không tạo phiên, không audit', async () => {
    const { service, tx, audited } = setup({ kind: 'expired' });
    expect((await errorOf(service.login(INPUT, META))).code).toBe('SERVICE_UNAVAILABLE');
    expect(tx.account.updateMany).not.toHaveBeenCalled();
    expect(audited).toEqual([]);
  });

  it('khoá có sẵn lúc ghi nhận → 429 TOO_MANY_ATTEMPTS + thời gian khoá còn lại', async () => {
    const { service, tx } = setup({ kind: 'locked', retryAfterSec: 600 });
    const err = await errorOf(service.login(INPUT, META));
    expect([err.code, err.retryAfterSec]).toEqual(['TOO_MANY_ATTEMPTS', 600]);
    expect(tx.account.updateMany).not.toHaveBeenCalled();
  });

  it('sai mật khẩu → 401, lần sai vừa đặt khoá thì audit auth.login.locked', async () => {
    vi.mocked(verifyPassword).mockResolvedValueOnce(false);
    const { service, lockout, ticket, audited } = setup({ kind: 'failure', failCount: 5, lockedNow: true });
    expect((await errorOf(service.login(INPUT, META))).code).toBe('INVALID_CREDENTIALS');
    expect(lockout.settle).toHaveBeenCalledWith(ticket, false);
    expect(audited.map((e) => e.action)).toEqual(['auth.login.fail', 'auth.login.locked']);
  });

  it('verify ném lỗi → trả chỗ đã giữ rồi ném tiếp', async () => {
    vi.mocked(verifyPassword).mockRejectedValueOnce(new Error('argon2 hỏng'));
    const { service, lockout, ticket } = setup();
    await expect(service.login(INPUT, META)).rejects.toThrow('argon2 hỏng');
    expect(lockout.releaseAttempt).toHaveBeenCalledWith(ticket);
    expect(lockout.settle).not.toHaveBeenCalled();
  });
});
