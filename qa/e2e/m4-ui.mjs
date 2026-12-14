#!/usr/bin/env node
// QA – hộp đen UI smoke M4 (Playwright Chromium). Chạy từ gốc bản clone, server dev :13000, client Vite :15173:
//   node qa/e2e/m4-ui.mjs [--only two,chat,settings,kicked,toast,cgu4] --shots <thư mục> [--out m4-ui.json]
// Hai trình duyệt khác origin (localhost và 127.0.0.1, D-06), chat text thuần (D-11, PROTOCOL 11.4), Cài đặt (D-45,
// P1-46, A-310), kicked-dialog (P1-49), toast màn thấp (A-351, QA-P1-11), ô chat cảm ứng giữ focus sau khi gửi (cgu-4).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, devices } from '@playwright/test';
import { api, sleep, uid } from '../lib/http.mjs';
import { attrs, count, dbg, rect } from './m3-ui-lib.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const HOST1 = opt('--client', 'http://localhost:15173'); const HOST2 = HOST1.replace('localhost', '127.0.0.1');
const A = api(opt('--api', 'http://127.0.0.1:13000'), { origin: HOST1 });
const SHOTS = opt('--shots', 'm4-shots'); mkdirSync(SHOTS, { recursive: true });
const ONLY = opt('--only', 'two,chat,settings,kicked,toast,cgu4').split(',');
const results = [];
const check = (id, name, ok, detail = '') => { const v = ok === null ? null : Boolean(ok); results.push({ id, name, ok: v, detail: String(detail) }); console.log(`${v === null ? 'GHI ' : v ? 'ĐẠT ' : 'LỖI '} [${id}] ${name} — ${String(detail).slice(0, 260)}`); };
const tv = (await A.get('/api/public/terms')).json?.version;
async function account(race = 'HUMAN') {
  const u = { username: `qa_ui4_${uid()}`, email: `qa-ui4-${uid()}@dw.test`, password: 'Qa-pass-' + uid() + uid() };
  const token = (await A.post('/api/auth/register', { ...u, acceptTerms: true, termsVersion: tv })).json?.accessToken;
  const name = 'QA' + uid();
  const c = await A.post('/api/characters', { name, race, appearance: { gender: 'MALE', hairStyle: 0, hairColor: 0, outfitColor: 0 } }, { token });
  if (!(c.json?.character ?? c.json)?.id) throw new Error('tạo nhân vật lỗi ' + c.status);
  return { ...u, token, name };
}
async function enter(page, host, u) {
  await page.goto(host + '/');
  await page.getByTestId('login-username').waitFor({ timeout: 60_000 });
  await page.getByTestId('login-username').fill(u.username); await page.getByTestId('login-password').fill(u.password);
  await page.getByTestId('login-submit').click();
  await page.getByTestId('char-play').waitFor({ timeout: 30_000 }); await page.getByTestId('char-play').click();
  await page.waitForFunction(() => window.__DW_DEBUG__?.self && window.__DW_DEBUG__.connection === 'active', null, { timeout: 60_000 });
  await sleep(600);
}
const sees = (page, name) => page.evaluate((n) => (window.__DW_DEBUG__?.entities ?? []).some((e) => e.name === n), name);
async function waitSees(page, name, want, ms = 5000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if ((await sees(page, name)) === want) return Date.now() - t0; await sleep(25); } return null; }
const setRange = (page, tid, v) => page.evaluate(({ tid, v }) => {
  const el = document.querySelector(`[data-testid="${tid}"]`); if (!el) return false;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, String(v));
  el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return true;
}, { tid, v });
const settingsLS = (page) => page.evaluate(() => { try { return JSON.parse(localStorage.getItem('dw:settings')); } catch { return null; } });

const browser = await chromium.launch();
try {
  let pair = null;
  async function ensurePair() {
    if (pair) return pair;
    const ca = await browser.newContext({ viewport: { width: 1366, height: 768 } }); const cb = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const pa = await ca.newPage(); const pb = await cb.newPage();
    const ua = await account(); const ub = await account('SPIRIT');
    await enter(pa, HOST1, ua); await enter(pb, HOST2, ub);
    pair = { ca, cb, pa, pb, ua, ub }; return pair;
  }

  if (ONLY.includes('two')) { // D-06, NT1-22, D-01
    const { pa, pb, ua, ub } = await ensurePair();
    const tA = await waitSees(pa, ub.name, true, 8000); const tB = await waitSees(pb, ua.name, true, 8000);
    const mmA = await count(pa, '[data-testid="hud-minimap-player"]'); const mmB = await count(pb, '[data-testid="hud-minimap-player"]');
    check('MP-02', `hai trình duyệt khác origin (${HOST1} và ${HOST2}) thấy nhau, mini-map có 1 điểm người khác`, tA !== null && tB !== null && mmA === 1 && mmB === 1, `A thấy B sau ${tA} ms, B thấy A sau ${tB} ms (tính từ lúc vào xong); điểm mini-map ${mmA}/${mmB}`);
    await pb.keyboard.down('KeyD'); await sleep(2500); await pb.keyboard.up('KeyD'); await pb.keyboard.down('KeyA'); await sleep(2500); await pb.keyboard.up('KeyA'); await sleep(800);
    const sm = await pa.evaluate(() => window.__DW_DEBUG__?.smoothness ?? null);
    check('NT1-23', 'A quan sát B đi lại 5 s: ghi số đo D-01 từ __DW_DEBUG__.smoothness (cổng chặt chấm ở test:perf)', null, JSON.stringify(sm)?.slice(0, 400));
    await pa.screenshot({ path: join(SHOTS, 'two_A_localhost.png') }); await pb.screenshot({ path: join(SHOTS, 'two_B_127.png') });
  }

  if (ONLY.includes('chat')) { // D-11, PROTOCOL 5.5, 11.4, NT1-32, NT1-35
    const { pa, pb, ua } = await ensurePair();
    await pb.evaluate(() => { window.__xss = 0; });
    await pa.keyboard.press('Enter'); await sleep(300);
    const focused = await pa.evaluate(() => document.activeElement?.getAttribute('data-testid'));
    const x0 = (await dbg(pa)).self.predicted.x;
    await pa.keyboard.type('ddddd'); await sleep(400);
    const x1 = (await dbg(pa)).self.predicted.x;
    check('CHAT-08', 'Enter mở ô chat (focus chat-input); gõ "d" trong ô chat không làm nhân vật đi (NT1-35)', focused === 'chat-input' && Math.abs(x1 - x0) < 1, `focus=${focused}, dịch ${(x1 - x0).toFixed(1)} px`);
    await pa.getByTestId('chat-input').fill(' <img src=x onerror="window.__xss=1"><b>đậm</b>​  chào\tbạn ');
    await pa.keyboard.press('Enter');
    const want = '<img src=x onerror="window.__xss=1"><b>đậm</b> chào bạn';
    await sleep(800);
    const unread = (await attrs(pb, 'chat-unread'))?.text;
    if (!(await rect(pb, 'chat-log'))?.vis) await pb.getByTestId('chat-toggle').click(); // khung chat của B đang thu gọn
    await pb.waitForFunction((w) => [...document.querySelectorAll('[data-testid="chat-line-text"]')].some((e) => e.textContent === w), want, { timeout: 8000 }).catch(() => {});
    const view = await pb.evaluate((w) => {
      const log = document.querySelector('[data-testid="chat-log"]') ?? document.querySelector('[data-testid="chat"]');
      const line = [...document.querySelectorAll('[data-testid="chat-line-text"]')].find((e) => e.textContent === w);
      return { found: !!line, imgs: log?.querySelectorAll('img').length ?? -1, bolds: log?.querySelectorAll('b').length ?? -1, xss: window.__xss, from: line?.closest('[data-testid="chat-line"]')?.querySelector('[data-testid="chat-line-from"]')?.textContent };
    }, want);
    await pb.screenshot({ path: join(SHOTS, 'chat_B_html_as_text.png') });
    check('CHAT-05', 'B thấy tin của A đúng chữ đã chuẩn hoá, HTML hiện dạng chữ: không có <img>/<b> trong khung chat, không chạy onerror', view.found && view.imgs === 0 && view.bolds === 0 && view.xss === 0 && view.from?.includes(ua.name), `${JSON.stringify(view)}; huy hiệu chưa đọc trước khi mở: ${unread}`);
    await sleep(10_500);
    await pa.keyboard.press('Enter'); await sleep(200);
    for (let i = 1; i <= 6; i++) { await pa.getByTestId('chat-input').fill(`nhanh ${i}`); await pa.keyboard.press('Enter'); await sleep(60); if (i < 6) await pa.keyboard.press('Enter'); }
    await sleep(800);
    const notice = await attrs(pa, 'chat-notice'); const counter = await attrs(pa, 'chat-counter');
    await pa.screenshot({ path: join(SHOTS, 'chat_A_rate_limited.png') });
    check('CHAT-02', 'gửi 6 tin nhanh: tin thứ 6 bị chặn, ô chat báo đếm ngược', notice !== null || counter !== null, `chat-notice=${JSON.stringify(notice)}; chat-counter=${JSON.stringify(counter)}`);
    await pa.keyboard.press('Escape'); await sleep(300);
    const afterEsc = await pa.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? document.activeElement?.tagName);
    check('CTL-05', 'Esc đóng ô chat, phím di chuyển hoạt động lại', afterEsc !== 'chat-input', `focus=${afterEsc}`);
  }

  if (ONLY.includes('settings')) { // D-45, P1-46, A-310, D-26
    const { pa, pb, ca, ua, ub } = await ensurePair();
    await pa.mouse.click(683, 400); await sleep(200); // thao tác đầu tiên mở khoá âm thanh (A-217)
    await pa.keyboard.press('KeyO'); await sleep(400);
    const win = await rect(pa, 'settings-window');
    const ids = ['settings-music-volume', 'settings-sfx-volume', 'settings-show-names', 'settings-control-mode', 'settings-to-character-select', 'settings-logout'];
    const has = Object.fromEntries(await Promise.all(ids.map(async (id) => [id, (await count(pa, `[data-testid="${id}"]`)) > 0])));
    await pa.screenshot({ path: join(SHOTS, 'settings_window.png') });
    check('HUD-08', 'phím O mở settings-window có 2 thanh âm lượng, hiện tên, chế độ điều khiển, Về chọn nhân vật, Đăng xuất', win?.vis && Object.values(has).every(Boolean), JSON.stringify(has));
    const audio0 = await pa.evaluate(() => window.__DW_DEBUG__?.audio ?? null);
    await setRange(pa, 'settings-music-volume', 20); await setRange(pa, 'settings-sfx-volume', 35); // thang 0–100 (A-310) await sleep(700);
    const ls = await settingsLS(pa); const audio1 = await pa.evaluate(() => window.__DW_DEBUG__?.audio ?? null);
    check('SET-01', 'kéo 2 thanh âm lượng: localStorage dw:settings lưu musicVolume 0,2, sfxVolume 0,35 riêng (D-45)', ls?.musicVolume === 0.2 && ls?.sfxVolume === 0.35, `ls=${JSON.stringify(ls)}`);
    check('SET-01', 'gain thật đổi theo (đọc __DW_DEBUG__.audio trước/sau)', null, `trước ${JSON.stringify(audio0)?.slice(0, 200)} | sau ${JSON.stringify(audio1)?.slice(0, 200)}`);
    await pa.keyboard.press('Escape'); await sleep(300);
    // Về chọn nhân vật: người khác thấy biến mất ≤ 1 s (D-26)
    await waitSees(pb, ua.name, true, 5000);
    await pa.keyboard.press('KeyO'); await sleep(300);
    const t0 = Date.now(); await pa.getByTestId('settings-to-character-select').click();
    const gone = await waitSees(pb, ua.name, false, 5000);
    const sel = await pa.getByTestId('char-select-screen').waitFor({ timeout: 10_000 }).then(() => true).catch(() => false);
    check('SET-02', '"Về chọn nhân vật" → màn Chọn nhân vật; người kia thấy biến mất ≤ 1 s (đo từ lúc bấm, gồm cả độ trễ Playwright)', sel && gone !== null && Date.now() - t0 < 10_000 && gone <= 1000, `chọn nhân vật=${sel}; B hết thấy A sau ${gone} ms`);
    await pa.reload(); await pa.getByTestId('char-select-screen').waitFor({ timeout: 30_000 }).catch(() => {});
    const ls2 = await settingsLS(pa);
    check('SET-01', 'tải lại trang: âm lượng vẫn 0,2 / 0,35', ls2?.musicVolume === 0.2 && ls2?.sfxVolume === 0.35, JSON.stringify(ls2));
    // Đăng xuất từ trong game
    await pa.getByTestId('char-play').click();
    await pa.waitForFunction(() => window.__DW_DEBUG__?.connection === 'active', null, { timeout: 60_000 }); await sleep(800);
    await pa.keyboard.press('KeyO'); await sleep(300);
    await pa.getByTestId('settings-logout').click();
    const login = await pa.getByTestId('login-username').waitFor({ timeout: 15_000 }).then(() => true).catch(() => false);
    const cookies = await ca.cookies(); const rt = cookies.find((c) => c.name === 'dw_rt');
    const ref = await pa.evaluate(async () => (await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' })).status);
    const gone2 = await waitSees(pb, ua.name, false, 5000);
    check('SET-03', '"Đăng xuất" → màn Đăng nhập; refresh sau đó bị từ chối; người kia thấy biến mất', login && ref === 401 && gone2 !== null, `login=${login}, cookie dw_rt còn=${!!rt}, refresh=${ref}, B hết thấy A sau ${gone2} ms`);
    await pa.screenshot({ path: join(SHOTS, 'settings_after_logout.png') });
    await ca.close(); await pair.cb.close(); pair = null;
  }

  if (ONLY.includes('kicked')) { // D-10, P1-49
    const c1 = await browser.newContext({ viewport: { width: 1366, height: 768 } }); const c2 = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const p1 = await c1.newPage(); const p2 = await c2.newPage(); const u = await account();
    await enter(p1, HOST1, u); await enter(p2, HOST2, u);
    const dlg = await p1.getByTestId('kicked-dialog').waitFor({ timeout: 10_000 }).then(() => true).catch(() => false);
    const msg = (await attrs(p1, 'kicked-dialog-message'))?.text;
    const btns = { reenter: await count(p1, '[data-testid="kicked-dialog-reenter"]'), back: await count(p1, '[data-testid="kicked-dialog-back"]') };
    await p1.screenshot({ path: join(SHOTS, 'kicked_elsewhere.png') });
    check('MP-11', 'đăng nhập cùng tài khoản ở trình duyệt khác → trang cũ hiện kicked-dialog (KICKED_ELSEWHERE), trang mới vẫn chơi', dlg && (await dbg(p2))?.connection === 'active', `"${msg}"; nút ${JSON.stringify(btns)}`);
    await c1.close(); await c2.close();
  }

  if (ONLY.includes('toast')) { // QA-P1-11, A-351
    for (const [label, ctxOpt] of [['touch_740x360', { ...devices['Pixel 7 landscape'], viewport: { width: 740, height: 360 } }], ['desktop_1366x768', { viewport: { width: 1366, height: 768 } }]]) {
      const ctx = await browser.newContext(ctxOpt); const page = await ctx.newPage(); await enter(page, HOST1, await account());
      const samples = [];
      for (let i = 0; i < 60; i++) {
        samples.push(await page.evaluate(() => [...document.querySelectorAll('[data-testid="system-notice"]')].map((e) => { const r = e.getBoundingClientRect(); return { y: Math.round(r.y), h: Math.round(r.height), b: Math.round(r.bottom), x: Math.round(r.x), w: Math.round(r.width), t: e.textContent.slice(0, 24) }; }).filter((r) => r.h > 0)));
        if (i === 3) await page.screenshot({ path: join(SHOTS, `toast_${label}_1s.png`) });
        if (i === 27) await page.screenshot({ path: join(SHOTS, `toast_${label}_7s.png`) });
        await sleep(250);
      }
      const maxVis = Math.max(...samples.map((s) => s.length)); const all = samples.flat();
      const maxH = Math.max(0, ...all.map((r) => r.h)); const maxB = Math.max(0, ...all.map((r) => r.b));
      const texts = [...new Set(all.map((r) => r.t))];
      if (label.startsWith('touch')) check('QA-P1-11', '740×360: mỗi lúc 1 toast, cao ≤ 58 px, đáy ≤ 66 px, toast thứ 2 hiện sau toast thứ 1 (A-351)', maxVis === 1 && maxH <= 58 && maxB <= 66 && texts.length >= 2, `tối đa ${maxVis} toast cùng lúc, cao ${maxH}, đáy ${maxB}; ${texts.length} toast khác nhau trong 15 s`);
      else check('QA-P1-11', '1366×768: giữ bố cục chồng (A-268)', maxVis >= 2, `tối đa ${maxVis} toast cùng lúc, đáy ${maxB}`);
      await ctx.close();
    }
  }

  if (ONLY.includes('cgu4')) { // rủi ro Code nêu: ô chat cảm ứng giữ focus sau khi gửi
    const ctx = await browser.newContext({ ...devices['Pixel 7 landscape'], viewport: { width: 740, height: 360 } });
    const page = await ctx.newPage(); await enter(page, HOST1, await account());
    await sleep(11_000); // chờ toast lúc vào game qua đi
    const tog = await rect(page, 'chat-toggle');
    if (tog?.vis) await page.touchscreen.tap(tog.x + tog.w / 2, tog.y + tog.h / 2);
    await sleep(400);
    await page.getByTestId('chat-input').fill('xin chao'); const send = await rect(page, 'chat-send');
    if (send?.vis) await page.touchscreen.tap(send.x + send.w / 2, send.y + send.h / 2);
    await sleep(600);
    const st = await page.evaluate(() => ({ active: document.activeElement?.getAttribute('data-testid'), value: document.querySelector('[data-testid="chat-input"]')?.value, chat: (() => { const r = document.querySelector('[data-testid="chat"]')?.getBoundingClientRect(); return r ? { y: Math.round(r.y), h: Math.round(r.height), w: Math.round(r.width) } : null; })() }));
    await page.screenshot({ path: join(SHOTS, 'cgu4_touch_after_send.png') });
    const cdp = await ctx.newCDPSession(page); const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
    const x0 = (await dbg(page)).self.predicted.x;
    await touch('touchStart', [{ x: 150, y: 280, id: 1 }]); for (let i = 1; i <= 6; i++) { await touch('touchMove', [{ x: 150 + i * 8, y: 280, id: 1 }]); await sleep(15); }
    await sleep(1200); await touch('touchEnd', []); await sleep(300);
    const moved = (await dbg(page)).self.predicted.x - x0;
    await page.evaluate(() => document.activeElement?.blur()); await sleep(300);
    const x1 = (await dbg(page)).self.predicted.x;
    await touch('touchStart', [{ x: 150, y: 280, id: 2 }]); for (let i = 1; i <= 6; i++) { await touch('touchMove', [{ x: 150 + i * 8, y: 280, id: 2 }]); await sleep(15); }
    await sleep(1200); await touch('touchEnd', []); await sleep(300);
    const movedBlur = (await dbg(page)).self.predicted.x - x1;
    check('cgu-4', 'cảm ứng 740×360: sau khi chạm Gửi, ô chat còn giữ focus? joystick còn điều khiển được?', null, `focus=${st.active}, ô còn chữ="${st.value}", khung chat ${JSON.stringify(st.chat)}; kéo joystick khi ô chat có focus → đi ${moved.toFixed(0)} px; bỏ focus rồi kéo lại → đi ${movedBlur.toFixed(0)} px`);
    await ctx.close();
  }
} finally {
  await browser.close();
}
writeFileSync(opt('--out', 'm4-ui.json'), JSON.stringify(results, null, 2));
const fail = results.filter((r) => r.ok === false).length;
console.log(`\n${results.filter((r) => r.ok).length} đạt, ${fail} lỗi, ${results.filter((r) => r.ok === null).length} ghi nhận`);
process.exit(fail ? 1 : 0);
