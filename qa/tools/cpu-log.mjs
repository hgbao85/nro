#!/usr/bin/env node
// QA – ghi % CPU bận của cả máy (os.cpus, chạy được trên Windows) mỗi --every giây vào file CSV cho tới khi bị dừng
// hoặc hết --max giây. Dùng để đính kèm mức tải máy vào kết quả test có ngưỡng thời gian.
//   node qa/tools/cpu-log.mjs <file.csv> [--every 2] [--max 3600]
//   node qa/tools/cpu-log.mjs --summary <file.csv> [--from <ISO>] [--to <ISO>]
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
if (args[0] === '--summary') {
  const from = opt('--from', null); const to = opt('--to', null);
  const rows = readFileSync(args[1], 'utf8').trim().split('\n').slice(1).map((l) => l.split(',')).filter(([t]) => (!from || t >= from) && (!to || t <= to));
  const v = rows.map((r) => Number(r[1])).sort((a, b) => a - b);
  const q = (p) => v[Math.min(v.length - 1, Math.floor(p * v.length))];
  console.log(JSON.stringify({ samples: v.length, avg: v.length ? Math.round(v.reduce((s, x) => s + x, 0) / v.length) : null, p50: q(0.5), p90: q(0.9), max: v.at(-1), over90pct: v.length ? Math.round((100 * v.filter((x) => x >= 90).length) / v.length) : null }));
  process.exit(0);
}
const file = args[0]; const every = Number(opt('--every', '2')) * 1000; const max = Number(opt('--max', '3600')) * 1000;
writeFileSync(file, 'time,busy_pct\n');
const snap = () => os.cpus().map((c) => ({ ...c.times }));
let prev = snap(); const t0 = Date.now();
const iv = setInterval(() => {
  const cur = snap(); let idle = 0; let total = 0;
  cur.forEach((t, i) => { const p = prev[i]; total += Object.keys(t).reduce((s, k) => s + (t[k] - p[k]), 0); idle += t.idle - p.idle; });
  prev = cur;
  appendFileSync(file, `${new Date().toISOString()},${total ? Math.round(100 * (1 - idle / total)) : 0}\n`);
  if (Date.now() - t0 > max) { clearInterval(iv); process.exit(0); }
}, every);
