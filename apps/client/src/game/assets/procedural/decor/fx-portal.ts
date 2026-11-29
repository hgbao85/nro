// `fx_portal`: 6 frame 32×48 pixel art xếp một hàng (cách 2 px), xoáy sáng ngọc lam và trắng, 10 FPS lặp,
// bán trong suốt, vẽ bằng blend ADD (ASSETS.md mục 4.10). Góc xoáy tính bằng "góc kim cương" (chỉ phép chia),
// không dùng lượng giác để giữ tất định.
import { FX_PORTAL_KEY } from '../../texture-keys';
import { frameGridRect, gridSpan, type AnimSpec, type FrameRect, type GeneratedTexture } from '../generated-texture';
import { createImage, setPixel, type PixelImage } from '../pixel-image';
import { PORTAL_ARM, PORTAL_BODY, PORTAL_CORE, PORTAL_GLOW, PORTAL_RIM, PORTAL_SPARK } from './decor-palettes';

export const PORTAL_FRAME_WIDTH = 32;
export const PORTAL_FRAME_HEIGHT = 48;
export const PORTAL_FRAME_COUNT = 6;
export const PORTAL_FPS = 10;
export const PORTAL_FRAME_GAP = 2;
export const PORTAL_STATE = 'spin';

const RX = 13;
const RY = 21;
const CY = 26;

/** Góc giả 0..4 theo một vòng (đơn điệu theo góc thật). */
export function diamondAngle(x: number, y: number): number {
  if (x === 0 && y === 0) return 0;
  if (y >= 0) return x >= 0 ? y / (x + y) : 1 - x / (-x + y);
  return x < 0 ? 2 - y / (-x - y) : 3 + x / (x - y);
}

function paintFrame(img: PixelImage, ox: number, frame: number): void {
  const phase = frame / PORTAL_FRAME_COUNT;
  for (let y = 0; y < PORTAL_FRAME_HEIGHT; y++) {
    for (let x = 0; x < PORTAL_FRAME_WIDTH; x++) {
      const nx = (x + 0.5 - PORTAL_FRAME_WIDTH / 2) / RX;
      const ny = (y + 0.5 - CY) / RY;
      const d2 = nx * nx + ny * ny;
      if (d2 > 1) continue;
      const r = Math.sqrt(d2);
      const a = diamondAngle(nx, ny) / 4;
      const v = (((a * 2 + r * 1.5 - phase) % 1) + 1) % 1; // hai nhánh xoáy quay theo frame
      let c = PORTAL_BODY;
      if (r < 0.22) c = PORTAL_CORE;
      else if (r >= 0.86) c = PORTAL_RIM;
      else if (v < 0.18) c = PORTAL_ARM;
      else if (v < 0.42) c = PORTAL_GLOW;
      setPixel(img, ox + x, y, c);
    }
  }
  // tia sáng nhỏ chạy quanh vành, vị trí đổi theo frame
  const sparks: readonly (readonly [number, number])[] = [
    [4, 14],
    [27, 20],
    [6, 38],
    [25, 40],
    [16, 6],
    [16, 46],
  ];
  sparks.forEach(([sx, sy], i) => {
    if ((i + frame) % 3 === 0) setPixel(img, ox + sx, sy, PORTAL_SPARK);
  });
}

export function portalFrameName(index: number): string {
  return `${PORTAL_STATE}_${index}`;
}

export function renderPortalSheet(): GeneratedTexture {
  const width = gridSpan(PORTAL_FRAME_COUNT, PORTAL_FRAME_WIDTH, PORTAL_FRAME_GAP);
  const image = createImage(width, PORTAL_FRAME_HEIGHT);
  const frames: FrameRect[] = [];
  for (let i = 0; i < PORTAL_FRAME_COUNT; i++) {
    const rect = frameGridRect(portalFrameName(i), i, 0, PORTAL_FRAME_WIDTH, PORTAL_FRAME_HEIGHT, PORTAL_FRAME_GAP);
    paintFrame(image, rect.x, i);
    frames.push(rect);
  }
  const anim: AnimSpec = {
    key: `${FX_PORTAL_KEY}_${PORTAL_STATE}`,
    frames: frames.map((f) => f.name),
    frameRate: PORTAL_FPS,
    repeat: -1,
  };
  return { image, frames, anims: [anim] };
}
