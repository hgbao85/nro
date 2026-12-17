// Điều phối một lượt tải (P1-53): preflight → ramp (đăng nhập, vào thế giới) → gather (gom bot về dải, cùng instance)
// → observer (trình duyệt quan sát) → warmup → window (cửa sổ đo `--duration`) → dọn dẹp. Lỗi chuẩn bị → mã 2, Ctrl+C
// → mã 130; cả hai vẫn ghi báo cáo dở dang. Mọi thông báo lỗi được che SEED_BOT_PASSWORD trước khi in hay ghi.
import { readFileSync } from 'node:fs';
import * as path from 'node:path';
import { DEFAULT_MAP_ID } from '@dw/shared';
import type { MetricsSample } from './analysis';
import { computeBand, loadMapRegistry } from './band';
import { buildReport, type BuiltReport, type RunSnapshot } from './build-report';
import type { LoadArgs } from './cli-args';
import { redact, type LoadEnv, type Targets } from './env';
import { Fleet } from './fleet';
import { gitHead, MachineSampler, osDescription } from './machine';
import { MetricsPoller } from './metrics-poller';
import { Observer } from './observer/observer';
import { prepareObserverAccount, type ObserverAccount } from './observer/observer-account';
import { preflight, readClientVersion } from './preflight';
import type { PhaseReport } from './report';
import { RestClient } from './rest-client';
import { messageOf, SetupError } from './setup-error';
import { EXIT_INTERRUPTED, EXIT_SETUP } from './verdict';

export const GATHER_TIMEOUT_MS = 60_000;
export const TRAVEL_TIMEOUT_MS = 90_000;
const PROGRESS_EVERY_MS = 30_000;

export interface RunInput {
  args: LoadArgs;
  env: LoadEnv;
  targets: Targets;
  rootDir: string;
  log: (line: string) => void;
  signal: AbortSignal;
}

class Interrupted extends Error {
  override readonly name = 'Interrupted';
}

function abortableSleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new Interrupted('Ctrl+C'));
    const onAbort = (): void => {
      clearTimeout(timer);
      reject(new Interrupted('Ctrl+C'));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

/** Chờ `p`, nhưng dừng ngay khi bị huỷ (p vẫn chạy nốt; phần dọn dẹp đóng tài nguyên của nó). */
function raceAbort<T>(p: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (signal.aborted) return reject(new Interrupted('Ctrl+C'));
    const onAbort = (): void => reject(new Interrupted('Ctrl+C'));
    signal.addEventListener('abort', onAbort, { once: true });
    p.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort));
  });
}

function toolInfo(): { package: string; version: string } {
  const parsed: unknown = JSON.parse(readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  const version = typeof parsed === 'object' && parsed !== null && 'version' in parsed ? parsed.version : undefined;
  return { package: '@dw/load-bot', version: typeof version === 'string' ? version : '0.0.0' };
}

interface State {
  phase: string;
  phases: PhaseReport[];
  band: RunSnapshot['band'];
  fleet: Fleet | null;
  poller: MetricsPoller | null;
  observer: Observer | null;
  account: ObserverAccount | null;
  start: MetricsSample | null;
  end: MetricsSample | null;
  smoothness: unknown;
  serverVersion: string | null;
}

export async function runLoad(input: RunInput): Promise<BuiltReport> {
  const t0 = performance.now();
  const clock = (): number => performance.now() - t0;
  const startedAt = new Date();
  const machine = new MachineSampler();
  machine.start();
  const st: State = {
    phase: 'preflight',
    phases: [],
    band: null,
    fleet: null,
    poller: null,
    observer: null,
    account: null,
    start: null,
    end: null,
    smoothness: null,
    serverVersion: null,
  };
  let aborted: RunSnapshot['aborted'] = null;
  try {
    await runPhases(input, st, clock);
  } catch (error) {
    const reason = redact(messageOf(error), input.env.botPassword);
    const exitCode = error instanceof Interrupted ? EXIT_INTERRUPTED : EXIT_SETUP;
    aborted = { phase: st.phase, reason, exitCode };
    if (!(error instanceof SetupError) && !(error instanceof Interrupted) && error instanceof Error) {
      input.log(redact(error.stack ?? error.message, input.env.botPassword));
    }
  } finally {
    st.poller?.stop();
    await st.observer?.close();
    await st.fleet?.close();
    machine.stop();
  }
  const o = st.observer;
  return buildReport({
    args: input.args,
    band: st.band,
    phases: st.phases,
    fleet: st.fleet,
    poller: st.poller,
    start: st.start,
    end: st.end,
    observer:
      o === null || st.account === null
        ? null
        : {
            profile: o.profile,
            renderer: o.renderer,
            account: st.account,
            samples: o.samples,
            coverage: o.coverage(),
            smoothness: st.smoothness,
          },
    environment: {
      os: osDescription(),
      node: process.version,
      gitHead: gitHead(input.rootDir),
      serverUrl: input.targets.serverUrl,
      clientUrl: input.targets.clientUrl,
      serverVersion: st.serverVersion,
      startedAt: startedAt.toISOString(),
      endedAt: new Date().toISOString(),
    },
    machine: machine.report(),
    tool: toolInfo(),
    aborted,
  });
}

async function runPhases(input: RunInput, st: State, clock: () => number): Promise<void> {
  const { args, env, targets, log, signal } = input;
  const phase = async <T>(name: string, fn: () => Promise<T>): Promise<T> => {
    st.phase = name;
    if (st.fleet !== null) st.fleet.phase = name;
    log(`[${name}]`);
    const startMs = clock();
    try {
      return await fn();
    } finally {
      st.phases.push({ name, startMs: Math.round(startMs), durationMs: Math.round(clock() - startMs) });
    }
  };
  const rest = new RestClient(targets.serverUrl);
  const registry = loadMapRegistry();
  const band = computeBand(registry.get(args.map), args.spreadPx);
  st.band = band;
  if (args.observer !== 'none' && args.map !== DEFAULT_MAP_ID) {
    throw new SetupError(`Trình quan sát chỉ hỗ trợ --map ${DEFAULT_MAP_ID}; map khác thì thêm --observer none.`);
  }
  const clientVersion = readClientVersion(input.rootDir);
  await phase('preflight', async () => {
    const plan = {
      count: args.count,
      seedBotCount: env.seedBotCount,
      socketConnects: args.count + (args.observer === 'none' ? 0 : 1),
      socketConnectPerMinPerIp: env.socketConnectPerMinPerIp,
    };
    const pf = await raceAbort(preflight(rest, plan, { signal }), signal);
    st.serverVersion = pf.serverVersion;
    for (const w of pf.warnings) log(`Cảnh báo: ${w}`);
    log(
      `  server ${targets.serverUrl} (phiên bản ${pf.serverVersion}); dải [${band.min}, ${band.max}] trên ${band.mapId}`,
    );
  });
  const fleet = new Fleet(
    {
      count: args.count,
      seed: args.seed,
      rampMs: args.rampMs,
      chatEverySec: args.chatEverySec,
      band,
      targetMapId: args.map,
      registry,
      serverUrl: targets.serverUrl,
      clientVersion,
      password: env.botPassword,
      logoutOrigin: env.corsOrigins[0] ?? null,
      clock,
    },
    rest,
  );
  st.fleet = fleet;
  await phase('ramp', () => raceAbort(fleet.rampUp(log), signal));
  const travel = fleet.members.some((m) => m.client.mapId !== args.map);
  const timeout = GATHER_TIMEOUT_MS + (travel ? TRAVEL_TIMEOUT_MS : 0);
  const instanceId = await phase('gather', () => raceAbort(fleet.gather(timeout), signal));
  log(`  ${args.count} bot trong dải, instance ${instanceId}`);
  if (args.observer !== 'none') {
    const mode = args.observer;
    await phase('observer', async () => {
      const account = await raceAbort(prepareObserverAccount(rest, env.botPassword, args.map), signal);
      st.account = account;
      st.observer = await raceAbort(
        Observer.open({
          mode,
          clientUrl: targets.clientUrl,
          channel: env.channel,
          headed: args.headed,
          cpuThrottle: args.cpuThrottle,
          password: env.botPassword,
          account,
          standX: (band.min + band.max) / 2,
          instanceId,
        }),
        signal,
      );
      log(`  trình quan sát ${mode} (${st.observer.profile.channel}), WebGL: ${st.observer.renderer}`);
    });
  }
  await phase('warmup', () => abortableSleep(args.warmupSec * 1000, signal));
  const poller = new MetricsPoller(rest, args.pollMs, () => fleet.counters());
  st.poller = poller;
  await phase('window', () => measureWindow(input, st, fleet, poller));
}

async function measureWindow(input: RunInput, st: State, fleet: Fleet, poller: MetricsPoller): Promise<void> {
  const { args, log, signal } = input;
  st.start = (await poller.sampleNow()) ?? (await poller.sampleNow());
  if (st.start === null)
    throw new SetupError(`Không đọc được GET /api/dev/metrics đầu cửa sổ đo: ${poller.lastError ?? '?'}`);
  fleet.startWindow();
  st.observer?.beginWindow();
  poller.start();
  const windowStart = Date.now();
  let lastTick = windowStart;
  let lastProgress = windowStart;
  const ticker = setInterval(() => {
    const now = Date.now();
    fleet.tickSecond(now - lastTick);
    lastTick = now;
    if (now - lastProgress < PROGRESS_EVERY_MS) return;
    lastProgress = now;
    const last = poller.samples[poller.samples.length - 1];
    if (last === undefined) return;
    const sec = Math.round((now - windowStart) / 1000);
    log(
      `  ${sec}/${args.durationSec} s: tick ${last.res.tickHz} Hz, p99 ${last.res.tickMs.p99} ms, socket ${last.res.sockets}`,
    );
  }, 1000);
  try {
    await abortableSleep(args.durationSec * 1000, signal);
  } finally {
    clearInterval(ticker);
    poller.stop();
    st.end = await poller.sampleNow();
    fleet.stopWindow();
    if (st.observer !== null) st.smoothness = await st.observer.endWindow();
  }
  if (st.end === null)
    throw new SetupError(`Không đọc được GET /api/dev/metrics cuối cửa sổ đo: ${poller.lastError ?? '?'}`);
}
