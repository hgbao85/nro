// Hình hộp CSS px của phần tử (bố cục HUD, nút cảm ứng, khung chat; NT1-18, MOB-11, A-226, A-309).
import { expect, type Locator } from '@playwright/test';

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const MIN_TOUCH_PX = 48;

export async function boxOf(locator: Locator, what: string): Promise<Box> {
  const box = await locator.boundingBox();
  if (box === null) throw new Error(`${what} không hiển thị`);
  return box;
}

export function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

export function center(b: Box): { x: number; y: number } {
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

function inside(p: { x: number; y: number }, b: Box, margin: number): boolean {
  return p.x >= b.x - margin && p.x <= b.x + b.width + margin && p.y >= b.y - margin && p.y <= b.y + b.height + margin;
}

/** Điểm đầu tiên trong `zone` (lưới 5×4, ưu tiên phía dưới) không nằm trong hộp nào của `avoid` (cách ≥ `margin`). */
export function pointOutside(zone: Box, avoid: readonly Box[], margin = 12): { x: number; y: number } {
  for (let row = 3; row >= 0; row -= 1) {
    for (let col = 0; col < 5; col += 1) {
      const p = { x: zone.x + (zone.width * (col + 0.5)) / 5, y: zone.y + (zone.height * (row + 0.5)) / 4 };
      if (!avoid.some((b) => inside(p, b, margin))) return p;
    }
  }
  throw new Error('Không có điểm nào trong vùng joystick nằm ngoài các phần tử cần tránh');
}

export async function expectMinSize(locator: Locator, what: string): Promise<void> {
  const box = await boxOf(locator, what);
  expect(box.width, `${what} rộng`).toBeGreaterThanOrEqual(MIN_TOUCH_PX);
  expect(box.height, `${what} cao`).toBeGreaterThanOrEqual(MIN_TOUCH_PX);
}
