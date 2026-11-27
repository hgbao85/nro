// RedisService (ARCHITECTURE.md mục 5, 11): một kết nối ioredis theo REDIS_URL (DB index trong URL: /0 dev, /1 test).
// Server vẫn khởi động khi Redis chưa chạy; `isReady` và `ping()` cho /health biết trạng thái (D-19).
import { randomBytes } from 'node:crypto';
import { Injectable, Logger, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common';
import { Redis, type Result } from 'ioredis';
import { describeError } from '../../common/utils/describe-error';
import { withTimeout } from '../../common/utils/with-timeout';
import { type AppConfig, InjectConfig } from '../config/app-config';
import { buildRedisOptions } from './redis-options';
import {
  parseSlidingWindowReply,
  SLIDING_WINDOW_COMMAND,
  SLIDING_WINDOW_LUA,
  type SlidingWindowResult,
} from './sliding-window.lua';

declare module 'ioredis' {
  interface RedisCommander<Context> {
    dwSlidingWindow(key: string, windowMs: number, limit: number, token: string): Result<unknown, Context>;
  }
}

const ERROR_LOG_INTERVAL_MS = 30_000;

@Injectable()
export class RedisService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger('RedisService');
  readonly client: Redis;
  private lastErrorLogAt = 0;

  constructor(@InjectConfig() config: AppConfig) {
    this.client = new Redis(config.REDIS_URL, buildRedisOptions());
    this.client.defineCommand(SLIDING_WINDOW_COMMAND, { numberOfKeys: 1, lua: SLIDING_WINDOW_LUA });
    this.client.on('error', (err: Error) => this.logError(err));
    this.client.on('ready', () => this.logger.log({ msg: 'redis.ready' }));
  }

  get isReady(): boolean {
    return this.client.status === 'ready';
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.client.connect();
    } catch (err) {
      // Không chặn khởi động: ioredis tự thử lại theo retryStrategy; route cần Redis trả 503 trong lúc chờ (AR-12).
      this.logError(err instanceof Error ? err : new Error(String(err)));
    }
  }

  /** PING với timeout (mặc định 1 s, ARCHITECTURE.md mục 16.2). Không bao giờ throw. */
  async ping(timeoutMs = 1000): Promise<boolean> {
    if (!this.isReady) return false;
    try {
      return (await withTimeout(this.client.ping(), timeoutMs)) === 'PONG';
    } catch {
      return false;
    }
  }

  /** Một lượt rate limit cửa sổ trượt trên key `rl:{scope}:{key}` đã ghép sẵn. Redis lỗi → throw. */
  async slidingWindow(key: string, limit: number, windowMs: number): Promise<SlidingWindowResult> {
    const token = randomBytes(6).toString('hex');
    return parseSlidingWindowReply(await this.client.dwSlidingWindow(key, windowMs, limit, token));
  }

  onApplicationShutdown(): void {
    this.client.disconnect(); // dừng cả vòng tự kết nối lại
  }

  private logError(err: Error): void {
    const now = Date.now();
    if (now - this.lastErrorLogAt < ERROR_LOG_INTERVAL_MS) return;
    this.lastErrorLogAt = now;
    this.logger.warn({ msg: 'redis.unavailable', error: describeError(err), status: this.client.status });
  }
}
