// Phát `minimap:update` tối đa 4 lần/giây (ARCHITECTURE.md mục 6.4 bước 5, NT1-21). Hàm dựng payload chỉ được gọi
// khi tới hạn, nên frame không tới hạn không tạo object nào.
// Payload: đúng một điểm của mình, một điểm cho mỗi entity khác trong store (= người chơi trong AOI, kể cả LINKDEAD),
// một điểm cho mỗi portal (giữa cạnh dưới hình chữ nhật portal).
import type { MapRect } from '@dw/shared';
import type { MinimapUpdate, Vec2 } from '../bridge/game-events';

export const MINIMAP_UPDATE_MS = 250;

export class MinimapEmitter {
  private lastEmitMs: number | null = null;

  constructor(
    private readonly emit: (p: MinimapUpdate) => void,
    private readonly intervalMs: number = MINIMAP_UPDATE_MS,
  ) {}

  /** Gọi mỗi frame; tới hạn (≥ intervalMs kể từ lần phát trước, hoặc lần đầu) thì dựng payload và phát. */
  tick(nowMs: number, build: () => MinimapUpdate): void {
    if (this.lastEmitMs !== null && nowMs - this.lastEmitMs < this.intervalMs) return;
    this.lastEmitMs = nowMs;
    this.emit(build());
  }

  /** Đổi map: lần `tick` kế tiếp phát ngay. */
  reset(): void {
    this.lastEmitMs = null;
  }
}

/** Điểm của portal trên mini-map: giữa cạnh dưới. */
export function portalMinimapPoint(portal: MapRect): Vec2 {
  return { x: portal.x + portal.width / 2, y: portal.y + portal.height };
}

/** Dựng payload `minimap:update` (dùng trong `build` của `MinimapEmitter.tick`). */
export function buildMinimapUpdate(input: {
  self: Readonly<Vec2>;
  others: Iterable<Readonly<Vec2>>;
  portals: readonly MapRect[];
  mapWidth: number;
  mapHeight: number;
}): MinimapUpdate {
  const others: Vec2[] = [];
  for (const o of input.others) others.push({ x: o.x, y: o.y });
  return {
    self: { x: input.self.x, y: input.self.y },
    others,
    portals: input.portals.map(portalMinimapPoint),
    mapWidth: input.mapWidth,
    mapHeight: input.mapHeight,
  };
}
