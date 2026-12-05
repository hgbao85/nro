// Vị trí xuất phát của nhân vật mới: spawn `default` của map khởi đầu `dawn_village` (DATABASE.md mục 4.2, A-81).
// Toạ độ đọc từ file Tiled trong `@dw/shared/content/maps/` (cùng nguồn với MapModule), parse + validate cả bộ map
// bằng `createMapRegistry` nên map hỏng làm hỏng ngay lần nạp đầu (lúc khởi động CharacterModule hoặc seed bot).
// File map được đọc qua `readMapSources` của `modules/map/map-sources.ts` (M3).
import {
  createMapRegistry,
  DEFAULT_MAP_ID,
  DEFAULT_SPAWN_NAME,
  findSpawn,
  type MapId,
  type MapSource,
} from '@dw/shared';
import type { Facing } from '@prisma/client';
import { readMapSources } from '../map';

export interface StarterSpawn {
  mapId: MapId;
  x: number; // gốc vật lý: giữa đáy chân (MASTER_SPEC.md Phần 5.1)
  y: number;
  facing: Facing;
}

/** Parse + validate cả bộ map rồi lấy spawn `default` của DEFAULT_MAP_ID; lỗi → throw (không có giá trị dự phòng). */
export function loadStarterSpawn(sources: readonly MapSource[] = readMapSources()): StarterSpawn {
  const registry = createMapRegistry(sources);
  const spawn = findSpawn(registry.get(DEFAULT_MAP_ID), DEFAULT_SPAWN_NAME);
  if (spawn === undefined) throw new Error(`Map ${DEFAULT_MAP_ID} thiếu spawn "${DEFAULT_SPAWN_NAME}"`);
  return { mapId: DEFAULT_MAP_ID, x: spawn.x, y: spawn.y, facing: spawn.facing === 'left' ? 'LEFT' : 'RIGHT' };
}

let cached: StarterSpawn | undefined;

/** Nạp một lần mỗi tiến trình (file map không đổi khi server đang chạy). */
export function starterSpawn(): StarterSpawn {
  cached ??= loadStarterSpawn();
  return cached;
}
