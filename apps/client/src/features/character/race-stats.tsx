// Chỉ số khởi đầu cấp 1 của tộc đang chọn, đọc từ races.ts (MASTER_SPEC.md Phần 4.1). Chỉ để xem: server tự cấp
// chỉ số khi tạo, client không gửi chỉ số (D-15).
import type { Race } from '@dw/shared';
import { getRace } from '@dw/shared';
import { vi } from '../../i18n/vi';

const percent = (bp: number): string => `${(bp / 100).toLocaleString('vi-VN')}%`;

export function RaceStats({ race }: { race: Race }) {
  const s = getRace(race).baseStats;
  const rows: readonly [string, string][] = [
    [vi.character.stats.hp, String(s.hp)],
    [vi.character.stats.ki, String(s.ki)],
    [vi.character.stats.atk, String(s.atk)],
    [vi.character.stats.def, String(s.def)],
    [vi.character.stats.crit, percent(s.critBp)],
    [vi.character.stats.dodge, percent(s.dodgeBp)],
  ];
  return (
    <section className="dw-race-stats" data-testid="char-create-stats" aria-label={vi.character.baseStats}>
      <h3 className="dw-field-label">{vi.character.baseStats}</h3>
      <dl className="dw-stat-grid">
        {rows.map(([label, value]) => (
          <div key={label} className="dw-stat">
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
