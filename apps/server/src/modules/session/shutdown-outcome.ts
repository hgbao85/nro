// Kết quả bước lưu khi tắt êm (ARCHITECTURE.md mục 8.6 bước 3; D-52, A-298): GameShutdownService ghi lại số nhân vật
// chưa lưu được; main.ts đọc `lostData` lúc tiến trình thoát để đổi mã 0 thành 1 (`armShutdownExitCode`). Bước lưu
// bắt đầu mà không xong (ném lỗi giữa chừng) cũng tính là mất dữ liệu: không biết bản nào đã vào DB.
import { Injectable } from '@nestjs/common';

/** Mã thoát khi tắt êm xong mà còn nhân vật chưa lưu (D-52). */
export const SHUTDOWN_UNSAVED_EXIT_CODE = 1;

/** Mã thoát cuối: chỉ đổi 0 (tắt êm xong) thành 1 khi mất dữ liệu; mã khác 0 (chốt 15 s, lỗi) giữ nguyên. */
export function shutdownExitCode(requested: number, lostData: boolean): number {
  return requested === 0 && lostData ? SHUTDOWN_UNSAVED_EXIT_CODE : requested;
}

@Injectable()
export class ShutdownOutcome {
  private unsavedCount = 0;
  private flushSettled = true;

  flushStarted(): void {
    this.flushSettled = false;
  }

  flushFinished(unsaved: number): void {
    this.unsavedCount = unsaved;
    this.flushSettled = true;
  }

  /** Số nhân vật chưa lưu được; `null` khi bước lưu chưa xong. */
  get unsaved(): number | null {
    return this.flushSettled ? this.unsavedCount : null;
  }

  get lostData(): boolean {
    return !this.flushSettled || this.unsavedCount > 0;
  }
}
