// P1-41 — cổng gameplay D-29 và `map:ready` (PROTOCOL.md mục 5.4, 5.8; A-231): cổng đóng ở mỗi `map:enter`, chỉ mở
// bằng ack ok của `map:enter` mới nhất; ack cũ bị bỏ; hết hạn → gửi lại sau 1 s; MAP_MISMATCH không gỡ được →
// protocol-fault; mất kết nối xoá sendBuffer; DEV kiểm payload chỉ ghi log, vẫn giao cho game.
import { ACK_TIMEOUT_MS } from '@dw/shared';
import { describe, expect, it, vi } from 'vitest';
import { MAP_READY_RETRY_MS } from './game-socket';
import { connectActive, connectToMap, createHarness, enterOf, WELCOME } from './testing/game-socket-harness';

const READY = { mapId: 'dawn_village', instanceId: 'dawn_village:1' };

describe('GameSocket — cổng gameplay và map:ready', () => {
  it('map:enter → loading-map, cổng đóng; ack ok → active, cổng mở, move:input đi được', async () => {
    const h = createHarness();
    await connectToMap(h);
    expect(h.socket.connection).toBe('loading-map');
    expect(h.socket.sendInput(1, 2)).toBe(false);
    h.socket.sendMapReady(READY);
    expect(h.io.lastAck().timeoutMs).toBe(ACK_TIMEOUT_MS);
    expect(h.socket.sendInput(1, 2)).toBe(false); // chưa có ack
    h.io.lastAck().reply({ ok: true });
    expect(h.socket.connection).toBe('active');
    expect(h.gates).toEqual([true]);
    expect(h.socket.canSendGameplay()).toBe(true);
    expect(h.socket.sendInput(1, 2)).toBe(true);
    expect(h.io.emitted('move:input')).toEqual([{ event: 'move:input', args: [[1, 2]] }]);
  });

  it('map:enter mới đóng cổng ngay; ack của map:enter cũ bị bỏ', async () => {
    const h = createHarness();
    await connectActive(h);
    h.io.fire('map:enter', { ...enterOf('windy_meadow'), reason: 'portal' });
    expect(h.gates).toEqual([true, false]);
    expect(h.socket.sendInput(5, 1)).toBe(false);
    h.socket.sendMapReady({ mapId: 'windy_meadow', instanceId: 'windy_meadow:1' });
    const stale = h.io.lastAck();
    h.io.fire('map:enter', { ...enterOf('dawn_village'), reason: 'portal' });
    stale.reply({ ok: true });
    expect(h.socket.connection).toBe('loading-map');
    expect(h.socket.canSendGameplay()).toBe(false);
  });

  it('hết hạn chờ ack → gửi lại sau 1 s; RATE_LIMITED → sau retryAfterMs; tới khi ok', async () => {
    const h = createHarness();
    await connectToMap(h);
    h.socket.sendMapReady(READY);
    h.io.lastAck().timeout();
    h.timers.advance(MAP_READY_RETRY_MS - 1);
    expect(h.io.emitted('map:ready')).toHaveLength(1);
    h.timers.advance(1);
    expect(h.io.emitted('map:ready')).toHaveLength(2);
    h.io.lastAck().reply({ ok: false, code: 'RATE_LIMITED', retryAfterMs: 300 });
    h.timers.advance(300);
    expect(h.io.emitted('map:ready')).toHaveLength(3);
    h.io.lastAck().reply({ ok: false, code: 'INTERNAL' });
    h.timers.advance(MAP_READY_RETRY_MS);
    expect(h.io.emitted('map:ready')).toHaveLength(4);
    h.io.lastAck().reply('rác');
    h.timers.advance(MAP_READY_RETRY_MS);
    expect(h.io.emitted('map:ready')).toHaveLength(5);
    h.io.lastAck().reply({ ok: true });
    expect(h.socket.connection).toBe('active');
    h.timers.advance(10_000);
    expect(h.io.emitted('map:ready')).toHaveLength(5);
  });

  it('MAP_MISMATCH, không có map:enter mới trong 5 s → đóng socket, protocol-fault', async () => {
    const h = createHarness();
    await connectToMap(h);
    h.socket.sendMapReady(READY);
    h.io.lastAck().reply({ ok: false, code: 'MAP_MISMATCH' });
    h.timers.advance(ACK_TIMEOUT_MS - 1);
    expect(h.exits).toEqual([]);
    h.timers.advance(1);
    expect(h.exits).toEqual([{ kind: 'protocol-fault' }]);
    expect(h.socket.connection).toBe('closed');
    expect(h.io.disconnectCalls).toBe(1);
    expect(h.io.emitted('map:ready')).toHaveLength(1); // không tự lặp
  });

  it('MAP_MISMATCH rồi có map:enter mới → bỏ qua, xử lý lần mới', async () => {
    const h = createHarness();
    await connectToMap(h);
    h.socket.sendMapReady(READY);
    h.io.lastAck().reply({ ok: false, code: 'MAP_MISMATCH' });
    h.timers.advance(2_000);
    h.io.fire('map:enter', { ...enterOf('dawn_village', 2), reason: 'resume' });
    h.timers.advance(10_000);
    expect(h.exits).toEqual([]);
    h.socket.sendMapReady({ mapId: 'dawn_village', instanceId: 'dawn_village:2' });
    h.io.lastAck().reply({ ok: true });
    expect(h.socket.connection).toBe('active');
  });

  it('mất kết nối: cổng đóng, sendInput false, sendBuffer bị xoá, ack tới muộn bị bỏ', async () => {
    const h = createHarness();
    await connectToMap(h);
    h.socket.sendMapReady(READY);
    const ack = h.io.lastAck();
    h.io.sendBuffer.push(['move:input', [9, 1]], ['move:input', [10, 1]]);
    h.io.fire('disconnect', 'transport close');
    expect(h.io.sendBuffer).toHaveLength(0);
    expect(h.socket.connection).toBe('reconnecting');
    ack.reply({ ok: true });
    expect(h.socket.canSendGameplay()).toBe(false);
    expect(h.socket.sendInput(11, 1)).toBe(false);
  });

  it('time:ping đi được cả khi đang tải map, không đi khi chưa kết nối', async () => {
    const h = createHarness();
    h.socket.sendPing(5);
    expect(h.io.emitted('time:ping')).toHaveLength(0);
    await connectToMap(h);
    h.socket.sendPing(12.5);
    expect(h.io.emitted('time:ping')).toEqual([{ event: 'time:ping', args: [{ clientTime: 12.5 }] }]);
  });

  it('event giao cho game theo thứ tự đăng ký; kicked/error không tới game', async () => {
    const h = createHarness();
    const seen: string[] = [];
    h.socket.on('session:welcome', () => seen.push('a'));
    h.socket.on('session:welcome', () => seen.push('b'));
    const off = h.socket.on('map:enter', () => seen.push('enter'));
    await connectToMap(h);
    off();
    h.io.fire('map:enter', enterOf());
    h.io.fire('error', { code: 'RATE_LIMITED', message: 'x', event: 'move:input' });
    expect(seen).toEqual(['a', 'b', 'enter']);
    expect(h.socket.errorsReceived).toBe(1);
  });

  it('DEV: payload sai dạng → console.error(event, path, code) nhưng vẫn giao cho game', async () => {
    const h = createHarness({ devValidate: true });
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const got: unknown[] = [];
    h.socket.on('player:stats', (p) => got.push(p));
    await connectToMap(h);
    const bad = { hp: 'nhiều' };
    h.io.fire('player:stats', bad);
    expect(got).toEqual([bad]);
    expect(errors).toHaveBeenCalledWith('player:stats', expect.any(Array), expect.any(String));
    errors.mockClear();
    h.io.fire('session:welcome', WELCOME);
    expect(errors).not.toHaveBeenCalled();
  });

  it('DEV: payload C→S sai dạng ném lỗi (bắt bug), production thì không kiểm', async () => {
    const h = createHarness({ devValidate: true });
    await connectActive(h);
    expect(() => h.socket.sendInput(0, 1)).toThrow();
    expect(h.socket.sendInput(1, 1)).toBe(true);
  });
});
