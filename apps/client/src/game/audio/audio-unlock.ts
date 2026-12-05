// Mở khoá âm thanh ở thao tác đầu tiên (chính sách autoplay, D-45, A-217): bấm phím, bấm chuột, nhả con trỏ hoặc
// chạm. `startGame` cài sau khi màn Game đã hiện, nên cú bấm "Vào game" ở màn chọn nhân vật không tính.

const GESTURE_EVENTS = ['keydown', 'mousedown', 'pointerup', 'touchend'] as const;

export interface GestureTarget {
  addEventListener(type: string, listener: () => void, options: AddEventListenerOptions): void;
  removeEventListener(type: string, listener: () => void, options: EventListenerOptions): void;
}

/** Gọi `fn` đúng một lần ở thao tác đầu tiên; trả hàm gỡ (gọi trước thao tác thì `fn` không bao giờ chạy). */
export function onFirstGesture(target: GestureTarget, fn: () => void): () => void {
  let done = false;
  const remove = (): void => {
    for (const type of GESTURE_EVENTS) target.removeEventListener(type, handler, { capture: true });
  };
  function handler(): void {
    if (done) return;
    done = true;
    remove();
    fn();
  }
  for (const type of GESTURE_EVENTS) target.addEventListener(type, handler, { capture: true, passive: true });
  return () => {
    done = true;
    remove();
  };
}
