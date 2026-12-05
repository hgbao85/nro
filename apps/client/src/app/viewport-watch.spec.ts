// @vitest-environment jsdom
// ARCHITECTURE.md mục 6.4, 18; A-228: khung đổi trong lúc Phaser khởi động (trước khi gắn watchViewport) vẫn được báo
// ở khung hình kế tiếp, vì watchViewport so với khung đã dùng để dựng game chứ không với khung lúc gắn.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ViewportSize } from '../game/game-types';
import { readViewport, watchViewport } from './viewport-watch';

function sized(width: number, height: number): HTMLDivElement {
  const el = document.createElement('div');
  Object.defineProperty(el, 'clientWidth', { configurable: true, get: () => width });
  Object.defineProperty(el, 'clientHeight', { configurable: true, get: () => height });
  document.body.append(el);
  return el;
}

function resize(el: HTMLElement, width: number, height: number): void {
  Object.defineProperty(el, 'clientWidth', { configurable: true, get: () => width });
  Object.defineProperty(el, 'clientHeight', { configurable: true, get: () => height });
}

describe('watchViewport', () => {
  let frames: FrameRequestCallback[];

  beforeEach(() => {
    frames = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      frames.push(cb);
      return frames.length;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  const flush = (): void => {
    for (const cb of frames.splice(0)) cb(performance.now());
  };

  it('xoay máy trong lúc khởi động: khung dựng game dọc, lúc gắn đã ngang → báo khung ngang ở khung hình kế tiếp', () => {
    const el = sized(375, 812);
    const boot = readViewport(el);
    expect(boot.landscape).toBe(false);
    resize(el, 812, 375); // xoay trong lúc Phaser khởi động
    const emit = vi.fn<(v: ViewportSize) => void>();
    const off = watchViewport(el, emit, boot);
    expect(emit).not.toHaveBeenCalled();
    flush();
    expect(emit).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ cssWidth: 812, cssHeight: 375, landscape: true }),
    );
    flush();
    expect(emit).toHaveBeenCalledTimes(1);
    off();
  });

  it('khung không đổi từ lúc dựng game → không báo; đổi sau đó → báo một lần', () => {
    const el = sized(1280, 720);
    const emit = vi.fn<(v: ViewportSize) => void>();
    const off = watchViewport(el, emit, readViewport(el));
    flush();
    expect(emit).not.toHaveBeenCalled();
    resize(el, 1024, 600);
    window.dispatchEvent(new Event('resize'));
    window.dispatchEvent(new Event('resize'));
    flush();
    expect(emit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ cssWidth: 1024, cssHeight: 600 }));
    off();
  });

  it('không truyền khung ban đầu → so với khung lúc gắn', () => {
    const el = sized(800, 400);
    const emit = vi.fn<(v: ViewportSize) => void>();
    const off = watchViewport(el, emit);
    flush();
    expect(emit).not.toHaveBeenCalled();
    off();
  });
});
