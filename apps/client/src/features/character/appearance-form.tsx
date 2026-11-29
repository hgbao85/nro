// Chọn tộc + ngoại hình (MASTER_SPEC.md Phần 4.5, D-40): 3 tộc, giới tính "Nam"/"Nữ", 4 kiểu tóc, 4 màu tóc,
// 3 màu trang phục. Mã màu ô chọn lấy từ races.ts (nguồn chuẩn, D-41); nhãn từ vi.ts.
import type { Appearance, Gender, Race } from '@dw/shared';
import {
  GENDERS,
  HAIR_COLOR_COUNT,
  HAIR_STYLE_COUNT,
  OUTFIT_COLOR_COUNT,
  RACE_IDS,
  hairColorHex,
  outfitPalette,
} from '@dw/shared';
import { vi } from '../../i18n/vi';
import { ChoiceGroup, type ChoiceOption } from './choice-group';

const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i);

const raceOptions: readonly ChoiceOption<Race>[] = RACE_IDS.map((race) => ({
  value: race,
  label: vi.character.races[race].name,
  testId: `char-create-race-${race.toLowerCase()}`,
}));

const genderOptions: readonly ChoiceOption<Gender>[] = GENDERS.map((gender) => ({
  value: gender,
  label: vi.character.genders[gender],
  testId: `char-create-gender-${gender.toLowerCase()}`,
}));

function hairStyleOptions(race: Race): ChoiceOption<number>[] {
  return range(HAIR_STYLE_COUNT).map((i) => ({
    value: i,
    label: vi.character.hairStyles[race][i] ?? String(i + 1),
    testId: `char-create-hair-style-${i}`,
  }));
}

function hairColorOptions(race: Race): ChoiceOption<number>[] {
  return range(HAIR_COLOR_COUNT).map((i) => ({
    value: i,
    label: vi.character.hairColors[race][i] ?? String(i + 1),
    testId: `char-create-hair-color-${i}`,
    swatch: hairColorHex(race, i),
  }));
}

function outfitOptions(race: Race): ChoiceOption<number>[] {
  return range(OUTFIT_COLOR_COUNT).map((i) => {
    const { main, trim } = outfitPalette(race, i);
    return {
      value: i,
      label: vi.character.outfitColors[race][i] ?? String(i + 1),
      testId: `char-create-outfit-color-${i}`,
      swatch: `linear-gradient(90deg, ${main} 0 65%, ${trim} 65% 100%)`,
    };
  });
}

export interface AppearanceFormProps {
  race: Race;
  appearance: Appearance;
  onRaceChange: (race: Race) => void;
  onAppearanceChange: (appearance: Appearance) => void;
}

export function AppearanceForm({ race, appearance, onRaceChange, onAppearanceChange }: AppearanceFormProps) {
  // Đổi tộc hay giới tính giữ nguyên chỉ số kiểu tóc và màu đã chọn (A-124): mọi tộc có cùng số lựa chọn.
  const patch = (change: Partial<Appearance>) => onAppearanceChange({ ...appearance, ...change });
  return (
    <div className="dw-appearance">
      <ChoiceGroup legend={vi.character.race} options={raceOptions} value={race} onChange={onRaceChange} />
      <p className="dw-field-hint" data-testid="char-create-race-role">
        {vi.character.races[race].role}
      </p>
      <ChoiceGroup
        legend={vi.character.gender}
        options={genderOptions}
        value={appearance.gender}
        onChange={(gender) => patch({ gender })}
      />
      <ChoiceGroup
        legend={vi.character.hairStyle}
        options={hairStyleOptions(race)}
        value={appearance.hairStyle}
        onChange={(hairStyle) => patch({ hairStyle })}
        compact
      />
      <ChoiceGroup
        legend={vi.character.hairColor}
        options={hairColorOptions(race)}
        value={appearance.hairColor}
        onChange={(hairColor) => patch({ hairColor })}
        compact
      />
      <ChoiceGroup
        legend={vi.character.outfitColor}
        options={outfitOptions(race)}
        value={appearance.outfitColor}
        onChange={(outfitColor) => patch({ outfitColor })}
        compact
      />
    </div>
  );
}
