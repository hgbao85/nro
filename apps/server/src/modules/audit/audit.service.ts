// AuditService.record(): ghi `audit_logs` bất đồng bộ, không bao giờ ném lỗi vào nơi gọi (ARCHITECTURE.md mục 5).
// Ghi lỗi chỉ được log; `flush()` chờ các lệnh ghi đang chạy (dùng khi tắt server và trong test). Khi tắt server việc
// chờ có hạn (A-300): quá hạn thì log `audit.flush_timeout` và để Nest đi tiếp, lệnh ghi vẫn chạy nhưng không chờ nữa,
// nên PostgreSQL không trả lời cũng không giữ tiến trình quá chốt 15 s. Bước 5b của GameShutdownService và hook
// `beforeApplicationShutdown` dùng chung một hạn AUDIT_SHUTDOWN_FLUSH_MS: hook chỉ chờ phần còn lại (5b đã quá hạn thì
// không chờ nữa), nên tổng các hạn chờ khi tắt server giữ ≤ 14,5 s trong chốt 15 s.
import { type BeforeApplicationShutdown, Injectable, Logger } from '@nestjs/common';
import { describeError } from '../../common/utils/describe-error';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { type AuditEntry, toAuditLogData } from './audit-entry';

/**
 * Tổng hạn xả audit khi tắt server, bước 5b và hook cộng lại (audit không import session; cùng giá trị với
 * SHUTDOWN_STEP_TIMEOUT_MS, A-300).
 */
export const AUDIT_SHUTDOWN_FLUSH_MS = 1_500;

@Injectable()
export class AuditService implements BeforeApplicationShutdown {
  private readonly logger = new Logger('AuditService');
  private readonly pending = new Set<Promise<void>>();
  /** Tổng thời gian đã chờ ở các lần `flush(timeoutMs)` (chỉ dùng khi tắt server). */
  private boundedWaitMs = 0;

  constructor(private readonly prisma: PrismaService) {}

  record(entry: AuditEntry): void {
    let data;
    try {
      data = toAuditLogData(entry);
    } catch (err) {
      this.logFailure(entry.action, err);
      return;
    }
    const task: Promise<void> = this.prisma.auditLog
      .create({ data, select: { id: true } })
      .then(
        () => undefined,
        (err: unknown) => this.logFailure(entry.action, err),
      )
      .finally(() => this.pending.delete(task));
    this.pending.add(task);
  }

  /**
   * Chờ các lệnh ghi đang chạy; trả true khi xong hết. Có `timeoutMs` thì trả false khi quá hạn (lệnh ghi vẫn chạy
   * tiếp, chỉ không chờ nữa); không có thì chờ tới hết.
   */
  async flush(timeoutMs?: number): Promise<boolean> {
    const all = Promise.allSettled([...this.pending]).then(() => true);
    if (timeoutMs === undefined) return all;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(false), Math.max(0, timeoutMs));
    });
    const started = Date.now();
    try {
      return await Promise.race([all, timeout]);
    } finally {
      clearTimeout(timer);
      this.boundedWaitMs += Date.now() - started;
    }
  }

  /** Chỉ chờ phần còn lại của AUDIT_SHUTDOWN_FLUSH_MS sau bước 5b; hết hạn thì chỉ log nếu còn lệnh ghi treo (A-300). */
  async beforeApplicationShutdown(): Promise<void> {
    const left = AUDIT_SHUTDOWN_FLUSH_MS - this.boundedWaitMs;
    const done = left > 0 ? await this.flush(left) : this.pending.size === 0;
    if (!done) {
      this.logger.warn({ msg: 'audit.flush_timeout', pending: this.pending.size });
    }
  }

  private logFailure(action: string, err: unknown): void {
    this.logger.error({ msg: 'audit.write_failed', action, error: describeError(err) });
  }
}
