// QA – client Engine.IO v4 / Socket.IO v5 tối giản trên WebSocket có sẵn của Node 22 (không dependency).
// Cho phép gửi frame sai định dạng mà socket.io-client không cho gửi. Chỉ transport websocket, parser JSON mặc định.
// Gói Socket.IO: 0 CONNECT, 1 DISCONNECT, 2 EVENT, 3 ACK, 4 CONNECT_ERROR (mỗi gói đi trong gói engine.io "4" = MESSAGE).

/**
 * @param {string} base  ví dụ http://127.0.0.1:13000
 * @param {{ nsp?: string, path?: string, auth?: unknown, origin?: string }} opts
 */
export function connect(base, { nsp = '/game', path = '/socket.io', auth, origin } = {}) {
  const url = base.replace(/^http/, 'ws') + `${path}/?EIO=4&transport=websocket`;
  const ws = new WebSocket(url, origin ? { headers: { origin } } : undefined);
  const t0 = performance.now();
  const s = {
    events: [], // { t, name, data }
    connected: false, connectError: null, closed: null, sid: null,
    nextAck: 1, acks: new Map(), listeners: new Map(),
    ws,
  };
  const prefix = nsp === '/' ? '' : `${nsp},`;
  const push = (name, data) => {
    const e = { t: performance.now() - t0, name, data };
    s.events.push(e);
    for (const fn of s.listeners.get(name) ?? []) fn(data, e);
    for (const fn of s.listeners.get('*') ?? []) fn(name, data, e);
  };
  ws.addEventListener('message', (ev) => {
    const msg = String(ev.data);
    if (msg[0] === '0') { ws.send('40' + prefix + (auth === undefined ? '' : JSON.stringify(auth))); return; }
    if (msg === '2') { ws.send('3'); return; }
    if (msg[0] !== '4') return;
    const type = msg[1];
    let rest = msg.slice(2);
    if (prefix && rest.startsWith(prefix)) rest = rest.slice(prefix.length);
    const m = /^(\d*)([\s\S]*)$/.exec(rest);
    const id = m[1] ? Number(m[1]) : null;
    let body = null;
    try { body = m[2] ? JSON.parse(m[2]) : null; } catch { body = m[2]; }
    if (type === '0') { s.connected = true; s.sid = body?.sid ?? null; push('connect', body); }
    else if (type === '4') { s.connectError = body; push('connect_error', body); }
    else if (type === '1') push('server_disconnect', body);
    else if (type === '2' && Array.isArray(body)) push(body[0], body[1]);
    else if (type === '3' && id !== null) { const cb = s.acks.get(id); s.acks.delete(id); cb?.(Array.isArray(body) ? body[0] : body); }
  });
  ws.addEventListener('close', (ev) => { s.closed = { code: ev.code, reason: ev.reason, t: performance.now() - t0 }; push('close', s.closed); });
  ws.addEventListener('error', () => push('ws_error', null));

  s.on = (name, fn) => { (s.listeners.get(name) ?? s.listeners.set(name, []).get(name)).push(fn); return s; };
  s.raw = (frame) => { if (ws.readyState === 1) ws.send(frame); };
  s.emit = (name, data) => s.raw('42' + prefix + JSON.stringify(data === undefined ? [name] : [name, data]));
  s.emitAck = (name, data, timeoutMs = 5000) => new Promise((resolve) => {
    const id = s.nextAck++;
    const timer = setTimeout(() => { s.acks.delete(id); resolve({ timeout: true }); }, timeoutMs);
    s.acks.set(id, (res) => { clearTimeout(timer); resolve(res); });
    s.raw('42' + prefix + id + JSON.stringify([name, data]));
  });
  s.wait = (name, timeoutMs = 5000, pred = () => true) => new Promise((resolve) => {
    const found = s.events.find((e) => e.name === name && pred(e.data));
    if (found) return resolve(found.data);
    const timer = setTimeout(() => resolve(undefined), timeoutMs);
    s.on(name, (d) => { if (pred(d)) { clearTimeout(timer); resolve(d); } });
  });
  s.ready = () => Promise.race([s.wait('connect', 8000), s.wait('connect_error', 8000).then((e) => (e ? { error: e } : undefined))]);
  s.close = () => { try { ws.send('41' + prefix); } catch { /* đã đóng */ } ws.close(); };
  s.count = (name) => s.events.filter((e) => e.name === name).length;
  return s;
}

/** Ký JWT HS256 bằng secret dev của stack QA (để tạo token hết hạn, sai chữ ký...). */
export async function signJwt(payload, secret, header = { alg: 'HS256', typ: 'JWT' }) {
  const { createHmac } = await import('node:crypto');
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const data = `${b64(header)}.${b64(payload)}`;
  if (header.alg === 'none') return `${data}.`;
  return `${data}.${createHmac('sha256', secret).update(data).digest('base64url')}`;
}

export const decodeJwt = (t) => JSON.parse(Buffer.from(t.split('.')[1], 'base64url').toString());
