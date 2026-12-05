// Đồng bộ đồng hồ với server (PROTOCOL.md mục 7.3–7.4, ARCHITECTURE.md mục 9.4). Mọi mốc `now` là performance.now()
// của client (đồng hồ đơn điệu). `session:welcome` khởi tạo lại (server có thể vừa khởi động lại) với một mẫu tạm
// rtt 0; `time:pong` thật đầu tiên xoá mẫu tạm để nó không thắng mọi mẫu thật khi chọn rtt nhỏ nhất.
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

export interface ClockSample {
  readonly rtt: number;
  readonly offset: number;
  readonly serverTime: number;
  readonly tick: number;
  /** Mẫu tạm lấy từ `session:welcome` (rtt coi như 0). */
  readonly provisional: boolean;
}

/** Phần chỉ đọc mà game (Phaser) dùng. */
export interface ClockReadout {
  /** Tick server đang chạy (số thực); NaN trước `session:welcome`. */
  serverTickNow(now: number): number;
  /** ≈ tick của snapshot vừa tới lúc `now`. */
  arrivalTick(now: number): number;
  /** Tick đang nội suy entity khác, kẹp quanh tick snapshot mới nhất (mục 7.4). */
  renderTick(now: number, latestSnapshotTick: number): number;
  /** Trung vị rtt của 5 mẫu thật gần nhất, làm tròn ms; null trước `time:pong` đầu tiên (A-229). */
  pingMs(): number | null;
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

export class ClockSync implements ClockReadout {
  private samples: ClockSample[] = [];
  /** rtt của các mẫu pong thật gần nhất (không gồm mẫu tạm), để tính `pingMs`. */
  private rtts: number[] = [];

  /** Mỗi `session:welcome`: bỏ mọi mẫu cũ, mẫu tạm rtt 0 tại `now`. */
  resetWithWelcome(p: Pick<SessionWelcomePayload, 'serverTime' | 'tick'>, now: number): void {
    this.samples = [{ rtt: 0, offset: p.serverTime - now, serverTime: p.serverTime, tick: p.tick, provisional: true }];
    this.rtts = [];
  }

  /** Thêm mẫu từ `time:pong`; rtt âm, > 10 s hoặc dữ liệu không hữu hạn → bỏ, trả false. */
  onPong(p: TimePongPayload, now: number): boolean {
    const rtt = now - p.clientTime;
    if (!Number.isFinite(rtt) || !Number.isFinite(p.serverTime) || !Number.isFinite(p.tick)) return false;
    if (rtt < 0 || rtt > CLOCK_SAMPLE_MAX_RTT_MS) return false;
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

  renderTick(now: number, latestSnapshotTick: number): number {
    const b = this.best();
    if (b === undefined) return Number.NaN;
    const tick = arrivalAt(b, now) - INTERP_DELAY_TICKS;
    const tooFarAhead = tick > latestSnapshotTick + RENDER_TICK_MAX_AHEAD;
    const tooFarBehind = tick < latestSnapshotTick - RENDER_TICK_MAX_BEHIND;
    if (!tooFarAhead && !tooFarBehind) return tick;
    const l = this.latest();
    return l === undefined ? tick : arrivalAt(l, now) - INTERP_DELAY_TICKS; // lấy lại mốc theo mẫu mới nhất
  }

  pingMs(): number | null {
    return this.rtts.length === 0 ? null : Math.round(median(this.rtts));
  }
}
