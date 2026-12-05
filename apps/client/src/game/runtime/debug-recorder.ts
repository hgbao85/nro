// Dựng khung debug của dev (D-18) mỗi frame (chỉ khi có DebugSink, tức chỉ ở dev; ARCHITECTURE.md mục 16.3, A-229).
// Hàm thuần: nhận trạng thái runtime + thông tin của scene, trả object mới (sink giữ tham chiếu, getter sao chép).
import { deriveAnim, physicsFlags, type MapEnterPayload } from '@dw/shared';
import type { ConnectionState, GameSocketPort } from '../../net/game-socket-types';
import type { DwDebugEntity, DwDebugSnapshot } from '../debug/debug-types';
import type { RemoteEntityStore } from '../entities/remote-entity-store';
import type { CameraFrame } from '../systems/camera-system';
import type { ParallaxLayout } from '../systems/parallax-system';
import type { PredictionSystem } from '../systems/prediction-system';
import type { MapTransition } from './map-transition';

/** Thông tin do WorldScene cung cấp ở bước 5 của frame. */
export interface SceneFrameInfo {
  readonly camera: CameraFrame | null;
  readonly parallax: ParallaxLayout | null;
  readonly mapW: number;
  readonly mapH: number;
  readonly textureCount: number;
  readonly fps: number;
}

export interface DebugFrameInput {
  readonly now: number;
  readonly scene: SceneFrameInfo;
  readonly enter: MapEnterPayload | null;
  readonly mapBuilt: boolean;
  readonly latestSnapshotTick: number;
  readonly clock: {
    serverTickNow(now: number): number;
    renderTick(now: number, t: number): number;
    pingMs(): number | null;
  };
  readonly prediction: PredictionSystem;
  readonly self: { eid: number | null; textureKey: string | null };
  readonly remote: RemoteEntityStore;
  readonly transition: MapTransition;
  readonly connection: ConnectionState;
  readonly socketErrors: number;
  readonly audio: {
    unlocked: boolean;
    music: string | null;
    musicVolume: number;
    sfxVolume: number;
    sfxPlayed: number;
  };
}

const finite = (v: number): number => (Number.isFinite(v) ? v : 0);

/** Số event `error` đã nhận nếu socket có bộ đếm đó (GameSocket có; cổng tối thiểu thì 0). */
export function socketErrorCount(socket: GameSocketPort): number {
  return 'errorsReceived' in socket && typeof socket.errorsReceived === 'number' ? socket.errorsReceived : 0;
}

function selfOf(i: DebugFrameInput): DwDebugSnapshot['self'] {
  const { prediction: p, self } = i;
  if (self.eid === null || !i.mapBuilt) return null;
  const predicted = p.predicted;
  const server = p.server ?? predicted;
  return {
    eid: self.eid,
    predicted: { x: predicted.x, y: predicted.y },
    server: { x: server.x, y: server.y },
    ackSeq: p.ackSeq,
    pendingInputs: p.pendingCount,
    corrections: p.corrections,
    correctionsOver2Px: p.correctionsOver2Px,
    textureKey: self.textureKey ?? '',
    anim: deriveAnim(predicted),
    flags: physicsFlags(predicted),
    recentStepY: [...p.recentStepY],
  };
}

function entitiesOf(remote: RemoteEntityStore): DwDebugEntity[] {
  const out: DwDebugEntity[] = [];
  remote.forEach((e) => {
    const s = e.samples[e.samples.length - 1];
    if (s === undefined) return;
    out.push({ eid: e.eid, name: e.name, x: s.x, y: s.y, serverX: s.x, serverY: s.y, anim: s.anim, flags: s.flags });
  });
  return out;
}

export function buildDebugFrame(i: DebugFrameInput): DwDebugSnapshot {
  const { scene, transition: tr } = i;
  const cam = scene.camera;
  const par = scene.parallax;
  const tm = tr.timings;
  return {
    map: i.enter !== null && i.mapBuilt ? { mapId: i.enter.mapId, instanceId: i.enter.instanceId } : null,
    tick: finite(i.clock.serverTickNow(i.now)),
    renderTick: finite(i.clock.renderTick(i.now, i.latestSnapshotTick)),
    latestSnapshotTick: i.latestSnapshotTick,
    self: selfOf(i),
    entities: entitiesOf(i.remote),
    fps: scene.fps,
    pingMs: i.clock.pingMs(),
    transition: { ...tm, phase: tr.phase, count: tr.count },
    textureCount: scene.textureCount,
    connection: i.connection,
    socketErrors: i.socketErrors,
    camera: {
      scrollX: cam?.scrollX ?? 0,
      scrollY: cam?.scrollY ?? 0,
      viewW: cam?.viewW ?? 0,
      viewH: cam?.viewH ?? 0,
      zoom: cam?.zoom ?? 0,
      mapW: scene.mapW,
      mapH: scene.mapH,
    },
    // Hình chữ nhật đặt hai lớp, toạ độ tính từ góc trên trái khung nhìn (px thế giới): lớp xa phủ [skyFillH, viewH).
    parallax: {
      far: { x: 0, y: par?.skyFillH ?? 0, w: par?.far.w ?? 0, h: par?.far.h ?? 0 },
      near: { x: 0, y: par?.near.y ?? 0, w: par?.near.w ?? 0, h: par?.near.h ?? 0 },
      skyFillH: par?.skyFillH ?? 0,
    },
    audio: i.audio,
  };
}
