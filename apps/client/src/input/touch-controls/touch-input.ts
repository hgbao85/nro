// Gộp joystick ảo và nút nhảy thành một bitmask nguồn 'touch' của `InputState` (C9.3): buttons = joystick | JUMP.
// Khi `InputState` nhả tất cả (bật khoá, lớp phủ xoay màn hình) thì phần đã nhớ cũng về 0, để lần ghi sau không
// mang lại bit cũ.
import { Buttons } from '@dw/shared';
import type { InputState } from '../input-state';

export class TouchInput {
  private joystickBits = 0;
  private jumpDown = false;
  private readonly offReleaseAll: () => void;

  constructor(private readonly input: InputState) {
    this.offReleaseAll = input.onReleaseAll(() => {
      this.joystickBits = 0;
      this.jumpDown = false;
    });
  }

  setJoystick(bits: number): void {
    this.joystickBits = bits;
    this.publish();
  }

  setJump(down: boolean): void {
    this.jumpDown = down;
    this.publish();
  }

  /** Gỡ khỏi `InputState` và nhả mọi bit cảm ứng. */
  dispose(): void {
    this.offReleaseAll();
    this.joystickBits = 0;
    this.jumpDown = false;
    this.input.release('touch');
  }

  private publish(): void {
    this.input.setHeld('touch', this.joystickBits | (this.jumpDown ? Buttons.JUMP : 0));
  }
}
