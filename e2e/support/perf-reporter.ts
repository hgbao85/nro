// Reporter của `pnpm test:perf` (QA-P1-12, ROADMAP mục 6 "Số đo hiệu năng"): gom mọi attachment `perf:*` của các
// test (support/sla.ts), lấy mẫu CPU cả máy mỗi 2 s trong suốt lượt chạy, rồi in một bảng số đo ra stdout và ghi
// `test-results/perf-summary.json`. Attachment `perf-data:*` (dữ liệu chỉ để báo cáo, ví dụ `smoothness.extras` của
// NT1-23) được chép nguyên vào mục `data` của bản tóm tắt; khối nào có `summaryLines` (mảng chuỗi, ví dụ chi tiết vi
// phạm NT1-23, QA-P1-18) thì các dòng đó được in dưới bảng. Chỉ in và ghi, không đổi kết quả test (ngưỡng do chính test
// kiểm).
import { mkdirSync, writeFileSync } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { FullResult, Reporter, TestCase, TestResult } from '@playwright/test/reporter';
import { WEBGL_RENDERER_ANNOTATION } from './machine-load';
import { PERF_ATTACHMENT_PREFIX, PERF_DATA_PREFIX, type PerfMetric } from './sla';

const SAMPLE_EVERY_MS = 2_000;
/** Số dòng `summaryLines` tối đa in cho mỗi khối dữ liệu báo cáo. */
const SUMMARY_LINES_MAX = 80;
const SUMMARY_FILE = path.join('test-results', 'perf-summary.json');

interface CpuTotals {
  idle: number;
  total: number;
}

function cpuTotals(): CpuTotals {
  let idle = 0;
  let total = 0;
  for (const cpu of os.cpus()) {
    const t = cpu.times;
    idle += t.idle;
    total += t.user + t.nice + t.sys + t.irq + t.idle;
  }
  return { idle, total };
}

/** % bận CPU cả máy giữa hai lần đọc (os.loadavg() luôn 0 trên Windows). */
function busyBetween(a: CpuTotals, b: CpuTotals): number {
  const total = b.total - a.total;
  return total > 0 ? Math.round((1 - (b.idle - a.idle) / total) * 1000) / 10 : 0;
}

interface Row {
  test: string;
  status: string;
  metric: PerfMetric;
}

function isPerfMetric(value: unknown): value is PerfMetric {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.name === 'string' && typeof v.unit === 'string' && 'value' in v;
}

function fmt(value: number | null): string {
  if (value === null) return '—';
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

/** `summaryLines` của một khối `perf-data:*` (chỉ giữ phần tử chuỗi); không có thì mảng rỗng. */
function summaryLinesOf(data: unknown): string[] {
  if (typeof data !== 'object' || data === null) return [];
  const lines = (data as Record<string, unknown>).summaryLines;
  return Array.isArray(lines)
    ? lines.filter((l): l is string => typeof l === 'string').slice(0, SUMMARY_LINES_MAX)
    : [];
}

function verdict(m: PerfMetric): string {
  if (m.pass === null) return m.limit === null ? 'tham khảo' : 'không đo được';
  return m.pass ? 'ĐẠT' : 'KHÔNG ĐẠT';
}

function pad(text: string, width: number): string {
  return text.length >= width ? text : text + ' '.repeat(width - text.length);
}

class PerfReporter implements Reporter {
  private readonly rows: Row[] = [];
  /** Dữ liệu chỉ để báo cáo (`perf-data:*`). */
  private readonly data: { test: string; name: string; data: unknown }[] = [];
  private readonly tests: { test: string; status: string; durationMs: number }[] = [];
  private readonly samples: number[] = [];
  /** Trình dựng hình WebGL các test ghi lại (A-353), không trùng lặp. */
  private readonly renderers = new Set<string>();
  private startedAt = new Date();
  private start: CpuTotals = cpuTotals();
  private last: CpuTotals = cpuTotals();
  private timer: NodeJS.Timeout | null = null;

  printsToStdio(): boolean {
    return false;
  }

  onBegin(): void {
    this.startedAt = new Date();
    this.start = cpuTotals();
    this.last = this.start;
    this.timer = setInterval(() => {
      const now = cpuTotals();
      this.samples.push(busyBetween(this.last, now));
      this.last = now;
    }, SAMPLE_EVERY_MS);
    this.timer.unref();
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    const title = test.titlePath().slice(2).join(' › ');
    this.tests.push({ test: title, status: result.status, durationMs: result.duration });
    for (const a of [...test.annotations, ...result.annotations]) {
      if (a.type === WEBGL_RENDERER_ANNOTATION && a.description !== undefined) this.renderers.add(a.description);
    }
    for (const a of result.attachments) {
      if (a.name.startsWith(PERF_DATA_PREFIX) && a.body !== undefined) {
        const name = a.name.slice(PERF_DATA_PREFIX.length);
        try {
          this.data.push({ test: title, name, data: JSON.parse(a.body.toString('utf8')) as unknown });
        } catch {
          // attachment hỏng: bỏ qua
        }
        continue;
      }
      if (!a.name.startsWith(PERF_ATTACHMENT_PREFIX) || a.body === undefined) continue;
      try {
        const metric: unknown = JSON.parse(a.body.toString('utf8'));
        if (isPerfMetric(metric)) this.rows.push({ test: title, status: result.status, metric });
      } catch {
        // attachment hỏng: bỏ qua, bảng chỉ thiếu dòng đó
      }
    }
  }

  onEnd(result: FullResult): void {
    if (this.timer !== null) clearInterval(this.timer);
    if (this.tests.length === 0) return; // `--list` hoặc lượt không chạy test nào: không ghi đè bản tóm tắt cũ
    const end = cpuTotals();
    const cpu = {
      threads: os.cpus().length,
      model: os.cpus()[0]?.model ?? 'không rõ',
      meanBusyPercent: busyBetween(this.start, end),
      maxBusyPercent: this.samples.length > 0 ? Math.max(...this.samples) : null,
      percentOfSamplesAtOrAbove90:
        this.samples.length > 0
          ? Math.round((this.samples.filter((s) => s >= 90).length / this.samples.length) * 1000) / 10
          : null,
      samples: this.samples.length,
      sampleEveryMs: SAMPLE_EVERY_MS,
    };
    const summary = {
      startedAt: this.startedAt.toISOString(),
      finishedAt: new Date().toISOString(),
      status: result.status,
      machine: { platform: `${os.platform()} ${os.release()}`, totalMemMb: Math.round(os.totalmem() / 1_048_576) },
      cpu,
      webglRenderers: [...this.renderers],
      tests: this.tests,
      metrics: this.rows.map((r) => ({ test: r.test, testStatus: r.status, ...r.metric })),
      data: this.data,
    };
    mkdirSync(path.dirname(SUMMARY_FILE), { recursive: true });
    writeFileSync(SUMMARY_FILE, `${JSON.stringify(summary, null, 2)}\n`, 'utf8');

    const lines: string[] = [];
    lines.push('');
    lines.push('=== Số đo hiệu năng (pnpm test:perf) ===');
    lines.push(
      `Máy: ${cpu.model}, ${cpu.threads} luồng, ${summary.machine.platform}, RAM ${summary.machine.totalMemMb} MB. ` +
        `CPU cả máy trong lượt: trung bình ${cpu.meanBusyPercent}%, cao nhất ${cpu.maxBusyPercent ?? '—'}%, ` +
        `${cpu.percentOfSamplesAtOrAbove90 ?? '—'}% số mẫu ≥ 90% (${cpu.samples} mẫu, mỗi ${SAMPLE_EVERY_MS / 1000} s).`,
    );
    if (this.renderers.size > 0) lines.push(`Trình dựng hình WebGL: ${[...this.renderers].join('; ')}.`);
    const header = [pad('Tiêu chí', 52), pad('Giá trị', 12), pad('Ngưỡng', 12), pad('Kết quả', 13), 'CPU%'];
    lines.push(header.join(' | '));
    lines.push('-'.repeat(104));
    for (const { metric: m } of this.rows) {
      const limit = m.limit === null || m.op === null ? '—' : `${m.op} ${fmt(m.limit)}`;
      lines.push(
        [
          pad(m.name, 52),
          pad(`${fmt(m.value)} ${m.unit}`, 12),
          pad(limit, 12),
          pad(verdict(m), 13),
          m.cpuBusyPercent === null ? '—' : String(m.cpuBusyPercent),
        ].join(' | '),
      );
    }
    for (const d of this.data) {
      const extra = summaryLinesOf(d.data);
      if (extra.length === 0) continue;
      lines.push('', `--- ${d.name} — ${d.test} ---`, ...extra);
    }
    lines.push('');
    for (const t of this.tests) lines.push(`${pad(t.status, 9)} ${(t.durationMs / 1000).toFixed(1)} s  ${t.test}`);
    lines.push(
      `Đã ghi ${SUMMARY_FILE} (${this.rows.length} số đo, ${this.data.length} khối dữ liệu báo cáo, ` +
        `${this.tests.length} test).`,
    );
    process.stdout.write(`${lines.join('\n')}\n`);
  }
}

export default PerfReporter;
