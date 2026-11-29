// Phiên đã thu hồi trong DB nhưng key Redis `auth:revoked:sid:{sid}` chưa ghi chắc chắn (DATABASE.md mục 4.1):
// giữ trong RAM của tiến trình từ ngay sau commit tới khi Redis ghi xong, hoặc tới hạn của key (ACCESS_TOKEN_TTL_SEC
// + 5 s kể từ lúc đưa vào, tức sau commit; RevokedKeyOutbox.enqueue). JwtAuthGuard (và handshake của gateway ở M3) coi
// các sid này là đã thu hồi kể cả khi Redis chưa có key, nên một lần Redis lỗi đúng lúc thu hồi không mở đường né việc
// thu hồi (ARCHITECTURE.md mục 11.3).
// Lúc khởi động, danh sách còn thiếu các phiên tiến trình trước đã thu hồi tới khi RevokedKeyOutbox nạp lại xong từ DB:
// trong lúc đó access token cấp trước lúc khởi động bị từ chối 503 (fail-closed, A-181) thay vì được chấp nhận.
// GĐ1 chạy một tiến trình; nhiều instance (GĐ9) cần cơ chế dùng chung thay cho Map này.
import { Injectable } from '@nestjs/common';

export interface PendingRevocation {
  sid: string;
  /** Hạn của key `auth:revoked:sid` (epoch ms): sau mốc này mọi access token của sid đã hết hạn. */
  untilMs: number;
}

@Injectable()
export class PendingRevocations {
  private readonly untilBySid = new Map<string, number>();
  /** Lúc khởi động (epoch ms) khi chưa nạp lại xong từ DB; null = đã nạp xong hoặc không cần nạp. */
  private reloadBootMs: number | null = null;

  add(sid: string, untilMs: number): void {
    const current = this.untilBySid.get(sid);
    if (current === undefined || untilMs > current) this.untilBySid.set(sid, untilMs);
  }

  has(sid: string, nowMs: number = Date.now()): boolean {
    const until = this.untilBySid.get(sid);
    if (until === undefined) return false;
    if (until > nowMs) return true;
    this.untilBySid.delete(sid);
    return false;
  }

  /** Các mục còn hạn; mục đã quá hạn bị bỏ (key Redis không còn cần nữa). */
  live(nowMs: number = Date.now()): PendingRevocation[] {
    const entries: PendingRevocation[] = [];
    for (const [sid, untilMs] of this.untilBySid) {
      if (untilMs > nowMs) entries.push({ sid, untilMs });
      else this.untilBySid.delete(sid);
    }
    return entries;
  }

  /** Redis đã ghi key cho đúng mục này: bỏ khỏi danh sách (giữ lại nếu sid vừa được thêm với hạn mới hơn). */
  settle(entry: PendingRevocation): void {
    if (this.untilBySid.get(entry.sid) === entry.untilMs) this.untilBySid.delete(entry.sid);
  }

  get size(): number {
    return this.untilBySid.size;
  }

  /** RevokedKeyOutbox bắt đầu nạp lại lúc khởi động (trước khi server nhận request). */
  beginReload(bootMs: number): void {
    this.reloadBootMs = bootMs;
  }

  /** Đã nạp xong, hoặc không cần nữa (mọi access token cấp trước lúc khởi động đã hết hạn). */
  finishReload(): void {
    this.reloadBootMs = null;
  }

  /**
   * Access token có claim `iat` = `issuedAtSec` có thể thuộc phiên tiến trình trước đã thu hồi mà danh sách chưa nạp
   * lại? Chỉ token cấp trước (hoặc trong đúng giây) khởi động: phiên đã thu hồi không đăng nhập hay xoay được token mới.
   */
  awaitingReload(issuedAtSec: number): boolean {
    return this.reloadBootMs !== null && issuedAtSec * 1000 <= this.reloadBootMs;
  }
}
