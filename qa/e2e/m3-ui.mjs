#!/usr/bin/env node
// QA – hộp đen UI smoke M3 (Playwright Chromium). Chạy từ thư mục gốc bản checkout (resolve @playwright/test, đọc map):
//   node qa/e2e/m3-ui.mjs --client http://localhost:15173 --api http://127.0.0.1:13000 --shots <thư mục> \
//        [--only kb,hud,portal,touch] [--out m3-ui.json] [--loops 10]
// Server: NODE_ENV=development, DEV_TOOLS=true (HUD-02), RL_* nới cao. Trạng thái đọc qua window.__DW_DEBUG__ (D-18).
// testid theo MASTER_SPEC Phần 17/18 và ASSUMPTIONS A-226..A-235, A-264..A-266. Mỗi số đo thời gian kèm % CPU máy.
// Kết quả: ok=true/false; ok=null là "cần xem bằng mắt" hoặc chỉ ghi nhận.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, devices } from '@playwright/test';
import { api, sleep, uid } from '../lib/http.mjs';
import { loadMap, loadShared } from '../lib/route.mjs';
import { attrs, count, cpuBusy, cpuSnap, dbg, fmtMotion, joystickConsts, jumpPeak, motion, overlaps, rect, walkUntilMapChange } from './m3-ui-lib.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const CLIENT = opt('--client', 'http://localhost:15173');
const API = opt('--api', 'http://127.0.0.1:13000');
const A = api(API, { origin: CLIENT });
const SHOTS = opt('--shots', 'm3-shots'); mkdirSync(SHOTS, { recursive: true });
const ONLY = opt('--only', 'kb,hud,portal,touch').split(',');
const LOOPS = Number(opt('--loops', '10'));
const S = await loadShared('.');
const MAPS = { dawn_village: loadMap(S, '.', 'dawn_village').map, windy_meadow: loadMap(S, '.', 'windy_meadow').map };
const results = [];
const check = (id, name, ok, detail = '') => {
  const v = ok === null ? null : Boolean(ok);
  results.push({ id, name, ok: v, detail: String(detail) });
  console.log(`${v === null ? 'XEM ' : v ? 'ĐẠT ' : 'LỖI '} [${id}] ${name} — ${String(detail).slice(0, 260)}`);
};
const tv = (await A.get('/api/public/terms')).json?.version;

async function player(race = 'HUMAN') {
  const u = { username: `qa_ui3_${uid()}`, email: `qa-ui3-${uid()}@dw.test`, password: 'Qa-pass-' + uid() + uid() };
  const token = (await A.post('/api/auth/register', { ...u, acceptTerms: true, termsVersion: tv })).json?.accessToken;
  const name = 'QA' + uid();
  const c = await A.post('/api/characters', { name, race, appearance: { gender: 'MALE', hairStyle: 0, hairColor: 0, outfitColor: 0 } }, { token });
  const id = (c.json?.character ?? c.json)?.id;
  if (!token || !id) throw new Error(`tạo người chơi lỗi: ${c.status}`);
  return { ...u, token, id, name };
}
async function enterGame(page, u) {
  await page.goto(CLIENT + '/');
  await page.getByTestId('login-username').waitFor({ timeout: 60_000 });
  await page.getByTestId('login-username').fill(u.username);
  await page.getByTestId('login-password').fill(u.password);
  await page.getByTestId('login-submit').click();
  await page.getByTestId('char-play').waitFor({ timeout: 30_000 });
  await page.getByTestId('char-play').click();
  await page.waitForFunction(() => window.__DW_DEBUG__?.self && window.__DW_DEBUG__.connection === 'active', null, { timeout: 60_000 });
  await sleep(800);
}
/** Gọi công cụ dev từ trong trang rồi đo tới lúc thuộc tính DOM mang giá trị mới (MutationObserver, cách đo A-270). */
const devSet = (page, u, body, tid, attr, want) => page.evaluate(async ({ api, id, token, body, tid, attr, want }) => {
  const root = document.querySelector('[data-testid="hud"]') ?? document.body;
  const t0 = performance.now();
  const seen = new Promise((res) => {
    const ok = () => document.querySelector(`[data-testid="${tid}"]`)?.getAttribute(attr) === want;
    const mo = new MutationObserver(() => { if (ok()) { mo.disconnect(); res(performance.now() - t0); } });
    mo.observe(root, { attributes: true, subtree: true, childList: true, characterData: true });
    setTimeout(() => { mo.disconnect(); res(ok() ? performance.now() - t0 : null); }, 3000);
  });
  const r = await fetch(`${api}/api/dev/characters/${id}/stats`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json().catch(() => null), ms: await seen };
}, { api: API, id: u.id, token: u.token, body, tid, attr, want });
const median = (xs) => { const s = xs.filter((x) => x != null).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };

const browser = await chromium.launch();
try {
  if (ONLY.some((o) => ['kb', 'hud', 'portal'].includes(o))) {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const unauth = [];
    page.on('console', (m) => { if (m.type() === 'error' && !/status of 401/.test(m.text())) errors.push(m.text()); });
    page.on('response', (r) => { if (r.status() === 404) errors.push(`404 ${r.url()}`); if (r.status() === 401) unauth.push(r.url().replace(API, '')); });
    const u = await player(); await enterGame(page, u);
    const d0 = await dbg(page);
    const need = ['map', 'tick', 'latestSnapshotTick', 'self', 'entities', 'fps', 'pingMs', 'connection', 'transition', 'textureCount'];
    const needSelf = ['eid', 'predicted', 'server', 'ackSeq', 'pendingInputs', 'corrections'];
    const miss = [...need.filter((k) => !(k in (d0 ?? {}))), ...needSelf.filter((k) => !(k in (d0?.self ?? {})))];
    check('UI-06', '__DW_DEBUG__ đủ trường D-18 / ARCHITECTURE 16.3', d0 && miss.length === 0, `thiếu: ${miss.join(',') || 'không'}`);
    await page.screenshot({ path: join(SHOTS, 'game_spawn_1366x768.png') });

    if (ONLY.includes('kb')) {
      await page.keyboard.down('KeyD'); await sleep(300); const run = await motion(page, 2000); await page.keyboard.up('KeyD'); await sleep(400);
      check('CTL-01', 'giữ D: chạy 220 px/s ± 1% (bước 11 px/input, không cặp bất thường, ≥ 20 bước; A-275)', Math.abs(run.v - 220) <= 2.2 && run.irregular === 0 && run.steps >= 20, fmtMotion(run));
      await page.keyboard.down('ArrowRight'); await sleep(300); const run2 = await motion(page, 1000); await page.keyboard.up('ArrowRight'); await sleep(400);
      check('CTL-01', 'giữ →: chạy 220 px/s ± 1%', Math.abs(run2.v - 220) <= 2.2 && run2.irregular === 0 && run2.steps >= 10, fmtMotion(run2));
      await page.keyboard.down('ShiftLeft'); await page.keyboard.down('KeyA'); await sleep(300);
      const walk = await motion(page, 2000); await page.keyboard.up('KeyA'); await page.keyboard.up('ShiftLeft'); await sleep(400);
      check('CTL-01', 'giữ Shift + A: đi bộ 110 px/s ± 1% (bước 5,5 px/input)', Math.abs(-walk.v - 110) <= 1.1 && walk.irregular === 0 && walk.steps >= 20, fmtMotion(walk));
      await page.keyboard.down('KeyA'); await page.keyboard.down('KeyD'); await sleep(300); const both = await motion(page, 1000); await page.keyboard.up('KeyA'); await page.keyboard.up('KeyD'); await sleep(300);
      check('CTL-01', 'giữ A + D cùng lúc: ghi nhận hành vi', null, fmtMotion(both));
      await page.keyboard.down('ControlLeft'); await page.keyboard.down('KeyD'); await sleep(200); const ctrl = await motion(page, 800); await page.keyboard.up('KeyD'); await page.keyboard.up('ControlLeft'); await sleep(300);
      check('CTL-01', 'Ctrl + D bị bỏ qua (A-224, MASTER_SPEC Phần 18)', ctrl.step === 0 && Math.abs(ctrl.avg) < 1, fmtMotion(ctrl));
      for (const k of ['Space', 'KeyW', 'ArrowUp']) {
        const h = await jumpPeak(page, () => page.keyboard.press(k));
        check('CTL-01', `${k} nhảy: đỉnh 107 ± 2 px (WLD-04)`, Math.abs(h.step - 107) <= 2 && Math.abs(h.server - 107) <= 2, `dự đoán ${h.step.toFixed(1)} px, server ${h.server.toFixed(1)} px`);
      }
      await page.keyboard.down('KeyD'); await sleep(500);
      await page.evaluate(() => { window.dispatchEvent(new Event('blur')); Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
      await sleep(200); const sA = await dbg(page); await sleep(800); const sB = await dbg(page);
      await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')); });
      await page.keyboard.up('KeyD'); await sleep(300);
      check('CTL-02', 'giữ D rồi mất focus: dừng ≤ 200 ms (x dự đoán không đổi sau mốc 200 ms)', Math.abs(sB.self.predicted.x - sA.self.predicted.x) < 2, `trôi ${(sB.self.predicted.x - sA.self.predicted.x).toFixed(1)} px trong 800 ms sau mốc 200 ms`);
      await page.evaluate(() => { window.__qaKeys = []; window.addEventListener('keydown', (e) => window.__qaKeys.push([e.code, e.defaultPrevented])); });
      const sy = await page.evaluate(() => window.scrollY);
      for (const k of ['Space', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight']) await page.keyboard.press(k);
      const keys = await page.evaluate(() => window.__qaKeys); const sy2 = await page.evaluate(() => window.scrollY);
      check('CTL-03', 'Space/mũi tên: preventDefault, trang không cuộn', sy === sy2 && keys.length >= 5 && keys.every(([, p]) => p), `scrollY ${sy}→${sy2}; ${JSON.stringify(keys)}`);
      await sleep(600);
      const moveFor = async (ms) => { const x0 = (await dbg(page)).self.predicted.x; await page.keyboard.down('KeyD'); await sleep(ms); await page.keyboard.up('KeyD'); await sleep(200); return (await dbg(page)).self.predicted.x - x0; };
      for (const [key, btn, win, label] of [['KeyC', 'hud-btn-character', 'character-info-window', 'Thông tin nhân vật'], ['KeyM', 'hud-btn-world-map', 'world-map-window', 'Bản đồ thế giới']]) {
        await page.keyboard.press(key); await sleep(400);
        const open = await rect(page, win);
        const locked = await moveFor(500);
        await page.screenshot({ path: join(SHOTS, `window_${key}.png`) });
        if (win === 'character-info-window') {
          const rows = Object.fromEntries(await Promise.all(['name', 'race', 'level', 'hp', 'ki', 'exp', 'power', 'potential', 'gold', 'atk', 'def', 'crit', 'dodge'].map(async (k) => [k, (await attrs(page, `character-info-${k}`))?.['data-value'] ?? null])));
          const hp = (await attrs(page, 'hud-hp-bar'))?.['data-value']; const lv = (await attrs(page, 'hud-exp-bar'))?.['data-level'];
          check('HUD-08', 'cửa sổ Thông tin: đủ 13 dòng, data-value khớp tên, tộc HUMAN, HP và cấp của HUD (A-266)', Object.values(rows).every((v) => v !== null) && rows.name === u.name && rows.race === 'HUMAN' && rows.hp === hp && rows.level === lv, JSON.stringify(rows));
        } else {
          const nodes = await count(page, '[data-testid="world-map-node"]');
          const cur = await page.evaluate(() => [...document.querySelectorAll('[data-testid="world-map-node"][aria-current="location"]')].map((n) => ({ text: n.textContent?.trim(), hasCur: !!n.querySelector('[data-testid="world-map-current"]') })));
          check('HUD-08', 'Bản đồ thế giới: 2 world-map-node, đúng 1 nút aria-current="location" chứa world-map-current', nodes === 2 && cur.length === 1 && cur[0].hasCur, `nodes=${nodes}; ${JSON.stringify(cur)}`);
        }
        await page.keyboard.press('Escape'); await sleep(300);
        const closed = await rect(page, win); const after = await moveFor(500);
        check('HUD-08', `${key} mở ${label} (${win}); phím di chuyển bị khoá khi mở; Esc đóng; đóng xong phím chạy ngay (CTL-05, A-224)`, open?.vis && Math.abs(locked) < 2 && !closed?.vis && after > 50, `mở=${open?.vis}; đi khi mở ${locked.toFixed(0)} px; đóng=${!closed?.vis}; đi sau khi đóng ${after.toFixed(0)} px`);
        await page.keyboard.press(key); await sleep(300); const o2 = await rect(page, win); await page.keyboard.press(key); await sleep(300); const c2 = await rect(page, win);
        await page.getByTestId(btn).click(); await sleep(300); const o3 = await rect(page, win); const pressed = (await attrs(page, btn))?.['aria-pressed'];
        await page.getByTestId(`${win}-close`).click(); await sleep(300); const c3 = await rect(page, win);
        const focusOnBtn = await page.evaluate((id) => document.activeElement?.getAttribute('data-testid') === id, btn);
        check('HUD-08', `${key} bấm lại thì đóng; nút ${btn} mở (aria-pressed=true), ${win}-close đóng, nút không giữ focus (A-264, A-274)`, o2?.vis && !c2?.vis && o3?.vis && pressed === 'true' && !c3?.vis && !focusOnBtn, `phím: ${o2?.vis}/${!c2?.vis}; nút: ${o3?.vis} pressed=${pressed}; close: ${!c3?.vis}; focus trên nút=${focusOnBtn}`);
      }
      await page.keyboard.press('KeyO'); await sleep(300);
      const settings = { btn: await count(page, '[data-testid="hud-btn-settings"]'), music: await count(page, '[data-testid="settings-music-volume"]'), sfx: await count(page, '[data-testid="settings-sfx-volume"]'), dialogs: await count(page, '[role="dialog"]') };
      check('HUD-08', 'phím O và nút Cài đặt chưa có ở M3 (P1-46 thuộc M4, A-215; không nút giả D-07)', Object.values(settings).every((v) => v === 0), JSON.stringify(settings));
      const m4 = { chat: await count(page, '[data-testid="chat-input"]'), kicked: await count(page, '[data-testid="kicked-dialog"]'), back: await count(page, '[data-testid="game-back"]') };
      check('UI-01', 'màn Game không có phần tử của tính năng chưa có (chat-input, kicked-dialog, game-back ngoài khung lỗi)', Object.values(m4).every((v) => v === 0), JSON.stringify(m4));
    }

    if (ONLY.includes('hud')) {
      const ids = ['hud', 'hud-top-left', 'hud-top-right', 'hud-name', 'hud-level', 'hud-hp-bar', 'hud-ki-bar', 'hud-exp-bar', 'hud-minimap', 'hud-map-name', 'hud-instance', 'hud-ping', 'hud-btn-character', 'hud-btn-world-map'];
      const h0 = Object.fromEntries(await Promise.all(ids.map(async (id) => [id, await attrs(page, id)])));
      check('HUD-01', 'HUD đủ testid của MASTER_SPEC Phần 17 (A-235)', ids.every((id) => h0[id]), `thiếu: ${ids.filter((id) => !h0[id]).join(',') || 'không'}; tên="${h0['hud-name']?.text}", map="${h0['hud-map-name']?.text}", khu="${h0['hud-instance']?.text}"`);
      check('HUD-01', 'thanh HP/KI/EXP role=progressbar, có data-value/data-max (EXP có data-level, data-ratio)', ['hud-hp-bar', 'hud-ki-bar', 'hud-exp-bar'].every((id) => h0[id]?.role === 'progressbar' && h0[id]['data-value'] != null && h0[id]['data-max'] != null) && h0['hud-exp-bar']?.['data-level'] != null && h0['hud-exp-bar']?.['data-ratio'] != null, JSON.stringify({ hp: h0['hud-hp-bar'], exp: h0['hud-exp-bar'] }));
      const lat = []; let lastBody = null; const c0 = cpuSnap();
      for (const hp of [77, 78, 79]) { const r = await devSet(page, u, { hp }, 'hud-hp-bar', 'data-value', String(hp)); lat.push(r.ms); lastBody = r; await sleep(300); }
      const cpu = cpuBusy(c0, cpuSnap());
      check('HUD-02', 'dev tool hp → hud-hp-bar đổi ≤ 500 ms (trung vị 3 lần, đo trong trang từ trước fetch, A-270)', lastBody.status === 200 && median(lat) !== null && median(lat) <= 500, `${lat.map((x) => (x == null ? 'không thấy' : x.toFixed(0) + ' ms')).join(', ')}; CPU ${cpu}%`);
      const hpMax = lastBody.body?.stats?.hpMax;
      check('HUD-01', 'data-max của hud-hp-bar = hpMax của player:stats (phản hồi dev tool)', (await attrs(page, 'hud-hp-bar'))?.['data-max'] === String(hpMax), `data-max=${(await attrs(page, 'hud-hp-bar'))?.['data-max']}, hpMax=${hpMax}`);
      for (const [exp, lv, ratio, pct] of [['75', '1', '0.750000', 75], ['299', '2', '0.995000', 99.5], ['300', '3', '0.000000', 0]]) {
        const r = await devSet(page, u, { exp }, 'hud-exp-bar', 'data-ratio', ratio); await sleep(150);
        const e = await attrs(page, 'hud-exp-bar'); const hl = await attrs(page, 'hud-level');
        const shown = Number((e?.text ?? '').match(/EXP\s*([\d,]+)\s*%/)?.[1]?.replace(',', '.'));
        check('HUD-03', `exp=${exp} → cấp ${lv}, data-ratio ${ratio}, chữ EXP ${pct}% (làm tròn xuống 0,1 %, dấu phẩy; D-37, A-265)`, r.status === 200 && e?.['data-level'] === lv && e?.['data-ratio'] === ratio && shown === pct && (hl?.text ?? '').includes(lv), `${r.status}; exp-bar ${JSON.stringify(e)}; hud-level "${hl?.text}"; stats ${JSON.stringify(r.body?.stats)}`);
      }
      const pg = await page.evaluate(() => ({ attr: document.querySelector('[data-testid="hud-ping"]')?.getAttribute('data-value'), text: document.querySelector('[data-testid="hud-ping"]')?.textContent, dbg: window.__DW_DEBUG__?.pingMs }));
      check('HUD-09', 'hud-ping data-value = __DW_DEBUG__.pingMs (A-265)', pg.attr != null && Number(pg.attr) === pg.dbg, JSON.stringify(pg));
      const mm = async () => page.evaluate(() => {
        const f = document.querySelector('[data-testid="hud-minimap"]'); if (!f) return null;
        const pts = (t) => [...f.querySelectorAll(`[data-testid="${t}"]`)].map((e) => [Number(e.getAttribute('data-world-x')), Number(e.getAttribute('data-world-y'))]);
        return { w: f.getAttribute('data-map-width'), h: f.getAttribute('data-map-height'), self: pts('hud-minimap-self'), portal: pts('hud-minimap-portal'), player: pts('hud-minimap-player') };
      });
      const m0 = await mm(); const dv = MAPS.dawn_village; const me = (await dbg(page)).self.server; const p0 = dv.portals[0];
      const inPortal = (pt) => pt && pt[0] >= p0.x - 1 && pt[0] <= p0.x + p0.width + 1 && pt[1] >= p0.y - 1 && pt[1] <= p0.y + p0.height + 1;
      await page.locator('[data-testid="hud-minimap"]').screenshot({ path: join(SHOTS, 'minimap_alone.png') }).catch(() => {});
      check('HUD-07', 'mini-map một mình ở dawn_village: khung = kích thước map, 1 điểm mình (≈ vị trí server), 1 điểm portal (trong vùng portal .tmj), 0 người khác', m0 && m0.w === String(dv.widthPx) && m0.h === String(dv.heightPx) && m0.self.length === 1 && Math.abs(m0.self[0][0] - me.x) <= 12 && Math.abs(m0.self[0][1] - me.y) <= 12 && m0.portal.length === dv.portals.length && inPortal(m0.portal[0]) && m0.player.length === 0, `${JSON.stringify(m0)}; server (${me.x.toFixed(0)}, ${me.y.toFixed(0)}); portal .tmj ${JSON.stringify(p0)}`);
      await page.keyboard.down('KeyA'); await sleep(1000); await page.keyboard.up('KeyA'); await sleep(500);
      const m1 = await mm(); const me1 = (await dbg(page)).self.server;
      check('HUD-07', 'đi trái 1 s: điểm mình dịch theo vị trí server', m1?.self[0] && Math.abs(m1.self[0][0] - me1.x) <= 12 && m1.self[0][0] < m0.self[0][0] - 100, `${JSON.stringify(m0.self)} → ${JSON.stringify(m1?.self)}; server x ${me1.x.toFixed(0)}`);
      await page.setViewportSize({ width: 1280, height: 720 }); await sleep(600);
      const area = await page.evaluate(() => ['hud-top-left', 'hud-top-right'].reduce((s, id) => { const r = document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect(); return s + (r ? r.width * r.height : 0); }, 0) / (innerWidth * innerHeight));
      await page.screenshot({ path: join(SHOTS, 'hud_1280x720.png') });
      check('HUD-05', 'HUD (hud-top-left + hud-top-right) ≤ 15% diện tích ở 1280×720', area > 0 && area <= 0.15, `${(area * 100).toFixed(1)}%`);
      for (const [w, h] of [[1920, 1080], [1366, 768]]) { await page.setViewportSize({ width: w, height: h }); await sleep(500); await page.screenshot({ path: join(SHOTS, `hud_${w}x${h}.png`) }); }
    }

    if (ONLY.includes('portal')) {
      const name0 = (await attrs(page, 'hud-map-name'))?.text;
      const t = await walkUntilMapChange(page, 'KeyD');
      const name1 = (await attrs(page, 'hud-map-name'))?.text; const inst = (await attrs(page, 'hud-instance'))?.text;
      check('WLD-08', 'đi vào portal → windy_meadow; fadeInDoneAt − mapEnterAt ≤ 2000 ms (NT1-19)', t.to === 'windy_meadow' && t.dur > 0 && t.dur <= 2000, `${t.from} → ${t.to}; ${Number.isFinite(t.dur) ? t.dur.toFixed(0) + ' ms' : 'không đo được'}; ${JSON.stringify(t.tr)}`);
      check('HUD-09', 'tên map và khu trên HUD đổi theo map mới', name1 && name1 !== name0 && inst, `"${name0}" → "${name1}", khu "${inst}"`);
      await page.screenshot({ path: join(SHOTS, 'game_windy_meadow.png') });
      const mw = await page.evaluate(() => { const f = document.querySelector('[data-testid="hud-minimap"]'); return { w: f?.getAttribute('data-map-width'), h: f?.getAttribute('data-map-height'), portals: f?.querySelectorAll('[data-testid="hud-minimap-portal"]').length }; });
      const wm = MAPS.windy_meadow;
      check('HUD-07', 'mini-map ở windy_meadow: khung đổi theo kích thước map mới, số điểm portal đúng .tmj', mw.w === String(wm.widthPx) && mw.h === String(wm.heightPx) && mw.portals === wm.portals.length, JSON.stringify(mw));
      const tex = [t.d.textureCount]; const texBy = { windy_meadow: new Set([t.d.textureCount]), dawn_village: new Set() }; const durs = [t.dur]; const c0 = cpuSnap(); let okLoops = 0;
      for (let i = 0; i < LOOPS; i++) {
        const back = await walkUntilMapChange(page, 'KeyA'); const fwd = await walkUntilMapChange(page, 'KeyD');
        if (back.to === 'dawn_village' && fwd.to === 'windy_meadow') okLoops++;
        tex.push(back.d.textureCount, fwd.d.textureCount); texBy.dawn_village.add(back.d.textureCount); texBy.windy_meadow.add(fwd.d.textureCount); durs.push(back.dur, fwd.dur);
      }
      const cpu = cpuBusy(c0, cpuSnap());
      const loading = await count(page, '[data-testid="game-loading"]');
      check('WLD-10', `${LOOPS} vòng qua lại portal: textureCount của mỗi map giữ nguyên qua các vòng (không rò), không còn game-loading (A-252)`, okLoops === LOOPS && texBy.dawn_village.size === 1 && texBy.windy_meadow.size === 1 && loading === 0, `vòng đạt ${okLoops}/${LOOPS}; textureCount theo lượt: ${tex.join(',')} (dawn_village ${[...texBy.dawn_village]}, windy_meadow ${[...texBy.windy_meadow]}); game-loading=${loading}`);
      check('WLD-08', `mọi lượt chuyển map ≤ 2000 ms (${durs.length} lượt)`, durs.every((x) => x > 0 && x <= 2000), `max ${Math.max(...durs).toFixed(0)} ms, trung vị ${median(durs).toFixed(0)} ms; CPU ${cpu}%`);
    }
    check('UI-05', 'không lỗi console/pageerror/404 trong game; 401 chỉ ở /api/auth/refresh lúc Boot', errors.length === 0 && unauth.every((x) => new URL(x, 'http://x').pathname === '/api/auth/refresh'), `${errors.slice(0, 4).join(' | ')}; 401: ${unauth.join(',') || 'không'}`);
    await ctx.close();
  }

  if (ONLY.includes('touch')) {
    const J = joystickConsts(readFileSync('apps/client/src/input/joystick.ts', 'utf8'));
    check('MOB-02', 'hằng joystick trong joystick.ts khớp tài liệu (bán kính 56 CSS px, 15 %, 50 %: MASTER_SPEC Phần 18, A-227)', J.radius === 56 && J.dead === 0.15 && J.walk === 0.5, JSON.stringify(J));
    const ctx = await browser.newContext({ ...devices['Pixel 7 landscape'], viewport: { width: 740, height: 360 } });
    const page = await ctx.newPage(); const errors = [];
    page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/status of 401/.test(m.text())) errors.push(m.text()); });
    const unauth = []; page.on('response', (r) => { if (r.status() === 401) unauth.push(r.url().replace(API, '')); });
    await enterGame(page, await player());
    await page.screenshot({ path: join(SHOTS, 'touch_740x360.png') });
    const ui = Object.fromEntries(await Promise.all(['joystick', 'btn-jump', 'btn-menu', 'btn-fullscreen', 'rotate-device-overlay', 'hud-top-left', 'hud-top-right', 'hud-btn-character', 'hud-btn-world-map', 'hud-btn-settings'].map(async (id) => [id, await rect(page, id)])));
    const fsEnabled = await page.evaluate(() => document.fullscreenEnabled);
    check('MOB-01', '740×360 cảm ứng: joystick, btn-jump 72×72, btn-menu 48×48 phía trên btn-jump; không overlay xoay; hàng nút desktop ẩn', ui.joystick && ui['btn-jump']?.vis && Math.round(ui['btn-jump'].w) === 72 && Math.round(ui['btn-jump'].h) === 72 && ui['btn-menu']?.vis && Math.round(ui['btn-menu'].w) === 48 && ui['btn-menu'].y + ui['btn-menu'].h <= ui['btn-jump'].y + 1 && !ui['rotate-device-overlay']?.vis && !ui['hud-btn-character']?.vis && !ui['hud-btn-settings'], JSON.stringify(ui));
    check('MOB-08', 'btn-fullscreen hiện khi document.fullscreenEnabled, 48×48, nằm ở góc trên phải', fsEnabled ? ui['btn-fullscreen']?.vis && Math.round(ui['btn-fullscreen'].w) >= 48 && ui['btn-fullscreen'].x > 370 && ui['btn-fullscreen'].y < 120 : !ui['btn-fullscreen']?.vis, `fullscreenEnabled=${fsEnabled}; ${JSON.stringify(ui['btn-fullscreen'])}`);
    const ov = overlaps({ tl: ui['hud-top-left'], tr: ui['hud-top-right'], jump: ui['btn-jump'], menu: ui['btn-menu'] });
    check('MOB-01', '740×360: các khối HUD và nút cảm ứng không chồng nhau (A-226)', ov.length === 0, ov.join('; ') || 'không chồng');
    const small = await page.evaluate(() => [...document.querySelectorAll('button, [role="button"]')]
      .map((e) => { const r = e.getBoundingClientRect(); return { id: e.getAttribute('data-testid') ?? e.textContent?.trim().slice(0, 20), w: Math.round(r.width), h: Math.round(r.height), vis: r.width > 0 && getComputedStyle(e).visibility !== 'hidden' }; })
      .filter((b) => b.vis && (b.w < 48 || b.h < 48)));
    check('MOB-11', 'mọi nút hiển thị ≥ 48×48 CSS px', small.length === 0, small.length ? JSON.stringify(small) : 'không có nút nhỏ');
    const css = await page.evaluate(() => {
      const g = document.querySelector('[data-testid="game-screen"]'); const gs = g ? getComputedStyle(g) : null;
      const b = getComputedStyle(document.body); const h = getComputedStyle(document.documentElement);
      const ev = (type) => { const e = new Event(type, { bubbles: true, cancelable: true }); document.querySelector('canvas')?.dispatchEvent(e); return e.defaultPrevented; };
      return { gameTouchAction: gs?.touchAction, htmlOverscroll: h.overscrollBehavior, bodyOverscroll: b.overscrollBehavior, htmlUserSelect: h.userSelect, bodyUserSelect: b.userSelect, callout: b.webkitTouchCallout ?? b.getPropertyValue('-webkit-touch-callout'), dblclick: ev('dblclick'), contextmenu: ev('contextmenu'), gesturestart: ev('gesturestart') };
    });
    check('MOB-04', 'touch-action none trên game-screen; overscroll/user-select none trên html+body; chặn dblclick, contextmenu, gesturestart (A-263)', css.gameTouchAction === 'none' && /none/.test(css.htmlOverscroll) && /none/.test(css.bodyOverscroll) && css.bodyUserSelect === 'none' && css.dblclick && css.contextmenu && css.gesturestart, JSON.stringify(css));
    const cdp = await ctx.newCDPSession(page);
    const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
    const jx = 160, jy = 260; const b = ui['btn-jump'];
    const drag = async (dx, dy, ms) => {
      await touch('touchStart', [{ x: jx, y: jy, id: 1 }]);
      for (let i = 1; i <= 6; i++) { await touch('touchMove', [{ x: jx + (dx * i) / 6, y: jy + (dy * i) / 6, id: 1 }]); await sleep(15); }
      const base = await rect(page, 'joystick-base'); const knob = await rect(page, 'joystick-knob');
      await sleep(300); const s = await motion(page, ms); await touch('touchEnd', []); await sleep(500);
      return { ...s, base, knob };
    };
    const R = J.radius || 56;
    const st = await drag(0.10 * R, 0, 800);
    check('MOB-02', `kéo 10% bán kính (${(0.1 * R).toFixed(1)} px) → đứng yên (vùng chết 15%)`, st.step === 0 && Math.abs(st.avg) < 1, `${fmtMotion(st)}; đế ${JSON.stringify(st.base)}`);
    const wk = await drag(0.30 * R, 0, 1500);
    check('MOB-02', `kéo 30% bán kính → đi bộ 110 px/s ± 1% (bước 5,5 px, ≥ 15 bước; A-275)`, Math.abs(wk.v - 110) <= 1.1 && wk.irregular === 0 && wk.steps >= 15, fmtMotion(wk));
    const rn = await drag(0.80 * R, 0, 1500);
    check('MOB-02', `kéo 80% bán kính → chạy 220 px/s ± 1%; đế joystick hiện tại điểm chạm`, Math.abs(rn.v - 220) <= 2.2 && rn.irregular === 0 && rn.steps >= 15 && rn.base?.vis && Math.abs(rn.base.x + rn.base.w / 2 - jx) <= 4 && Math.abs(rn.base.y + rn.base.h / 2 - jy) <= 4, `${fmtMotion(rn)}; đế ${JSON.stringify(rn.base)}; núm ${JSON.stringify(rn.knob)}`);
    const lf = await drag(-0.80 * R, 0, 1000);
    check('MOB-02', 'kéo trái 80% → chạy trái −220 px/s ± 1%', Math.abs(lf.v + 220) <= 2.2 && lf.irregular === 0, fmtMotion(lf));
    const out = await drag(3 * R, 0, 1000);
    check('MOB-02', 'kéo ra ngoài bán kính (3R, sang nửa phải) → vẫn chạy tới khi nhả', Math.abs(out.v - 220) <= 2.2 && out.irregular === 0, fmtMotion(out));
    const vert = await drag(0, -0.9 * R, 800);
    check('MOB-02', 'kéo dọc → không di chuyển (GĐ1 chỉ dùng thành phần ngang)', vert.step === 0 && Math.abs(vert.avg) < 1, fmtMotion(vert));
    const stop = await motion(page, 500);
    check('MOB-02', 'nhả joystick → dừng', stop.step === 0 && Math.abs(stop.avg) < 1, fmtMotion(stop));
    const y0 = (await dbg(page)).self.server.y; let minY = y0;
    await touch('touchStart', [{ x: jx, y: jy, id: 1 }]); await touch('touchMove', [{ x: jx + 0.8 * R, y: jy, id: 1 }]); await sleep(300);
    await touch('touchMove', [{ x: jx + 0.8 * R, y: jy, id: 1 }, { x: b.x + b.w / 2, y: b.y + b.h / 2, id: 2 }]);
    for (let i = 0; i < 20; i++) { await sleep(30); minY = Math.min(minY, (await dbg(page)).self.server.y); }
    await touch('touchMove', [{ x: jx + 0.8 * R, y: jy, id: 1 }]);
    const stillRun = await motion(page, 500); await touch('touchEnd', []); await sleep(800);
    check('MOB-03', 'giữ joystick + chạm btn-jump (đa chạm) → vừa chạy vừa nhảy', y0 - minY > 60 && Math.abs(stillRun.v - 220) <= 2.2, `cao ${(y0 - minY).toFixed(0)} px, vẫn chạy: ${fmtMotion(stillRun)}`);
    const tap = await jumpPeak(page, async () => { await touch('touchStart', [{ x: b.x + b.w / 2, y: b.y + b.h / 2, id: 5 }]); await touch('touchEnd', []); });
    check('MOB-03', 'chạm nhanh btn-jump vẫn nhảy (A-230)', tap.step > 60, `đỉnh ${tap.step.toFixed(0)} px`);
    const mb = ui['btn-menu'];
    await touch('touchStart', [{ x: mb.x + mb.w / 2, y: mb.y + mb.h / 2, id: 6 }]); await touch('touchEnd', []); await sleep(400);
    const menuIds = await page.evaluate(() => [...(document.querySelector('[data-testid="touch-menu"]')?.querySelectorAll('[data-testid]') ?? [])].map((e) => e.getAttribute('data-testid')).filter((x) => x.startsWith('hud-btn')));
    await page.screenshot({ path: join(SHOTS, 'touch_menu_open.png') });
    const menuR = { menu: await rect(page, 'touch-menu'), tr: await rect(page, 'hud-top-right'), jump: await rect(page, 'btn-jump'), tl: await rect(page, 'hud-top-left') };
    check('MOB-01', 'btn-menu mở touch-menu chứa đúng hud-btn-character, hud-btn-world-map; không chồng phần tử khác (A-226, A-264)', JSON.stringify(menuIds.sort()) === JSON.stringify(['hud-btn-character', 'hud-btn-world-map']) && overlaps(menuR).length === 0, `${JSON.stringify(menuIds)}; ${overlaps(menuR).join('; ') || 'không chồng'}`);
    const cr = await rect(page, 'hud-btn-character');
    if (cr?.vis) { await touch('touchStart', [{ x: cr.x + cr.w / 2, y: cr.y + cr.h / 2, id: 7 }]); await touch('touchEnd', []); await sleep(400); }
    const ci = await rect(page, 'character-info-window'); const menuAfter = await rect(page, 'touch-menu');
    await page.screenshot({ path: join(SHOTS, 'touch_character_info.png') });
    await page.getByTestId('character-info-window-close').click().catch(() => {}); await sleep(300);
    check('MOB-01', 'chọn Thông tin trong touch-menu → mở character-info-window, menu đóng', ci?.vis && !menuAfter?.vis, `cửa sổ=${ci?.vis}; menu còn=${menuAfter?.vis}`);
    if (fsEnabled && ui['btn-fullscreen']?.vis) {
      await page.getByTestId('btn-fullscreen').click(); await sleep(600);
      const inFs = await page.evaluate(() => document.fullscreenElement != null);
      await page.getByTestId('btn-fullscreen').click().catch(() => {}); await sleep(600);
      const outFs = await page.evaluate(() => document.fullscreenElement == null);
      check('MOB-08', 'bấm btn-fullscreen → vào toàn màn hình thật, bấm lại → thoát', inFs && outFs, `vào=${inFs}, thoát=${outFs}`);
    }
    const nav0 = await page.evaluate(() => performance.timeOrigin);
    await page.setViewportSize({ width: 375, height: 812 }); await sleep(800);
    const ovp = await rect(page, 'rotate-device-overlay');
    const x0 = (await dbg(page)).self.predicted.x;
    await touch('touchStart', [{ x: 100, y: 600, id: 8 }]); await touch('touchMove', [{ x: 100 + 0.8 * R, y: 600, id: 8 }]); await sleep(600); await touch('touchEnd', []);
    const lockedMove = (await dbg(page)).self.predicted.x - x0;
    await page.screenshot({ path: join(SHOTS, 'touch_portrait_375x812.png') });
    check('MOB-05', 'màn dọc 375×812 → rotate-device-overlay; điều khiển cảm ứng bị khoá (A-228)', ovp?.vis && Math.abs(lockedMove) < 2, `${JSON.stringify(ovp)}; đi được ${lockedMove.toFixed(1)} px khi overlay hiện`);
    await page.setViewportSize({ width: 740, height: 360 }); await sleep(800);
    const nav1 = await page.evaluate(() => performance.timeOrigin);
    const back = await dbg(page); const ov2 = await rect(page, 'rotate-device-overlay');
    check('MOB-05', 'xoay lại ngang: không tải lại trang, vẫn trong game, overlay tắt', nav0 === nav1 && back?.connection === 'active' && !ov2?.vis, `timeOrigin ${nav0 === nav1 ? 'không đổi' : 'đổi'}, connection=${back?.connection}`);
    check('UI-05', 'cảm ứng: không lỗi console/pageerror; 401 chỉ ở /api/auth/refresh', errors.length === 0 && unauth.every((x) => new URL(x, 'http://x').pathname === '/api/auth/refresh'), `${errors.slice(0, 4).join(' | ')}; 401: ${unauth.join(',') || 'không'}`);
    await ctx.close();

    const ctxD = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const pd = await ctxD.newPage(); await enterGame(pd, await player());
    const desk = Object.fromEntries(await Promise.all(['joystick', 'btn-jump', 'btn-menu', 'btn-fullscreen', 'hud-btn-character', 'hud-btn-world-map'].map(async (id) => [id, (await rect(pd, id))?.vis ?? false])));
    check('MOB-01', 'desktop chuột: không joystick, btn-jump, btn-menu, btn-fullscreen; có hàng nút desktop', !desk.joystick && !desk['btn-jump'] && !desk['btn-menu'] && !desk['btn-fullscreen'] && desk['hud-btn-character'] && desk['hud-btn-world-map'], JSON.stringify(desk));
    await pd.setViewportSize({ width: 375, height: 812 }); await sleep(600);
    const dov = await rect(pd, 'rotate-device-overlay');
    check('MOB-05', 'cửa sổ desktop hẹp dạng dọc: không hiện rotate-device-overlay (A-228)', !dov?.vis, JSON.stringify(dov));
    await ctxD.close();
  }
} finally {
  await browser.close();
}
writeFileSync(opt('--out', 'm3-ui.json'), JSON.stringify(results, null, 2));
const fail = results.filter((r) => r.ok === false).length; const look = results.filter((r) => r.ok === null).length;
console.log(`\n${results.length - fail - look} đạt, ${fail} lỗi, ${look} cần xem bằng mắt`);
process.exit(fail ? 1 : 0);
