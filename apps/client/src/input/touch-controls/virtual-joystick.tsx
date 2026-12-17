// Joystick ảo động (P1-48, MASTER_SPEC Phần 18, A-227): vùng nửa trái màn hình dưới dải HUD trên; chạm vào đâu thì
// đế (`joystick-base`) và núm (`joystick-knob`) hiện ở đó. Pointer Events + `setPointerCapture`: kéo ra ngoài vùng vẫn
// điều khiển; nhả khi `pointerup`, `pointercancel` hoặc `lostpointercapture`. Chỉ độ lệch ngang quyết định nút.
// `onStart` chạy ở `pointerdown` của ngón điều khiển, trước khi ghi bit (kết thúc gõ chat, QA-P1-15).
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { vi } from '../../i18n/vi';
import { clampKnob, joystickButtons } from '../joystick';

export interface VirtualJoystickProps {
  /** Bitmask LEFT/RIGHT/WALK mới mỗi khi điểm chạm di chuyển; 0 khi nhả. */
  onButtons(bits: number): void;
  /** Ngón điều khiển vừa chạm (trước `onButtons` đầu tiên của lần chạm). */
  onStart?: (() => void) | undefined;
}

interface StickOrigin {
  /** Vị trí đế trong vùng joystick (CSS px). */
  left: number;
  top: number;
}

export function VirtualJoystick({ onButtons, onStart }: VirtualJoystickProps) {
  const pointerRef = useRef<number | null>(null);
  const originRef = useRef({ x: 0, y: 0 });
  const knobRef = useRef<HTMLDivElement>(null);
  const [origin, setOrigin] = useState<StickOrigin | null>(null);

  const finish = useCallback(
    (pointerId: number) => {
      if (pointerRef.current !== pointerId) return;
      pointerRef.current = null;
      setOrigin(null);
      onButtons(0);
    },
    [onButtons],
  );

  // Lưới an toàn khi không bắt được pointer (capture lỗi): nhả theo `pointerup`/`pointercancel` ở mức window.
  const active = origin !== null;
  useEffect(() => {
    if (!active) return undefined;
    const onEnd = (e: PointerEvent) => finish(e.pointerId);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
    return () => {
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
    };
  }, [active, finish]);

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (pointerRef.current !== null) return;
    pointerRef.current = e.pointerId;
    const zone = e.currentTarget;
    try {
      zone.setPointerCapture(e.pointerId);
    } catch {
      // Pointer đã kết thúc hoặc môi trường không hỗ trợ capture: listener window ở trên vẫn nhả đúng lúc.
    }
    const rect = zone.getBoundingClientRect();
    originRef.current = { x: e.clientX, y: e.clientY };
    setOrigin({ left: e.clientX - rect.left, top: e.clientY - rect.top });
    onStart?.();
    onButtons(0);
    e.preventDefault();
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (pointerRef.current !== e.pointerId) return;
    const dx = e.clientX - originRef.current.x;
    const dy = e.clientY - originRef.current.y;
    const knob = clampKnob(dx, dy);
    if (knobRef.current !== null) knobRef.current.style.transform = `translate(${knob.x}px, ${knob.y}px)`;
    onButtons(joystickButtons(dx));
  };

  const onPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => finish(e.pointerId);

  return (
    <div
      className="dw-joystick-zone"
      data-testid="joystick"
      role="group"
      aria-label={vi.hud.joystick}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onLostPointerCapture={onPointerEnd}
    >
      {origin !== null && (
        <div
          className="dw-joystick-base"
          data-testid="joystick-base"
          style={{ left: `${origin.left}px`, top: `${origin.top}px` }}
        >
          <div ref={knobRef} className="dw-joystick-knob" data-testid="joystick-knob" />
        </div>
      )}
    </div>
  );
}
