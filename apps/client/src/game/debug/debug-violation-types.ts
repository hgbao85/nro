// Chi tiết vi phạm D-01 của `__DW_DEBUG__.smoothness.violationLog` (chỉ ở dev, CHỈ ĐỂ BÁO CÁO, QA-P1-18); debug-types.ts
// xuất lại các kiểu này. E2E import bằng `import type`.

/**
 * Chi tiết vi phạm theo loại (CHỈ ĐỂ BÁO CÁO, QA-P1-18): `at` = performance.now() của trang, `epochMs` = mốc giờ hệ
 * thống của cùng thời điểm (`performance.timeOrigin + at`), để đối chiếu với trang kia và log server.
 */
export interface DwDebugDelayViolation {
  /** (tick − renderTick) × 50, đo lúc áp dụng snapshot (D-01 a). */
  delayMs: number;
  tick: number;
  renderTick: number;
  /** Tick đích (công thức cũ arrivalTick − 2, D-54) cùng `now`. */
  targetTick: number;
  /** ms từ lần áp dụng snapshot trước; null khi chưa có. */
  gapMs: number | null;
  /** ms từ frame vẽ gần nhất; null khi chưa có frame. */
  sinceFrameMs: number | null;
  frame: number;
  at: number;
  epochMs: number;
}

/** Vi phạm bước (b) hoặc lệch (d) của một đối tượng ('self' hoặc eid). */
export interface DwDebugMotionViolation {
  subject: number | 'self';
  px: number;
  /** Khoảng cách tới frame vẽ trước (ms); null ở frame đầu. */
  frameGapMs: number | null;
  frame: number;
  at: number;
  epochMs: number;
}

/** Trung vị khoảng cách frame vẽ trong một quãng 2 s; `intervals` = số khoảng đã dùng (0 → `medianMs` null). */
export interface DwDebugFramePace {
  medianMs: number | null;
  intervals: number;
}

/** Cửa sổ 1 s có FPS < 55 (c). */
export interface DwDebugFpsViolation {
  fps: number;
  /** Số frame tính vào FPS của cửa sổ (không gồm frame mở cửa sổ). */
  frames: number;
  startAt: number;
  endAt: number;
  startEpochMs: number;
  endEpochMs: number;
  /** Khoảng trống dài nhất giữa hai frame trong cửa sổ và `at` của frame kết thúc khoảng đó. */
  longestGapMs: number;
  longestGapEndAt: number;
  /** 2 s trước cửa sổ; `after` = 2 s sau cửa sổ, null tới khi đủ 2 s (đổi tần số quét màn hình thì hai số khác nhau). */
  before: DwDebugFramePace;
  after: DwDebugFramePace | null;
  frame: number;
}

/**
 * Reconcile của mình phải đặt thẳng (sai lệch ≥ RECONCILE_SNAP_PX), thấy ở frame vẽ kế tiếp; cổng NT1-23 đòi
 * `self.snaps` = 0, tính cả lần trong 2 s khởi động.
 */
export interface DwDebugSnapEvent {
  /** `self.snaps` sau lần này (tăng hơn 1 khi có nhiều lần đặt thẳng giữa hai frame). */
  count: number;
  /** Sai lệch (px) của lần đặt thẳng gần nhất. */
  errPx: number | null;
  /** Bộ đo D-01 đã qua 2 s khởi động chưa (false = lần đặt thẳng nằm trong 2 s đầu sau welcome/map:enter). */
  measuring: boolean;
  frame: number;
  at: number;
  epochMs: number;
}

/** Vi phạm có giá trị và mốc giờ, mỗi loại giữ `cap` cái đầu tiên của màn Game (số đếm đủ nằm ở `over`, `snaps`). */
export interface DwDebugViolationLog {
  cap: number;
  delay: readonly DwDebugDelayViolation[];
  step: readonly DwDebugMotionViolation[];
  fps: readonly DwDebugFpsViolation[];
  drift: readonly DwDebugMotionViolation[];
  snap: readonly DwDebugSnapEvent[];
}
