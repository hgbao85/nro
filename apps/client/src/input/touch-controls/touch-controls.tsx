// Cụm điều khiển cảm ứng của màn Game (P1-48, A-226): joystick ảo ở nửa trái, nút nhảy ở góc dưới phải. Chỉ được
// render ở chế độ cảm ứng (`app/` quyết định bằng `useTouchMode()`); nút menu nằm ở `features/hud`.
import { useCallback, useEffect, useRef } from 'react';
import { inputState, type InputState } from '../input-state';
import { JumpButton } from './jump-button';
import { TouchInput } from './touch-input';
import { VirtualJoystick } from './virtual-joystick';
import './touch-controls.css';

export interface TouchControlsProps {
  /** Mặc định là `inputState` dùng chung của client. */
  input?: InputState;
}

export function TouchControls({ input = inputState }: TouchControlsProps) {
  const touchRef = useRef<TouchInput | null>(null);

  useEffect(() => {
    const touch = new TouchInput(input);
    touchRef.current = touch;
    return () => {
      touchRef.current = null;
      touch.dispose();
    };
  }, [input]);

  const onButtons = useCallback((bits: number) => touchRef.current?.setJoystick(bits), []);
  const onJump = useCallback((down: boolean) => touchRef.current?.setJump(down), []);

  return (
    <div className="dw-touch-controls">
      <VirtualJoystick onButtons={onButtons} />
      <JumpButton onJump={onJump} />
    </div>
  );
}
