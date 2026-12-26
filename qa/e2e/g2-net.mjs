#!/usr/bin/env node
// QA – hồi quy phần nối lại sau D-55 bằng client thật (Playwright Chromium), điều khiển bởi qa/tools/g2-net.ps1 qua file
// trạng thái. Hai chế độ:
//  - watch (TC-P1-NET-01, NET-08): A (localhost) và B (127.0.0.1) vào game, ghi `ready`; script ngoài tắt/bật server.
//    Ghi mốc mọi WebSocket mở, chuỗi trạng thái `connection`, `kicked`, lúc vào lại, `resumed`, lệch vị trí so với trước
//    khi mất, có thấy nhau sau khi vào lại không, và số lần thử trong từng cửa sổ 60 s.
//  - internal (NET-08, A-386): vào màn Chọn nhân vật, ghi `ready-internal`, chờ file `go` (script ngoài đã dừng Redis), bấm
//    "Vào game" rồi đo tới lúc hiện `game-error`, đếm lần thử.
//   node qa/e2e/g2-net.mjs --mode watch|internal --state <file> [--client http://localhost:15173] [--timeout-s 180]
import { existsSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { api, sleep, uid } from '../lib/http.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const MODE = opt('--mode', 'watch'); const STATE = opt('--state', 'g2-net-state.json');
const HOST1 = opt('--client', 'http://localhost:15173'); const HOST2 = HOST1.replace('localhost', '127.0.0.1');
const TIMEOUT = Number(opt('--timeout-s', '180')) * 1000;
const A = api(opt('--api', 'http://127.0.0.1:13000'), { origin: HOST1 });
const put = (o) => writeFileSync(STATE, JSON.stringify(o, null, 1));
const tv = (await A.get('/api/public/terms')).json?.version;
async function account() {
  const u = { username: `qa_net_${uid()}`, email: `qa-net-${uid()}@dw.test`, password: 'Qa-pass-' + uid() + uid() };
  const token = (await A.post('/api/auth/register', { ...u, acceptTerms: true, termsVersion: tv })).json?.accessToken;
  const name = 'QN' + uid().slice(0, 8);
  const c = await A.post('/api/characters', { name, race: 'HUMAN', appearance: { gender: 'MALE', hairStyle: 0, hairColor: 0, outfitColor: 0 } }, { token });
  if (!(c.json?.character ?? c.json)?.id) throw new Error('tạo nhân vật lỗi ' + c.status);
  return { ...u, name };
}
async function open(browser, host, u, play = true) {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const ws = []; page.on('websocket', (w) => { if (w.url().includes('/socket.io/')) ws.push(Date.now()); }); // không đếm WebSocket HMR của Vite
  await page.goto(host + '/'); await page.getByTestId('login-username').waitFor({ timeout: 60_000 });
  await page.getByTestId('login-username').fill(u.username); await page.getByTestId('login-password').fill(u.password);
  await page.getByTestId('login-submit').click();
  await page.getByTestId('char-play').waitFor({ timeout: 20_000 }).catch(async (e) => { throw new Error('không vào được màn Chọn nhân vật: ' + (await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 300))) + ' | ' + e.message.split('\n')[0]); });
  if (play) { await page.getByTestId('char-play').click(); await page.waitForFunction(() => window.__DW_DEBUG__?.connection === 'active', null, { timeout: 60_000 }); }
  return { page, ws, u };
}
const sampler = () => { window.__qaNet = []; let last = ''; window.__qaNetT = setInterval(() => {
  const d = window.__DW_DEBUG__; const kicked = document.querySelector('[data-testid="kicked-dialog"]') ? 'kicked' : '';
  const err = document.querySelector('[data-testid="game-error"]') ? 'game-error' : '';
  const k = `${d?.connection}|${d?.session?.welcomes}|${d?.session?.resumed}|${kicked}|${err}`;
  if (k !== last) { last = k; window.__qaNet.push({ t: Date.now(), connection: d?.connection ?? null, welcomes: d?.session?.welcomes ?? null, resumed: d?.session?.resumed ?? null, kicked, err }); } }, 20); };
const windows60 = (ts) => { let max = 0; for (const t of ts) max = Math.max(max, ts.filter((x) => x >= t && x < t + 60_000).length); return max; };

const browser = await chromium.launch();
try {
  if (MODE === 'watch') {
    const [ua, ub] = [await account(), await account()];
    const pa = await open(browser, HOST1, ua); const pb = await open(browser, HOST2, ub);
    await sleep(1500);
    const pages = [{ label: 'A', ...pa }, { label: 'B', ...pb }];
    for (const p of pages) { p.pos = await p.page.evaluate(() => window.__DW_DEBUG__.self.server); p.w0 = await p.page.evaluate(() => window.__DW_DEBUG__.session.welcomes); p.ws0 = p.ws.length; await p.page.evaluate(sampler); }
    put({ ready: true, at: Date.now(), names: [ua.name, ub.name] });
    const t0 = Date.now();
    const done = async (p) => p.page.evaluate((w0) => { const d = window.__DW_DEBUG__; return d?.connection === 'active' && (d?.session?.welcomes ?? 0) > w0; }, p.w0).catch(() => false);
    while (Date.now() - t0 < TIMEOUT && !((await done(pages[0])) && (await done(pages[1])))) await sleep(200);
    await sleep(2000);
    const out = { mode: 'watch', pages: {} };
    for (const p of pages) {
      const tl = await p.page.evaluate(() => { clearInterval(window.__qaNetT); return window.__qaNet; });
      const lost = tl.find((x) => x.connection !== 'active');
      const back = tl.findLast((x) => x.connection === 'active');
      const pos = await p.page.evaluate(() => window.__DW_DEBUG__?.self?.server ?? null);
      const other = p.label === 'A' ? ub.name : ua.name;
      const sees = await p.page.evaluate((n) => (window.__DW_DEBUG__?.entities ?? []).some((e) => e.name === n), other);
      const attempts = p.ws.slice(p.ws0);
      out.pages[p.label] = { lostAt: lost?.t ?? null, backAt: back?.t ?? null, reconnectMs: lost && back ? back.t - lost.t : null, resumed: back?.resumed ?? null,
        kicked: tl.some((x) => x.kicked), gameError: tl.some((x) => x.err), offsetPx: pos ? Math.round(Math.hypot(pos.x - p.pos.x, pos.y - p.pos.y)) : null,
        seesOther: sees, attempts: attempts.length, attemptsMsAfterLost: lost ? attempts.map((t) => t - lost.t) : attempts, maxAttemptsIn60s: windows60(attempts),
        states: tl.map((x) => `${lost ? x.t - lost.t : x.t}:${x.connection}${x.kicked ? '/kicked' : ''}${x.err ? '/game-error' : ''}`) };
      const o = out.pages[p.label];
      console.log(`${p.label}: mất lúc ${o.lostAt ? new Date(o.lostAt).toISOString() : '—'}, vào lại sau ${o.reconnectMs} ms, resumed=${o.resumed}, kicked-dialog=${o.kicked}, lệch ${o.offsetPx} px, thấy người kia=${o.seesOther}, ${o.attempts} lần mở WebSocket (tối đa ${o.maxAttemptsIn60s}/60 s) lúc ${JSON.stringify(o.attemptsMsAfterLost)}`);
    }
    put({ ready: true, finished: true, ...out });
  } else {
    const u = await account(); const p = await open(browser, HOST1, u, false);
    put({ readyInternal: true, at: Date.now() });
    const t1 = Date.now(); while (!existsSync(STATE + '.go') && Date.now() - t1 < 120_000) await sleep(100);
    const ws0 = p.ws.length; await p.page.evaluate(sampler);
    const t0 = Date.now(); await p.page.getByTestId('char-play').click();
    const ok = await p.page.getByTestId('game-error').waitFor({ timeout: 60_000 }).then(() => true).catch(() => false);
    const tErr = Date.now();
    const msg = ok ? await p.page.getByTestId('game-error-message').textContent().catch(() => null) : null;
    const tl = await p.page.evaluate(() => { clearInterval(window.__qaNetT); return window.__qaNet; });
    await p.page.screenshot({ path: STATE.replace(/\.json$/, '') + '-game-error.png' });
    const attempts = p.ws.slice(ws0).map((t) => t - t0);
    const out = { mode: 'internal', gameError: ok, msFromClick: ok ? tErr - t0 : null, message: msg, attempts: attempts.length, attemptsMsAfterClick: attempts, states: tl.map((x) => `${x.t - t0}:${x.connection}${x.err ? '/game-error' : ''}`) };
    console.log(`INTERNAL: game-error=${ok} sau ${out.msFromClick} ms từ lúc bấm Vào game; "${msg}"; ${attempts.length} lần mở WebSocket lúc ${JSON.stringify(attempts)}`);
    put({ readyInternal: true, finished: true, ...out });
  }
} finally { await browser.close(); }
