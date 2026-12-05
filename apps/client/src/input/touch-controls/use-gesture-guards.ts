// Không để trình duyệt chiếm thao tác trong màn Game (MASTER_SPEC Phần 18, C9.3). Trong lúc gắn:
// - gốc màn Game có `touch-action: none` (không pan, pinch-zoom, double-tap zoom);
// - `<html>` và `<body>` có `overscroll-behavior: none`, `overflow: hidden`, `user-select: none`,
//   `-webkit-touch-callout: none` (không kéo trang, không chọn chữ, không menu giữ lâu của iOS);
// - chặn mặc định của `gesturestart` (Safari), `dblclick`, `contextmenu` và `touchmove` nhiều ngón (listener không
//   passive). Gỡ ra thì trả lại đúng giá trị inline cũ.
import { useEffect, type RefObject } from 'react';

type StyleList = ReadonlyArray<readonly [property: string, value: string]>;

const ROOT_STYLES: StyleList = [['touch-action', 'none']];
const PAGE_STYLES: StyleList = [
  ['overscroll-behavior', 'none'],
  ['overflow', 'hidden'],
  ['user-select', 'none'],
  ['-webkit-user-select', 'none'],
  ['-webkit-touch-callout', 'none'],
];

function applyStyles(el: HTMLElement, styles: StyleList): () => void {
  const saved = styles.map(
    ([property]) => [property, el.style.getPropertyValue(property), el.style.getPropertyPriority(property)] as const,
  );
  for (const [property, value] of styles) el.style.setProperty(property, value);
  return () => {
    for (const [property, value, priority] of saved) {
      if (value === '') el.style.removeProperty(property);
      else el.style.setProperty(property, value, priority);
    }
  };
}

function preventDefault(e: Event): void {
  e.preventDefault();
}

function preventMultiTouch(e: TouchEvent): void {
  if (e.touches.length > 1) e.preventDefault();
}

const LISTENER_OPTIONS: AddEventListenerOptions = { capture: true, passive: false };
const BLOCKED_EVENTS = ['gesturestart', 'dblclick', 'contextmenu'] as const;

export function useGestureGuards(root: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const el = root.current;
    if (el === null) return undefined;
    const doc = el.ownerDocument;
    const restores = [
      applyStyles(el, ROOT_STYLES),
      applyStyles(doc.documentElement, PAGE_STYLES),
      applyStyles(doc.body, PAGE_STYLES),
    ];
    for (const type of BLOCKED_EVENTS) doc.addEventListener(type, preventDefault, LISTENER_OPTIONS);
    doc.addEventListener('touchmove', preventMultiTouch, LISTENER_OPTIONS);
    return () => {
      for (const type of BLOCKED_EVENTS) doc.removeEventListener(type, preventDefault, LISTENER_OPTIONS);
      doc.removeEventListener('touchmove', preventMultiTouch, LISTENER_OPTIONS);
      for (const restore of restores) restore();
    };
  }, [root]);
}
