// Đọc bitmask nút ở mỗi bước cố định của prediction-system (ARCHITECTURE.md mục 6.4 bước 1, AR-03).
// Nguồn là `InputState` dùng chung; GĐ1 chỉ gửi LEFT/RIGHT/JUMP/WALK (BUTTONS_PHASE1_MASK).
import { BUTTONS_PHASE1_MASK } from '@dw/shared';
import type { InputState } from '../../input/input-state';

export class InputSystem {
  constructor(private readonly state: InputState) {}

  /** Bitmask của bước hiện tại (0 khi đang khoá, A-224); xoá chốt "đã nhấn" của `InputState`. */
  sample(): number {
    return this.state.sample() & BUTTONS_PHASE1_MASK;
  }
}
