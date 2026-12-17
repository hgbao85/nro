import { createPlayerState, EntitySpawnPublicSchema, type SystemNoticePayload } from '@dw/shared';
import { describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../../infra/config/load-config';
import { MapService, readMapSources } from '../map';
import { InputProcessor, inputProcessorOptions } from '../movement';
import type { GameSocket } from './game-socket.types';
import type { MapInstance } from './map-instance';
import { MapInstanceManager } from './map-instance-manager';
import { OutboundPhase } from './outbound.phase';
import { createPlayerEntity, type PlayerEntity, type PlayerLifecycle } from './player-entity';
import type { TickContext } from './tick-context';

const proc = new InputProcessor(inputProcessorOptions(30));
const maps = new MapService(readMapSources());
const config = loadConfig({ NODE_ENV: 'test' });
let nextEid = 1;

interface Recorded {
  event: string;
  payload: unknown;
}

interface Placed {
  e: PlayerEntity;
  log: Recorded[];
  writeBuffer: unknown[];
}

function setup(): { phase: OutboundPhase; dawn: MapInstance } {
  const manager = new MapInstanceManager(maps, config);
  manager.onModuleInit();
  const dawn = manager.get('dawn_village:1');
  if (dawn === undefined) throw new Error('thiếu khu');
  return { phase: new OutboundPhase(manager, config), dawn };
}

function place(inst: MapInstance, x: number, lifecycle: PlayerLifecycle = 'ACTIVE'): Placed {
  const eid = nextEid++;
  const log: Recorded[] = [];
  const writeBuffer: unknown[] = [];
  const socket = {
    emit: (event: string, payload: unknown) => log.push({ event, payload }),
    volatile: { emit: () => log.push({ event: 'VOLATILE', payload: null }) },
    join: vi.fn(),
    leave: vi.fn(),
    conn: { writeBuffer },
  } as unknown as GameSocket;
  const e = createPlayerEntity({
    eid,
    accountId: `acc-${eid}`,
    characterId: `chr-${eid}`,
    profile: {
      name: `Nguoi${eid}`,
      race: 'SPIRIT',
      appearance: { gender: 'FEMALE', hairStyle: 1, hairColor: 1, outfitColor: 1 },
    },
    level: 1,
    exp: 0n,
    hp: 150,
    ki: 260,
    power: 0n,
    potential: 0n,
    gold: 0n,
    points: { hp: 0, ki: 0, atk: 0, def: 0 },
    playTimeBaseSec: 0,
    nowMs: 0,
    instance: inst,
    phys: createPlayerState(x, 512, 'right', inst.map.grid),
    input: proc.createState(0),
    saveOffsetTick: 0,
  });
  e.link = { socket, reportViolation: vi.fn(), kick: vi.fn() };
  e.lifecycle = lifecycle;
  e.readyReceived = lifecycle === 'ACTIVE';
  inst.add(e);
  if (inst.isVisible(e)) inst.grid.upsert(e.eid, e.phys.x, e.phys.y);
  return { e, log, writeBuffer };
}

/** Như outbound đã gửi spawn của `t` cho `me` ở tick `tick`. */
function seen(me: PlayerEntity, t: PlayerEntity, tick = 0): void {
  me.view.aoi.add(t.eid);
  me.view.lastSent.set(t.eid, { x: Math.round(t.phys.x), y: Math.round(t.phys.y), anim: t.anim, flags: t.flags, tick });
}

const ctx = (tick: number, snapshotDue = true): TickContext => ({
  tick,
  nowMs: tick * 50,
  snapshotDue,
  transfers: [],
  defer: vi.fn(),
});
const events = (log: Recorded[]): string[] => log.map((r) => r.event);
const NOTICE_A: SystemNoticePayload = { kind: 'maintenance', text: 'Bảo trì: tối nay' };
const NOTICE_B: SystemNoticePayload = { kind: 'warning', text: 'Cần đạt cấp 10 để vào Đồng Cỏ Gió', ttlMs: 4_000 };

describe('OutboundPhase — thứ tự gửi cho một người quan sát (PROTOCOL.md mục 2.7)', () => {
  it('despawn → spawn → stats + thông báo kích hoạt (+ bản chép chat) → update → cảnh báo → snapshot', () => {
    const { phase, dawn } = setup();
    const me = place(dawn, 400);
    const gone = place(dawn, 2000); // đang thấy, đã ra tầm (|dx| 1600)
    const fresh = place(dawn, 900); // vào tầm
    const leveled = place(dawn, 600); // đang thấy, vừa đổi cấp
    seen(me.e, gone.e);
    seen(me.e, leveled.e);
    leveled.e.level = 5;
    leveled.e.metaDirty = true;
    me.e.activationPending = true;
    me.e.noticesOnActivation = [NOTICE_A];
    me.e.statsDirty = true;
    me.e.pendingNotices.push(NOTICE_B);

    phase.run(ctx(10));

    expect(events(me.log)).toEqual([
      'entity:despawn',
      'entity:spawn',
      'player:stats',
      'system:notice',
      'chat:message',
      'entity:update',
      'system:notice',
      'world:snapshot',
    ]);
    expect(me.log[0]?.payload).toEqual({ eids: [gone.e.eid] });
    const spawn = me.log[1]?.payload as { tick: number; entities: unknown[] };
    expect(spawn.tick).toBe(10);
    expect(spawn.entities).toHaveLength(1);
    for (const ent of spawn.entities) expect(EntitySpawnPublicSchema.safeParse(ent).success).toBe(true);
    expect(me.log[2]?.payload).toMatchObject({ hp: 150, ki: 260, level: 1, gold: '0' });
    expect(me.log[3]?.payload).toEqual(NOTICE_A);
    expect(me.log[4]?.payload).toMatchObject({ channel: 'system', text: NOTICE_A.text });
    expect(me.log[5]?.payload).toEqual({ eid: leveled.e.eid, level: 5 });
    expect(me.log[6]?.payload).toEqual(NOTICE_B);
    expect(me.e).toMatchObject({ activationPending: false, statsDirty: false, noticesOnActivation: [] });
    expect(me.e.pendingNotices).toEqual([]);
    expect([...me.e.view.aoi].sort()).toEqual([fresh.e.eid, leveled.e.eid].sort());
    expect(me.e.view.lastSent.has(gone.e.eid)).toBe(false);
    expect(leveled.e.metaDirty).toBe(false);
    expect(me.log.some((r) => r.event === 'VOLATILE')).toBe(false);
  });

  it('không kích hoạt: entity:update (chính mình) → player:stats → snapshot', () => {
    const { phase, dawn } = setup();
    const me = place(dawn, 400);
    me.e.level = 3;
    me.e.metaDirty = true;
    me.e.statsDirty = true;
    phase.run(ctx(11));
    expect(events(me.log)).toEqual(['entity:update', 'player:stats', 'world:snapshot']);
    expect(me.log[0]?.payload).toEqual({ eid: me.e.eid, level: 3 });
  });

  it('người vừa nhận spawn của X trong tick này không nhận entity:update của X', () => {
    const { phase, dawn } = setup();
    const me = place(dawn, 400);
    const other = place(dawn, 500);
    other.e.level = 7;
    other.e.metaDirty = true;
    phase.run(ctx(12));
    expect(events(me.log)).toEqual(['entity:spawn', 'world:snapshot']);
    expect(events(other.log)).toEqual(['entity:spawn', 'entity:update', 'world:snapshot']);
    expect(other.log[1]?.payload).toEqual({ eid: other.e.eid, level: 7 });
  });

  it('mỗi thông báo maintenance kèm ngay chat:message kênh system (không from); event/info/warning không chép', () => {
    const { phase, dawn } = setup();
    const me = place(dawn, 400);
    const event: SystemNoticePayload = { kind: 'event', text: 'Sự kiện: mở cửa' };
    me.e.activationPending = true;
    me.e.noticesOnActivation = [event, NOTICE_A, { kind: 'info', text: 'Chào mừng' }];
    const before = Date.now();
    phase.run(ctx(20));
    expect(events(me.log)).toEqual([
      'player:stats',
      'system:notice',
      'system:notice',
      'chat:message',
      'system:notice',
      'world:snapshot',
    ]);
    expect(me.log[1]?.payload).toEqual(event);
    expect(me.log[2]?.payload).toEqual(NOTICE_A);
    const echo = me.log[3]?.payload as Record<string, unknown>;
    expect(Object.keys(echo).sort()).toEqual(['channel', 'text', 'ts']);
    expect(echo).toMatchObject({ channel: 'system', text: NOTICE_A.text });
    expect(echo.ts).toBeGreaterThanOrEqual(before);
    expect(echo.ts).toBeLessThanOrEqual(Date.now());
  });

  it('thông báo kích hoạt chỉ ở lần kích hoạt đầu (lần sau chỉ có player:stats)', () => {
    const { phase, dawn } = setup();
    const me = place(dawn, 400);
    me.e.activationPending = true;
    me.e.noticesOnActivation = [NOTICE_A];
    phase.run(ctx(13));
    me.e.activationPending = true; // kích hoạt lại sau khi qua cổng
    me.log.length = 0;
    phase.run(ctx(14));
    expect(events(me.log)).toEqual(['player:stats', 'world:snapshot']);
  });
});

describe('OutboundPhase — snapshot và người nhận', () => {
  it('bộ đệm ghi > 20 packet: chỉ bỏ snapshot, lastSent giữ nguyên; ≤ 20 thì gửi', () => {
    const { phase, dawn } = setup();
    const me = place(dawn, 400);
    const other = place(dawn, 500);
    seen(me.e, other.e, 0);
    other.e.phys = { ...other.e.phys, x: 520 };
    me.e.statsDirty = true;
    for (let i = 0; i < 21; i += 1) me.writeBuffer.push(i);
    phase.run(ctx(15));
    expect(events(me.log)).toEqual(['player:stats']);
    expect(me.e.view.lastSent.get(other.e.eid)?.x).toBe(500);
    expect(phase.snapshotsSkipped).toBe(1); // metrics dev (P1-35)
    me.writeBuffer.length = 20;
    phase.run(ctx(16));
    expect(events(me.log)).toEqual(['player:stats', 'world:snapshot']);
    expect(phase.snapshotsSkipped).toBe(1);
    const snap = me.log[1]?.payload as [number, number, unknown, unknown[]];
    expect(snap[0]).toBe(16);
    expect(snap[3]).toEqual([[other.e.eid, 520, 512, other.e.anim, other.e.flags]]);
  });

  it('chưa tới lượt snapshot (SNAPSHOT_EVERY_N_TICKS) thì không gửi snapshot', () => {
    const { phase, dawn } = setup();
    const me = place(dawn, 400);
    phase.run(ctx(17, false));
    expect(me.log).toEqual([]);
  });

  it('không gửi gì cho entity LOADING hay LINKDEAD; LOADING vô hình với người khác, LINKDEAD vẫn hiện', () => {
    const { phase, dawn } = setup();
    const me = place(dawn, 400);
    const loading = place(dawn, 450, 'LOADING');
    const linkdead = place(dawn, 500, 'LINKDEAD');
    loading.e.statsDirty = true;
    linkdead.e.pendingNotices.push(NOTICE_B);
    phase.run(ctx(18));
    expect(loading.log).toEqual([]);
    expect(linkdead.log).toEqual([]);
    const spawn = me.log.find((r) => r.event === 'entity:spawn')?.payload as { entities: Array<{ eid: number }> };
    expect(spawn.entities.map((x) => x.eid)).toEqual([linkdead.e.eid]);
  });

  it('người quan sát không bao giờ nhận spawn hay snapshot entity của chính mình', () => {
    const { phase, dawn } = setup();
    const me = place(dawn, 400);
    phase.run(ctx(19));
    expect(events(me.log)).toEqual(['world:snapshot']);
    const snap = me.log[0]?.payload as [number, number, unknown, unknown[]];
    expect(snap[3]).toEqual([]);
  });
});
