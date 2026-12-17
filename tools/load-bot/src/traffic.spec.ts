import { engineFrameBytes } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { ByteMeter, PerSecondMax } from './traffic';

describe('ByteMeter', () => {
  it('chỉ đếm sau CONNECT của /game; xuống không mask, lên có mask', () => {
    const m = new ByteMeter();
    m.onUp({ type: 'message', data: '0/game,{"token":"x"}' }); // CONNECT của client: trước khi đếm
    m.onDown({ type: 'message', data: '0/chat,{"sid":"a"}' }); // namespace khác: chưa bắt đầu
    expect(m.active).toBe(false);
    m.onDown({ type: 'message', data: '0/game,{"sid":"abc"}' }); // CONNECT của server: bắt đầu, không đếm gói này
    expect(m.active).toBe(true);
    expect(m.totals()).toEqual({ down: 0, up: 0, packetsDown: 0, packetsUp: 0 });

    const snapshot = '2/game,["world:snapshot",[1,2,[3,4,0,0,2],[]]]';
    m.onDown({ type: 'message', data: snapshot });
    m.onDown({ type: 'ping' });
    m.onUp({ type: 'pong' });
    m.onUp({ type: 'message', data: '2/game,["move:input",[1,2]]' });
    const t = m.totals();
    expect(t.down).toBe(engineFrameBytes(snapshot, false) + engineFrameBytes(undefined, false));
    expect(t.up).toBe(engineFrameBytes(undefined, true) + engineFrameBytes('2/game,["move:input",[1,2]]', true));
    expect(engineFrameBytes(undefined, false)).toBe(3); // ping: 1 byte payload + 2 byte header
    expect(engineFrameBytes(undefined, true)).toBe(7); // pong: + 4 byte mask
    expect(t.packetsDown).toBe(2);
    expect(t.packetsUp).toBe(2);
  });
});

describe('PerSecondMax', () => {
  it('byte lớn nhất trong một giây, chuẩn hoá theo độ dài khoảng', () => {
    const p = new PerSecondMax();
    p.tick({ down: 0, up: 0 }, 0);
    p.tick({ down: 10_000, up: 1000 }, 1000);
    p.tick({ down: 25_000, up: 1500 }, 1000);
    p.tick({ down: 30_000, up: 2000 }, 500); // 5000 trong 0,5 s = 10 000/s
    expect(p.result()).toEqual({ down: 15_000, up: 1000 });
  });
});
