#!/usr/bin/env node
// QA – lọc log JSON (pino) của server: dòng mức warn trở lên hoặc request chậm hơn --slow-ms, trong khoảng thời gian.
//   node qa/tools/log-scan.mjs <file log> [--from <epoch ms>] [--to <epoch ms>] [--slow-ms 2000] [--grep <regex>]
import { readFileSync } from 'node:fs';

const [file, ...rest] = process.argv.slice(2);
const opt = (n, d) => { const i = rest.indexOf(n); return i >= 0 && rest[i + 1] ? rest[i + 1] : d; };
const from = Number(opt('--from', '0')); const to = Number(opt('--to', String(Number.MAX_SAFE_INTEGER)));
const slow = Number(opt('--slow-ms', '2000')); const re = opt('--grep', null) ? new RegExp(opt('--grep')) : null;
for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
  const i = line.indexOf('{'); if (i < 0) continue;
  let o; try { o = JSON.parse(line.slice(i)); } catch { continue; }
  if (o.time < from || o.time > to) continue;
  if (!(o.level >= 40 || (o.ms ?? 0) >= slow || (re && re.test(line)))) continue;
  const t = new Date(o.time).toISOString().slice(11, 23);
  const extra = Object.entries(o).filter(([k]) => !['level', 'time', 'service', 'instance', 'version', 'msg', 'req', 'res', 'reqId', 'context'].includes(k))
    .map(([k, v]) => `${k}=${String(typeof v === 'object' ? JSON.stringify(v) : v).replace(/\s+/g, ' ').slice(0, 160)}`).join(' ');
  console.log(`${t} L${o.level} ${o.msg} ${extra}`.slice(0, 600));
}
