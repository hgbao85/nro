// PROTOCOL.md mục 9; D-11, A-291: `chat:send` dùng cửa sổ trượt trên entity (5 tin / 10 s), còn nguyên qua nối lại
// (hai SocketSession cùng entity); `map:ready`/`time:ping` dùng bucket riêng của từng socket.
import { describe, expect, it, vi } from 'vitest';
import { createSlidingWindowLog } from '../../common/utils/sliding-window-log';
import type { AppConfig } from '../../infra/config/app-config';
import { InputProcessor, inputProcessorOptions } from '../movement';
import type { GameSocket, PlayerEntity } from '../world';
import { EventRateLimiter } from './event-limiter';
import { SocketSession } from './socket-session';

const config = { CHAT_RATE_COUNT: 5, CHAT_RATE_WINDOW_MS: 10_000 } as AppConfig;
const input = new InputProcessor(inputProcessorOptions(30));

const sessionFor = (entity: PlayerEntity, socketId: string): SocketSession =>
  new SocketSession({
    socket: { id: socketId } as unknown as GameSocket,
    accountId: 'acc',
    sid: 'sid',
    role: 'PLAYER',
    characterId: 'chr',
    ip: '127.0.0.1',
    connectedAt: 0,
    resumed: false,
    entity,
    control: { kick: vi.fn(), reject: vi.fn() },
    nowMs: 0,
    violations: { kickCount: 10, windowMs: 10_000, mergeMs: 1_000 },
  });

const newEntity = (): PlayerEntity =>
  ({ input: input.createState(0), chatSends: createSlidingWindowLog() }) as unknown as PlayerEntity;

describe('EventRateLimiter', () => {
  it('chat:send: 5 lần được phép, lần 6 → retryAfterMs = mốc cũ nhất + cửa sổ − now', () => {
    const limiter = new EventRateLimiter(input, config);
    const s = sessionFor(newEntity(), 's1');
    for (let i = 0; i < 5; i += 1) expect(limiter.take(s, 'chat:send', 100 + i * 1_000)).toEqual({ ok: true });
    expect(limiter.take(s, 'chat:send', 4_200)).toEqual({ ok: false, retryAfterMs: 100 + 10_000 - 4_200 });
    expect(limiter.take(s, 'chat:send', 10_100)).toEqual({ ok: true }); // mốc 100 vừa đủ 10 000 ms
  });

  it('cửa sổ nằm trên entity: socket mới (resume) dùng tiếp; entity mới bắt đầu rỗng', () => {
    const limiter = new EventRateLimiter(input, config);
    const entity = newEntity();
    const before = sessionFor(entity, 's1');
    for (let i = 0; i < 5; i += 1) limiter.take(before, 'chat:send', 1_000);
    const after = sessionFor(entity, 's2');
    expect(limiter.take(after, 'chat:send', 2_000)).toEqual({ ok: false, retryAfterMs: 9_000 });
    expect(limiter.take(sessionFor(newEntity(), 's3'), 'chat:send', 2_000)).toEqual({ ok: true });
  });

  it('cấu hình env được dùng (CHAT_RATE_COUNT, CHAT_RATE_WINDOW_MS)', () => {
    const limiter = new EventRateLimiter(input, { CHAT_RATE_COUNT: 1, CHAT_RATE_WINDOW_MS: 500 } as AppConfig);
    const s = sessionFor(newEntity(), 's1');
    expect(limiter.take(s, 'chat:send', 0)).toEqual({ ok: true });
    expect(limiter.take(s, 'chat:send', 100)).toEqual({ ok: false, retryAfterMs: 400 });
    expect(limiter.take(s, 'chat:send', 500)).toEqual({ ok: true });
  });

  it('map:ready và time:ping dùng bucket của từng socket', () => {
    const limiter = new EventRateLimiter(input, config);
    const entity = newEntity();
    const a = sessionFor(entity, 's1');
    expect(limiter.take(a, 'map:ready', 0)).toEqual({ ok: true });
    expect(limiter.take(a, 'map:ready', 0)).toEqual({ ok: true });
    expect(limiter.take(a, 'map:ready', 0)).toMatchObject({ ok: false });
    expect(limiter.take(sessionFor(entity, 's2'), 'map:ready', 0)).toEqual({ ok: true });
    for (let i = 0; i < 3; i += 1) expect(limiter.take(a, 'time:ping', 0)).toEqual({ ok: true });
    expect(limiter.take(a, 'time:ping', 0)).toMatchObject({ ok: false });
  });
});
