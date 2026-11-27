// Hộp bao song song trục (AABB) theo pixel thế giới, trục Y hướng xuống.
// Cạnh trái/trên thuộc hộp, cạnh phải/dưới không thuộc (nửa mở), nên hai hộp chỉ chạm cạnh thì không chồng nhau.

import { PLAYER_HITBOX_H, PLAYER_HITBOX_W } from '../constants';

export interface Aabb {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

const HALF_W = PLAYER_HITBOX_W / 2;

/** Hitbox người chơi 20×44 px, gốc (x, y) ở giữa đáy chân (PROTOCOL.md mục 4). */
export function playerAabb(x: number, y: number): Aabb {
  return { left: x - HALF_W, top: y - PLAYER_HITBOX_H, right: x + HALF_W, bottom: y };
}

/** Hộp từ hình chữ nhật kiểu Tiled: (x, y) là góc trên trái. Dùng cho portal, zone. */
export function aabbFromRect(x: number, y: number, width: number, height: number): Aabb {
  return { left: x, top: y, right: x + width, bottom: y + height };
}

/** Chồng nhau thật sự (diện tích giao > 0); chỉ chạm cạnh thì false. */
export function aabbOverlaps(a: Aabb, b: Aabb): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}
