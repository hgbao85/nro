#!/usr/bin/env node
// QA – bộ ảnh duyệt mỹ thuật nhân vật D-48 (Q-04) cho smoke M3. Chạy từ gốc bản checkout, client Vite dev đang chạy:
//   node qa/e2e/d48-art.mjs --client http://localhost:15173 --api http://127.0.0.1:13000 \
//        --shots docs/qa/screens/m3 --all <thư mục ngoài repo cho 288 ảnh> [--only ui,sheet,anim,iou] [--out d48.json]
// ui    : chụp preview `char-create-preview` qua UI thật cho đủ 288 tổ hợp (3 tộc × 2 giới × 4 tóc × 4 màu tóc × 3 màu áo),
//         reduced-motion để đứng ở frame 0; 72 tổ hợp màu tóc 0 chép vào --shots (như bộ M2), cả 288 vào --all.
// sheet : bảng tổng hợp mỗi tộc (hàng = giới × kiểu tóc, cột = màu tóc × màu áo) + lineup IDLE 3 tộc × 2 giới × 4 tóc.
// anim  : bảng mọi frame IDLE/WALK/RUN/JUMP/FALL mỗi tộc (giới × kiểu tóc, màu 0).
// iou   : IoU bóng đen nam~nữ cùng tộc cùng kiểu tóc và giữa các tộc (đối chiếu A-185, A-283).
// sheet/anim/iou vẽ bằng chính hàm preview của client (import module qua Vite dev): cùng pixel với preview (contract C4).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { api, sleep, uid } from '../lib/http.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const CLIENT = opt('--client', 'http://localhost:15173');
const A = api(opt('--api', 'http://127.0.0.1:13000'), { origin: CLIENT });
const SHOTS = opt('--shots', 'd48-shots'); const ALL = opt('--all', join(SHOTS, 'all'));
const ONLY = opt('--only', 'ui,sheet,anim,iou').split(',');
mkdirSync(SHOTS, { recursive: true }); mkdirSync(ALL, { recursive: true });
const RACES = ['HUMAN', 'SPIRIT', 'BLOOD']; const GENDERS = ['MALE', 'FEMALE'];
const out = { ui: [], iou: null };

const tv = (await A.get('/api/public/terms')).json?.version;
const u = { username: `qa_art_${uid()}`, email: `qa-art-${uid()}@dw.test`, password: 'Qa-pass-' + uid() + uid() };
if ((await A.post('/api/auth/register', { ...u, acceptTerms: true, termsVersion: tv })).status !== 201) throw new Error('đăng ký lỗi');

const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto(CLIENT + '/');
  await page.getByTestId('login-username').waitFor({ timeout: 60_000 });
  await page.getByTestId('login-username').fill(u.username); await page.getByTestId('login-password').fill(u.password);
  await page.getByTestId('login-submit').click();
  await page.getByTestId('char-create-screen').waitFor({ timeout: 30_000 });

  if (ONLY.includes('ui')) {
    const preview = page.getByTestId('char-create-preview');
    let n = 0;
    for (const race of RACES) for (const g of GENDERS) for (let h = 0; h < 4; h++) for (let c = 0; c < 4; c++) for (let o = 0; o < 3; o++) {
      await page.getByTestId(`char-create-race-${race.toLowerCase()}`).click();
      await page.getByTestId(`char-create-gender-${g.toLowerCase()}`).click();
      await page.getByTestId(`char-create-hair-style-${h}`).click();
      await page.getByTestId(`char-create-hair-color-${c}`).click();
      await page.getByTestId(`char-create-outfit-color-${o}`).click();
      await sleep(60);
      const name = `${race.toLowerCase()}_${g.toLowerCase()}_h${h}_c${c}_o${o}.png`;
      const buf = await preview.screenshot({ animations: 'disabled' });
      writeFileSync(join(ALL, name), buf);
      if (c === 0) writeFileSync(join(SHOTS, name), buf);
      out.ui.push({ name, key: await preview.getAttribute('data-texture-key') });
      n++;
    }
    const keys = new Set(out.ui.map((x) => x.key));
    console.log(`ui: chụp ${n} tổ hợp; ${keys.size} texture key khác nhau`);
  }

  if (ONLY.some((o) => ['sheet', 'anim', 'iou'].includes(o))) {
    await page.evaluate(async () => { window.__qaArt = await import('/src/game/assets/procedural/index.ts'); });
    const shot = async (name, html) => {
      const p = await ctx.newPage();
      await p.setContent(`<html><body style="margin:0;background:#3a3f4a;font:12px sans-serif;color:#eee">${html}</body></html>`);
      await p.locator('#sheet').screenshot({ path: join(SHOTS, name) }); await p.close();
    };
    // Vẽ lưới bằng hàm preview trong trang client, trả data URL.
    const grid = (spec) => page.evaluate((sp) => {
      const P = window.__qaArt; const cell = 32 * sp.scale + 4;
      const cv = document.createElement('canvas'); cv.width = sp.cols.length * cell + 150; cv.height = sp.rows.length * cell + 24;
      const ctx = cv.getContext('2d'); ctx.fillStyle = '#3a3f4a'; ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.fillStyle = '#eee'; ctx.font = '11px sans-serif';
      sp.cols.forEach((c, j) => ctx.fillText(c.label, 150 + j * cell + 2, 14));
      sp.rows.forEach((r, i) => {
        ctx.fillStyle = '#eee'; ctx.fillText(r.label, 4, 24 + i * cell + cell / 2);
        sp.cols.forEach((c, j) => {
          const a = { ...r.a, ...c.a }; const tmp = document.createElement('canvas');
          P.drawCharacterPreview(tmp, a.race, { gender: a.gender, hairStyle: a.hairStyle, hairColor: a.hairColor, outfitColor: a.outfitColor }, { anim: a.anim ?? 'IDLE', frame: a.frame ?? 0, scale: sp.scale });
          ctx.drawImage(tmp, 150 + j * cell, 20 + i * cell);
        });
      });
      return cv.toDataURL('image/png');
    }, spec);
    if (ONLY.includes('sheet')) {
      for (const race of RACES) {
        const rows = GENDERS.flatMap((g) => [0, 1, 2, 3].map((h) => ({ label: `${g === 'MALE' ? 'nam' : 'nữ'} tóc ${h}`, a: { race, gender: g, hairStyle: h } })));
        const cols = [0, 1, 2, 3].flatMap((c) => [0, 1, 2].map((o) => ({ label: `c${c} o${o}`, a: { hairColor: c, outfitColor: o } })));
        await shot(`_sheet_${race.toLowerCase()}.png`, `<img id="sheet" src="${await grid({ scale: 3, rows, cols })}">`);
      }
      const rows = RACES.flatMap((race) => GENDERS.map((g) => ({ label: `${race} ${g === 'MALE' ? 'nam' : 'nữ'}`, a: { race, gender: g, hairColor: 0, outfitColor: 0 } })));
      const cols = [0, 1, 2, 3].map((h) => ({ label: `tóc ${h}`, a: { hairStyle: h } }));
      await shot('_lineup_idle.png', `<img id="sheet" src="${await grid({ scale: 6, rows, cols })}">`);
      console.log('sheet: xong 3 bảng tộc + lineup');
    }
    if (ONLY.includes('anim')) {
      const info = await page.evaluate(() => ['IDLE', 'WALK', 'RUN', 'JUMP', 'FALL'].map((a) => [a, window.__qaArt.previewAnimInfo(a).frames]));
      const cols = info.flatMap(([anim, n]) => Array.from({ length: n }, (_, f) => ({ label: `${anim.toLowerCase()}${f}`, a: { anim, frame: f } })));
      for (const race of RACES) {
        const rows = GENDERS.flatMap((g) => [0, 1, 2, 3].map((h) => ({ label: `${g === 'MALE' ? 'nam' : 'nữ'} tóc ${h}`, a: { race, gender: g, hairStyle: h, hairColor: 0, outfitColor: 0 } })));
        await shot(`_anim_${race.toLowerCase()}.png`, `<img id="sheet" src="${await grid({ scale: 3, rows, cols })}">`);
      }
      console.log('anim: xong 3 bảng animation');
    }
    if (ONLY.includes('iou')) {
      out.iou = await page.evaluate(() => {
        const P = window.__qaArt; const anims = ['IDLE', 'WALK', 'RUN', 'JUMP', 'FALL'];
        const frames = anims.flatMap((a) => Array.from({ length: P.previewAnimInfo(a).frames }, (_, f) => [a, f]));
        const mask = (race, gender, h, a, f) => { const img = P.characterPreviewFrame(race, { gender, hairStyle: h, hairColor: 0, outfitColor: 0 }, a, f); const m = new Uint8Array(img.width * img.height); for (let i = 0; i < m.length; i++) m[i] = img.data[i * 4 + 3] > 0 ? 1 : 0; return m; };
        const iou = (x, y) => { let i = 0, un = 0; for (let k = 0; k < x.length; k++) { i += x[k] & y[k]; un += x[k] | y[k]; } return un ? i / un : 1; };
        const races = ['HUMAN', 'SPIRIT', 'BLOOD']; const res = { sameRaceMF: {}, crossRace: {} };
        for (const r of races) for (let h = 0; h < 4; h++) {
          const v = frames.map(([a, f]) => iou(mask(r, 'MALE', h, a, f), mask(r, 'FEMALE', h, a, f)));
          res.sameRaceMF[`${r} tóc ${h}`] = { avg: +(v.reduce((s, x) => s + x, 0) / v.length).toFixed(3), max: +Math.max(...v).toFixed(3), idle0: +v[0].toFixed(3) };
        }
        for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) for (const g of ['MALE', 'FEMALE']) {
          const v = [];
          for (let h1 = 0; h1 < 4; h1++) for (let h2 = 0; h2 < 4; h2++) for (const [a, f] of frames) v.push(iou(mask(races[i], g, h1, a, f), mask(races[j], g, h2, a, f)));
          res.crossRace[`${races[i]}~${races[j]} ${g}`] = { avg: +(v.reduce((s, x) => s + x, 0) / v.length).toFixed(3), max: +Math.max(...v).toFixed(3) };
        }
        return res;
      });
      console.log('iou nam~nữ cùng tộc:', JSON.stringify(out.iou.sameRaceMF));
      console.log('iou giữa các tộc:', JSON.stringify(out.iou.crossRace));
    }
  }
  await ctx.close();
} finally {
  await browser.close();
}
writeFileSync(opt('--out', 'd48.json'), JSON.stringify(out, null, 2));
