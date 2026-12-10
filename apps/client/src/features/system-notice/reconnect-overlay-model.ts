// Mô hình thuần của lớp phủ mất kết nối (P1-49, AR-16, A-311): từ trạng thái kết nối và các mốc `performance.now()`
// trong hud-store suy ra lớp phủ đang ở pha nào, và bao lâu nữa thì pha đổi (component hẹn đúng một `setTimeout` tới
// mốc đó, không thăm dò định kỳ).
// - Mất kết nối dưới 1 s không hiện gì; từ 1 s hiện "Đang kết nối lại" kèm số lần thử (cả khi lần kết nối đầu thất bại).
// - Từ 60 s có thêm nút "Thử lại".
// - Nối lại xong sau một lần mất đã hiện lớp phủ: "Đã kết nối lại" trong 1,5 s rồi ẩn.
// - Bị kick, thất bại, đã đóng hoặc chưa kết nối: ẩn (hộp thoại bị ngắt hoặc khung lỗi lo phần đó).
import type { ConnectionState } from '../../net/game-socket-types';
import { RECONNECT_OVERLAY_DELAY_MS, type HudState, type LossCause } from '../../state/hud-store';

export { RECONNECT_OVERLAY_DELAY_MS } from '../../state/hud-store';

/** Sau bao lâu mất kết nối thì hiện nút "Thử lại" (AR-16). */
export const RECONNECT_RETRY_AFTER_MS = 60_000;
/** Thời gian hiện "Đã kết nối lại" (A-311). */
export const RECONNECTED_SHOW_MS = 1_500;

export type ReconnectOverlayView =
  | { readonly phase: 'hidden' }
  | { readonly phase: 'reconnecting'; readonly cause: LossCause; readonly attempt: number; readonly retry: boolean }
  | { readonly phase: 'reconnected' };

export type ReconnectOverlayInput = Pick<
  HudState,
  'connection' | 'reconnectAttempt' | 'lostAt' | 'recoveredAt' | 'lossCause'
>;

const HIDDEN: ReconnectOverlayView = { phase: 'hidden' };
const RECONNECTED: ReconnectOverlayView = { phase: 'reconnected' };

/** Trạng thái không còn gì để báo nối lại. */
const STOPPED: ReadonlySet<ConnectionState> = new Set<ConnectionState>(['kicked', 'failed', 'closed', 'idle']);

/** Mốc mất kết nối còn hiệu lực (null khi không mất hoặc đã dừng hẳn). */
function activeLoss(s: Pick<HudState, 'connection' | 'lostAt'>): number | null {
  return s.lostAt !== null && !STOPPED.has(s.connection) ? s.lostAt : null;
}

export function reconnectOverlayView(s: ReconnectOverlayInput, now: number): ReconnectOverlayView {
  const lostAt = activeLoss(s);
  if (lostAt !== null && now - lostAt >= RECONNECT_OVERLAY_DELAY_MS) {
    return {
      phase: 'reconnecting',
      cause: s.lossCause ?? 'network',
      attempt: s.reconnectAttempt,
      retry: now - lostAt >= RECONNECT_RETRY_AFTER_MS,
    };
  }
  if (s.recoveredAt !== null && now - s.recoveredAt < RECONNECTED_SHOW_MS) return RECONNECTED;
  return HIDDEN;
}

/** ms tới lần đổi trạng thái kế tiếp (hẹn render lại), null nếu không cần. Làm tròn lên để không dậy sớm hơn mốc. */
export function nextOverlayChangeIn(
  s: Pick<HudState, 'connection' | 'lostAt' | 'recoveredAt'>,
  now: number,
): number | null {
  const boundaries: number[] = [];
  const lostAt = activeLoss(s);
  if (lostAt !== null) boundaries.push(lostAt + RECONNECT_OVERLAY_DELAY_MS, lostAt + RECONNECT_RETRY_AFTER_MS);
  if (s.recoveredAt !== null) boundaries.push(s.recoveredAt + RECONNECTED_SHOW_MS);
  let next: number | null = null;
  for (const at of boundaries) {
    if (at > now && (next === null || at < next)) next = at;
  }
  return next === null ? null : Math.max(1, Math.ceil(next - now));
}
