// @vitest-environment jsdom
import { Buttons } from '@dw/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InputState } from './input-state';
import {
  buttonForCode,
  commandForCode,
  installKeyboardControls,
  isEditableTarget,
  shouldPreventDefault,
  type KeyCommand,
} from './keyboard-controls';

let input: InputState;
let commands: KeyCommand[];
let uninstall: () => void;

function key(
  type: 'keydown' | 'keyup',
  code: string,
  init: KeyboardEventInit = {},
  target: EventTarget = document.body,
) {
  const e = new KeyboardEvent(type, { code, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(e);
  return e;
}

/** Bit đang giữ hiện tại (đọc 2 lần để bỏ phần chốt). */
function held(): number {
  input.sample();
  return input.sample();
}

beforeEach(() => {
  input = new InputState();
  commands = [];
  uninstall = installKeyboardControls({ win: window, doc: document, input, onCommand: (c) => commands.push(c) });
});

afterEach(() => {
  uninstall();
  document.body.innerHTML = '';
});

describe('bảng phím', () => {
  it('KeyboardEvent.code → nút và lệnh (MASTER_SPEC Phần 18)', () => {
    expect(['KeyA', 'ArrowLeft'].map(buttonForCode)).toEqual([Buttons.LEFT, Buttons.LEFT]);
    expect(['KeyD', 'ArrowRight'].map(buttonForCode)).toEqual([Buttons.RIGHT, Buttons.RIGHT]);
    expect(['Space', 'KeyW', 'ArrowUp'].map(buttonForCode)).toEqual([Buttons.JUMP, Buttons.JUMP, Buttons.JUMP]);
    expect(['ShiftLeft', 'ShiftRight'].map(buttonForCode)).toEqual([Buttons.WALK, Buttons.WALK]);
    expect(['ArrowDown', 'KeyS', 'KeyJ'].map(buttonForCode)).toEqual([0, 0, 0]);
    expect(['KeyC', 'KeyM', 'KeyO', 'Enter', 'Escape', 'KeyA'].map(commandForCode)).toEqual([
      'toggle-character-info',
      'toggle-world-map',
      'toggle-settings',
      'chat',
      'close-window',
      null,
    ]);
  });

  it('preventDefault cho Space và 4 mũi tên, không khi có Ctrl/Meta/Alt', () => {
    const plain = { ctrlKey: false, metaKey: false, altKey: false };
    for (const code of ['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
      expect(shouldPreventDefault({ code, ...plain })).toBe(true);
    }
    expect(shouldPreventDefault({ code: 'KeyD', ...plain })).toBe(false);
    expect(shouldPreventDefault({ code: 'Space', ...plain, ctrlKey: true })).toBe(false);
  });

  it('isEditableTarget: input, textarea, select, contenteditable', () => {
    const editable = document.createElement('div');
    editable.setAttribute('contenteditable', 'true');
    for (const el of [
      document.createElement('input'),
      document.createElement('textarea'),
      document.createElement('select'),
      editable,
    ]) {
      expect(isEditableTarget(el)).toBe(true);
    }
    expect(isEditableTarget(document.createElement('button'))).toBe(false);
    expect(isEditableTarget(document.body)).toBe(false);
    expect(isEditableTarget(window)).toBe(false);
    expect(isEditableTarget(null)).toBe(false);
  });
});

describe('installKeyboardControls', () => {
  it('giữ nhiều phím cùng lúc, nhả từng phím', () => {
    key('keydown', 'KeyD');
    key('keydown', 'ShiftLeft');
    key('keydown', 'Space');
    expect(held()).toBe(Buttons.RIGHT | Buttons.WALK | Buttons.JUMP);
    key('keyup', 'Space');
    expect(held()).toBe(Buttons.RIGHT | Buttons.WALK);
    key('keydown', 'ArrowRight');
    key('keyup', 'KeyD');
    expect(held()).toBe(Buttons.RIGHT | Buttons.WALK);
    key('keyup', 'ArrowRight');
    key('keyup', 'ShiftLeft');
    expect(held()).toBe(0);
  });

  it('chạm nhanh Space trước bước kế tiếp vẫn nhảy (chốt A-230)', () => {
    key('keydown', 'Space');
    key('keyup', 'Space');
    expect(input.sample()).toBe(Buttons.JUMP);
    expect(input.sample()).toBe(0);
  });

  it('keydown trên ô nhập bị bỏ qua (không preventDefault); keyup luôn được xử lý', () => {
    const field = document.createElement('input');
    document.body.append(field);
    key('keydown', 'KeyD');
    expect(held()).toBe(Buttons.RIGHT);
    field.focus();
    const typed = key('keydown', 'Space', {}, field);
    expect(typed.defaultPrevented).toBe(false);
    expect(held()).toBe(Buttons.RIGHT);
    key('keyup', 'KeyD', {}, field);
    expect(held()).toBe(0);
    key('keydown', 'KeyC', {}, field);
    expect(commands).toEqual([]);
  });

  it('bỏ qua phím có Ctrl/Meta/Alt; keyup có modifier vẫn nhả', () => {
    const e = key('keydown', 'KeyD', { ctrlKey: true });
    key('keydown', 'KeyC', { metaKey: true });
    key('keydown', 'Space', { altKey: true });
    expect(e.defaultPrevented).toBe(false);
    expect(held()).toBe(0);
    expect(commands).toEqual([]);
    key('keydown', 'KeyA');
    key('keyup', 'KeyA', { ctrlKey: true });
    expect(held()).toBe(0);
  });

  it('lệnh: một lần mỗi lần bấm, e.repeat không phát lại; Space và mũi tên bị preventDefault', () => {
    key('keydown', 'KeyC');
    key('keydown', 'KeyC', { repeat: true });
    key('keyup', 'KeyC');
    key('keydown', 'KeyM');
    key('keydown', 'Escape');
    key('keydown', 'KeyO');
    key('keydown', 'Enter');
    expect(commands).toEqual(['toggle-character-info', 'toggle-world-map', 'close-window', 'toggle-settings', 'chat']);
    expect(key('keydown', 'Space').defaultPrevented).toBe(true);
    expect(key('keydown', 'ArrowDown').defaultPrevented).toBe(true);
    expect(key('keydown', 'KeyD').defaultPrevented).toBe(false);
  });

  it.each([
    ['blur', () => window.dispatchEvent(new Event('blur'))],
    ['pagehide', () => window.dispatchEvent(new Event('pagehide'))],
    [
      'visibilitychange (hidden)',
      () => {
        vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
        document.dispatchEvent(new Event('visibilitychange'));
      },
    ],
    ['ui:keyboard-capture bật (suppress)', () => input.suppress('window', true)],
  ])('nhả mọi phím khi %s', (_name, trigger) => {
    key('keydown', 'KeyD');
    key('keydown', 'ShiftRight');
    trigger();
    input.suppress('window', false);
    expect(held()).toBe(0);
    key('keydown', 'KeyA');
    expect(held()).toBe(Buttons.LEFT); // D không còn kẹt trong tập phím giữ
  });

  it('visibilitychange khi tab hiện lại không nhả', () => {
    key('keydown', 'KeyD');
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(held()).toBe(Buttons.RIGHT);
  });

  it('đang khoá (cửa sổ mở): D không di chuyển; đóng cửa sổ thì phím đang giữ hoạt động lại', () => {
    input.suppress('window', true);
    key('keydown', 'KeyD');
    expect(input.sample()).toBe(0);
    input.suppress('window', false);
    expect(held()).toBe(Buttons.RIGHT);
  });

  it('gỡ cài đặt: nhả phím, không nghe nữa', () => {
    key('keydown', 'KeyD');
    uninstall();
    expect(held()).toBe(0);
    key('keydown', 'KeyA');
    key('keydown', 'KeyC');
    expect(held()).toBe(0);
    expect(commands).toEqual([]);
    uninstall = () => undefined;
  });
});
