// Bước 2 của tick (P1-28, P1-30; ARCHITECTURE.md mục 8.2): với mỗi khu theo `manager.ordered()` (A-211), mỗi entity
// ACTIVE/LINKDEAD theo eid tăng dần: 2a di chuyển → 2b biên dưới map → 2c portal. LOADING không được mô phỏng.
// Phase không đổi cấu trúc khu (chỉ gom `ctx.transfers` cho bước 3) và không gọi kick/vi phạm trong tick (`ctx.defer`).
import {
  createPlayerState,
  deriveAnim,
  EntityFlags,
  isBelowMap,
  physicsFlags,
  type PlayerPhysicsState,
} from '@dw/shared';
import { Injectable } from '@nestjs/common';
import { MapService } from '../map';
import { InputProcessor } from '../movement';
import type { MapInstance } from './map-instance';
import { MapInstanceManager } from './map-instance-manager';
import type { PlayerEntity } from './player-entity';
import { notifyPortal, portalLevelNotice } from './portal-notices';
import { overlappingPortal, pushOutOfPortal } from './portal-rules';
import type { TickContext, TickPhase } from './tick-context';

/** Cập nhật phần suy ra từ `phys` sau mọi thay đổi vị trí trong tick: anim, cờ (kèm LINKDEAD) và ô lưới AOI. */
export function refreshDerivedState(e: PlayerEntity): void {
  e.anim = deriveAnim(e.phys);
  e.flags = physicsFlags(e.phys) | (e.lifecycle === 'LINKDEAD' ? EntityFlags.LINKDEAD : 0);
  if (e.instance.isVisible(e)) e.instance.grid.upsert(e.eid, e.phys.x, e.phys.y);
}

function movedOrTurned(a: PlayerPhysicsState, b: PlayerPhysicsState): boolean {
  return a.x !== b.x || a.y !== b.y || a.facingLeft !== b.facingLeft;
}

@Injectable()
export class SimulationPhase implements TickPhase {
  constructor(
    private readonly manager: MapInstanceManager,
    private readonly inputs: InputProcessor,
    private readonly maps: MapService,
  ) {}

  run(ctx: TickContext): void {
    for (const inst of this.manager.ordered()) {
      for (const e of inst.entitiesByEid()) {
        if (e.lifecycle === 'ACTIVE' || e.lifecycle === 'LINKDEAD') this.stepEntity(e, inst, ctx);
      }
    }
  }

  private stepEntity(e: PlayerEntity, inst: MapInstance, ctx: TickContext): void {
    const grid = inst.map.grid;
    const before = e.phys;
    const xStart = before.x;

    // 2a. Di chuyển: ngân sách D-35 chỉ cho ACTIVE đã gửi map:ready; còn lại bước trung tính (D-35, D-36).
    if (e.lifecycle === 'ACTIVE' && e.readyReceived) {
      const r = this.inputs.processTick(e.input, e.phys, grid, ctx.nowMs);
      e.phys = r.phys;
      if (r.violation !== null) {
        // Mốc là giờ tick (cùng mốc `lastBudgetViolationAt` của input-processor), không phải giờ callback chạy.
        const at = ctx.nowMs;
        ctx.defer(() => e.link?.reportViolation('INPUT_OVER_BUDGET', 'move:input', at));
      }
    } else {
      e.phys = this.inputs.stepUnbudgeted(e.phys, grid);
    }

    // 2b. Rơi khỏi đáy map: ACTIVE → respawn qua bước 3 (giữ khu, D-38); LINKDEAD → đặt lại tại chỗ (D-39).
    let skipPortal = false;
    if (isBelowMap(e.phys, grid)) {
      if (e.lifecycle === 'ACTIVE') {
        ctx.transfers.push({ e, kind: 'respawn' });
        skipPortal = true;
      } else {
        const spawn = inst.map.defaultSpawn;
        e.phys = createPlayerState(spawn.x, spawn.y, spawn.facing, grid);
      }
    }

    // 2c. Portal: chỉ ACTIVE; LINKDEAD chồng portal thì bỏ qua hoàn toàn (D-39).
    if (!skipPortal && e.lifecycle === 'ACTIVE') this.checkPortal(e, inst, xStart, ctx);

    if (movedOrTurned(before, e.phys)) e.dirty = true;
    refreshDerivedState(e);
  }

  private checkPortal(e: PlayerEntity, inst: MapInstance, xStart: number, ctx: TickContext): void {
    const portal = overlappingPortal(e.phys, inst.map);
    if (portal === undefined || ctx.nowMs < e.portalCooldownUntil) return;
    if (e.level < portal.minLevel) {
      e.phys = pushOutOfPortal(e.phys, portal, xStart, inst.map.grid);
      const target = this.maps.find(portal.targetMap)?.displayName ?? portal.targetMap;
      notifyPortal(e, portalLevelNotice(portal.minLevel, target), ctx.nowMs);
      return;
    }
    ctx.transfers.push({ e, kind: 'portal', portal, xStart });
  }
}
