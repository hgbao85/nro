// PROTOCOL.md mục 5.6: sau welcome 3 ping cách 300 ms (0, 300, 600), rồi mỗi 2000 ms; clientTime = now(); dừng hẳn.
import { PING_BURST_GAP_MS, PING_INTERVAL_MS, TIME_PING_BURST } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { PingLoop } from './ping-loop';
import { ManualTimers } from './testing/manual-timers';

function setup() {
  const timers = new ManualTimers();
  const sent: number[] = [];
  const loop = new PingLoop(
    (t) => sent.push(t),
    timers,
    () => timers.now,
  );
  return { timers, sent, loop };
}

describe('PingLoop', () => {
  it('đợt dồn 0/300/600 ms rồi mỗi 2000 ms', () => {
    const { timers, sent, loop } = setup();
    expect(TIME_PING_BURST).toBe(3);
    loop.start();
    timers.advance(7_000);
    const burstEnd = (TIME_PING_BURST - 1) * PING_BURST_GAP_MS;
    expect(sent).toEqual([
      0,
      300,
      600,
      burstEnd + PING_INTERVAL_MS,
      burstEnd + 2 * PING_INTERVAL_MS,
      burstEnd + 3 * PING_INTERVAL_MS,
    ]);
  });

  it('stop dừng hẳn; start lại bắt đầu đợt dồn mới', () => {
    const { timers, sent, loop } = setup();
    loop.start();
    timers.advance(300);
    loop.stop();
    expect(loop.running).toBe(false);
    timers.advance(10_000);
    expect(sent).toEqual([0, 300]);
    loop.start();
    timers.advance(600);
    expect(sent).toEqual([0, 300, 10_300, 10_600, 10_900]);
  });

  it('send gọi stop() thì không hẹn tiếp', () => {
    const timers = new ManualTimers();
    let count = 0;
    const loop: PingLoop = new PingLoop(
      () => {
        count += 1;
        loop.stop();
      },
      timers,
      () => timers.now,
    );
    loop.start();
    timers.advance(10_000);
    expect(count).toBe(1);
  });
});
