// Hình dạng `window.__DW_DEBUG__` (chỉ ở dev, D-18, ARCHITECTURE.md mục 16.3, A-229, A-315). E2E import bằng `import type`.
import type { ConnectionState } from '../../net/game-socket-types';
import type { Vec2 } from '../bridge/game-events';
import type { DwDebugViolationLog } from './debug-violation-types';

export type {
  DwDebugDelayViolation,
  DwDebugFpsViolation,
  DwDebugFramePace,
  DwDebugMotionViolation,
  DwDebugSnapEvent,
  DwDebugViolationLog,
} from './debug-violation-types';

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
  /** Vị trí đang vẽ (dự đoán + offset làm mượt reconcile). */
  render: Vec2;
  /** Nhãn nameplate đang hiển thị ("tên · Cấp n"). */
  nameplate: string;
  nameplateVisible: boolean;
  /** Số lần reconcile phải đặt thẳng (sai lệch ≥ RECONCILE_SNAP_PX). */
  snaps: number;
}

export interface DwDebugEntity {
  eid: number;
  name: string;
  level: number;
  /** Vị trí ĐÃ NỘI SUY đang vẽ (A-315). */
  x: number;
  y: number;
  /** Mẫu server mới nhất. */
  serverX: number;
  serverY: number;
  anim: number;
  flags: number;
  mode: 'interp' | 'hold' | 'extrap' | 'snap';
  /** null khi texture còn chờ sinh (tối đa 2 texture mới mỗi frame, A-306). */
  textureKey: string | null;
  nameplate: string;
  nameplateVisible: boolean;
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
  /** `GainNode.gain.value` của từng kênh; null trước khi mở khoá âm thanh. */
  musicGain: number | null;
  sfxGain: number | null;
}

export interface DwDebugViews {
  active: number;
  pooled: number;
  pendingTextures: number;
}

/** Bộ đếm của đồng hồ vẽ RenderClock (D-54), CHỈ ĐỂ BÁO CÁO: tăng đơn điệu suốt màn Game, không đặt lại khi neo lại. */
export interface DwDebugRenderClock {
  /** Số lần nhảy tới trần lúc ghi nhận snapshot (tick vẽ < tick − 2,5). */
  jumps: number;
  /** Cú nhảy lớn nhất (tick); 0 khi chưa nhảy. */
  jumpMaxTicks: number;
  /** Số lần chạm sàn (tick mới nhất − 0,5) rồi đứng chờ dữ liệu. */
  holds: number;
  /** Tổng ms đứng ở sàn. */
  holdMs: number;
  /** Tổng ms hãm (còn ≤ 0,7 tick dữ liệu). */
  brakeMs: number;
  /** Số lần neo (snapshot đầu sau welcome, map:enter). */
  anchors: number;
}

export interface DwDebugInterp {
  /** (arrivalTick(now) − renderTick) × TICK_MS; null trước session:welcome. */
  bufferMs: number | null;
  /** Mẫu độ trễ nội suy gần nhất đo lúc áp dụng snapshot (A-303). */
  lastDelayMs: number | null;
  /** Bộ đếm của đồng hồ vẽ (D-54), chỉ báo cáo. */
  renderClock: DwDebugRenderClock;
}

export interface DwDebugSessionEnter {
  reason: string;
  mapId: string;
  instanceId: string;
  spawn: { x: number; y: number };
}

export interface DwDebugSession {
  /** Số session:welcome của màn Game này. */
  welcomes: number;
  /** `resumed` của welcome gần nhất. */
  resumed: boolean | null;
  enter: DwDebugSessionEnter | null;
}

export interface DwDebugDistribution {
  count: number;
  min: number | null;
  max: number | null;
  mean: number | null;
  p05: number | null;
  p50: number | null;
  p95: number | null;
  /** Số mẫu vi phạm ngưỡng D-01 của chỉ số đó. */
  over: number;
}

export interface DwDebugViolation {
  metric: 'delay' | 'step' | 'fps' | 'drift';
  subject: number | 'self';
  value: number;
  frame: number;
  now: number;
}

/** Lệch lớn nhất ngoài trạng thái ổn định của A-304 (nhảy, rơi, một phía chưa chạm đất); null khi chưa có mẫu. */
export interface DwDebugAirDrift {
  /** Số mẫu đã đo (frame × đối tượng). */
  count: number;
  maxPx: number | null;
  /** |Δy| của mẫu lệch lớn nhất. */
  dyPx: number | null;
  /** Anim lúc lệch lớn nhất (mình: suy từ trạng thái dự đoán; người khác: anim đang vẽ). */
  anim: number | null;
  subject: number | 'self' | null;
  /** `now` của frame lệch lớn nhất. */
  at: number | null;
}

/** Số đo bổ sung CHỈ ĐỂ BÁO CÁO (TEST_PLAN mục 5.6.1), không phải cổng D-01. */
export interface DwDebugSmoothExtras {
  /**
   * Frame đang đo có `renderTick` vượt tick snapshot mới nhất (bộ đệm cạn: ngoại suy hoặc đứng); quãng dài nhất tính
   * từ frame cạn đầu tiên tới frame có dữ liệu lại; `longestAt` = `now` lúc quãng đó bắt đầu. Từ D-54 tick vẽ đã neo
   * không vượt tick mới nhất − 0,5 nên bình thường bằng 0.
   */
  starved: { frames: number; stretches: number; longestMs: number; longestAt: number | null };
  driftAirPx: { self: DwDebugAirDrift; others: DwDebugAirDrift };
  /**
   * Mẫu `interpDelayMs` âm: mọi mẫu (`count`), mẫu lúc đang đo (`measuring`), giá trị nhỏ nhất, ms từ lần đặt lại
   * gần nhất (session:welcome, map:enter) tới mẫu nhỏ nhất, `now` của mẫu đó. Từ D-54 bình thường bằng 0.
   */
  negativeDelay: {
    count: number;
    measuring: number;
    minMs: number | null;
    minSinceResetMs: number | null;
    minAt: number | null;
  };
  /**
   * Độ trễ theo đích của đồng hồ vẽ (`targetTick`: công thức cũ arrivalTick − 2, D-54) lúc áp dụng snapshot, cùng mẫu
   * và cùng điều kiện đang đo với `interpDelayMs`, tức điều công thức cũ đã đo: giá trị nhỏ nhất (null khi chưa có mẫu)
   * và số mẫu ngoài [70, 130] ms.
   */
  targetDelay: { min: number | null; outside70_130: number };
}

export interface DwDebugSmoothness {
  /** Lần đặt lại gần nhất (session:welcome, map:enter). */
  sinceMs: number;
  /** false trong 2 s khởi động sau mỗi lần đặt lại (A-304). */
  measuring: boolean;
  frames: number;
  /** Đo lúc áp dụng snapshot (A-303); over = ngoài [70, 130]. */
  interpDelayMs: DwDebugDistribution;
  /** Công thức PROTOCOL mục 7.4 đọc mỗi frame — chỉ tham khảo, không phải cổng (D-49). */
  interpDelayFrameMs: DwDebugDistribution;
  /** Mọi cặp frame liên tiếp; over = > 32. */
  stepPx: { self: DwDebugDistribution; others: DwDebugDistribution };
  /** Trạng thái ổn định; over = > 33. */
  driftPx: { self: DwDebugDistribution; others: DwDebugDistribution };
  /** Mỗi cửa sổ 1 s; over = < 55. */
  fps: DwDebugDistribution;
  excluded: { spawn: number; teleport: number; welcome: number; mapEnter: number };
  modes: { interp: number; hold: number; extrap: number; snap: number };
  /** 50 vi phạm đầu tiên. */
  violations: readonly DwDebugViolation[];
  /** Chi tiết vi phạm theo loại kèm mốc giờ, chỉ báo cáo (QA-P1-18). */
  violationLog: DwDebugViolationLog;
  /** Chỉ báo cáo, không phải cổng. */
  extras: DwDebugSmoothExtras;
}

export interface DwDebugSnapshot {
  readonly map: { mapId: string; instanceId: string } | null;
  readonly tick: number;
  readonly renderTick: number;
  readonly latestSnapshotTick: number;
  readonly self: DwDebugSelf | null;
  /** x, y = vị trí đã nội suy đang vẽ; serverX/Y = mẫu server mới nhất (A-315). */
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
  /** Tăng 1 mỗi frame vẽ. */
  readonly frame: number;
  /** performance.now() của frame. */
  readonly now: number;
  readonly views: DwDebugViews;
  readonly interp: DwDebugInterp;
  readonly session: DwDebugSession;
  readonly smoothness: DwDebugSmoothness;
}

export interface DebugSink {
  /** Ghi trạng thái frame vừa vẽ (gọi mỗi frame ở bước 5 của WorldScene.update). */
  record(frame: DwDebugSnapshot): void;
  /** Gỡ `window.__DW_DEBUG__`. */
  detach(): void;
}
