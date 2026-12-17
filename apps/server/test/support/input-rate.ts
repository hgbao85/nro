// Gửi `move:input` đều theo một tốc độ cho integration test chống lạm dụng (NT1-28, D-35, PROTOCOL.md mục 7.1):
// cách "bù phần thiếu": mỗi lần thức (≈ 10 ms; Windows làm tròn timer lên ≈ 15,6 ms) gửi liền một lượt đủ số input lẽ
// ra đã gửi tính từ lúc bắt đầu, nên tốc độ trung bình đúng `perSec` dù timer trễ hay máy bận. Input thứ k (đếm từ 0)
// đến hạn ở mốc k / perSec giây. Seq do GameClient đánh (tăng ngặt, PROTOCOL.md mục 7.1).
import type { GameClient } from './game-client';

const WAKE_MS = 10;

export interface RateRun {
  /** `Date.now()` lúc gửi input đầu tiên (cùng đồng hồ với `LoggedEvent.at`). */
  startedAt: number;
  /** `Date.now()` lúc dừng gửi. */
  stoppedAt: number;
  /** Số input đã gửi. */
  sent: number;
  /** Seq của input cuối (0 nếu chưa gửi gì). */
  lastSeq: number;
}

export interface RateOptions {
  /** Dừng sớm khi trả true (ví dụ đã nhận `error` hay `kicked`); kiểm trước mỗi lượt gửi. */
  stop?: () => boolean;
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Gửi `buttons` với tốc độ `perSec` input/giây trong `durationMs`; dừng sớm khi `stop()` đúng hoặc socket rời kết nối
 * (bị kick, transport đóng). Trả mốc bắt đầu/kết thúc và số input đã gửi.
 */
export async function sendAtRate(
  client: GameClient,
  buttons: number,
  perSec: number,
  durationMs: number,
  options: RateOptions = {},
): Promise<RateRun> {
  const total = Math.floor((durationMs * perSec) / 1_000);
  const startedAt = Date.now();
  let sent = 0;
  let lastSeq = 0;
  for (;;) {
    const elapsed = Date.now() - startedAt;
    if (elapsed >= durationMs || sent >= total || options.stop?.() === true || !client.socket.connected) break;
    const due = Math.min(total, Math.floor((elapsed * perSec) / 1_000) + 1);
    if (due > sent) {
      lastSeq = await client.sendInputs(buttons, due - sent, 0);
      sent = due;
    }
    await sleep(WAKE_MS);
  }
  return { startedAt, stoppedAt: Date.now(), sent, lastSeq };
}
