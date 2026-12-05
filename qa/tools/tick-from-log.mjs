#!/usr/bin/env node
// QA – đọc log JSON (pino) của server, lấy các dòng msg "metrics" (ghi mỗi METRICS_LOG_INTERVAL_MS, D-19) và kiểm
// tần số tick 20 ± 1 Hz, p99 thời gian tick ≤ 25 ms (D-05). Không phụ thuộc chính xác tên trường: tìm trường số có tên
// giống tickHz / tickRate, và tickMs.p99 nếu có. Dòng log có thể có tiền tố của concurrently ("[server] [api] {...}").
// node qa/tools/tick-from-log.mjs <file log> [--min-samples 3]
import { readFileSync } from 'node:fs';

const [file, ...rest] = process.argv.slice(2);
const minSamples = Number(rest[rest.indexOf('--min-samples') + 1] ?? 3) || 3;
if (!file) { console.error('cần đường dẫn file log'); process.exit(2); }
const samples = [];
for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
  const i = line.indexOf('{');
  if (i < 0 || !line.includes('metrics')) continue;
  let o; try { o = JSON.parse(line.slice(i)); } catch { continue; }
  if (o.msg !== 'metrics') continue;
  const flat = { ...o, ...(o.metrics ?? {}) };
  const hzKey = Object.keys(flat).find((k) => /^tick(hz|rate|spersec|persec)$/i.test(k));
  samples.push({ hz: hzKey ? Number(flat[hzKey]) : NaN, p99: Number(flat.tickMs?.p99 ?? flat.tickP99Ms ?? NaN), time: o.time, key: hzKey });
}
const hz = samples.map((s) => s.hz).filter(Number.isFinite);
const p99 = samples.map((s) => s.p99).filter(Number.isFinite);
const okHz = hz.length >= minSamples && hz.every((v) => Math.abs(v - 20) <= 1);
const okP99 = p99.length === 0 || p99.every((v) => v <= 25);
console.log(`${samples.length} dòng metrics; trường tần số: ${samples[0]?.key ?? 'không tìm thấy'}`);
console.log(`tickHz: min ${Math.min(...hz)} max ${Math.max(...hz)} (${hz.length} mẫu) → ${okHz ? 'ĐẠT' : 'LỖI'} 20 ± 1 Hz`);
console.log(`tick p99: ${p99.length ? `max ${Math.max(...p99)} ms → ${okP99 ? 'ĐẠT' : 'LỖI'} ≤ 25 ms` : 'không có trường p99 trong log'}`);
process.exit(okHz && okP99 ? 0 : 1);
