// Dự đoán và reconcile nhân vật mình (P1-42, PROTOCOL.md mục 7.6, ARCHITECTURE.md mục 6.4 bước 1 và 3).
// Bước cố định 50 ms theo đồng hồ `performance.now()` của client (A-232): mỗi bước lấy `buttons`, gửi đúng một
// `move:input` qua cổng của socket rồi mới chạy `stepPlayer` cục bộ; cổng đóng (`sendInput` trả false) thì ngừng bước.
// Snapshot của server: bỏ input đã ack, lấy x/y/vx/vy/flags của server ghép bộ đếm nội bộ trong history rồi chạy lại
// các input còn chờ; lệch < 0,5 px giữ dự đoán, < 64 px làm mượt bằng offset, còn lại snap.
import {
  CLIENT_MAX_STEPS_PER_FRAME,
  createPlayerState,
  physicsFlags,
  RECONCILE_IGNORE_PX,
  RECONCILE_SNAP_PX,
  stepPlayer,
  TICK_MS,
  TICK_SEC,
  withServerKinematics,
  type CollisionGrid,
  type Facing,
  type PlayerPhysicsState,
  type WorldSnapshot,
} from '@dw/shared';
import type { Vec2 } from '../bridge/game-events';
import { InputHistory } from './input-history';
import { VisualOffset } from './visual-offset';

/** Cổng gửi input; trả false khi cổng D-29 đang đóng hoặc mất kết nối (không gửi được). */
export interface PredictionPort {
  sendInput(seq: number, buttons: number): boolean;
}

export interface PredictionOptions {
  /** Gọi khi nhân vật mình bắt đầu nhảy trong một bước thật (vy từ ≥ 0 sang < 0), không gọi khi replay (A-225). */
  onLocalJump?: () => void;
  /** Số bước gần nhất giữ trong `recentStepY` (mặc định 64, A-229). */
  recentStepCount?: number;
}

const DEFAULT_RECENT_STEP_COUNT = 64;
/** Ngưỡng của bộ đếm `correctionsOver2Px` (tiêu chí P1-42, A-229). */
const CORRECTION_REPORT_PX = 2;

export class PredictionSystem {
  private readonly history = new InputHistory();
  private readonly offset = new VisualOffset();
  private readonly onLocalJump: (() => void) | undefined;
  private readonly recentY: number[];
  private recentHead = 0;
  private recentCount = 0;
  private recentView: readonly number[] | null = null;
  private grid: CollisionGrid | null = null;
  private baseline: PlayerPhysicsState = createPlayerState(0, 0);
  private prev: PlayerPhysicsState = this.baseline;
  private current: PlayerPhysicsState = this.baseline;
  private readonly serverPos: Vec2 = { x: 0, y: 0 };
  private serverFlagBits = 0;
  private hasServer = false;
  private active = false;
  /** Sau `suspend()` tới `enterMap()`: không bước, không reconcile (khung vẽ cuối giữ nguyên, A-233, A-234). */
  private awaitingMap = false;
  private accumulator = 0;
  private lastNow: number | null = null;
  private seq = 1;
  private lastAckSeq = 0;
  private correctionCount = 0;
  private correctionOver2Count = 0;
  private snapTotal = 0;
  private lastSnapErr: number | null = null;
  private readonly renderOut: Vec2 = { x: 0, y: 0 };
  private readonly offsetOut: Vec2 = { x: 0, y: 0 };

  constructor(
    private readonly port: PredictionPort,
    private readonly sample: () => number,
    opts: PredictionOptions = {},
  ) {
    this.onLocalJump = opts.onLocalJump;
    const count = opts.recentStepCount ?? DEFAULT_RECENT_STEP_COUNT;
    this.recentY = new Array<number>(Math.max(1, Math.floor(count))).fill(0);
  }

  /** `session:welcome`: kết nối mới bắt đầu lại seq từ 1, bỏ input chờ của kết nối cũ (A-42, PROTOCOL.md mục 7.1). */
  resetSequence(): void {
    this.seq = 1;
    this.lastAckSeq = 0;
    this.history.clear();
  }

  /** `map:enter`: ngừng bước và gửi, bỏ input chờ; giữ `nextSeq` (PROTOCOL.md mục 7.2) và khung vẽ cuối (A-233). */
  suspend(): void {
    this.active = false;
    this.awaitingMap = true;
    this.accumulator = 0;
    this.history.clear();
    this.offset.reset();
    this.prev = this.current;
  }

  /** Map mới dựng xong: trạng thái dự đoán đặt lại tại spawn (A-233); server đang giữ entity đứng yên ở đó. */
  enterMap(spawn: { x: number; y: number; facing: Facing }, grid: CollisionGrid): void {
    this.grid = grid;
    this.awaitingMap = false;
    this.baseline = createPlayerState(spawn.x, spawn.y, spawn.facing, grid);
    this.prev = this.baseline;
    this.current = this.baseline;
    this.history.clear();
    this.offset.reset();
    this.accumulator = 0;
    this.serverPos.x = this.baseline.x;
    this.serverPos.y = this.baseline.y;
    this.serverFlagBits = physicsFlags(this.baseline);
    this.hasServer = true;
    this.recentHead = 0;
    this.recentCount = 0;
    this.recentView = null;
  }

  /** Cổng gameplay mở (ack `map:ready` ok) hoặc đóng. */
  setActive(active: boolean): void {
    this.active = active;
    if (!active) {
      this.accumulator = 0;
      this.prev = this.current;
    }
  }

  /** Mỗi frame: cộng dồn thời gian, chạy các bước cố định đến hạn (tối đa CLIENT_MAX_STEPS_PER_FRAME). */
  advance(nowMs: number): void {
    const frame = this.lastNow === null ? 0 : Math.max(0, nowMs - this.lastNow);
    this.lastNow = nowMs;
    const grid = this.grid;
    if (!this.active || grid === null || this.awaitingMap) {
      this.accumulator = 0;
      this.prev = this.current;
      return;
    }
    this.accumulator += frame;
    // Tab vừa hiện lại hoặc frame rất dài: chỉ chạy một bước, không gửi dồn (ARCHITECTURE.md mục 6.4).
    if (this.accumulator > CLIENT_MAX_STEPS_PER_FRAME * TICK_MS) this.accumulator = TICK_MS;
    while (this.accumulator >= TICK_MS) {
      const buttons = this.sample();
      if (!this.port.sendInput(this.seq, buttons)) {
        this.accumulator = 0;
        this.prev = this.current;
        break;
      }
      this.stepOnce(this.seq, buttons, grid);
      this.seq++;
      this.accumulator -= TICK_MS;
    }
  }

  /** Reconcile theo self của `world:snapshot` (PROTOCOL.md mục 7.6). */
  reconcile(s: WorldSnapshot): void {
    const [, ackSeq, self] = s;
    const [x, y, vx, vy, flags] = self;
    this.lastAckSeq = ackSeq;
    this.serverPos.x = x;
    this.serverPos.y = y;
    this.serverFlagBits = flags;
    this.hasServer = true;
    const grid = this.grid;
    if (grid === null || this.awaitingMap) return; // snapshot trước khi map mới dựng xong: runtime giữ lại (A-234)
    this.history.dropThrough(ackSeq);
    const base = this.history.stateAt(ackSeq) ?? this.baseline;
    const authoritative = withServerKinematics(base, x, y, vx, vy, flags);
    const replayed = this.history.replay(authoritative, (state, buttons) => stepPlayer(state, buttons, grid, TICK_SEC));
    const ex = this.current.x - replayed.x;
    const ey = this.current.y - replayed.y;
    const err = Math.hypot(ex, ey);
    if (err < RECONCILE_IGNORE_PX) return;
    this.correctionCount++;
    if (err > CORRECTION_REPORT_PX) this.correctionOver2Count++;
    if (err < RECONCILE_SNAP_PX) this.offset.add(ex, ey, this.lastNow ?? 0);
    else {
      this.offset.reset();
      this.snapTotal++;
      this.lastSnapErr = err;
    }
    this.prev = { ...this.prev, x: this.prev.x - ex, y: this.prev.y - ey };
    this.current = replayed;
  }

  /** Vị trí vẽ: nội suy giữa hai bước gần nhất (alpha = accumulator / 50 ms) cộng offset làm mượt. */
  renderPosition(nowMs: number): Readonly<Vec2> {
    const alpha = this.accumulator / TICK_MS;
    const off = this.offset.current(nowMs, this.offsetOut);
    this.renderOut.x = this.prev.x + (this.current.x - this.prev.x) * alpha + off.x;
    this.renderOut.y = this.prev.y + (this.current.y - this.prev.y) * alpha + off.y;
    return this.renderOut;
  }

  get predicted(): PlayerPhysicsState {
    return this.current;
  }

  /** Vị trí self của snapshot gần nhất (spawn của `map:enter` trước snapshot đầu); `null` trước map đầu tiên. */
  get server(): Readonly<Vec2> | null {
    return this.hasServer ? this.serverPos : null;
  }

  /** `flags` của self trong snapshot gần nhất (cờ của spawn trước snapshot đầu). */
  get serverFlags(): number {
    return this.serverFlagBits;
  }

  get ackSeq(): number {
    return this.lastAckSeq;
  }

  get pendingCount(): number {
    return this.history.size;
  }

  get corrections(): number {
    return this.correctionCount;
  }

  get correctionsOver2Px(): number {
    return this.correctionOver2Count;
  }

  /** Số lần reconcile phải đặt thẳng (sai lệch ≥ RECONCILE_SNAP_PX); D-01 đòi 0 khi mạng ổn định (A-304). */
  get snapCount(): number {
    return this.snapTotal;
  }

  /** Sai lệch (px) của lần reconcile đặt thẳng gần nhất; null khi chưa có (chỉ báo cáo, `violationLog.snap`). */
  get lastSnapErrPx(): number | null {
    return this.lastSnapErr;
  }

  get nextSeq(): number {
    return this.seq;
  }

  /** y dự đoán sau mỗi bước cố định gần nhất, cũ trước mới sau (chỉ bước thật, không gồm replay). */
  get recentStepY(): readonly number[] {
    if (this.recentView === null) {
      const out: number[] = [];
      const cap = this.recentY.length;
      const start = (this.recentHead - this.recentCount + cap) % cap;
      for (let i = 0; i < this.recentCount; i++) out.push(this.recentY[(start + i) % cap] ?? 0);
      this.recentView = out;
    }
    return this.recentView;
  }

  private stepOnce(seq: number, buttons: number, grid: CollisionGrid): void {
    const before = this.current;
    const after = stepPlayer(before, buttons, grid, TICK_SEC);
    this.prev = before;
    this.current = after;
    if (before.vy >= 0 && after.vy < 0) this.onLocalJump?.();
    this.history.push(seq, buttons, after);
    this.recordStepY(after.y);
  }

  private recordStepY(y: number): void {
    const cap = this.recentY.length;
    this.recentY[this.recentHead] = y;
    this.recentHead = (this.recentHead + 1) % cap;
    if (this.recentCount < cap) this.recentCount++;
    this.recentView = null;
  }
}
