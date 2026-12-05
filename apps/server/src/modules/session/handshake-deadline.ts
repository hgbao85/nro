// Hạn tổng của một lần handshake (A-196): mọi lần chờ ở bước 0–10 (Redis, PostgreSQL, khoá tài khoản, bản lưu đang
// chờ, thông báo) đi qua `run`, nên handshake luôn kết thúc trong HANDSHAKE_DEADLINE_MS và khoá tài khoản luôn được
// nhả (lần chờ bị treo bị bỏ, hàm trong khoá ném lỗi → khoá nhả). Quá hạn → `HandshakeRejection('INTERNAL')`.
import { Logger } from '@nestjs/common';
import { withTimeout } from '../../common/utils/with-timeout';
import type { GameClock } from '../world';
import { HandshakeRejection } from './handshake-rejection';
import { HANDSHAKE_DEADLINE_MS } from './session.constants';

export interface HandshakeDeadline {
  /** Chờ `p` tối đa phần hạn còn lại (≥ 1 ms); quá hạn → HandshakeRejection('INTERNAL'). Lỗi của `p` giữ nguyên. */
  run<T>(p: PromiseLike<T>, step: string): Promise<T>;
  remainingMs(): number;
  expired(): boolean;
}

type Settled<T> = { ok: true; value: T } | { ok: false; error: unknown };

const logger = new Logger('HandshakeDeadline');

export function createHandshakeDeadline(clock: GameClock, totalMs: number = HANDSHAKE_DEADLINE_MS): HandshakeDeadline {
  const endsAt = clock.now() + totalMs;
  const remainingMs = (): number => Math.max(0, endsAt - clock.now());
  return {
    remainingMs,
    expired: () => remainingMs() <= 0,
    async run<T>(p: PromiseLike<T>, step: string): Promise<T> {
      // Bọc kết quả của `p` để lần reject duy nhất của withTimeout chắc chắn là hết hạn, không phải lỗi của `p`.
      const settled = Promise.resolve(p).then(
        (value): Settled<T> => ({ ok: true, value }),
        (error: unknown): Settled<T> => ({ ok: false, error }),
      );
      let result: Settled<T>;
      try {
        result = await withTimeout(settled, Math.max(1, remainingMs()));
      } catch {
        logger.warn({ msg: 'session.handshake_timeout', step });
        throw new HandshakeRejection('INTERNAL');
      }
      if (!result.ok) throw result.error;
      return result.value;
    },
  };
}
