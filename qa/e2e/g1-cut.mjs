#!/usr/bin/env node
// QA – D-55: cắt mạng N ms giữa lúc chơi (qua qa/tools/cut-proxy.mjs) rồi đo client thật nối lại sau bao lâu, có resume
// trong grace 10 s (D-26) không. Client Vite trỏ qua proxy; tài khoản tạo thẳng ở server.
//   node qa/e2e/g1-cut.mjs --client http://localhost:15174 --api http://127.0.0.1:13000 --proxy http://127.0.0.1:13002 [--cut-ms 5000] [--reps 5]
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { api, sleep, uid } from '../lib/http.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const CLIENT = opt('--client', 'http://localhost:15174'); const PROXY = opt('--proxy', 'http://127.0.0.1:13002');
const CUT = Number(opt('--cut-ms', '5000')); const REPS = Number(opt('--reps', '5'));
const A = api(opt('--api', 'http://127.0.0.1:13000'), { origin: CLIENT });
const tv = (await A.get('/api/public/terms')).json?.version;
const u = { username: `qa_cut_${uid()}`, email: `qa-cut-${uid()}@dw.test`, password: 'Qa-pass-' + uid() + uid() };
const token = (await A.post('/api/auth/register', { ...u, acceptTerms: true, termsVersion: tv })).json?.accessToken;
await A.post('/api/characters', { name: 'QA' + uid(), race: 'HUMAN', appearance: { gender: 'MALE', hairStyle: 0, hairColor: 0, outfitColor: 0 } }, { token });
const browser = await chromium.launch();
const runs = [];
try {
  const page = await (await browser.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
  const ws = []; page.on('websocket', (w) => ws.push(Date.now()));
  await page.goto(CLIENT + '/'); await page.getByTestId('login-username').waitFor({ timeout: 60_000 });
  await page.getByTestId('login-username').fill(u.username); await page.getByTestId('login-password').fill(u.password);
  await page.getByTestId('login-submit').click();
  await page.getByTestId('char-play').waitFor({ timeout: 30_000 }); await page.getByTestId('char-play').click();
  await page.waitForFunction(() => window.__DW_DEBUG__?.connection === 'active', null, { timeout: 60_000 });
  for (let r = 1; r <= REPS; r++) {
    await sleep(4000);
    await page.evaluate(() => { window.__qaCut = []; let last = ''; window.__qaCutT = setInterval(() => { const d = window.__DW_DEBUG__; const k = `${d?.connection}|${d?.session?.welcomes}|${d?.session?.resumed}`; if (k !== last) { last = k; window.__qaCut.push({ t: Date.now(), connection: d?.connection, welcomes: d?.session?.welcomes, resumed: d?.session?.resumed }); } }, 10); });
    const w0 = (await page.evaluate(() => window.__DW_DEBUG__?.session?.welcomes)) ?? 0; const wsBefore = ws.length;
    const cut = await (await fetch(`${PROXY}/__qa/cut?ms=${CUT}`)).json();
    const ok = await page.waitForFunction((w) => window.__DW_DEBUG__?.connection === 'active' && (window.__DW_DEBUG__?.session?.welcomes ?? 0) > w, w0, { timeout: 60_000, polling: 10 }).then(() => true).catch(() => false);
    const tl = await page.evaluate(() => { clearInterval(window.__qaCutT); return window.__qaCut; });
    const back = tl.findLast((x) => x.connection === 'active');
    const lost = tl.find((x) => x.connection !== 'active');
    const res = { rep: r, cutMs: CUT, ok, lostAfterCutMs: lost ? lost.t - cut.at : null, activeAfterCutMs: back ? back.t - cut.at : null, activeAfterCutEndMs: back ? back.t - cut.at - CUT : null, resumed: back?.resumed ?? null, wsOpened: ws.length - wsBefore, wsAttemptsMsAfterCut: ws.slice(wsBefore).map((t) => t - cut.at), states: tl.map((x) => `${x.t - cut.at}:${x.connection}${x.resumed === null ? '' : x.resumed ? '/resumed' : '/new'}`) };
    runs.push(res);
    res.graceMarginMs = res.activeAfterCutMs === null ? null : 10_000 - res.activeAfterCutMs; // server thấy mất kết nối ngay lúc cắt
    console.log(`lượt ${r}: nối lại ${ok ? 'được' : 'KHÔNG'} sau ${res.activeAfterCutMs} ms từ lúc cắt (${res.activeAfterCutEndMs} ms sau khi hết cắt, biên grace ${res.graceMarginMs} ms), resumed=${res.resumed}, websocket mở ${res.wsOpened} lần lúc ${JSON.stringify(res.wsAttemptsMsAfterCut)} ms; ${res.states.join(' → ')}`);
    if (!ok) break;
  }
} finally { await browser.close(); }
const act = runs.map((x) => x.activeAfterCutMs).filter((x) => x !== null);
console.log(`TỔNG cắt ${CUT} ms: ${runs.length} lượt, resumed ${runs.filter((x) => x.resumed === true).length}/${runs.length}, vào lại ${Math.min(...act)}–${Math.max(...act)} ms, biên grace nhỏ nhất ${10_000 - Math.max(...act)} ms`);
writeFileSync(opt('--out', 'g1-cut.json'), JSON.stringify(runs, null, 2));
