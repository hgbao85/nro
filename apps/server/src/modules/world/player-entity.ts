// Entity người chơi trong RAM (ARCHITECTURE.md mục 10.1). RAM là nguồn đúng khi đang chơi (A-54); DB chỉ nhận bản
// chụp qua PersistenceService. `eid` là số runtime tăng dần, không phải UUID DB (D-32).
import {
  type AnimId,
  type Appearance,
  deriveAnim,
  physicsFlags,
  type PlayerPhysicsState,
  type Race,
  type SystemNoticePayload,
} from '@dw/shared';
import { createSlidingWindowLog, type SlidingWindowLog } from '../../common/utils/sliding-window-log';
import type { InputState } from '../movement';
import { type ClientView, createClientView } from './client-view';
import type { MapInstance } from './map-instance';
import type { PlayerLink } from './player-link';

/** LOADING: chờ `map:ready` (không hiện, không mô phỏng); ACTIVE: đang chơi; LINKDEAD: mất socket trong grace (P1-34). */
export type PlayerLifecycle = 'LOADING' | 'ACTIVE' | 'LINKDEAD';

export interface PlayerProfile {
  readonly name: string;
  readonly race: Race;
  readonly appearance: Appearance;
}

export interface PlayerPoints {
  hp: number;
  ki: number;
  atk: number;
  def: number;
}

export interface PlayerEntity {
  readonly eid: number;
  readonly accountId: string;
  readonly characterId: string;
  readonly profile: PlayerProfile;
  level: number;
  exp: bigint;
  hp: number;
  ki: number;
  power: bigint;
  potential: bigint;
  /** Đọc lúc nạp, không bao giờ ghi từ RAM (D-34). */
  readonly gold: bigint;
  points: PlayerPoints;
  /** `playTimeSec` = base + floor((now − playStartedAt) / 1000), mốc đơn điệu. */
  readonly playTimeBaseSec: number;
  readonly playStartedAt: number;
  link: PlayerLink | null;
  lifecycle: PlayerLifecycle;
  instance: MapInstance;
  phys: PlayerPhysicsState;
  anim: AnimId;
  /** `physicsFlags(phys) | (LINKDEAD ? EntityFlags.LINKDEAD : 0)`. */
  flags: number;
  readonly input: InputState;
  readonly view: ClientView;
  dirty: boolean;
  /** `fnv1a32(characterId) % SAVE_SLOTS` (autosave rải đều, P1-33). */
  readonly saveOffsetTick: number;
  /** Hạn grace của entity không socket (P1-34, D-26): đặt ở `detachLink`, xoá ở mỗi lần gắn socket và khi kích hoạt. */
  linkdeadUntil: number | null;
  mapEnterSentAt: number;
  readyReceived: boolean;
  activationPending: boolean;
  /** Thông báo gửi ở lần kích hoạt đầu của kết nối `resumed: false` (A-203). */
  noticesOnActivation: SystemNoticePayload[];
  /** Cảnh báo cổng, gửi ở outbound rồi xoá. */
  readonly pendingNotices: SystemNoticePayload[];
  /** `player:stats` cần gửi ở outbound kế tiếp. */
  statsDirty: boolean;
  /** `entity:update { eid, level }` cần gửi ở outbound kế tiếp. */
  metaDirty: boolean;
  portalCooldownUntil: number;
  lastPortalNoticeAt: number;
  lastActiveAt: number;
  /** Hạn mức chat 5 tin / 10 s (D-11, A-291): nằm trên entity nên còn nguyên qua nối lại; entity mới bắt đầu rỗng. */
  readonly chatSends: SlidingWindowLog;
}

export interface PlayerEntityInit {
  readonly eid: number;
  readonly accountId: string;
  readonly characterId: string;
  readonly profile: PlayerProfile;
  readonly level: number;
  readonly exp: bigint;
  readonly hp: number;
  readonly ki: number;
  readonly power: bigint;
  readonly potential: bigint;
  readonly gold: bigint;
  readonly points: PlayerPoints;
  readonly playTimeBaseSec: number;
  /** Mốc đơn điệu lúc tạo: `playStartedAt`, `mapEnterSentAt`, `lastActiveAt`. */
  readonly nowMs: number;
  readonly instance: MapInstance;
  readonly phys: PlayerPhysicsState;
  readonly input: InputState;
  readonly saveOffsetTick: number;
}

/** Entity mới ở LOADING, chưa có socket, chưa nằm trong khu nào (caller gọi `instance.add`). */
export function createPlayerEntity(init: PlayerEntityInit): PlayerEntity {
  return {
    eid: init.eid,
    accountId: init.accountId,
    characterId: init.characterId,
    profile: init.profile,
    level: init.level,
    exp: init.exp,
    hp: init.hp,
    ki: init.ki,
    power: init.power,
    potential: init.potential,
    gold: init.gold,
    points: { ...init.points },
    playTimeBaseSec: init.playTimeBaseSec,
    playStartedAt: init.nowMs,
    link: null,
    lifecycle: 'LOADING',
    instance: init.instance,
    phys: init.phys,
    anim: deriveAnim(init.phys),
    flags: physicsFlags(init.phys),
    input: init.input,
    view: createClientView(),
    dirty: false,
    saveOffsetTick: init.saveOffsetTick,
    linkdeadUntil: null,
    mapEnterSentAt: init.nowMs,
    readyReceived: false,
    activationPending: false,
    noticesOnActivation: [],
    pendingNotices: [],
    statsDirty: false,
    metaDirty: false,
    portalCooldownUntil: 0,
    lastPortalNoticeAt: Number.NEGATIVE_INFINITY,
    lastActiveAt: init.nowMs,
    chatSends: createSlidingWindowLog(),
  };
}
