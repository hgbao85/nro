// PROTOCOL.md mục 2.2, NT1-49, A-193, A-196, A-210, A-296: mỗi bước hỏng trả đúng mã và các bước sau không chạy; lần
// chờ bị treo hết hạn ở 8 s với INTERNAL và khoá tài khoản được nhả; đang tắt server → INTERNAL trước bước 0.
import type { AccessTokenClaims, ConnectErrorData } from '@dw/shared';
import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppConfig } from '../../infra/config/app-config';
import type { RedisService } from '../../infra/redis';
import type { AccessTokenCheck, AccessTokenVerifier, PendingRevocations } from '../auth';
import type { CharacterRepository, PlayLoad } from '../character';
import type { MapService } from '../map';
import type { ServerStatusService } from '../server-status';
import { AccountLocks, type GameSocket } from '../world';
import type { SocketConnectionLimiter } from './connection-limiter';
import { HandshakeRejection } from './handshake-rejection';
import { HandshakeService } from './handshake.service';
import { SessionRevocationCheck } from './revocation-check';
import type { SessionAttacher } from './session-attacher';
import type { SessionPlanStep } from './session-plan-step';
import type { SessionPlan } from './session-planner';
import { ShutdownGate } from './shutdown-gate';

Logger.overrideLogger(false);

const CHARACTER_ID = '6f1c2a4e-1b7d-4c3e-9a55-0d2b8f7e6a11';
const claims: AccessTokenClaims = { sub: 'acc-1', sid: 'sid-1', role: 'PLAYER', iat: 100, exp: 200 };
const okAuth = { token: 'x'.repeat(40), characterId: CHARACTER_ID, protocolVersion: 1, clientVersion: '0.1.0' };
const row = { id: CHARACTER_ID, mapId: 'dawn_village', posX: 400, posY: 512, facing: 'RIGHT' };
const ACTIVE_LOAD = { account: { status: 'ACTIVE', role: 'PLAYER' }, character: row } as unknown as PlayLoad;
const PLAN: SessionPlan = { kind: 'fresh', previous: undefined, evictEntities: [] };

function setup(over: { maintenance?: boolean } = {}) {
  const limiter = { consumeIp: vi.fn(() => Promise.resolve()), consumeAccount: vi.fn(() => Promise.resolve()) };
  const verifier = { verify: vi.fn((): AccessTokenCheck => ({ ok: true, claims })) };
  const locks = new AccountLocks();
  const pending = { has: vi.fn(() => false), awaitingReload: vi.fn(() => false) };
  const redis = { isReady: true, client: { exists: vi.fn(() => Promise.resolve(0)) } };
  const revocation = new SessionRevocationCheck(
    pending as unknown as PendingRevocations,
    redis as unknown as RedisService,
  );
  const characters = { loadForPlay: vi.fn((): Promise<PlayLoad> => Promise.resolve(ACTIVE_LOAD)) };
  const serverStatus = {
    isMaintenanceMode: () => over.maintenance === true,
    getPublicStatus: vi.fn(() => Promise.resolve({ maintenance: { message: 'Bảo trì tới 22h' }, announcements: [] })),
  };
  const maps = {
    resolveLoadPosition: vi.fn(() => ({
      map: { mapId: 'dawn_village' },
      x: 400,
      y: 512,
      facing: 'right',
      reset: null,
    })),
  };
  const planStep = { plan: vi.fn(() => Promise.resolve(PLAN)), assertCapacity: vi.fn() };
  const attacher = { attach: vi.fn(() => Promise.resolve({})) };
  const config = { MIN_CLIENT_VERSION: '0.1.0' } as AppConfig;
  const gate = new ShutdownGate();
  const service = new HandshakeService(
    limiter as unknown as SocketConnectionLimiter,
    verifier as unknown as AccessTokenVerifier,
    locks,
    revocation,
    characters as unknown as CharacterRepository,
    serverStatus as unknown as ServerStatusService,
    maps as unknown as MapService,
    planStep as unknown as SessionPlanStep,
    attacher as unknown as SessionAttacher,
    gate,
    { now: () => Date.now() },
    config,
  );
  const run = async (...args: [auth?: unknown]): Promise<ConnectErrorData | 'OK'> => {
    const auth = args.length === 0 ? okAuth : args[0];
    const socket = { id: 's', handshake: { address: '::ffff:127.0.0.1', auth } } as unknown as GameSocket;
    const next = vi.fn();
    await service.run(socket, next);
    expect(next).toHaveBeenCalledTimes(1);
    const err: unknown = next.mock.calls[0]?.[0];
    return err === undefined ? 'OK' : (err as { data: ConnectErrorData }).data;
  };
  return {
    run,
    limiter,
    verifier,
    locks,
    pending,
    redis,
    characters,
    serverStatus,
    maps,
    planStep,
    attacher,
    service,
    gate,
  };
}

describe('HandshakeService — thứ tự bước và mã lỗi', () => {
  afterEach(() => vi.useRealTimers());

  it('đủ bước → next() không lỗi; kế hoạch, dòng DB và role từ DB chuyển cho bước 10', async () => {
    const t = setup();
    await expect(t.run()).resolves.toBe('OK');
    expect(t.limiter.consumeIp).toHaveBeenCalledWith('127.0.0.1');
    expect(t.limiter.consumeAccount).toHaveBeenCalledWith('acc-1');
    expect(t.characters.loadForPlay).toHaveBeenCalledWith('acc-1', CHARACTER_ID);
    expect(t.attacher.attach).toHaveBeenCalledWith(
      expect.objectContaining({ claims, role: 'PLAYER', row, plan: PLAN, ip: '127.0.0.1' }),
      expect.any(Object),
    );
    expect(t.locks.isHeld('acc-1')).toBe(false);
  });

  it('đang tắt server → INTERNAL trước bước 0, không bước nào chạy (A-296)', async () => {
    const t = setup();
    t.gate.close(0);
    await expect(t.run()).resolves.toMatchObject({ code: 'INTERNAL' });
    expect(t.limiter.consumeIp).not.toHaveBeenCalled();
    expect(t.verifier.verify).not.toHaveBeenCalled();
    expect(t.attacher.attach).not.toHaveBeenCalled();
  });

  it('bước 0: vượt giới hạn IP → RATE_LIMITED + retryAfterMs; các bước sau không chạy', async () => {
    const t = setup();
    t.limiter.consumeIp.mockRejectedValue(new HandshakeRejection('RATE_LIMITED', 1_200));
    await expect(t.run()).resolves.toMatchObject({ code: 'RATE_LIMITED', retryAfterMs: 1_200 });
    expect(t.verifier.verify).not.toHaveBeenCalled();
  });

  it.each<[string, unknown]>([
    ['thiếu auth', undefined],
    ['auth không phải object', 'token'],
    ['protocolVersion 2', { ...okAuth, protocolVersion: 2 }],
    ['clientVersion thấp hơn MIN_CLIENT_VERSION', { ...okAuth, clientVersion: '0.0.9' }],
    ['thiếu clientVersion', { token: okAuth.token, characterId: CHARACTER_ID, protocolVersion: 1 }],
  ])('bước 1: %s → PROTOCOL_MISMATCH trước JWT (A-193)', async (_label, auth) => {
    const t = setup();
    await expect(t.run(auth)).resolves.toMatchObject({
      code: 'PROTOCOL_MISMATCH',
      message: expect.any(String) as string,
    });
    expect(t.verifier.verify).not.toHaveBeenCalled();
  });

  it('bước 2: thiếu/ngắn token → AUTH_INVALID; hết hạn → AUTH_EXPIRED; bước 3 không chạy', async () => {
    const t = setup();
    await expect(t.run({ ...okAuth, token: undefined })).resolves.toMatchObject({ code: 'AUTH_INVALID' });
    await expect(t.run({ ...okAuth, token: 'short' })).resolves.toMatchObject({ code: 'AUTH_INVALID' });
    t.verifier.verify.mockReturnValue({ ok: false, code: 'AUTH_EXPIRED' });
    await expect(t.run()).resolves.toMatchObject({ code: 'AUTH_EXPIRED' });
    expect(t.limiter.consumeAccount).not.toHaveBeenCalled();
  });

  it('bị khoá + JWT sai → AUTH_INVALID (không lộ trạng thái tài khoản)', async () => {
    const t = setup();
    t.verifier.verify.mockReturnValue({ ok: false, code: 'AUTH_INVALID' });
    t.characters.loadForPlay.mockResolvedValue({
      account: { status: 'BANNED', role: 'PLAYER' },
      character: null,
    } as PlayLoad);
    await expect(t.run()).resolves.toMatchObject({ code: 'AUTH_INVALID' });
    expect(t.characters.loadForPlay).not.toHaveBeenCalled();
  });

  it('bước 3: vượt giới hạn tài khoản → RATE_LIMITED; bước 4 không chạy', async () => {
    const t = setup();
    t.limiter.consumeAccount.mockRejectedValue(new HandshakeRejection('RATE_LIMITED', 900));
    await expect(t.run()).resolves.toMatchObject({ code: 'RATE_LIMITED', retryAfterMs: 900 });
    expect(t.pending.has).not.toHaveBeenCalled();
  });

  it('bước 4: sid trong PendingRevocations → AUTH_INVALID mà không gọi Redis', async () => {
    const t = setup();
    t.pending.has.mockReturnValue(true);
    await expect(t.run()).resolves.toMatchObject({ code: 'AUTH_INVALID' });
    expect(t.redis.client.exists).not.toHaveBeenCalled();
    expect(t.characters.loadForPlay).not.toHaveBeenCalled();
  });

  it('bước 4: đang nạp lại danh sách thu hồi → INTERNAL; Redis chưa sẵn sàng → INTERNAL; key thu hồi có → AUTH_INVALID', async () => {
    const t = setup();
    t.pending.awaitingReload.mockReturnValueOnce(true);
    await expect(t.run()).resolves.toMatchObject({ code: 'INTERNAL' });
    expect(t.pending.awaitingReload).toHaveBeenCalledWith(100);
    t.redis.isReady = false;
    await expect(t.run()).resolves.toMatchObject({ code: 'INTERNAL' });
    t.redis.isReady = true;
    t.redis.client.exists.mockResolvedValueOnce(1);
    await expect(t.run()).resolves.toMatchObject({ code: 'AUTH_INVALID' });
    t.redis.client.exists.mockRejectedValueOnce(new Error('down'));
    await expect(t.run()).resolves.toMatchObject({ code: 'INTERNAL' });
    expect(t.characters.loadForPlay).not.toHaveBeenCalled();
  });

  it.each<[string, string, PlayLoad]>([
    ['không có tài khoản', 'AUTH_INVALID', { account: null, character: null }],
    [
      'tài khoản bị khoá',
      'ACCOUNT_BANNED',
      { account: { status: 'BANNED', role: 'ADMIN' }, character: null } as PlayLoad,
    ],
    [
      'không có nhân vật',
      'CHARACTER_NOT_FOUND',
      { account: { status: 'ACTIVE', role: 'PLAYER' }, character: null } as PlayLoad,
    ],
  ])('bước 5–7: %s → %s; bước 8 không chạy', async (_label, code, load) => {
    const t = setup();
    t.characters.loadForPlay.mockResolvedValue(load);
    await expect(t.run()).resolves.toMatchObject({ code });
    expect(t.planStep.plan).not.toHaveBeenCalled();
  });

  it('bước 6: bảo trì → MAINTENANCE kèm nội dung thông báo bảo trì (A-210); ADMIN vẫn vào', async () => {
    const t = setup({ maintenance: true });
    await expect(t.run()).resolves.toEqual({ code: 'MAINTENANCE', message: 'Bảo trì tới 22h' });
    t.characters.loadForPlay.mockResolvedValue({
      account: { status: 'ACTIVE', role: 'ADMIN' },
      character: row,
    } as unknown as PlayLoad);
    await expect(t.run()).resolves.toBe('OK');
  });

  it('characterId không phải UUID → truy vấn với null (không đọc nhân vật)', async () => {
    const t = setup();
    t.characters.loadForPlay.mockResolvedValue({
      account: { status: 'ACTIVE', role: 'PLAYER' },
      character: null,
    } as PlayLoad);
    await expect(t.run({ ...okAuth, characterId: 'abc' })).resolves.toMatchObject({ code: 'CHARACTER_NOT_FOUND' });
    expect(t.characters.loadForPlay).toHaveBeenCalledWith('acc-1', null);
  });

  it('DB lỗi → INTERNAL', async () => {
    const t = setup();
    t.characters.loadForPlay.mockRejectedValue(new Error('P1001'));
    await expect(t.run()).resolves.toMatchObject({ code: 'INTERNAL' });
  });

  it('bước 9: hết chỗ → SERVER_FULL, bước 10 không chạy; bước 10 từ chối → đúng mã', async () => {
    const t = setup();
    t.planStep.assertCapacity.mockImplementationOnce(() => {
      throw new HandshakeRejection('SERVER_FULL');
    });
    await expect(t.run()).resolves.toMatchObject({ code: 'SERVER_FULL' });
    expect(t.attacher.attach).not.toHaveBeenCalled();
    t.attacher.attach.mockRejectedValueOnce(new HandshakeRejection('AUTH_INVALID'));
    await expect(t.run()).resolves.toMatchObject({ code: 'AUTH_INVALID' });
  });

  it('Prisma treo → INTERNAL đúng lúc hết hạn 8 s và khoá tài khoản được nhả', async () => {
    vi.useFakeTimers();
    const t = setup();
    t.characters.loadForPlay.mockReturnValueOnce(new Promise<PlayLoad>(() => undefined));
    const outcome = t.run();
    await vi.advanceTimersByTimeAsync(7_999);
    expect(t.locks.isHeld('acc-1')).toBe(true);
    await vi.advanceTimersByTimeAsync(1);
    await expect(outcome).resolves.toMatchObject({ code: 'INTERNAL' });
    expect(t.locks.isHeld('acc-1')).toBe(false);
    const second = t.run();
    await vi.advanceTimersByTimeAsync(0);
    await expect(second).resolves.toBe('OK');
  });

  it('Redis treo ở bước 0 → INTERNAL khi hết hạn', async () => {
    vi.useFakeTimers();
    const t = setup();
    t.limiter.consumeIp.mockReturnValueOnce(new Promise<void>(() => undefined));
    const outcome = t.run();
    await vi.advanceTimersByTimeAsync(8_000);
    await expect(outcome).resolves.toMatchObject({ code: 'INTERNAL' });
  });

  it('chờ khoá quá hạn (handshake khác cùng tài khoản đang treo) → INTERNAL', async () => {
    vi.useFakeTimers();
    const t = setup();
    t.characters.loadForPlay.mockReturnValueOnce(new Promise<PlayLoad>(() => undefined));
    const first = t.run();
    await vi.advanceTimersByTimeAsync(4_000);
    const second = t.run();
    await vi.advanceTimersByTimeAsync(4_000);
    await expect(first).resolves.toMatchObject({ code: 'INTERNAL' });
    await vi.advanceTimersByTimeAsync(4_000);
    await expect(second).resolves.toBe('OK');
  });
});
