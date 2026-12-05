#!/usr/bin/env node
// QA – smoke màn Game M3 trên Firefox và WebKit (các spec world-* của dự án chỉ chạy Chromium). Mỗi trình duyệt:
// đăng nhập → Vào game → giữ D 1,5 s → nhảy → mở/đóng cửa sổ C → đọc __DW_DEBUG__, lỗi console, ảnh chụp.
//   node qa/e2e/m3-browsers.mjs --client http://localhost:15173 --api http://127.0.0.1:13000 --shots <thư mục> [--out m3-browsers.json]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { firefox, webkit } from '@playwright/test';
import { api, sleep, uid } from '../lib/http.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const CLIENT = opt('--client', 'http://localhost:15173');
const A = api(opt('--api', 'http://127.0.0.1:13000'), { origin: CLIENT });
const SHOTS = opt('--shots', 'm3-browsers'); mkdirSync(SHOTS, { recursive: true });
const tv = (await A.get('/api/public/terms')).json?.version;
const results = [];
const check = (id, name, ok, detail = '') => { results.push({ id, name, ok: Boolean(ok), detail: String(detail) }); console.log(`${ok ? 'ĐẠT ' : 'LỖI '} [${id}] ${name} — ${String(detail).slice(0, 240)}`); };
const dbg = (page) => page.evaluate(() => { const d = window.__DW_DEBUG__; return d ? JSON.parse(JSON.stringify(d)) : null; });

for (const [label, bt] of [['firefox', firefox], ['webkit', webkit]]) {
  const u = { username: `qa_br_${uid()}`, email: `qa-br-${uid()}@dw.test`, password: 'Qa-pass-' + uid() + uid() };
  const token = (await A.post('/api/auth/register', { ...u, acceptTerms: true, termsVersion: tv })).json?.accessToken;
  await A.post('/api/characters', { name: 'QA' + uid(), race: 'BLOOD', appearance: { gender: 'FEMALE', hairStyle: 1, hairColor: 2, outfitColor: 1 } }, { token });
  const browser = await bt.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/401/.test(m.text())) errors.push(m.text()); });
    await page.goto(CLIENT + '/');
    await page.getByTestId('login-username').waitFor({ timeout: 60_000 });
    await page.getByTestId('login-username').fill(u.username); await page.getByTestId('login-password').fill(u.password);
    await page.getByTestId('login-submit').click();
    await page.getByTestId('char-play').waitFor({ timeout: 30_000 }); await page.getByTestId('char-play').click();
    const t0 = Date.now();
    const entered = await page.waitForFunction(() => window.__DW_DEBUG__?.self && window.__DW_DEBUG__.connection === 'active', null, { timeout: 60_000 }).then(() => true).catch(() => false);
    check('UI-07', `${label}: vào game (connection active, có self)`, entered, `${Date.now() - t0} ms`);
    if (!entered) { await page.screenshot({ path: join(SHOTS, `${label}_fail.png`) }); continue; }
    await sleep(1000);
    const a = await dbg(page);
    await page.keyboard.down('KeyD'); await sleep(1500); await page.keyboard.up('KeyD'); await sleep(600);
    const b = await dbg(page);
    check('CTL-01', `${label}: giữ D 1,5 s → vị trí server và dự đoán tăng, khớp nhau`, b.self.server.x - a.self.server.x > 200 && Math.abs(b.self.predicted.x - b.self.server.x) < 2, `server ${a.self.server.x.toFixed(0)}→${b.self.server.x.toFixed(0)}, dự đoán ${b.self.predicted.x.toFixed(0)}, corrections ${b.self.corrections}`);
    const y0 = b.self.server.y; await page.keyboard.press('Space'); let minY = y0;
    for (let i = 0; i < 20; i++) { await sleep(40); minY = Math.min(minY, (await dbg(page)).self.server.y); }
    check('CTL-01', `${label}: Space nhảy`, y0 - minY > 90, `${(y0 - minY).toFixed(1)} px`);
    await page.keyboard.press('KeyC'); await sleep(400);
    const win = await page.getByTestId('character-info-window').isVisible().catch(() => false);
    await page.screenshot({ path: join(SHOTS, `${label}_game.png`) });
    await page.keyboard.press('Escape'); await sleep(300);
    check('HUD-08', `${label}: phím C mở character-info-window, Esc đóng`, win && !(await page.getByTestId('character-info-window').isVisible().catch(() => false)), `mở=${win}`);
    const d = await dbg(page);
    check('UI-05', `${label}: không lỗi console/pageerror; fps > 0`, errors.length === 0 && d.fps > 0, `${errors.slice(0, 3).join(' | ')}; fps=${d.fps}`);
  } finally {
    await browser.close();
  }
}
writeFileSync(opt('--out', 'm3-browsers.json'), JSON.stringify(results, null, 2));
process.exit(results.some((r) => !r.ok) ? 1 : 0);
