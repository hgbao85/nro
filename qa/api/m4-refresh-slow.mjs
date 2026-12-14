#!/usr/bin/env node
// QA – tái hiện tầng API rủi ro Code nêu: refresh mà phản hồi tới sau 15 s. Làm đúng như client (apps/client/src/net):
// `REQUEST_TIMEOUT_MS` = 15 000 huỷ request → lỗi NETWORK → nhánh 'transient' → thử lại sau `BACKGROUND_RETRY_BASE_MS`
// 5 000 bằng cookie CŨ (trình duyệt chưa nhận Set-Cookie mới). Server đã xoay token ở lần đầu → lần thử lại là dùng lại
// token đã xoay → D-43 thu hồi cả họ → người chơi bị đăng xuất.
// Cần: server :13000, `qa/tools/slow-proxy.mjs --listen 13002 --target 13000 --delay-ms <D>`.
//   node qa/api/m4-refresh-slow.mjs [--delay-ms 17000] [--out m4-refresh-slow.json]
import { writeFileSync } from 'node:fs';
import { api, sleep, uid } from '../lib/http.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const ORIGIN = opt('--origin', 'http://localhost:15173');
const DIRECT = api(opt('--api', 'http://127.0.0.1:13000'), { origin: ORIGIN });
const PROXY = opt('--proxy', 'http://127.0.0.1:13002');
const tv = (await DIRECT.get('/api/public/terms')).json?.version;
const u = { username: `qa_rf_${uid()}`, email: `qa-rf-${uid()}@dw.test`, password: 'Qa-pass-' + uid() + uid() };
await DIRECT.post('/api/auth/register', { ...u, acceptTerms: true, termsVersion: tv });
const login = await DIRECT.post('/api/auth/login', { login: u.username, password: u.password, rememberMe: true });
const rt0 = login.cookie; const at0 = login.json?.accessToken;
const out = { delayMs: Number(opt('--delay-ms', '17000')), steps: [] };
const step = (name, v) => { out.steps.push({ name, ...v }); console.log(`${name}: ${JSON.stringify(v)}`); };
step('đăng nhập', { status: login.status, cookie: !!rt0 });

// 1) refresh qua proxy chậm, huỷ ở 15 s như client
const ctl = new AbortController(); const t0 = Date.now();
const timer = setTimeout(() => ctl.abort(), 15_000);
let first;
try {
  const r = await fetch(PROXY + '/api/auth/refresh', { method: 'POST', headers: { cookie: `dw_rt=${rt0}`, origin: ORIGIN }, signal: ctl.signal });
  first = { status: r.status, ms: Date.now() - t0 };
} catch (e) { first = { aborted: e.name, ms: Date.now() - t0 }; }
clearTimeout(timer);
step('refresh lần 1 (qua proxy chậm, huỷ ở 15 s)', first);
if (first.status === 200) { // phản hồi tới trước 15 s: trình duyệt nhận Set-Cookie mới, client không thử lại
  out.reproduced = false;
  console.log('\nKHÔNG tái hiện: phản hồi tới trước hạn 15 s của client, không có lần thử lại');
  writeFileSync(opt('--out', 'm4-refresh-slow.json'), JSON.stringify(out, null, 2));
  process.exit(0);
}
// 2) thử lại sau 5 s bằng cookie cũ (client chưa nhận Set-Cookie)
await sleep(5_000);
const retry = await DIRECT.post('/api/auth/refresh', undefined, { cookie: rt0 });
step('refresh lần 2 (cookie cũ, sau 5 s)', { status: retry.status, code: retry.json?.error?.code ?? null, newCookie: !!retry.cookie });
// 3) hậu quả: access token cũ còn dùng được không; tiếp tục chờ phản hồi lần 1 tới proxy thì cũng đã bị bỏ
const me = await DIRECT.get('/api/characters', { token: at0 });
step('access token trước đó gọi API', { status: me.status, code: me.json?.error?.code ?? null });
out.reproduced = retry.status === 401;
console.log(out.reproduced ? `\nTÁI HIỆN: phản hồi refresh chậm ${out.delayMs} ms → lần thử lại bị coi là dùng lại token → mất phiên` : '\nKHÔNG tái hiện');
writeFileSync(opt('--out', 'm4-refresh-slow.json'), JSON.stringify(out, null, 2));
