import { Buttons } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { InputState } from '../input-state';
import { TouchInput } from './touch-input';

function held(input: InputState): number {
  input.sample();
  return input.sample();
}

describe('TouchInput', () => {
  it('joystick | JUMP ghi vào nguồn touch', () => {
    const input = new InputState();
    const touch = new TouchInput(input);
    touch.setJoystick(Buttons.RIGHT | Buttons.WALK);
    touch.setJump(true);
    expect(held(input)).toBe(Buttons.RIGHT | Buttons.WALK | Buttons.JUMP);
    touch.setJump(false);
    expect(held(input)).toBe(Buttons.RIGHT | Buttons.WALK);
    touch.setJoystick(0);
    expect(held(input)).toBe(0);
  });

  it('chạm nhanh nút nhảy trong một bước vẫn nhảy (A-230)', () => {
    const input = new InputState();
    const touch = new TouchInput(input);
    touch.setJump(true);
    touch.setJump(false);
    expect(input.sample()).toBe(Buttons.JUMP);
  });

  it('nhả tất cả (khoá xoay màn hình) xoá phần đã nhớ: lần ghi sau không mang lại bit cũ', () => {
    const input = new InputState();
    const touch = new TouchInput(input);
    touch.setJump(true);
    touch.setJoystick(Buttons.LEFT);
    input.suppress('rotate', true);
    input.suppress('rotate', false);
    touch.setJoystick(Buttons.RIGHT);
    expect(held(input)).toBe(Buttons.RIGHT);
  });

  it('dispose() nhả bit cảm ứng, giữ bàn phím', () => {
    const input = new InputState();
    const touch = new TouchInput(input);
    input.setHeld('keyboard', Buttons.WALK);
    touch.setJoystick(Buttons.LEFT);
    touch.dispose();
    expect(held(input)).toBe(Buttons.WALK);
  });
});
