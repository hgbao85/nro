// @vitest-environment jsdom
// Điều khiển cảm ứng (P1-48, A-226, A-227): testid, nhãn, data-sfx, joystick động theo điểm chạm, nút nhảy, chạm khi
// đang gõ chat (QA-P1-15, NT1-35), chế độ cảm ứng theo settings + (pointer: coarse), chặn thao tác của trình duyệt khi
// màn Game đang gắn.
import { Buttons } from '@dw/shared';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { vi as text } from '../../i18n/vi';
import { settingsStore } from '../../state/settings-store';
import { InputState } from '../input-state';
import { JOYSTICK_RADIUS_PX } from '../joystick';
import { TouchControls } from './touch-controls';
import { useGestureGuards } from './use-gesture-guards';
import { useTouchMode } from './use-touch-mode';

// jsdom chưa có PointerEvent: dùng MouseEvent có thêm pointerId (đủ cho clientX/clientY và React).
class TestPointerEvent extends MouseEvent {
  readonly pointerId: number;
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerId = init.pointerId ?? 0;
  }
}

beforeEach(() => {
  vi.stubGlobal('PointerEvent', TestPointerEvent);
});

afterEach(() => {
  cleanup();
  settingsStore.getState().setControlMode('auto');
});

function held(input: InputState): number {
  input.sample();
  return input.sample();
}

describe('TouchControls', () => {
  it('render joystick + btn-jump với nhãn tiếng Việt; btn-jump không phát tiếng bấm', () => {
    render(<TouchControls input={new InputState()} />);
    const zone = screen.getByTestId('joystick');
    expect(zone.getAttribute('aria-label')).toBe(text.hud.joystick);
    const jump = screen.getByTestId('btn-jump');
    expect(jump.tagName).toBe('BUTTON');
    expect(jump.getAttribute('aria-label')).toBe(text.hud.jump);
    expect(jump.getAttribute('data-sfx')).toBe('off');
    expect(screen.queryByTestId('joystick-base')).toBeNull();
  });

  it('joystick: đế + núm hiện ở điểm chạm; kéo 80 % → chạy, 30 % → đi bộ, nhả → 0', () => {
    const input = new InputState();
    render(<TouchControls input={input} />);
    const zone = screen.getByTestId('joystick');
    fireEvent.pointerDown(zone, { pointerId: 3, clientX: 100, clientY: 200 });
    expect(screen.getByTestId('joystick-base')).toBeTruthy();
    expect(screen.getByTestId('joystick-knob')).toBeTruthy();
    fireEvent.pointerMove(zone, { pointerId: 3, clientX: 100 + 0.8 * JOYSTICK_RADIUS_PX, clientY: 180 });
    expect(held(input)).toBe(Buttons.RIGHT);
    fireEvent.pointerMove(zone, { pointerId: 3, clientX: 100 - 0.3 * JOYSTICK_RADIUS_PX, clientY: 260 });
    expect(held(input)).toBe(Buttons.LEFT | Buttons.WALK);
    fireEvent.pointerMove(zone, { pointerId: 9, clientX: 400, clientY: 200 }); // ngón khác: bỏ qua
    expect(held(input)).toBe(Buttons.LEFT | Buttons.WALK);
    fireEvent.pointerUp(zone, { pointerId: 3 });
    expect(held(input)).toBe(0);
    expect(screen.queryByTestId('joystick-base')).toBeNull();
  });

  it('pointercancel hoặc pointerup ở ngoài vùng cũng nhả joystick', () => {
    const input = new InputState();
    render(<TouchControls input={input} />);
    const zone = screen.getByTestId('joystick');
    fireEvent.pointerDown(zone, { pointerId: 1, clientX: 50, clientY: 50 });
    fireEvent.pointerMove(zone, { pointerId: 1, clientX: 0, clientY: 50 });
    expect(held(input)).toBe(Buttons.LEFT);
    fireEvent.pointerCancel(zone, { pointerId: 1 });
    expect(held(input)).toBe(0);
    fireEvent.pointerDown(zone, { pointerId: 2, clientX: 50, clientY: 50 });
    fireEvent.pointerMove(zone, { pointerId: 2, clientX: 150, clientY: 50 });
    act(() => {
      fireEvent.pointerUp(window, { pointerId: 2 });
    });
    expect(held(input)).toBe(0);
  });

  it('nút nhảy: giữ JUMP tới khi nhả; kết hợp với joystick; chạm nhanh vẫn nhảy', () => {
    const input = new InputState();
    render(<TouchControls input={input} />);
    const zone = screen.getByTestId('joystick');
    const jump = screen.getByTestId('btn-jump');
    fireEvent.pointerDown(zone, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(zone, { pointerId: 1, clientX: 160, clientY: 100 });
    fireEvent.pointerDown(jump, { pointerId: 2 });
    expect(held(input)).toBe(Buttons.RIGHT | Buttons.JUMP);
    fireEvent.pointerLeave(jump, { pointerId: 2 });
    expect(held(input)).toBe(Buttons.RIGHT);
    fireEvent.pointerDown(jump, { pointerId: 4 });
    fireEvent.pointerUp(jump, { pointerId: 4 });
    expect(input.sample()).toBe(Buttons.RIGHT | Buttons.JUMP);
  });

  it('đang khoá vì gõ chat, onControlStart mở khoá TRƯỚC khi ghi bit → chính lần chạm đó điều khiển (QA-P1-15)', () => {
    const input = new InputState();
    const unlock = vi.fn(() => input.suppress('chat', false)); // như endChatTyping(): blur → typing = false → gỡ khoá
    render(<TouchControls input={input} onControlStart={unlock} />);
    const zone = screen.getByTestId('joystick');
    const jump = screen.getByTestId('btn-jump');

    input.suppress('chat', true);
    fireEvent.pointerDown(zone, { pointerId: 1, clientX: 100, clientY: 100 });
    expect(unlock).toHaveBeenCalledTimes(1);
    fireEvent.pointerMove(zone, { pointerId: 1, clientX: 100 + 0.8 * JOYSTICK_RADIUS_PX, clientY: 100 });
    expect(held(input)).toBe(Buttons.RIGHT);
    fireEvent.pointerDown(zone, { pointerId: 5, clientX: 200, clientY: 100 }); // ngón thứ hai trong vùng: bỏ qua
    expect(unlock).toHaveBeenCalledTimes(1);
    fireEvent.pointerUp(zone, { pointerId: 1 });

    // Chạm nhanh nút nhảy lúc đang khoá: khoá gỡ trước khi bit JUMP được ghi nên chốt "đã nhấn" giữ được (A-230).
    input.suppress('chat', true);
    fireEvent.pointerDown(jump, { pointerId: 2 });
    fireEvent.pointerUp(jump, { pointerId: 2 });
    expect(unlock).toHaveBeenCalledTimes(2);
    expect(input.sample()).toBe(Buttons.JUMP);
  });

  it('không mở khoá thì lần chạm không mang bit nào: đang gõ chat mọi input là 0 (NT1-35)', () => {
    const input = new InputState();
    const onControlStart = vi.fn();
    render(<TouchControls input={input} onControlStart={onControlStart} />);
    input.suppress('chat', true);
    const zone = screen.getByTestId('joystick');
    fireEvent.pointerDown(zone, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(zone, { pointerId: 1, clientX: 100 + 0.8 * JOYSTICK_RADIUS_PX, clientY: 100 });
    fireEvent.pointerDown(screen.getByTestId('btn-jump'), { pointerId: 2 });
    expect(onControlStart).toHaveBeenCalledTimes(2);
    expect(input.sample()).toBe(0);
    expect(held(input)).toBe(0);
  });

  it('gỡ ra thì nhả bit cảm ứng', () => {
    const input = new InputState();
    const view = render(<TouchControls input={input} />);
    fireEvent.pointerDown(screen.getByTestId('btn-jump'), { pointerId: 1 });
    view.unmount();
    expect(held(input)).toBe(0);
  });
});

describe('useTouchMode', () => {
  function stubCoarse(matches: boolean): void {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
  }

  it("'auto' theo (pointer: coarse), 'mobile'/'pc' ép chế độ", () => {
    stubCoarse(true);
    const { result, rerender } = renderHook(() => useTouchMode());
    expect(result.current).toBe(true);
    act(() => settingsStore.getState().setControlMode('pc'));
    rerender();
    expect(result.current).toBe(false);
    stubCoarse(false);
    act(() => settingsStore.getState().setControlMode('mobile'));
    rerender();
    expect(result.current).toBe(true);
    act(() => settingsStore.getState().setControlMode('auto'));
    rerender();
    expect(result.current).toBe(false);
  });
});

describe('useGestureGuards', () => {
  function Host() {
    const ref = useRef<HTMLElement>(null);
    useGestureGuards(ref);
    return <main ref={ref} data-testid="host" />;
  }

  it('chặn contextmenu, dblclick, touchmove nhiều ngón; gỡ ra thì trả lại như cũ', () => {
    const view = render(<Host />);
    const host = screen.getByTestId('host');
    expect(document.body.style.overflow).toBe('hidden'); // jsdom bỏ qua touch-action/overscroll; e2e kiểm computed
    const menu = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    host.dispatchEvent(menu);
    expect(menu.defaultPrevented).toBe(true);
    const dbl = new MouseEvent('dblclick', { bubbles: true, cancelable: true });
    host.dispatchEvent(dbl);
    expect(dbl.defaultPrevented).toBe(true);
    const twoFingers = new Event('touchmove', { bubbles: true, cancelable: true });
    Object.defineProperty(twoFingers, 'touches', { value: { length: 2 } });
    host.dispatchEvent(twoFingers);
    expect(twoFingers.defaultPrevented).toBe(true);
    const oneFinger = new Event('touchmove', { bubbles: true, cancelable: true });
    Object.defineProperty(oneFinger, 'touches', { value: { length: 1 } });
    host.dispatchEvent(oneFinger);
    expect(oneFinger.defaultPrevented).toBe(false);
    view.unmount();
    expect(document.body.style.overflow).toBe('');
    const after = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    document.body.dispatchEvent(after);
    expect(after.defaultPrevented).toBe(false);
  });
});
