// Ghi key Redis `auth:revoked:sid:{sid}` cho các phiên vừa thu hồi (DATABASE.md mục 4.1, 10.1; A-181) mà không bao giờ
// biến một thao tác đã commit ở DB thành lỗi: sid được đưa vào PendingRevocations TRƯỚC khi ghi (guard chặn ngay), Redis
// lỗi thì thử lại nền có backoff (0,5 s → 30 s) tới khi ghi được hoặc tới hạn của key. Hạn của key tính từ lúc đưa vào
// danh sách chờ, tức SAU commit (≥ lúc cấp của mọi access token đã cấp cho sid): hạn = mốc + ACCESS_TOKEN_TTL_SEC + 5 s,
// TTL ghi = phần còn lại tới hạn. Khởi động: nạp lại từ DB các phiên tiến trình trước đã thu hồi mà có thể chưa kịp ghi
// Redis (chờ lần nạp đầu tối đa REVOKE_RELOAD_BOOT_WAIT_MS trước khi listen); tới khi nạp xong, guard trả 503 cho access
// token cấp trước lúc khởi động (PendingRevocations.awaitingReload). DB lỗi thì thử lại (backoff 0,5 → 5 s) tới khi
// được, hoặc tới khi mọi access token cấp trước lúc khởi động đã hết hạn.
import { Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { type PendingRevocation, PendingRevocations } from '../../common/guards/pending-revocations';
import { revokedSessionKey, revokedSessionTtlSec } from '../../common/guards/revoked-session';
import { describeError } from '../../common/utils/describe-error';
import { RetryBackoff } from '../../common/utils/retry-backoff';
import { type AppConfig, InjectConfig } from '../../infra/config/app-config';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { RedisService } from '../../infra/redis/redis.service';

export const REVOKE_RETRY_BASE_MS = 500;
export const REVOKE_RETRY_MAX_MS = 30_000;
/** Nạp lại lúc khởi động lỗi DB: thử lại thưa nhất mỗi chừng này (truy vấn rẻ; DB lên lại là chặn được ngay). */
export const REVOKE_RELOAD_RETRY_MAX_MS = 5_000;
/** Lúc khởi động chờ lần nạp đầu tối đa chừng này rồi mới listen (DB lỗi thì không chặn khởi động lâu hơn, D-19). */
export const REVOKE_RELOAD_BOOT_WAIT_MS = 2_000;
/** Lúc khởi động nạp rộng hơn cửa sổ 905 s chừng này: `revokedAt` trong DB được ghi trước lúc commit một chút. */
export const REVOKE_RELOAD_SLACK_MS = 60_000;
/** Nạp lại lỗi liên tục: log lần đầu, rồi cứ chừng này lần một dòng (≈ 1 phút khi thử mỗi 5 s), và lúc thôi thử. */
const RELOAD_LOG_EVERY = 12;

@Injectable()
export class RevokedKeyOutbox implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('RevokedKeyOutbox');
  private readonly ttlMs: number;
  private readonly writeRetry = new RetryBackoff(REVOKE_RETRY_BASE_MS, REVOKE_RETRY_MAX_MS);
  private readonly reloadRetry = new RetryBackoff(REVOKE_RETRY_BASE_MS, REVOKE_RELOAD_RETRY_MAX_MS);
  private stopped = false;
  private bootMs = 0;
  private reloadFailures = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    @InjectConfig() config: AppConfig,
    private readonly pending: PendingRevocations,
  ) {
    this.ttlMs = revokedSessionTtlSec(config) * 1000;
  }

  /**
   * Đồng bộ, gọi SAU khi DB đã commit: từ lúc này guard coi các sid là đã thu hồi, dù Redis đã ghi hay chưa. Hạn =
   * `anchorMs` + 905 s; mặc định là lúc gọi, nên phủ mọi access token cấp trước commit.
   */
  enqueue(sids: readonly string[], anchorMs: number = Date.now()): void {
    const untilMs = anchorMs + this.ttlMs;
    for (const sid of sids) this.pending.add(sid, untilMs);
  }

  /** Ghi mọi key đang chờ trong một MULTI. Không bao giờ throw: lỗi → hẹn thử lại. Trả true khi đã ghi hết. */
  async flush(): Promise<boolean> {
    const now = Date.now();
    const entries = this.pending.live(now);
    if (entries.length === 0) return this.settled();
    try {
      await this.write(entries, now);
    } catch (err) {
      this.logger.warn({
        msg: 'auth.revoke.redis_error',
        sessions: entries.length,
        retryInMs: this.writeRetry.nextDelayMs,
        error: describeError(err),
      });
      this.writeRetry.schedule(() => void this.flush());
      return false;
    }
    for (const entry of entries) this.pending.settle(entry);
    return this.pending.size === 0 ? this.settled() : false;
  }

  async onApplicationBootstrap(): Promise<void> {
    this.bootMs = Date.now(); // trước mọi request của tiến trình này (Nest gọi hook trước khi listen)
    this.pending.beginReload(this.bootMs); // tới khi nạp xong: guard trả 503 cho access token cấp trước lúc này
    // Bình thường nạp xong trước khi listen; DB lỗi thì chỉ chờ có giới hạn rồi thử lại nền (D-19).
    await waitAtMost(this.reloadRecent(), REVOKE_RELOAD_BOOT_WAIT_MS);
  }

  onApplicationShutdown(): void {
    this.stopped = true;
    this.writeRetry.stop();
    this.reloadRetry.stop();
  }

  /**
   * Phiên tiến trình trước đã thu hồi (`revokedAt` ≤ lúc khởi động) trong cửa sổ 905 s (+ dư): access token của chúng
   * được cấp trước lúc khởi động, nên hạn = lúc khởi động + 905 s phủ hết (và không bao giờ rút ngắn key đã ghi).
   */
  private async reloadRecent(): Promise<void> {
    if (this.stopped) return;
    try {
      const rows = await this.prisma.authSession.findMany({
        where: {
          revokedAt: { gt: new Date(this.bootMs - this.ttlMs - REVOKE_RELOAD_SLACK_MS), lte: new Date(this.bootMs) },
        },
        select: { id: true },
      });
      this.enqueue(
        rows.map((row) => row.id),
        this.bootMs,
      );
    } catch (err) {
      if (this.stopped) return;
      this.reloadFailures += 1;
      const giveUp = Date.now() >= this.bootMs + this.ttlMs; // mọi access token cấp trước lúc khởi động đã hết hạn
      if (giveUp) this.pending.finishReload();
      if (giveUp || this.reloadFailures % RELOAD_LOG_EVERY === 1) {
        this.logger.warn({
          msg: 'auth.revoke.reload_failed',
          failures: this.reloadFailures,
          retryInMs: giveUp ? null : this.reloadRetry.nextDelayMs,
          error: describeError(err),
        });
      }
      if (!giveUp) this.reloadRetry.schedule(() => void this.reloadRecent());
      return;
    }
    this.pending.finishReload(); // các sid vừa nạp đã nằm trong danh sách chờ
    this.reloadRetry.reset();
    await this.flush();
  }

  private async write(entries: readonly PendingRevocation[], now: number): Promise<void> {
    if (!this.redis.isReady) throw new Error('redis chưa sẵn sàng');
    const multi = this.redis.client.multi();
    for (const { sid, untilMs } of entries) {
      multi.set(revokedSessionKey(sid), '1', 'EX', Math.max(1, Math.ceil((untilMs - now) / 1000)));
    }
    const replies = await multi.exec();
    if (replies === null) throw new Error('redis MULTI bị huỷ');
    const failure = replies.find(([err]) => err !== null)?.[0];
    if (failure !== undefined && failure !== null) throw failure;
  }

  private settled(): true {
    this.writeRetry.reset();
    return true;
  }
}

/** Chờ `task` (không bao giờ reject) tối đa `ms`; quá hạn thì task vẫn chạy tiếp ở nền. */
async function waitAtMost(task: Promise<void>, ms: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, ms);
  });
  try {
    await Promise.race([task, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
