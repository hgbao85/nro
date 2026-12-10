// A-300: hook tắt server của PasswordResetService chỉ chờ yêu cầu quên mật khẩu đang chạy nền tối đa 1 500 ms (SMTP
// chậm không giữ tiến trình quá chốt 15 s); quá hạn thì log `auth.password_reset.flush_timeout` và không ném.
import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppConfig } from '../../infra/config/app-config';
import type { MailService } from '../../infra/mail/mail.service';
import type { PrismaService } from '../../infra/prisma/prisma.service';
import type { AccountRepository } from '../account/account.repository';
import type { AuditService } from '../audit/audit.service';
import type { LoginLockoutService } from './login-lockout.service';
import { PASSWORD_RESET_SHUTDOWN_FLUSH_MS, PasswordResetService } from './password-reset.service';
import type { SessionRevoker } from './session-revoker.service';

Logger.overrideLogger(false);

function serviceWith(findByEmail: () => Promise<null>): PasswordResetService {
  return new PasswordResetService(
    {} as PrismaService,
    {} as AppConfig,
    { findByEmail } as unknown as AccountRepository,
    {} as MailService,
    {} as AuditService,
    {} as SessionRevoker,
    {} as LoginLockoutService,
  );
}

const META = { ip: '127.0.0.1', userAgent: 'vitest' };

describe('PasswordResetService.beforeApplicationShutdown (A-300)', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('yêu cầu nền treo → xong đúng lúc 1 500 ms, log flush_timeout { pending }', async () => {
    vi.useFakeTimers();
    const warn = vi.spyOn(Logger.prototype, 'warn');
    const svc = serviceWith(() => new Promise<null>(() => undefined));
    svc.requestReset('a@example.test', META);
    let done = false;
    void svc.beforeApplicationShutdown().then(() => (done = true));
    await vi.advanceTimersByTimeAsync(PASSWORD_RESET_SHUTDOWN_FLUSH_MS - 1);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toBe(true);
    expect(PASSWORD_RESET_SHUTDOWN_FLUSH_MS).toBe(1_500);
    expect(warn).toHaveBeenCalledWith({ msg: 'auth.password_reset.flush_timeout', pending: 1 });
  });

  it('yêu cầu nền xong sớm → chờ tới khi xong, không log', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn');
    let finish: (v: null) => void = () => undefined;
    const svc = serviceWith(() => new Promise<null>((resolve) => (finish = resolve)));
    svc.requestReset('a@example.test', META);
    let done = false;
    const hook = svc.beforeApplicationShutdown().then(() => (done = true));
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(done).toBe(false);
    finish(null);
    await hook;
    expect(done).toBe(true);
    expect(warn).not.toHaveBeenCalled();
  });
});
