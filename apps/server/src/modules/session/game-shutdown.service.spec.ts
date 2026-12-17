// ARCHITECTURE.md mục 8.6; AR-13, AR-26; A-296, A-297, A-300: thứ tự tắt server, mỗi bước try/catch riêng, gọi lần hai
// không làm gì, bước xoá presence treo được cắt ở 1 500 ms; D-52: kết quả bước lưu ghi vào ShutdownOutcome (mã thoát).
import { Logger } from '@nestjs/common';
import type { HttpAdapterHost } from '@nestjs/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../audit';
import type { CharacterRuntimeSnapshot } from '../character';
import type { ChatService } from '../chat';
import type { GameLoopService, PersistenceService, PlayerEntity, WorldService, WorldTransport } from '../world';
import { GameShutdownService } from './game-shutdown.service';
import type { PresenceService } from './presence.service';
import type { SessionDiscipline } from './session-discipline';
import { SessionRegistry } from './session-registry';
import { SHUTDOWN_FLUSH_TIMEOUT_MS, SHUTDOWN_STEP_TIMEOUT_MS } from './session.constants';
import { ShutdownGate } from './shutdown-gate';
import { ShutdownOutcome } from './shutdown-outcome';
import { SHUTDOWN_NOTICE } from './socket-messages';
import type { SocketSession } from './socket-session';

Logger.overrideLogger(false);

const snap = (characterId: string): CharacterRuntimeSnapshot => ({
  characterId,
  mapId: 'dawn_village',
  posX: 412.5,
  posY: 576,
  facing: 'LEFT',
  hp: 100,
  ki: 50,
  level: 2,
  exp: 120n,
  power: 10n,
  potential: 5n,
  hpPoints: 0,
  kiPoints: 0,
  atkPoints: 0,
  defPoints: 0,
  playTimeSec: 33,
});

function setup() {
  const calls: string[] = [];
  const rec =
    (name: string) =>
    (...args: unknown[]): void => {
      calls.push(args.length === 0 ? name : `${name}(${args.map((a) => JSON.stringify(a)).join(',')})`);
    };
  vi.spyOn(Logger.prototype, 'log').mockImplementation((m: unknown) => {
    if (typeof m === 'object' && m !== null && 'msg' in m) calls.push(`log:${String(m.msg)}`);
  });
  vi.spyOn(Logger.prototype, 'error').mockImplementation((m: unknown) => {
    if (typeof m === 'object' && m !== null && 'msg' in m) calls.push(`error:${String(m.msg)}`);
  });
  const gate = new ShutdownGate();
  const registry = new SessionRegistry();
  const sessions = ['s1', 's2'].map((id) => ({ socket: { id }, accountId: id, superseded: false }) as SocketSession);
  for (const s of sessions) registry.add(s);
  const discipline = {
    kick: vi.fn((s: SocketSession, reason: string) => {
      calls.push(`kick(${s.socket.id},${reason})`);
      registry.remove(s);
    }),
  };
  const presence = {
    stopRefresh: vi.fn(rec('stopRefresh')),
    removeAllOwned: vi.fn((): Promise<void> => {
      calls.push('removeAllOwned');
      return Promise.resolve();
    }),
  };
  const loop = { stop: vi.fn(rec('loop.stop')) };
  const entities = [{ characterId: 'c1' }, { characterId: 'c2' }] as PlayerEntity[];
  let unsaved: CharacterRuntimeSnapshot[] = [];
  const persistence = {
    enqueue: vi.fn((s: CharacterRuntimeSnapshot) => calls.push(`enqueue(${s.characterId})`)),
    get pendingCount(): number {
      return 2;
    },
    flushAll: vi.fn((ms: number): Promise<CharacterRuntimeSnapshot[]> => {
      calls.push(`flushAll(${ms})`);
      return Promise.resolve(unsaved);
    }),
  };
  const world = {
    forEachEntity: (fn: (e: PlayerEntity) => void) => entities.forEach(fn),
    snapshotFor: (e: PlayerEntity) => snap(e.characterId),
  };
  const transport = { socketCount: () => 2, nsp: { disconnectSockets: vi.fn(rec('disconnectSockets')) } };
  const chat = { announceToAll: vi.fn(() => void calls.push('announceToAll')) };
  const audit = {
    flush: vi.fn((ms?: number): Promise<boolean> => {
      calls.push(`audit.flush(${String(ms)})`);
      return Promise.resolve(true);
    }),
  };
  const httpServer = { close: vi.fn(rec('http.close')) };
  const adapterHost = { httpAdapter: { getHttpServer: () => httpServer } };
  let now = 1_000;
  const outcome = new ShutdownOutcome();
  const svc = new GameShutdownService(
    gate,
    registry,
    discipline as unknown as SessionDiscipline,
    presence as unknown as PresenceService,
    loop as unknown as GameLoopService,
    persistence as unknown as PersistenceService,
    world as unknown as WorldService,
    transport as unknown as WorldTransport,
    chat as unknown as ChatService,
    audit as unknown as AuditService,
    adapterHost as unknown as HttpAdapterHost,
    { now: () => (now += 1) },
    outcome,
  );
  const setUnsaved = (list: CharacterRuntimeSnapshot[]): void => {
    unsaved = list;
  };
  return {
    svc,
    gate,
    calls,
    discipline,
    presence,
    loop,
    persistence,
    chat,
    audit,
    transport,
    httpServer,
    setUnsaved,
    outcome,
  };
}

describe('GameShutdownService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('onModuleDestroy đóng cổng ngay', () => {
    const t = setup();
    t.svc.onModuleDestroy();
    expect(t.gate.closing).toBe(true);
  });

  it('đúng thứ tự ARCHITECTURE.md mục 8.6; bản chưa lưu log error với đủ cột RAM', async () => {
    const t = setup();
    const error = vi.spyOn(Logger.prototype, 'error');
    const log = vi.spyOn(Logger.prototype, 'log');
    t.setUnsaved([snap('c2')]);
    await t.svc.beforeApplicationShutdown('SIGINT');
    expect(t.gate.closing).toBe(true);
    expect(t.calls).toEqual([
      'log:shutdown.begin',
      'announceToAll',
      'http.close',
      'stopRefresh',
      'loop.stop',
      'enqueue(c1)',
      'enqueue(c2)',
      `flushAll(${SHUTDOWN_FLUSH_TIMEOUT_MS})`,
      'error:persistence.unsaved_on_shutdown',
      'log:shutdown.flushed',
      'kick(s1,SERVER_SHUTDOWN)',
      'kick(s2,SERVER_SHUTDOWN)',
      'disconnectSockets(true)',
      'removeAllOwned',
      `audit.flush(${SHUTDOWN_STEP_TIMEOUT_MS})`,
      'log:shutdown.complete',
    ]);
    expect(SHUTDOWN_FLUSH_TIMEOUT_MS).toBe(10_000);
    expect(SHUTDOWN_STEP_TIMEOUT_MS).toBe(1_500);
    expect(t.chat.announceToAll).toHaveBeenCalledWith(SHUTDOWN_NOTICE);
    expect(SHUTDOWN_NOTICE).toEqual({
      kind: 'maintenance',
      text: 'Máy chủ đang khởi động lại. Bạn sẽ được kết nối lại tự động.',
    });
    expect(log).toHaveBeenCalledWith({ msg: 'shutdown.begin', signal: 'SIGINT', sockets: 2, entities: 2 });
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ msg: 'shutdown.flushed', saved: 1, unsaved: 1 }));
    expect(t.outcome.lostData).toBe(true);
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ msg: 'shutdown.complete', unsaved: 1, exitCode: 1 }));
    expect(error).toHaveBeenCalledWith(
      expect.objectContaining({
        msg: 'persistence.unsaved_on_shutdown',
        characterId: 'c2',
        mapId: 'dawn_village',
        x: 412.5,
        y: 576,
        facing: 'LEFT',
        exp: '120',
        playTimeSec: 33,
      }),
    );
  });

  it('D-52: lưu đủ → outcome không mất dữ liệu, shutdown.complete { unsaved: 0, exitCode: 0 }', async () => {
    const t = setup();
    const log = vi.spyOn(Logger.prototype, 'log');
    expect(t.outcome.lostData).toBe(false);
    await t.svc.beforeApplicationShutdown('SIGINT');
    expect(t.outcome.lostData).toBe(false);
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ msg: 'shutdown.complete', unsaved: 0, exitCode: 0 }));
  });

  it('không có tín hiệu (app.close()) → signal "close"', async () => {
    const t = setup();
    const log = vi.spyOn(Logger.prototype, 'log');
    await t.svc.beforeApplicationShutdown();
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ msg: 'shutdown.begin', signal: 'close' }));
  });

  it('một bước ném lỗi → shutdown.step_failed, các bước sau vẫn chạy', async () => {
    const t = setup();
    t.chat.announceToAll.mockImplementation(() => {
      throw new Error('nsp');
    });
    t.persistence.flushAll.mockRejectedValue(new Error('db'));
    t.discipline.kick.mockImplementationOnce(() => {
      throw new Error('emit');
    });
    const error = vi.spyOn(Logger.prototype, 'error');
    await t.svc.beforeApplicationShutdown('SIGTERM');
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ msg: 'shutdown.step_failed', step: 'notice' }));
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ msg: 'shutdown.step_failed', step: 'flush' }));
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ msg: 'shutdown.step_failed', step: 'kick' }));
    expect(t.discipline.kick).toHaveBeenCalledTimes(2);
    expect(t.outcome.lostData).toBe(true); // D-52: bước lưu hỏng giữa chừng = không biết bản nào đã vào DB
    expect(t.outcome.unsaved).toBeNull();
    expect(t.calls).toContain('disconnectSockets(true)');
    expect(t.calls).toContain('removeAllOwned');
    expect(t.calls.at(-1)).toBe('log:shutdown.complete');
  });

  it('gọi lần hai → không làm gì', async () => {
    const t = setup();
    await t.svc.beforeApplicationShutdown('SIGINT');
    const before = t.calls.length;
    await t.svc.beforeApplicationShutdown('SIGINT');
    expect(t.calls).toHaveLength(before);
    expect(t.loop.stop).toHaveBeenCalledTimes(1);
  });

  it('removeAllOwned treo → bước presence xong lúc 1 500 ms (step_failed), audit vẫn được xả', async () => {
    vi.useFakeTimers();
    const t = setup();
    t.presence.removeAllOwned.mockImplementation(() => new Promise<void>(() => undefined));
    const error = vi.spyOn(Logger.prototype, 'error');
    let done = false;
    void t.svc.beforeApplicationShutdown('SIGINT').then(() => (done = true));
    await vi.advanceTimersByTimeAsync(SHUTDOWN_STEP_TIMEOUT_MS - 1);
    expect(done).toBe(false);
    expect(t.audit.flush).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toBe(true);
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ msg: 'shutdown.step_failed', step: 'presence' }));
    expect(t.audit.flush).toHaveBeenCalledWith(SHUTDOWN_STEP_TIMEOUT_MS);
  });

  it('audit xả quá hạn → shutdown.step_failed { step: audit }, vẫn shutdown.complete', async () => {
    const t = setup();
    t.audit.flush.mockResolvedValue(false);
    const error = vi.spyOn(Logger.prototype, 'error');
    await t.svc.beforeApplicationShutdown('SIGINT');
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ msg: 'shutdown.step_failed', step: 'audit' }));
    expect(t.calls.at(-1)).toBe('log:shutdown.complete');
  });
});
