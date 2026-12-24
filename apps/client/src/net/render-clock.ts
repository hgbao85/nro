// Đồng hồ vẽ entity khác (D-54, PROTOCOL.md mục 7.4). Tick vẽ R bám đích T (công thức cũ arrivalTick − 2, do
// ClockSync tính theo mẫu pong đang chọn) nhưng luôn nằm trong dải dữ liệu đã nhận, với L = tick snapshot mới nhất đã
// ghi nhận và g = L − R:
// - g ≤ sàn 0,5 → đứng (R = L − 0,5); g ≤ 0,7 → hãm, tốc độ ≤ 0,5; còn lại tốc độ bám đích: 1,5 khi R chậm hơn T,
//   0,5 khi R nhanh hơn T, 1 khi R = T hoặc |T − R| > 4 tick (đích sai, bỏ qua);
// - lúc ghi nhận snapshot `tick`: g > 2,5 thì R nhảy tới tick − 2,5 (cú nhảy duy nhất, chỉ tới, có đếm); snapshot đầu
//   sau reset neo R = T kẹp vào [tick − 2,4; tick − 1,5].
// Trạng thái chỉ đổi ở sự kiện (`note`, `commit` lúc pong, `reset`); `read` là hàm thuần, tích phân chính xác từng đoạn
// tuyến tính từ trạng thái đã chốt tới `now` (giữa hai sự kiện T tăng đúng 1/TICK_MS mỗi ms), nên cùng `now` cho cùng
// kết quả, không phụ thuộc số lần đọc. Số thuần, không DOM, không cấp phát mỗi lần đọc.
import {
  INTERP_DELAY_MS,
  RENDER_CLOCK_ANCHOR_MARGIN_TICKS,
  RENDER_CLOCK_BRAKE_RATE,
  RENDER_CLOCK_BRAKE_TICKS,
  RENDER_CLOCK_CATCHUP_RATE,
  RENDER_CLOCK_CEIL_TICKS,
  RENDER_CLOCK_FLOOR_TICKS,
  RENDER_CLOCK_SLOWDOWN_RATE,
  RENDER_CLOCK_TRUST_TICKS,
  TICK_MS,
} from '@dw/shared';

/** Bộ đếm chỉ để báo cáo (debug, khối `data` của perf): tăng đơn điệu, không đặt lại kể cả khi `reset`. */
export interface RenderClockStats {
  /** Số lần nhảy tới trần lúc ghi nhận snapshot. */
  readonly jumps: number;
  /** Cú nhảy lớn nhất (tick); 0 khi chưa nhảy. */
  readonly jumpMaxTicks: number;
  /** Số lần chạm sàn rồi đứng chờ dữ liệu. */
  readonly holds: number;
  /** Tổng thời gian đứng ở sàn (ms), chốt ở sự kiện. */
  readonly holdMs: number;
  /** Tổng thời gian hãm (ms), chốt ở sự kiện. */
  readonly brakeMs: number;
  /** Số lần neo (snapshot đầu sau khởi tạo hoặc reset). */
  readonly anchors: number;
}

/** Sai số (tick) khi xét vùng và dấu của λ sau khi gán thẳng ở biên. */
const EPS = 1e-9;
/** Một lần tích phân cần tối đa 4 đoạn (bám xong đích, vào vùng hãm, chạm sàn, tới `now`); 8 là chặn an toàn. */
const MAX_SEGMENTS = 8;
const ANCHOR_LOW_TICKS = RENDER_CLOCK_CEIL_TICKS - RENDER_CLOCK_ANCHOR_MARGIN_TICKS; // neo ≥ tick − 2,4
const ANCHOR_HIGH_TICKS = 1 + RENDER_CLOCK_FLOOR_TICKS; // neo ≤ tick − 1,5: snapshot đầu tới muộn vẫn đo ≥ 75 ms
const ANCHOR_NO_TARGET_TICKS = INTERP_DELAY_MS / TICK_MS; // chưa có đích (trước welcome): R = tick − 2

const ZONE_HOLD = 0;
const ZONE_BRAKE = 1;
const ZONE_FREE = 2;
const CUT_NONE = 0;
const CUT_TRACK = 1; // λ về 0
const CUT_BRAKE = 2; // g chạm điểm hãm
const CUT_FLOOR = 3; // g chạm sàn

/** Vùng theo g = L − R: đứng ở sàn, hãm, hoặc tự do. */
function zoneOf(g: number): number {
  if (g <= RENDER_CLOCK_FLOOR_TICKS + EPS) return ZONE_HOLD;
  return g <= RENDER_CLOCK_BRAKE_TICKS + EPS ? ZONE_BRAKE : ZONE_FREE;
}

/** Tốc độ của R (tick vẽ / tick thật) theo vùng và λ = T − R; đích không tin được (|λ| > 4 tick, NaN) → gốc 1. */
function rateOf(zone: number, lam: number, trusted: boolean): number {
  if (zone === ZONE_HOLD) return 0;
  let base = 1;
  if (trusted && lam > EPS) base = RENDER_CLOCK_CATCHUP_RATE;
  else if (trusted && lam < -EPS) base = RENDER_CLOCK_SLOWDOWN_RATE;
  return zone === ZONE_BRAKE ? Math.min(base, RENDER_CLOCK_BRAKE_RATE) : base;
}

export class RenderClock {
  private anchored = false;
  /** Tick vẽ đã chốt tại `at` (ms, cùng đồng hồ với `now` của người gọi). */
  private r = Number.NaN;
  private at = Number.NaN;
  /** L: tick snapshot mới nhất đã ghi nhận; NaN sau khởi tạo hoặc reset. */
  private noted = Number.NaN;
  private jumpCount = 0;
  private jumpMax = 0;
  private holdCount = 0;
  private holdTotalMs = 0;
  private brakeTotalMs = 0;
  private anchorCount = 0;

  get isAnchored(): boolean {
    return this.anchored;
  }

  /** L (NaN khi chưa có snapshot nào kể từ reset). */
  get notedTick(): number {
    return this.noted;
  }

  get jumps(): number {
    return this.jumpCount;
  }

  /** Tick hữu hạn và mới hơn L (hoặc chưa neo) thì được ghi nhận; tick cũ hay trùng bị bỏ qua. */
  accepts(tick: number): boolean {
    return Number.isFinite(tick) && (!this.anchored || tick > this.noted);
  }

  /** R tại `now`, không đổi trạng thái; chưa neo → `target`. `now` trước lần chốt cuối → R đã chốt (không lùi). */
  read(now: number, target: number): number {
    return this.anchored ? this.advance(now, target, false) : target;
  }

  /** Chốt R tới `now` theo đích hiện tại; gọi trước khi đích đổi (pong đổi mẫu, ghi nhận snapshot). */
  commit(now: number, target: number): void {
    if (this.anchored) this.advance(now, target, true);
  }

  /**
   * Ghi nhận snapshot `tick` vừa áp dụng lúc `now`. `before` = đích tại `now` theo mẫu và L cũ (để chốt), `after` =
   * đích sau khi ClockSync chọn lại mẫu với L = `tick` (để neo). Trả false khi bỏ qua (tick cũ, `now` không hữu hạn).
   */
  note(tick: number, now: number, before: number, after: number): boolean {
    if (!this.accepts(tick) || !Number.isFinite(now)) return false;
    this.commit(now, before);
    this.noted = tick;
    if (!this.anchored) {
      this.r = Number.isFinite(after)
        ? Math.min(Math.max(after, tick - ANCHOR_LOW_TICKS), tick - ANCHOR_HIGH_TICKS)
        : tick - ANCHOR_NO_TARGET_TICKS;
      this.at = now;
      this.anchored = true;
      this.anchorCount += 1;
      return true;
    }
    const jump = tick - RENDER_CLOCK_CEIL_TICKS - this.r;
    if (jump > 0) {
      this.r = tick - RENDER_CLOCK_CEIL_TICKS;
      this.jumpCount += 1;
      this.jumpMax = Math.max(this.jumpMax, jump);
    }
    return true;
  }

  /** `map:enter`, `session:welcome`: bỏ neo và L; snapshot kế tiếp neo lại. Bộ đếm giữ nguyên. */
  reset(): void {
    this.anchored = false;
    this.r = Number.NaN;
    this.at = Number.NaN;
    this.noted = Number.NaN;
  }

  stats(): RenderClockStats {
    return {
      jumps: this.jumpCount,
      jumpMaxTicks: this.jumpMax,
      holds: this.holdCount,
      holdMs: this.holdTotalMs,
      brakeMs: this.brakeTotalMs,
      anchors: this.anchorCount,
    };
  }

  /**
   * Tích phân R từ (r, at) tới `now`. λ = T − R; T tăng 1/TICK_MS mỗi ms nên dλ/dt = (1 − tốc độ)/TICK_MS. Mỗi đoạn
   * dừng ở sự kiện sớm nhất: λ về 0, g chạm điểm hãm, g chạm sàn, hoặc `now`; ở biên gán thẳng giá trị đúng.
   */
  private advance(now: number, target: number, commit: boolean): number {
    let r = this.r;
    if (!(now > this.at)) return r;
    const l = this.noted;
    let t = this.at;
    let lam = target - (now - t) / TICK_MS - r; // λ tại `at`; đích NaN (trước welcome) → không tin đích
    let holdMs = 0;
    let brakeMs = 0;
    let holds = 0;
    for (let i = 0; i < MAX_SEGMENTS && t < now; i += 1) {
      const g = l - r;
      const trusted = Math.abs(lam) <= RENDER_CLOCK_TRUST_TICKS;
      const zone = zoneOf(g);
      const rate = rateOf(zone, lam, trusted);
      let d = now - t;
      let cut = CUT_NONE;
      if (zone !== ZONE_HOLD && trusted && ((lam > EPS && rate > 1) || (lam < -EPS && rate < 1))) {
        const toTarget = (Math.abs(lam) * TICK_MS) / Math.abs(1 - rate);
        if (toTarget < d) {
          d = toTarget;
          cut = CUT_TRACK;
        }
      }
      if (zone !== ZONE_HOLD && rate > 0) {
        const edge = zone === ZONE_FREE ? RENDER_CLOCK_BRAKE_TICKS : RENDER_CLOCK_FLOOR_TICKS;
        const toEdge = ((g - edge) * TICK_MS) / rate;
        if (toEdge < d) {
          d = toEdge;
          cut = zone === ZONE_FREE ? CUT_BRAKE : CUT_FLOOR;
        }
      }
      r += (rate * d) / TICK_MS;
      lam += ((1 - rate) * d) / TICK_MS;
      t += d;
      if (zone === ZONE_HOLD) holdMs += d;
      else if (zone === ZONE_BRAKE) brakeMs += d;
      if (cut === CUT_TRACK) lam = 0;
      else if (cut === CUT_BRAKE) r = l - RENDER_CLOCK_BRAKE_TICKS;
      else if (cut === CUT_FLOOR) {
        r = l - RENDER_CLOCK_FLOOR_TICKS;
        holds += 1;
      }
    }
    // Không xảy ra (tối đa 4 đoạn); chặn an toàn: tốc độ 1, không vượt sàn.
    if (t < now) r = Math.min(r + (now - t) / TICK_MS, l - RENDER_CLOCK_FLOOR_TICKS);
    if (commit) {
      this.r = r;
      this.at = now;
      this.holdTotalMs += holdMs;
      this.brakeTotalMs += brakeMs;
      this.holdCount += holds;
    }
    return r;
  }
}
