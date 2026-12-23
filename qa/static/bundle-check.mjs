#!/usr/bin/env node
// QA – kiểm độc lập bundle production của client (NT1-40, NT1-46), không dùng tools/bundle-scan của dự án:
// tìm chuỗi `__DW_DEBUG__`, `dw-debug`, `sourceMappingURL`, file .map, và GIÁ TRỊ của các secret trong apps/server/.env
// (chỉ in tên biến khi khớp, không in giá trị). Bỏ qua apps/client/dist/e2e.
//   node qa/static/bundle-check.mjs [--repo .] [--out bundle-check.json]
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const repo = opt('--repo', '.'); const dist = join(repo, 'apps/client/dist');
const env = readFileSync(join(repo, 'apps/server/.env'), 'utf8');
const SECRETS = ['JWT_ACCESS_SECRET', 'REFRESH_TOKEN_SECRET', 'SEED_ADMIN_PASSWORD', 'SEED_BOT_PASSWORD']
  .map((k) => [k, (env.match(new RegExp(`^${k}=(.*)$`, 'm'))?.[1] ?? '').trim()]).filter(([, v]) => v.length >= 8);
const files = [];
const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) { if (relative(dist, p) !== 'e2e') walk(p); } else files.push(p); } };
walk(dist);
const findings = []; let bytes = 0;
for (const f of files) {
  const s = readFileSync(f, 'latin1'); bytes += s.length; const rel = relative(repo, f);
  if (f.endsWith('.map')) findings.push({ file: rel, what: 'file source map' });
  for (const needle of ['__DW_DEBUG__', 'dw-debug', 'sourceMappingURL']) if (s.includes(needle)) findings.push({ file: rel, what: needle });
  for (const [k, v] of SECRETS) if (s.includes(v)) findings.push({ file: rel, what: `giá trị của ${k}` });
}
const res = { files: files.length, bytes, secretsChecked: SECRETS.map(([k]) => k), findings };
console.log(JSON.stringify({ ...res, findings: findings.length ? findings : 'không có' }, null, 1));
writeFileSync(opt('--out', 'bundle-check.json'), JSON.stringify(res, null, 2));
process.exit(findings.length ? 1 : 0);
