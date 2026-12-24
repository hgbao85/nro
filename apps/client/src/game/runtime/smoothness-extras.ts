// Số đo bổ sung của D-01 cho `__DW_DEBUG__.smoothness.extras` (chỉ ở dev): CHỈ ĐỂ BÁO CÁO, không phải cổng; ngưỡng và
// cổng của D-01, D-49 giữ nguyên (TEST_PLAN mục 5.6.1, ý kiến QA về Q-18 ở smoke M4):
// - frame cạn dữ liệu: đang đo mà `renderTick` vượt tick snapshot mới nhất, nên nội suy phải ngoại suy hoặc đứng
//   (PROTOCOL.md mục 7.5). Đếm frame, số quãng liền nhau và quãng dài nhất: từ frame cạn đầu tiên tới frame có dữ liệu
//   lại (hoặc frame cạn mới nhất nếu quãng chưa hết);
// - lệch lớn nhất ngoài trạng thái ổn định của A-304 (nhảy, rơi, một phía chưa chạm đất hoặc anim không thuộc
//   IDLE/WALK/RUN), của mình và của người khác, kèm anim lúc đó; cách lấy mẫu như (d): chỉ khi đang đo, bỏ frame gián
//   đoạn và 500 ms sau gián đoạn;
// - mẫu `interpDelayMs` âm (đo lúc áp dụng snapshot): đếm mọi mẫu và mẫu lúc đang đo, giá trị nhỏ nhất, thời gian từ
//   lần đặt lại gần nhất (session:welcome, map:enter) tới mẫu đó;
// - độ trễ theo đích của đồng hồ vẽ (`targetTick`, công thức cũ, D-54) lúc áp dụng snapshot đang đo: nhỏ nhất và số mẫu
//   ngoài [70, 130] ms, để các lần tới muộn mà đồng hồ vẽ đã hấp thụ vẫn hiện trong báo cáo.
// Từ D-54 frame cạn và mẫu âm bình thường bằng 0 (tick vẽ đã neo không vượt tick mới nhất − 0,5).
import type { DwDebugAirDrift, DwDebugSmoothExtras } from '../debug/debug-types';

type Subject = DwDebugAirDrift['subject'];

/** Giá trị rỗng (chưa có mẫu nào), dùng chung cho fixture của test. */
export const EMPTY_SMOOTH_EXTRAS: DwDebugSmoothExtras = {
  starved: { frames: 0, stretches: 0, longestMs: 0, longestAt: null },
  driftAirPx: {
    self: { count: 0, maxPx: null, dyPx: null, anim: null, subject: null, at: null },
    others: { count: 0, maxPx: null, dyPx: null, anim: null, subject: null, at: null },
  },
  negativeDelay: { count: 0, measuring: 0, minMs: null, minSinceResetMs: null, minAt: null },
  targetDelay: { min: null, outside70_130: 0 },
};

class AirPeak {
  count = 0;
  private maxPx: number | null = null;
  private dyPx: number | null = null;
  private anim: number | null = null;
  private subject: Subject = null;
  private at: number | null = null;

  /** Ghi một mẫu; giữ frame có lệch lớn nhất (lệch bằng nhau thì giữ frame đầu). */
  add(subject: number | 'self', drift: number, dy: number, anim: number, now: number): void {
    this.count += 1;
    if (this.maxPx !== null && drift <= this.maxPx) return;
    this.maxPx = drift;
    this.dyPx = dy;
    this.anim = anim;
    this.subject = subject;
    this.at = now;
  }

  view(): DwDebugAirDrift {
    const { count, maxPx, dyPx, anim, subject, at } = this;
    return { count, maxPx, dyPx, anim, subject, at };
  }
}

export class SmoothnessExtras {
  private starvedFrames = 0;
  private stretches = 0;
  private starvedSince: number | null = null;
  private longestMs = 0;
  private longestAt: number | null = null;
  private resetAt: number | null = null;
  private negCount = 0;
  private negMeasuring = 0;
  private negMin: number | null = null;
  private negMinSinceReset: number | null = null;
  private negMinAt: number | null = null;
  private targetMin: number | null = null;
  private targetOutside = 0;
  private readonly airSelf = new AirPeak();
  private readonly airOthers = new AirPeak();
  /** Bản tóm tắt giữ lại tới lần đổi kế tiếp (đọc mỗi frame không cấp phát lại). */
  private cached: DwDebugSmoothExtras | null = null;

  /** `session:welcome`, `map:enter`: kết thúc quãng cạn đang mở, ghi mốc đặt lại. */
  reset(now: number): void {
    this.closeStretch(now);
    this.resetAt = now;
    this.cached = null;
  }

  /** Mẫu độ trễ nội suy lúc áp dụng snapshot (ms), kể cả trong 2 s khởi động. */
  delaySample(ms: number, measuring: boolean, now: number): void {
    if (!(ms < 0)) return;
    this.negCount += 1;
    if (measuring) this.negMeasuring += 1;
    if (this.negMin === null || ms < this.negMin) {
      this.negMin = ms;
      this.negMinAt = now;
      this.negMinSinceReset = this.resetAt === null ? null : now - this.resetAt;
    }
    this.cached = null;
  }

  /**
   * Độ trễ theo đích (`targetTick`, ms) của cùng snapshot vừa áp dụng; `outside` = ngoài [70, 130] theo ngưỡng của
   * SmoothnessMeter. Chỉ ghi lúc đang đo (như cổng của công thức cũ); giá trị không hữu hạn bị bỏ. Chỉ bỏ bản tóm tắt
   * khi min hoặc bộ đếm đổi (mẫu đều ~20 lần/s, frame đọc lại không cấp phát).
   */
  targetDelaySample(ms: number, outside: boolean, measuring: boolean): void {
    if (!measuring || !Number.isFinite(ms)) return;
    let changed = false;
    if (outside) {
      this.targetOutside += 1;
      changed = true;
    }
    if (this.targetMin === null || ms < this.targetMin) {
      this.targetMin = ms;
      changed = true;
    }
    if (changed) this.cached = null;
  }

  /** Một lần mỗi frame vẽ, sau khi biết frame có đang đo không. */
  frame(renderTick: number, latestSnapshotTick: number, measuring: boolean, now: number): void {
    const starved =
      measuring && Number.isFinite(renderTick) && latestSnapshotTick > 0 && renderTick > latestSnapshotTick;
    if (!starved) {
      this.closeStretch(now);
      return;
    }
    this.starvedFrames += 1;
    if (this.starvedSince === null) {
      this.starvedSince = now;
      this.stretches += 1;
    }
    this.extend(now);
    this.cached = null;
  }

  /** Lệch vị trí ↔ server của một frame ngoài trạng thái ổn định (người gọi đã lọc đang đo, gián đoạn, 500 ms). */
  airDrift(subject: number | 'self', drift: number, dy: number, anim: number, now: number): void {
    (subject === 'self' ? this.airSelf : this.airOthers).add(subject, drift, dy, anim, now);
    this.cached = null;
  }

  snapshot(): DwDebugSmoothExtras {
    if (this.cached !== null) return this.cached;
    this.cached = {
      starved: {
        frames: this.starvedFrames,
        stretches: this.stretches,
        longestMs: this.longestMs,
        longestAt: this.longestAt,
      },
      driftAirPx: { self: this.airSelf.view(), others: this.airOthers.view() },
      negativeDelay: {
        count: this.negCount,
        measuring: this.negMeasuring,
        minMs: this.negMin,
        minSinceResetMs: this.negMinSinceReset,
        minAt: this.negMinAt,
      },
      targetDelay: { min: this.targetMin, outside70_130: this.targetOutside },
    };
    return this.cached;
  }

  private extend(now: number): void {
    const since = this.starvedSince;
    if (since === null) return;
    const ms = now - since;
    if (this.longestAt !== null && ms <= this.longestMs) return;
    this.longestMs = ms;
    this.longestAt = since;
    this.cached = null;
  }

  private closeStretch(now: number): void {
    if (this.starvedSince === null) return;
    this.extend(now);
    this.starvedSince = null;
  }
}
