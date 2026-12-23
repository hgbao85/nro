#!/usr/bin/env node
// QA – proxy HTTP/WebSocket đứng trước server, giữ lại PHẢN HỒI của `POST /api/auth/refresh` có cookie `dw_rt` thêm
// --delay-ms (server vẫn xử lý và xoay token ngay, chỉ phản hồi tới muộn: giống server/mạng cực chậm ở chiều về).
// Mọi request khác và WebSocket đi thẳng. Dùng để tái hiện rủi ro "refresh quá 15 s rồi thử lại" (D-43, A-349).
//   node qa/tools/slow-proxy.mjs --listen 13002 --target 13000 --delay-ms 17000
import http from 'node:http';
import net from 'node:net';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const LISTEN = Number(opt('--listen', '13002')); const TARGET = Number(opt('--target', '13000')); const DELAY = Number(opt('--delay-ms', '17000'));
// --drop-first N: N phản hồi refresh có cookie đầu tiên bị bỏ hẳn (đóng kết nối sau khi server đã xoay token, D-53);
// các phản hồi sau đi thẳng, không giữ.
const DROP_FIRST = Number(opt('--drop-first', '0')); let dropped = 0;
const log = (m) => console.log(`${new Date().toISOString()} ${m}`);

const server = http.createServer((req, res) => {
  const slow = req.method === 'POST' && req.url.startsWith('/api/auth/refresh') && /(^|;\s*)dw_rt=/.test(req.headers.cookie ?? '');
  const up = http.request({ host: '127.0.0.1', port: TARGET, method: req.method, path: req.url, headers: req.headers }, (ur) => {
    const chunks = []; ur.on('data', (c) => chunks.push(c));
    ur.on('end', () => {
      const send = () => {
        if (res.destroyed || req.socket.destroyed) { log(`${req.method} ${req.url} → ${ur.statusCode}: client đã huỷ, phản hồi bị bỏ`); return; }
        res.writeHead(ur.statusCode, ur.headers); res.end(Buffer.concat(chunks));
        log(`${req.method} ${req.url} → ${ur.statusCode} đã gửi${slow && DROP_FIRST === 0 ? ` sau khi giữ ${DELAY} ms` : ''}`);
      };
      if (slow && dropped < DROP_FIRST) { dropped++; log(`${req.method} ${req.url} → server trả ${ur.statusCode}; BỎ phản hồi (${dropped}/${DROP_FIRST}), đóng kết nối`); req.socket.destroy(); }
      else if (slow && DROP_FIRST === 0) { log(`${req.method} ${req.url} → server trả ${ur.statusCode} ngay; giữ phản hồi ${DELAY} ms`); setTimeout(send, DELAY); } else send();
    });
  });
  up.on('error', (e) => { res.writeHead(502); res.end(String(e)); });
  req.pipe(up);
});
server.on('upgrade', (req, sock, head) => { // WebSocket Socket.IO: nối thẳng byte
  const up = net.connect(TARGET, '127.0.0.1', () => {
    up.write(`${req.method} ${req.url} HTTP/1.1\r\n` + Object.entries(req.headers).map(([k, v]) => `${k}: ${v}`).join('\r\n') + '\r\n\r\n');
    if (head?.length) up.write(head); sock.pipe(up); up.pipe(sock);
  });
  up.on('error', () => sock.destroy()); sock.on('error', () => up.destroy());
});
server.listen(LISTEN, '127.0.0.1', () => log(`proxy :${LISTEN} → :${TARGET}, giữ phản hồi refresh ${DELAY} ms`));
