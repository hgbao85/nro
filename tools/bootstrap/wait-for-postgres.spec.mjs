import { createServer } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { buildStartupMessage, interpretResponse, probePostgres, waitForPostgres } from './wait-for-postgres.mjs';

/** ErrorResponse của giao thức v3 với các trường cho trước. */
function errorResponse(fields) {
  const body = Buffer.concat([
    ...Object.entries(fields).map(([code, value]) => Buffer.from(`${code}${value}\0`, 'utf8')),
    Buffer.from([0]),
  ]);
  const header = Buffer.alloc(5);
  header.write('E', 0, 'latin1');
  header.writeInt32BE(4 + body.length, 1);
  return Buffer.concat([header, body]);
}

const servers = [];
const peers = [];
afterEach(async () => {
  for (const socket of peers.splice(0)) socket.destroy();
  await Promise.all(servers.splice(0).map((server) => new Promise((done) => server.close(() => done(undefined)))));
});

/** Server TCP giả trên 127.0.0.1, cổng ngẫu nhiên. */
async function fakeServer(onConnection) {
  const server = createServer((socket) => {
    peers.push(socket);
    onConnection(socket);
  });
  servers.push(server);
  await new Promise((done) => server.listen(0, '127.0.0.1', () => done(undefined)));
  const address = server.address();
  return typeof address === 'object' && address !== null ? address.port : 0;
}

const target = (port) => ({ host: '127.0.0.1', port, user: 'dw', database: 'dragonworld' });

describe('buildStartupMessage', () => {
  it('đúng định dạng StartupMessage v3', () => {
    const message = buildStartupMessage('dw', 'dragonworld');
    expect(message.readInt32BE(0)).toBe(message.length);
    expect(message.readInt32BE(4)).toBe(196608);
    expect(message.subarray(8).toString('utf8')).toBe(
      'user\0dw\0database\0dragonworld\0application_name\0dw-bootstrap\0\0',
    );
  });
});

describe('interpretResponse', () => {
  it('R là sẵn sàng; E 57P03 là đang khởi động; E mã khác vẫn là server đã chạy', () => {
    expect(interpretResponse(Buffer.from([0x52, 0, 0, 0, 8, 0, 0, 0, 10]))).toBe('ready');
    expect(interpretResponse(errorResponse({ S: 'FATAL', C: '57P03', M: 'starting up' }))).toBe('starting');
    expect(interpretResponse(errorResponse({ S: 'FATAL', C: '3D000', M: 'no db' }))).toBe('ready');
    expect(interpretResponse(Buffer.from('HTTP/1.1 400'))).toBe('unknown');
  });

  it('chưa đủ byte thì chưa kết luận', () => {
    const full = errorResponse({ C: '57P03' });
    expect(interpretResponse(Buffer.alloc(0))).toBeNull();
    expect(interpretResponse(full.subarray(0, 3))).toBeNull();
    expect(interpretResponse(full.subarray(0, full.length - 2))).toBeNull();
  });
});

describe('probePostgres', () => {
  it('server trả yêu cầu xác thực: sẵn sàng, và nhận đúng StartupMessage', async () => {
    let received = Buffer.alloc(0);
    const port = await fakeServer((socket) => {
      socket.on('data', (chunk) => {
        received = Buffer.concat([received, chunk]);
        socket.write(Buffer.from([0x52, 0, 0, 0, 8, 0, 0, 0, 10]));
      });
    });
    expect(await probePostgres(target(port))).toEqual({ ok: true, reason: 'ready' });
    expect(received.equals(buildStartupMessage('dw', 'dragonworld'))).toBe(true);
  });

  it('server đang khởi động (57P03): chưa sẵn sàng', async () => {
    const port = await fakeServer((socket) => socket.on('data', () => socket.end(errorResponse({ C: '57P03' }))));
    expect(await probePostgres(target(port))).toEqual({ ok: false, reason: 'starting' });
  });

  it('nhận kết nối rồi đóng ngay (cổng Docker khi Postgres chưa lắng nghe): chưa sẵn sàng', async () => {
    const port = await fakeServer((socket) => socket.destroy());
    expect((await probePostgres(target(port))).ok).toBe(false);
  });

  it('không trả lời: hết giờ', async () => {
    const port = await fakeServer(() => {});
    expect(await probePostgres({ ...target(port), timeoutMs: 150 })).toEqual({ ok: false, reason: 'timeout' });
  });

  it('cổng đóng: bị từ chối', async () => {
    const port = await fakeServer(() => {});
    const closed = servers.pop();
    await new Promise((done) => closed?.close(() => done(undefined)));
    const result = await probePostgres(target(port));
    expect(result.ok).toBe(false);
  });
});

describe('waitForPostgres', () => {
  function fakeClock() {
    let now = 0;
    return {
      now: () => now,
      sleep: async (ms) => {
        now += ms;
      },
    };
  }

  it('thử lại mỗi khoảng cho tới khi sẵn sàng', async () => {
    const clock = fakeClock();
    const reasons = ['ECONNREFUSED', 'closed'];
    const retries = [];
    const result = await waitForPostgres(target(5432), {
      ...clock,
      totalMs: 60_000,
      intervalMs: 1_000,
      probe: async () => {
        const reason = reasons.shift();
        return reason ? { ok: false, reason } : { ok: true, reason: 'ready' };
      },
      onRetry: (attempt, reason) => retries.push([attempt, reason]),
    });
    expect(result).toEqual({ ok: true, attempts: 3, reason: 'ready' });
    expect(retries).toEqual([
      [1, 'ECONNREFUSED'],
      [2, 'closed'],
    ]);
    expect(clock.now()).toBe(2_000);
  });

  it('dừng sau tổng thời gian cho phép (60 s, mỗi 1 s)', async () => {
    const clock = fakeClock();
    const result = await waitForPostgres(target(5432), {
      ...clock,
      totalMs: 60_000,
      intervalMs: 1_000,
      probe: async () => ({ ok: false, reason: 'ECONNREFUSED' }),
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('ECONNREFUSED');
    expect(result.attempts).toBe(61);
    expect(clock.now()).toBeLessThanOrEqual(60_000);
  });

  it('truyền thời gian chờ mỗi lần thử không vượt quá thời gian còn lại', async () => {
    const clock = fakeClock();
    const timeouts = [];
    await waitForPostgres(target(5432), {
      ...clock,
      totalMs: 2_500,
      intervalMs: 1_000,
      probe: async ({ timeoutMs }) => {
        timeouts.push(timeoutMs);
        return { ok: false, reason: 'timeout' };
      },
    });
    expect(timeouts).toEqual([2000, 1500, 500]);
  });
});
