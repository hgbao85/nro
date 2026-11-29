// Thu hồi phiên không mở đường né khi Redis lỗi đúng lúc ghi key (ARCHITECTURE.md mục 11.3, A-181): guard chặn ngay bằng
// PendingRevocations, SessionRevoked vẫn được phát, Redis được ghi lại ở lần thử nền, không có lỗi nào lọt ra ngoài.
// Hạn tính từ SAU commit; khởi động lại thì nạp từ DB các phiên tiến trình trước đã thu hồi (DB lỗi → thử lại), và tới
// khi nạp xong thì access token cấp trước lúc khởi động bị chặn (PendingRevocations.awaitingReload).
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DomainEvent } from '../../common/events/domain-events';
import { DomainEventBus } from '../../common/events/domain-event-bus';
import { PendingRevocations } from '../../common/guards/pending-revocations';
import { revokedSessionKey } from '../../common/guards/revoked-session';
import { loadConfig } from '../../infra/config/load-config';
import type { PrismaService } from '../../infra/prisma/prisma.service';
import type { RedisService } from '../../infra/redis/redis.service';
import { REVOKE_RELOAD_BOOT_WAIT_MS, REVOKE_RETRY_BASE_MS, RevokedKeyOutbox } from './revoked-key-outbox.service';
import { SessionRevoker } from './session-revoker.service';

const SID = '6f1c0000-0000-4000-8000-0000000000b1';
const OLD_SID = '6f1c0000-0000-4000-8000-0000000000b2';
const ACC = '6f1c0000-0000-4000-8000-0000000000a1';
const T0 = Date.UTC(2026, 10, 28, 12, 0, 0);
const TTL_MS = 905_000;
const BEFORE_BOOT_SEC = Math.floor(T0 / 1000) - 60; // iat của access token do tiến trình trước cấp

/** Redis giả: `failNext` lần exec tới bị reject; ghi lại SET EX đã chạy. */
class FakeRedis {
  failNext = 0;
  readonly written = new Map<string, number>();
  multi() {
    const ops: [string, number][] = [];
    const chain = {
      set: (key: string, _value: string, _ex: 'EX', sec: number) => {
        ops.push([key, sec]);
        return chain;
      },
      exec: async () => {
        if (this.failNext > 0) {
          this.failNext -= 1;
          throw new Error('Connection is closed.');
        }
        for (const [key, sec] of ops) this.written.set(key, sec);
        return ops.map(() => [null, 'OK'] as [null, string]);
      },
    };
    return chain;
  }
}

type FindMany = (args: { where: { revokedAt: { gt: Date; lte: Date } } }) => Promise<{ id: string }[]>;

function setup(findMany: FindMany = async () => []) {
  const fake = new FakeRedis();
  const redis = { isReady: true, client: fake } as unknown as RedisService;
  const authSession = {
    updateManyAndReturn: vi.fn(async () => [{ id: SID, accountId: ACC }]),
    findMany: vi.fn(findMany),
  };
  const prisma = { authSession } as unknown as PrismaService;
  const pending = new PendingRevocations();
  const outbox = new RevokedKeyOutbox(prisma, redis, loadConfig({}), pending);
  const events = new DomainEventBus();
  const published: DomainEvent[] = [];
  events.subscribe('SessionRevoked', (e) => published.push(e));
  return {
    fake,
    pending,
    outbox,
    published,
    findMany: authSession.findMany,
    revoker: new SessionRevoker(prisma, outbox, events),
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('SessionRevoker + RevokedKeyOutbox', () => {
  it('Redis ổn: ghi key TTL 905 s, phát SessionRevoked, không còn gì chờ', async () => {
    const { fake, pending, published, revoker } = setup();
    expect(await revoker.revoke([SID], 'LOGOUT')).toEqual([{ id: SID, accountId: ACC }]);
    expect(fake.written.get(revokedSessionKey(SID))).toBe(905);
    expect(published).toEqual([{ type: 'SessionRevoked', sids: [SID], reason: 'LOGOUT' }]);
    expect(pending.size).toBe(0);
  });

  it('Redis lỗi đúng lúc ghi: không throw, vẫn phát event, guard chặn ngay, lần thử nền ghi lại key', async () => {
    vi.useFakeTimers();
    const { fake, pending, outbox, published, revoker } = setup();
    fake.failNext = 2;
    await expect(revoker.propagate([SID], 'PASSWORD_RESET')).resolves.toBeUndefined();
    expect(published).toEqual([{ type: 'SessionRevoked', sids: [SID], reason: 'PASSWORD_RESET' }]);
    expect(pending.has(SID)).toBe(true);
    expect(fake.written.size).toBe(0);

    await vi.advanceTimersByTimeAsync(REVOKE_RETRY_BASE_MS); // lần thử 2 vẫn lỗi → backoff gấp đôi
    expect(fake.written.size).toBe(0);
    await vi.advanceTimersByTimeAsync(REVOKE_RETRY_BASE_MS * 2);
    const ttl = fake.written.get(revokedSessionKey(SID)) ?? 0;
    expect(ttl).toBeGreaterThan(900);
    expect(ttl).toBeLessThanOrEqual(905);
    expect(pending.size).toBe(0);
    outbox.onApplicationShutdown();
  });

  it('hạn tính từ lúc propagate (sau commit), không từ mốc revokedAt cũ hơn trong DB', async () => {
    vi.useFakeTimers({ now: T0 });
    const { fake, pending, outbox, revoker } = setup();
    fake.failNext = Number.MAX_SAFE_INTEGER;
    // revoke() ghi revokedAt = T0 − 3 s (vd. chờ khoá dòng, băm argon2) nhưng chỉ propagate ở T0
    await revoker.revoke([SID], 'PASSWORD_RESET', new Date(T0 - 3000));
    expect(pending.live(T0)).toEqual([{ sid: SID, untilMs: T0 + TTL_MS }]);
    await vi.advanceTimersByTimeAsync(TTL_MS - 1);
    expect(pending.has(SID)).toBe(true); // token cấp ngay trước commit còn hạn tới T0 + 905 s
    outbox.onApplicationShutdown();
  });

  it('quá hạn key (905 s) mà Redis vẫn lỗi: bỏ mục chờ, không thử lại mãi', async () => {
    vi.useFakeTimers();
    const { fake, pending, outbox } = setup();
    fake.failNext = Number.MAX_SAFE_INTEGER;
    outbox.enqueue([SID]);
    expect(await outbox.flush()).toBe(false);
    await vi.advanceTimersByTimeAsync(906_000);
    expect(pending.has(SID)).toBe(false);
    expect(await outbox.flush()).toBe(true);
    outbox.onApplicationShutdown();
  });
});

describe('RevokedKeyOutbox: nạp lại lúc khởi động', () => {
  it('nạp các phiên tiến trình trước đã thu hồi (revokedAt ≤ lúc khởi động), hạn = lúc khởi động + 905 s', async () => {
    vi.useFakeTimers({ now: T0 });
    const { fake, pending, outbox, findMany } = setup(async () => [{ id: OLD_SID }]);
    await outbox.onApplicationBootstrap();
    expect(pending.awaitingReload(BEFORE_BOOT_SEC)).toBe(false); // nạp xong trước khi listen
    const { gt, lte } = findMany.mock.calls[0]?.[0].where.revokedAt ?? { gt: new Date(0), lte: new Date(0) };
    expect(lte.getTime()).toBe(T0);
    expect(gt.getTime()).toBeLessThanOrEqual(T0 - TTL_MS);
    expect(fake.written.get(revokedSessionKey(OLD_SID))).toBe(905);
    expect(pending.size).toBe(0);
    outbox.onApplicationShutdown();
  });

  it('DB lỗi lúc khởi động: thử lại với backoff tới khi được; guard chặn ngay khi nạp xong', async () => {
    vi.useFakeTimers({ now: T0 });
    let failures = 3;
    const { fake, pending, outbox, findMany } = setup(async () => {
      if (failures > 0) {
        failures -= 1;
        throw new Error("Can't reach database server");
      }
      return [{ id: OLD_SID }];
    });
    fake.failNext = 1; // Redis cũng lỗi một lần: sid vẫn nằm trong danh sách chờ
    await outbox.onApplicationBootstrap();
    expect(pending.has(OLD_SID)).toBe(false);
    expect(pending.awaitingReload(BEFORE_BOOT_SEC)).toBe(true); // guard trả 503 cho token cấp trước lúc khởi động
    expect(pending.awaitingReload(Math.floor(T0 / 1000) + 1)).toBe(false); // token cấp sau lúc khởi động thì không
    await vi.advanceTimersByTimeAsync(REVOKE_RETRY_BASE_MS * (1 + 2 + 4));
    expect(findMany).toHaveBeenCalledTimes(4);
    expect(pending.has(OLD_SID)).toBe(true);
    expect(pending.awaitingReload(BEFORE_BOOT_SEC)).toBe(false);
    await vi.advanceTimersByTimeAsync(REVOKE_RETRY_BASE_MS);
    const ttl = fake.written.get(revokedSessionKey(OLD_SID)) ?? 0;
    expect(ttl).toBeGreaterThan(900);
    expect(ttl).toBeLessThanOrEqual(905 - 3); // hạn tính từ lúc khởi động, không từ lúc nạp được
    outbox.onApplicationShutdown();
  });

  it('DB lỗi suốt 905 s sau khởi động: thôi thử lại; tắt server thì dừng hẹn giờ', async () => {
    vi.useFakeTimers({ now: T0 });
    const { outbox, findMany, pending } = setup(async () => {
      throw new Error("Can't reach database server");
    });
    await outbox.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(TTL_MS - 1000);
    expect(pending.awaitingReload(BEFORE_BOOT_SEC)).toBe(true);
    await vi.advanceTimersByTimeAsync(11_000);
    expect(pending.awaitingReload(BEFORE_BOOT_SEC)).toBe(false); // token cấp trước lúc khởi động đã hết hạn cả
    const calls = findMany.mock.calls.length;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(findMany).toHaveBeenCalledTimes(calls);

    const second = setup(async () => {
      throw new Error("Can't reach database server");
    });
    await second.outbox.onApplicationBootstrap();
    second.outbox.onApplicationShutdown();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(second.findMany).toHaveBeenCalledTimes(1);
  });

  it('DB treo lúc khởi động: chỉ chờ tối đa REVOKE_RELOAD_BOOT_WAIT_MS rồi cho listen; nạp xong sau đó thì hết chặn', async () => {
    vi.useFakeTimers({ now: T0 });
    let answer: (rows: { id: string }[]) => void = () => undefined;
    const { pending, outbox } = setup(
      () =>
        new Promise<{ id: string }[]>((resolve) => {
          answer = resolve;
        }),
    );
    let booted = false;
    const boot = outbox.onApplicationBootstrap().then(() => {
      booted = true;
    });
    await vi.advanceTimersByTimeAsync(REVOKE_RELOAD_BOOT_WAIT_MS - 1);
    expect(booted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await boot;
    expect(pending.awaitingReload(BEFORE_BOOT_SEC)).toBe(true);
    answer([{ id: OLD_SID }]);
    await vi.advanceTimersByTimeAsync(0);
    expect(pending.awaitingReload(BEFORE_BOOT_SEC)).toBe(false);
    expect(pending.size).toBe(0); // đã ghi Redis
    outbox.onApplicationShutdown();
  });
});
