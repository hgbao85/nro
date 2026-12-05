// Kích thước khung game cho Phaser (ARCHITECTURE.md mục 6.4, 18): kích thước CSS của host, hướng màn hình và DPR
// (kẹp ở DPR_MAX). Theo dõi đổi cỡ (ResizeObserver), đổi DPR (kéo cửa sổ sang màn khác, zoom trình duyệt) và xoay máy;
// gộp theo requestAnimationFrame và chỉ báo khi thật sự đổi. Xoay máy không tải lại trang (A-228).
import { DPR_MAX } from '../game/game-constants';
import type { ViewportSize } from '../game/game-types';

function readDpr(win: Window): number {
  const dpr = win.devicePixelRatio;
  return Math.min(Number.isFinite(dpr) && dpr > 0 ? dpr : 1, DPR_MAX);
}

export function readViewport(host: HTMLElement): ViewportSize {
  const win = host.ownerDocument.defaultView ?? window;
  const cssWidth = Math.max(1, host.clientWidth > 0 ? host.clientWidth : win.innerWidth);
  const cssHeight = Math.max(1, host.clientHeight > 0 ? host.clientHeight : win.innerHeight);
  return { cssWidth, cssHeight, dpr: readDpr(win), landscape: cssWidth >= cssHeight };
}

const sameViewport = (a: ViewportSize, b: ViewportSize): boolean =>
  a.cssWidth === b.cssWidth && a.cssHeight === b.cssHeight && a.dpr === b.dpr && a.landscape === b.landscape;

/**
 * Báo `emit(v)` mỗi khi khung đổi so với `initial` (khung mà game đang dùng; mặc định: khung lúc gọi hàm này); trả hàm
 * gỡ. Lần kiểm đầu chạy ở khung hình kế tiếp, nên khung đổi trong lúc Phaser khởi động (trước khi gắn hàm này, ví dụ
 * xoay máy ngay sau khi bấm "Vào game") vẫn được báo.
 */
export function watchViewport(
  host: HTMLElement,
  emit: (v: ViewportSize) => void,
  initial: ViewportSize = readViewport(host),
): () => void {
  const win = host.ownerDocument.defaultView ?? window;
  let last = initial;
  let frame: number | null = null;
  let dprQuery: MediaQueryList | null = null;
  let queriedDpr = 0;

  const check = (): void => {
    frame = null;
    if (win.devicePixelRatio !== queriedDpr) watchDpr();
    const next = readViewport(host);
    if (sameViewport(next, last)) return;
    last = next;
    emit(next);
  };
  const schedule = (): void => {
    if (frame === null) frame = win.requestAnimationFrame(check);
  };
  // `(resolution: Xdppx)` chỉ đổi trạng thái khi DPR rời giá trị X: mỗi lần DPR đổi thì gắn lại truy vấn mới.
  const watchDpr = (): void => {
    dprQuery?.removeEventListener('change', schedule);
    queriedDpr = win.devicePixelRatio;
    dprQuery = typeof win.matchMedia === 'function' ? win.matchMedia(`(resolution: ${queriedDpr || 1}dppx)`) : null;
    dprQuery?.addEventListener('change', schedule);
  };

  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;
  observer?.observe(host);
  watchDpr();
  win.addEventListener('resize', schedule);
  win.addEventListener('orientationchange', schedule);
  schedule();

  return () => {
    observer?.disconnect();
    dprQuery?.removeEventListener('change', schedule);
    win.removeEventListener('resize', schedule);
    win.removeEventListener('orientationchange', schedule);
    if (frame !== null) win.cancelAnimationFrame(frame);
    frame = null;
  };
}
