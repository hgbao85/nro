// QA – hàm dùng chung cho qa/e2e/m3-ui.mjs (đọc __DW_DEBUG__, đo tốc độ theo tick server, đo CPU, hình học phần tử).
import os from 'node:os';
import { sleep } from '../lib/http.mjs';

/** Mức bận CPU (%) của cả máy giữa hai lần lấy mẫu os.cpus() (chạy được trên Windows, khác os.loadavg). */
export const cpuSnap = () => os.cpus().map((c) => ({ ...c.times }));
export function cpuBusy(a, b) {
  let idle = 0; let total = 0;
  a.forEach((t, i) => {
    const u = b[i]; if (!u) return;
    const d = Object.keys(t).reduce((s, k) => s + (u[k] - t[k]), 0);
    total += d; idle += u.idle - t.idle;
  });
  return total > 0 ? Math.round(100 * (1 - idle / total)) : null;
}

export const dbg = (page) => page.evaluate(() => { const d = window.__DW_DEBUG__; return d ? JSON.parse(JSON.stringify(d)) : null; });
export const tickOf = (d) => d.latestSnapshotTick ?? d.tick;
export const mapOf = (d) => d?.map?.mapId ?? null;

/** Tốc độ ngang theo tick server: px/s = Δx mẫu server / (Δtick / 20). Kèm % CPU trong lúc đo. */
export async function speed(page, ms) {
  const c0 = cpuSnap(); const a = await dbg(page); await sleep(ms); const b = await dbg(page);
  const dt = (tickOf(b) - tickOf(a)) / 20;
  return { v: (b.self.server.x - a.self.server.x) / dt, dt, cpu: cpuBusy(c0, cpuSnap()) };
}

/**
 * Bắt mọi frame `world:snapshot` mà trình duyệt nhận qua WebSocket (CDP Network.webSocketFrameReceived), nên có đủ mọi tick
 * dù trang vẽ chậm (__DW_DEBUG__ chỉ cập nhật theo khung vẽ). Mẫu: [tick, x, y, ackSeq] của chính mình (PROTOCOL mục 5.7).
 */
const caps = new WeakMap();
async function capture(page) {
  let c = caps.get(page);
  if (!c) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    c = { on: false, buf: [] };
    cdp.on('Network.webSocketFrameReceived', ({ response }) => {
      if (!c.on) return;
      const p = response?.payloadData ?? '';
      const i = p.indexOf('["world:snapshot"');
      if (i < 0) return;
      try { const [, snap] = JSON.parse(p.slice(i)); c.buf.push([snap[0], snap[2][0], snap[2][1], snap[1]]); } catch { /* frame khác */ }
    });
    caps.set(page, c);
  }
  return c;
}
export const samplerStart = async (page) => { const c = await capture(page); c.buf = []; c.on = true; };
export const samplerStop = async (page) => { const c = await capture(page); c.on = false; return c.buf; };

/**
 * Đo chuyển động theo cách của A-275: chỉ dùng cặp mẫu cách đúng 1 tick; Δx của mỗi cặp phải là n bước nguyên
 * (0 ≤ n ≤ ΔackSeq). Bước cơ sở = Δx khác 0 nhỏ nhất hay gặp; tốc độ = bước × 20 input/s. Kèm trung bình thô và % CPU.
 */
export async function motion(page, ms) {
  const c0 = cpuSnap(); await samplerStart(page); await sleep(ms); const s = await samplerStop(page);
  const pairs = [];
  for (let i = 1; i < s.length; i++) if (s[i][0] - s[i - 1][0] === 1) pairs.push({ dx: s[i][1] - s[i - 1][1], dAck: s[i][3] - s[i - 1][3] });
  const freq = new Map();
  for (const p of pairs) if (Math.abs(p.dx) > 0.01) { const k = Math.abs(p.dx).toFixed(2); freq.set(k, (freq.get(k) ?? 0) + 1); }
  const step = Number([...freq.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0);
  const irregular = step > 0 ? pairs.filter((p) => { const n = Math.abs(p.dx) / step; return Math.abs(n - Math.round(n)) > 0.02 / step || Math.round(n) > Math.max(p.dAck, 0); }).length : pairs.filter((p) => Math.abs(p.dx) > 0.01).length;
  const span = s.length > 1 ? (s.at(-1)[0] - s[0][0]) / 20 : 0;
  const avg = span > 0 ? (s.at(-1)[1] - s[0][1]) / span : 0;
  const sign = Math.sign(avg) || 1;
  const steps = pairs.reduce((n, p) => n + (step > 0 ? Math.round(Math.abs(p.dx) / step) : 0), 0);
  return { v: sign * step * 20, step, pairs: pairs.length, steps, irregular, avg, samples: s.length, cpu: cpuBusy(c0, cpuSnap()) };
}
export const fmtMotion = (m) => `bước ${m.step} px (${m.v.toFixed(1)} px/s), ${m.steps} bước trong ${m.pairs} cặp 1 tick, ${m.irregular} cặp bất thường, trung bình thô ${m.avg.toFixed(1)} px/s, CPU ${m.cpu}%`;

/** Đỉnh nhảy: y dự đoán (self.recentStepY, A-229) và mọi mẫu server (bộ lấy mẫu trong trang). */
export async function jumpPeak(page, press) {
  const d0 = await dbg(page); const y0 = d0.self.server.y; let minStep = y0;
  await samplerStart(page);
  await press();
  for (let i = 0; i < 8; i++) {
    await sleep(120);
    for (const y of (await dbg(page)).self.recentStepY ?? []) minStep = Math.min(minStep, y);
  }
  const s = await samplerStop(page);
  await sleep(300);
  const minServer = Math.min(y0, ...s.map((x) => x[2]));
  return { server: y0 - minServer, step: y0 - minStep };
}

export const rect = (page, tid) => page.evaluate((id) => {
  const e = document.querySelector(`[data-testid="${id}"]`);
  if (!e) return null;
  const r = e.getBoundingClientRect(); const s = getComputedStyle(e);
  return { x: r.x, y: r.y, w: r.width, h: r.height, vis: s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0 };
}, tid);

export const attrs = (page, tid) => page.evaluate((id) => {
  const e = document.querySelector(`[data-testid="${id}"]`);
  if (!e) return null;
  return Object.fromEntries([...e.attributes].filter((a) => a.name.startsWith('data-') || a.name.startsWith('aria-') || a.name === 'role').map((a) => [a.name, a.value]).concat([['text', e.textContent?.trim().slice(0, 80) ?? '']]));
}, tid);

export const count = (page, sel) => page.evaluate((s) => document.querySelectorAll(s).length, sel);

/** Giữ phím hướng tới khi __DW_DEBUG__ báo map khác `fromMap`; kẹt thì nhảy. Trả debug cuối và thời gian. */
export async function walkUntilMapChange(page, key, timeoutMs = 45_000) {
  const start = await dbg(page); const fromMap = mapOf(start);
  await page.keyboard.down(key);
  let d = start; let lastX = d.self.server.x; const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    await sleep(150); d = await dbg(page);
    if (mapOf(d) !== fromMap) break;
    if (Math.abs(d.self.server.x - lastX) < 2) await page.keyboard.press('Space');
    lastX = d.self.server.x;
  }
  await page.keyboard.up(key);
  await page.waitForFunction((m) => {
    const x = window.__DW_DEBUG__; const t = x?.transition;
    return x?.map?.mapId !== m && t && t.fadeInDoneAt != null && t.fadeInDoneAt >= t.mapEnterAt;
  }, fromMap, { timeout: 10_000 }).catch(() => {});
  d = await dbg(page);
  const tr = d.transition ?? {};
  return { from: fromMap, to: mapOf(d), dur: tr.fadeInDoneAt - tr.mapEnterAt, tr, d };
}

/** Cặp hình chữ nhật chồng nhau (diện tích giao > 1 px²). */
export function overlaps(named) {
  const out = []; const list = Object.entries(named).filter(([, r]) => r?.vis);
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const [na, a] = list[i]; const [nb, b] = list[j];
    const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x); const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    if (w > 1 && h > 1) out.push(`${na}×${nb} ${w.toFixed(0)}×${h.toFixed(0)}`);
  }
  return out;
}

/** Đọc hằng joystick từ mã nguồn client (A-227: E2E và QA đọc từ đó, không chép số) để đối chiếu với tài liệu. */
export function joystickConsts(src) {
  const num = (n) => Number(src.match(new RegExp(`export const ${n}\\s*=\\s*([0-9.]+)`))?.[1]);
  return { radius: num('JOYSTICK_RADIUS_PX'), dead: num('JOYSTICK_DEAD_ZONE'), walk: num('JOYSTICK_WALK_THRESHOLD') };
}
