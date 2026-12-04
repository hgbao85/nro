// QA – tiện ích HTTP cho script hộp đen: gọi REST, đọc cookie dw_rt, đổi IP nguồn qua host (127.0.0.1, [::1], IP LAN).
import { networkInterfaces } from 'node:os';

export function lanIp() {
  for (const list of Object.values(networkInterfaces())) {
    for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) return a.address;
  }
  return null;
}

/** Tạo client gọi API tới `base` (ví dụ http://127.0.0.1:13000). */
export function api(base, { origin } = {}) {
  async function call(method, path, { body, raw, token, cookie, headers = {}, noOrigin } = {}) {
    const h = { ...headers };
    if (body !== undefined || raw !== undefined) h['content-type'] = 'application/json';
    if (token) h.authorization = `Bearer ${token}`;
    if (cookie) h.cookie = `dw_rt=${cookie}`;
    if (origin && !noOrigin && !('origin' in h)) h.origin = origin;
    const t0 = performance.now();
    const res = await fetch(base + path, { method, headers: h, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)) });
    const ms = performance.now() - t0;
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { /* không phải JSON */ }
    const setCookies = res.headers.getSetCookie();
    const rt = setCookies.find((c) => c.startsWith('dw_rt='));
    return { status: res.status, json, text, ms, headers: res.headers, setCookie: rt ?? null, cookie: rt ? rt.slice(6).split(';')[0] : null };
  }
  return {
    get: (p, o) => call('GET', p, o),
    post: (p, body, o = {}) => call('POST', p, { ...o, body }),
    postRaw: (p, raw, o = {}) => call('POST', p, { ...o, raw }),
    del: (p, body, o = {}) => call('DELETE', p, { ...o, body }),
  };
}

export function cookieAttrs(setCookie) {
  const parts = (setCookie ?? '').split(';').map((s) => s.trim());
  const attrs = {};
  for (const p of parts.slice(1)) { const [k, v] = p.split('='); attrs[k.toLowerCase()] = v ?? true; }
  return attrs;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const uid = () => Math.random().toString(36).slice(2, 8);
