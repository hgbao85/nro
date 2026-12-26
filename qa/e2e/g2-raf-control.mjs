#!/usr/bin/env node
// QA – phép đối chứng cho NT1-23 vế (c) (QA-P1-18): cùng Chromium và cùng cấu hình project `perf` (channel 'chromium',
// headless mới, GPU; thiết bị 'Desktop Chrome'), hai trang KHÔNG có game ở hai context của cùng một trình duyệt, mỗi trang
// chỉ chạy rAF và xoá một canvas WebGL 1280×720 mỗi khung. Nếu trang trống cũng đứng hình cùng lúc thì nguyên nhân nằm
// ngoài game. Ghi mỗi giây số lượt rAF, mọi khoảng rAF ≥ 40 ms (mốc epoch), rồi tìm khoảng khựng trùng nhau ở hai trang.
//   node qa/e2e/g2-raf-control.mjs [--minutes 30] [--out g2-raf-control.json]
import { writeFileSync } from 'node:fs';
import { chromium, devices } from '@playwright/test';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const MINUTES = Number(opt('--minutes', '30'));
const PAGE = `<!doctype html><html><body style="margin:0;background:#000"><canvas id="c" width="1280" height="720"></canvas><script>
const gl = document.getElementById('c').getContext('webgl'); const s = { perSec: [], gaps: [], frames: 0, renderer: null };
const dbg = gl.getExtension('WEBGL_debug_renderer_info'); s.renderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
let last = null, secStart = null, secCount = 0;
function frame() {
  const t = performance.now();
  if (last !== null) { const g = t - last; if (g >= 40) s.gaps.push({ ms: Math.round(g * 10) / 10, endEpoch: performance.timeOrigin + t }); }
  if (secStart === null) secStart = t;
  while (t - secStart >= 1000) { s.perSec.push(secCount); secCount = 0; secStart += 1000; }
  secCount++; s.frames++; last = t;
  const k = (s.frames % 120) / 120; gl.clearColor(k, 0.2, 1 - k, 1); gl.clear(gl.COLOR_BUFFER_BIT);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame); window.__ctl = s;
</script></body></html>`;

const browser = await chromium.launch({ channel: 'chromium', headless: true });
try {
  const pages = [];
  for (const label of ['A', 'B']) {
    const ctx = await browser.newContext({ ...devices['Desktop Chrome'] });
    const p = await ctx.newPage(); await p.setContent(PAGE); pages.push({ label, p });
  }
  const t0 = Date.now(); console.log(`đối chứng ${MINUTES} phút, bắt đầu ${new Date(t0).toISOString()}`);
  while (Date.now() - t0 < MINUTES * 60_000) { await new Promise((r) => setTimeout(r, 60_000)); console.log(`  ${Math.round((Date.now() - t0) / 60_000)} phút`); }
  const res = {};
  for (const { label, p } of pages) res[label] = await p.evaluate(() => window.__ctl);
  const per = (l) => res[l].perSec.slice(1); // bỏ giây đầu (đang khởi động)
  const sum = (l) => {
    const ps = per(l); const sorted = [...ps].sort((a, b) => a - b);
    return { renderer: res[l].renderer, seconds: ps.length, rafPerSecMedian: sorted[Math.floor(sorted.length / 2)], rafPerSecMin: sorted[0], windowsUnder55: ps.filter((x) => x < 55).length, gaps40: res[l].gaps.length, gaps200: res[l].gaps.filter((g) => g.ms >= 200).length, longestGapMs: Math.max(0, ...res[l].gaps.map((g) => g.ms)) };
  };
  const shared = [];
  for (const a of res.A.gaps) for (const b of res.B.gaps) {
    const [as, ae, bs, be] = [a.endEpoch - a.ms, a.endEpoch, b.endEpoch - b.ms, b.endEpoch];
    const ov = Math.min(ae, be) - Math.max(as, bs); if (ov > 0) shared.push({ aMs: a.ms, bMs: b.ms, overlapMs: Math.round(ov), atUtc: new Date(Math.max(as, bs)).toISOString() });
  }
  const out = { minutes: MINUTES, startedAt: new Date(t0).toISOString(), A: sum('A'), B: sum('B'), sharedGapsOver40: shared.length, sharedGapsOver200: shared.filter((x) => x.overlapMs >= 200).length, sharedWorst: shared.sort((x, y) => y.overlapMs - x.overlapMs).slice(0, 10), raw: { A: { perSec: res.A.perSec, gaps: res.A.gaps }, B: { perSec: res.B.perSec, gaps: res.B.gaps } } };
  writeFileSync(opt('--out', 'g2-raf-control.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify({ A: out.A, B: out.B, sharedGapsOver40: out.sharedGapsOver40, sharedGapsOver200: out.sharedGapsOver200, sharedWorst: out.sharedWorst.slice(0, 3) }, null, 1));
} finally { await browser.close(); }
