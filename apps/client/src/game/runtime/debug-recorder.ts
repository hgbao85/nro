// Dựng khung debug của dev (D-18) mỗi frame (chỉ khi có DebugSink, tức chỉ ở dev; ARCHITECTURE.md mục 16.3, A-229,
// A-315). Hàm thuần: nhận trạng thái runtime + thông tin của scene, trả object mới (sink giữ tham chiếu, getter sao chép).
// `entities[].x/y` là vị trí ĐÃ NỘI SUY đang vẽ (đọc từ hệ nội suy + roster), `serverX/Y` là mẫu server mới nhất.
// `renderTick` đọc thuần từ đồng hồ vẽ tại `now` của frame (D-54), bằng đúng giá trị nội suy đã dùng ở frame đó.
import { deriveAnim, physicsFlags, TICK_MS, type MapEnterPayload } from '@dw/shared';
import type { ConnectionState, GameSocketPort } from '../../net/game-socket-types';
import type { Vec2 } from '../bridge/game-events';
import type {
  DwDebugAudio,
  DwDebugEntity,
  DwDebugRenderClock,
  DwDebugSession,
  DwDebugSmoothness,
  DwDebugSnapshot,
} from '../debug/debug-types';
import type { RemoteEntityStore } from '../entities/remote-entity-store';
import type { CameraFrame } from '../systems/camera-system';
import type { InterpolationSystem } from '../systems/interpolation-system';
import type { ParallaxLayout } from '../systems/parallax-system';
import type { PredictionSystem } from '../systems/prediction-system';
import type { MapTransition } from './map-transition';
import type { RemoteRoster } from './remote-roster';

/** Thông tin do WorldScene cung cấp ở bước 5 của frame. */
export interface SceneFrameInfo {
  readonly camera: CameraFrame | null;
  readonly parallax: ParallaxLayout | null;
  readonly mapW: number;
  readonly mapH: number;
  readonly textureCount: number;
  readonly fps: number;
  /** View người chơi khác: đang dùng và rảnh trong pool. */
  readonly views: { active: number; pooled: number };
}

export interface DebugFrameInput {
  readonly frame: number;
  readonly now: number;
  readonly scene: SceneFrameInfo;
  readonly enter: MapEnterPayload | null;
  readonly mapBuilt: boolean;
  readonly latestSnapshotTick: number;
  readonly clock: {
    serverTickNow(now: number): number;
    arrivalTick(now: number): number;
    renderTick(now: number): number;
    /** Bộ đếm chỉ báo cáo của đồng hồ vẽ (`ClockReadout.renderClockStats`). */
    renderClockStats(): DwDebugRenderClock;
    pingMs(): number | null;
  };
  readonly prediction: Pick<
    PredictionSystem,
    | 'predicted'
    | 'server'
    | 'ackSeq'
    | 'pendingCount'
    | 'corrections'
    | 'correctionsOver2Px'
    | 'recentStepY'
    | 'snapCount'
  >;
  readonly self: {
    eid: number | null;
    textureKey: string | null;
    nameplate: string;
    /** Vị trí đang vẽ của frame này; null khi chưa vẽ. */
    render: Readonly<Vec2> | null;
  };
  readonly showNames: boolean;
  readonly remote: {
    readonly store: Pick<RemoteEntityStore, 'get' | 'latestSnapshotTick'>;
    readonly interpolation: Pick<InterpolationSystem, 'forEach' | 'renderTick'>;
    readonly roster: Pick<RemoteRoster, 'get' | 'pendingCount'>;
  };
  readonly transition: Pick<MapTransition, 'timings' | 'phase' | 'count'>;
  readonly connection: ConnectionState;
  readonly socketErrors: number;
  readonly audio: DwDebugAudio;
  readonly session: DwDebugSession;
  readonly smoothness: DwDebugSmoothness;
  readonly lastDelayMs: number | null;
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
  const render = self.render ?? predicted;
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
    render: { x: render.x, y: render.y },
    nameplate: self.nameplate,
    nameplateVisible: i.showNames && self.render !== null,
    snaps: p.snapCount,
  };
}

function entitiesOf(i: DebugFrameInput): DwDebugEntity[] {
  const { store, interpolation, roster } = i.remote;
  const out: DwDebugEntity[] = [];
  interpolation.forEach((r) => {
    const e = store.get(r.eid);
    if (e === undefined) return;
    const entry = roster.get(r.eid);
    const textureKey = entry?.textureKey ?? null;
    out.push({
      eid: r.eid,
      name: e.name,
      level: e.level,
      x: r.x,
      y: r.y,
      serverX: r.serverX,
      serverY: r.serverY,
      anim: r.anim,
      flags: r.flags,
      mode: r.mode,
      textureKey,
      nameplate: entry?.displayLabel ?? '',
      nameplateVisible: i.showNames && textureKey !== null,
    });
  });
  return out;
}

function interpOf(i: DebugFrameInput): DwDebugSnapshot['interp'] {
  const r = i.remote.interpolation.renderTick;
  const buffer = i.mapBuilt ? (i.clock.arrivalTick(i.now) - r) * TICK_MS : Number.NaN;
  return {
    bufferMs: Number.isFinite(buffer) ? buffer : null,
    lastDelayMs: i.lastDelayMs,
    renderClock: i.clock.renderClockStats(),
  };
}

export function buildDebugFrame(i: DebugFrameInput): DwDebugSnapshot {
  const { scene, transition: tr } = i;
  const cam = scene.camera;
  const par = scene.parallax;
  const tm = tr.timings;
  return {
    map: i.enter !== null && i.mapBuilt ? { mapId: i.enter.mapId, instanceId: i.enter.instanceId } : null,
    tick: finite(i.clock.serverTickNow(i.now)),
    renderTick: finite(i.clock.renderTick(i.now)),
    latestSnapshotTick: i.latestSnapshotTick,
    self: selfOf(i),
    entities: entitiesOf(i),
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
    frame: i.frame,
    now: i.now,
    views: { active: scene.views.active, pooled: scene.views.pooled, pendingTextures: i.remote.roster.pendingCount },
    interp: interpOf(i),
    session: i.session,
    smoothness: i.smoothness,
  };
}
