// Mục `observer` của báo cáo tải từ các lần đọc trang trong cửa sổ đo (hàm thuần): FPS mọi cửa sổ 1 s, số người chơi
// trong khung hình, heap JS, số lần đọc không ở trạng thái active, độ phủ của cửa sổ đo (lần đọc lỗi, trang sập/đóng,
// lần đọc cuối), bản sao `smoothness` và phần tóm tắt của nó.
import { countInView, summarizeFps } from '../fps-stats';
import type { ObserverReport } from '../report';
import { summarize } from '../stats';
import type { ObserverProfile } from './observer-profiles';
import { type PageSample, SmoothnessPeekSchema } from './page-scripts';

const MB = 1_048_576;

/** Độ phủ của cửa sổ đo phía trình quan sát (A-380). */
export interface ObserverCoverage {
  missedSamples: number;
  lost: boolean;
  /** null khi cửa sổ chưa mở hoặc chưa đóng. */
  windowMs: number | null;
  /** Từ lần đọc được giữ cuối cùng tới lúc đóng cửa sổ; null khi không có lần đọc nào hoặc cửa sổ chưa đóng. */
  lastSampleBeforeEndMs: number | null;
}

export interface ObserverReportInput {
  profile: ObserverProfile;
  renderer: string;
  username: string;
  characterName: string;
  samples: readonly PageSample[];
  coverage: ObserverCoverage;
  fpsThreshold: number;
  smoothness: unknown;
  serverBytes: { down: number; up: number } | null;
}

function heapOf(samples: readonly PageSample[]): ObserverReport['heapBytes'] {
  const withHeap = samples.filter((s): s is PageSample & { heap: number } => s.heap !== null);
  const first = withHeap[0];
  const last = withHeap[withHeap.length - 1];
  if (first === undefined || last === undefined) return { start: null, end: null, max: null, slopeMbPerMin: null };
  const minutes = (last.t - first.t) / 60_000;
  return {
    start: first.heap,
    end: last.heap,
    max: Math.max(...withHeap.map((s) => s.heap)),
    slopeMbPerMin: minutes > 0 ? (last.heap - first.heap) / MB / minutes : null,
  };
}

function smoothnessSummary(smoothness: unknown): ObserverReport['smoothnessSummary'] {
  const peek = SmoothnessPeekSchema.safeParse(smoothness);
  if (!peek.success) return null;
  return {
    driftOthersMaxPx: peek.data.driftPx.others.max,
    driftOthersP95Px: peek.data.driftPx.others.p95,
    fpsMin: peek.data.fps.min,
  };
}

export function buildObserverReport(input: ObserverReportInput): ObserverReport {
  const { profile, samples } = input;
  const last = samples[samples.length - 1];
  return {
    profile: profile.name,
    channel: profile.channel,
    headless: profile.headless,
    viewport: { ...profile.viewport },
    deviceScaleFactor: profile.deviceScaleFactor,
    isMobile: profile.isMobile,
    hasTouch: profile.hasTouch,
    cpuThrottle: profile.cpuThrottle,
    renderer: input.renderer,
    username: input.username,
    characterName: input.characterName,
    eid: last?.eid ?? null,
    instanceId: last?.instanceId ?? null,
    samples: samples.length,
    missedSamples: input.coverage.missedSamples,
    lost: input.coverage.lost,
    windowMs: input.coverage.windowMs,
    lastSampleBeforeEndMs: input.coverage.lastSampleBeforeEndMs,
    inactiveSamples: samples.filter((s) => s.connection !== 'active' || s.mapId === null).length,
    fps: summarizeFps(samples, input.fpsThreshold),
    clientFps: summarize(samples.map((s) => s.fps)),
    inView: summarize(samples.map((s) => countInView(s.others, s.camera))),
    heapBytes: heapOf(samples),
    serverBytes: input.serverBytes,
    smoothness: input.smoothness,
    smoothnessSummary: smoothnessSummary(input.smoothness),
  };
}
