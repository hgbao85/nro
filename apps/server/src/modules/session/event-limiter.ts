// Rate limit theo event trong RAM (PROTOCOL.md mục 9, bước 3 của middleware): `move:input` dùng bucket lớp 1 của
// InputProcessor trong `entity.input` (60, nạp INPUT_MAX_PER_SEC, D-35); `map:ready` bucket (2, nạp 2/s);
// `time:ping` bucket (3, nạp 1/s); `chat:send` chưa giới hạn ở M3 (P1-31 thêm cửa sổ 5/10 s theo entity).
import { type C2SEventName, MAP_READY_BURST, MAP_READY_PER_SEC, TIME_PING_BURST, TIME_PING_PER_SEC } from '@dw/shared';
import { Injectable } from '@nestjs/common';
import { InputProcessor, msUntilToken, takeToken } from '../movement';
import type { SocketSession } from './socket-session';

export type LimitResult = { ok: true } | { ok: false; retryAfterMs: number };

const OK: LimitResult = { ok: true };

@Injectable()
export class EventRateLimiter {
  constructor(private readonly input: InputProcessor) {}

  take(session: SocketSession, event: C2SEventName, nowMs: number): LimitResult {
    switch (event) {
      case 'move:input': {
        const state = session.entity.input;
        return this.input.takeToken(state, nowMs) ? OK : { ok: false, retryAfterMs: this.input.retryAfterMs(state) };
      }
      case 'map:ready':
        return takeToken(session.mapReadyBucket, MAP_READY_BURST, MAP_READY_PER_SEC, nowMs)
          ? OK
          : { ok: false, retryAfterMs: msUntilToken(session.mapReadyBucket, MAP_READY_PER_SEC) };
      case 'time:ping':
        return takeToken(session.pingBucket, TIME_PING_BURST, TIME_PING_PER_SEC, nowMs)
          ? OK
          : { ok: false, retryAfterMs: msUntilToken(session.pingBucket, TIME_PING_PER_SEC) };
      case 'chat:send':
        return OK;
    }
  }
}
