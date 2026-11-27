// AuditService.record(): ghi `audit_logs` bất đồng bộ, không bao giờ ném lỗi vào nơi gọi (ARCHITECTURE.md mục 5).
// Ghi lỗi chỉ được log; `flush()` chờ các lệnh ghi đang chạy (dùng khi tắt server và trong test).
import { type BeforeApplicationShutdown, Injectable, Logger } from '@nestjs/common';
import { describeError } from '../../common/utils/describe-error';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { type AuditEntry, toAuditLogData } from './audit-entry';

@Injectable()
export class AuditService implements BeforeApplicationShutdown {
  private readonly logger = new Logger('AuditService');
  private readonly pending = new Set<Promise<void>>();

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

  async flush(): Promise<void> {
    await Promise.allSettled([...this.pending]);
  }

  async beforeApplicationShutdown(): Promise<void> {
    await this.flush();
  }

  private logFailure(action: string, err: unknown): void {
    this.logger.error({ msg: 'audit.write_failed', action, error: describeError(err) });
  }
}
