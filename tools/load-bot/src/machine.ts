// Thông tin máy đo (R1-04: bot, trình quan sát, Vite, server, Docker chạy chung một máy): % bận CPU cả máy lấy mẫu mỗi
// 2 s từ `os.cpus()` (os.loadavg() luôn 0 trên Windows), RAM trống, cấu hình máy và commit đang đo.
import { execFileSync } from 'node:child_process';
import * as os from 'node:os';
import type { MachineReport } from './report';
import { round1, summarize } from './stats';

export const CPU_SAMPLE_MS = 2_000;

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

/** % bận giữa hai lần đọc. */
export function busyBetween(a: CpuTotals, b: CpuTotals): number {
  const total = b.total - a.total;
  return total > 0 ? round1((1 - (b.idle - a.idle) / total) * 100) : 0;
}

export class MachineSampler {
  private readonly busy: number[] = [];
  private freeMemMbMin: number | null = null;
  private last: CpuTotals = cpuTotals();
  private timer: NodeJS.Timeout | null = null;

  start(): void {
    if (this.timer !== null) return;
    this.last = cpuTotals();
    this.timer = setInterval(() => this.sample(), CPU_SAMPLE_MS);
  }

  stop(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }

  private sample(): void {
    const now = cpuTotals();
    this.busy.push(busyBetween(this.last, now));
    this.last = now;
    const free = Math.round(os.freemem() / 1_048_576);
    this.freeMemMbMin = this.freeMemMbMin === null ? free : Math.min(this.freeMemMbMin, free);
  }

  report(): MachineReport {
    return {
      cpuCount: os.cpus().length,
      cpuModel: os.cpus()[0]?.model.trim() ?? 'không rõ',
      totalMemMb: Math.round(os.totalmem() / 1_048_576),
      busyPercent: summarize(this.busy),
      freeMemMbMin: this.freeMemMbMin,
    };
  }
}

export function osDescription(): string {
  return `${os.type()} ${os.release()} ${os.arch()}`;
}

/** Commit đang đo (`git rev-parse --short HEAD`), kèm "+dirty" khi cây làm việc có thay đổi; không có git → null. */
export function gitHead(cwd: string): string | null {
  try {
    const head = execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
      cwd,
      encoding: 'utf8',
      timeout: 5_000,
    }).trim();
    const dirty = execFileSync('git', ['--no-optional-locks', 'status', '--porcelain'], {
      cwd,
      encoding: 'utf8',
      timeout: 10_000,
    }).trim();
    return dirty === '' ? head : `${head}+dirty`;
  } catch {
    return null;
  }
}
