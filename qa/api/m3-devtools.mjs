#!/usr/bin/env node
// QA – công cụ dev (D-16, D-19, P1-24): /api/dev/* chỉ tồn tại khi NODE_ENV=development VÀ DEV_TOOLS=true.
// Chạy 3 lần với 3 cấu hình server (smoke M3 mục 3):
//   --expect on   : NODE_ENV=development, DEV_TOOLS=true  → 200, quyền chủ/ADMIN, metrics đủ trường
//   --expect off  : thiếu một trong hai cờ (DEV_TOOLS=false, hoặc NODE_ENV=production) → 404 NOT_FOUND như route lạ
// node qa/api/m3-devtools.mjs --expect on|off [--base http://127.0.0.1:13000] [--origin http://localhost:15173] [--label ...]
//   [--metrics m5|now]  (mặc định m5: GET /api/dev/metrics là P1-35 mốc M5, trước đó phải 404; từ M5 dùng --metrics now)
import { writeFileSync } from 'node:fs';
import { api, uid } from '../lib/http.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const EXPECT = opt('--expect', 'on');
const LABEL = opt('--label', EXPECT);
const A = api(opt('--base', 'http://127.0.0.1:13000'), { origin: opt('--origin', 'http://localhost:15173') });
const results = [];
const check = (id, name, ok, detail = '') => { results.push({ id, name: `${LABEL}: ${name}`, ok: Boolean(ok), detail }); console.log(`${ok ? 'ĐẠT ' : 'LỖI '} [${id}] ${LABEL}: ${name} — ${detail}`); };
const code = (r) => r.json?.error?.code ?? r.status;

const tv = (await A.get('/api/public/terms')).json?.version;
async function player() {
  const u = { username: `qa_dv_${uid()}`, email: `qa-dv-${uid()}@dw.test`, password: 'Qa-pass-' + uid() + uid() };
  const token = (await A.post('/api/auth/register', { ...u, acceptTerms: true, termsVersion: tv })).json?.accessToken;
  const c = await A.post('/api/characters', { name: 'QA' + uid(), race: 'SPIRIT', appearance: { gender: 'FEMALE', hairStyle: 1, hairColor: 1, outfitColor: 1 } }, { token });
  return { token, id: (c.json?.character ?? c.json)?.id };
}
const a = await player(); const b = await player();
const set = await A.post(`/api/dev/characters/${a.id}/stats`, { hp: 50 }, { token: a.token });
const metrics = await A.get('/api/dev/metrics', { token: a.token });
const lost = await A.get('/api/nope-' + uid());
if (EXPECT === 'off') {
  check('HUD-02', 'POST /api/dev/characters/:id/stats → 404 NOT_FOUND giống route lạ', set.status === 404 && code(set) === 'NOT_FOUND' && set.text === lost.text.replace(/nope-[a-z0-9]+/, ''), `${set.status} ${code(set)}`);
  check('NET-09', 'GET /api/dev/metrics → 404', metrics.status === 404, `${metrics.status} ${code(metrics)}`);
} else {
  check('HUD-02', 'chủ nhân vật đổi hp → 200 {stats}', set.status === 200 && set.json?.stats?.hp === 50, `${set.status} ${JSON.stringify(set.json).slice(0, 120)}`);
  const other = await A.post(`/api/dev/characters/${a.id}/stats`, { hp: 1 }, { token: b.token });
  check('HUD-02', 'tài khoản khác → 404 CHARACTER_NOT_FOUND', other.status === 404 && code(other) === 'CHARACTER_NOT_FOUND', `${other.status} ${code(other)}`);
  const noAuth = await A.post(`/api/dev/characters/${a.id}/stats`, { hp: 1 });
  check('HUD-02', 'không Bearer → 401', noAuth.status === 401, `${noAuth.status} ${code(noAuth)}`);
  for (const [n, body] of [['body rỗng', {}], ['hp âm', { hp: -1 }], ['exp không phải chuỗi số', { exp: 12 }], ['thừa level', { hp: 1, level: 99 }]]) {
    const r = await A.post(`/api/dev/characters/${a.id}/stats`, body, { token: a.token });
    check('HUD-02', `${n} → 400 VALIDATION_FAILED`, r.status === 400 && code(r) === 'VALIDATION_FAILED', `${r.status} ${code(r)}`);
  }
  const m = metrics.json ?? {};
  const fields = ['sampledAt', 'tickHz', 'tickMs', 'sockets', 'rooms', 'entitiesByRoom', 'bytesSent'];
  if (opt('--metrics', 'm5') === 'm5') {
    // GET /api/dev/metrics là P1-35, mốc M5 (ROADMAP bảng nhiệm vụ; A-207). Trước M5 chỉ kiểm: không lộ gì (404), tick đo từ log.
    check('NET-09', 'GET /api/dev/metrics chưa có trước M5 (P1-35, A-207) → 404', metrics.status === 404, `${metrics.status} ${code(metrics)}`);
  } else {
    check('NET-09', 'GET /api/dev/metrics đủ trường DevMetricsResponse', metrics.status === 200 && fields.every((f) => f in m) && ['p50', 'p95', 'p99'].every((k) => k in (m.tickMs ?? {})), `${metrics.status} keys=${Object.keys(m).join(',')}`);
    check('MP-18', 'metrics tickHz 20 ± 1', Math.abs((m.tickHz ?? 0) - 20) <= 1, `tickHz=${m.tickHz} p99=${m.tickMs?.p99}`);
  }
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} đạt`);
if (opt('--out', null)) writeFileSync(opt('--out'), JSON.stringify(results, null, 2));
process.exit(failed ? 1 : 0);
