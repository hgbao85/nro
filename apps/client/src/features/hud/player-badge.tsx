// Tên + cấp nhân vật của mình ở góc trên trái (MASTER_SPEC Phần 17). Tên lấy từ `session:welcome.you`; cấp lấy từ
// `player:stats` (cùng nguồn với thanh EXP, `data-level`), nên hai chỗ không bao giờ lệch nhau.
import { format } from '../../i18n/format';
import { vi } from '../../i18n/vi';
import { useHudStore } from '../../state/hooks';

export function PlayerBadge({ level }: { level: number }) {
  const self = useHudStore((s) => s.self);
  const displayLabel = self?.name ?? '';
  return (
    <div className="dw-hud-badge">
      <span className="dw-hud-player" data-testid="hud-name" data-value={displayLabel}>
        {displayLabel}
      </span>
      <span className="dw-hud-level" data-testid="hud-level" data-value={String(level)}>
        {format(vi.hud.level, { level })}
      </span>
    </div>
  );
}
