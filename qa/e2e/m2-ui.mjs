#!/usr/bin/env node
// QA – hộp đen UI mốc M2 (Playwright Chromium): NT1-48 (2 tài khoản cùng trình duyệt), NT1-34 (không phần tử giả ở màn
// auth/nhân vật), token không nằm trong storage (NT1-10), chụp xem trước nhân vật cho duyệt mỹ thuật (Q-04).
// Chạy từ thư mục checkout (để resolve @playwright/test):
//   node qa/e2e/m2-ui.mjs --client http://localhost:15173 --api http://127.0.0.1:13000 --shots <thư mục PNG> [--only shots|ui]
// Server cần ACCESS_TOKEN_TTL_SEC nhỏ (ví dụ 75) để tab tự refresh sớm (client refresh trước hạn 60 s).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { api, sleep, uid } from '../lib/http.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const CLIENT = opt('--client', 'http://localhost:15173');
const API = api(opt('--api', 'http://127.0.0.1:13000'), { origin: CLIENT });
const SHOTS = opt('--shots', 'shots');
const ONLY = opt('--only', 'all');
const results = [];
const check = (id, name, ok, detail = '') => { results.push({ id, name, ok: Boolean(ok), detail }); console.log(`${ok ? 'ĐẠT ' : 'LỖI '} [${id}] ${name}${detail ? ' — ' + String(detail).slice(0, 220) : ''}`); };
const PW = 'Qa-pass-' + uid() + uid();
const termsVersion = (await API.get('/api/public/terms')).json.version;
async function account() {
  const u = { username: `qa_ui_${uid()}`, email: `qa-ui-${uid()}@dw.test`, password: PW };
  const r = await API.post('/api/auth/register', { ...u, acceptTerms: true, termsVersion });
  if (r.status !== 201) throw new Error('register ' + r.status);
  return u;
}
async function uiLogin(page, u, remember = false) {
  await page.bringToFront();
  await page.goto(CLIENT + '/');
  await page.getByTestId('login-username').waitFor({ timeout: 60000 });
  await page.getByTestId('login-username').fill(u.username);
  await page.getByTestId('login-password').fill(u.password);
  if (remember) await page.getByTestId('login-remember').click();
  await page.getByTestId('login-submit').click();
}
const FAKE = /kỹ năng|túi đồ|nhiệm vụ|cửa hàng|đệ tử|bạn bè|bang hội|tổ đội|giao dịch|đánh thường|sắp ra mắt|coming soon/i;
async function inventory(page, label) {
  const items = await page.evaluate(() => [...document.querySelectorAll('button, a, input, select, textarea, [role="button"], [tabindex]')].map((e) => ({
    tag: e.tagName.toLowerCase(), id: e.getAttribute('data-testid'), text: (e.innerText || e.value || e.getAttribute('aria-label') || '').trim().slice(0, 40),
    disabled: e.disabled === true || e.getAttribute('aria-disabled') === 'true', hidden: e.offsetParent === null && e.tagName !== 'INPUT',
  })));
  const body = await page.evaluate(() => document.body.innerText);
  const fake = items.filter((x) => FAKE.test(x.text) || FAKE.test(x.id ?? ''));
  const noId = items.filter((x) => !x.id && !x.hidden && ['button', 'input', 'select', 'a'].includes(x.tag));
  check('UI-01', `${label}: không phần tử của tính năng chưa có logic (${items.length} phần tử)`, fake.length === 0, fake.map((x) => x.text).join('; ') || items.map((x) => x.id ?? x.text).join(', '));
  check('UI-06', `${label}: phần tử tương tác hiện có data-testid`, noId.length === 0, noId.map((x) => `${x.tag}:${x.text}`).join('; '));
  return items;
}

const browser = await chromium.launch();
try {
  if (ONLY !== 'shots') {
    // ---- NT1-34 / D-18 các màn ngoài game ----
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/status of 401/.test(m.text())) errors.push(m.text()); });
    await page.goto(CLIENT + '/'); await page.getByTestId('login-username').waitFor();
    await inventory(page, 'Đăng nhập');
    const links = await page.evaluate(() => [...document.querySelectorAll('[data-testid]')].map((e) => e.getAttribute('data-testid')));
    for (const tid of ['login-to-register', 'login-to-forgot']) {
      const el = page.getByTestId(tid);
      if (await el.count()) { await el.first().click(); await sleep(400); await inventory(page, tid === 'login-to-register' ? 'Đăng ký' : 'Quên mật khẩu'); await page.goto(CLIENT + '/'); await page.getByTestId('login-username').waitFor(); }
      else check('UI-01', `có lối vào ${tid}`, false, links.join(','));
    }
    const u = await account();
    await uiLogin(page, u);
    await page.getByTestId('char-create-screen').waitFor({ timeout: 15000 });
    await inventory(page, 'Tạo nhân vật (chưa có nhân vật)');
    const store = await page.evaluate(() => JSON.stringify({ l: { ...localStorage }, s: { ...sessionStorage } }));
    check('AUTH-05', 'access token không nằm trong localStorage/sessionStorage', !/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/.test(store), store.slice(0, 200));
    await page.getByTestId('char-create-name').fill('QA' + uid());
    await page.getByTestId('char-create-submit').click();
    await page.getByTestId('char-select-screen').waitFor({ timeout: 15000 });
    await page.getByTestId('char-list-item').first().waitFor({ timeout: 15000 });
    await inventory(page, 'Chọn nhân vật (1 nhân vật)');
    check('UI-05', 'không lỗi console/pageerror trên luồng đăng nhập → tạo → chọn', errors.length === 0, errors.join(' | '));
    await ctx.close();

    // ---- NT1-48: 2 tài khoản cùng trình duyệt (chung cookie) ----
    const c2 = await browser.newContext();
    const t1 = await c2.newPage(); const t2 = await c2.newPage();
    const A = await account(); const B = await account();
    const logoutCalls = [];
    t1.on('request', (r) => { if (r.url().includes('/api/auth/logout')) logoutCalls.push(r.url()); });
    // Cả hai tab mở màn đăng nhập TRƯỚC khi có cookie (nếu không, tab 2 tự vào phiên của A: hành vi đúng).
    for (const tp of [t1, t2]) { await tp.bringToFront(); await tp.goto(CLIENT + '/'); await tp.getByTestId('login-username').waitFor({ timeout: 60000 }); }
    for (const [tp, acc] of [[t1, A], [t2, B]]) {
      await tp.bringToFront();
      await tp.getByTestId('login-username').fill(acc.username); await tp.getByTestId('login-password').fill(acc.password);
      await tp.getByTestId('login-submit').click(); await tp.getByTestId('char-create-screen').waitFor({ timeout: 30000 });
    }
    const t0 = Date.now();
    let shown = false;
    await t1.bringToFront();
    for (let i = 0; i < 60 && !shown; i++) { await sleep(1000); shown = (await t1.locator('text=Phiên đăng nhập đã thay đổi ở tab khác').count()) > 0; }
    const onLogin = await t1.getByTestId('login-username').count();
    check('MP-11', 'tab 1 (A) tự đăng xuất, báo "Phiên đăng nhập đã thay đổi ở tab khác" sau lần refresh kế tiếp', shown && onLogin > 0, `sau ${((Date.now() - t0) / 1000).toFixed(0)} s, màn login=${onLogin > 0}`);
    check('MP-11', 'tab 1 không gọi /api/auth/logout', logoutCalls.length === 0, logoutCalls.join(','));
    const t2still = await t2.getByTestId('char-create-screen').count();
    check('MP-11', 'tab 2 (B) vẫn đăng nhập', t2still > 0, '');
    await c2.close();
  }

  if (ONLY !== 'ui') {
    // ---- Chụp xem trước: 3 tộc × 2 giới × 4 kiểu tóc × 3 màu trang phục (màu tóc 0), thêm 4 màu tóc cho preset đã nêu ----
    mkdirSync(SHOTS, { recursive: true });
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const u = await account(); await uiLogin(page, u); await page.getByTestId('char-create-screen').waitFor({ timeout: 15000 });
    const preview = page.getByTestId('char-create-preview');
    const combos = [];
    for (const race of ['human', 'spirit', 'blood']) for (const g of ['male', 'female']) for (let h = 0; h < 4; h++) for (let o = 0; o < 3; o++) combos.push([race, g, h, 0, o]);
    for (let c = 1; c < 4; c++) combos.push(['human', 'male', 2, c, 0], ['human', 'male', 2, c, 1]);
    let n = 0;
    for (const [race, g, h, c, o] of combos) {
      await page.getByTestId(`char-create-race-${race}`).click();
      await page.getByTestId(`char-create-gender-${g}`).click();
      await page.getByTestId(`char-create-hair-style-${h}`).click();
      await page.getByTestId(`char-create-hair-color-${c}`).click();
      await page.getByTestId(`char-create-outfit-color-${o}`).click();
      await sleep(250);
      await preview.screenshot({ path: join(SHOTS, `${race}_${g}_h${h}_c${c}_o${o}.png`), animations: 'disabled' });
      n++;
    }
    check('IP-07', `chụp ${n} tổ hợp xem trước`, n === combos.length, SHOTS);
    await ctx.close();
  }
} finally {
  await browser.close();
}
writeFileSync(opt('--out', 'm2-ui.json'), JSON.stringify(results, null, 2));
process.exit(results.some((r) => !r.ok) ? 1 : 0);
