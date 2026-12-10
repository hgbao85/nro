// Chạy việc sinh âm thanh theo từng lát ngắn (A-257) thay vì một tác vụ dài chặn luồng chính. Mỗi lát có ngân sách
// AUDIO_SYNTH_SLICE_MS, nhưng đồng hồ chỉ được kiểm sau mỗi AUDIO_SYNTH_STEP_UNITS đơn vị việc và lát nào cũng làm ít
// nhất một bước, nên một lát có thể vượt ngân sách tới một bước; `done` chạy ngay trong lát cuối (bên gọi chép mẫu vào
// AudioBuffer ở đó). Giữa hai lát trả luồng cho trình duyệt. Lịch mặc định là requestIdleCallback (thời gian rảnh giữa
// hai frame, không tranh thời gian vẽ; trang bận không có thời gian rảnh thì sau AUDIO_SYNTH_IDLE_TIMEOUT_MS vẫn chạy);
// trình duyệt không có requestIdleCallback thì setTimeout 0.
import { AUDIO_SYNTH_IDLE_TIMEOUT_MS, AUDIO_SYNTH_SLICE_MS, AUDIO_SYNTH_STEP_UNITS } from '../game-constants';

export interface SteppedJob {
  /** Làm tiếp khoảng `units` đơn vị việc; true khi đã xong. */
  step(units: number): boolean;
}

/** Xếp một lát ở tác vụ sau; `run(budgetMs)` nhận thời gian lát đó được dùng. Trả hàm huỷ. */
export type SliceScheduler = (run: (budgetMs: number) => void) => () => void;

interface IdleDeadlineLike {
  readonly didTimeout: boolean;
  timeRemaining(): number;
}

interface IdleHost {
  requestIdleCallback?: (cb: (deadline: IdleDeadlineLike) => void, opts: { timeout: number }) => number;
  cancelIdleCallback?: (id: number) => void;
}

export const idleSliceScheduler: SliceScheduler = (run) => {
  const host = globalThis as IdleHost;
  if (typeof host.requestIdleCallback === 'function' && typeof host.cancelIdleCallback === 'function') {
    const id = host.requestIdleCallback(
      (d) => run(d.didTimeout ? AUDIO_SYNTH_SLICE_MS : Math.min(AUDIO_SYNTH_SLICE_MS, d.timeRemaining())),
      { timeout: AUDIO_SYNTH_IDLE_TIMEOUT_MS },
    );
    return () => host.cancelIdleCallback?.(id);
  }
  const id = setTimeout(() => run(AUDIO_SYNTH_SLICE_MS), 0);
  return () => clearTimeout(id);
};

/**
 * Chạy `job` theo lát tới khi xong rồi gọi `done` (ở lát cuối). Lát đầu luôn ở tác vụ sau, không bao giờ trong hàm gọi
 * (ví dụ handler của thao tác đầu tiên). Trả hàm huỷ: sau khi huỷ, `job` không chạy thêm và `done` không được gọi.
 */
export function runInSlices(
  job: SteppedJob,
  schedule: SliceScheduler,
  now: () => number,
  done: () => void,
): () => void {
  let active = true;
  let cancelNext: (() => void) | null = null;
  const slice = (budgetMs: number): void => {
    cancelNext = null;
    if (!active) return;
    const start = now();
    let finished = job.step(AUDIO_SYNTH_STEP_UNITS);
    while (!finished && now() - start < budgetMs) finished = job.step(AUDIO_SYNTH_STEP_UNITS);
    if (!finished) {
      cancelNext = schedule(slice);
      return;
    }
    active = false;
    done();
  };
  cancelNext = schedule(slice);
  return () => {
    active = false;
    cancelNext?.();
    cancelNext = null;
  };
}
