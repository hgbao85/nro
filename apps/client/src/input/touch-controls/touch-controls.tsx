// Cụm điều khiển cảm ứng của màn Game (P1-48, A-226): joystick ảo ở nửa trái, nút nhảy ở góc dưới phải. Chỉ được
// render ở chế độ cảm ứng (`app/` quyết định bằng `useTouchMode()`); nút menu nằm ở `features/hud`. `onControlStart`
// chạy ở đầu mỗi lần chạm joystick hoặc nút nhảy, TRƯỚC khi ghi bit: `app/` dùng nó để kết thúc gõ chat (bỏ focus ô
// chat, mở khoá phím di chuyển) nên chính lần chạm đó điều khiển nhân vật ngay (QA-P1-15). input/ không import features/.
import { useCallback, useEffect, useRef } from 'react';
import { inputState, type InputState } from '../input-state';
import { JumpButton } from './jump-button';
import { TouchInput } from './touch-input';
import { VirtualJoystick } from './virtual-joystick';
import './touch-controls.css';

export interface TouchControlsProps {
  /** Mặc định là `inputState` dùng chung của client. */
  input?: InputState;
  /** Gọi đồng bộ khi một ngón bắt đầu điều khiển (joystick hoặc nút nhảy), trước khi bit được ghi. */
  onControlStart?: () => void;
}

export function TouchControls({ input = inputState, onControlStart }: TouchControlsProps) {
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
      <VirtualJoystick onButtons={onButtons} onStart={onControlStart} />
      <JumpButton onJump={onJump} onStart={onControlStart} />
    </div>
  );
}
