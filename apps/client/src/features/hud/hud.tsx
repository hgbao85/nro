// HUD của màn Game (P1-44, MASTER_SPEC Phần 17, C10.1): lớp React phủ trên canvas, chỉ bắt chạm ở các nút
// (`pointer-events: none` cho phần còn lại). Ẩn hoàn toàn tới khi có `player:stats` đầu tiên.
// - `hud-top-left`: tên + cấp, thanh HP/KI/EXP.
// - `hud-top-right`: mini-map, tên map + khu + ping, hàng nút: desktop là Nhân vật (C) / Bản đồ (M) / Cài đặt (O);
//   chế độ cảm ứng chỉ có nút toàn màn hình (khi trình duyệt hỗ trợ).
// - Chế độ cảm ứng: `btn-menu` + `touch-menu` ở góc dưới phải, ngay trên `btn-jump` (A-226).
// Chế độ cảm ứng nhận qua prop từ `app/` (features/ không import input/).
import { useHudStore } from '../../state/hooks';
import { FullscreenButton } from './fullscreen-button';
import { HudMenu } from './hud-menu';
import { MapLabel } from './map-label';
import { Minimap } from './minimap';
import { PlayerBadge } from './player-badge';
import { StatBars } from './stat-bars';
import { TouchMenu } from './touch-menu';
import './hud.css';

export interface HudProps {
  touchMode: boolean;
}

export function Hud({ touchMode }: HudProps) {
  const stats = useHudStore((s) => s.stats);
  if (stats === null) return null;
  return (
    <div className="dw-hud" data-testid="hud" data-touch-mode={touchMode ? 'true' : 'false'}>
      <section className="dw-hud-top-left" data-testid="hud-top-left">
        <PlayerBadge level={stats.level} />
        <StatBars stats={stats} />
      </section>
      <section className="dw-hud-top-right" data-testid="hud-top-right">
        <Minimap />
        <MapLabel />
        <div className="dw-hud-buttons">{touchMode ? <FullscreenButton /> : <HudMenu />}</div>
      </section>
      {touchMode && <TouchMenu />}
    </div>
  );
}
