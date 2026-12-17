// Bước 4 của tick (P1-29; ARCHITECTURE.md mục 8.2, PROTOCOL.md mục 2.7, 6): với mỗi khu theo `manager.ordered()`, mỗi
// người quan sát (ACTIVE có socket, theo eid tăng dần) nhận đúng thứ tự:
//   entity:despawn → entity:spawn → (kích hoạt) player:stats + system:notice (+ chat:message kênh system ngay sau mỗi
//   thông báo `maintenance`, A-294) → entity:update → player:stats → system:notice cảnh báo cổng → world:snapshot
//   (nếu đến lượt và bộ đệm ghi ≤ SNAPSHOT_BACKPRESSURE_PACKETS).
// Không bao giờ `volatile.emit` (mục 6.5). Không gửi gì cho entity LOADING/LINKDEAD. `metaDirty` xoá sau mỗi khu.
import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../infra/config/app-config';
import { type AoiDiff, type AoiRadii, aoiRadiiFrom, diffAoi } from './aoi-diff';
import { writeBufferLength } from './backpressure';
import { toEntitySpawn } from './entity-public';
import type { GameSocket } from './game-socket.types';
import type { MapInstance } from './map-instance';
import { MapInstanceManager } from './map-instance-manager';
import type { PlayerEntity } from './player-entity';
import { toStatsPayload } from './player-snapshot';
import { buildSnapshot } from './snapshot-builder';
import { systemChatEcho } from './system-chat-echo';
import type { TickContext, TickPhase } from './tick-context';
import { SNAPSHOT_BACKPRESSURE_PACKETS } from './world.constants';

@Injectable()
export class OutboundPhase implements TickPhase {
  private readonly radii: AoiRadii;
  private readonly diff: AoiDiff = { entered: [], left: [] };
  private readonly spawnedNow = new Set<number>();
  private readonly metaChanged: PlayerEntity[] = [];
  /** Số snapshot đã bỏ vì bộ đệm ghi đầy (bước 7) từ lúc khởi động; MetricsService đọc (P1-35). */
  snapshotsSkipped = 0;

  constructor(
    private readonly manager: MapInstanceManager,
    @Inject(APP_CONFIG) config: AppConfig,
  ) {
    this.radii = aoiRadiiFrom(config);
  }

  run(ctx: TickContext): void {
    for (const inst of this.manager.ordered()) this.runInstance(inst, ctx);
  }

  private runInstance(inst: MapInstance, ctx: TickContext): void {
    const entities = inst.entitiesByEid();
    if (entities.length === 0) return;
    this.metaChanged.length = 0;
    for (const e of entities) if (e.metaDirty && inst.isVisible(e)) this.metaChanged.push(e);
    for (const e of entities) {
      if (e.lifecycle !== 'ACTIVE' || e.link === null) continue;
      this.sendTo(e, e.link.socket, inst, ctx);
    }
    for (const e of entities) e.metaDirty = false;
    this.metaChanged.length = 0;
  }

  private sendTo(e: PlayerEntity, socket: GameSocket, inst: MapInstance, ctx: TickContext): void {
    const view = e.view;
    const { entered, left } = this.diff;
    diffAoi(e, inst, this.radii, this.diff);

    // 1. Ra tầm / rời khu.
    if (left.length > 0) {
      socket.emit('entity:despawn', { eids: [...left] });
      for (const eid of left) {
        view.aoi.delete(eid);
        view.lastSent.delete(eid);
      }
    }

    // 2. Vào tầm: trạng thái công khai đầy đủ (D-32), tạo `lastSent` (mốc keyframe).
    this.spawnedNow.clear();
    if (entered.length > 0) {
      socket.emit('entity:spawn', { tick: ctx.tick, entities: entered.map(toEntitySpawn) });
      for (const t of entered) {
        view.aoi.add(t.eid);
        view.lastSent.set(t.eid, {
          x: Math.round(t.phys.x),
          y: Math.round(t.phys.y),
          anim: t.anim,
          flags: t.flags,
          tick: ctx.tick,
        });
        this.spawnedNow.add(t.eid);
      }
    }

    // 3. Vừa kích hoạt: chỉ số + thông báo lần kích hoạt đầu của kết nối `resumed: false` (A-203); thông báo bảo trì
    //    kèm bản chép kênh system vào khung chat (PROTOCOL.md mục 5.14, A-294).
    if (e.activationPending) {
      socket.emit('player:stats', toStatsPayload(e));
      for (const notice of e.noticesOnActivation) {
        socket.emit('system:notice', notice);
        const echo = systemChatEcho(notice, Date.now());
        if (echo !== null) socket.emit('chat:message', echo);
      }
      e.noticesOnActivation = [];
      e.activationPending = false;
      e.statsDirty = false;
    }

    // 4. Đổi cấp (A-205): người có eid trong tầm (trừ người vừa nhận spawn tick này, spawn đã mang cấp mới) và chính
    //    chủ nhân (người quan sát luôn ACTIVE nên có mặt trong `metaChanged` khi chính mình đổi cấp).
    for (const t of this.metaChanged) {
      if (t === e || (view.aoi.has(t.eid) && !this.spawnedNow.has(t.eid))) {
        socket.emit('entity:update', { eid: t.eid, level: t.level });
      }
    }

    // 5. Chỉ số đổi (công cụ dev, D-16).
    if (e.statsDirty) {
      socket.emit('player:stats', toStatsPayload(e));
      e.statsDirty = false;
    }

    // 6. Cảnh báo cổng đang chờ (D-38).
    if (e.pendingNotices.length > 0) {
      for (const notice of e.pendingNotices) socket.emit('system:notice', notice);
      e.pendingNotices.length = 0;
    }

    // 7. Snapshot; bộ đệm ghi đầy thì bỏ riêng snapshot tick này, `lastSent` giữ nguyên (mục 6.5 ý 3).
    if (!ctx.snapshotDue) return;
    if (writeBufferLength(socket) <= SNAPSHOT_BACKPRESSURE_PACKETS) {
      socket.emit('world:snapshot', buildSnapshot(view, e, inst, ctx.tick));
    } else {
      this.snapshotsSkipped += 1;
    }
  }
}
