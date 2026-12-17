import { describe, expect, it } from 'vitest';
import { ObserverSchema } from '../report';
import { buildObserverReport, type ObserverCoverage } from './observer-report';
import type { ObserverProfile } from './observer-profiles';
import type { PageSample } from './page-scripts';

const PROFILE: ObserverProfile = {
  name: 'mobile',
  channel: 'chromium',
  headless: true,
  context: {},
  viewport: { width: 740, height: 360 },
  deviceScaleFactor: 2.625,
  isMobile: true,
  hasTouch: true,
  cpuThrottle: 4,
};

const camera = { scrollX: 30, scrollY: 250, viewW: 740, viewH: 360 };
const COVERAGE: ObserverCoverage = { missedSamples: 0, lost: false, windowMs: 60_000, lastSampleBeforeEndMs: 400 };

function pageSample(i: number, over: Partial<PageSample> = {}): PageSample {
  return {
    frame: i * 40,
    t: i * 1000,
    fps: 40,
    connection: 'active',
    phase: 'shown',
    mapId: 'dawn_village',
    instanceId: 'dawn_village:1',
    eid: 31,
    selfX: 400,
    camera,
    others: Array.from({ length: 30 }, (_, k): [number, number] => [100 + k * 20, 512]),
    heap: 50 * 1_048_576 + i * 1_048_576,
    ...over,
  };
}

describe('buildObserverReport', () => {
  it('FPS, người trong khung hình, heap, lần đọc không active, tóm tắt smoothness', () => {
    const samples = Array.from({ length: 61 }, (_, i) => pageSample(i));
    samples[10] = pageSample(10, { connection: 'reconnecting' });
    samples[20] = pageSample(20, { others: [[2000, 512]] });
    const smoothness = { driftPx: { others: { max: 12.5, p95: 4.2, min: 0 } }, fps: { min: 41, max: 60, p95: 60 } };
    const r = buildObserverReport({
      profile: PROFILE,
      renderer: 'ANGLE (Intel, D3D11)',
      username: 'loadobserver',
      characterName: 'QuanSat',
      samples,
      coverage: { missedSamples: 2, lost: true, windowMs: 61_000, lastSampleBeforeEndMs: 900 },
      fpsThreshold: 30,
      smoothness,
      serverBytes: { down: 10, up: 1 },
    });
    expect(ObserverSchema.safeParse(r).success).toBe(true);
    expect(r.fps).toMatchObject({ count: 60, min: 40, threshold: 30, below: 0, pass: true });
    expect(r.inView).toMatchObject({ min: 0, p50: 30, max: 30 });
    expect(r.inactiveSamples).toBe(1);
    expect(r.heapBytes.slopeMbPerMin).toBeCloseTo(60, 6);
    expect(r.smoothness).toBe(smoothness);
    expect(r.smoothnessSummary).toEqual({ driftOthersMaxPx: 12.5, driftOthersP95Px: 4.2, fpsMin: 41 });
    expect(r).toMatchObject({ eid: 31, instanceId: 'dawn_village:1', cpuThrottle: 4, samples: 61 });
    expect(r).toMatchObject({ missedSamples: 2, lost: true, windowMs: 61_000, lastSampleBeforeEndMs: 900 });
  });

  it('smoothness không đọc được → tóm tắt null; không có heap → null', () => {
    const r = buildObserverReport({
      profile: PROFILE,
      renderer: 'x',
      username: 'loadobserver',
      characterName: 'QuanSat',
      samples: [pageSample(0, { heap: null })],
      coverage: COVERAGE,
      fpsThreshold: 30,
      smoothness: null,
      serverBytes: null,
    });
    expect(r.smoothnessSummary).toBeNull();
    expect(r.heapBytes).toEqual({ start: null, end: null, max: null, slopeMbPerMin: null });
    expect(r.fps.pass).toBe(false);
  });
});
