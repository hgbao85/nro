// Đồng hồ giả của phiên (GameClock = ClockReadout + RenderClockInput, D-54) cho test của runtime: tick vẽ (và đích) nửa
// tick sau snapshot đã ghi nhận mới nhất, tức nội suy giữa hai mẫu cuối (NaN trước snapshot đầu); arrivalTick(now) =
// now; ghi lại các lệnh ghi (`noteSnapshot`, `resetRender`) theo thứ tự gọi. `now`: giờ giả (thay performance.now())
// mà test truyền cho runtime.
import type { RenderClockStats } from '../../../net/clock-sync';
import type { GameClock } from '../../game-types';

export const FAKE_RENDER_CLOCK_STATS: RenderClockStats = {
  jumps: 0,
  jumpMaxTicks: 0,
  holds: 1,
  holdMs: 20,
  brakeMs: 40,
  anchors: 1,
};

export class FakeGameClock implements GameClock {
  readonly log: string[] = [];
  now = 0;
  private noted = Number.NaN;

  serverTickNow(): number {
    return 100;
  }

  arrivalTick(now: number): number {
    return now;
  }

  targetTick(): number {
    return this.noted - 0.5;
  }

  renderTick(): number {
    return this.noted - 0.5;
  }

  renderJumps(): number {
    return 0;
  }

  renderClockStats(): RenderClockStats {
    return FAKE_RENDER_CLOCK_STATS;
  }

  pingMs(): number | null {
    return null;
  }

  noteSnapshot(tick: number, now: number): void {
    this.noted = tick;
    this.log.push(`note:${tick}@${now}`);
  }

  resetRender(): void {
    this.log.push('reset');
  }
}
