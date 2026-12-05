// A-272, A-273 (PROTOCOL.md mục 1.4, 2.2 bước 10; D-15, D-30): thu hồi phiên hoặc xoá nhân vật xảy ra SAU khi handshake
// đã qua bước 4–7 mà trước lúc gắn socket → handshake bị từ chối đúng mã, không entity, không presence (trước đây socket
// vẫn vào game và chơi tiếp trên sid đã thu hồi). Namespace mặc định `/` bị từ chối và không giữ socket nào.
// Cửa sổ chạy đua được tạo bằng cách bọc PresenceService.read (bước 8): thao tác REST chạy xong ngay trong lần đọc đó.
import { PROTOCOL_VERSION, SOCKET_PATH } from '@dw/shared';
import { Redis } from 'ioredis';
import { io as connectClient } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../src/infra/prisma/prisma.service';
import { RedisService } from '../src/infra/redis';
import { PendingRevocations, SessionRevoker } from '../src/modules/auth';
import { CharacterService } from '../src/modules/character';
import { PresenceService } from '../src/modules/session/presence.service';
import { WorldService } from '../src/modules/world';
import { RELAXED_AUTH_ENV } from './support/auth-http';
import { connectGame, type GameClient, handshakeAuth, sleep } from './support/game-client';
import { type PlayerWithCharacter, playerWithCharacter } from './support/game-fixtures';
import { resetTestData } from './support/reset-test-data';
import { RELAXED_SOCKET_ENV } from './support/socket-env';
import { listenTestApp, type TestApp } from './support/test-app';
import { resolveTestTargets } from './support/test-targets';

type ListeningApp = TestApp & { baseUrl: string };

const presenceKey = (accountId: string): string => `presence:acc:${accountId}`;

let main: ListeningApp;
let redis: Redis;
const clients: GameClient[] = [];

beforeAll(async () => {
  await resetTestData();
  main = await listenTestApp({ ...RELAXED_AUTH_ENV, ...RELAXED_SOCKET_ENV });
  redis = new Redis(resolveTestTargets().redisUrl);
});
afterEach(() => {
  vi.restoreAllMocks();
  for (const c of clients.splice(0)) c.close();
});
afterAll(async () => {
  redis?.disconnect();
  await main?.close();
});

const seed = (): Promise<PlayerWithCharacter> => playerWithCharacter(main.app.get(PrismaService), main.config);

/** Chạy `during` ngay sau lần đọc presence (bước 8) của đúng tài khoản `accountId`, một lần. */
function duringPlanStep(accountId: string, during: () => Promise<void>): void {
  const presence = main.app.get(PresenceService);
  const original = presence.read.bind(presence);
  let pending = true;
  vi.spyOn(presence, 'read').mockImplementation(async (id: string) => {
    const record = await original(id);
    if (pending && id === accountId) {
      pending = false;
      await during();
    }
    return record;
  });
}

/** Từ chối đúng mã; không entity, không presence, không thành viên `online:chars`. */
async function expectRejectedClean(p: PlayerWithCharacter, code: string): Promise<void> {
  const c = connectGame(main.baseUrl, handshakeAuth(p.player, p.characterId), { reconnection: false });
  clients.push(c);
  expect((await c.connectError()).code).toBe(code);
  await sleep(300);
  expect(c.log.map((e) => e.event)).toEqual([]);
  expect(main.app.get(WorldService).findByCharacter(p.characterId)).toBeUndefined();
  expect(await redis.exists(presenceKey(p.player.accountId))).toBe(0);
  expect(await redis.zscore('online:chars', p.characterId)).toBeNull();
}

describe('thao tác REST xen vào giữa bước 4–7 và bước 10', () => {
  it('thu hồi phiên (đăng xuất) trong lúc handshake → AUTH_INVALID dù Redis đã ghi xong key', async () => {
    const p = await seed();
    duringPlanStep(p.player.accountId, async () => {
      await main.app.get(SessionRevoker).revoke([p.player.sid], 'LOGOUT');
      expect(main.app.get(PendingRevocations).has(p.player.sid)).toBe(false); // đã rời danh sách chờ
      expect(await main.app.get(RedisService).client.exists(`auth:revoked:sid:${p.player.sid}`)).toBe(1);
    });
    await expectRejectedClean(p, 'AUTH_INVALID');
  });

  it('xoá nhân vật (DELETE /api/characters/:id) trong lúc handshake → CHARACTER_NOT_FOUND, không vào world', async () => {
    const p = await seed();
    const prisma = main.app.get(PrismaService);
    const { name } = await prisma.character.findUniqueOrThrow({ where: { id: p.characterId }, select: { name: true } });
    duringPlanStep(p.player.accountId, async () => {
      await main.app
        .get(CharacterService)
        .remove(p.player.accountId, p.characterId, name, { ip: '127.0.0.1', userAgent: null });
    });
    await expectRejectedClean(p, 'CHARACTER_NOT_FOUND');
    const row = await prisma.character.findUniqueOrThrow({
      where: { id: p.characterId },
      select: { deletedAt: true },
    });
    expect(row.deletedAt).not.toBeNull();
  });

  it('thao tác của tài khoản KHÁC trong lúc handshake không ảnh hưởng', async () => {
    const p = await seed();
    const other = await seed();
    duringPlanStep(p.player.accountId, async () => {
      await main.app.get(SessionRevoker).revoke([other.player.sid], 'LOGOUT');
    });
    const c = connectGame(main.baseUrl, handshakeAuth(p.player, p.characterId), { reconnection: false });
    clients.push(c);
    await c.next('session:welcome');
    await c.next('map:enter');
  });
});

describe('namespace mặc định `/` (A-273)', () => {
  it('CONNECT tới `/` → connect_error PROTOCOL_MISMATCH, không giữ socket, không tốn lượt kết nối theo IP', async () => {
    const ipKey = 'rl:socket_ip:127.0.0.1';
    await redis.del(ipKey);
    const socket = connectClient(`${main.baseUrl}/`, {
      path: SOCKET_PATH,
      transports: ['websocket'],
      reconnection: false,
      forceNew: true,
      auth: { protocolVersion: PROTOCOL_VERSION, clientVersion: '0.1.0' },
    });
    try {
      const data = await new Promise<unknown>((resolve, reject) => {
        socket.on('connect', () => reject(new Error('namespace / không được nhận kết nối')));
        socket.on('connect_error', (err: Error & { data?: unknown }) => resolve(err.data));
      });
      expect(data).toMatchObject({ code: 'PROTOCOL_MISMATCH' });
      expect(socket.connected).toBe(false);
      expect(await redis.zcard(ipKey)).toBe(0);
    } finally {
      socket.close();
    }
  });
});
