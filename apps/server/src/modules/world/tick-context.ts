// Ngữ cảnh của một tick (ARCHITECTURE.md mục 8.2) và giao diện chung của các phase. Phase chạy đồng bộ, không await;
// việc có thể đổi cấu trúc khu ngoài bước 3 (kick, gỡ entity) phải đi qua `defer` để chạy sau khi tick kết thúc.
import type { LoadedPortal } from '../map';
import type { PlayerEntity } from './player-entity';

/** Yêu cầu chuyển gom ở bước 2b/2c, thực hiện ở bước 3 (TransferPhase, nơi duy nhất entity đổi khu trong tick). */
export type TransferRequest =
  { e: PlayerEntity; kind: 'portal'; portal: LoadedPortal; xStart: number } | { e: PlayerEntity; kind: 'respawn' };

export interface TickContext {
  readonly tick: number;
  /** Mốc đơn điệu (GAME_CLOCK) lúc tick bắt đầu chạy. */
  readonly nowMs: number;
  /** `tick % SNAPSHOT_EVERY_N_TICKS === 0` (D-09). */
  readonly snapshotDue: boolean;
  readonly transfers: TransferRequest[];
  /** Hoãn `fn` tới sau khi tick kết thúc (`inTick = false`); lỗi của `fn` được log, không làm dừng loop. */
  defer(fn: () => void): void;
}

export interface TickPhase {
  run(ctx: TickContext): void;
}
