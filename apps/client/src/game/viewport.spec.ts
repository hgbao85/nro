// Canvas theo viewport (ARCHITECTURE.md mục 6.4, 18): kích thước nội bộ = round(CSS × min(DPR, 2)), zoom 1/DPR.
import { describe, expect, it } from 'vitest';
import { applyViewport, canvasSizeFor, clampDpr } from './viewport';

const vp = (cssWidth: number, cssHeight: number, dpr: number) => ({
  cssWidth,
  cssHeight,
  dpr,
  landscape: cssWidth >= cssHeight,
});

describe('viewport', () => {
  it('DPR bị kẹp ở 2; giá trị không hợp lệ → 1', () => {
    expect(clampDpr(1)).toBe(1);
    expect(clampDpr(1.5)).toBe(1.5);
    expect(clampDpr(3)).toBe(2);
    expect(clampDpr(0)).toBe(1);
    expect(clampDpr(Number.NaN)).toBe(1);
    expect(clampDpr(-2)).toBe(1);
  });

  it('kích thước canvas = round(CSS × DPR)', () => {
    expect(canvasSizeFor(vp(1366, 768, 1))).toEqual({ width: 1366, height: 768 });
    expect(canvasSizeFor(vp(1920, 1080, 2))).toEqual({ width: 3840, height: 2160 });
    expect(canvasSizeFor(vp(740, 360, 3))).toEqual({ width: 1480, height: 720 });
    expect(canvasSizeFor(vp(741, 361, 1.25))).toEqual({ width: 926, height: 451 });
    expect(canvasSizeFor(vp(0, 0, 1))).toEqual({ width: 1, height: 1 });
  });

  it('applyViewport: resize ScaleManager rồi đặt zoom 1/DPR', () => {
    const calls: string[] = [];
    const game = {
      scale: {
        resize: (w: number, h: number) => calls.push(`resize ${w}x${h}`),
        setZoom: (z: number) => calls.push(`zoom ${z}`),
      },
    };
    applyViewport(game, vp(740, 360, 2));
    applyViewport(game, vp(1366, 768, 1));
    expect(calls).toEqual(['resize 1480x720', 'zoom 0.5', 'resize 1366x768', 'zoom 1']);
  });
});
