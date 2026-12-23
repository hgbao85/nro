#!/usr/bin/env node
// QA – proxy HTTP/WebSocket đứng trước server, có lệnh "cắt mạng" để đo lịch tự nối lại của client thật (D-55, D-28).
// `GET /__qa/cut?ms=5000` (gọi thẳng vào proxy): đóng mọi kết nối đang mở và trong `ms` từ chối mọi kết nối mới
// (đóng ngay socket, như mạng rớt hẳn). Mọi request khác và WebSocket đi thẳng tới server.
//   node qa/tools/cut-proxy.mjs --listen 13002 --target 13000
import http from 'node:http';
import net from 'node:net';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const LISTEN = Number(opt('--listen', '13002')); const TARGET = Number(opt('--target', '13000'));
const log = (m) => console.log(`${new Date().toISOString()} ${m}`);
const open = new Set(); let cutUntil = 0;
const track = (s) => { open.add(s); s.on('close', () => open.delete(s)); };
const isCut = () => Date.now() < cutUntil;

const server = http.createServer((req, res) => {
  if (req.url.startsWith('/__qa/cut')) {
    const ms = Number(new URL(req.url, 'http://x').searchParams.get('ms') ?? '5000');
    cutUntil = Date.now() + ms; const n = open.size;
    for (const s of [...open]) if (s !== req.socket) s.destroy();
    log(`CẮT ${ms} ms: đóng ${n} kết nối`); setTimeout(() => log('HẾT CẮT'), ms);
    res.writeHead(200, { 'content-type': 'application/json', connection: 'close' }); res.end(JSON.stringify({ at: Date.now(), ms, closed: n })); return;
  }
  if (isCut()) { log(`từ chối ${req.method} ${req.url} (đang cắt)`); req.socket.destroy(); return; }
  const up = http.request({ host: '127.0.0.1', port: TARGET, method: req.method, path: req.url, headers: req.headers }, (ur) => {
    res.writeHead(ur.statusCode, ur.headers); ur.pipe(res);
  });
  up.on('error', (e) => { if (!res.headersSent) { res.writeHead(502); res.end(String(e)); } else res.destroy(); });
  req.pipe(up);
});
server.on('connection', track);
server.on('upgrade', (req, sock, head) => { // WebSocket Socket.IO: nối thẳng byte
  if (isCut()) { log(`từ chối upgrade ${req.url.slice(0, 40)} (đang cắt)`); sock.destroy(); return; }
  const up = net.connect(TARGET, '127.0.0.1', () => {
    up.write(`${req.method} ${req.url} HTTP/1.1\r\n` + Object.entries(req.headers).map(([k, v]) => `${k}: ${v}`).join('\r\n') + '\r\n\r\n');
    if (head?.length) up.write(head); sock.pipe(up); up.pipe(sock);
  });
  track(up); log(`upgrade ${req.url.slice(0, 40)}`);
  up.on('error', () => sock.destroy()); sock.on('error', () => up.destroy()); up.on('close', () => sock.destroy()); sock.on('close', () => up.destroy());
});
server.listen(LISTEN, '127.0.0.1', () => log(`cut-proxy :${LISTEN} → :${TARGET}`));
