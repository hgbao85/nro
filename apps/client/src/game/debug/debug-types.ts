// Hình dạng `window.__DW_DEBUG__` (chỉ ở dev, D-18, ARCHITECTURE.md mục 16.3, A-229). E2E import bằng `import type`.
import type { ConnectionState } from '../../net/game-socket-types';
import type { Vec2 } from '../bridge/game-events';

export interface DwDebugSelf {
  eid: number;
  predicted: Vec2;
  server: Vec2;
  ackSeq: number;
  pendingInputs: number;
  corrections: number;
  correctionsOver2Px: number;
  textureKey: string;
  anim: number;
  flags: number;
  /** y dự đoán sau mỗi bước cố định 50 ms gần nhất (tối đa 64, cũ → mới). */
  recentStepY: readonly number[];
}

export interface DwDebugEntity {
  eid: number;
  name: string;
  x: number; // M3: = mẫu server mới nhất (nội suy ở M4, P1-43)
  y: number;
  serverX: number;
  serverY: number;
  anim: number;
  flags: number;
}

export interface DwDebugRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DwDebugTransition {
  mapEnterAt: number | null;
  readyAckAt: number | null;
  fadeInDoneAt: number | null;
  loadMs: number | null;
  buildMs: number | null;
  phase: string;
  count: number;
}

export interface DwDebugCamera {
  scrollX: number;
  scrollY: number;
  viewW: number;
  viewH: number;
  zoom: number;
  mapW: number;
  mapH: number;
}

export interface DwDebugAudio {
  unlocked: boolean;
  music: string | null;
  musicVolume: number;
  sfxVolume: number;
  sfxPlayed: number;
}

export interface DwDebugSnapshot {
  readonly map: { mapId: string; instanceId: string } | null;
  readonly tick: number;
  readonly renderTick: number;
  readonly latestSnapshotTick: number;
  readonly self: DwDebugSelf | null;
  readonly entities: ReadonlyArray<DwDebugEntity>;
  readonly fps: number;
  readonly pingMs: number | null; // null trước time:pong đầu tiên (A-229)
  readonly transition: DwDebugTransition;
  readonly textureCount: number;
  readonly connection: ConnectionState;
  readonly socketErrors: number; // số event `error` đã nhận
  readonly camera: DwDebugCamera;
  readonly parallax: { far: DwDebugRect; near: DwDebugRect; skyFillH: number };
  readonly audio: DwDebugAudio;
}

export interface DebugSink {
  /** Ghi trạng thái frame vừa vẽ (gọi mỗi frame ở bước 5 của WorldScene.update). */
  record(frame: DwDebugSnapshot): void;
  /** Gỡ `window.__DW_DEBUG__`. */
  detach(): void;
}
