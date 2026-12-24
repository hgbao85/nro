// Chi tiết vi phạm D-01 cho `__DW_DEBUG__.smoothness.violationLog` (chỉ ở dev, CHỈ ĐỂ BÁO CÁO, QA-P1-18): giá trị và
// mốc giờ (performance.now() và giờ hệ thống) của VIOLATION_LOG_CAP vi phạm đầu tiên mỗi loại (a) độ trễ, (b) bước,
// (c) FPS, (d) lệch, và các lần reconcile của mình phải đặt thẳng (`snap`, cổng `self.snaps` = 0), để tách cơ chế
// "snapshot tới muộn" với "trang đứng hình" và đối chiếu hai trang, log server. Không đổi cổng hay ngưỡng nào
// (SmoothnessMeter vẫn đếm `over`, `self.snaps` vẫn là bộ đếm của PredictionSystem). Chỉ cấp phát khi có vi phạm;
// frame bình thường chỉ so một số (`pendingUntil`). Cửa sổ FPS ghi trung vị khoảng cách frame 2 s trước và 2 s sau cửa
// sổ (đổi tần số quét màn hình làm hai số khác nhau); phần "sau" điền khi đã đủ 2 s frame.
import type {
  DwDebugDelayViolation,
  DwDebugFpsViolation,
  DwDebugMotionViolation,
  DwDebugSnapEvent,
  DwDebugViolationLog,
} from '../debug/debug-types';
import type { FrameTimeline } from './frame-timeline';

export const VIOLATION_LOG_CAP = 20;
/** Quãng lấy trung vị khoảng cách frame trước và sau một cửa sổ FPS vi phạm. */
export const FRAME_PACE_SPAN_MS = 2_000;

export type DelayInput = Omit<DwDebugDelayViolation, 'epochMs'>;
export type FpsInput = Omit<DwDebugFpsViolation, 'startEpochMs' | 'endEpochMs' | 'before' | 'after'>;
export type SnapInput = Omit<DwDebugSnapEvent, 'epochMs'>;

/** Giờ hệ thống (ms) ứng với performance.now() = 0 của trang (0 khi môi trường không có `performance`). */
export function pageTimeOrigin(): number {
  return typeof performance === 'undefined' ? 0 : performance.timeOrigin;
}

/** Giá trị rỗng (chưa có vi phạm nào), dùng chung cho fixture của test. */
export const EMPTY_VIOLATION_LOG: DwDebugViolationLog = {
  cap: VIOLATION_LOG_CAP,
  delay: [],
  step: [],
  fps: [],
  drift: [],
  snap: [],
};

export class ViolationLog {
  private readonly delay: DwDebugDelayViolation[] = [];
  private readonly step: DwDebugMotionViolation[] = [];
  private readonly drift: DwDebugMotionViolation[] = [];
  private readonly fps: DwDebugFpsViolation[] = [];
  private readonly snap: DwDebugSnapEvent[] = [];
  /** Mốc sớm nhất mà một cửa sổ FPS đang chờ phần "sau" đủ 2 s; +∞ khi không chờ gì. */
  private pendingUntil = Number.POSITIVE_INFINITY;
  private cached: DwDebugViolationLog | null = EMPTY_VIOLATION_LOG;

  /** `timeOrigin`: giờ hệ thống (ms) ứng với performance.now() = 0 của trang. */
  constructor(
    private readonly timeline: FrameTimeline,
    private readonly timeOrigin: number,
  ) {}

  addDelay(v: DelayInput): void {
    if (this.delay.length >= VIOLATION_LOG_CAP) return;
    this.delay.push({ ...v, epochMs: this.epoch(v.at) });
    this.cached = null;
  }

  addMotion(
    kind: 'step' | 'drift',
    subject: number | 'self',
    px: number,
    frame: number,
    at: number,
    frameGapMs: number | null,
  ): void {
    const list = kind === 'step' ? this.step : this.drift;
    if (list.length >= VIOLATION_LOG_CAP) return;
    list.push({ subject, px, frameGapMs, frame, at, epochMs: this.epoch(at) });
    this.cached = null;
  }

  /** Reconcile của mình phải đặt thẳng, thấy ở frame `v.frame`. */
  addSnap(v: SnapInput): void {
    if (this.snap.length >= VIOLATION_LOG_CAP) return;
    this.snap.push({ ...v, epochMs: this.epoch(v.at) });
    this.cached = null;
  }

  /** Cửa sổ FPS vi phạm vừa đóng ở frame `v.endAt` (frame đó đã vào `timeline`). */
  addFps(v: FpsInput): void {
    if (this.fps.length >= VIOLATION_LOG_CAP) return;
    this.fps.push({
      ...v,
      startEpochMs: this.epoch(v.startAt),
      endEpochMs: this.epoch(v.endAt),
      before: this.timeline.pace(v.startAt - FRAME_PACE_SPAN_MS, v.startAt),
      after: null,
    });
    this.pendingUntil = Math.min(this.pendingUntil, v.endAt + FRAME_PACE_SPAN_MS);
    this.cached = null;
  }

  /** Mỗi frame vẽ, sau khi `now` đã vào `timeline`: điền phần "sau" của các cửa sổ FPS đã đủ 2 s. */
  onFrame(now: number): void {
    if (now < this.pendingUntil) return;
    let next = Number.POSITIVE_INFINITY;
    for (let i = 0; i < this.fps.length; i++) {
      const w = this.fps[i];
      if (w === undefined || w.after !== null) continue;
      const until = w.endAt + FRAME_PACE_SPAN_MS;
      if (now >= until) this.fps[i] = { ...w, after: this.timeline.pace(w.endAt, until) };
      else next = Math.min(next, until);
    }
    this.pendingUntil = next;
    this.cached = null;
  }

  /** Bản tóm tắt giữ lại tới lần đổi kế tiếp (đọc mỗi frame không cấp phát). */
  snapshot(): DwDebugViolationLog {
    if (this.cached !== null) return this.cached;
    this.cached = {
      cap: VIOLATION_LOG_CAP,
      delay: [...this.delay],
      step: [...this.step],
      fps: [...this.fps],
      drift: [...this.drift],
      snap: [...this.snap],
    };
    return this.cached;
  }

  private epoch(at: number): number {
    return this.timeOrigin + at;
  }
}
