// Số đo "mượt" của D-01 cho `__DW_DEBUG__.smoothness` (C4.2, A-303, A-304; chỉ ở dev), ngưỡng giữ nguyên D-01:
// (a) độ trễ nội suy lúc áp dụng mỗi snapshot không giữ lại: (tick − renderTick) × 50 ∈ [70, 130] ms, `renderTick` đọc
// thuần ngay sau `noteSnapshot` với cùng `now` (D-49, D-54; đồng hồ vẽ giữ mẫu này trong [75, 125]); (b) bước vẽ giữa
// MỌI cặp frame liên tiếp ≤ 32 px kể cả khi giật, chỉ bỏ gián đoạn do server (frame đầu sau spawn, `snap` qua hai mẫu
// server lệch > 96 px, frame mang session:welcome/map:enter mới); `snap` do client của người khác (frame giật, đồng hồ
// nhảy) và snap reconcile của mình vẫn tính; (c) FPS mỗi cửa sổ 1 s ≥ 55; (d) lệch ≤ 33 px ở trạng thái ổn định (đứng
// đất cả hai phía, anim IDLE/WALK/RUN, không gián đoạn trong 500 ms trước): người khác là vị trí vẽ ↔ mẫu server mới
// nhất, mình là `self.predicted` ↔ `self.server` (ARCHITECTURE.md mục 9.2, 16.3).
// Đo từ 2 s sau mỗi lần đặt lại (welcome, map:enter); phân phối cộng dồn suốt màn Game; giữ 50 vi phạm đầu tiên, và
// `violationLog` (violation-log.ts) giữ 20 vi phạm đầu mỗi loại và 20 lần reconcile đặt thẳng đầu tiên, kèm giá trị,
// mốc giờ (chỉ báo cáo, QA-P1-18).
// `extras` (smoothness-extras.ts) chỉ để báo cáo, không phải cổng: frame cạn dữ liệu, lệch lúc nhảy/rơi, mẫu độ trễ âm,
// độ trễ theo đích (công thức cũ `targetTick`, D-54).
import { AnimId, EntityFlags, INTERP_DELAY_MS, RUN_SPEED, TICK_MS, TILE_SIZE } from '@dw/shared';
import type { ClockReadout } from '../../net/clock-sync';
import type { DwDebugSmoothness, DwDebugViolation } from '../debug/debug-types';
import type { RemoteRender } from '../systems/interpolation-system';
import { FpsWindow, FrameTimeline } from './frame-timeline';
import { Histogram } from './histogram';
import { SmoothnessExtras } from './smoothness-extras';
import { pageTimeOrigin, ViolationLog } from './violation-log';

export const SMOOTHNESS_WARMUP_MS = 2_000;
const DELAY_TOLERANCE_MS = 30;
const DELAY_MIN_MS = INTERP_DELAY_MS - DELAY_TOLERANCE_MS; // 70
const DELAY_MAX_MS = INTERP_DELAY_MS + DELAY_TOLERANCE_MS; // 130
const STEP_MAX_PX = TILE_SIZE; // 32
const DRIFT_MAX_PX = (RUN_SPEED * 150) / 1_000; // 33
const DRIFT_QUIET_MS = 500;
const FPS_MIN = 55;
const FPS_WINDOW_MS = 1_000;
const VIOLATIONS_MAX = 50;
const STEADY_ANIMS: ReadonlySet<number> = new Set<number>([AnimId.IDLE, AnimId.WALK, AnimId.RUN]);
const grounded = (flags: number): boolean => (flags & EntityFlags.GROUNDED) !== 0;
type Metric = DwDebugViolation['metric'];
type Subject = DwDebugViolation['subject'];

/** x, y = vị trí đang vẽ (bước, D-01 b); predictedX/Y = vị trí dự đoán (lệch, D-01 d); anim suy từ trạng thái dự đoán. */
export interface MeterSelf {
  readonly x: number;
  readonly y: number;
  readonly predictedX: number;
  readonly predictedY: number;
  readonly serverX: number;
  readonly serverY: number;
  readonly grounded: boolean;
  readonly serverGrounded: boolean;
  readonly anim: number;
}

export interface MeterFrame {
  readonly frame: number;
  readonly now: number;
  /** Bộ đếm session:welcome / map:enter của màn Game (đổi so với frame trước = frame mang gián đoạn). */
  readonly welcomes: number;
  readonly enters: number;
  readonly renderTick: number;
  readonly latestSnapshotTick: number;
  readonly self: MeterSelf | null;
  readonly others: { forEach(fn: (r: Readonly<RemoteRender>) => void): void };
}

type Prev = { x: number; y: number; frame: number; discAt: number };

export class SmoothnessMeter {
  private started = false;
  private since = 0;
  private lastNow = 0;
  private frames = 0;
  private frameNo = 0;
  private prevFrameNo = -1;
  private lastDelay: number | null = null;
  private seenWelcomes = 0;
  private seenEnters = 0;
  private readonly delay = new Histogram(0, 400, 1);
  private readonly delayFrame = new Histogram(0, 400, 1);
  private readonly stepSelf = new Histogram(0, 200, 0.25);
  private readonly stepOthers = new Histogram(0, 200, 0.25);
  private readonly driftSelf = new Histogram(0, 200, 0.25);
  private readonly driftOthers = new Histogram(0, 200, 0.25);
  private readonly fps = new Histogram(0, 240, 1);
  private readonly excluded = { spawn: 0, teleport: 0, welcome: 0, mapEnter: 0 };
  private readonly modes = { interp: 0, hold: 0, extrap: 0, snap: 0 };
  private readonly violations: DwDebugViolation[] = [];
  private readonly extras = new SmoothnessExtras();
  private violationsView: readonly DwDebugViolation[] = [];
  private readonly prevSelf: Prev = { x: 0, y: 0, frame: -1, discAt: 0 };
  private readonly prevOthers = new Map<number, Prev>();
  private readonly fpsWin = new FpsWindow();
  private measuringNow = false;
  private hasFrame = false;
  /** Khoảng tới frame vẽ trước của frame đang xử lý; null ở frame đầu. */
  private frameGap: number | null = null;
  private lastSnapshotAt: number | null = null;
  private readonly timeline = new FrameTimeline();
  /** `violationLog`; DebugProbe ghi thêm các lần reconcile của mình phải đặt thẳng (`snap`). */
  readonly log: ViolationLog;
  private readonly visit = (r: Readonly<RemoteRender>): void => this.other(r);
  private readonly sweep = (p: Prev, eid: number): void => {
    if (p.frame !== this.frameNo) this.prevOthers.delete(eid);
  };

  /** `timeOrigin`: giờ hệ thống ứng với `now` = 0, cho `epochMs` của `violationLog` (mặc định của trang). */
  constructor(
    private readonly clock: Pick<ClockReadout, 'renderTick' | 'targetTick'>,
    timeOrigin: number = pageTimeOrigin(),
  ) {
    this.log = new ViolationLog(this.timeline, timeOrigin);
  }

  /** Mẫu độ trễ gần nhất đo lúc áp dụng snapshot (`__DW_DEBUG__.interp.lastDelayMs`). */
  get lastDelayMs(): number | null {
    return this.lastDelay;
  }

  /** `session:welcome`, `map:enter`: bắt đầu lại 2 s khởi động, bỏ vị trí của frame trước. */
  reset(now: number): void {
    this.started = true;
    this.since = now;
    this.prevSelf.frame = -1;
    this.prevSelf.discAt = now;
    this.prevOthers.clear();
    this.fpsWin.clear();
    this.extras.reset(now);
  }

  /** Snapshot vừa áp dụng (không tính bản giữ lại trước khi dựng map), gọi sau `noteSnapshot` với cùng `now`. */
  onSnapshotApplied(tick: number, now: number): void {
    const gapMs = this.lastSnapshotAt === null ? null : now - this.lastSnapshotAt;
    this.lastSnapshotAt = now;
    const r = this.clock.renderTick(now);
    if (!Number.isFinite(r)) return;
    const d = (tick - r) * TICK_MS;
    this.lastDelay = d;
    const measuring = this.isMeasuring(now);
    this.extras.delaySample(d, measuring, now);
    const targetTick = this.clock.targetTick(now);
    const t = (tick - targetTick) * TICK_MS; // điều công thức cũ đo được (chỉ báo cáo)
    this.extras.targetDelaySample(t, t < DELAY_MIN_MS || t > DELAY_MAX_MS, measuring);
    if (!measuring || !this.gate(this.delay, 'delay', 'self', d, d < DELAY_MIN_MS || d > DELAY_MAX_MS, now)) return;
    const sinceFrameMs = this.hasFrame ? now - this.lastNow : null;
    const sample = { delayMs: d, tick, renderTick: r, targetTick, gapMs, sinceFrameMs };
    this.log.addDelay({ ...sample, frame: this.frameNo, at: now });
  }

  /** Một lần mỗi frame vẽ. */
  onFrame(i: MeterFrame): void {
    this.frameGap = this.hasFrame ? i.now - this.lastNow : null;
    this.hasFrame = true;
    this.frameNo = i.frame;
    this.lastNow = i.now;
    this.timeline.push(i.now);
    this.log.onFrame(i.now);
    const newWelcome = i.welcomes !== this.seenWelcomes;
    const newEnter = i.enters !== this.seenEnters;
    this.seenWelcomes = i.welcomes;
    this.seenEnters = i.enters;
    if (newWelcome) this.excluded.welcome += 1;
    if (newEnter) this.excluded.mapEnter += 1;
    const cut = newWelcome || newEnter;
    if (cut) {
      this.prevSelf.frame = -1;
      this.prevOthers.clear();
    }
    const measuring = this.isMeasuring(i.now);
    this.measuringNow = measuring;
    this.extras.frame(i.renderTick, i.latestSnapshotTick, measuring, i.now);
    if (measuring) {
      this.frames += 1;
      this.fpsWindow(i.now);
      if (Number.isFinite(i.renderTick) && i.latestSnapshotTick > 0) {
        const d = (i.latestSnapshotTick - i.renderTick) * TICK_MS;
        this.delayFrame.add(d, d < DELAY_MIN_MS || d > DELAY_MAX_MS); // chỉ tham khảo (D-49)
      }
    }
    this.selfFrame(i.self, cut, measuring, i.now);
    if (!cut) i.others.forEach(this.visit);
    this.prevOthers.forEach(this.sweep);
    this.prevFrameNo = i.frame;
  }

  snapshot(): DwDebugSmoothness {
    return {
      sinceMs: this.since,
      measuring: this.isMeasuring(this.lastNow),
      frames: this.frames,
      interpDelayMs: this.delay.distribution(),
      interpDelayFrameMs: this.delayFrame.distribution(),
      stepPx: { self: this.stepSelf.distribution(), others: this.stepOthers.distribution() },
      driftPx: { self: this.driftSelf.distribution(), others: this.driftOthers.distribution() },
      fps: this.fps.distribution(),
      excluded: { ...this.excluded },
      modes: { ...this.modes },
      violations: this.violationsView,
      violationLog: this.log.snapshot(),
      extras: this.extras.snapshot(),
    };
  }

  private isMeasuring(now: number): boolean {
    return this.started && now - this.since >= SMOOTHNESS_WARMUP_MS;
  }

  private fpsWindow(now: number): void {
    const w = this.fpsWin;
    const start = w.start;
    if (start === null) {
      w.open(now); // khởi tạo, reset
      return;
    }
    w.add(now);
    const elapsed = now - start;
    if (elapsed < FPS_WINDOW_MS) return;
    const v = (w.frames * 1_000) / elapsed;
    if (this.gate(this.fps, 'fps', 'self', v, v < FPS_MIN, now)) {
      const { frames, longestGapMs, longestGapEndAt } = w;
      this.log.addFps({
        fps: v,
        frames,
        startAt: start,
        endAt: now,
        longestGapMs,
        longestGapEndAt,
        frame: this.frameNo,
      });
    }
    w.open(now);
  }

  private selfFrame(s: MeterSelf | null, cut: boolean, measuring: boolean, now: number): void {
    const prev = this.prevSelf;
    if (s === null || cut) {
      prev.frame = -1;
      return;
    }
    if (measuring && prev.frame === this.prevFrameNo) {
      const step = Math.hypot(s.x - prev.x, s.y - prev.y);
      this.motion(this.stepSelf, 'step', 'self', step, step > STEP_MAX_PX, now);
    }
    if (measuring && now - prev.discAt >= DRIFT_QUIET_MS) {
      const dy = s.predictedY - s.serverY;
      const drift = Math.hypot(s.predictedX - s.serverX, dy); // self.predicted ↔ self.server
      const steady = s.grounded && s.serverGrounded && STEADY_ANIMS.has(s.anim);
      if (steady) this.motion(this.driftSelf, 'drift', 'self', drift, drift > DRIFT_MAX_PX, now);
      else this.extras.airDrift('self', drift, Math.abs(dy), s.anim, now); // chỉ báo cáo
    }
    prev.x = s.x;
    prev.y = s.y;
    prev.frame = this.frameNo;
  }

  private other(r: Readonly<RemoteRender>): void {
    const now = this.lastNow;
    const measuring = this.measuringNow;
    let prev = this.prevOthers.get(r.eid);
    if (prev === undefined) {
      prev = { x: r.x, y: r.y, frame: -1, discAt: now };
      this.prevOthers.set(r.eid, prev);
    }
    if (measuring) this.modes[r.mode] += 1;
    if (r.discontinuity) {
      prev.discAt = now;
      if (measuring) this.excluded[r.mode === 'snap' ? 'teleport' : 'spawn'] += 1;
    } else if (measuring && prev.frame === this.prevFrameNo) {
      const step = Math.hypot(r.x - prev.x, r.y - prev.y);
      this.motion(this.stepOthers, 'step', r.eid, step, step > STEP_MAX_PX, now);
    }
    if (measuring && !r.discontinuity && now - prev.discAt >= DRIFT_QUIET_MS) {
      const dy = r.y - r.serverY;
      const drift = Math.hypot(r.x - r.serverX, dy);
      const steady = grounded(r.flags) && grounded(r.serverFlags) && STEADY_ANIMS.has(r.anim);
      if (steady) this.motion(this.driftOthers, 'drift', r.eid, drift, drift > DRIFT_MAX_PX, now);
      else this.extras.airDrift(r.eid, drift, Math.abs(dy), r.anim, now); // chỉ báo cáo
    }
    prev.x = r.x;
    prev.y = r.y;
    prev.frame = this.frameNo;
  }

  /** Bước (b) hoặc lệch (d): cổng như `gate`, vi phạm thì ghi thêm vào `violationLog`. */
  private motion(h: Histogram, kind: 'step' | 'drift', subject: Subject, px: number, over: boolean, now: number): void {
    if (this.gate(h, kind, subject, px, over, now)) {
      this.log.addMotion(kind, subject, px, this.frameNo, now, this.frameGap);
    }
  }

  /**
   * Ghi mẫu; vi phạm thì giữ lại (50 cái đầu) và trả true (người gọi ghi chi tiết vào `violationLog`). Chỉ số chung
   * (độ trễ, FPS) ghi `subject: 'self'`.
   */
  private gate(h: Histogram, metric: Metric, subject: Subject, value: number, over: boolean, now: number): boolean {
    h.add(value, over);
    if (!over) return false;
    if (this.violations.length < VIOLATIONS_MAX) {
      this.violations.push({ metric, subject, value, frame: this.frameNo, now });
      this.violationsView = [...this.violations];
    }
    return true;
  }
}
