// Dòng tên map + khu + ping ở góc trên phải (C10.2, A-221, A-229). Tên map lấy từ `vi.maps` theo `mapId` của
// `map:enter`, số khu tách từ `instanceId` (hud-store); ping là trung vị RTT do clock-sync tính, "— ms" trước pong đầu.
import { format } from '../../i18n/format';
import { vi } from '../../i18n/vi';
import { useHudStore } from '../../state/hooks';
import { mapTitle, pingView } from './hud-format';

export function MapLabel() {
  const map = useHudStore((s) => s.map);
  const pingMs = useHudStore((s) => s.pingMs);
  const ping = pingView(pingMs);
  return (
    <div className="dw-hud-map-row">
      {map !== null && (
        <>
          <span className="dw-hud-map-title" data-testid="hud-map-name" data-map-id={map.mapId}>
            {mapTitle(map.mapId)}
          </span>
          <span className="dw-hud-instance" data-testid="hud-instance" data-value={String(map.instanceNo)}>
            {format(vi.hud.instance, { n: map.instanceNo })}
          </span>
        </>
      )}
      <span className="dw-hud-ping" data-testid="hud-ping" data-value={ping.value}>
        {ping.text}
      </span>
    </div>
  );
}
