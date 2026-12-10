// Điều khiển bàn phím PC (P1-47, MASTER_SPEC Phần 18, A-224). Đọc `KeyboardEvent.code` (không phụ thuộc bố cục
// phím, kể cả bộ gõ tiếng Việt), ghi bitmask nút vào `InputState` nguồn 'keyboard' và báo lệnh mở/đóng cửa sổ.
// - Phím đang giữ nằm trong một `Set` code; buttons = OR bit của các code đó.
// - `keydown` trên ô nhập (input, textarea, select, contenteditable) bị bỏ qua và không preventDefault; `keyup` luôn
//   được xử lý để phím giữ trước khi focus vào ô nhập không bị kẹt.
// - Phím có Ctrl/Meta/Alt bị bỏ qua (phím tắt của trình duyệt vẫn chạy); `e.repeat` không phát lại lệnh.
// - preventDefault cho Space và 4 phím mũi tên (không cuộn trang, không kích hoạt nút đang focus).
// - Enter (A-308): focus đang ở một nút (button, liên kết, summary, role=button) → chỉ bấm nút đó (không lệnh, giữ hành
//   vi mặc định, người dùng bàn phím Tab tới nút vẫn bấm được); ở chỗ khác → lệnh `chat` + preventDefault. Nút HUD không
//   nhận focus khi bấm chuột (A-274) nên Enter sau khi đóng cửa sổ mở ô chat chứ không mở lại cửa sổ.
// - Nhả mọi phím khi cửa sổ mất focus, tab bị ẩn, `pagehide`, và khi `InputState` nhả tất cả (bật khoá phím).
import { Buttons } from '@dw/shared';
import type { InputState } from './input-state';

export type KeyCommand = 'toggle-character-info' | 'toggle-world-map' | 'toggle-settings' | 'chat' | 'close-window';

const BUTTON_CODES: Readonly<Record<string, number>> = {
  KeyA: Buttons.LEFT,
  ArrowLeft: Buttons.LEFT,
  KeyD: Buttons.RIGHT,
  ArrowRight: Buttons.RIGHT,
  Space: Buttons.JUMP,
  KeyW: Buttons.JUMP,
  ArrowUp: Buttons.JUMP,
  ShiftLeft: Buttons.WALK,
  ShiftRight: Buttons.WALK,
};

// Lệnh do app/key-commands.ts thực thi (bật tắt cửa sổ, mở ô chat, Esc đóng lần lượt).
const COMMAND_CODES: Readonly<Record<string, KeyCommand>> = {
  Enter: 'chat',
  Escape: 'close-window',
  KeyC: 'toggle-character-info',
  KeyM: 'toggle-world-map',
  KeyO: 'toggle-settings',
};

const PREVENT_DEFAULT_CODES: ReadonlySet<string> = new Set([
  'Space',
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
]);
const EDITABLE_TAGS: ReadonlySet<string> = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
const ACTIVATABLE_TAGS: ReadonlySet<string> = new Set(['BUTTON', 'SUMMARY']);

/** Bit nút của một `KeyboardEvent.code`; 0 nếu không phải phím điều khiển. */
export function buttonForCode(code: string): number {
  return BUTTON_CODES[code] ?? 0;
}

export function commandForCode(code: string): KeyCommand | null {
  return COMMAND_CODES[code] ?? null;
}

function hasModifier(e: Pick<KeyboardEvent, 'ctrlKey' | 'metaKey' | 'altKey'>): boolean {
  return e.ctrlKey || e.metaKey || e.altKey;
}

export function shouldPreventDefault(e: Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'metaKey' | 'altKey'>): boolean {
  return !hasModifier(e) && PREVENT_DEFAULT_CODES.has(e.code);
}

/** Phần tử nhận chữ: input, textarea, select hoặc contenteditable (so theo thuộc tính, không theo realm). */
export function isEditableTarget(t: EventTarget | null): boolean {
  if (t === null || typeof t !== 'object') return false;
  const el = t as { tagName?: unknown; isContentEditable?: unknown; getAttribute?: unknown };
  if (el.isContentEditable === true) return true;
  if (typeof el.tagName !== 'string') return false;
  if (EDITABLE_TAGS.has(el.tagName.toUpperCase())) return true;
  if (typeof el.getAttribute !== 'function') return false;
  const attr: unknown = el.getAttribute.call(t, 'contenteditable');
  return attr === '' || attr === 'true' || attr === 'plaintext-only';
}

/** Phần tử mà Enter tự bấm: button, `a[href]`, summary hoặc phần tử có role="button" (so theo thuộc tính). */
export function isActivatableTarget(t: EventTarget | null): boolean {
  if (t === null || typeof t !== 'object') return false;
  const el = t as { tagName?: unknown; getAttribute?: unknown };
  if (typeof el.tagName !== 'string') return false;
  const tag = el.tagName.toUpperCase();
  if (ACTIVATABLE_TAGS.has(tag)) return true;
  const getAttribute = el.getAttribute;
  if (typeof getAttribute !== 'function') return false;
  const read = (name: string): unknown => getAttribute.call(t, name);
  if (tag === 'A' && typeof read('href') === 'string') return true;
  const role = read('role');
  return typeof role === 'string' && role.trim().toLowerCase() === 'button';
}

export interface KeyboardControlsDeps {
  win: Window;
  doc: Document;
  input: InputState;
  onCommand(c: KeyCommand): void;
}

/** Gắn listener bàn phím; trả hàm gỡ (nhả mọi phím đang giữ). */
export function installKeyboardControls(deps: KeyboardControlsDeps): () => void {
  const { win, doc, input, onCommand } = deps;
  const held = new Set<string>();

  const publish = (): void => {
    let buttons = 0;
    for (const code of held) buttons |= buttonForCode(code);
    input.setHeld('keyboard', buttons);
  };
  const releaseHeld = (): void => {
    held.clear();
    input.release('keyboard');
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    if (isEditableTarget(e.target) || hasModifier(e)) return;
    if (shouldPreventDefault(e)) e.preventDefault();
    if (buttonForCode(e.code) !== 0) {
      if (!held.has(e.code)) {
        held.add(e.code);
        publish();
      }
      return;
    }
    const command = commandForCode(e.code);
    if (command === 'chat') {
      if (isActivatableTarget(e.target)) return; // Enter bấm nút đang focus, không mở chat
      e.preventDefault();
    }
    if (command !== null && !e.repeat) onCommand(command);
  };
  const onKeyUp = (e: KeyboardEvent): void => {
    if (held.delete(e.code)) publish();
  };
  const onVisibility = (): void => {
    if (doc.visibilityState === 'hidden') releaseHeld();
  };

  win.addEventListener('keydown', onKeyDown, true);
  win.addEventListener('keyup', onKeyUp, true);
  win.addEventListener('blur', releaseHeld);
  win.addEventListener('pagehide', releaseHeld);
  doc.addEventListener('visibilitychange', onVisibility);
  const offReleaseAll = input.onReleaseAll(() => held.clear());

  return () => {
    win.removeEventListener('keydown', onKeyDown, true);
    win.removeEventListener('keyup', onKeyUp, true);
    win.removeEventListener('blur', releaseHeld);
    win.removeEventListener('pagehide', releaseHeld);
    doc.removeEventListener('visibilitychange', onVisibility);
    offReleaseAll();
    releaseHeld();
  };
}
