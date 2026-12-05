// DATABASE.md mục 10.1, A-212: trường hash presence, PEXPIRE 60 000, ZADD/ZREM online:chars, làm mới mỗi 20 s,
// xoá có điều kiện bằng script Lua (đúng tham số), lỗi làm mới chỉ log.
import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppConfig } from '../../infra/config/app-config';
import type { RedisService } from '../../infra/redis';
import type { PlayerEntity, WorldService } from '../world';
import { PRESENCE_REMOVE_COMMAND, PRESENCE_REMOVE_LUA } from './presence.lua';
import { ONLINE_CHARS_KEY, PresenceService, presenceKey } from './presence.service';
import { PRESENCE_REFRESH_MS, PRESENCE_TTL_MS } from './session.constants';

Logger.overrideLogger(false);

type Call = [string, ...unknown[]];

function fakeRedis(execResult: () => Promise<Array<[Error | null, unknown]> | null> = () => Promise.resolve([])) {
  const batches: Call[][] = [];
  const listeners = new Map<string, () => void>();
  const client = {
    defineCommand: vi.fn(),
    hgetall: vi.fn((_key: string): Promise<Record<string, string>> => Promise.resolve({})),
    dwPresenceRemove: vi.fn(() => Promise.resolve(1)),
    on: vi.fn((event: string, fn: () => void) => listeners.set(event, fn)),
    off: vi.fn((event: string) => listeners.delete(event)),
    multi: () => {
      const calls: Call[] = [];
      batches.push(calls);
      const chain = {
        hset: (...a: unknown[]) => (calls.push(['hset', ...a]), chain),
        pexpire: (...a: unknown[]) => (calls.push(['pexpire', ...a]), chain),
        zadd: (...a: unknown[]) => (calls.push(['zadd', ...a]), chain),
        zrem: (...a: unknown[]) => (calls.push(['zrem', ...a]), chain),
        zremrangebyscore: (...a: unknown[]) => (calls.push(['zremrangebyscore', ...a]), chain),
        exec: execResult,
      };
      return chain;
    },
  };
  const redis = { client, isReady: true } as unknown as RedisService;
  return { redis, client, batches, listeners };
}

const config = { GAME_INSTANCE_ID: 'game-1' } as AppConfig;

function service(redis: RedisService, entities: PlayerEntity[] = []): PresenceService {
  const world = { forEachEntity: (fn: (e: PlayerEntity) => void) => entities.forEach(fn) } as unknown as WorldService;
  return new PresenceService(redis, world, config);
}

describe('PresenceService', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
  });
  afterEach(() => vi.useRealTimers());

  it('đăng ký script Lua so-rồi-xoá với 2 key', () => {
    const { redis, client } = fakeRedis();
    service(redis);
    expect(client.defineCommand).toHaveBeenCalledWith(PRESENCE_REMOVE_COMMAND, {
      numberOfKeys: 2,
      lua: PRESENCE_REMOVE_LUA,
    });
    for (const cmd of ['HGET', 'DEL', 'ZREM']) expect(PRESENCE_REMOVE_LUA).toContain(`'${cmd}'`);
  });

  it('write: đủ trường + PEXPIRE 60000 + ZADD; ZREM nhân vật bị gỡ khác nhân vật mới', async () => {
    const { redis, batches } = fakeRedis();
    await service(redis).write('acc', { socketId: 's1', characterId: 'c1', mapId: 'dawn_village', since: 42 }, [
      'c0',
      'c1',
    ]);
    expect(batches).toEqual([
      [
        [
          'hset',
          presenceKey('acc'),
          { instanceId: 'game-1', socketId: 's1', characterId: 'c1', mapId: 'dawn_village', since: '42' },
        ],
        ['pexpire', 'presence:acc:acc', PRESENCE_TTL_MS],
        ['zadd', ONLINE_CHARS_KEY, 1_000_000, 'c1'],
        ['zrem', 'online:chars', 'c0'],
      ],
    ]);
    expect(PRESENCE_TTL_MS).toBe(60_000);
  });

  it('write: lệnh trong MULTI lỗi → reject', async () => {
    const { redis } = fakeRedis(() => Promise.resolve([[new Error('READONLY'), null]]));
    await expect(
      service(redis).write('acc', { socketId: 's', characterId: 'c', mapId: 'm', since: 1 }),
    ).rejects.toThrow('READONLY');
  });

  it('read: không có hash → null; có → bản ghi có kiểu', async () => {
    const { redis, client } = fakeRedis();
    const svc = service(redis);
    await expect(svc.read('acc')).resolves.toBeNull();
    client.hgetall.mockResolvedValueOnce({
      instanceId: 'game-2',
      socketId: 's',
      characterId: 'c',
      mapId: 'm',
      since: '7',
    });
    await expect(svc.read('acc')).resolves.toEqual({
      instanceId: 'game-2',
      socketId: 's',
      characterId: 'c',
      mapId: 'm',
      since: 7,
    });
    client.hgetall.mockRejectedValueOnce(new Error('down'));
    await expect(svc.read('acc')).rejects.toThrow('down');
  });

  it('removeIfOwner: gọi script với đúng key và tham số', async () => {
    const { redis, client } = fakeRedis();
    await service(redis).removeIfOwner('acc', 's1', 'c1');
    expect(client.dwPresenceRemove).toHaveBeenCalledWith('presence:acc:acc', 'online:chars', 's1', 'c1');
  });

  it('làm mới mỗi 20 s và khi Redis ready: ghi lại mọi entity (socketId rỗng khi không có socket), dọn online:chars cũ', async () => {
    const entities = [
      { accountId: 'a1', characterId: 'c1', link: { socket: { id: 's1' } }, instance: { mapId: 'dawn_village' } },
      { accountId: 'a2', characterId: 'c2', link: null, instance: { mapId: 'windy_meadow' } },
    ] as unknown as PlayerEntity[];
    const { redis, batches, listeners } = fakeRedis();
    const svc = service(redis, entities);
    svc.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(PRESENCE_REFRESH_MS - 1);
    expect(batches).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(batches).toHaveLength(1);
    const now = 1_000_000 + PRESENCE_REFRESH_MS;
    expect(batches[0]).toEqual([
      [
        'hset',
        'presence:acc:a1',
        { instanceId: 'game-1', socketId: 's1', characterId: 'c1', mapId: 'dawn_village', since: String(now) },
      ],
      ['pexpire', 'presence:acc:a1', 60_000],
      ['zadd', 'online:chars', now, 'c1'],
      [
        'hset',
        'presence:acc:a2',
        { instanceId: 'game-1', socketId: '', characterId: 'c2', mapId: 'windy_meadow', since: String(now) },
      ],
      ['pexpire', 'presence:acc:a2', 60_000],
      ['zadd', 'online:chars', now, 'c2'],
      ['zremrangebyscore', 'online:chars', '-inf', now - 60_000],
    ]);
    listeners.get('ready')?.();
    await vi.advanceTimersByTimeAsync(0);
    expect(batches).toHaveLength(2);
    svc.stopRefresh();
    await vi.advanceTimersByTimeAsync(PRESENCE_REFRESH_MS * 3);
    expect(batches).toHaveLength(2);
    expect(listeners.has('ready')).toBe(false);
  });

  it('làm mới lỗi → chỉ log presence.refresh_failed, không ném', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn');
    const { redis } = fakeRedis(() => Promise.reject(new Error('down')));
    await expect(service(redis).refreshAll()).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith(expect.objectContaining({ msg: 'presence.refresh_failed' }));
  });

  it('removeAllOwned xoá đúng các bản ghi tiến trình đã ghi', async () => {
    const { redis, client } = fakeRedis();
    const svc = service(redis);
    await svc.write('a1', { socketId: 's1', characterId: 'c1', mapId: 'm', since: 1 });
    await svc.write('a2', { socketId: 's2', characterId: 'c2', mapId: 'm', since: 1 });
    await svc.removeIfOwner('a2', 's2', 'c2');
    client.dwPresenceRemove.mockClear();
    await svc.removeAllOwned();
    expect(client.dwPresenceRemove.mock.calls).toEqual([['presence:acc:a1', 'online:chars', 's1', 'c1']]);
  });
});
