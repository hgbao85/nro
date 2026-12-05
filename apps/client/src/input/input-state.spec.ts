import { Buttons } from '@dw/shared';
import { describe, expect, it, vi } from 'vitest';
import { InputState, inputState } from './input-state';

describe('InputState', () => {
  it('OR các nguồn, chỉ giữ bit GĐ1', () => {
    const s = new InputState();
    s.setHeld('keyboard', Buttons.RIGHT | Buttons.ATTACK | Buttons.UP);
    s.setHeld('touch', Buttons.JUMP);
    expect(s.sample()).toBe(Buttons.RIGHT | Buttons.JUMP);
    expect(s.sample()).toBe(Buttons.RIGHT | Buttons.JUMP);
  });

  it('chốt "đã nhấn" (A-230): bấm rồi nhả trước bước kế tiếp vẫn được lấy đúng một lần', () => {
    const s = new InputState();
    s.setHeld('keyboard', Buttons.JUMP);
    s.setHeld('keyboard', 0);
    expect(s.sample()).toBe(Buttons.JUMP);
    expect(s.sample()).toBe(0);
    s.setHeld('touch', Buttons.JUMP);
    s.setHeld('touch', 0);
    s.setHeld('keyboard', Buttons.LEFT);
    expect(s.sample()).toBe(Buttons.JUMP | Buttons.LEFT);
  });

  it('giữ nguyên bit đang giữ không chốt lại', () => {
    const s = new InputState();
    s.setHeld('keyboard', Buttons.RIGHT);
    expect(s.sample()).toBe(Buttons.RIGHT);
    s.setHeld('keyboard', Buttons.RIGHT);
    s.setHeld('keyboard', 0);
    expect(s.sample()).toBe(0);
  });

  it('release(source) chỉ nhả nguồn đó, không báo onReleaseAll', () => {
    const s = new InputState();
    const all = vi.fn();
    s.onReleaseAll(all);
    s.setHeld('keyboard', Buttons.LEFT);
    s.setHeld('touch', Buttons.RIGHT);
    s.sample();
    s.release('touch');
    expect(s.sample()).toBe(Buttons.LEFT);
    expect(all).not.toHaveBeenCalled();
  });

  it('release() không nguồn: nhả hết, xoá chốt, báo onReleaseAll', () => {
    const s = new InputState();
    const all = vi.fn();
    s.onReleaseAll(all);
    s.setHeld('keyboard', Buttons.JUMP);
    s.release();
    expect(all).toHaveBeenCalledTimes(1);
    expect(s.sample()).toBe(0);
  });

  it('suppress: nhả mọi bit, sample() = 0 tới khi hết mọi lý do; bấm trong lúc khoá không chốt', () => {
    const s = new InputState();
    const all = vi.fn();
    const off = s.onReleaseAll(all);
    s.setHeld('keyboard', Buttons.RIGHT);
    s.suppress('window', true);
    expect(all).toHaveBeenCalledTimes(1);
    expect(s.suppressed).toBe(true);
    expect(s.sample()).toBe(0);
    s.setHeld('keyboard', Buttons.JUMP);
    s.setHeld('keyboard', 0);
    s.setHeld('touch', Buttons.LEFT);
    expect(s.sample()).toBe(0);
    s.suppress('rotate', true);
    s.suppress('window', false);
    expect(s.suppressed).toBe(true);
    expect(s.sample()).toBe(0);
    s.suppress('rotate', false);
    expect(s.suppressed).toBe(false);
    s.setHeld('touch', Buttons.LEFT); // nhả hết khi bật 'rotate' → phải ghi lại
    expect(s.sample()).toBe(Buttons.LEFT);
    off();
    s.suppress('chat', true);
    expect(all).toHaveBeenCalledTimes(2);
  });

  it('reset(): bỏ mọi khoá và bit; listener vẫn được báo', () => {
    const s = new InputState();
    const all = vi.fn();
    s.onReleaseAll(all);
    s.suppress('chat', true);
    s.setHeld('keyboard', Buttons.LEFT);
    s.reset();
    expect(s.suppressed).toBe(false);
    expect(s.sample()).toBe(0);
    expect(all).toHaveBeenCalledTimes(2);
  });

  it('inputState là thể hiện dùng chung', () => {
    expect(inputState).toBeInstanceOf(InputState);
  });
});
