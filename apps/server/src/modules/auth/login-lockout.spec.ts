import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '../../common/errors/app-error';
import { loadConfig } from '../../infra/config/load-config';
import type { RedisService } from '../../infra/redis/redis.service';
import { RECORD_FAILURE_LUA, RECORD_SUCCESS_LUA, RELEASE_ATTEMPT_LUA, RESERVE_ATTEMPT_LUA } from './login-attempt.lua';
import {
  type AttemptOutcome,
  type AttemptReservation,
  type AttemptTicket,
  LOGIN_ATTEMPT_HOLD_MS,
  LOGIN_BUSY_RETRY_AFTER_SEC,
  LOGIN_VERIFY_DEADLINE_MS,
  LoginLockoutService,
  lockoutKeys,
  lockRemainingSec,
  type LockoutSubject,
} from './login-lockout.service';
import { sha256Hex } from './refresh-token';

/** Redis giả tối thiểu (chỉ các lệnh LoginLockoutService dùng), có đồng hồ điều khiển được (cũng là performance.now). */
class FakeRedis {
  now = 0;
  private readonly store = new Map<string, { value: string; expiresAt: number | null }>();

  private live(key: string) {
    const entry = this.store.get(key);
    if (entry !== undefined && entry.expiresAt !== null && entry.expiresAt <= this.now) {
      this.store.delete(key);
      return undefined;
    }
    return entry;
  }
  private num(key: string): number {
    return Number(this.live(key)?.value ?? '0');
  }
  private set(key: string, value: string, ms: number, nx: boolean): void {
    if (nx && this.live(key) !== undefined) return;
    this.store.set(key, { value, expiresAt: this.now + ms });
  }
  private add(key: string, delta: number): number {
    const entry = this.live(key);
    const next = Number(entry?.value ?? '0') + delta;
    this.store.set(key, { value: String(next), expiresAt: entry?.expiresAt ?? null });
    return next;
  }
  async pttl(key: string): Promise<number> {
    const entry = this.live(key);
    if (entry === undefined) return -2;
    return entry.expiresAt === null ? -1 : entry.expiresAt - this.now;
  }
  private async locked(lock: string): Promise<[boolean, number]> {
    const pttl = await this.pttl(lock);
    return [pttl > 0 || pttl === -1, pttl];
  }
  /** Cùng logic với các script của login-attempt.lua.ts (bản thật chạy trên Redis thật trong auth-lockout.int-spec.ts). */
  async eval(lua: string, _numKeys: number, fail: string, lock: string, tries: string, ...argv: string[]) {
    const [a1, a2, a3] = argv.map(Number) as [number, number, number];
    if (lua === RESERVE_ATTEMPT_LUA) {
      const [isLocked, pttl] = await this.locked(lock);
      if (isLocked) return [0, pttl];
      const used = this.num(fail) + this.num(tries);
      if (used >= a1) return [2, used];
      this.add(tries, 1);
      const entry = this.live(tries);
      if (entry !== undefined) entry.expiresAt = this.now + a2;
      return [1, used + 1];
    }
    if (this.add(tries, -1) <= 0) this.store.delete(tries); // trả chỗ
    if (lua === RELEASE_ATTEMPT_LUA) return 1;
    const [isLocked, pttl] = await this.locked(lock);
    if (isLocked) return [0, pttl];
    if (lua === RECORD_SUCCESS_LUA) {
      this.store.delete(fail);
      return [1, 0];
    }
    if (lua !== RECORD_FAILURE_LUA) throw new Error('script lạ');
    this.set(fail, '0', a1 * 1000, true);
    const fails = this.add(fail, 1);
    if (fails < a2) return [1, fails];
    this.set(lock, '1', a3 * 1000, false);
    this.store.delete(fail);
    return [2, fails];
  }
  async del(...keys: string[]): Promise<number> {
    return keys.filter((k) => this.store.delete(k)).length;
  }
  /** Giả lập khoá xuất hiện ngoài luồng giữ chỗ (vd. Redis mất dữ liệu giữa chừng làm hỏng bất biến). */
  forceLock = (key: string, ms: number): void => this.set(key, '1', ms, false);
}

function setup(env: Record<string, string> = {}, ready = true) {
  const fake = new FakeRedis();
  vi.spyOn(performance, 'now').mockImplementation(() => fake.now);
  const config = loadConfig({ LOGIN_MAX_FAILS: '5', LOGIN_FAIL_WINDOW_MIN: '15', LOGIN_LOCK_MIN: '15', ...env });
  const redis = { isReady: ready, client: fake } as unknown as RedisService;
  return { fake, svc: new LoginLockoutService(redis, config) };
}

afterEach(() => {
  vi.restoreAllMocks();
});

const ACC: LockoutSubject = { kind: 'account', accountId: '6f1c0000-0000-4000-8000-000000000001' };
const BUSY: AttemptReservation = { kind: 'blocked', retryAfterSec: LOGIN_BUSY_RETRY_AFTER_SEC };
const SUCCESS: AttemptOutcome = { kind: 'success' };
const failure = (failCount: number, lockedNow = false): AttemptOutcome => ({ kind: 'failure', failCount, lockedNow });
const isLockedNow = (o: AttemptOutcome): boolean => o.kind === 'failure' && o.lockedNow;
const MIN = 60_000;

/** Giữ chỗ phải thành công (không bị chặn). */
async function reserve(svc: LoginLockoutService, subject: LockoutSubject = ACC): Promise<AttemptTicket> {
  const reservation = await svc.reserveAttempt(subject);
  if (reservation.kind !== 'reserved') throw new Error('đang bị chặn');
  return reservation.ticket;
}
/** Giữ chỗ `n` lần liền nhau (song song: chưa lần nào verify xong). */
async function reserveMany(svc: LoginLockoutService, n: number): Promise<AttemptTicket[]> {
  const tickets: AttemptTicket[] = [];
  for (let i = 0; i < n; i += 1) tickets.push(await reserve(svc));
  return tickets;
}
/** Một lần sai mật khẩu đúng như LoginService: giữ chỗ rồi báo sai. */
async function failOnce(svc: LoginLockoutService, subject: LockoutSubject = ACC): Promise<AttemptOutcome> {
  return svc.settle(await reserve(svc, subject), false);
}

describe('LoginLockoutService (D-13)', () => {
  it('lockoutKeys: tài khoản thật dùng accountId; tên không tồn tại dùng nx:{sha256(loginKey)}', () => {
    const id = ACC.kind === 'account' ? ACC.accountId : '';
    expect(lockoutKeys(ACC)).toEqual({
      fail: `auth:fail:acc:${id}`,
      lock: `auth:lock:acc:${id}`,
      attempts: `auth:try:acc:${id}`,
    });
    const nx = lockoutKeys({ kind: 'unknown', loginKey: 'ghost@example.test' });
    expect(nx.fail).toBe(`auth:fail:acc:nx:${sha256Hex('ghost@example.test')}`);
    expect(nx.lock).toBe(`auth:lock:acc:nx:${sha256Hex('ghost@example.test')}`);
    expect(nx.attempts).toBe(`auth:try:acc:nx:${sha256Hex('ghost@example.test')}`);
  });

  it('lockRemainingSec: không key → 0, làm tròn lên giây, không TTL → cả thời gian khoá', () => {
    const policy = { maxFails: 5, failWindowSec: 900, lockSec: 900 };
    expect([-2, 1, 899_001, -1].map((ms) => lockRemainingSec(ms, policy))).toEqual([0, 1, 900, 900]);
  });

  it('5 lần sai → khoá 15 phút, bộ đếm bị xoá; hết khoá thì mở', async () => {
    const { fake, svc } = setup();
    for (let i = 1; i <= 4; i += 1) expect(await failOnce(svc)).toEqual(failure(i));
    expect(await svc.lockedForSec(ACC)).toBe(0);
    expect(await failOnce(svc)).toEqual(failure(5, true));
    expect(await svc.lockedForSec(ACC)).toBe(900);
    expect(await fake.pttl(lockoutKeys(ACC).fail)).toBe(-2);
    expect(await fake.pttl(lockoutKeys(ACC).attempts)).toBe(-2); // mọi chỗ đã trả
    expect((await svc.reserveAttempt(ACC)).kind).toBe('blocked'); // đang khoá: giữ chỗ không tăng bộ đếm
    expect([await fake.pttl(lockoutKeys(ACC).fail), await fake.pttl(lockoutKeys(ACC).attempts)]).toEqual([-2, -2]);
    fake.now += 15 * MIN - 1500;
    expect(await svc.lockedForSec(ACC)).toBe(2);
    fake.now += 1500;
    expect(await svc.lockedForSec(ACC)).toBe(0);
  });

  it('4 sai → đúng (reset) → 4 sai: không khoá', async () => {
    const { svc } = setup();
    for (let i = 0; i < 4; i += 1) await failOnce(svc);
    expect(await svc.settle(await reserve(svc), true)).toEqual(SUCCESS);
    for (let i = 0; i < 4; i += 1) expect(isLockedNow(await failOnce(svc))).toBe(false);
    expect(await svc.lockedForSec(ACC)).toBe(0);
  });

  it('cửa sổ cố định tính từ lần sai đầu: lần sai sau không gia hạn TTL', async () => {
    const { fake, svc } = setup();
    for (let i = 0; i < 4; i += 1) {
      await failOnce(svc);
      fake.now += 3 * MIN; // lần sai thứ 4 ở phút 9
    }
    expect(await fake.pttl(lockoutKeys(ACC).fail)).toBe(15 * MIN - 12 * MIN);
    fake.now += 3 * MIN + 1; // quá 15 phút kể từ lần sai đầu
    expect(await failOnce(svc)).toEqual(failure(1));
  });

  it('ngưỡng đổi được qua env (LOGIN_MAX_FAILS, LOGIN_FAIL_WINDOW_MIN, LOGIN_LOCK_MIN)', async () => {
    const { fake, svc } = setup({ LOGIN_MAX_FAILS: '2', LOGIN_FAIL_WINDOW_MIN: '1', LOGIN_LOCK_MIN: '1' });
    expect([await failOnce(svc), await fake.pttl(lockoutKeys(ACC).fail)]).toEqual([failure(1), MIN]);
    fake.now += MIN; // hết cửa sổ 1 phút: lần sai kế tiếp đếm lại từ 1, lần sau nữa mới khoá
    expect([await failOnce(svc), isLockedNow(await failOnce(svc))]).toEqual([failure(1), true]);
    expect(await svc.lockedForSec(ACC)).toBe(60);
  });

  it('khoá giả lập cho tên không tồn tại tách biệt với tài khoản thật', async () => {
    const { svc } = setup({ LOGIN_MAX_FAILS: '1' });
    const ghost: LockoutSubject = { kind: 'unknown', loginKey: 'ghost_user' };
    expect(isLockedNow(await failOnce(svc, ghost))).toBe(true);
    expect(await svc.lockedForSec(ghost)).toBeGreaterThan(0);
    expect(await svc.lockedForSec(ACC)).toBe(0);
    await svc.clear(ghost);
    expect(await svc.lockedForSec(ghost)).toBe(0);
  });

  it('giữ chỗ trước verify: lần thử song song thứ 6 bị chặn (Retry-After ngắn) khi 5 lần trước còn verify', async () => {
    const { fake, svc } = setup();
    const tickets = await reserveMany(svc, 5);
    expect(await svc.reserveAttempt(ACC)).toEqual(BUSY);
    expect(await fake.pttl(lockoutKeys(ACC).lock)).toBe(-2); // bị chặn vì đang verify, chưa có khoá
    // các lần đang chờ đều sai: chỉ lần sai thứ 5 đặt khoá
    const outcomes = await Promise.all(tickets.map((ticket) => svc.settle(ticket, false)));
    expect(outcomes.filter(isLockedNow)).toHaveLength(1);
    expect(await svc.reserveAttempt(ACC)).toEqual({ kind: 'blocked', retryAfterSec: 900 });
  });

  it('3 sai rồi một lần đúng và một lần sai song song: không khoá, theo thứ tự nào cũng vậy', async () => {
    for (const successFirst of [true, false]) {
      const { svc } = setup();
      for (let i = 0; i < 3; i += 1) await failOnce(svc);
      const [right, wrong] = [await reserve(svc), await reserve(svc)];
      if (successFirst) {
        expect(await svc.settle(right, true)).toEqual(SUCCESS);
        expect(await svc.settle(wrong, false)).toEqual(failure(1));
      } else {
        expect(await svc.settle(wrong, false)).toEqual(failure(4));
        expect(await svc.settle(right, true)).toEqual(SUCCESS);
      }
      expect(await svc.lockedForSec(ACC)).toBe(0);
      expect((await svc.reserveAttempt(ACC)).kind).toBe('reserved');
    }
  });

  it('4 sai, một lần đúng đang verify: lần sai song song bị chặn chờ, không khoá', async () => {
    const { svc } = setup();
    for (let i = 0; i < 4; i += 1) await failOnce(svc);
    const right = await reserve(svc);
    expect(await svc.reserveAttempt(ACC)).toEqual(BUSY); // lần sai song song
    expect(await svc.settle(right, true)).toEqual(SUCCESS);
    expect(await svc.lockedForSec(ACC)).toBe(0);
  });

  it('đăng nhập đúng song song không bao giờ đặt khoá; bị chặn thì chỉ chờ vài giây', async () => {
    const { fake, svc } = setup();
    const replies: AttemptReservation[] = [];
    for (let i = 0; i < 7; i += 1) replies.push(await svc.reserveAttempt(ACC));
    const tickets = replies.flatMap((r) => (r.kind === 'reserved' ? [r.ticket] : []));
    expect(tickets).toHaveLength(5);
    expect(replies.filter((r) => r.kind === 'blocked')).toEqual([BUSY, BUSY]);
    for (const ticket of tickets) expect(await svc.settle(ticket, true)).toEqual(SUCCESS);
    expect(await fake.pttl(lockoutKeys(ACC).lock)).toBe(-2);
    expect(await fake.pttl(lockoutKeys(ACC).attempts)).toBe(-2);
    expect((await svc.reserveAttempt(ACC)).kind).toBe('reserved');
  });

  it('verify dừng giữa chừng → releaseAttempt trả chỗ; chỗ bỏ quên tự hết hạn', async () => {
    const { fake, svc } = setup({ LOGIN_MAX_FAILS: '1' });
    const stopped = await reserve(svc);
    expect(await svc.reserveAttempt(ACC)).toEqual(BUSY);
    await svc.releaseAttempt(stopped);
    await reserve(svc); // giữ rồi bỏ quên (không trả)
    fake.now += LOGIN_ATTEMPT_HOLD_MS;
    await reserve(svc);
    expect(await svc.lockedForSec(ACC)).toBe(0);
  });

  it('verify quá hạn (hàng đợi băm quá tải): bỏ kết quả, không trừ nhầm loạt sau; mỗi cửa sổ vẫn chỉ 5 lần kiểm', async () => {
    const { fake, svc } = setup();
    const first = await reserveMany(svc, 5);
    expect(await svc.reserveAttempt(ACC)).toEqual(BUSY);
    fake.now += LOGIN_ATTEMPT_HOLD_MS + 1000; // loạt đầu còn verify khi chỗ đã hết hạn
    const second = await reserveMany(svc, 5);
    expect(await svc.reserveAttempt(ACC)).toEqual(BUSY);
    fake.now += 9000; // loạt đầu verify xong ở giây 40: quá LOGIN_VERIFY_DEADLINE_MS
    expect(fake.now - (first[0]?.startedMs ?? fake.now)).toBeGreaterThan(LOGIN_VERIFY_DEADLINE_MS);
    const [stopped, right, ...wrong] = first;
    if (stopped === undefined || right === undefined) throw new Error('thiếu chỗ');
    for (const ticket of wrong) expect(await svc.settle(ticket, false)).toEqual({ kind: 'expired' });
    expect(await svc.settle(right, true)).toEqual({ kind: 'expired' }); // kể cả đúng mật khẩu: không lộ kết quả
    await svc.releaseAttempt(stopped);
    expect(await svc.reserveAttempt(ACC)).toEqual(BUSY); // 5 chỗ của loạt sau vẫn còn nguyên
    expect(await fake.pttl(lockoutKeys(ACC).lock)).toBe(-2);
    const outcomes = await Promise.all(second.map((ticket) => svc.settle(ticket, false)));
    expect(outcomes.map((o) => o.kind)).toEqual(Array.from({ length: 5 }, () => 'failure'));
    expect(outcomes.filter(isLockedNow)).toHaveLength(1);
    expect(await fake.pttl(lockoutKeys(ACC).attempts)).toBe(-2);
  });

  it('khoá đã có sẵn lúc ghi nhận (bất biến hỏng): đúng hay sai đều cùng 429, không lộ mật khẩu đúng', async () => {
    const { fake, svc } = setup();
    const [right, wrong] = [await reserve(svc), await reserve(svc)];
    fake.forceLock(lockoutKeys(ACC).lock, 10 * MIN);
    const locked: AttemptOutcome = { kind: 'locked', retryAfterSec: 600 };
    expect(await svc.settle(right, true)).toEqual(locked);
    expect(await svc.settle(wrong, false)).toEqual(locked);
    expect(await fake.pttl(lockoutKeys(ACC).attempts)).toBe(-2); // chỗ vẫn được trả
    expect(await fake.pttl(lockoutKeys(ACC).fail)).toBe(-2); // lần sai không được đếm thêm
  });

  it('Redis chưa sẵn sàng → 503 SERVICE_UNAVAILABLE (fail-closed); releaseAttempt không throw', async () => {
    const { svc } = setup({}, false);
    await expect(svc.reserveAttempt(ACC)).rejects.toSatisfy(
      (err: unknown) => err instanceof AppError && err.code === 'SERVICE_UNAVAILABLE',
    );
    await expect(svc.releaseAttempt({ subject: ACC, startedMs: performance.now() })).resolves.toBeUndefined();
  });
});
