// Bước 5 của tick (P1-33; ARCHITECTURE.md mục 8.2, 8.5; DATABASE.md mục 11.4; D-02): mỗi entity bẩn được chụp đúng
// một lần mỗi AUTOSAVE_INTERVAL_MS ở slot `saveOffsetTick = fnv1a32(characterId) % SAVE_SLOTS` (rải đều theo tick).
// Mọi vòng đời (ACTIVE, LINKDEAD, LOADING) đều được lưu khi bẩn. Phase không bao giờ await: `PersistenceService.enqueue`
// chỉ giữ bản chụp bất biến rồi trả về, lệnh ghi DB bắt đầu ở microtask sau khi tick đã xong (NT1-31).
// Slot của các tick bị scheduler bỏ (AR-33) được xử lý ở tick kế tiếp, tối đa SAVE_SLOTS slot (A-295).
import { TICK_MS } from '@dw/shared';
import { Injectable } from '@nestjs/common';
import { type AppConfig, InjectConfig } from '../../infra/config/app-config';
import { PersistenceService } from './persistence.service';
import { PlayerDirectory } from './player-directory';
import { toRuntimeSnapshot } from './player-snapshot';
import type { TickContext, TickPhase } from './tick-context';

/** SAVE_SLOTS = AUTOSAVE_INTERVAL_MS / TICK_MS (200 mặc định). Dùng chung với WorldService (saveOffsetTick). */
export function saveSlotsFor(autosaveIntervalMs: number): number {
  return Math.max(1, Math.round(autosaveIntervalMs / TICK_MS));
}

/** Slot `offset` đến hạn trong các tick firstTick..firstTick+span−1 (modulo slots). */
export function slotDue(offset: number, firstTick: number, span: number, slots: number): boolean {
  return (((offset - firstTick) % slots) + slots) % slots < span;
}

@Injectable()
export class AutosavePhase implements TickPhase {
  private readonly slots: number;
  private lastTick: number | null = null;

  constructor(
    private readonly directory: PlayerDirectory,
    private readonly persistence: PersistenceService,
    @InjectConfig() config: AppConfig,
  ) {
    this.slots = saveSlotsFor(config.AUTOSAVE_INTERVAL_MS);
  }

  run(ctx: TickContext): void {
    const span = this.lastTick === null ? 1 : Math.min(this.slots, Math.max(1, ctx.tick - this.lastTick));
    const firstTick = ctx.tick - span + 1;
    this.lastTick = ctx.tick;
    for (const e of this.directory.all()) {
      if (!e.dirty || !slotDue(e.saveOffsetTick, firstTick, span, this.slots)) continue;
      this.persistence.enqueue(toRuntimeSnapshot(e, ctx.nowMs));
      e.dirty = false;
    }
  }
}
