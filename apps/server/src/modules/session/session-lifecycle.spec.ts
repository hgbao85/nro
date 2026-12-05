// PROTOCOL.md mục 2.7, 2.8, 3.6; S6.3, SD-1, A-196, A-213: thứ tự welcome → map:enter, gỡ entity khi ngắt (mọi lý do ở
// M3), phiên bị thay thế/đang tắt server không đụng entity, gỡ phiên mồ côi, nhận diện message quá cỡ.
import { Logger } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppConfig } from '../../infra/config/app-config';
import type { GameLoopService, GameSocket, PlayerEntity, WorldService } from '../world';
import { disconnectAction } from './disconnect-policy';
import type { InboundPipeline } from './inbound-pipeline';
import { isPayloadTooLarge } from './payload-too-large';
import type { PresenceService } from './presence.service';
import type { SessionDiscipline } from './session-discipline';
import { SessionLifecycle } from './session-lifecycle.service';
import { SessionRegistry } from './session-registry';
import { SocketSession } from './socket-session';

Logger.overrideLogger(false);

const config = {
  SNAPSHOT_EVERY_N_TICKS: 1,
  CHAT_MAX_LEN: 200,
  CHAT_RATE_COUNT: 5,
  CHAT_RATE_WINDOW_MS: 10_000,
  INPUT_MAX_PER_SEC: 30,
  RECONNECT_GRACE_MS: 10_000,
} as AppConfig;

function setup() {
  const listeners = new Map<string, (...args: unknown[]) => void>();
  const emitted: Array<[string, unknown]> = [];
  const socket = {
    id: 'sock-1',
    connected: true,
    on: (event: string, fn: (...args: unknown[]) => void) => listeners.set(event, fn),
    emit: (event: string, payload: unknown) => emitted.push([event, payload]),
    disconnect: vi.fn(),
    conn: { close: vi.fn(), transport: { name: 'websocket' } },
  } as unknown as GameSocket;
  const entity = {
    eid: 7,
    characterId: 'chr',
    accountId: 'acc',
    level: 3,
    profile: { name: 'Tc1', race: 'HUMAN', appearance: { gender: 'MALE', hairStyle: 0, hairColor: 0, outfitColor: 0 } },
    instance: { mapId: 'dawn_village', instanceId: 'dawn_village:1' },
    link: null,
  } as unknown as PlayerEntity;
  const discipline = { kick: vi.fn(), reject: vi.fn() };
  const session = new SocketSession({
    socket,
    accountId: 'acc',
    sid: 'sid',
    role: 'PLAYER',
    characterId: 'chr',
    ip: '127.0.0.1',
    connectedAt: 1,
    resumed: false,
    entity,
    control: discipline,
    nowMs: 0,
    violations: { kickCount: 10, windowMs: 10_000, mergeMs: 1_000 },
  });
  entity.link = session;
  session.pendingMapEnter = {
    mapId: 'dawn_village',
    instanceId: 'dawn_village:1',
    mapVersion: 1,
    spawn: { x: 400, y: 512, facing: 'right' },
    reason: 'login',
  };
  const registry = new SessionRegistry();
  registry.add(session);
  const world = { leave: vi.fn(), detachLink: vi.fn() };
  const presence = { removeIfOwner: vi.fn(() => Promise.resolve()) };
  const pipeline = { install: vi.fn() };
  const loop = { tickFloat: () => 123.456 };
  const lifecycle = new SessionLifecycle(
    registry,
    discipline as unknown as SessionDiscipline,
    pipeline as unknown as InboundPipeline,
    world as unknown as WorldService,
    loop as unknown as GameLoopService,
    presence as unknown as PresenceService,
    { now: () => 0 },
    config,
  );
  return { socket, session, registry, world, presence, pipeline, lifecycle, listeners, emitted, entity, discipline };
}

describe('SessionLifecycle.onConnected', () => {
  it('cài middleware, gửi session:welcome rồi map:enter, đánh dấu connected', () => {
    const t = setup();
    t.lifecycle.onConnected(t.socket);
    expect(t.pipeline.install).toHaveBeenCalledWith(t.session);
    expect(t.emitted.map(([e]) => e)).toEqual(['session:welcome', 'map:enter']);
    expect(t.emitted[0]?.[1]).toMatchObject({
      protocolVersion: 1,
      tick: 123.46,
      tickRate: 20,
      snapshotEveryNTicks: 1,
      resumed: false,
      you: { eid: 7, characterId: 'chr', name: 'Tc1', race: 'HUMAN', level: 3 },
      limits: { chatMaxLen: 200, chatRateCount: 5, chatRateWindowMs: 10_000, inputMaxPerSec: 30 },
    });
    expect(t.emitted[1]?.[1]).toEqual(t.session.pendingMapEnter);
    expect(t.session.connected).toBe(true);
    expect([...t.listeners.keys()].sort()).toEqual(['disconnect', 'error']);
  });

  it('socket không có phiên (đã bị gỡ/thay thế) → ngắt ngay', () => {
    const t = setup();
    t.session.superseded = true;
    t.lifecycle.onConnected(t.socket);
    expect(t.socket.disconnect).toHaveBeenCalledWith(true);
    expect(t.emitted).toEqual([]);
  });
});

describe('SessionLifecycle.onDisconnect', () => {
  let t: ReturnType<typeof setup>;
  beforeEach(() => {
    t = setup();
    t.lifecycle.onConnected(t.socket);
  });

  it.each(['client namespace disconnect', 'transport close', 'ping timeout', 'transport error'] as const)(
    '%s → lưu + gỡ entity, xoá presence (M3, SD-1)',
    (reason) => {
      t.listeners.get('disconnect')?.(reason, undefined);
      expect(t.world.leave).toHaveBeenCalledExactlyOnceWith(t.entity, 'client_disconnect');
      expect(t.presence.removeIfOwner).toHaveBeenCalledWith('acc', 'sock-1', 'chr');
      expect(t.registry.get('sock-1')).toBeUndefined();
    },
  );

  it('bị kick → nguyên nhân kicked', () => {
    t.session.kickReason = 'IDLE_TIMEOUT';
    t.listeners.get('disconnect')?.('server namespace disconnect', undefined);
    expect(t.world.leave).toHaveBeenCalledWith(t.entity, 'kicked');
  });

  it('phiên bị thay thế, không còn giữ entity, hoặc đang tắt server → không đụng entity', () => {
    t.session.superseded = true;
    t.lifecycle.onDisconnect(t.session, 'server namespace disconnect', undefined);
    const u = setup();
    u.lifecycle.onConnected(u.socket);
    u.entity.link = null;
    u.lifecycle.onDisconnect(u.session, 'transport close', undefined);
    const v = setup();
    v.lifecycle.onConnected(v.socket);
    v.registry.shuttingDown = true;
    v.lifecycle.onDisconnect(v.session, 'server shutting down', undefined);
    for (const x of [t, u, v]) expect(x.world.leave).not.toHaveBeenCalled();
  });

  it('message quá cỡ qua websocket → log protocol_violation PAYLOAD_TOO_LARGE, không cộng vi phạm (A-213)', () => {
    const warn = vi.spyOn(Logger.prototype, 'warn');
    const err = Object.assign(new Error('websocket error'), {
      description: Object.assign(new RangeError('Max payload size exceeded'), {
        code: 'WS_ERR_UNSUPPORTED_MESSAGE_LENGTH',
      }),
    });
    t.listeners.get('disconnect')?.('transport error', err);
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ msg: 'protocol_violation', code: 'PAYLOAD_TOO_LARGE' }),
    );
    expect(t.session.violations.counts(0)).toEqual({});
    expect(t.world.leave).toHaveBeenCalled();
  });
});

describe('SessionLifecycle.dropIfOrphan (A-196)', () => {
  it('phiên đã gắn mà chưa có connection → gỡ entity, xoá presence, đóng transport, log session.orphaned', () => {
    const warn = vi.spyOn(Logger.prototype, 'warn');
    const t = setup();
    (t.socket as { connected: boolean }).connected = false;
    t.lifecycle.dropIfOrphan(t.session);
    expect(t.registry.get('sock-1')).toBeUndefined();
    expect(t.world.leave).toHaveBeenCalledWith(t.entity, 'client_disconnect');
    expect(t.presence.removeIfOwner).toHaveBeenCalledWith('acc', 'sock-1', 'chr');
    expect(t.socket.conn.close).toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith(expect.objectContaining({ msg: 'session.orphaned' }));
  });

  it('phiên đã connection hoặc không còn trong danh bạ → không làm gì', () => {
    const t = setup();
    t.lifecycle.onConnected(t.socket);
    t.lifecycle.dropIfOrphan(t.session);
    const u = setup();
    u.registry.remove(u.session);
    u.lifecycle.dropIfOrphan(u.session);
    expect(t.world.leave).not.toHaveBeenCalled();
    expect(u.world.leave).not.toHaveBeenCalled();
  });
});

describe('disconnect-policy và payload-too-large', () => {
  it('M3: mọi lý do → leave', () => {
    for (const r of [
      'transport close',
      'transport error',
      'ping timeout',
      'parse error',
      'client namespace disconnect',
    ] as const) {
      expect(disconnectAction(r)).toBe('leave');
    }
  });

  it('chỉ nhận diện lỗi websocket 1009 trong lý do transport error', () => {
    const status = Symbol('status-code');
    const wsErr = Object.assign(new RangeError('x'), { [status]: 1009 });
    expect(isPayloadTooLarge('transport error', { description: wsErr })).toBe(true);
    // engine.io 6.6: Error('RangeError: Max payload size exceeded') kiểu TransportError, không có description
    const engineErr = Object.assign(new Error('RangeError: Max payload size exceeded'), { type: 'TransportError' });
    expect(isPayloadTooLarge('transport error', engineErr)).toBe(true);
    expect(isPayloadTooLarge('transport close', { description: wsErr })).toBe(false);
    expect(isPayloadTooLarge('transport error', new Error('ECONNRESET'))).toBe(false);
    expect(isPayloadTooLarge('transport error', undefined)).toBe(false);
  });
});
