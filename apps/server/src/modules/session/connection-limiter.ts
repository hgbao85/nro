// Giới hạn số lần kết nối socket (D-28, PROTOCOL.md mục 2.2 bước 0 và 3, mục 9): cửa sổ trượt 60 s trên Redis,
// key `rl:socket_ip:{ip}` và `rl:socket_acc:{accountId}`. Vượt → RATE_LIMITED + retryAfterMs; Redis chưa sẵn sàng
// hoặc lỗi → INTERNAL (fail-closed, A-51).
import { Injectable } from '@nestjs/common';
import { rateLimitKey } from '../../common/rate-limit';
import { type AppConfig, InjectConfig } from '../../infra/config/app-config';
import { RedisService } from '../../infra/redis';
import { HandshakeRejection } from './handshake-rejection';

const WINDOW_MS = 60_000;

@Injectable()
export class SocketConnectionLimiter {
  constructor(
    private readonly redis: RedisService,
    @InjectConfig() private readonly config: AppConfig,
  ) {}

  consumeIp(ip: string): Promise<void> {
    return this.consume(rateLimitKey('socket_ip', ip), this.config.RL_SOCKET_CONNECT_PER_MIN_PER_IP);
  }

  consumeAccount(accountId: string): Promise<void> {
    return this.consume(rateLimitKey('socket_acc', accountId), this.config.RL_SOCKET_CONNECT_PER_MIN_PER_ACCOUNT);
  }

  private async consume(key: string, limit: number): Promise<void> {
    if (!this.redis.isReady) throw new HandshakeRejection('INTERNAL');
    let allowed: boolean;
    let retryAfterMs: number;
    try {
      ({ allowed, retryAfterMs } = await this.redis.slidingWindow(key, limit, WINDOW_MS));
    } catch {
      throw new HandshakeRejection('INTERNAL');
    }
    if (!allowed) throw new HandshakeRejection('RATE_LIMITED', Math.max(1, retryAfterMs));
  }
}
