import * as path from 'node:path';
import type { MapRegistry } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { buildReport, defaultOutPath, type RunSnapshot } from './build-report';
import { Fleet } from './fleet';
import { MetricsPoller } from './metrics-poller';
import { LoadReportSchema, REPORT_SCHEMA_ID } from './report';
import { RestClient } from './rest-client';
import { args, metrics, sample } from './testing/fixtures';

const SECRET = 'mat-khau-khong-duoc-lo-ra';

function snapshot(over: Partial<RunSnapshot> = {}): RunSnapshot {
  return {
    args: args({ observer: 'none', count: 2 }),
    band: { mapId: 'dawn_village', center: 400, min: 100, max: 700, clamped: false, spawn: { x: 400, y: 512 } },
    phases: [{ name: 'preflight', startMs: 0, durationMs: 12 }],
    fleet: null,
    poller: null,
    start: null,
    end: null,
    observer: null,
    environment: {
      os: 'test',
      node: process.version,
      gitHead: null,
      serverUrl: 'http://localhost:3000',
      clientUrl: 'http://localhost:5173',
      serverVersion: '0.1.0',
      startedAt: '2026-12-16T00:00:00.000Z',
      endedAt: '2026-12-16T00:05:00.000Z',
    },
    machine: {
      cpuCount: 8,
      cpuModel: 'cpu',
      totalMemMb: 16_000,
      busyPercent: { count: 0, min: null, p05: null, p50: null, p95: null, max: null, mean: null },
      freeMemMbMin: null,
    },
    tool: { package: '@dw/load-bot', version: '0.1.0' },
    aborted: null,
    ...over,
  };
}

function fleetWithSecret(rest: RestClient): Fleet {
  return new Fleet(
    {
      count: 2,
      seed: 1,
      rampMs: 0,
      chatEverySec: 30,
      band: { mapId: 'dawn_village', center: 400, min: 100, max: 700, clamped: false, spawn: { x: 400, y: 512 } },
      targetMapId: 'dawn_village',
      registry: { ids: [], get: () => ({}) as never, find: () => undefined } as unknown as MapRegistry,
      serverUrl: 'http://localhost:3000',
      clientVersion: '0.1.0',
      password: SECRET,
      logoutOrigin: null,
      clock: () => 0,
    },
    rest,
  );
}

describe('buildReport', () => {
  it('lượt dừng ở preflight: báo cáo hợp lệ, không có phán định, mã 2', () => {
    const built = buildReport(snapshot({ aborted: { phase: 'preflight', reason: 'server chưa chạy', exitCode: 2 } }));
    expect(built.schemaIssues).toEqual([]);
    expect(built.exitCode).toBe(2);
    expect(built.report.verdict).toBeNull();
    expect(built.report.server).toBeNull();
    expect(LoadReportSchema.safeParse(built.report).success).toBe(true);
  });

  it('lượt trọn vẹn: có server, bot, đối chiếu, phán định; không chứa mật khẩu', () => {
    const rest = new RestClient('http://localhost:3000');
    const poller = new MetricsPoller(rest, 1000, () => new Map());
    const start = sample(0, metrics({ monoMs: 0 }));
    const mid = sample(5_000, metrics({ monoMs: 5_000, ticksRan: 100, clientMs: 10_000 }));
    const end = sample(10_000, metrics({ monoMs: 10_000, ticksRan: 200, clientMs: 20_000 }));
    poller.samples.push(start, mid, end);
    const built = buildReport(snapshot({ fleet: fleetWithSecret(rest), poller, start, end }));
    expect(built.schemaIssues).toEqual([]);
    expect(built.report.schema).toBe(REPORT_SCHEMA_ID);
    expect(built.report.server?.samples).toBe(3);
    expect(built.report.server?.whole?.tickHz).toBe(20);
    expect(built.report.bots?.count).toBe(0);
    expect(built.report.verdict?.criteria['NT1-38'].status).toBe('incomplete');
    expect(built.exitCode).toBe(0);
    expect(JSON.stringify(built.report)).not.toContain(SECRET);
  });

  it('mẫu cuối chưa có (dừng giữa cửa sổ) → dùng mẫu muộn nhất', () => {
    const rest = new RestClient('http://localhost:3000');
    const poller = new MetricsPoller(rest, 1000, () => new Map());
    const start = sample(0, metrics({ monoMs: 0 }));
    poller.samples.push(start, sample(3_000, metrics({ monoMs: 3_000, ticksRan: 60 })));
    const built = buildReport(
      snapshot({
        fleet: fleetWithSecret(rest),
        poller,
        start,
        aborted: { phase: 'window', reason: 'Ctrl+C', exitCode: 130 },
      }),
    );
    expect(built.exitCode).toBe(130);
    expect(built.report.server?.whole?.ran).toBe(60);
    expect(built.report.verdict).toBeNull();
  });
});

describe('defaultOutPath', () => {
  it('load-results/<UTC>-<map>-c<count>-<observer>.json ở gốc repo', () => {
    const file = defaultOutPath('/repo', new Date('2026-12-16T01:02:03.456Z'), {
      map: 'dawn_village',
      count: 20,
      observer: 'desktop',
    });
    expect(file).toBe(path.join('/repo', 'load-results', '2026-12-16T01-02-03-456Z-dawn_village-c20-desktop.json'));
  });
});
