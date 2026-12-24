// Nội suy entity khác mỗi frame (P1-43, ARCHITECTURE.md mục 6.4 bước 2, PROTOCOL.md mục 7.4–7.5, A-305): một
// `renderTick` cho cả frame, `sampleAt` cho từng entity, rồi làm mượt:
// - frame đầu của một eid → gián đoạn (spawn), offset về 0;
// - đích đổi > 96 px giữa 2 frame → `snap` (đặt thẳng), offset về 0; chỉ là gián đoạn khi giữa hai frame vị trí vẽ đi
//   qua hai mẫu server lệch > 96 px (server đặt thẳng); snap do client (frame giật, đồng hồ nhảy) không phải gián đoạn;
// - frame trước ngoại suy, frame này không → sai lệch 0,5–96 px được làm mượt bằng `VisualOffset` (giảm tuyến tính
//   trong RECONCILE_SMOOTH_MS), nên lúc có dữ liệu lại hình không nhảy (chỉ xảy ra trước khi đồng hồ vẽ neo, D-54);
// - đồng hồ vẽ vừa nhảy tới trần (`renderJumps` đổi so với frame trước, D-54) và đích đổi > 30 px
//   (CLOCK_JUMP_SMOOTH_PX) → làm mượt như trên: hình giữ đúng chỗ vừa vẽ rồi trượt về đích; không phải gián đoạn nên
//   bước vẫn được đo (D-01 b). Đích đổi ≤ 30 px thì vẽ thẳng.
// Đối tượng `RemoteRender` và `VisualOffset` lấy từ pool: sau khi ấm máy không cấp phát mỗi frame.
import { AnimId, EntityFlags, RECONCILE_IGNORE_PX } from '@dw/shared';
import type { ClockReadout } from '../../net/clock-sync';
import type { Vec2 } from '../bridge/game-events';
import type { RemoteEntity, RemoteEntityStore } from '../entities/remote-entity-store';
import { CLOCK_JUMP_SMOOTH_PX, INTERP_TELEPORT_PX } from '../game-constants';
import { crossesServerJump, drawnSampleTick, sampleAt, type InterpMode, type SamplePoint } from './interpolate-samples';
import { VisualOffset } from './visual-offset';

export interface RemoteRender {
  readonly eid: number;
  /** Vị trí vẽ = sampleAt + offset làm mượt. */
  x: number;
  y: number;
  anim: AnimId;
  flags: number;
  facingLeft: boolean;
  linkdead: boolean;
  mode: InterpMode | 'snap';
  /**
   * Gián đoạn do server: frame đầu sau spawn, hoặc `snap` vì giữa hai frame vị trí vẽ đi qua hai mẫu server lệch > 96 px.
   * `snap` do client (frame giật, đồng hồ nhảy) có `discontinuity` = false (A-304).
   */
  discontinuity: boolean;
  /** Mẫu server mới nhất. */
  serverX: number;
  serverY: number;
  serverFlags: number;
}

type Slot = { -readonly [K in keyof RemoteRender]: RemoteRender[K] } & {
  targetX: number;
  targetY: number;
  /** `drawnSampleTick` của frame trước. */
  drawnTick: number;
  /** Số thứ tự lần `update` gần nhất có eid này (eid không còn trong store thì bị gỡ). */
  stamp: number;
  readonly offset: VisualOffset;
};

/** Trần số slot rảnh giữ lại. */
const SLOT_POOL_MAX = 64;
const KNOWN_ANIMS: ReadonlySet<number> = new Set<number>(Object.values(AnimId));
const isAnimId = (v: number): v is AnimId => KNOWN_ANIMS.has(v);

export class InterpolationSystem {
  private readonly slots = new Map<number, Slot>();
  private readonly free: Slot[] = [];
  private readonly target: SamplePoint = { x: 0, y: 0, anim: 0, flags: 0, mode: 'hold' };
  /** Điểm vẽ của frame trước cho `crossesServerJump` (dùng lại, không cấp phát). */
  private readonly prevDrawn: { tick: number; x: number; y: number } = { tick: 0, x: 0, y: 0 };
  private readonly off: Vec2 = { x: 0, y: 0 };
  private tick = Number.NaN;
  private latest = 0;
  private stamp = 0;
  private nowMs = 0;
  /** `renderJumps()` của frame trước (bộ đếm tăng đơn điệu, không đặt lại). */
  private lastJumps = 0;
  private clockJumped = false;
  private readonly visit = (e: RemoteEntity): void => this.updateOne(e);
  private readonly sweep = (slot: Slot, eid: number): void => {
    if (slot.stamp !== this.stamp) this.forget(eid);
  };

  constructor(private readonly clock: Pick<ClockReadout, 'renderTick' | 'renderJumps'>) {}

  /** Bước 2, mỗi frame. `latestSnapshotTick` chỉ dùng để chọn mẫu; tick vẽ đọc thuần từ đồng hồ (D-54). */
  update(nowMs: number, store: Pick<RemoteEntityStore, 'forEach'>, latestSnapshotTick: number): void {
    this.stamp += 1;
    this.nowMs = nowMs;
    this.latest = latestSnapshotTick;
    this.tick = this.clock.renderTick(nowMs);
    const jumps = this.clock.renderJumps();
    this.clockJumped = jumps !== this.lastJumps;
    this.lastJumps = jumps;
    store.forEach(this.visit);
    this.slots.forEach(this.sweep);
  }

  /** Giá trị đã dùng ở frame này (NaN trước welcome). */
  get renderTick(): number {
    return this.tick;
  }

  get size(): number {
    return this.slots.size;
  }

  get(eid: number): Readonly<RemoteRender> | undefined {
    return this.slots.get(eid);
  }

  forEach(fn: (r: Readonly<RemoteRender>) => void): void {
    this.slots.forEach(fn);
  }

  /** Despawn: trả slot về pool. */
  forget(eid: number): void {
    const slot = this.slots.get(eid);
    if (slot === undefined) return;
    this.slots.delete(eid);
    slot.offset.reset();
    if (this.free.length < SLOT_POOL_MAX) this.free.push(slot);
  }

  /** `session:welcome`, `map:enter`: bỏ hết. */
  reset(): void {
    for (const eid of this.slots.keys()) this.forget(eid);
  }

  private updateOne(e: RemoteEntity): void {
    const samples = e.samples;
    const newest = samples[samples.length - 1];
    if (newest === undefined) return;
    const t = sampleAt(samples, this.tick, this.latest, this.target);
    const now = this.nowMs;
    const drawnTick = drawnSampleTick(samples, this.tick);
    let slot = this.slots.get(e.eid);
    let mode: RemoteRender['mode'] = t.mode;
    let discontinuity = false;
    if (slot === undefined) {
      slot = this.acquire(e.eid);
      discontinuity = true;
    } else if (Math.hypot(t.x - slot.targetX, t.y - slot.targetY) > INTERP_TELEPORT_PX) {
      mode = 'snap';
      const prev = this.prevDrawn;
      prev.tick = slot.drawnTick;
      prev.x = slot.targetX;
      prev.y = slot.targetY;
      discontinuity = crossesServerJump(samples, prev, drawnTick);
      slot.offset.reset();
    } else if (slot.mode === 'extrap' && t.mode !== 'extrap') {
      // Hết ngoại suy: hình giữ đúng chỗ vừa vẽ rồi trượt về đích trong RECONCILE_SMOOTH_MS.
      const ex = slot.x - t.x;
      const ey = slot.y - t.y;
      const err = Math.hypot(ex, ey);
      if (err >= RECONCILE_IGNORE_PX && err <= INTERP_TELEPORT_PX) {
        const rest = slot.offset.current(now, this.off);
        slot.offset.add(ex - rest.x, ey - rest.y, now);
      }
    } else if (this.clockJumped && Math.hypot(t.x - slot.targetX, t.y - slot.targetY) > CLOCK_JUMP_SMOOTH_PX) {
      // Đồng hồ vẽ vừa nhảy tới trần: hình giữ đúng chỗ vừa vẽ rồi trượt về đích trong RECONCILE_SMOOTH_MS.
      const rest = slot.offset.current(now, this.off);
      slot.offset.add(slot.x - t.x - rest.x, slot.y - t.y - rest.y, now);
    }
    const o = slot.offset.current(now, this.off);
    slot.targetX = t.x;
    slot.targetY = t.y;
    slot.drawnTick = drawnTick;
    slot.x = t.x + o.x;
    slot.y = t.y + o.y;
    slot.anim = isAnimId(t.anim) ? t.anim : AnimId.IDLE;
    slot.flags = t.flags;
    slot.facingLeft = (t.flags & EntityFlags.FACING_LEFT) !== 0;
    slot.linkdead = (t.flags & EntityFlags.LINKDEAD) !== 0;
    slot.mode = mode;
    slot.discontinuity = discontinuity;
    slot.serverX = newest.x;
    slot.serverY = newest.y;
    slot.serverFlags = newest.flags;
    slot.stamp = this.stamp;
  }

  private acquire(eid: number): Slot {
    const slot: Slot = this.free.pop() ?? {
      eid,
      x: 0,
      y: 0,
      anim: AnimId.IDLE,
      flags: 0,
      facingLeft: false,
      linkdead: false,
      mode: 'hold',
      discontinuity: true,
      serverX: 0,
      serverY: 0,
      serverFlags: 0,
      targetX: 0,
      targetY: 0,
      drawnTick: Number.NaN,
      stamp: 0,
      offset: new VisualOffset(),
    };
    slot.eid = eid;
    slot.offset.reset();
    this.slots.set(eid, slot);
    return slot;
  }
}
