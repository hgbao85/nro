// Tóm tắt tiếng Việt in ra console cuối lượt tải (không có mật khẩu hay token): số đo chính, từng tiêu chí, các kiểm
// trượt và đường dẫn file JSON.
import { KB } from './stats';
import type { Check, LoadReport } from './report';

const STATUS_TEXT = {
  pass: 'ĐẠT',
  fail: 'KHÔNG ĐẠT',
  incomplete: 'CHƯA ĐỦ SỐ ĐO',
  'not-applicable': 'không áp dụng',
} as const;

function fmt(v: number | null | undefined, digits = 1): string {
  if (v === null || v === undefined) return '—';
  return Number.isInteger(v) ? String(v) : v.toFixed(digits);
}

function checkLine(c: Check): string {
  const mark = c.pass === null ? '?' : c.pass ? 'ok' : 'TRƯỢT';
  const value = typeof c.value === 'number' ? fmt(c.value, 2) : (c.value ?? '—');
  return `    [${mark}] ${c.label}: ${value} (ngưỡng ${c.limit})${c.gate ? '' : ' — tham khảo'}`;
}

export function summaryLines(report: LoadReport, file: string): string[] {
  const lines: string[] = ['', '===== Kết quả lượt tải ====='];
  const a = report.args;
  lines.push(
    `Lệnh: --count ${a.count} --map ${a.map} --duration ${a.durationSec} --spread ${a.spreadPx} --observer ${a.observer}`,
  );
  if (report.machine.busyPercent.mean !== null) {
    lines.push(`Máy: ${report.machine.cpuCount} luồng, CPU bận trung bình ${fmt(report.machine.busyPercent.mean)} %`);
  }
  const w = report.server?.whole ?? null;
  if (w !== null) {
    lines.push(
      `Server: tick ${fmt(w.tickHz, 2)} Hz (cửa sổ 10 s: ${fmt(report.server?.tickHzWindows.min, 2)}–` +
        `${fmt(report.server?.tickHzWindows.max, 2)}), tick chậm ${w.slow}/${w.ran}, xuống ` +
        `${fmt(w.bytesSentPerClientPerSec / KB, 2)} KB/s, lên ${fmt(w.bytesRecvPerClientPerSec / KB, 2)} KB/s mỗi client`,
    );
  }
  const b = report.bots;
  if (b !== null) {
    lines.push(
      `Bot: ${b.entered}/${b.count} vào thế giới, xuống lớn nhất ${fmt((b.downPerSec.max ?? 0) / KB, 2)} KB/s, ` +
        `sự cố ${b.incidents.length}`,
    );
  }
  const o = report.observer;
  if (o !== null) {
    lines.push(
      `Quan sát (${o.profile}, ${o.renderer}): FPS min ${fmt(o.fps.min)}, p05 ${fmt(o.fps.p05)}, ` +
        `trung bình ${fmt(o.fps.mean)}; trong khung hình trung vị ${fmt(o.inView.p50)}`,
    );
  }
  if (report.aborted !== null) {
    lines.push(`DỪNG ở bước ${report.aborted.phase} (mã ${report.aborted.exitCode}): ${report.aborted.reason}`);
  }
  const v = report.verdict;
  if (v !== null) {
    for (const [id, c] of Object.entries(v.criteria)) {
      const note =
        c.status === 'not-applicable' ? '' : c.matchesAcceptanceCommand ? '' : ' (tham số khác lệnh nghiệm thu)';
      lines.push(`${id}: ${STATUS_TEXT[c.status]}${note}`);
      for (const check of v.checks.filter((x) => x.criterion === id)) lines.push(checkLine(check));
    }
    lines.push('Tham khảo:');
    for (const check of v.checks.filter((x) => x.criterion === 'info')) lines.push(checkLine(check));
  }
  lines.push(`File JSON: ${file}`);
  return lines;
}
