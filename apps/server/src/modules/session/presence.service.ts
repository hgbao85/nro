// Presence trên Redis (DATABASE.md mục 10.1; ARCHITECTURE.md mục 11.2; A-212):
// - `presence:acc:{accountId}` hash { instanceId, socketId, characterId, mapId, since }, PEXPIRE PRESENCE_TTL_MS;
// - `online:chars` sorted set characterId → epoch ms lần ghi/làm mới gần nhất.
// Chỉ ghi sau khi socket đã gắn thành công; ghi lỗi chỉ log, lần làm mới 20 s kế tiếp ghi lại toàn bộ (cả entity
// LINKDEAD/LOADING không socket, với `socketId` rỗng, để TTL không hết trong grace). Xoá bằng script Lua so-rồi-xoá
// theo `socketId` tiến trình ghi gần nhất cho tài khoản, ở mọi lần gỡ entity khỏi RAM trừ `takeover` (bản ghi mới của
// handshake ghi đè và ZREM nhân vật cũ) (A-212, A-289). Timer làm mới `unref()`, không bao giờ chạy trong tick.
import { Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import type { ChainableCommander, Result } from 'ioredis';
import { describeError } from '../../common/utils/describe-error';
import { type AppConfig, InjectConfig } from '../../infra/config/app-config';
import { RedisService } from '../../infra/redis';
import { type PlayerEntity, WorldService } from '../world';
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
/** socketId không bao giờ có trong hash: script Lua chỉ còn ZREM nhân vật khi hash trỏ nhân vật khác. */
export const PRESENCE_NO_MATCH = '\u0000';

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
    this.world.onLeave((e, cause) => {
      if (cause !== 'takeover') void this.forgetEntity(e.accountId, e.characterId);
    });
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

  /**
   * Entity bị gỡ khỏi RAM (trừ takeover): xoá có điều kiện theo `socketId` tiến trình ghi gần nhất cho tài khoản (bản ghi
   * đang trỏ nhân vật khác → socketId không khớp, chỉ ZREM nhân vật). Không bao giờ throw: lỗi chỉ log (A-289).
   */
  async forgetEntity(accountId: string, characterId: string): Promise<void> {
    const r = this.owned.get(accountId);
    const socketId = r !== undefined && r.characterId === characterId ? r.socketId : PRESENCE_NO_MATCH;
    await this.removeLogged(accountId, socketId, characterId);
  }

  /**
   * Ghi lại toàn bộ bản ghi của mọi entity trong RAM (socketId rỗng khi không có socket) rồi dọn thành viên cũ của
   * `online:chars`; ghi xong thì `owned` theo đúng bản vừa ghi (bỏ entity đã rời hoặc đã đổi socket trong lúc chờ).
   * Nhân vật rời RAM trong lúc chờ (không còn entity nào): lần xoá của `forgetEntity` đã gửi với `socketId` cũ và Redis
   * chạy nó SAU `MULTI` này (hash khi đó mang `socketId` của lần làm mới), nên xoá lại có điều kiện theo đúng `socketId`
   * vừa ghi; bản ghi mới hơn của handshake khác không khớp nên không bị đụng (A-316). Không bao giờ throw.
   */
  async refreshAll(): Promise<void> {
    if (!this.redis.isReady) return;
    try {
      const now = Date.now();
      const multi = this.redis.client.multi();
      const written: Array<{ e: PlayerEntity; r: OwnedRecord }> = [];
      this.world.forEachEntity((e) => {
        const r: OwnedRecord = {
          socketId: e.link?.socket.id ?? '',
          characterId: e.characterId,
          mapId: e.instance.mapId,
          since: this.owned.get(e.accountId)?.since ?? now,
        };
        this.queueRecord(multi, e.accountId, r, now);
        written.push({ e, r });
      });
      multi.zremrangebyscore(ONLINE_CHARS_KEY, '-inf', now - ONLINE_STALE_MS);
      await execOrThrow(multi);
      for (const { e, r } of written) {
        const current = this.world.findByCharacter(e.characterId);
        if (current === undefined) void this.removeLogged(e.accountId, r.socketId, e.characterId);
        else if (current === e && (e.link?.socket.id ?? '') === r.socketId) this.owned.set(e.accountId, r);
      }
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

  /** `removeIfOwner` không bao giờ throw: lỗi chỉ log (A-289). */
  private async removeLogged(accountId: string, socketId: string, characterId: string): Promise<void> {
    try {
      await this.removeIfOwner(accountId, socketId, characterId);
    } catch (err) {
      this.logger.warn({
        msg: 'presence.write_failed',
        op: 'remove',
        accountId,
        characterId,
        error: describeError(err),
      });
    }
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
