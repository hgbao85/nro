// Đổi tick server sang đồng hồ performance.now() của một trang (NT1-25, TEST_PLAN mục 5.6.1). Bộ ghi trong trang đọc
// `__DW_DEBUG__` mỗi rAF và giữ cặp (now, tick) của mỗi frame mới, với `tick` = `serverTickNow(now)` của client (ước
// lượng tick server đang chạy, PROTOCOL.md mục 7.3, 7.4: mẫu time:pong có rtt nhỏ nhất; trên localhost sai số cỡ rtt/2,
// khoảng 1 ms). Mốc của tick T trên đồng hồ trang = now + (T − tick) × TICK_MS của frame có tick gần T nhất, để dùng đúng
// mẫu đồng hồ trang đang dùng lúc đó (mẫu tốt nhất có thể đổi sau mỗi time:pong). Tick T ở đây là mốc bắt đầu lý thuyết
// của tick T (A-195: tick số thực tuyến tính theo đồng hồ), nên một tick server chạy muộn cũng được tính vào phép đo.
import type { Page } from '@playwright/test';
import type { DwDebugSnapshot } from '../../apps/client/src/game/debug/debug-types';
import { sharedGame } from './shared';

/** [now, tick] của một frame. */
export type TickClockRecord = readonly [now: number, tick: number];

const KEY = '__e2eTickClock';
/** Trần số bản ghi (khoảng 10 phút ở 60 fps): bộ ghi không làm phình bộ nhớ trang nếu test quên dừng. */
const MAX_RECORDS = 36_000;

type DebugWindow = Window & { __DW_DEBUG__?: DwDebugSnapshot | null };

interface ClockState {
  running: boolean;
  last: number;
  records: [number, number][];
}

/** Bắt đầu ghi (gọi lại thì bắt đầu lượt mới). Frame chưa có mẫu đồng hồ (`tick` = 0) bị bỏ. */
export async function startTickClock(page: Page): Promise<void> {
  await page.evaluate(
    ({ key, max }) => {
      const w = window as unknown as DebugWindow & Record<string, unknown>;
      const state: ClockState = { running: true, last: -1, records: [] };
      w[key] = state;
      const loop = (): void => {
        if (!state.running) return;
        const d = w.__DW_DEBUG__;
        if (d !== null && d !== undefined && d.frame !== state.last && d.tick > 0 && state.records.length < max) {
          state.last = d.frame;
          state.records.push([d.now, d.tick]);
        }
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    },
    { key: KEY, max: MAX_RECORDS },
  );
}

/** Dừng và lấy mọi bản ghi của lượt hiện tại. */
export async function stopTickClock(page: Page): Promise<TickClockRecord[]> {
  return page.evaluate((key) => {
    const state = (window as unknown as Record<string, unknown>)[key] as ClockState | undefined;
    if (state === undefined) return [];
    state.running = false;
    return state.records;
  }, KEY);
}

export interface PageTimeOfTick {
  /** performance.now() của trang tại mốc bắt đầu tick. */
  at: number;
  /** |tick của frame dùng để đổi − tick cần đổi| (tick); lớn thì phép đổi phải ngoại suy xa hơn. */
  distanceTicks: number;
}

/** Mốc trên đồng hồ trang của tick `tick`; null khi không có bản ghi nào. */
export function pageTimeOfTick(records: readonly TickClockRecord[], tick: number): PageTimeOfTick | null {
  let best: TickClockRecord | undefined;
  for (const r of records) {
    if (best === undefined || Math.abs(r[1] - tick) < Math.abs(best[1] - tick)) best = r;
  }
  if (best === undefined) return null;
  return { at: best[0] + (tick - best[1]) * sharedGame.TICK_MS, distanceTicks: Math.abs(best[1] - tick) };
}
