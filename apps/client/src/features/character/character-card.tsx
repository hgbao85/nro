// Một dòng trong danh sách nhân vật: chọn bằng radio (bấm cả thẻ), preview nhỏ, tên, tộc, cấp, nút xoá.
import type { CharacterSummary } from '@dw/shared';
import { format } from '../../i18n/format';
import { vi } from '../../i18n/vi';
import { Button } from '../../ui/button';
import { CharacterPreview } from './character-preview';

export interface CharacterCardProps {
  character: CharacterSummary;
  selected: boolean;
  onSelect: () => void;
  onDelete: () => void;
}

export function CharacterCard({ character, selected, onSelect, onDelete }: CharacterCardProps) {
  const raceName = vi.character.races[character.race].name;
  return (
    <li
      className={`dw-char-card${selected ? ' is-selected' : ''}`}
      data-testid="char-list-item"
      data-character-id={character.id}
      data-selected={selected}
    >
      <label className="dw-char-card-main">
        <input
          type="radio"
          name="character"
          className="dw-visually-hidden"
          checked={selected}
          onChange={onSelect}
          data-testid="char-list-select"
        />
        <CharacterPreview
          race={character.race}
          appearance={character.appearance}
          scale={2}
          testId="char-list-preview"
          label={`${character.name}, ${raceName}`}
          animate={selected}
        />
        <span className="dw-char-card-text">
          <span className="dw-char-card-title" data-testid="char-list-name">
            {character.name}
          </span>
          <span className="dw-field-hint">
            {raceName} · {format(vi.character.level, { level: character.level })}
          </span>
        </span>
      </label>
      <Button variant="secondary" className="dw-char-card-delete" testId="char-delete" onClick={onDelete}>
        {vi.character.delete}
      </Button>
    </li>
  );
}
