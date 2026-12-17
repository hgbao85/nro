import { describe, expect, it } from 'vitest';
import type { AgreementReport, BotsReport, ObserverReport, ServerReport, ServerWindowReport } from './report';
import { args } from './testing/fixtures';
import { decideVerdict, EXIT_FAIL, EXIT_PASS, matchesNt137, matchesNt138, type VerdictInput } from './verdict';

const summary = (v: number | null) => ({ count: 1, min: v, p05: v, p50: v, p95: v, max: v, mean: v });

const win = (over: Partial<ServerWindowReport> = {}): ServerWindowReport => ({
  windowMs: 10_000,
  tickHz: 20,
  ran: 200,
  skipped: 0,
  slow: 0,
  overrun: 0,
  p99Ok: true,
  bytesSentPerClientPerSec: 9000,
  bytesRecvPerClientPerSec: 900,
  inputQueueDepthP95: 1,
  inputQueueDropped: 0,
  snapshotsSkipped: 0,
  ...over,
});

function server(windows: ServerWindowReport[] = [win(), win()], whole = win()): ServerReport {
  return {
    samples: 301,
    pollFailures: 0,
    windows,
    whole,
    tickHzWindows: summary(20),
    tickMsP99Endpoint: summary(6),
    cpuPercentOfOneCore: 30,
    rssMaxBytes: 1,
    heapUsedMaxBytes: 1,
    socketsMax: 21,
    entitiesByRoom: {},
  };
}

function bots(over: Partial<BotsReport> = {}): BotsReport {
  return {
    count: 20,
    entered: 20,
    perBot: [],
    downPerSec: summary(9500),
    upPerSec: summary(950),
    snapshotsPerSec: summary(20),
    incidents: [],
    socketErrors: {},
    ...over,
  };
}

const agreement = (rel = 0.01): AgreementReport => ({
  botsMatched: 20,
  down: { server: 100, bots: 99, relDiff: rel },
  up: { server: 10, bots: 10, relDiff: 0 },
  perBotMaxRelDiff: { down: rel, up: 0 },
});

function observer(over: Partial<ObserverReport> = {}): ObserverReport {
  return {
    profile: 'desktop',
    channel: 'chromium',
    headless: true,
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    isMobile: false,
    hasTouch: false,
    cpuThrottle: 1,
    renderer: 'ANGLE (NVIDIA, D3D11)',
    username: 'loadobserver',
    characterName: 'QuanSat',
    eid: 21,
    instanceId: 'dawn_village:1',
    samples: 300,
    missedSamples: 0,
    lost: false,
    windowMs: 300_000,
    lastSampleBeforeEndMs: 600,
    inactiveSamples: 0,
    fps: { ...summary(60), threshold: 55, below: 0, resets: 0, gaps: 0, pass: true },
    clientFps: summary(60),
    inView: summary(20),
    heapBytes: { start: 1, end: 1, max: 1, slopeMbPerMin: 0 },
    serverBytes: null,
    smoothness: null,
    smoothnessSummary: null,
    ...over,
  };
}

const input = (over: Partial<VerdictInput> = {}): VerdictInput => ({
  args: args(),
  server: server(),
  bots: bots(),
  agreement: agreement(),
  observer: observer(),
  ...over,
});

const failed = (v: ReturnType<typeof decideVerdict>): string[] =>
  v.checks.filter((c) => c.gate && c.pass === false).map((c) => c.id);

describe('decideVerdict', () => {
  it('lệnh NT1-38 với số đo tốt → đạt, mã 0', () => {
    const v = decideVerdict(input());
    expect(v.pass).toBe(true);
    expect(v.exitCode).toBe(EXIT_PASS);
    expect(v.criteria['NT1-38']).toMatchObject({ status: 'pass', matchesAcceptanceCommand: true });
    expect(v.criteria['NT1-37'].status).toBe('not-applicable');
    expect(v.criteria['P1-35'].status).toBe('pass');
  });

  it.each<[string, Partial<VerdictInput>, string]>([
    ['một cửa sổ 10 s 18,96 Hz', { server: server([win(), win({ tickHz: 18.96 })]) }, 'tick-hz-windows'],
    ['cửa sổ 21,04 Hz', { server: server([win({ tickHz: 21.04 })]) }, 'tick-hz-windows'],
    ['trung bình 18,99 Hz', { server: server([win()], win({ tickHz: 18.99 })) }, 'tick-hz-mean'],
    ['p99 > 25 ms', { server: server([win()], win({ ran: 6000, slow: 61, p99Ok: false })) }, 'tick-p99'],
    ['xuống 20 481 B/s (bot)', { bots: bots({ downPerSec: summary(20_481) }) }, 'down-bots'],
    [
      'xuống 20 481 B/s (server)',
      { server: server([win()], win({ bytesSentPerClientPerSec: 20_481 })) },
      'down-server',
    ],
    ['lên 3073 B/s', { bots: bots({ upPerSec: summary(3073) }) }, 'up-bots'],
    [
      'FPS 54,95',
      { observer: observer({ fps: { ...summary(54.95), threshold: 55, below: 1, resets: 0, gaps: 0, pass: false } }) },
      'fps-windows',
    ],
    ['19 người trong khung hình', { observer: observer({ inView: summary(19) }) }, 'in-view'],
    [
      'SwiftShader',
      { observer: observer({ renderer: 'ANGLE (Google, Vulkan (SwiftShader Device))' }) },
      'renderer-gpu',
    ],
    ['chênh byte 5,01 %', { agreement: agreement(0.0501) }, 'agree-down'],
    [
      'cửa sổ gộp 30 s (lỡ lần đọc metrics) 18 Hz',
      { server: server([win({ windowMs: 30_000, tickHz: 18 })]) },
      'tick-hz-windows',
    ],
    ['trang quan sát sập giữa cửa sổ', { observer: observer({ lost: true }) }, 'observer-connected'],
    ['200 lần đọc quan sát lỗi', { observer: observer({ missedSamples: 200 }) }, 'observer-connected'],
    ['chỉ giữ được 298 lần đọc trong 300 s', { observer: observer({ samples: 298 }) }, 'observer-coverage'],
    [
      'lần đọc cuối 200 s trước khi hết cửa sổ',
      { observer: observer({ lastSampleBeforeEndMs: 200_000 }) },
      'observer-coverage',
    ],
    [
      'không giữ được lần đọc nào',
      { observer: observer({ samples: 0, lastSampleBeforeEndMs: null }) },
      'observer-coverage',
    ],
  ])('%s → trượt, mã 1', (_name, over, id) => {
    const v = decideVerdict(input(over));
    expect(failed(v)).toContain(id);
    expect(v.pass).toBe(false);
    expect(v.exitCode).toBe(EXIT_FAIL);
  });

  it('biên độ phủ: 299 lần đọc trong 300 s, lần cuối 2000 ms trước khi hết cửa sổ → đạt', () => {
    const v = decideVerdict(input({ observer: observer({ samples: 299, lastSampleBeforeEndMs: 2_000 }) }));
    expect(v.checks.find((c) => c.id === 'observer-coverage')).toMatchObject({ pass: true, gate: true });
    expect(v.criteria['NT1-38'].status).toBe('pass');
  });

  it('cửa sổ tick gộp qua lần đọc metrics bị lỡ (> 10 s + 2 × --poll-ms), Hz trong ngưỡng → thiếu số đo, không đạt', () => {
    const v = decideVerdict(input({ server: server([win(), win({ windowMs: 12_001 })]) }));
    expect(v.checks.find((c) => c.id === 'tick-hz-windows')).toMatchObject({ pass: null, gate: true });
    expect(v.criteria['NT1-38'].status).toBe('incomplete');
    const edge = decideVerdict(input({ server: server([win(), win({ windowMs: 12_000 })]) }));
    expect(edge.checks.find((c) => c.id === 'tick-hz-windows')?.pass).toBe(true);
  });

  it('một bot bị kick (kicked + disconnect) được đếm là 1 bot', () => {
    const incident = { bot: 'bot003', atMs: 1, phase: 'window' };
    const v = decideVerdict(
      input({
        bots: bots({
          incidents: [
            { ...incident, kind: 'kicked', detail: 'VIOLATION' },
            { ...incident, kind: 'disconnect', detail: 'io server disconnect' },
          ],
        }),
      }),
    );
    expect(v.checks.find((c) => c.id === 'bots-dropped')).toMatchObject({ value: 1, pass: false });
    expect(v.criteria['NT1-38'].status).toBe('fail');
  });

  it('--observer none → NT1-38 thiếu số đo FPS ("incomplete"), không trượt', () => {
    const v = decideVerdict(input({ args: args({ observer: 'none' }), observer: null }));
    expect(v.criteria['NT1-38']).toMatchObject({ status: 'incomplete', matchesAcceptanceCommand: false });
    expect(v.exitCode).toBe(EXIT_PASS);
  });

  it('NT1-37: số đo server chỉ tham khảo, FPS mobile ≥ 30 là cổng', () => {
    const mobile = observer({
      profile: 'mobile',
      fps: { ...summary(31), threshold: 30, below: 0, resets: 0, gaps: 0, pass: true },
      inView: summary(30),
    });
    const v = decideVerdict(
      input({
        args: args({ count: 30, observer: 'mobile' }),
        server: server([win({ tickHz: 18 })], win({ tickHz: 18, p99Ok: false })),
        observer: mobile,
      }),
    );
    expect(v.criteria['NT1-37']).toMatchObject({ status: 'pass', matchesAcceptanceCommand: true });
    expect(v.criteria['NT1-38'].status).toBe('not-applicable');
    expect(v.checks.find((c) => c.id === 'tick-hz-mean')).toMatchObject({
      criterion: 'NT1-37',
      gate: false,
      pass: false,
    });
    expect(v.exitCode).toBe(EXIT_PASS);
  });

  it('kiểm tham khảo không làm trượt', () => {
    const v = decideVerdict(input({ server: server([win()], win({ overrun: 3, inputQueueDepthP95: 4 })) }));
    expect(v.checks.find((c) => c.id === 'info-overrun')).toMatchObject({ gate: false, pass: false });
    expect(v.pass).toBe(true);
  });
});

describe('lệnh nghiệm thu', () => {
  it('NT1-38 và NT1-37 khớp đúng bộ tham số', () => {
    expect(matchesNt138(args())).toBe(true);
    expect(matchesNt138(args({ durationSec: 60 }))).toBe(false);
    expect(matchesNt137(args({ count: 30, observer: 'mobile' }))).toBe(true);
    expect(matchesNt137(args({ count: 30, observer: 'mobile', cpuThrottle: 2 }))).toBe(false);
  });
});
