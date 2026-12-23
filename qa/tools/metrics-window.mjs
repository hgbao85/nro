#!/usr/bin/env node
// QA – tổng hợp dòng log `metrics` (pino JSON, có thể kèm tiền tố của concurrently) trong một khoảng thời gian:
// tickHz, tickMs p50/p95/p99 (trung vị và lớn nhất qua các cửa sổ 10 s), tổng tick chậm/vượt/bỏ, socket, entity.
//   node qa/tools/metrics-window.mjs <log> --from <ISO> --to <ISO> [--label NT1-38]
import { readFileSync } from 'node:fs';

const [file, ...rest] = process.argv.slice(2);
const opt = (n, d) => { const i = rest.indexOf(n); return i >= 0 && rest[i + 1] ? rest[i + 1] : d; };
const from = Date.parse(opt('--from', '1970-01-01T00:00:00Z')); const to = Date.parse(opt('--to', '2999-01-01T00:00:00Z'));
const rows = [];
for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
  const i = line.indexOf('{"level"'); if (i < 0 || !line.includes('"metrics"')) continue;
  let o; try { o = JSON.parse(line.slice(i)); } catch { continue; }
  if (o.msg !== 'metrics' || o.time < from || o.time > to) continue;
  rows.push(o);
}
const q = (arr, p) => { const s = [...arr].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : null; };
const col = (f) => rows.map(f).filter((x) => Number.isFinite(x));
const sum = (f) => col(f).reduce((a, b) => a + b, 0);
const p50 = col((r) => r.tickMs?.p50), p95 = col((r) => r.tickMs?.p95), p99 = col((r) => r.tickMs?.p99), hz = col((r) => r.tickHz);
const res = {
  label: opt('--label', ''), windows: rows.length,
  tickHz: { min: Math.min(...hz), max: Math.max(...hz) },
  tickMs: { p50: { median: q(p50, 0.5), max: Math.max(...p50) }, p95: { median: q(p95, 0.5), max: Math.max(...p95) }, p99: { median: q(p99, 0.5), max: Math.max(...p99) } },
  ticks: { ran: sum((r) => r.ticks?.ran), skipped: sum((r) => r.ticks?.skipped), slow: sum((r) => r.ticks?.slow), overrun: sum((r) => r.ticks?.overrun) },
  sockets: { max: Math.max(...col((r) => r.sockets)) },
  last: rows.at(-1) ? Object.fromEntries(Object.entries(rows.at(-1)).filter(([k]) => /bytes|input|snapshot/i.test(k))) : null,
};
console.log(JSON.stringify(res, null, 1));
