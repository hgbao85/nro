#!/usr/bin/env node
// QA – kiểm lý do kỹ thuật của các ngoại lệ trình duyệt ở A-350: Web Audio, CDP (Input.dispatchTouchEvent),
// overscroll-behavior, fullscreen, pointer coarse trên Chromium/Firefox/WebKit của Playwright (máy Windows này).
//   node qa/e2e/m4-browser-caps.mjs [--out m4-browser-caps.json]
import { writeFileSync } from 'node:fs';
import { chromium, firefox, webkit } from '@playwright/test';

const out = {};
for (const [name, bt] of [['chromium', chromium], ['firefox', firefox], ['webkit', webkit]]) {
  const b = await bt.launch();
  try {
    const ctx = await b.newContext({ hasTouch: true, isMobile: name !== 'firefox', viewport: { width: 740, height: 360 } });
    const page = await ctx.newPage();
    await page.setContent('<html><body style="height:2000px">x</body></html>');
    const caps = await page.evaluate(() => ({
      audioContext: typeof window.AudioContext !== 'undefined' || typeof window.webkitAudioContext !== 'undefined',
      overscroll: CSS.supports('overscroll-behavior', 'none'),
      fullscreenEnabled: document.fullscreenEnabled ?? null,
      pointerCoarse: matchMedia('(pointer: coarse)').matches,
      userAgent: navigator.userAgent.slice(0, 120),
    }));
    let cdp = false;
    try { const s = await ctx.newCDPSession(page); await s.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 10, y: 10 }] }); cdp = true; } catch (e) { cdp = `không: ${String(e.message).slice(0, 80)}`; }
    out[name] = { ...caps, cdpTouch: cdp, version: b.version() };
  } finally { await b.close(); }
}
console.log(JSON.stringify(out, null, 2));
writeFileSync(process.argv[process.argv.indexOf('--out') + 1] ?? 'm4-browser-caps.json', JSON.stringify(out, null, 2));
