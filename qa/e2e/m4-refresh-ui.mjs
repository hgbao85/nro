#!/usr/bin/env node
// QA – tái hiện bằng client thật rủi ro refresh chậm: client Vite đi qua qa/tools/slow-proxy.mjs (giữ phản hồi refresh có
// cookie), server ACCESS_TOKEN_TTL_SEC ngắn để client tự refresh chủ động khi đang trong game. Theo dõi tới 150 s:
// request refresh (trạng thái/huỷ), màn hình cuối (game, đăng nhập, kicked-dialog), ảnh chụp.
//   node qa/e2e/m4-refresh-ui.mjs --client http://localhost:15174 --api http://127.0.0.1:13000 --shots <thư mục>
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { api, sleep, uid } from '../lib/http.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const CLIENT = opt('--client', 'http://localhost:15174');
const A = api(opt('--api', 'http://127.0.0.1:13000'), { origin: CLIENT });
const SHOTS = opt('--shots', 'm4-refresh-ui'); mkdirSync(SHOTS, { recursive: true });
const tv = (await A.get('/api/public/terms')).json?.version;
const u = { username: `qa_rfu_${uid()}`, email: `qa-rfu-${uid()}@dw.test`, password: 'Qa-pass-' + uid() + uid() };
const token = (await A.post('/api/auth/register', { ...u, acceptTerms: true, termsVersion: tv })).json?.accessToken;
await A.post('/api/characters', { name: 'QA' + uid(), race: 'HUMAN', appearance: { gender: 'MALE', hairStyle: 0, hairColor: 0, outfitColor: 0 } }, { token });
const browser = await chromium.launch();
const t0 = Date.now(); const ev = []; const at = () => ((Date.now() - t0) / 1000).toFixed(1);
try {
  const page = await (await browser.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
  page.on('request', (r) => { if (r.url().includes('/api/auth/')) ev.push(`${at()}s → ${r.method()} ${new URL(r.url()).pathname}`); });
  page.on('response', (r) => { if (r.url().includes('/api/auth/')) ev.push(`${at()}s ← ${r.status()} ${new URL(r.url()).pathname}`); });
  page.on('requestfailed', (r) => { if (r.url().includes('/api/auth/')) ev.push(`${at()}s ✗ ${new URL(r.url()).pathname} ${r.failure()?.errorText}`); });
  await page.goto(CLIENT + '/'); await page.getByTestId('login-username').waitFor({ timeout: 60_000 });
  await page.getByTestId('login-username').fill(u.username); await page.getByTestId('login-password').fill(u.password);
  await page.getByTestId('login-remember').click().catch(() => {});
  await page.getByTestId('login-submit').click();
  await page.getByTestId('char-play').waitFor({ timeout: 30_000 }); await page.getByTestId('char-play').click();
  await page.waitForFunction(() => window.__DW_DEBUG__?.connection === 'active', null, { timeout: 60_000 });
  ev.push(`${at()}s vào game`);
  let state = 'game';
  for (let i = 0; i < Number(opt('--watch-s', '150')) && state === 'game'; i++) {
    await sleep(1000);
    state = await page.evaluate(() => (document.querySelector('[data-testid="login-username"]') ? 'login'
      : document.querySelector('[data-testid="kicked-dialog"]') ? 'kicked: ' + (document.querySelector('[data-testid="kicked-dialog-message"]')?.textContent ?? '')
        : document.querySelector('[data-testid="game-error"]') ? 'game-error' : 'game'));
  }
  ev.push(`${at()}s trạng thái cuối: ${state}`);
  const text = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 400));
  ev.push(`chữ trên màn: ${text}`);
  ev.push(`"Phiên đăng nhập đã kết thúc": ${text.includes('Phiên đăng nhập đã kết thúc')}; "Máy chủ đang gặp sự cố": ${text.includes('Máy chủ đang gặp sự cố')}`);
  await page.screenshot({ path: join(SHOTS, `refresh_${opt('--tag', 'slow')}_final.png`) });
} finally { await browser.close(); }
console.log(ev.join('\n'));
writeFileSync(opt('--out', 'm4-refresh-ui.json'), JSON.stringify(ev, null, 2));
