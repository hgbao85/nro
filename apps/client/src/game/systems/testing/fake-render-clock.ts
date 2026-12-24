// Đồng hồ giả cho test của InterpolationSystem (D-54: `renderTick` một tham số, đọc thuần): tick vẽ và số lần nhảy
// đặt tay. Chỉ test import file này.
import type { ClockReadout } from '../../../net/clock-sync';

export class FakeRenderClock implements Pick<ClockReadout, 'renderTick' | 'renderJumps'> {
  jumps = 0;
  constructor(public rt: number) {}
  readonly renderTick = (): number => this.rt;
  readonly renderJumps = (): number => this.jumps;
}
