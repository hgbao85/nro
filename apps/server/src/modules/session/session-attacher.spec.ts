// S6.1, A-196, A-197, A-212, A-272, A-287, A-290, A-296: bước 10 của handshake. Đoạn đồng bộ kiểm transport, sid/tài khoản/nhân vật vừa bị
// thu hồi/khoá/xoá, kế hoạch và sức chứa trước mọi thay đổi; kế hoạch đổi → lập lại đúng một lần; presence chỉ ghi khi
// gắn thành công; hẹn giờ phiên mồ côi.
import type { AccessTokenClaims, HandshakeErrorCode } from '@dw/shared';
import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppConfig } from '../../infra/config/app-config';
import type { CharacterPlayRow, CharacterRepository } from '../character';
import type { MapService, ResolvedPosition } from '../map';
import type { ServerStatusService } from '../server-status';
import type { GameSocket, MapInstance, PersistenceService, PlayerEntity, WorldService } from '../world';
import { createHandshakeDeadline } from './handshake-deadline';
import { HandshakeRejection } from './handshake-rejection';
import type { HandshakeTombstones } from './handshake-tombstones';
import type { PresenceService } from './presence.service';
import { type AttachContext, SessionAttacher } from './session-attacher';
import type { SessionDiscipline } from './session-discipline';
import type { SessionLifecycle } from './session-lifecycle.service';
import type { SessionPlanStep } from './session-plan-step';
import type { SessionPlan } from './session-planner';
import { SessionRegistry } from './session-registry';
import { ORPHAN_ATTACH_TIMEOUT_MS } from './session.constants';
import { ShutdownGate } from './shutdown-gate';
import { SocketSession } from './socket-session';

Logger.overrideLogger(false);

const clock = { now: (): number => Date.now() };
const config = { VIOLATION_KICK_COUNT: 10, VIOLATION_WINDOW_MS: 10_000 } as AppConfig;
const claims: AccessTokenClaims = { sub: 'acc', sid: 'sid', role: 'PLAYER', iat: 1, exp: 2 };
const row = {
  id: 'chr',
  appearance: { v: 1, gender: 'MALE', hairStyle: 0, hairColor: 0, outfitColor: 0 },
} as unknown as CharacterPlayRow;
const position = { map: { mapId: 'dawn_village' }, x: 400, y: 512, facing: 'right', reset: null } as ResolvedPosition;
const ENTER = {
  mapId: 'dawn_village',
  instanceId: 'dawn_village:1',
  mapVersion: 1,
  spawn: { x: 400, y: 512, facing: 'right' },
};

const fakeSocket = (id: string): GameSocket =>
  ({
    id,
    connected: true,
    conn: { readyState: 'open', close: vi.fn() },
    data: {},
    emit: vi.fn(),
  }) as unknown as GameSocket;
const fakeEntity = (characterId: string): PlayerEntity =>
  ({
    eid: 9,
    accountId: 'acc',
    characterId,
    link: null,
    linkdeadUntil: null,
    instance: { mapId: 'dawn_village' },
  }) as unknown as PlayerEntity;

function setup() {
  const registry = new SessionRegistry();
  const entities: PlayerEntity[] = [];
  const created = fakeEntity('chr');
  const instance = { mapId: 'dawn_village' } as MapInstance;
  const world = {
    findByAccount: vi.fn(() => [...entities]),
    reserveInstance: vi.fn((): MapInstance | null => instance),
    enterFresh: vi.fn(() => created),
    attachLink: vi.fn((e: PlayerEntity, link: SocketSession, reason: string) => {
      e.link = link;
      return { ...ENTER, reason };
    }),
    leave: vi.fn((e: PlayerEntity) => {
      e.link = null;
      entities.splice(entities.indexOf(e), 1);
    }),
  };
  const planStep = { plan: vi.fn<() => Promise<SessionPlan>>(), assertCapacity: vi.fn() };
  const persistence = { hasPending: vi.fn(() => false), whenIdle: vi.fn(() => Promise.resolve(true)) };
  const characters = {
    loadForPlay: vi.fn(() => Promise.resolve({ account: { status: 'ACTIVE', role: 'PLAYER' }, character: row })),
    touchLastLogin: vi.fn(() => Promise.resolve()),
  };
  const maps = { resolveLoadPosition: vi.fn(() => position) };
  const announcements = [{ id: 'n', kind: 'EVENT', title: 'Lễ hội', body: 'Vui', startsAt: null, endsAt: null }];
  const serverStatus = {
    isMaintenanceMode: () => false,
    getPublicStatus: vi.fn(() => Promise.resolve({ announcements })),
  };
  const tombstones = { rejection: vi.fn((): HandshakeErrorCode | null => null) };
  const presence = { write: vi.fn(() => Promise.resolve()) };
  const lifecycle = { kick: vi.fn(), dropIfOrphan: vi.fn() };
  const gate = new ShutdownGate();
  const attacher = new SessionAttacher(
    planStep as unknown as SessionPlanStep,
    persistence as unknown as PersistenceService,
    characters as unknown as CharacterRepository,
    maps as unknown as MapService,
    serverStatus as unknown as ServerStatusService,
    tombstones as unknown as HandshakeTombstones,
    registry,
    world as unknown as WorldService,
    presence as unknown as PresenceService,
    lifecycle as unknown as SessionLifecycle,
    {} as SessionDiscipline,
    gate,
    clock,
    config,
  );
  const socket = fakeSocket('new-sock');
  const ctx = (plan: SessionPlan): AttachContext => ({
    socket,
    ip: '127.0.0.1',
    claims,
    role: 'PLAYER',
    row,
    position,
    plan,
  });
  /** Phiên cũ đang giữ entity `characterId` của tài khoản. */
  const online = (characterId: string): { prev: SocketSession; entity: PlayerEntity } => {
    const entity = fakeEntity(characterId);
    const prev = new SocketSession({
      socket: fakeSocket('old-sock'),
      accountId: 'acc',
      sid: 'old-sid',
      role: 'PLAYER',
      characterId,
      ip: '127.0.0.1',
      connectedAt: 0,
      resumed: false,
      entity,
      control: { kick: vi.fn(), reject: vi.fn() },
      nowMs: 0,
      violations: { kickCount: 10, windowMs: 10_000, mergeMs: 1_000 },
    });
    entity.link = prev;
    registry.add(prev);
    entities.push(entity);
    return { prev, entity };
  };
  const attach = (plan: SessionPlan) => attacher.attach(ctx(plan), createHandshakeDeadline(clock));
  return {
    attach,
    registry,
    world,
    planStep,
    persistence,
    characters,
    serverStatus,
    tombstones,
    presence,
    lifecycle,
    socket,
    created,
    online,
    entities,
    gate,
  };
}

const FRESH: SessionPlan = { kind: 'fresh', previous: undefined, evictEntities: [] };
const codeOf = (p: Promise<unknown>): Promise<string> =>
  p.then(
    () => 'OK',
    (err: unknown) => (err instanceof HandshakeRejection ? err.code : String(err)),
  );

describe('SessionAttacher', () => {
  afterEach(() => vi.useRealTimers());

  it('fresh: tạo entity, gắn link login kèm thông báo, gán socket.data, đăng ký, ghi presence, chạm last_login', async () => {
    const t = setup();
    const session = await t.attach(FRESH);
    expect(t.world.enterFresh).toHaveBeenCalledWith({
      row,
      position,
      instance: { mapId: 'dawn_village' },
      appearance: { gender: 'MALE', hairStyle: 0, hairColor: 0, outfitColor: 0 },
    });
    expect(t.world.attachLink).toHaveBeenCalledWith(t.created, session, 'login', [
      { kind: 'event', text: 'Lễ hội: Vui' },
    ]);
    expect(session.pendingMapEnter).toMatchObject({ reason: 'login' });
    expect(t.socket.data).toMatchObject({
      accountId: 'acc',
      sid: 'sid',
      role: 'PLAYER',
      characterId: 'chr',
      eid: 9,
      ip: '127.0.0.1',
    });
    expect(t.registry.get('new-sock')).toBe(session);
    expect(t.presence.write).toHaveBeenCalledWith(
      'acc',
      { socketId: 'new-sock', characterId: 'chr', mapId: 'dawn_village', since: session.connectedAt },
      [],
    );
    expect(t.characters.touchLastLogin).toHaveBeenCalledWith('chr');
    expect(session.resumed).toBe(false);
  });

  it('transport đã đóng trong lúc chờ → INTERNAL, không thay đổi gì', async () => {
    const t = setup();
    (t.socket.conn as { readyState: string }).readyState = 'closed';
    await expect(codeOf(t.attach(FRESH))).resolves.toBe('INTERNAL');
    expect(t.world.enterFresh).not.toHaveBeenCalled();
    expect(t.presence.write).not.toHaveBeenCalled();
    expect(t.registry.size).toBe(0);
  });

  it.each<[HandshakeErrorCode]>([['AUTH_INVALID'], ['ACCOUNT_BANNED'], ['CHARACTER_NOT_FOUND']])(
    'thu hồi/khoá/xoá trong lúc chờ → %s, không thay đổi gì (A-272)',
    async (code) => {
      const t = setup();
      t.tombstones.rejection.mockReturnValue(code);
      await expect(codeOf(t.attach(FRESH))).resolves.toBe(code);
      expect(t.tombstones.rejection).toHaveBeenCalledWith({ sid: 'sid', accountId: 'acc', characterId: 'chr' });
      expect(t.world.reserveInstance).not.toHaveBeenCalled();
      expect(t.world.enterFresh).not.toHaveBeenCalled();
      expect(t.presence.write).not.toHaveBeenCalled();
      expect(t.registry.size).toBe(0);
    },
  );

  it('khu vừa đầy → SERVER_FULL trước mọi thay đổi (không kick, không gỡ)', async () => {
    const t = setup();
    const { prev, entity } = t.online('other');
    t.world.reserveInstance.mockReturnValue(null);
    const plan: SessionPlan = { kind: 'takeover', previous: prev, evictEntities: [entity] };
    await expect(codeOf(t.attach(plan))).resolves.toBe('SERVER_FULL');
    expect(prev.superseded).toBe(false);
    expect(t.lifecycle.kick).not.toHaveBeenCalled();
    expect(t.world.leave).not.toHaveBeenCalled();
    expect(t.presence.write).not.toHaveBeenCalled();
  });

  it('takeover: socket cũ bị đánh dấu thay thế rồi mới kick, entity cũ được gỡ, nhân vật cũ ZREM', async () => {
    const t = setup();
    const { prev, entity } = t.online('other');
    t.lifecycle.kick.mockImplementation((s: SocketSession) => expect(s.superseded).toBe(true));
    await t.attach({ kind: 'takeover', previous: prev, evictEntities: [entity] });
    expect(t.lifecycle.kick).toHaveBeenCalledExactlyOnceWith(prev, 'LOGGED_IN_ELSEWHERE');
    expect(t.world.leave).toHaveBeenCalledExactlyOnceWith(entity, 'takeover');
    expect(t.presence.write).toHaveBeenCalledWith('acc', expect.any(Object), ['other']);
  });

  it('resume: giữ entity, không đọc thông báo, không chạm last_login', async () => {
    const t = setup();
    const { prev, entity } = t.online('chr');
    const session = await t.attach({ kind: 'resume', entity, previous: prev });
    expect(t.world.attachLink).toHaveBeenCalledWith(entity, session, 'resume', []);
    expect(t.world.enterFresh).not.toHaveBeenCalled();
    expect(t.serverStatus.getPublicStatus).not.toHaveBeenCalled();
    expect(t.characters.touchLastLogin).not.toHaveBeenCalled();
    expect(session.resumed).toBe(true);
    expect(entity.link).toBe(session);
  });

  it('đang tắt server → INTERNAL trước mọi thay đổi (A-296)', async () => {
    const t = setup();
    const { prev, entity } = t.online('chr');
    t.gate.close(0);
    await expect(codeOf(t.attach({ kind: 'resume', entity, previous: prev }))).resolves.toBe('INTERNAL');
    await expect(codeOf(t.attach(FRESH))).resolves.toBe('INTERNAL');
    expect(prev.superseded).toBe(false);
    expect(t.lifecycle.kick).not.toHaveBeenCalled();
    expect(t.world.attachLink).not.toHaveBeenCalled();
    expect(t.world.reserveInstance).not.toHaveBeenCalled();
    expect(t.world.enterFresh).not.toHaveBeenCalled();
    expect(t.presence.write).not.toHaveBeenCalled();
    expect(t.registry.get('new-sock')).toBeUndefined();
  });

  it('resume entity không socket (LINKDEAD): không kick ai, quên sid đã nhớ, presence ghi socket mới (A-287, A-290)', async () => {
    const t = setup();
    const entity = fakeEntity('chr');
    t.entities.push(entity);
    t.registry.rememberDetached({ characterId: 'chr', sid: 'old-sid', accountId: 'acc' } as SocketSession);
    const session = await t.attach({ kind: 'resume', entity, previous: undefined });
    expect(t.lifecycle.kick).not.toHaveBeenCalled();
    expect(t.world.leave).not.toHaveBeenCalled();
    expect(t.world.attachLink).toHaveBeenCalledWith(entity, session, 'resume', []);
    expect(t.registry.detachedCharactersOfSid('old-sid')).toEqual([]);
    expect(t.presence.write).toHaveBeenCalledWith(
      'acc',
      { socketId: 'new-sock', characterId: 'chr', mapId: 'dawn_village', since: session.connectedAt },
      [],
    );
    expect(session.resumed).toBe(true);
  });

  it('kế hoạch đổi một lần (socket cũ vừa rời) → lập lại một lần rồi gắn', async () => {
    const t = setup();
    const { prev, entity } = t.online('other');
    const stale: SessionPlan = { kind: 'takeover', previous: prev, evictEntities: [entity] };
    t.registry.remove(prev);
    t.world.leave(entity);
    t.world.leave.mockClear();
    t.planStep.plan.mockResolvedValue(FRESH);
    const session = await t.attach(stale);
    expect(t.planStep.plan).toHaveBeenCalledTimes(1);
    expect(t.planStep.assertCapacity).toHaveBeenCalledWith(FRESH, 'dawn_village');
    expect(t.lifecycle.kick).not.toHaveBeenCalled();
    expect(t.registry.get('new-sock')).toBe(session);
  });

  it('kế hoạch vẫn đổi ở lần thứ hai → INTERNAL, không thay đổi gì', async () => {
    const t = setup();
    const { prev, entity } = t.online('other');
    const stale: SessionPlan = { kind: 'takeover', previous: prev, evictEntities: [entity] };
    t.registry.remove(prev);
    t.planStep.plan.mockResolvedValue(stale);
    await expect(codeOf(t.attach(stale))).resolves.toBe('INTERNAL');
    expect(t.planStep.plan).toHaveBeenCalledTimes(1);
    expect(t.world.enterFresh).not.toHaveBeenCalled();
    expect(t.presence.write).not.toHaveBeenCalled();
  });

  it('bản lưu đang chờ: chờ xong thì đọc lại dòng; quá hạn chờ → INTERNAL (AR-14)', async () => {
    const t = setup();
    t.persistence.hasPending.mockReturnValue(true);
    await t.attach(FRESH);
    expect(t.persistence.whenIdle).toHaveBeenCalledWith('chr', 5_000);
    expect(t.characters.loadForPlay).toHaveBeenCalledWith('acc', 'chr');
    const u = setup();
    u.persistence.hasPending.mockReturnValue(true);
    u.persistence.whenIdle.mockResolvedValue(false);
    await expect(codeOf(u.attach(FRESH))).resolves.toBe('INTERNAL');
    expect(u.world.enterFresh).not.toHaveBeenCalled();
  });

  it('đọc thông báo lỗi → không từ chối, không có thông báo (A-203)', async () => {
    const t = setup();
    t.serverStatus.getPublicStatus.mockRejectedValue(new Error('db'));
    const session = await t.attach(FRESH);
    expect(t.world.attachLink).toHaveBeenCalledWith(t.created, session, 'login', []);
  });

  it('presence ghi lỗi → chỉ log, vẫn gắn (A-212)', async () => {
    const t = setup();
    t.presence.write.mockRejectedValue(new Error('down'));
    await expect(t.attach(FRESH)).resolves.toBeInstanceOf(SocketSession);
  });

  it('hẹn giờ phiên mồ côi gọi dropIfOrphan sau ORPHAN_ATTACH_TIMEOUT_MS', async () => {
    vi.useFakeTimers();
    const t = setup();
    const session = await t.attach(FRESH);
    await vi.advanceTimersByTimeAsync(ORPHAN_ATTACH_TIMEOUT_MS - 1);
    expect(t.lifecycle.dropIfOrphan).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(t.lifecycle.dropIfOrphan).toHaveBeenCalledExactlyOnceWith(session);
  });
});
