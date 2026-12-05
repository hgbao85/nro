// Khoá theo tài khoản (một tiến trình): handshake bước 4–10, công cụ dev ghi nhân vật offline, và (P1-34) gỡ entity
// LINKDEAD hết grace chỉ khi khoá đang rảnh. Hết hạn chờ → `LockWaitTimeoutError` (handshake trả `INTERNAL`).
import { Injectable } from '@nestjs/common';
import { KeyedMutex } from '../../common/utils/keyed-mutex';

export { LockWaitTimeoutError } from '../../common/utils/keyed-mutex';

@Injectable()
export class AccountLocks {
  private readonly mutex = new KeyedMutex();

  runExclusive<T>(accountId: string, fn: () => Promise<T>, waitTimeoutMs?: number): Promise<T> {
    return this.mutex.runExclusive(accountId, fn, waitTimeoutMs);
  }

  isHeld(accountId: string): boolean {
    return this.mutex.isHeld(accountId);
  }
}
