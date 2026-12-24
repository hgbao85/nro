// Bộ dò "trang khựng" cho NT1-23 (QA-P1-18, CHỈ ĐỂ BÁO CÁO, không phải cổng): init script cài TRƯỚC khi trang tải
// (nằm trong e2e, không vào bundle của client), giữ trong trang:
// - `longtask` và `long-animation-frame` (LoAF, Chromium; `buffered`): vòng giới hạn các mục gọn (mốc, thời lượng,
//   thời gian chặn, vài script tốn nhất với sourceURL / sourceFunctionName / invoker); trình duyệt không hỗ trợ loại nào
//   thì bỏ loại đó (Firefox, WebKit không có), không lỗi;
// - mỗi giây (theo performance.now() của trang): số lượt rAF và khoảng rAF dài nhất theo lúc callback chạy (trình duyệt
//   có phát nhịp vẽ không; khoảng theo mốc `t` của rAF chỉ để đối chiếu, kèm số lần hai đồng hồ lệch quá một vblank),
//   độ trễ lớn nhất của một hẹn giờ 100 ms (luồng chính có bị chặn không), số message WebSocket mà JS xử lý, số
//   `world:snapshot`, khoảng dài nhất giữa hai message.
// Việc mỗi frame chỉ là một lượt rAF tăng bộ đếm; hẹn giờ 10 lần/giây; message ~25 lần/giây. `collectStallProbe` (đọc
// cả vòng) chỉ gọi sau khi đã đọc số đo cuối, ngoài cửa sổ đo.
import type { Page } from '@playwright/test';

export const STALL_PROBE_KEY = '__e2eStallProbe';
const RING_MAX = 600;
const SECONDS_MAX = 1_800;
const SCRIPTS_MAX = 3;
const LAG_TIMER_MS = 100;
/** Một vblank ở 60 Hz: khoảng rAF mà hai đồng hồ (lúc callback, mốc `t`) lệch nhau hơn mức này được đếm. */
const RAF_CLOCK_SPLIT_MS = 1_000 / 60;

export interface ProbeLongTask {
  start: number;
  dur: number;
  /** `name` của mục longtask (thường "self"). */
  kind: string;
}

export interface ProbeScript {
  invoker: string;
  type: string;
  url: string;
  fn: string;
  charPos: number;
  dur: number;
  pauseMs: number;
  forcedLayoutMs: number;
}

export interface ProbeLoaf {
  start: number;
  dur: number;
  blocking: number;
  renderStart: number;
  styleLayoutStart: number;
  scripts: ProbeScript[];
}

/** Một giây của trang (`s` = floor(performance.now() / 1000)); giây không có hoạt động nào thì không có mục. */
export interface ProbeSecond {
  s: number;
  raf: number;
  /** Khoảng dài nhất giữa hai lượt rAF, đo bằng performance.now() lúc callback chạy (cùng đồng hồ với bộ đo D-01). */
  rafGapMax: number;
  /** performance.now() lúc callback của lượt rAF kết thúc khoảng dài nhất (so mốc giữa hai trang). */
  rafGapAt: number;
  /** Khoảng dài nhất tính bằng mốc `t` mà trình duyệt truyền cho rAF (lúc bắt đầu frame), chỉ để đối chiếu. */
  rafStampGapMax: number;
  /** Số khoảng mà hai đồng hồ (lúc callback, mốc `t`) lệch nhau quá một vblank 60 Hz (`RAF_CLOCK_SPLIT_MS`). */
  rafClockSplits: number;
  /** Độ lệch lớn nhất giữa hai đồng hồ của một khoảng trong giây này (ms). */
  rafClockSplitMax: number;
  lagMax: number;
  msgs: number;
  snaps: number;
  msgGapMax: number;
}

export interface ProbeTotals {
  count: number;
  totalMs: number;
  maxMs: number;
  /** Tổng `blockingDuration` (chỉ LoAF). */
  blockingMs: number;
}

interface ProbeState {
  supported: { longtask: boolean; loaf: boolean };
  totals: { longtask: ProbeTotals; loaf: ProbeTotals };
  dropped: { longtask: number; loaf: number };
  longtasks: ProbeLongTask[];
  loafs: ProbeLoaf[];
  seconds: ProbeSecond[];
}

export interface StallProbeDump extends ProbeState {
  /** Mốc để đổi `start`, `s` sang giờ hệ thống; `skewMs` = Date.now() − (timeOrigin + performance.now()) lúc đọc. */
  timeOrigin: number;
  skewMs: number;
}

interface ProbeArgs {
  key: string;
  ringMax: number;
  secondsMax: number;
  scriptsMax: number;
  lagMs: number;
  clockSplitMs: number;
}

/** Hàm chạy trong trang (tự chứa, Playwright tuần tự hoá nó). */
function installInPage(a: ProbeArgs): void {
  const w = window as unknown as Record<string, unknown>;
  if (w[a.key] !== undefined) return;
  const types: readonly string[] =
    typeof PerformanceObserver === 'function' && Array.isArray(PerformanceObserver.supportedEntryTypes)
      ? PerformanceObserver.supportedEntryTypes
      : [];
  const zero = (): ProbeTotals => ({ count: 0, totalMs: 0, maxMs: 0, blockingMs: 0 });
  const st: ProbeState = {
    supported: { longtask: types.includes('longtask'), loaf: types.includes('long-animation-frame') },
    totals: { longtask: zero(), loaf: zero() },
    dropped: { longtask: 0, loaf: 0 },
    longtasks: [],
    loafs: [],
    seconds: [],
  };
  Object.defineProperty(window, a.key, { value: st, configurable: true });
  const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const str = (v: unknown): string => (typeof v === 'string' ? v : '');
  const count = (t: ProbeTotals, dur: number, blocking: number): void => {
    t.count += 1;
    t.totalMs += dur;
    t.blockingMs += blocking;
    if (dur > t.maxMs) t.maxMs = dur;
  };
  const observe = (type: 'longtask' | 'long-animation-frame', onEntry: (e: PerformanceEntry) => void): boolean => {
    try {
      new PerformanceObserver((list) => list.getEntries().forEach(onEntry)).observe({ type, buffered: true });
      return true;
    } catch {
      return false;
    }
  };
  if (st.supported.longtask) {
    st.supported.longtask = observe('longtask', (e) => {
      count(st.totals.longtask, e.duration, 0);
      if (st.longtasks.length >= a.ringMax) {
        st.longtasks.shift();
        st.dropped.longtask += 1;
      }
      st.longtasks.push({ start: e.startTime, dur: e.duration, kind: e.name });
    });
  }
  if (st.supported.loaf) {
    st.supported.loaf = observe('long-animation-frame', (e) => {
      const r = e as unknown as Record<string, unknown>;
      const raw = Array.isArray(r.scripts) ? (r.scripts as unknown[]) : [];
      const scripts = raw
        .map((s): ProbeScript => {
          const x = (typeof s === 'object' && s !== null ? s : {}) as Record<string, unknown>;
          const url = str(x.sourceURL);
          return {
            invoker: str(x.invoker),
            type: str(x.invokerType),
            url: url.slice(url.lastIndexOf('/') + 1),
            fn: str(x.sourceFunctionName),
            charPos: num(x.sourceCharPosition),
            dur: num(x.duration),
            pauseMs: num(x.pauseDuration),
            forcedLayoutMs: num(x.forcedStyleAndLayoutDuration),
          };
        })
        .sort((p, q) => q.dur - p.dur)
        .slice(0, a.scriptsMax);
      const blocking = num(r.blockingDuration);
      count(st.totals.loaf, e.duration, blocking);
      if (st.loafs.length >= a.ringMax) {
        st.loafs.shift();
        st.dropped.loaf += 1;
      }
      const renderStart = num(r.renderStart);
      const styleLayoutStart = num(r.styleAndLayoutStart);
      st.loafs.push({ start: e.startTime, dur: e.duration, blocking, renderStart, styleLayoutStart, scripts });
    });
  }
  let cur: ProbeSecond | null = null;
  const bucket = (now: number): ProbeSecond => {
    const s = Math.floor(now / 1_000);
    if (cur !== null && cur.s >= s) return cur;
    const b: ProbeSecond = {
      s,
      raf: 0,
      rafGapMax: 0,
      rafGapAt: 0,
      rafStampGapMax: 0,
      rafClockSplits: 0,
      rafClockSplitMax: 0,
      lagMax: 0,
      msgs: 0,
      snaps: 0,
      msgGapMax: 0,
    };
    if (st.seconds.length >= a.secondsMax) st.seconds.shift();
    st.seconds.push(b);
    cur = b;
    return b;
  };
  let lastRafNow: number | null = null;
  let lastRafStamp: number | null = null;
  // Mốc rAF `t` là lúc bắt đầu frame; khi frame bị hoãn (ví dụ LoAF rỗi chờ lượt vẽ), callback chạy muộn hơn `t` rất
  // nhiều, nên khoảng tính bằng `t` có thể dồn sai chỗ (một lần đứng hình 1 060 ms hiện thành 83 ms + 983 ms). Khoảng
  // và giây đều theo performance.now() lúc callback chạy (đơn điệu, cùng đồng hồ với bộ đo D-01); khoảng theo `t` chỉ
  // giữ để đối chiếu, và mỗi khoảng mà hai đồng hồ lệch nhau quá một vblank được đếm.
  const onRaf = (t: number): void => {
    const now = performance.now();
    const b = bucket(now);
    b.raf += 1;
    if (lastRafNow !== null && lastRafStamp !== null) {
      const gap = now - lastRafNow;
      const stampGap = t - lastRafStamp;
      if (gap > b.rafGapMax) {
        b.rafGapMax = gap;
        b.rafGapAt = now;
      }
      if (stampGap > b.rafStampGapMax) b.rafStampGapMax = stampGap;
      const split = Math.abs(gap - stampGap);
      if (split > a.clockSplitMs) b.rafClockSplits += 1;
      if (split > b.rafClockSplitMax) b.rafClockSplitMax = split;
    }
    lastRafNow = now;
    lastRafStamp = t;
    requestAnimationFrame(onRaf);
  };
  requestAnimationFrame(onRaf);
  let expected = performance.now() + a.lagMs;
  setInterval(() => {
    const now = performance.now();
    const b = bucket(now);
    if (now - expected > b.lagMax) b.lagMax = now - expected;
    expected = now + a.lagMs;
  }, a.lagMs);
  let lastMsg: number | null = null;
  const onMessage = (e: MessageEvent<unknown>): void => {
    const now = performance.now();
    const b = bucket(now);
    b.msgs += 1;
    if (typeof e.data === 'string' && e.data.startsWith('42/game,["world:snapshot"')) b.snaps += 1;
    if (lastMsg !== null && now - lastMsg > b.msgGapMax) b.msgGapMax = now - lastMsg;
    lastMsg = now;
  };
  const watched = new WeakSet<WebSocket>();
  const original = WebSocket.prototype.send;
  WebSocket.prototype.send = function send(this: WebSocket, data: string | ArrayBufferLike | Blob | ArrayBufferView) {
    if (!watched.has(this)) {
      watched.add(this);
      this.addEventListener('message', onMessage);
    }
    original.call(this, data);
  };
}

/** Cài bộ dò; gọi TRƯỚC lần `goto` đầu tiên của trang. */
export async function installStallProbe(page: Page): Promise<void> {
  const args: ProbeArgs = {
    key: STALL_PROBE_KEY,
    ringMax: RING_MAX,
    secondsMax: SECONDS_MAX,
    scriptsMax: SCRIPTS_MAX,
    lagMs: LAG_TIMER_MS,
    clockSplitMs: RAF_CLOCK_SPLIT_MS,
  };
  await page.addInitScript(installInPage, args);
}

/** Đọc cả vòng của bộ dò (null nếu chưa cài); trang trả lời chậm hoặc đã đóng → null, không làm đỏ test. */
export async function collectStallProbe(page: Page): Promise<StallProbeDump | null> {
  try {
    return await page.evaluate((key) => {
      const st = (window as unknown as Record<string, unknown>)[key] as ProbeState | undefined;
      if (st === undefined) return null;
      const timeOrigin = performance.timeOrigin;
      return { ...st, timeOrigin, skewMs: Date.now() - (timeOrigin + performance.now()) };
    }, STALL_PROBE_KEY);
  } catch {
    return null;
  }
}
