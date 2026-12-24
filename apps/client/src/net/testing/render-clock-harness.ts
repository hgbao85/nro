// Tiện ích test cho RenderClock (D-54): đích giả tuyến tính T(t) = t/50 − 2 + lệch (không phụ thuộc snapshot mới nhất),
// lịch snapshot giữ thứ tự như TCP (snapshot k tới hạn lúc 50k), pong đổi lệch đích, frame chỉ đọc. Ghi nhận theo đúng
// thứ tự của ClockSync: chốt theo đích cũ, ghi nhận, rồi đọc mẫu D-49 cùng `now`. Chỉ test import file này.
import { TICK_MS } from '@dw/shared';
import { RenderClock } from '../render-clock';

/** Tick của snapshot đầu tiên trong mọi lịch. */
export const FIRST_TICK = 100;

export interface Arrival {
  readonly tick: number;
  readonly at: number;
}

export interface NoteRecord {
  readonly tick: number;
  readonly now: number;
  /** R ngay trước khi ghi nhận (NaN khi chưa neo). */
  readonly before: number;
  readonly after: number;
}

/** Snapshot FIRST_TICK…FIRST_TICK + count − 1, áp dụng lúc max(50k + trễ(k), lúc của snapshot trước). */
export function arrivals(count: number, lateness: (tick: number) => number): Arrival[] {
  const out: Arrival[] = [];
  let prev = Number.NEGATIVE_INFINITY;
  for (let tick = FIRST_TICK; tick < FIRST_TICK + count; tick += 1) {
    prev = Math.max(tick * TICK_MS + lateness(tick), prev);
    out.push({ tick, at: prev });
  }
  return out;
}

/** Snapshot `from`…`to` cùng áp dụng lúc `at` (dồn sau quãng nghẽn). */
export function bunch(list: readonly Arrival[], from: number, to: number, at: number): Arrival[] {
  return list.map((a) => (a.tick >= from && a.tick <= to ? { tick: a.tick, at } : a));
}

/** RenderClock + đích giả; ClockSync chọn lại mẫu giữa hai lần tính đích, ở đây đích không đổi nên before = after. */
export class RenderClockHarness {
  readonly clock = new RenderClock();
  readonly notes: NoteRecord[] = [];
  /** Mẫu D-49 (ms) theo tick. */
  readonly delays = new Map<number, number>();

  constructor(public bias = 0) {}

  target(now: number): number {
    return now / TICK_MS - 2 + this.bias;
  }

  read(now: number): number {
    return this.clock.read(now, this.target(now));
  }

  note(tick: number, now: number, onNote?: (n: NoteRecord) => void): boolean {
    const before = this.clock.isAnchored ? this.read(now) : Number.NaN;
    const target = this.target(now);
    if (!this.clock.note(tick, now, target, target)) return false;
    const record: NoteRecord = { tick, now, before, after: this.read(now) };
    this.notes.push(record);
    this.delays.set(tick, (tick - record.after) * TICK_MS);
    onNote?.(record);
    return true;
  }

  /** Pong đổi lệch đích: chốt theo đích cũ rồi mới đổi (thứ tự của ClockSync.onPong). */
  pong(now: number, bias: number): void {
    this.clock.commit(now, this.target(now));
    this.bias = bias;
  }

  delay(tick: number): number {
    return this.delays.get(tick) ?? Number.NaN;
  }

  /** Các cú nhảy (tick) thấy được lúc ghi nhận: R sau − R trước. */
  jumpSizes(): number[] {
    return this.notes.filter((n) => n.after > n.before).map((n) => n.after - n.before);
  }
}

export interface PlayOptions {
  /** Pong đổi lệch đích (giá trị tuyệt đối) lúc `at`. */
  readonly pongs?: ReadonlyArray<{ readonly at: number; readonly bias: number }>;
  /** Thời điểm đọc R như một frame (không đổi trạng thái). */
  readonly frames?: readonly number[];
  readonly onFrame?: (now: number, r: number) => void;
  readonly onNote?: (n: NoteRecord) => void;
}

/** Chạy sự kiện theo thời gian; cùng thời điểm: frame, pong, rồi snapshot theo thứ tự lịch. */
export function play(h: RenderClockHarness, list: readonly Arrival[], o: PlayOptions = {}): RenderClockHarness {
  const events: Array<{ readonly at: number; readonly order: number; readonly run: () => void }> = [];
  for (const at of o.frames ?? []) events.push({ at, order: 0, run: () => o.onFrame?.(at, h.read(at)) });
  for (const p of o.pongs ?? []) events.push({ at: p.at, order: 1, run: () => h.pong(p.at, p.bias) });
  for (const [i, a] of list.entries()) {
    events.push({ at: a.at, order: 2 + i, run: () => h.note(a.tick, a.at, o.onNote) });
  }
  events.sort((x, y) => x.at - y.at || x.order - y.order);
  for (const e of events) e.run();
  return h;
}
