// Lớp phủ mất kết nối của màn Game (P1-49, AR-16, A-311; D-18 `reconnect-overlay`). Pha lấy từ mô hình thuần
// `reconnectOverlayView` trên hud-store và `performance.now()` lúc render; một `setTimeout` duy nhất hẹn render lại
// đúng mốc đổi pha kế tiếp (1 s, 60 s, 1,5 s — `nextOverlayChangeIn`), không thăm dò định kỳ.
// Nền phủ không bắt chuột/chạm (`pointer-events: none`) để HUD và cửa sổ Cài đặt (đăng xuất, về chọn nhân vật) vẫn
// dùng được khi mất mạng lâu; chỉ nút "Thử lại" (sau 60 s) nhận bấm. Tầng z-index 40, hoặc 62 khi `aboveLoading`
// (chưa hiện thế giới lần nào: lần kết nối đầu thất bại vẫn thấy lớp phủ trên màn chờ `game-loading` 60).
import { useEffect, useReducer } from 'react';
import { format } from '../../i18n/format';
import { vi } from '../../i18n/vi';
import { useHudStore } from '../../state/hooks';
import type { LossCause } from '../../state/hud-store';
import { Button } from '../../ui/button';
import { keepFocusOnPointerDown } from '../../ui/pointer-focus';
import { nextOverlayChangeIn, reconnectOverlayView, type ReconnectOverlayInput } from './reconnect-overlay-model';
import './system-notice.css';

export interface ReconnectOverlayProps {
  /** Thử kết nối lại ngay (`GameSocket.retryNow`); null khi chưa có phiên thì không hiện nút. */
  onRetry: (() => void) | null;
  /** true khi thế giới chưa hiện lần nào: lớp phủ nằm trên màn chờ `game-loading`. */
  aboveLoading: boolean;
}

const CAUSE_TEXT: Readonly<Record<LossCause, string>> = {
  network: vi.reconnect.lost,
  'server-restart': vi.reconnect.serverRestart,
};

function useOverlayInput(): ReconnectOverlayInput {
  const connection = useHudStore((s) => s.connection);
  const reconnectAttempt = useHudStore((s) => s.reconnectAttempt);
  const lostAt = useHudStore((s) => s.lostAt);
  const recoveredAt = useHudStore((s) => s.recoveredAt);
  const lossCause = useHudStore((s) => s.lossCause);
  return { connection, reconnectAttempt, lostAt, recoveredAt, lossCause };
}

export function ReconnectOverlay({ onRetry, aboveLoading }: ReconnectOverlayProps) {
  const input = useOverlayInput();
  const [renderNo, rerender] = useReducer((n: number) => n + 1, 0);
  // Đọc đồng hồ khi render: mốc trong store cùng đồng hồ `performance.now()` (game-session ghi lúc đổi trạng thái).
  const now = performance.now();
  const view = reconnectOverlayView(input, now);
  const wakeIn = nextOverlayChangeIn(input, now);

  useEffect(() => {
    if (wakeIn === null) return undefined;
    const timer = setTimeout(rerender, wakeIn);
    return () => clearTimeout(timer);
  }, [wakeIn, renderNo]);

  if (view.phase === 'hidden') return null;
  const layerClass = `dw-reconnect dw-reconnect-${view.phase}${aboveLoading ? ' dw-reconnect-above-loading' : ''}`;
  if (view.phase === 'reconnected') {
    return (
      <div className={layerClass}>
        <div
          className="dw-reconnect-panel"
          role="status"
          aria-live="polite"
          data-testid="reconnect-overlay"
          data-state="reconnected"
        >
          <p className="dw-reconnect-message" data-testid="reconnect-overlay-message">
            {vi.reconnect.reconnected}
          </p>
        </div>
      </div>
    );
  }
  return (
    <div className={layerClass}>
      <div
        className="dw-reconnect-panel"
        role="status"
        aria-live="polite"
        data-testid="reconnect-overlay"
        data-state="reconnecting"
        data-cause={view.cause}
        data-attempt={String(view.attempt)}
      >
        <span className="dw-reconnect-spinner" aria-hidden="true" />
        <p className="dw-reconnect-message" data-testid="reconnect-overlay-message">
          {CAUSE_TEXT[view.cause]}
        </p>
        {view.attempt > 0 && (
          <p className="dw-reconnect-attempt">{format(vi.reconnect.attempt, { n: view.attempt })}</p>
        )}
        {view.retry && onRetry !== null && (
          <Button
            className="dw-reconnect-retry"
            testId="reconnect-retry"
            onMouseDown={keepFocusOnPointerDown}
            onClick={onRetry}
          >
            {vi.reconnect.retry}
          </Button>
        )}
      </div>
    </div>
  );
}
