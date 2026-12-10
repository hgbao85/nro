// Middleware `socket.use()` cho mọi gói C→S (PROTOCOL.md mục 3.4; D-08, D-29, A-200, A-201). Không bao giờ gọi `next`:
// `next(err)` làm socket server phát event `error` dành riêng, còn `next()` với event tên `error` từ client làm
// EventEmitter ném lỗi; middleware tự gọi handler sau khi gói qua đủ các bước:
// 0 cổng tắt server → 1 allowlist → 2 tách ack → 3 cổng trạng thái → 4 rate limit → 5 zod → 6 handler.
// Đang tắt server (A-296): bỏ gói, hàm ack ở cuối nhận INTERNAL, không tính vi phạm, không gửi `error`.
// Gói có hàm ack ở cuối luôn được ack đúng một lần, kể cả khi bị từ chối.
import { type AckCallback, C2S_PAYLOAD_SCHEMAS, type C2SEventName, isC2SEventName } from '@dw/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { z } from 'zod';
import { describeError } from '../../common/utils/describe-error';
import { GAME_CLOCK, type GameClock } from '../world';
import { C2S_HANDLERS, type C2SHandler, type C2SHandlerMap, type C2SPayload, respond } from './c2s-handler';
import { EventRateLimiter } from './event-limiter';
import { SessionDiscipline } from './session-discipline';
import { EVENT_NAME_LOG_MAX } from './session.constants';
import { ShutdownGate } from './shutdown-gate';
import type { SocketSession } from './socket-session';

/** Event C→S có hàm ack ở cuối (PROTOCOL.md mục 5.2). */
const ACK_EVENTS: ReadonlySet<C2SEventName> = new Set<C2SEventName>(['map:ready', 'chat:send']);

interface OnceAck {
  fn: AckCallback;
  called(): boolean;
}

function once(raw: (...args: unknown[]) => unknown): OnceAck {
  let done = false;
  return {
    fn: (res) => {
      if (done) return;
      done = true;
      raw(res);
    },
    called: () => done,
  };
}

@Injectable()
export class InboundPipeline {
  private readonly logger = new Logger('InboundPipeline');

  constructor(
    private readonly discipline: SessionDiscipline,
    private readonly limiter: EventRateLimiter,
    private readonly gate: ShutdownGate,
    @Inject(C2S_HANDLERS) private readonly handlers: C2SHandlerMap,
    @Inject(GAME_CLOCK) private readonly clock: GameClock,
  ) {}

  install(session: SocketSession): void {
    session.socket.use((packet, _next) => {
      this.handle(session, [...packet]);
    });
  }

  handle(session: SocketSession, packet: readonly unknown[]): void {
    const [rawName, ...args] = packet;
    const last = args[args.length - 1];
    const trailing = typeof last === 'function' ? once(last as (...a: unknown[]) => unknown) : undefined;
    try {
      this.run(session, rawName, args, trailing?.fn);
    } catch (err) {
      this.logger.warn({
        msg: 'session.socket_error',
        stage: 'handler',
        socketId: session.socket.id,
        error: describeError(err),
      });
      if (trailing !== undefined && !trailing.called()) trailing.fn({ ok: false, code: 'INTERNAL' });
    }
  }

  private run(session: SocketSession, rawName: unknown, args: unknown[], trailingFn: AckCallback | undefined): void {
    // 0 cổng tắt server
    if (this.gate.closing) {
      trailingFn?.({ ok: false, code: 'INTERNAL' });
      return;
    }
    const now = this.clock.now();
    // 1 allowlist
    if (typeof rawName !== 'string' || !isC2SEventName(rawName)) {
      this.discipline.reject(session, 'UNKNOWN_EVENT', String(rawName).slice(0, EVENT_NAME_LOG_MAX), trailingFn);
      return;
    }
    const event = rawName;
    // 2 tách ack: chỉ map:ready/chat:send có ack; hàm ở cuối của event khác là tham số thừa (bước 5 → INVALID_PAYLOAD)
    const ack = ACK_EVENTS.has(event) ? trailingFn : undefined;
    const payloadArgs = ack !== undefined ? args.slice(0, -1) : args;
    // 3 cổng trạng thái (D-29)
    if (!session.isCurrent) {
      trailingFn?.({ ok: false, code: 'INTERNAL' });
      return;
    }
    if (!session.entity.readyReceived) {
      if (event === 'move:input') return; // bỏ lặng lẽ: không lỗi, không vi phạm, không rate limit, không zod
      if (event === 'chat:send') {
        this.discipline.reject(session, 'NOT_IN_GAME', event, ack);
        return;
      }
    }
    // 4 rate limit (trước zod vì rẻ hơn)
    const limit = this.limiter.take(session, event, now);
    if (!limit.ok) {
      this.discipline.reject(session, 'RATE_LIMITED', event, ack ?? trailingFn, limit.retryAfterMs);
      return;
    }
    // 5 zod + 6 handler
    this.dispatch(event, session, payloadArgs, ack, trailingFn, now);
  }

  private dispatch<K extends C2SEventName>(
    event: K,
    session: SocketSession,
    payloadArgs: unknown[],
    ack: AckCallback | undefined,
    trailingFn: AckCallback | undefined,
    now: number,
  ): void {
    const schema: z.ZodType<C2SPayload<K>> = C2S_PAYLOAD_SCHEMAS[event];
    const parsed = payloadArgs.length === 1 ? schema.safeParse(payloadArgs[0]) : undefined;
    if (parsed === undefined || !parsed.success) {
      const issue = parsed?.error.issues[0];
      const detail = { path: issue?.path.join('.') ?? '', zodCode: issue?.code ?? 'arity' };
      this.discipline.reject(session, 'INVALID_PAYLOAD', event, ack ?? trailingFn, undefined, detail);
      return;
    }
    const handler = this.handlers[event] as C2SHandler<K> | undefined;
    if (handler === undefined) {
      respond(session, event, ack, { ok: false, code: 'INTERNAL' }, now); // phòng thủ: event chưa có handler, không vi phạm
      return;
    }
    handler(session, parsed.data, ack);
  }
}
