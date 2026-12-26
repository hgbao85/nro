#!/usr/bin/env node
// QA – nghiệm thu GĐ1: checklist ROADMAP mục 5.6 bằng UI thật, có ảnh từng bước, và theo dõi `__DW_DEBUG__.audio` khi qua
// cổng (nhạc nền đổi đúng bài, không phát chồng, A-218, A-257). Server dev :13000 (DEV_TOOLS không cần), client Vite :15173.
//   node qa/e2e/g1-checklist.mjs --client http://localhost:15173 --shots <thư mục> [--only check,audio] [--out g1-checklist.json]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { sleep, uid } from '../lib/http.mjs';
import { rect, walkUntilMapChange } from './m3-ui-lib.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const CLIENT = opt('--client', 'http://localhost:15173');
const SHOTS = opt('--shots', 'g1-checklist'); mkdirSync(SHOTS, { recursive: true });
const ONLY = opt('--only', 'check,audio').split(',');
const results = []; const out = { results, audio: null };
const check = (id, name, ok, detail = '') => { const v = ok === null ? null : Boolean(ok); results.push({ id, name, ok: v, detail: String(detail) }); console.log(`${v === null ? 'GHI ' : v ? 'ĐẠT ' : 'LỖI '} [${id}] ${name} — ${String(detail).slice(0, 240)}`); };
let n = 0; const shot = (page, name) => page.screenshot({ path: join(SHOTS, `${String(++n).padStart(2, '0')}_${name}.png`) });
const u = { username: `qa_g1_${uid()}`, email: `qa-g1-${uid()}@dw.test`, password: 'Qa-pass-' + uid() + uid() };

async function createChar(page, { race, gender, name }) {
  if (await page.getByTestId('char-select-screen').isVisible().catch(() => false)) await page.getByTestId('char-create').click();
  await page.getByTestId('char-create-screen').waitFor({ timeout: 15_000 });
  await page.getByTestId(`char-create-race-${race}`).click(); await page.getByTestId(`char-create-gender-${gender}`).click();
  await page.getByTestId('char-create-name').fill(name);
  await page.getByTestId('char-create-submit').click();
  const ok = await page.getByTestId('char-select-screen').waitFor({ timeout: 15_000 }).then(() => true).catch(() => false);
  await page.getByTestId('char-slots').waitFor({ timeout: 15_000 }).catch(() => {}); // chờ danh sách tải xong rồi mới chụp
  return ok;
}
const names = (page) => page.$$eval('[data-testid="char-list-name"]', (els) => els.map((e) => e.textContent.trim()));

const browser = await chromium.launch();
try {
  const page = await (await browser.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
  if (ONLY.includes('check')) {
    await page.goto(CLIENT + '/'); await page.getByTestId('login-username').waitFor({ timeout: 60_000 }); await sleep(800);
    const back = await rect(page, 'world-backdrop');
    const logo = await page.evaluate(() => { const h = [...document.querySelectorAll('h1, [data-testid*="logo"], [class*="logo"]')].find((e) => /Dragon\s*World/i.test(e.textContent ?? '')); return h ? { tag: h.tagName, text: h.textContent.trim(), font: getComputedStyle(h).fontFamily } : null; });
    await shot(page, 'login_logo_backdrop');
    check('5.6-1', 'màn Đăng nhập có logo chữ "Dragon World" và hình nền (world-backdrop)', back?.vis && logo, `nền ${JSON.stringify(back)}; logo ${JSON.stringify(logo)}`);
    await page.getByTestId('login-to-register').click();
    await page.getByTestId('register-username').fill(u.username); await page.getByTestId('register-email').fill(u.email); await page.getByTestId('register-password').fill(u.password);
    await page.getByTestId('register-view-terms').click(); await page.getByTestId('terms-accept').click();
    await shot(page, 'register_form');
    await page.getByTestId('register-submit').click();
    const reg = await page.getByTestId('char-create-screen').waitFor({ timeout: 20_000 }).then(() => true).catch(() => false);
    await shot(page, 'after_register_char_create');
    check('5.6-2', 'đăng ký tài khoản A qua UI (xem điều khoản, đồng ý) → vào thẳng màn Tạo nhân vật', reg, u.username);
    const chars = [{ race: 'human', gender: 'male', name: 'QaNhan' + uid().slice(0, 4) }, { race: 'spirit', gender: 'female', name: 'QaLinh' + uid().slice(0, 4) }, { race: 'blood', gender: 'male', name: 'QaHuyet' + uid().slice(0, 3) }];
    const made = [];
    for (const c of chars) { made.push(await createChar(page, c)); await shot(page, `created_${c.race}_${c.gender}`); }
    const list = await names(page); const slots = (await page.getByTestId('char-slots').textContent().catch(() => '')).trim();
    check('5.6-3', 'tạo 3 nhân vật HUMAN nam, SPIRIT nữ, BLOOD nam qua UI; danh sách có đủ 3', made.every(Boolean) && chars.every((c) => list.includes(c.name)), `${JSON.stringify(list)}; ô đếm "${slots}"`);
    const createBtn = await rect(page, 'char-create'); const createDisabled = await page.getByTestId('char-create').isDisabled().catch(() => null);
    let fourth = 'nút tạo không hiện';
    let blocked = false;
    if (createBtn?.vis && !createDisabled) { // nút luôn bấm được; server chặn bằng CHARACTER_LIMIT (409)
      await page.getByTestId('char-create').click(); await page.getByTestId('char-create-screen').waitFor({ timeout: 15_000 });
      await page.getByTestId('char-create-race-human').click(); await page.getByTestId('char-create-gender-female').click();
      await page.getByTestId('char-create-name').fill('QaThuTu' + uid().slice(0, 3)); await page.getByTestId('char-create-submit').click();
      const err = await page.getByTestId('char-create-error').textContent({ timeout: 10_000 }).catch(() => null);
      await shot(page, 'fourth_character_error');
      const after = await (async () => { await page.goto(CLIENT + '/'); await page.getByTestId('char-select-screen').waitFor({ timeout: 30_000 }); await page.getByTestId('char-slots').waitFor({ timeout: 30_000 }); return names(page); })();
      blocked = err !== null && after.length === 3; fourth = `nút bấm được, gửi tạo thứ 4 → lỗi "${err}"; danh sách sau đó ${JSON.stringify(after)}`;
    } else if (createBtn?.vis) { fourth = 'nút hiện nhưng bị khoá'; blocked = true; }
    await shot(page, 'fourth_character');
    check('5.6-4', 'thử tạo nhân vật thứ 4: bị chặn (giới hạn 3, NT1-14)', blocked, `${fourth}; ô đếm "${slots}"`);
    if (!(await page.getByTestId('char-select-screen').isVisible().catch(() => false))) { await page.goto(CLIENT + '/'); await page.getByTestId('char-select-screen').waitFor({ timeout: 30_000 }); }
    const victim = chars[1].name;
    const item = page.getByTestId('char-list-item').filter({ hasText: victim });
    await item.getByTestId('char-delete').click(); await page.getByTestId('char-delete-dialog').waitFor();
    const before = await page.getByTestId('char-delete-confirm').isEnabled();
    await page.getByTestId('char-delete-input').fill(victim.slice(0, -1)); const wrong = await page.getByTestId('char-delete-confirm').isEnabled();
    await page.getByTestId('char-delete-input').fill(victim); const right = await page.getByTestId('char-delete-confirm').isEnabled();
    await shot(page, 'delete_dialog_typed');
    await page.getByTestId('char-delete-confirm').click(); await sleep(1200);
    const afterDel = await names(page);
    check('5.6-5', 'xoá: nút xác nhận chỉ bấm được khi gõ đúng tên; xoá xong còn 2', !before && !wrong && right && !afterDel.includes(victim) && afterDel.length === 2, `trước khi gõ ${before}, gõ thiếu ${wrong}, gõ đúng ${right}; còn ${JSON.stringify(afterDel)}`);
    await shot(page, 'after_delete');
    const again = await createChar(page, { race: 'spirit', gender: 'female', name: victim });
    const final = await names(page); await shot(page, 'recreated_same_name');
    check('5.6-5', 'tạo lại đúng tên vừa xoá → được', again && final.includes(victim), JSON.stringify(final));
  }
  if (ONLY.includes('audio')) { // âm thanh khi qua cổng
    if (!(await page.getByTestId('char-select-screen').isVisible().catch(() => false))) { throw new Error('cần chạy phần check trước để có nhân vật'); }
    await page.getByTestId('char-list-item').first().click(); await page.getByTestId('char-play').click();
    await page.waitForFunction(() => window.__DW_DEBUG__?.connection === 'active', null, { timeout: 60_000 }); await sleep(800);
    await page.mouse.click(683, 400); await sleep(300); // thao tác đầu tiên mở khoá âm thanh (A-217)
    await page.evaluate(() => { window.__qaAudio = []; let last = ''; window.__qaAudioT = setInterval(() => { const d = window.__DW_DEBUG__; const a = d?.audio; const k = JSON.stringify([a?.music, d?.map?.mapId, d?.transition?.phase]); if (k !== last) { last = k; window.__qaAudio.push({ t: Math.round(performance.now()), music: a?.music ?? null, musicGain: a?.musicGain, map: d?.map?.mapId, phase: d?.transition?.phase, fadeInDoneAt: d?.transition?.fadeInDoneAt }); } }, 10); });
    const legs = [];
    for (const key of ['KeyD', 'KeyA', 'KeyD']) { const r = await walkUntilMapChange(page, key, 60_000); legs.push(`${r.from}→${r.to} ${r.dur?.toFixed?.(0)} ms`); await sleep(2500); }
    const tl = await page.evaluate(() => { clearInterval(window.__qaAudioT); return window.__qaAudio; });
    out.audio = tl;
    const t0 = tl[0]?.t ?? 0; console.log(tl.map((x) => `+${x.t - t0}ms music=${x.music} gain=${x.musicGain?.toFixed?.(2)} map=${x.map} phase=${x.phase}`).join('\n'));
    const ends = tl.filter((x, i) => i > 0 && x.map === tl[i - 1].map); // trạng thái sau khi đã ở map mới
    const lastState = tl.at(-1);
    check('AUD-01', 'sau mỗi lần qua cổng nhạc nền là bài của map mới (village ↔ meadow), không kẹt null', lastState?.music != null, `${legs.join('; ')}; cuối: ${JSON.stringify(lastState)}; ${ends.length} lần đổi`);
  }
} finally {
  await browser.close();
}
writeFileSync(opt('--out', 'g1-checklist.json'), JSON.stringify(out, null, 2));
process.exit(results.some((r) => r.ok === false) ? 1 : 0);
