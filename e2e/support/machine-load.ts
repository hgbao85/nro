// Ghi chú tải máy kèm số đo thời gian (T4): ngưỡng thời gian (≤ 500 ms, ≤ 2 s…) đo bằng đồng hồ trong trang hoặc
// thời điểm frame, nhưng máy dev chạy nhiều việc cùng lúc nên mỗi số đo được đính kèm mức bận CPU trong lúc đo.
// `os.loadavg()` luôn trả 0 trên Windows, nên tính % bận từ chênh lệch `os.cpus()[].times`.
import * as os from 'node:os';
import type { TestInfo } from '@playwright/test';

export interface LoadProbe {
  /** Kết thúc cửa sổ đo; trả ghi chú tiếng Việt và số liệu thô. */
  stop(): MachineLoad;
}

export interface MachineLoad {
  cpuCount: number;
  busyPercent: number;
  windowMs: number;
  freeMemMb: number;
  note: string;
}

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

export function startLoadProbe(): LoadProbe {
  const start = cpuTotals();
  const startedAt = Date.now();
  return {
    stop(): MachineLoad {
      const end = cpuTotals();
      const total = end.total - start.total;
      const busy = total > 0 ? 1 - (end.idle - start.idle) / total : 0;
      const busyPercent = Math.round(busy * 1000) / 10;
      const windowMs = Date.now() - startedAt;
      const cpuCount = os.cpus().length;
      const freeMemMb = Math.round(os.freemem() / 1_048_576);
      const note =
        `Máy đo: ${cpuCount} luồng CPU, bận trung bình ${busyPercent}% trong ${Math.round(windowMs / 100) / 10} s ` +
        `đo, RAM trống ${freeMemMb} MB (Playwright, server e2e, client và các việc khác của máy chạy cùng lúc).`;
      return { cpuCount, busyPercent, windowMs, freeMemMb, note };
    },
  };
}

/** Đính kèm `value` dạng JSON vào báo cáo Playwright (mở được trong HTML report). */
export async function attachJson(testInfo: TestInfo, name: string, value: unknown): Promise<void> {
  await testInfo.attach(name, { body: JSON.stringify(value, null, 2), contentType: 'application/json' });
}

/** Trung vị (mảng không rỗng). */
export function median(values: readonly number[]): number {
  if (values.length === 0) throw new Error('median: mảng rỗng');
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const hi = sorted[mid] ?? 0;
  return sorted.length % 2 === 1 ? hi : ((sorted[mid - 1] ?? 0) + hi) / 2;
}
