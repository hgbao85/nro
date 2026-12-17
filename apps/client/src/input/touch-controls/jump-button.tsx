// Nút nhảy cảm ứng (P1-48, MASTER_SPEC Phần 18): giữ JUMP từ `pointerdown` tới `pointerup`/`pointercancel`/
// `pointerleave` của mọi ngón đang chạm nút. Chạm nhanh vẫn nhảy nhờ chốt "đã nhấn" của `InputState` (A-230).
// `data-sfx="off"`: không phát tiếng bấm nút (A-225). `onStart` chạy trước `onJump(true)` (kết thúc gõ chat,
// QA-P1-15): khoá phím được gỡ trước khi bit JUMP được ghi, nên chốt "đã nhấn" không bị bỏ.
import { useRef, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { vi } from '../../i18n/vi';

export interface JumpButtonProps {
  onJump(down: boolean): void;
  /** Một ngón vừa chạm nút (trước `onJump(true)`). */
  onStart?: (() => void) | undefined;
}

function preventContextMenu(e: ReactMouseEvent<HTMLButtonElement>): void {
  e.preventDefault();
}

export function JumpButton({ onJump, onStart }: JumpButtonProps) {
  const pointers = useRef(new Set<number>());

  const onPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    pointers.current.add(e.pointerId);
    onStart?.();
    onJump(true);
    e.preventDefault(); // không chuyển focus sang nút, không sinh sự kiện chuột giả lập
  };

  const onPointerEnd = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!pointers.current.delete(e.pointerId)) return;
    if (pointers.current.size === 0) onJump(false);
  };

  return (
    <button
      type="button"
      className="dw-touch-btn dw-touch-jump"
      data-testid="btn-jump"
      data-sfx="off"
      aria-label={vi.hud.jump}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onPointerLeave={onPointerEnd}
      onContextMenu={preventContextMenu}
    >
      <svg viewBox="0 0 24 24" width="32" height="32" aria-hidden="true" focusable="false">
        <path d="M4 15l8-8 8 8" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="square" />
      </svg>
    </button>
  );
}
