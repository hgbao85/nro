import { EventEmitter } from 'node:events';
import { engineFrameBytes } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import type { GameSocket } from './game-socket.types';
import { TrafficMeter } from './traffic-meter';

/** Socket giả: `conn` phát `packetCreate`/`packet` như engine.io; `drop()` phát `disconnect` của socket. */
type FakeSocket = GameSocket & { conn: EventEmitter; drop(): void };

function fakeSocket(id: string): FakeSocket {
  const hub = new EventEmitter();
  return Object.assign(hub, {
    id,
    conn: new EventEmitter(),
    drop: () => hub.emit('disconnect'),
  }) as unknown as FakeSocket;
}

function meter(): { traffic: TrafficMeter; clock: { t: number; now(): number } } {
  const clock = { t: 0, now: () => clock.t };
  return { traffic: new TrafficMeter(clock), clock };
}

const SNAPSHOT = '2/game,["world:snapshot",[120,45,[400,512,0,0,2],[[3,410,512,1,2]]]]';
const WELCOME_VI = '2/game,["chat:message",{"text":"Chào cả làng 🌅"}]';

describe('TrafficMeter (P1-35, PROTOCOL.md mục 6.7)', () => {
  it('S→C theo packetCreate (không mask), C→S theo packet (có mask), đúng công thức engineFrameBytes', () => {
    const { traffic } = meter();
    const s = fakeSocket('s1');
    traffic.track(s, 5);
    s.conn.emit('packetCreate', { type: 'message', data: SNAPSHOT });
    s.conn.emit('packetCreate', { type: 'message', data: WELCOME_VI });
    s.conn.emit('packetCreate', { type: 'ping' });
    s.conn.emit('packet', { type: 'pong' });
    s.conn.emit('packet', { type: 'message', data: '2/game,["move:input",[9,4]]' });
    const sent = engineFrameBytes(SNAPSHOT, false) + engineFrameBytes(WELCOME_VI, false) + 3;
    const recv = 7 + engineFrameBytes('2/game,["move:input",[9,4]]', true);
    expect(traffic.totals(0)).toEqual({
      bytesSent: sent,
      bytesRecv: recv,
      packetsSent: 3,
      packetsRecv: 2,
      clientMs: 0,
    });
    expect(traffic.clients(0)).toEqual([
      { eid: 5, connectedMs: 0, bytesSent: sent, bytesRecv: recv, packetsSent: 3, packetsRecv: 2 },
    ]);
  });

  it('gắn hai lần cùng socket không đếm đôi', () => {
    const { traffic } = meter();
    const s = fakeSocket('s1');
    traffic.track(s, 1);
    traffic.track(s, 1);
    s.conn.emit('packetCreate', { type: 'ping' });
    expect(traffic.totals(0).bytesSent).toBe(3);
    expect(s.conn.listenerCount('packetCreate')).toBe(1);
  });

  it('clientMs cộng dồn thời gian kết nối; ngắt thì rời danh sách nhưng tổng giữ byte và thời gian', () => {
    const { traffic, clock } = meter();
    const a = fakeSocket('a');
    const b = fakeSocket('b');
    traffic.track(a, 1);
    clock.t = 2_000;
    traffic.track(b, 2);
    expect(traffic.trackedCount).toBe(2);
    a.conn.emit('packetCreate', { type: 'ping' });
    clock.t = 5_000;
    a.drop();
    a.conn.emit('packetCreate', { type: 'message', data: '1/game,' }); // gói cuối tới sau disconnect vẫn tính tổng
    clock.t = 6_000;
    expect(traffic.trackedCount).toBe(1);
    expect(traffic.totals(6_000)).toEqual({
      bytesSent: 3 + engineFrameBytes('1/game,', false),
      bytesRecv: 0,
      packetsSent: 2,
      packetsRecv: 0,
      clientMs: 5_000 + 4_000,
    });
    expect(traffic.clients(6_000).map((c) => c.eid)).toEqual([2]);
  });

  it('chưa track thì không gắn listener nào', () => {
    const s = fakeSocket('s1');
    meter();
    expect(s.conn.listenerCount('packetCreate')).toBe(0);
    expect(s.conn.listenerCount('packet')).toBe(0);
  });
});
