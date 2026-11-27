// Tick, vật lý, thế giới — giá trị theo PROTOCOL.md mục 4 (P1-07).
// Hằng số vật lý KHÔNG cấu hình bằng env vì client phải dùng y hệt (D-17).

export const TICK_RATE = 20; // Hz
export const TICK_MS = 50;
export const TICK_SEC = 0.05; // dt cố định ở cả client và server
export const TILE_SIZE = 32; // px; đơn vị thế giới = pixel
export const PLAYER_HITBOX_W = 20; // px; gốc = giữa đáy chân
export const PLAYER_HITBOX_H = 44;
export const GRAVITY = 1800; // px/s²
export const RUN_SPEED = 220; // px/s
export const WALK_SPEED = 110;
export const JUMP_VELOCITY = 620; // đỉnh nhảy 106.75 px ≈ 3.3 tile (tích phân hình thang, ARCHITECTURE.md mục 9.6)
export const MAX_FALL_SPEED = 900;
export const AIR_ACCEL = 1400; // px/s², điều khiển ngang trên không
export const COYOTE_TIME_MS = 100;
export const COYOTE_TICKS = 2;
export const JUMP_BUFFER_MS = 100;
export const JUMP_BUFFER_TICKS = 2;
export const MAP_READY_TIMEOUT_MS = 15_000;
export const PORTAL_COOLDOWN_MS = 1_000;
export const MAP_INSTANCE_CAPACITY = 50; // env
export const AUTOSAVE_INTERVAL_MS = 10_000; // env (D-02)

export const Buttons = { LEFT: 1, RIGHT: 2, JUMP: 4, WALK: 8, UP: 16, DOWN: 32, ATTACK: 64 } as const; // UP/DOWN/ATTACK dự trữ
export const BUTTONS_MAX = 127;
export const BUTTONS_PHASE1_MASK = Buttons.LEFT | Buttons.RIGHT | Buttons.JUMP | Buttons.WALK; // 15

export const AnimId = {
  IDLE: 0,
  WALK: 1,
  RUN: 2,
  JUMP: 3,
  FALL: 4,
  ATTACK: 5,
  SKILL: 6,
  HURT: 7,
  DIE: 8,
  REVIVE: 9,
} as const;
export type AnimId = (typeof AnimId)[keyof typeof AnimId]; // GĐ1 chỉ dùng 0..4, server suy ra bằng deriveAnim(state)

export const EntityFlags = { FACING_LEFT: 1, GROUNDED: 2, LINKDEAD: 4 } as const;
