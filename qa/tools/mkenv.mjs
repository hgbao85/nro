#!/usr/bin/env node
// QA – sinh apps/server/.env cho bản clone QA từ .env.example, đổi cổng sang stack `dwqa` và ghi đè thêm biến.
// Giữ nguyên mã hoá UTF-8 và LF của file mẫu (không dùng Get-Content/Set-Content của PowerShell 5.1).
//   node qa/tools/mkenv.mjs <repo> [KEY=VALUE ...]
// Mặc định: server 13000, client 15173, Postgres 15432, Redis 16379, SMTP 11025; SEED_*_PASSWORD giữ giá trị của .env
// cũ nếu có, không thì sinh ngẫu nhiên. Không in mật khẩu ra màn hình.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';

const [repo, ...pairs] = process.argv.slice(2);
if (!repo) { console.error('cần đường dẫn repo'); process.exit(2); }
const example = readFileSync(join(repo, 'apps/server/.env.example'), 'utf8');
const target = join(repo, 'apps/server/.env');
const old = existsSync(target) ? readFileSync(target, 'utf8') : '';
const oldVal = (k) => old.match(new RegExp(`^${k}=(.*)$`, 'm'))?.[1] ?? '';
const secret = () => 'Qa' + randomBytes(12).toString('base64url') + '9!';
const defaults = {
  PORT: '13000',
  CLIENT_PORT: '15173',
  CORS_ORIGINS: 'http://localhost:15173,http://127.0.0.1:15173',
  DATABASE_URL: 'postgresql://dw:dw_dev_password@127.0.0.1:15432/dragonworld?schema=public&connection_limit=10',
  DATABASE_URL_TEST: 'postgresql://dw:dw_dev_password@127.0.0.1:15432/dragonworld_test?schema=public&connection_limit=10',
  REDIS_URL: 'redis://localhost:16379/0',
  SMTP_PORT: '11025',
  PUBLIC_APP_URL: 'http://localhost:15173',
  SEED_ADMIN_PASSWORD: oldVal('SEED_ADMIN_PASSWORD') || secret(),
  SEED_BOT_PASSWORD: oldVal('SEED_BOT_PASSWORD') || secret(),
};
const over = Object.fromEntries(pairs.map((p) => { const i = p.indexOf('='); return [p.slice(0, i), p.slice(i + 1)]; }));
const want = { ...defaults, ...over };
const seen = new Set();
let out = example.replace(/^([A-Z0-9_]+)=(.*)$/gm, (line, k) => { if (!(k in want)) return line; seen.add(k); return `${k}=${want[k]}`; });
const extra = Object.keys(want).filter((k) => !seen.has(k));
if (extra.length) out += (out.endsWith('\n') ? '' : '\n') + extra.map((k) => `${k}=${want[k]}`).join('\n') + '\n';
writeFileSync(target, out.replace(/\r\n/g, '\n'));
const shown = Object.fromEntries(Object.entries(want).map(([k, v]) => [k, /PASSWORD|SECRET/.test(k) ? '***' : v]));
console.log(`ghi ${target}:`, JSON.stringify({ ...shown, extra }));
