// Hai bộ lấy mẫu phía tiến trình test cho điều tra "trang khựng" của NT1-23 (QA-P1-18, CHỈ ĐỂ BÁO CÁO):
// - `startCdpMetrics(page)`: mỗi ~1 s gọi CDP `Performance.getMetrics` của trang (chỉ Chromium; trình duyệt khác hoặc
//   lỗi CDP → null, không làm đỏ test): heap JS đã dùng (chính xác; `performance.memory` trong trang chỉ có giá trị làm
//   tròn và giữ nguyên tới 20 phút nếu không bật cờ `--enable-precise-memory-info`, nên không thấy được GC), tổng thời
//   gian tác vụ / script / layout / style của luồng chính (hiệu giữa hai mẫu = mức bận mỗi giây), và thời gian khứ hồi
//   của lệnh (lệnh chạy trên luồng chính của trang: khứ hồi dài = luồng chính bận). Mốc là Date.now() của tiến trình test.
// - `startProcessLag()`: hẹn giờ 50 ms trong tiến trình test, ghi độ trễ lớn nhất mỗi giây hệ thống: nếu cả tiến trình
//   test cũng khựng cùng lúc với hai trang thì nguyên nhân nằm ở cấp hệ điều hành.
import type { CDPSession, Page } from '@playwright/test';

const CDP_EVERY_MS = 1_000;
const LAG_EVERY_MS = 50;
const SAMPLES_MAX = 1_800;
const MB = 1_048_576;

export interface CdpSample {
  /** Date.now() của tiến trình test lúc gửi lệnh. */
  at: number;
  rttMs: number;
  heapUsedMb: number;
  heapTotalMb: number;
  /** Giây cộng dồn của luồng chính (TaskDuration, ScriptDuration, LayoutDuration, RecalcStyleDuration). */
  taskS: number;
  scriptS: number;
  layoutS: number;
  styleS: number;
}

export interface CdpMetrics {
  stop(): Promise<CdpSample[]>;
}

export async function startCdpMetrics(page: Page): Promise<CdpMetrics | null> {
  let session: CDPSession;
  try {
    session = await page.context().newCDPSession(page);
    await session.send('Performance.enable');
  } catch {
    return null;
  }
  const samples: CdpSample[] = [];
  let busy = false;
  const timer = setInterval(() => {
    if (busy || samples.length >= SAMPLES_MAX) return;
    busy = true;
    const at = Date.now();
    session
      .send('Performance.getMetrics')
      .then((r) => {
        const m = new Map(r.metrics.map((x) => [x.name, x.value] as const));
        const v = (k: string): number => m.get(k) ?? 0;
        samples.push({
          at,
          rttMs: Date.now() - at,
          heapUsedMb: v('JSHeapUsedSize') / MB,
          heapTotalMb: v('JSHeapTotalSize') / MB,
          taskS: v('TaskDuration'),
          scriptS: v('ScriptDuration'),
          layoutS: v('LayoutDuration'),
          styleS: v('RecalcStyleDuration'),
        });
      })
      .catch(() => undefined)
      .finally(() => {
        busy = false;
      });
  }, CDP_EVERY_MS);
  return {
    async stop(): Promise<CdpSample[]> {
      clearInterval(timer);
      try {
        await session.send('Performance.disable');
        await session.detach();
      } catch {
        // trang đã đóng hoặc phiên CDP đã tách: giữ các mẫu đã có
      }
      return samples;
    },
  };
}

/** Một giây hệ thống (`sec` = floor(Date.now() / 1000)) của tiến trình test. */
export interface ProcessLagSecond {
  sec: number;
  lagMaxMs: number;
}

export interface ProcessLag {
  stop(): ProcessLagSecond[];
}

export function startProcessLag(): ProcessLag {
  const seconds: ProcessLagSecond[] = [];
  let expected = Date.now() + LAG_EVERY_MS;
  const timer = setInterval(() => {
    const now = Date.now();
    const late = Math.max(0, now - expected);
    expected = now + LAG_EVERY_MS;
    const sec = Math.floor(now / 1_000);
    const last = seconds[seconds.length - 1];
    if (last !== undefined && last.sec === sec) last.lagMaxMs = Math.max(last.lagMaxMs, late);
    else if (seconds.length < SAMPLES_MAX) seconds.push({ sec, lagMaxMs: late });
  }, LAG_EVERY_MS);
  return {
    stop(): ProcessLagSecond[] {
      clearInterval(timer);
      return seconds;
    },
  };
}
