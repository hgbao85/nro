// Rate limit theo event trong RAM (PROTOCOL.md mục 9, bước 4 của middleware): `move:input` dùng bucket lớp 1 của
// InputProcessor trong `entity.input` (60, nạp INPUT_MAX_PER_SEC, D-35); `map:ready` bucket (2, nạp 2/s);
// `time:ping` bucket (3, nạp 1/s); `chat:send` cửa sổ trượt CHAT_RATE_COUNT tin / CHAT_RATE_WINDOW_MS trên entity
// (`entity.chatSends`, D-11, A-291): còn nguyên qua nối lại trong grace, entity nạp mới từ DB bắt đầu rỗng.
import { type C2SEventName, MAP_READY_BURST, MAP_READY_PER_SEC, TIME_PING_BURST, TIME_PING_PER_SEC } from '@dw/shared';
import { Injectable } from '@nestjs/common';
import { takeSlidingWindow } from '../../common/utils/sliding-window-log';
import { type AppConfig, InjectConfig } from '../../infra/config/app-config';
import { InputProcessor, msUntilToken, takeToken } from '../movement';
import type { SocketSession } from './socket-session';

export type LimitResult = { ok: true } | { ok: false; retryAfterMs: number };

const OK: LimitResult = { ok: true };

@Injectable()
export class EventRateLimiter {
  constructor(
    private readonly input: InputProcessor,
    @InjectConfig() private readonly config: AppConfig,
  ) {}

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
        return takeSlidingWindow(
          session.entity.chatSends,
          nowMs,
          this.config.CHAT_RATE_COUNT,
          this.config.CHAT_RATE_WINDOW_MS,
        );
    }
  }
}
