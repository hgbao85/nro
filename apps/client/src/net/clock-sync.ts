// Đồng bộ đồng hồ với server (PROTOCOL.md mục 7.3–7.4, ARCHITECTURE.md mục 9.4). Mọi mốc `now` là performance.now()
// của client (đồng hồ đơn điệu). `session:welcome` khởi tạo lại (server có thể vừa khởi động lại) với một mẫu tạm
// rtt 0; `time:pong` thật đầu tiên xoá mẫu tạm để nó không thắng mọi mẫu thật khi chọn rtt nhỏ nhất.
// Tick vẽ entity khác (D-54): `targetTick` là công thức cũ arrivalTick − 2 theo mẫu pong chọn lại chỉ lúc có sự kiện
// (pong, ghi nhận snapshot, reset), nên tuyến tính giữa hai sự kiện; `renderTick` là RenderClock bám đích đó trong dải
// dữ liệu đã nhận. ClockSync là bản duy nhất của phiên: nội suy, SmoothnessMeter và DebugRecorder cùng đọc một đường.
import {
  CLOCK_SAMPLE_MAX_RTT_MS,
  CLOCK_SYNC_SAMPLES,
  INTERP_DELAY_MS,
  PING_MEDIAN_SAMPLES,
  RENDER_TICK_MAX_AHEAD,
  RENDER_TICK_MAX_BEHIND,
  TICK_MS,
  type SessionWelcomePayload,
  type TimePongPayload,
} from '@dw/shared';
import { RenderClock, type RenderClockStats } from './render-clock';

export type { RenderClockStats } from './render-clock';

export interface ClockSample {
  readonly rtt: number;
  readonly offset: number;
  readonly serverTime: number;
  readonly tick: number;
  /** Mẫu tạm lấy từ `session:welcome` (rtt coi như 0). */
  readonly provisional: boolean;
}

/** Phần chỉ đọc mà game (Phaser) dùng. Mọi hàm đọc thuần: không đổi trạng thái. */
export interface ClockReadout {
  /** Tick server đang chạy (số thực); NaN trước `session:welcome`. */
  serverTickNow(now: number): number;
  /** ≈ tick của snapshot vừa tới lúc `now`. */
  arrivalTick(now: number): number;
  /** Đích của đồng hồ vẽ: arrivalTick − 2 theo mẫu pong chọn lúc có sự kiện (mục 7.4); NaN trước welcome. */
  targetTick(now: number): number;
  /** Tick đang nội suy entity khác (RenderClock, D-54); trước snapshot đầu sau reset bằng `targetTick`. */
  renderTick(now: number): number;
  /** Số lần đồng hồ vẽ nhảy tới trần (tăng đơn điệu): đổi giữa hai frame → làm mượt cú nhảy (mục 7.5). */
  renderJumps(): number;
  /** Bộ đếm chỉ để báo cáo của đồng hồ vẽ (debug, perf). */
  renderClockStats(): RenderClockStats;
  /** Trung vị rtt của 5 mẫu thật gần nhất, làm tròn ms; null trước `time:pong` đầu tiên (A-229). */
  pingMs(): number | null;
}

/** Phần ghi của đồng hồ vẽ; chỉ đường áp dụng snapshot (WorldFeed) gọi (mục 7.4). */
export interface RenderClockInput {
  /** Snapshot `tick` vừa áp dụng lúc `now`; gọi trước khi đo (SmoothnessMeter) với cùng `now`. Tick cũ bị bỏ qua. */
  noteSnapshot(tick: number, now: number): void;
  /** `map:enter`, `session:welcome`: bỏ neo, snapshot kế tiếp neo lại. Gọi nhiều lần vô hại. */
  resetRender(): void;
}

const INTERP_DELAY_TICKS = INTERP_DELAY_MS / TICK_MS;

function tickAt(sample: ClockSample, now: number): number {
  return sample.tick + (now + sample.offset - sample.serverTime) / TICK_MS;
}

function arrivalAt(sample: ClockSample, now: number): number {
  return tickAt(sample, now) - sample.rtt / 2 / TICK_MS;
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const upper = sorted[mid] ?? 0;
  return sorted.length % 2 === 1 ? upper : ((sorted[mid - 1] ?? upper) + upper) / 2;
}

export class ClockSync implements ClockReadout, RenderClockInput {
  private samples: ClockSample[] = [];
  /** rtt của các mẫu pong thật gần nhất (không gồm mẫu tạm), để tính `pingMs`. */
  private rtts: number[] = [];
  /** Mẫu định nghĩa đích; chỉ chọn lại ở sự kiện (`select`). */
  private sel: ClockSample | undefined;
  private readonly render = new RenderClock();

  /** Mỗi `session:welcome`: bỏ mọi mẫu cũ, mẫu tạm rtt 0 tại `now`; đồng hồ vẽ bỏ neo. */
  resetWithWelcome(p: Pick<SessionWelcomePayload, 'serverTime' | 'tick'>, now: number): void {
    this.samples = [{ rtt: 0, offset: p.serverTime - now, serverTime: p.serverTime, tick: p.tick, provisional: true }];
    this.rtts = [];
    this.render.reset();
    this.sel = this.best();
  }

  /**
   * Thêm mẫu từ `time:pong`; rtt âm, > 10 s hoặc dữ liệu không hữu hạn → bỏ, trả false. Mẫu hợp lệ: chốt đồng hồ vẽ
   * theo đích cũ trước khi đổi mẫu (mục 7.3), rồi chọn lại mẫu của đích.
   */
  onPong(p: TimePongPayload, now: number): boolean {
    const rtt = now - p.clientTime;
    if (!Number.isFinite(rtt) || !Number.isFinite(p.serverTime) || !Number.isFinite(p.tick)) return false;
    if (rtt < 0 || rtt > CLOCK_SAMPLE_MAX_RTT_MS) return false;
    this.render.commit(now, this.targetTick(now));
    if (this.samples.some((s) => s.provisional)) this.samples = [];
    this.samples.push({
      rtt,
      offset: p.serverTime - (p.clientTime + rtt / 2),
      serverTime: p.serverTime,
      tick: p.tick,
      provisional: false,
    });
    if (this.samples.length > CLOCK_SYNC_SAMPLES) this.samples.shift();
    this.rtts.push(rtt);
    if (this.rtts.length > PING_MEDIAN_SAMPLES) this.rtts.shift();
    this.select(now, this.render.notedTick);
    return true;
  }

  /** Mẫu rtt nhỏ nhất trong `CLOCK_SYNC_SAMPLES` mẫu gần nhất (mẫu cũ hơn thắng khi bằng nhau). */
  best(): ClockSample | undefined {
    let found: ClockSample | undefined;
    for (const s of this.samples) if (found === undefined || s.rtt < found.rtt) found = s;
    return found;
  }

  latest(): ClockSample | undefined {
    return this.samples[this.samples.length - 1];
  }

  /** Giờ server (epoch ms) ước lượng tại `now`; NaN khi chưa có mẫu. */
  serverNow(now: number): number {
    const b = this.best();
    return b === undefined ? Number.NaN : now + b.offset;
  }

  serverTickNow(now: number): number {
    const b = this.best();
    return b === undefined ? Number.NaN : tickAt(b, now);
  }

  arrivalTick(now: number): number {
    const b = this.best();
    return b === undefined ? Number.NaN : arrivalAt(b, now);
  }

  targetTick(now: number): number {
    const s = this.sel;
    return s === undefined ? Number.NaN : arrivalAt(s, now) - INTERP_DELAY_TICKS;
  }

  renderTick(now: number): number {
    return this.render.read(now, this.targetTick(now));
  }

  /** Chốt đồng hồ vẽ theo mẫu và L cũ, đặt L = `tick`, chọn lại mẫu của đích, rồi neo hoặc áp trần (mục 7.4). */
  noteSnapshot(tick: number, now: number): void {
    if (!this.render.accepts(tick) || !Number.isFinite(now)) return;
    const before = this.targetTick(now);
    this.select(now, tick);
    this.render.note(tick, now, before, this.targetTick(now));
  }

  resetRender(): void {
    this.render.reset();
    this.sel = this.best();
  }

  renderJumps(): number {
    return this.render.jumps;
  }

  renderClockStats(): RenderClockStats {
    return this.render.stats();
  }

  pingMs(): number | null {
    return this.rtts.length === 0 ? null : Math.round(median(this.rtts));
  }

  /**
   * Mẫu của đích: mẫu rtt nhỏ nhất; nếu đích theo mẫu đó vượt snapshot mới nhất `latestTick` quá 2 tick hoặc tụt quá
   * 4 tick (sau khi mạng nghẽn hoặc server tụt nhịp) thì lấy mẫu pong mới nhất. Chưa có snapshot (NaN) → mẫu tốt nhất.
   */
  private select(now: number, latestTick: number): void {
    const b = this.best();
    this.sel = b;
    if (b === undefined || !Number.isFinite(latestTick)) return;
    const tick = arrivalAt(b, now) - INTERP_DELAY_TICKS;
    const tooFarAhead = tick > latestTick + RENDER_TICK_MAX_AHEAD;
    const tooFarBehind = tick < latestTick - RENDER_TICK_MAX_BEHIND;
    if (tooFarAhead || tooFarBehind) this.sel = this.latest() ?? b;
  }
}
