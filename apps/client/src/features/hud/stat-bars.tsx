// Thanh HP/KI/EXP ở góc trên trái (C10.2, NT1-33, D-37): chỉ hiển thị đúng dữ liệu của `player:stats` mới nhất.
// `data-value`/`data-max` (EXP thêm `data-level`, `data-ratio`) để E2E so khớp tuyệt đối với payload.
import type { PlayerStatsPayload } from '@dw/shared';
import { vi } from '../../i18n/vi';
import { barRatio, expBarView, ratioAttr, ratioWidth } from './hud-format';

interface VitalBarProps {
  testId: string;
  label: string;
  tone: 'hp' | 'ki';
  value: number;
  max: number;
}

function VitalBar({ testId, label, tone, value, max }: VitalBarProps) {
  const text = `${label} ${value}/${max}`;
  return (
    <div
      className={`dw-hud-bar dw-hud-bar-${tone}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuenow={value}
      aria-valuemax={max}
      aria-valuetext={text}
      data-testid={testId}
      data-value={String(value)}
      data-max={String(max)}
    >
      <span className="dw-hud-bar-fill" style={{ width: ratioWidth(barRatio(value, max)) }} />
      <span className="dw-hud-bar-text">{text}</span>
    </div>
  );
}

function ExpBar({ stats }: { stats: PlayerStatsPayload }) {
  const { ratio, percent } = expBarView(stats);
  const text = `${vi.hud.exp} ${percent}%`;
  return (
    <div
      className="dw-hud-bar dw-hud-bar-exp"
      role="progressbar"
      aria-label={vi.hud.exp}
      aria-valuemin={0}
      aria-valuenow={Math.round(ratio * 1000) / 10}
      aria-valuemax={100}
      aria-valuetext={text}
      data-testid="hud-exp-bar"
      data-value={stats.exp}
      data-max={stats.expToNext}
      data-level={String(stats.level)}
      data-ratio={ratioAttr(ratio)}
    >
      <span className="dw-hud-bar-fill" style={{ width: ratioWidth(ratio) }} />
      <span className="dw-hud-bar-text">{text}</span>
    </div>
  );
}

export function StatBars({ stats }: { stats: PlayerStatsPayload }) {
  return (
    <div className="dw-hud-bars">
      <VitalBar testId="hud-hp-bar" label={vi.hud.hp} tone="hp" value={stats.hp} max={stats.hpMax} />
      <VitalBar testId="hud-ki-bar" label={vi.hud.ki} tone="ki" value={stats.ki} max={stats.kiMax} />
      <ExpBar stats={stats} />
    </div>
  );
}
