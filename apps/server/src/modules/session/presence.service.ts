// Presence trên Redis (DATABASE.md mục 10.1; ARCHITECTURE.md mục 11.2; A-212):
// - `presence:acc:{accountId}` hash { instanceId, socketId, characterId, mapId, since }, PEXPIRE PRESENCE_TTL_MS;
// - `online:chars` sorted set characterId → epoch ms lần ghi/làm mới gần nhất.
// Chỉ ghi sau khi socket đã gắn thành công; ghi lỗi chỉ log, lần làm mới 20 s kế tiếp ghi lại toàn bộ (cả entity không
// có socket, P1-34). Xoá bằng script Lua so-rồi-xoá. Timer làm mới `unref()`, không bao giờ chạy trong tick.
import { Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import type { ChainableCommander, Result } from 'ioredis';
import { describeError } from '../../common/utils/describe-error';
import { type AppConfig, InjectConfig } from '../../infra/config/app-config';
import { RedisService } from '../../infra/redis';
import { WorldService } from '../world';
import { PRESENCE_REMOVE_COMMAND, PRESENCE_REMOVE_LUA } from './presence.lua';
import { ONLINE_STALE_MS, PRESENCE_REFRESH_MS, PRESENCE_TTL_MS } from './session.constants';

declare module 'ioredis' {
  interface RedisCommander<Context> {
    dwPresenceRemove(
      presenceKey: string,
      onlineKey: string,
      socketId: string,
      characterId: string,
    ): Result<unknown, Context>;
  }
}

export const presenceKey = (accountId: string): string => `presence:acc:${accountId}`;
export const ONLINE_CHARS_KEY = 'online:chars';

export interface PresenceRecord {
  instanceId: string;
  socketId: string;
  characterId: string;
  mapId: string;
  /** epoch ms lúc gắn socket. */
  since: number;
}

type OwnedRecord = Omit<PresenceRecord, 'instanceId'>;

/** `exec()` trả null (bị huỷ) hoặc có lệnh lỗi → throw. */
async function execOrThrow(multi: ChainableCommander): Promise<void> {
  const results = await multi.exec();
  if (results === null) throw new Error('presence: MULTI bị huỷ');
  for (const [err] of results) if (err !== null) throw err;
}

@Injectable()
export class PresenceService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('PresenceService');
  /** Bản ghi tiến trình này đã ghi (để làm mới `since` và xoá hết khi tắt). */
  private readonly owned = new Map<string, OwnedRecord>();
  private timer: NodeJS.Timeout | null = null;
  private readonly onReady = (): void => void this.refreshAll();

  constructor(
    private readonly redis: RedisService,
    private readonly world: WorldService,
    @InjectConfig() private readonly config: AppConfig,
  ) {
    this.redis.client.defineCommand(PRESENCE_REMOVE_COMMAND, { numberOfKeys: 2, lua: PRESENCE_REMOVE_LUA });
  }

  onApplicationBootstrap(): void {
    this.timer = setInterval(this.onReady, PRESENCE_REFRESH_MS);
    this.timer.unref();
    this.redis.client.on('ready', this.onReady);
  }

  onApplicationShutdown(): void {
    this.stopRefresh();
  }

  /** HGETALL; không có hash → null; Redis lỗi → throw (handshake trả INTERNAL). */
  async read(accountId: string): Promise<PresenceRecord | null> {
    const h = await this.redis.client.hgetall(presenceKey(accountId));
    if (h.socketId === undefined && h.characterId === undefined) return null;
    const since = Number(h.since);
    return {
      instanceId: h.instanceId ?? '',
      socketId: h.socketId ?? '',
      characterId: h.characterId ?? '',
      mapId: h.mapId ?? '',
      since: Number.isFinite(since) ? since : 0,
    };
  }

  /** Ghi đủ trường + PEXPIRE + ZADD; ZREM các nhân vật vừa bị gỡ (khác nhân vật mới) khỏi `online:chars`. */
  async write(accountId: string, r: OwnedRecord, evictedCharacterIds: readonly string[] = []): Promise<void> {
    this.owned.set(accountId, { ...r });
    const multi = this.redis.client.multi();
    this.queueRecord(multi, accountId, r, Date.now());
    for (const id of evictedCharacterIds) if (id !== r.characterId) multi.zrem(ONLINE_CHARS_KEY, id);
    await execOrThrow(multi);
  }

  /** Script Lua so-rồi-xoá (presence.lua.ts). */
  async removeIfOwner(accountId: string, socketId: string, characterId: string): Promise<void> {
    if (this.owned.get(accountId)?.socketId === socketId) this.owned.delete(accountId);
    await this.redis.client.dwPresenceRemove(presenceKey(accountId), ONLINE_CHARS_KEY, socketId, characterId);
  }

  /** Ghi lại toàn bộ bản ghi của mọi entity trong RAM rồi dọn thành viên cũ của `online:chars`. Không bao giờ throw. */
  async refreshAll(): Promise<void> {
    if (!this.redis.isReady) return;
    try {
      const now = Date.now();
      const multi = this.redis.client.multi();
      this.world.forEachEntity((e) => {
        const socketId = e.link?.socket.id ?? '';
        const since = this.owned.get(e.accountId)?.since ?? now;
        this.queueRecord(
          multi,
          e.accountId,
          { socketId, characterId: e.characterId, mapId: e.instance.mapId, since },
          now,
        );
      });
      multi.zremrangebyscore(ONLINE_CHARS_KEY, '-inf', now - ONLINE_STALE_MS);
      await execOrThrow(multi);
    } catch (err) {
      this.logger.warn({ msg: 'presence.refresh_failed', error: describeError(err) });
    }
  }

  stopRefresh(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    this.redis.client.off('ready', this.onReady);
  }

  /** Xoá mọi bản ghi tiến trình này còn giữ (khi tắt server, trước khi Redis đóng). Best effort. */
  async removeAllOwned(): Promise<void> {
    const entries = [...this.owned.entries()];
    await Promise.allSettled(entries.map(([accountId, r]) => this.removeIfOwner(accountId, r.socketId, r.characterId)));
  }

  private queueRecord(multi: ChainableCommander, accountId: string, r: OwnedRecord, nowMs: number): void {
    const key = presenceKey(accountId);
    multi.hset(key, {
      instanceId: this.config.GAME_INSTANCE_ID,
      socketId: r.socketId,
      characterId: r.characterId,
      mapId: r.mapId,
      since: String(r.since),
    });
    multi.pexpire(key, PRESENCE_TTL_MS);
    multi.zadd(ONLINE_CHARS_KEY, nowMs, r.characterId);
  }
}
