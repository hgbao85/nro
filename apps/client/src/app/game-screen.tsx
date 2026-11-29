// Màn Game tối thiểu của M2: giữ chỗ cho canvas Phaser mà M3 nạp bằng `import('../game')` (AR-22). Ở M2 chỉ hiện
// nhân vật đã chọn và một hành động thật (đổi nhân vật); không có nút của tính năng chưa có logic (D-07).
import { format } from '../i18n/format';
import { vi } from '../i18n/vi';
import { useCharacterStore } from '../state/hooks';
import { showScreen } from '../state/screen-store';
import { Button } from '../ui/button';
import { Panel } from '../ui/panel';

export function GameScreen() {
  const selectedId = useCharacterStore((s) => s.selectedId);
  const character = useCharacterStore((s) => s.characters.find((c) => c.id === selectedId) ?? null);
  return (
    <main className="dw-screen dw-screen-center dw-game-screen" data-testid="game-screen">
      <div className="dw-game-host" data-testid="game-host" />
      <Panel title={vi.game.title}>
        {character !== null && (
          <p data-testid="game-character">
            {format(vi.game.entering, {
              name: character.name,
              race: vi.character.races[character.race].name,
              level: character.level,
            })}
          </p>
        )}
        <Button variant="secondary" testId="game-back" onClick={() => showScreen('character-select')}>
          {vi.game.backToSelect}
        </Button>
      </Panel>
    </main>
  );
}
