// Phần debug của dev mà GameRuntime giữ khi có DebugSink (D-18, NT1-40; C4): đếm frame, thông tin phiên
// (session:welcome, map:enter), máy đo D-01 (`SmoothnessMeter`), rồi ghi khung `__DW_DEBUG__` mỗi frame.
// Bản production không có sink nên không tạo lớp này.
import { deriveAnim, EntityFlags, type MapEnterPayload } from '@dw/shared';
import type { ClockReadout } from '../../net/clock-sync';
import type { DebugSink, DwDebugSessionEnter } from '../debug/debug-types';
import type { PredictionSystem } from '../systems/prediction-system';
import { buildDebugFrame, type DebugFrameInput } from './debug-recorder';
import { SmoothnessMeter, type MeterSelf } from './smoothness-meter';

/** Phần khung debug do runtime cung cấp; DebugProbe thêm frame, phiên và số đo D-01. */
export type ProbeFrameInput = Omit<
  DebugFrameInput,
  'frame' | 'session' | 'smoothness' | 'lastDelayMs' | 'prediction'
> & {
  readonly prediction: DebugFrameInput['prediction'] & Pick<PredictionSystem, 'serverFlags' | 'lastSnapErrPx'>;
};

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

export class DebugProbe {
  private frameNo = 0;
  private welcomes = 0;
  private resumed: boolean | null = null;
  private enters = 0;
  private enter: DwDebugSessionEnter | null = null;
  /** `snapCount` của PredictionSystem ở frame trước (để ghi mỗi lần đặt thẳng vào `violationLog.snap`). */
  private snapsSeen = 0;
  private readonly meter: SmoothnessMeter;
  private readonly selfIn: Mutable<MeterSelf> = {
    x: 0,
    y: 0,
    predictedX: 0,
    predictedY: 0,
    serverX: 0,
    serverY: 0,
    grounded: false,
    serverGrounded: false,
    anim: 0,
  };

  constructor(
    private readonly sink: DebugSink,
    clock: Pick<ClockReadout, 'renderTick' | 'targetTick'>,
  ) {
    this.meter = new SmoothnessMeter(clock);
  }

  onWelcome(resumed: boolean, now: number): void {
    this.welcomes += 1;
    this.resumed = resumed;
    this.meter.reset(now);
  }

  onMapEnter(p: MapEnterPayload, now: number): void {
    this.enters += 1;
    this.enter = {
      reason: p.reason,
      mapId: p.mapId,
      instanceId: p.instanceId,
      spawn: { x: p.spawn.x, y: p.spawn.y },
    };
    this.meter.reset(now);
  }

  /**
   * `WorldFeedTargets.onSnapshotApplied` (sau `noteSnapshot`, cùng `now`): chỉ snapshot không bị giữ lại mới vào số đo
   * độ trễ (A-303).
   */
  onSnapshotApplied(tick: number, buffered: boolean, now: number): void {
    if (!buffered) this.meter.onSnapshotApplied(tick, now);
  }

  record(i: ProbeFrameInput): void {
    this.frameNo += 1;
    const interpolation = i.remote.interpolation;
    this.meter.onFrame({
      frame: this.frameNo,
      now: i.now,
      welcomes: this.welcomes,
      enters: this.enters,
      renderTick: interpolation.renderTick,
      latestSnapshotTick: i.remote.store.latestSnapshotTick,
      self: this.selfInput(i.prediction, i.self.render),
      others: interpolation,
    });
    const snaps = i.prediction.snapCount;
    if (snaps > this.snapsSeen) this.noteSnap(snaps, i.prediction.lastSnapErrPx, i.now);
    this.snapsSeen = snaps;
    this.sink.record(
      buildDebugFrame({
        ...i,
        frame: this.frameNo,
        session: { welcomes: this.welcomes, resumed: this.resumed, enter: this.enter },
        smoothness: this.meter.snapshot(),
        lastDelayMs: this.meter.lastDelayMs,
      }),
    );
  }

  detach(): void {
    this.sink.detach();
  }

  /** Reconcile của mình đã đặt thẳng (`count` = `self.snaps` mới), thấy ở frame vừa đo: chỉ ghi `violationLog.snap`. */
  private noteSnap(count: number, errPx: number | null, now: number): void {
    const measuring = this.meter.snapshot().measuring; // = đã qua 2 s khởi động ở `now` (frame vừa đo)
    this.meter.log.addSnap({ count, errPx, measuring, frame: this.frameNo, at: now });
  }

  private selfInput(
    p: Pick<PredictionSystem, 'server' | 'predicted' | 'serverFlags'>,
    render: DebugFrameInput['self']['render'],
  ): MeterSelf | null {
    const server = p.server;
    if (render === null || server === null) return null;
    const s = this.selfIn;
    const predicted = p.predicted;
    s.x = render.x;
    s.y = render.y;
    s.predictedX = predicted.x;
    s.predictedY = predicted.y;
    s.serverX = server.x;
    s.serverY = server.y;
    s.grounded = predicted.grounded;
    s.serverGrounded = (p.serverFlags & EntityFlags.GROUNDED) !== 0;
    s.anim = deriveAnim(predicted);
    return s;
  }
}
