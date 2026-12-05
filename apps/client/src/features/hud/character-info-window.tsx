// Cửa sổ Thông tin nhân vật (MASTER_SPEC Phần 6.3, D-34, A-93): chỉ đọc, không có nút thao tác nào ngoài Đóng (D-07).
// Tên/tộc từ `session:welcome.you`; cấp, HP, KI, EXP, Sức mạnh, Tiềm năng, Vàng từ `player:stats` (BigInt dạng chuỗi,
// GĐ1 vàng luôn "0"); ATK/DEF/CRIT/DODGE gốc của tộc từ `deriveStats(race)` (GĐ1 chưa có trang bị). Mỗi dòng
// `character-info-*` mang `data-value` là giá trị gốc (chưa định dạng) để E2E so tuyệt đối. Chỉ render khi
// `hudStore.openWindow === 'character-info'`; Esc, nút đóng hoặc bấm nền thì đóng (ui/modal.tsx, trả focus).
import { deriveStats, type PlayerStatsPayload } from '@dw/shared';
import { vi } from '../../i18n/vi';
import { useHudStore } from '../../state/hooks';
import { hudStore, type HudSelf } from '../../state/hud-store';
import { Modal } from '../../ui/modal';
import { bpPercent, groupDigits } from './hud-format';
import './hud.css';

const MISSING = '—';

/** Các dòng theo thứ tự hiển thị; testid `character-info-{field}` (A-235). */
const FIELDS = [
  'name',
  'race',
  'level',
  'hp',
  'ki',
  'exp',
  'power',
  'potential',
  'gold',
  'atk',
  'def',
  'crit',
  'dodge',
] as const;

export type CharacterInfoField = (typeof FIELDS)[number];

export interface CharacterInfoRow {
  readonly field: CharacterInfoField;
  readonly label: string;
  /** Giá trị gốc cho `data-value`; rỗng khi chưa có dữ liệu. */
  readonly value: string;
  readonly display: string;
}

const LABEL: Readonly<Record<CharacterInfoField, string>> = {
  name: vi.characterInfo.name,
  race: vi.characterInfo.race,
  level: vi.characterInfo.level,
  hp: vi.character.stats.hp,
  ki: vi.character.stats.ki,
  exp: vi.characterInfo.exp,
  power: vi.characterInfo.power,
  potential: vi.characterInfo.potential,
  gold: vi.characterInfo.gold,
  atk: vi.character.stats.atk,
  def: vi.character.stats.def,
  crit: vi.character.stats.crit,
  dodge: vi.character.stats.dodge,
};

type RowValue = readonly [value: string, display: string];

function rowValues(
  self: HudSelf | null,
  stats: PlayerStatsPayload | null,
): Record<CharacterInfoField, RowValue | null> {
  const base = self === null ? null : deriveStats(self.race);
  const big = (v: string): RowValue => [v, groupDigits(v)];
  return {
    name: self === null ? null : [self.name, self.name],
    race: self === null ? null : [self.race, vi.character.races[self.race].name],
    level: stats === null ? null : [String(stats.level), String(stats.level)],
    hp: stats === null ? null : [String(stats.hp), `${stats.hp}/${stats.hpMax}`],
    ki: stats === null ? null : [String(stats.ki), `${stats.ki}/${stats.kiMax}`],
    exp: stats === null ? null : [stats.exp, `${groupDigits(stats.exp)}/${groupDigits(stats.expToNext)}`],
    power: stats === null ? null : big(stats.power),
    potential: stats === null ? null : big(stats.potential),
    gold: stats === null ? null : big(stats.gold),
    atk: base === null ? null : [String(base.atk), String(base.atk)],
    def: base === null ? null : [String(base.def), String(base.def)],
    crit: base === null ? null : [String(base.critBp), bpPercent(base.critBp)],
    dodge: base === null ? null : [String(base.dodgeBp), bpPercent(base.dodgeBp)],
  };
}

/** Các dòng của cửa sổ theo thứ tự hiển thị (thuần, dùng trong test). */
export function characterInfoRows(self: HudSelf | null, stats: PlayerStatsPayload | null): CharacterInfoRow[] {
  const values = rowValues(self, stats);
  return FIELDS.map((field) => {
    const v = values[field];
    return { field, label: LABEL[field], value: v?.[0] ?? '', display: v?.[1] ?? MISSING };
  });
}

function closeWindow(): void {
  hudStore.getState().closeWindow();
}

export function CharacterInfoWindow() {
  const isOpen = useHudStore((s) => s.openWindow === 'character-info');
  const self = useHudStore((s) => s.self);
  const stats = useHudStore((s) => s.stats);
  if (!isOpen) return null;
  return (
    <Modal title={vi.characterInfo.title} testId="character-info-window" onClose={closeWindow}>
      <dl className="dw-info-grid">
        {characterInfoRows(self, stats).map((row) => (
          <div
            key={row.field}
            className="dw-info-row"
            data-testid={`character-info-${row.field}`}
            data-value={row.value}
          >
            <dt>{row.label}</dt>
            <dd>{row.display}</dd>
          </div>
        ))}
      </dl>
    </Modal>
  );
}
