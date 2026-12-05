// Thứ tự vẽ trong WorldScene (số nhỏ vẽ trước). Lớp `collision` của map không bao giờ được vẽ.
export const Depth = {
  SKY_FILL: -60,
  FAR: -50,
  NEAR: -40,
  TILES_BACKGROUND: -30,
  DECOR: -20,
  TILES_GROUND: -10,
  PORTAL_FX: 0,
  PLAYERS: 10,
  NAMEPLATES: 20,
  TILES_FOREGROUND: 30,
} as const;
