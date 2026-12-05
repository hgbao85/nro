// Bước 3 của tick (P1-30, D-38; ARCHITECTURE.md mục 8.2): thực hiện chuyển map đã gom ở 2b/2c. Đây là nơi duy nhất
// entity đổi khu trong tick. Portal: xếp khu đích (`manager.reserve`), hết chỗ thì huỷ, đẩy lùi + cảnh báo; respawn:
// về spawn `default` của chính khu đang ở. Cả hai đưa entity về LOADING và gửi `map:enter` ngay (ARCHITECTURE.md mục 16.3).
import { createPlayerState, type MapSpawn, PORTAL_COOLDOWN_MS, round2 } from '@dw/shared';
import { Injectable, Logger } from '@nestjs/common';
import { MapService } from '../map';
import { InputProcessor } from '../movement';
import { resetClientView } from './client-view';
import type { MapInstance } from './map-instance';
import { MapInstanceManager } from './map-instance-manager';
import { PersistenceService } from './persistence.service';
import type { PlayerEntity } from './player-entity';
import { toRuntimeSnapshot } from './player-snapshot';
import { notifyPortal, portalFullNotice } from './portal-notices';
import { pushOutOfPortal } from './portal-rules';
import { refreshDerivedState } from './simulation.phase';
import type { TickContext, TickPhase, TransferRequest } from './tick-context';

type TransferReason = 'portal' | 'respawn';
type PortalTransfer = Extract<TransferRequest, { kind: 'portal' }>;

@Injectable()
export class TransferPhase implements TickPhase {
  private readonly logger = new Logger('TransferPhase');

  constructor(
    private readonly maps: MapService,
    private readonly manager: MapInstanceManager,
    private readonly inputs: InputProcessor,
    private readonly persistence: PersistenceService,
  ) {}

  run(ctx: TickContext): void {
    for (const t of ctx.transfers) {
      if (t.e.lifecycle !== 'ACTIVE') continue; // chỉ entity ACTIVE được gom; phòng thủ
      if (t.kind === 'portal') this.viaPortal(t, ctx);
      else this.moveTo(t.e, t.e.instance, t.e.instance.map.defaultSpawn, 'respawn', ctx);
    }
  }

  private viaPortal(t: PortalTransfer, ctx: TickContext): void {
    const { e, portal } = t;
    const target = this.maps.find(portal.targetMap);
    const spawn = target?.spawn(portal.targetSpawn);
    const inst = target === undefined ? null : this.manager.reserve(target.mapId);
    if (target === undefined || spawn === undefined || inst === null) {
      // Map đích đầy (đủ MAX_INSTANCES_PER_MAP khu, khu nào cũng đầy): huỷ chuyển, đẩy lùi + cảnh báo (D-38).
      e.phys = pushOutOfPortal(e.phys, portal, t.xStart, e.instance.map.grid);
      e.dirty = true;
      refreshDerivedState(e);
      notifyPortal(e, portalFullNotice(target?.displayName ?? portal.targetMap), ctx.nowMs);
      return;
    }
    this.moveTo(e, inst, spawn, 'portal', ctx);
    // DB nhận map mới + spawn ngay (ghi ngoài tick); entity không còn bẩn sau khi đã xếp hàng lưu.
    this.persistence.enqueue(toRuntimeSnapshot(e, ctx.nowMs));
    e.dirty = false;
  }

  private moveTo(e: PlayerEntity, inst: MapInstance, spawn: MapSpawn, reason: TransferReason, ctx: TickContext): void {
    const from = e.instance.instanceId;
    void e.link?.socket.leave(e.instance.room);
    if (inst !== e.instance) {
      e.instance.remove(e);
      inst.add(e);
      e.instance = inst;
    }
    inst.grid.remove(e.eid);
    e.lifecycle = 'LOADING';
    e.phys = createPlayerState(spawn.x, spawn.y, spawn.facing, inst.map.grid);
    refreshDerivedState(e);
    this.inputs.resetForLoading(e.input);
    e.readyReceived = false;
    e.activationPending = false;
    resetClientView(e.view);
    e.mapEnterSentAt = ctx.nowMs;
    e.portalCooldownUntil = ctx.nowMs + PORTAL_COOLDOWN_MS;
    e.metaDirty = false;
    e.dirty = true;
    e.link?.socket.emit('map:enter', {
      mapId: inst.mapId,
      instanceId: inst.instanceId,
      mapVersion: inst.map.version,
      spawn: { x: round2(e.phys.x), y: round2(e.phys.y), facing: e.phys.facingLeft ? 'left' : 'right' },
      reason,
    });
    this.logger.log({
      msg: 'world.transfer',
      characterId: e.characterId,
      eid: e.eid,
      reason,
      from,
      to: inst.instanceId,
      mapId: inst.mapId,
      instanceId: inst.instanceId,
      tick: ctx.tick,
    });
  }
}
