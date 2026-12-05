// Mini-map ở góc trên phải (C10.3, NT1-21): chỉ nhận dữ liệu từ bridge `minimap:update` (≤ 4 Hz), không đọc snapshot.
// Đúng một điểm của mình, một điểm cho mỗi người chơi khác trong AOI, một điểm cho mỗi portal; vị trí theo phần trăm
// kích thước map, mỗi điểm mang toạ độ thế giới đã làm tròn (`data-world-x`, `data-world-y`) để E2E đếm và so.
import { useEffect, useState } from 'react';
import { gameEvents, type MinimapUpdate, type Vec2 } from '../../game/bridge/game-events';
import { vi } from '../../i18n/vi';
import { MINIMAP_WIDTH_PX, minimapHeight, minimapPercent } from './hud-format';

type DotKind = 'self' | 'player' | 'portal';

interface DotProps {
  kind: DotKind;
  point: Vec2;
  mapWidth: number;
  mapHeight: number;
}

function Dot({ kind, point, mapWidth, mapHeight }: DotProps) {
  return (
    <span
      className={`dw-minimap-dot dw-minimap-${kind}`}
      data-testid={`hud-minimap-${kind}`}
      data-world-x={String(Math.round(point.x))}
      data-world-y={String(Math.round(point.y))}
      style={{ left: minimapPercent(point.x, mapWidth), top: minimapPercent(point.y, mapHeight) }}
    />
  );
}

export function Minimap() {
  const [data, setData] = useState<MinimapUpdate | null>(null);

  useEffect(() => gameEvents.on('minimap:update', setData), []);

  if (data === null) return null;
  const { mapWidth, mapHeight } = data;
  return (
    <div
      className="dw-minimap"
      role="img"
      aria-label={vi.hud.minimap}
      data-testid="hud-minimap"
      data-map-width={String(mapWidth)}
      data-map-height={String(mapHeight)}
      style={{ width: MINIMAP_WIDTH_PX, height: minimapHeight(mapWidth, mapHeight) }}
    >
      {data.portals.map((p, i) => (
        <Dot key={`portal-${i}`} kind="portal" point={p} mapWidth={mapWidth} mapHeight={mapHeight} />
      ))}
      {data.others.map((p, i) => (
        <Dot key={`player-${i}`} kind="player" point={p} mapWidth={mapWidth} mapHeight={mapHeight} />
      ))}
      <Dot kind="self" point={data.self} mapWidth={mapWidth} mapHeight={mapHeight} />
    </div>
  );
}
