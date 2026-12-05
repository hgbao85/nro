// PROTOCOL.md mục 3.2–3.5, 9; A-200, A-201, SD-2: thứ tự allowlist → tách ack → cổng trạng thái → rate limit → zod →
// handler; ack đúng một lần; `next` của socket.use không bao giờ được gọi; 10 vi phạm → kick.
import { Logger } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../audit';
import { InputProcessor, inputProcessorOptions } from '../movement';
import type { GameSocket, PlayerEntity } from '../world';
import type { C2SHandlerMap } from './c2s-handler';
import { EventRateLimiter } from './event-limiter';
import { InboundPipeline } from './inbound-pipeline';
import { SessionDiscipline } from './session-discipline';
import { SocketSession } from './socket-session';

Logger.overrideLogger(false);

interface Harness {
  session: SocketSession;
  emitted: Array<[string, unknown]>;
  audit: { record: ReturnType<typeof vi.fn> };
  handlers: { move: ReturnType<typeof vi.fn>; ready: ReturnType<typeof vi.fn>; ping: ReturnType<typeof vi.fn> };
  send: (...packet: unknown[]) => void;
  nextCalls: number;
  disconnect: ReturnType<typeof vi.fn>;
  input: InputProcessor;
  setNow: (ms: number) => void;
}

function harness(): Harness {
  let now = 1_000;
  const clock = { now: (): number => now };
  const emitted: Array<[string, unknown]> = [];
  let middleware: ((packet: unknown[], next: () => void) => void) | undefined;
  const disconnect = vi.fn();
  const socket = {
    id: 'sock-1',
    connected: true,
    emit: (event: string, payload: unknown) => emitted.push([event, payload]),
    use: (fn: (packet: unknown[], next: () => void) => void) => {
      middleware = fn;
    },
    disconnect,
    conn: { close: vi.fn() },
  } as unknown as GameSocket;
  const input = new InputProcessor(inputProcessorOptions(30));
  const entity = {
    lifecycle: 'ACTIVE',
    readyReceived: true,
    input: input.createState(now),
    link: null,
  } as unknown as PlayerEntity;
  const audit = { record: vi.fn() };
  const discipline = new SessionDiscipline(audit as unknown as AuditService, clock);
  const session = new SocketSession({
    socket,
    accountId: 'acc',
    sid: 'sid',
    role: 'PLAYER',
    characterId: 'chr',
    ip: '127.0.0.1',
    connectedAt: 0,
    resumed: false,
    entity,
    control: discipline,
    nowMs: now,
    violations: { kickCount: 10, windowMs: 10_000, mergeMs: 1_000 },
  });
  entity.link = session;
  const handlers = { move: vi.fn(), ready: vi.fn(), ping: vi.fn() };
  const map: C2SHandlerMap = { 'move:input': handlers.move, 'map:ready': handlers.ready, 'time:ping': handlers.ping };
  const pipeline = new InboundPipeline(discipline, new EventRateLimiter(input), map, clock);
  pipeline.install(session);
  const h: Harness = {
    session,
    emitted,
    audit,
    handlers,
    input,
    disconnect,
    nextCalls: 0,
    setNow: (ms) => {
      now = ms;
    },
    send: (...packet) => middleware?.(packet, () => (h.nextCalls += 1)),
  };
  return h;
}

const errors = (h: Harness): unknown[] => h.emitted.filter(([e]) => e === 'error').map(([, p]) => p);
const READY = { mapId: 'dawn_village', instanceId: 'dawn_village:1' };

describe('InboundPipeline', () => {
  let h: Harness;
  beforeEach(() => {
    h = harness();
  });

  it('gói hợp lệ tới handler với dữ liệu đã parse; ack chỉ có ở map:ready', () => {
    const ack = vi.fn();
    h.send('move:input', [1, 2]);
    h.send('map:ready', READY, ack);
    h.send('time:ping', { clientTime: 5 });
    expect(h.handlers.move).toHaveBeenCalledWith(h.session, [1, 2], undefined);
    expect(h.handlers.ready).toHaveBeenCalledWith(h.session, READY, expect.any(Function));
    expect(h.handlers.ping).toHaveBeenCalledWith(h.session, { clientTime: 5 }, undefined);
    expect(h.nextCalls).toBe(0);
  });

  it('event lạ không ack → error UNKNOWN_EVENT (tên cắt 32 ký tự); có ack → ack UNKNOWN_EVENT', () => {
    h.send('teleport', { x: 1 });
    h.setNow(3_000);
    h.send('x'.repeat(50));
    expect(errors(h)).toEqual([
      { code: 'UNKNOWN_EVENT', message: expect.any(String) as string, event: 'teleport' },
      { code: 'UNKNOWN_EVENT', message: expect.any(String) as string, event: 'x'.repeat(32) },
    ]);
    const ack = vi.fn();
    h.send('teleport', {}, ack);
    expect(ack).toHaveBeenCalledExactlyOnceWith({ ok: false, code: 'UNKNOWN_EVENT' });
    expect(h.nextCalls).toBe(0);
  });

  it('tên event là số, __proto__ hoặc error → UNKNOWN_EVENT, không gọi next', () => {
    const ack = vi.fn();
    h.send(42, ack);
    h.send('__proto__', {}, ack);
    h.send('error', {}, ack);
    expect(ack.mock.calls).toEqual([
      [{ ok: false, code: 'UNKNOWN_EVENT' }],
      [{ ok: false, code: 'UNKNOWN_EVENT' }],
      [{ ok: false, code: 'UNKNOWN_EVENT' }],
    ]);
    expect(h.nextCalls).toBe(0);
  });

  it('socket đã bị thay thế: có ack → ack INTERNAL, không ack → bỏ, không tính vi phạm', () => {
    h.session.superseded = true;
    const ack = vi.fn();
    h.send('map:ready', READY, ack);
    h.send('move:input', [1, 0]);
    expect(ack).toHaveBeenCalledExactlyOnceWith({ ok: false, code: 'INTERNAL' });
    expect(h.emitted).toEqual([]);
    expect(h.session.violations.counts(1_000)).toEqual({});
  });

  it('chưa ở trong map: move:input bỏ lặng lẽ (không tốn token), chat:send → NOT_IN_GAME, map:ready/time:ping đi tiếp', () => {
    h.session.entity.readyReceived = false;
    const tokensBefore = h.session.entity.input.bucket.tokens;
    h.send('move:input', [1, 0]);
    h.send('move:input', 'rác');
    expect(h.session.entity.input.bucket.tokens).toBe(tokensBefore);
    expect(h.handlers.move).not.toHaveBeenCalled();
    const chatAck = vi.fn();
    h.send('chat:send', { channel: 'map', text: 'chào' }, chatAck);
    expect(chatAck).toHaveBeenCalledExactlyOnceWith({ ok: false, code: 'NOT_IN_GAME' });
    h.send('map:ready', READY, vi.fn());
    h.send('time:ping', { clientTime: 1 });
    expect(h.handlers.ready).toHaveBeenCalledTimes(1);
    expect(h.handlers.ping).toHaveBeenCalledTimes(1);
    expect(h.session.violations.counts(1_000)).toEqual({ NOT_IN_GAME: 1 });
  });

  it('rate limit trước zod: 3 ping hỏng → INVALID_PAYLOAD, ping thứ 4 → RATE_LIMITED', () => {
    for (let i = 0; i < 4; i += 1) h.send('time:ping', { clientTime: -1 });
    expect(errors(h)).toEqual([
      { code: 'INVALID_PAYLOAD', message: expect.any(String) as string, event: 'time:ping' },
      { code: 'RATE_LIMITED', message: expect.any(String) as string, event: 'time:ping' },
    ]);
    expect(h.session.violations.counts(1_000)).toEqual({ INVALID_PAYLOAD: 3, RATE_LIMITED: 1 });
  });

  it('map:ready lần 3 trong một lúc → ack RATE_LIMITED kèm retryAfterMs', () => {
    const acks = [vi.fn(), vi.fn(), vi.fn()];
    for (const ack of acks) h.send('map:ready', READY, ack);
    expect(h.handlers.ready).toHaveBeenCalledTimes(2);
    expect(acks[2]).toHaveBeenCalledExactlyOnceWith({ ok: false, code: 'RATE_LIMITED', retryAfterMs: 500 });
  });

  it('payload sai hoặc hàm thừa ở cuối move:input/time:ping → INVALID_PAYLOAD (trả qua hàm đó)', () => {
    h.send('move:input', [1, 2, 3]);
    expect(errors(h)).toHaveLength(1);
    const trailing = vi.fn();
    h.send('move:input', [2, 0], trailing);
    expect(trailing).toHaveBeenCalledExactlyOnceWith({ ok: false, code: 'INVALID_PAYLOAD' });
    const pingTrailing = vi.fn();
    h.send('time:ping', { clientTime: 1 }, pingTrailing);
    expect(pingTrailing).toHaveBeenCalledExactlyOnceWith({ ok: false, code: 'INVALID_PAYLOAD' });
    expect(h.handlers.move).not.toHaveBeenCalled();
    expect(h.handlers.ping).not.toHaveBeenCalled();
  });

  it('map:ready không có hàm ack: lỗi đi qua event error', () => {
    h.send('map:ready', { mapId: 'BAD' });
    expect(errors(h)).toEqual([{ code: 'INVALID_PAYLOAD', message: expect.any(String) as string, event: 'map:ready' }]);
  });

  it('chat:send hợp lệ sau khi vào map → ack INTERNAL, không tính vi phạm (SD-2)', () => {
    const ack = vi.fn();
    h.send('chat:send', { channel: 'map', text: 'chào' }, ack);
    expect(ack).toHaveBeenCalledExactlyOnceWith({ ok: false, code: 'INTERNAL' });
    expect(h.session.violations.counts(1_000)).toEqual({});
  });

  it('handler ném lỗi → ack INTERNAL đúng một lần', () => {
    h.handlers.ready.mockImplementation(() => {
      throw new Error('boom');
    });
    const ack = vi.fn();
    h.send('map:ready', READY, ack);
    expect(ack).toHaveBeenCalledExactlyOnceWith({ ok: false, code: 'INTERNAL' });
  });

  it('error tối đa 1 lần/giây/mã; 10 vi phạm → kicked PROTOCOL_VIOLATION + audit có counts', () => {
    for (let i = 0; i < 10; i += 1) h.send(`bad${i}`);
    expect(errors(h)).toHaveLength(1);
    expect(h.emitted.filter(([e]) => e === 'kicked')).toEqual([
      ['kicked', { reason: 'PROTOCOL_VIOLATION', message: expect.any(String) as string }],
    ]);
    expect(h.disconnect).toHaveBeenCalledWith(true);
    expect(h.audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'session.kick',
        actorAccountId: 'acc',
        characterId: 'chr',
        targetType: 'account',
        targetId: 'acc',
        meta: { reason: 'PROTOCOL_VIOLATION', counts: { UNKNOWN_EVENT: 10 } },
      }),
    );
    expect(h.nextCalls).toBe(0);
  });
});
