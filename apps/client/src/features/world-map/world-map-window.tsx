// Cửa sổ Bản đồ thế giới (MASTER_SPEC Phần 17 "Bản đồ: 2 map, vị trí hiện tại", C10.4): sơ đồ tĩnh gồm đường nối SVG
// và một nút không bấm được cho mỗi map (`world-map-node`, nhãn `vi.maps`); map đang đứng có `aria-current="location"`
// và nhãn "Bạn đang ở đây" (`world-map-current`). Không có nút dịch chuyển (D-07: chuyển map chỉ qua portal).
// Chỉ render khi `hudStore.openWindow === 'world-map'`; Esc, nút đóng hoặc bấm nền thì đóng (ui/modal.tsx).
import { vi } from '../../i18n/vi';
import { useHudStore } from '../../state/hooks';
import { hudStore } from '../../state/hud-store';
import { Modal } from '../../ui/modal';
import { mapTitle } from '../hud/hud-format';
import { nodePercent, WORLD_MAP_NODES, WORLD_MAP_VIEW, worldMapSegments } from './world-map-layout';
import './world-map.css';

function closeWindow(): void {
  hudStore.getState().closeWindow();
}

function WorldMapDiagram({ currentMapId }: { currentMapId: string | null }) {
  return (
    <div className="dw-world-map">
      <svg
        className="dw-world-map-links"
        viewBox={`0 0 ${WORLD_MAP_VIEW.width} ${WORLD_MAP_VIEW.height}`}
        aria-hidden="true"
        focusable="false"
      >
        {worldMapSegments().map(({ key, from, to }) => (
          <line key={key} className="dw-world-map-link" x1={from.x} y1={from.y} x2={to.x} y2={to.y} />
        ))}
      </svg>
      <ul className="dw-world-map-nodes">
        {WORLD_MAP_NODES.map((node) => {
          const current = node.mapId === currentMapId;
          return (
            <li
              key={node.mapId}
              className="dw-world-map-node"
              data-testid="world-map-node"
              data-map-id={node.mapId}
              aria-current={current ? 'location' : undefined}
              style={nodePercent(node)}
            >
              <span className="dw-world-map-pin" aria-hidden="true" />
              <span className="dw-world-map-label">{mapTitle(node.mapId)}</span>
              {current && (
                <span className="dw-world-map-current" data-testid="world-map-current">
                  {vi.worldMap.youAreHere}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function WorldMapWindow() {
  const isOpen = useHudStore((s) => s.openWindow === 'world-map');
  const currentMapId = useHudStore((s) => s.map?.mapId ?? null);
  if (!isOpen) return null;
  return (
    <Modal title={vi.worldMap.title} testId="world-map-window" onClose={closeWindow}>
      <WorldMapDiagram currentMapId={currentMapId} />
    </Modal>
  );
}
