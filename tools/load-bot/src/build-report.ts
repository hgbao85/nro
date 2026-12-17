// Ráp báo cáo `dw-load-report/1` từ trạng thái của lượt chạy (P1-53): số đo server/bot/quan sát (nếu đã có mẫu đầu
// cửa sổ đo), phán định (chỉ khi lượt chạy trọn vẹn), thông tin máy và môi trường. Kiểm bằng LoadReportSchema trước
// khi ghi file; mã thoát lấy từ phán định hoặc từ lý do dừng.
import { mkdirSync, writeFileSync } from 'node:fs';
import * as path from 'node:path';
import { analyzeBots, analyzeServer, type MetricsSample } from './analysis';
import type { Band } from './band';
import type { LoadArgs } from './cli-args';
import type { Fleet } from './fleet';
import type { MetricsPoller } from './metrics-poller';
import type { ObserverAccount } from './observer/observer-account';
import { buildObserverReport, type ObserverCoverage } from './observer/observer-report';
import type { ObserverProfile } from './observer/observer-profiles';
import type { PageSample } from './observer/page-scripts';
import {
  type AgreementReport,
  type BotsReport,
  type EnvironmentReport,
  type LoadReport,
  LoadReportSchema,
  type MachineReport,
  type ObserverReport,
  type PhaseReport,
  REPORT_SCHEMA_ID,
  type ServerReport,
} from './report';
import { FPS_MIN_DESKTOP, FPS_MIN_MOBILE } from './thresholds';
import { decideVerdict, EXIT_PASS, EXIT_SETUP } from './verdict';

export interface ObserverState {
  profile: ObserverProfile;
  renderer: string;
  account: ObserverAccount;
  samples: readonly PageSample[];
  coverage: ObserverCoverage;
  smoothness: unknown;
}

export interface RunSnapshot {
  args: LoadArgs;
  band: Band | null;
  phases: PhaseReport[];
  fleet: Fleet | null;
  poller: MetricsPoller | null;
  start: MetricsSample | null;
  end: MetricsSample | null;
  observer: ObserverState | null;
  environment: EnvironmentReport;
  machine: MachineReport;
  tool: { package: string; version: string };
  aborted: { phase: string; reason: string; exitCode: number } | null;
}

interface Measured {
  server: ServerReport | null;
  bots: BotsReport | null;
  agreement: AgreementReport | null;
  observer: ObserverReport | null;
}

function observerBytes(
  start: MetricsSample,
  end: MetricsSample,
  eid: number | null,
): { down: number; up: number } | null {
  if (eid === null) return null;
  const a = start.res.clients?.find((c) => c.eid === eid);
  const b = end.res.clients?.find((c) => c.eid === eid);
  return a === undefined || b === undefined ? null : { down: b.bytesSent - a.bytesSent, up: b.bytesRecv - a.bytesRecv };
}

function measure(run: RunSnapshot): Measured {
  const empty: Measured = { server: null, bots: null, agreement: null, observer: null };
  const { start, poller, fleet } = run;
  if (start === null || poller === null || fleet === null) return empty;
  const later = poller.samples.filter((s) => s.atMs > start.atMs);
  const end = run.end ?? later[later.length - 1] ?? null;
  if (end === null) return empty;
  // Hai request có thể về lệch thứ tự (mẫu định kỳ còn bay khi lấy mẫu cuối): xếp theo đồng hồ server.
  const samples = poller.between(start.atMs, end.atMs).sort((a, b) => a.res.totals.monoMs - b.res.totals.monoMs);
  const { bots, agreement } = analyzeBots(start, end, fleet.raws(), fleet.incidents, fleet.socketErrors);
  let observer: ObserverReport | null = null;
  if (run.observer !== null) {
    const o = run.observer;
    const eid = o.samples[o.samples.length - 1]?.eid ?? null;
    observer = buildObserverReport({
      profile: o.profile,
      renderer: o.renderer,
      username: o.account.username,
      characterName: o.account.characterName,
      samples: o.samples,
      coverage: o.coverage,
      fpsThreshold: o.profile.name === 'mobile' ? FPS_MIN_MOBILE : FPS_MIN_DESKTOP,
      smoothness: o.smoothness,
      serverBytes: observerBytes(start, end, eid),
    });
  }
  return { server: analyzeServer(samples, poller.failures), bots, agreement, observer };
}

export interface BuiltReport {
  report: LoadReport;
  exitCode: number;
  /** Lỗi hợp đồng của báo cáo (lỗi của công cụ); rỗng khi báo cáo hợp lệ. */
  schemaIssues: string[];
}

export function buildReport(run: RunSnapshot): BuiltReport {
  const measured = measure(run);
  const verdict = run.aborted === null ? decideVerdict({ args: run.args, ...measured }) : null;
  const report: LoadReport = {
    schema: REPORT_SCHEMA_ID,
    tool: run.tool,
    args: { ...run.args },
    band:
      run.band === null
        ? null
        : {
            mapId: run.band.mapId,
            center: run.band.center,
            min: run.band.min,
            max: run.band.max,
            clamped: run.band.clamped,
          },
    environment: run.environment,
    phases: run.phases,
    ...measured,
    machine: run.machine,
    verdict,
    aborted: run.aborted,
  };
  const exitCode = run.aborted?.exitCode ?? verdict?.exitCode ?? EXIT_SETUP;
  const checked = LoadReportSchema.safeParse(report);
  if (checked.success) return { report: checked.data, exitCode, schemaIssues: [] };
  const issues = checked.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
  return { report, exitCode: exitCode === EXIT_PASS ? EXIT_SETUP : exitCode, schemaIssues: issues };
}

/** Đường dẫn mặc định: `load-results/<UTC>-<map>-c<count>-<observer>.json` ở gốc repo (không phải test-results/). */
export function defaultOutPath(
  rootDir: string,
  startedAt: Date,
  args: Pick<LoadArgs, 'map' | 'count' | 'observer'>,
): string {
  const stamp = startedAt.toISOString().replace(/[:.]/g, '-');
  return path.join(rootDir, 'load-results', `${stamp}-${args.map}-c${args.count}-${args.observer}.json`);
}

export function writeReport(file: string, report: LoadReport): void {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
}
