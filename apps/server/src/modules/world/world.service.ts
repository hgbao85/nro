// Mặt tiền của world cho session và dev-tools (ARCHITECTURE.md mục 10, 12; PROTOCOL.md mục 5.4). Chỉ gọi ngoài tick
// (handler socket, REST); việc phát sinh trong tick đi qua `GameLoopService.defer`. Gỡ entity chạy ngay trong handler,
// người khác nhận `entity:despawn` ở outbound của tick kế tiếp (A-199).
import {
  type AckErr,
  type AckOk,
  type Appearance,
  createPlayerState,
  EntityFlags,
  levelForExp,
  type MapEnterPayload,
  type MapId,
  type MapReadyPayload,
  PORTAL_COOLDOWN_MS,
  round2,
  type SystemNoticePayload,
  TICK_MS,
} from '@dw/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { fnv1a32 } from '../../common/utils/fnv1a32';
import { type AppConfig, InjectConfig } from '../../infra/config/app-config';
import type { CharacterPlayRow, CharacterRuntimeSnapshot } from '../character';
import type { ResolvedPosition } from '../map';
import { InputProcessor } from '../movement';
import { activate } from './activation';
import { GAME_CLOCK, type GameClock } from './clock';
import { EidAllocator } from './eid-allocator';
import { GameLoopService } from './game-loop.service';
import type { MapInstance } from './map-instance';
import { MapInstanceManager } from './map-instance-manager';
import { PersistenceService } from './persistence.service';
import { PlayerDirectory } from './player-directory';
import { createPlayerEntity, type PlayerEntity } from './player-entity';
import type { PlayerLink } from './player-link';
import { toRuntimeSnapshot } from './player-snapshot';

export interface FreshEntry {
  row: CharacterPlayRow;
  position: ResolvedPosition;
  instance: MapInstance;
  appearance: Appearance;
}

export type LeaveCause = 'client_disconnect' | 'kicked' | 'takeover' | 'deleted' | 'grace_expired' | 'shutdown';

/** Giá trị đã kẹp bởi nơi gọi (công cụ dev). */
export interface VitalsPatch {
  hp?: number;
  ki?: number;
  exp?: bigint;
}

@Injectable()
export class WorldService {
  private readonly logger = new Logger('WorldService');
  private readonly saveSlots: number;

  constructor(
    private readonly directory: PlayerDirectory,
    private readonly instances: MapInstanceManager,
    private readonly eids: EidAllocator,
    private readonly loop: GameLoopService,
    private readonly persistence: PersistenceService,
    private readonly inputProcessor: InputProcessor,
    @Inject(GAME_CLOCK) private readonly clock: GameClock,
    @InjectConfig() config: AppConfig,
  ) {
    this.saveSlots = Math.max(1, Math.round(config.AUTOSAVE_INTERVAL_MS / TICK_MS));
    // Lần lưu trả 'gone' (nhân vật bị xoá mềm trong lúc online): kick nếu còn socket, không thì gỡ (A-152).
    persistence.onGone((characterId) =>
      this.loop.defer(() => {
        const e = this.findByCharacter(characterId);
        if (e === undefined) return;
        if (e.link !== null) e.link.kick('CHARACTER_DELETED');
        else this.leave(e, 'deleted');
      }),
    );
  }

  findByCharacter(characterId: string): PlayerEntity | undefined {
    return this.directory.byCharacter(characterId);
  }

  findByAccount(accountId: string): readonly PlayerEntity[] {
    return this.directory.byAccount(accountId);
  }

  canPlace(mapId: MapId, freeing?: readonly PlayerEntity[]): boolean {
    return this.instances.canPlace(mapId, freeing);
  }

  reserveInstance(mapId: MapId, freeing?: readonly PlayerEntity[]): MapInstance | null {
    return this.instances.reserve(mapId, freeing);
  }

  /** Entity mới (eid mới, LOADING) từ dòng DB; cấp luôn tính lại từ EXP (A-208). */
  enterFresh(entry: FreshEntry): PlayerEntity {
    this.assertOutsideTick('enterFresh');
    const { row, position, instance } = entry;
    const now = this.clock.now();
    const level = levelForExp(row.exp);
    const e = createPlayerEntity({
      eid: this.eids.next(),
      accountId: row.accountId,
      characterId: row.id,
      profile: { name: row.name, race: row.race, appearance: entry.appearance },
      level,
      exp: row.exp,
      hp: row.hp,
      ki: row.ki,
      power: row.power,
      potential: row.potential,
      gold: row.gold,
      points: { hp: row.hpPoints, ki: row.kiPoints, atk: row.atkPoints, def: row.defPoints },
      playTimeBaseSec: row.playTimeSec,
      nowMs: now,
      instance,
      phys: createPlayerState(position.x, position.y, position.facing, instance.map.grid),
      input: this.inputProcessor.createState(now),
      saveOffsetTick: fnv1a32(row.id) % this.saveSlots,
    });
    if (level !== row.level) {
      this.logger.warn({ msg: 'character.level_fixed', characterId: row.id, stored: row.level, level });
      e.dirty = true;
    }
    if (position.reset !== null) e.dirty = true;
    instance.add(e);
    this.directory.add(e);
    return e;
  }

  /** Gắn socket vào entity; trả payload `map:enter` để gửi ngay sau `session:welcome`. */
  attachLink(
    e: PlayerEntity,
    link: PlayerLink,
    reason: 'login' | 'resume',
    notices: SystemNoticePayload[],
  ): MapEnterPayload {
    this.assertOutsideTick('attachLink');
    const now = this.clock.now();
    e.link = link;
    this.inputProcessor.resetForSocket(e.input, now);
    e.readyReceived = false;
    e.activationPending = false;
    e.mapEnterSentAt = now;
    e.portalCooldownUntil = now + PORTAL_COOLDOWN_MS;
    e.lastActiveAt = now;
    e.noticesOnActivation = notices;
    if (reason === 'resume' && e.lifecycle === 'ACTIVE') {
      // Vẫn hiện với người khác (cờ LINKDEAD) tới khi socket mới gửi map:ready; LOADING giữ nguyên (A-198).
      e.lifecycle = 'LINKDEAD';
      e.flags |= EntityFlags.LINKDEAD;
      e.linkdeadUntil = null;
    }
    const inst = e.instance;
    return {
      mapId: inst.mapId,
      instanceId: inst.instanceId,
      mapVersion: inst.map.version,
      spawn: { x: round2(e.phys.x), y: round2(e.phys.y), facing: e.phys.facingLeft ? 'left' : 'right' },
      reason,
    };
  }

  /** P1-34 (chưa dùng ở M3, SD-1): mất socket không chủ động → LINKDEAD trong grace. */
  detachLink(e: PlayerEntity, link: PlayerLink, linkdeadUntil: number): void {
    this.assertOutsideTick('detachLink');
    if (e.link !== link) return;
    void link.socket.leave(e.instance.room);
    e.link = null;
    e.linkdeadUntil = linkdeadUntil;
    if (e.lifecycle === 'ACTIVE') {
      e.lifecycle = 'LINKDEAD';
      e.flags |= EntityFlags.LINKDEAD;
    }
  }

  /** Lưu ngay rồi gỡ entity khỏi khu và danh bạ (rời game, kick, đăng nhập đè, xoá nhân vật). Gọi lại không sao. */
  leave(e: PlayerEntity, cause: LeaveCause): void {
    this.assertOutsideTick('leave');
    if (this.directory.byEid(e.eid) !== e) return;
    this.persistence.enqueue(toRuntimeSnapshot(e, this.clock.now()));
    e.dirty = false;
    void e.link?.socket.leave(e.instance.room);
    e.link = null;
    e.instance.remove(e);
    this.directory.remove(e);
    this.logger.log({
      msg: 'world.leave',
      characterId: e.characterId,
      eid: e.eid,
      cause,
      mapId: e.instance.mapId,
      instanceId: e.instance.instanceId,
    });
  }

  /** Handler `map:ready` (PROTOCOL.md mục 5.4, D-36): ack đồng bộ; spawn/stats/snapshot đi ở outbound kế tiếp. */
  handleMapReady(e: PlayerEntity, link: PlayerLink, p: MapReadyPayload): AckOk | AckErr {
    if (e.link !== link) return { ok: false, code: 'INTERNAL' };
    if (p.mapId !== e.instance.mapId || p.instanceId !== e.instance.instanceId) {
      return { ok: false, code: 'MAP_MISMATCH' };
    }
    if (e.lifecycle !== 'ACTIVE') activate(e, true);
    else e.readyReceived = true;
    return { ok: true };
  }

  /** Công cụ dev: đổi HP/KI/EXP (cấp suy ra từ EXP, D-37); `player:stats` (+ `entity:update` nếu đổi cấp) ≤ 1 tick. */
  setVitals(e: PlayerEntity, patch: VitalsPatch): void {
    this.assertOutsideTick('setVitals');
    if (patch.hp !== undefined) e.hp = patch.hp;
    if (patch.ki !== undefined) e.ki = patch.ki;
    if (patch.exp !== undefined) {
      e.exp = patch.exp;
      const level = levelForExp(patch.exp);
      if (level !== e.level) {
        e.level = level;
        e.metaDirty = true;
      }
    }
    e.statsDirty = true;
    e.dirty = true;
  }

  snapshotFor(e: PlayerEntity): CharacterRuntimeSnapshot {
    return toRuntimeSnapshot(e, this.clock.now());
  }

  forEachEntity(fn: (e: PlayerEntity) => void): void {
    for (const e of [...this.directory.all()]) fn(e);
  }

  private assertOutsideTick(op: string): void {
    if (this.loop.inTick) throw new Error(`WorldService.${op} không được gọi trong tick (dùng defer)`);
  }
}
