// Phiên của một socket `/game` đã qua handshake (ARCHITECTURE.md mục 13; PROTOCOL.md mục 3.5, 9): cài đặt `PlayerLink`
// của world. Mỗi socket có bộ đếm vi phạm, bộ hãm `error` và token bucket `map:ready`/`time:ping` riêng (bắt đầu lại
// ở mỗi kết nối); bucket `move:input` nằm trong `entity.input` (D-35). World chỉ gọi `reportViolation`/`kick` từ
// callback đã hoãn tới cuối tick.
import {
  type AccountRole,
  type AckCallback,
  type C2SEventName,
  type ErrorCode,
  type KickReason,
  MAP_READY_BURST,
  type MapEnterPayload,
  TIME_PING_BURST,
  type ViolationCode,
} from '@dw/shared';
import { createTokenBucket, type TokenBucketState } from '../movement';
import type { GameSocket, PlayerEntity, PlayerLink } from '../world';
import { ErrorThrottle } from './error-throttle';
import type { RejectLogDetail } from './session-discipline';
import { ViolationTracker, type ViolationTrackerOptions } from './violation-tracker';

/** Phần xử lý kick/từ chối mà phiên chuyển tiếp tới (SessionDiscipline). */
export interface SessionControl {
  kick(session: SocketSession, reason: KickReason): void;
  /** `atMs`: mốc ms đơn điệu (GAME_CLOCK) của vi phạm; mặc định là giờ lúc gọi (xem `PlayerLink.reportViolation`). */
  reject(
    session: SocketSession,
    code: ErrorCode,
    event: string,
    ack?: AckCallback,
    retryAfterMs?: number,
    detail?: RejectLogDetail,
    atMs?: number,
  ): void;
}

export interface SocketSessionInit {
  socket: GameSocket;
  accountId: string;
  sid: string;
  role: AccountRole;
  characterId: string;
  ip: string;
  /** epoch ms (`socket.data.connectedAt`). */
  connectedAt: number;
  resumed: boolean;
  entity: PlayerEntity;
  control: SessionControl;
  /** ms đơn điệu lúc gắn (bucket đầy). */
  nowMs: number;
  violations: ViolationTrackerOptions;
}

export class SocketSession implements PlayerLink {
  readonly socket: GameSocket;
  readonly accountId: string;
  readonly sid: string;
  readonly role: AccountRole;
  readonly characterId: string;
  readonly ip: string;
  readonly connectedAt: number;
  readonly resumed: boolean;
  entity: PlayerEntity;
  /** Đã bị kết nối mới thay thế: handler disconnect không đụng tới entity. */
  superseded = false;
  /** Đã nhận sự kiện `connection` (đã gửi `session:welcome`). */
  connected = false;
  kickReason: KickReason | null = null;
  pendingMapEnter: MapEnterPayload | null = null;
  readonly violations: ViolationTracker;
  readonly errors = new ErrorThrottle();
  readonly mapReadyBucket: TokenBucketState;
  readonly pingBucket: TokenBucketState;
  private readonly control: SessionControl;

  constructor(init: SocketSessionInit) {
    this.socket = init.socket;
    this.accountId = init.accountId;
    this.sid = init.sid;
    this.role = init.role;
    this.characterId = init.characterId;
    this.ip = init.ip;
    this.connectedAt = init.connectedAt;
    this.resumed = init.resumed;
    this.entity = init.entity;
    this.control = init.control;
    this.violations = new ViolationTracker(init.violations);
    this.mapReadyBucket = createTokenBucket(MAP_READY_BURST, init.nowMs);
    this.pingBucket = createTokenBucket(TIME_PING_BURST, init.nowMs);
  }

  reportViolation(code: ViolationCode, event: C2SEventName, atMs?: number): void {
    this.control.reject(this, code, event, undefined, undefined, undefined, atMs);
  }

  kick(reason: KickReason): void {
    this.control.kick(this, reason);
  }

  /** Phiên đang giữ entity (chưa bị thay thế và entity còn trỏ về phiên này). */
  get isCurrent(): boolean {
    return !this.superseded && this.entity.link === this;
  }
}
