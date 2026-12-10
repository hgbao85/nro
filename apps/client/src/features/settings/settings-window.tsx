// Cửa sổ Cài đặt (P1-46, MASTER_SPEC Phần 17 "Cài đặt", D-45, A-310): mở bằng phím O, nút `hud-btn-settings` hoặc mục
// cùng id trong `touch-menu`. Mọi phần tử đều có tác dụng thật (D-07, NT1-34):
// - âm lượng nhạc và âm lượng hiệu ứng (hai kênh riêng, đổi ngay khi kéo, lưu localStorage); nhả thanh hiệu ứng thì
//   phát một tiếng bấm để nghe thử;
// - hiện tên và cấp trên đầu nhân vật (mình và người khác);
// - chế độ điều khiển Tự động / Máy tính / Cảm ứng;
// - "Về chọn nhân vật" và "Đăng xuất": cả hai đóng socket trước nên server lưu và gỡ nhân vật ngay (D-26).
// Đăng xuất lỗi: giữ cửa sổ, hiện `settings-error`, nút Đăng xuất là nút thử lại. Socket đã đóng từ lúc bấm, nên nếu
// người chơi đóng cửa sổ (Esc, nền, X) sau khi đã bấm Đăng xuất mà kết nối đang `closed`, cửa sổ bật khung
// `game-error` "Đã ngắt kết nối" trước khi đóng để người chơi không bị bỏ lại trước thế giới đứng yên không nút nào.
// Ở màn Game, phím Esc/O/C/M tới app/key-commands.ts trước và bật khung lỗi khi socket `closed` kể cả chưa bấm Đăng
// xuất (A-348); quy tắc ở đây là của nút X, nền và lối gỡ cửa sổ (A-340).
// app/ truyền hai lối thoát qua prop (features/ không import app/); Esc, nền, X và focus do ui/modal.tsx lo.
import { useEffect, useRef, useState } from 'react';
import { gameEvents } from '../../game/bridge/game-events';
import { vi } from '../../i18n/vi';
import { useHudStore, useSettingsStore } from '../../state/hooks';
import { hudStore } from '../../state/hud-store';
import { settingsStore } from '../../state/settings-store';
import { Button } from '../../ui/button';
import { Checkbox } from '../../ui/checkbox';
import { describeError } from '../../ui/error-text';
import { FormMessage } from '../../ui/form-message';
import { Modal } from '../../ui/modal';
import { useSubmitGuard } from '../../ui/use-submit-guard';
import { ControlModeGroup } from './control-mode-group';
import { VolumeSlider } from './volume-slider';
import './settings.css';

export interface SettingsWindowProps {
  onToCharacterSelect: () => void;
  onLogout: () => Promise<void>;
}

const settings = () => settingsStore.getState();

function previewSfx(): void {
  gameEvents.emit('ui:sfx', { key: 'sfx_ui_click' });
}

function SettingsControls() {
  const musicVolume = useSettingsStore((s) => s.musicVolume);
  const sfxVolume = useSettingsStore((s) => s.sfxVolume);
  const showNames = useSettingsStore((s) => s.showNames);
  const controlMode = useSettingsStore((s) => s.controlMode);
  return (
    <div className="dw-settings">
      <VolumeSlider
        label={vi.settings.musicVolume}
        testId="settings-music-volume"
        volume={musicVolume}
        onVolume={(v) => settings().setMusicVolume(v)}
      />
      <VolumeSlider
        label={vi.settings.sfxVolume}
        testId="settings-sfx-volume"
        volume={sfxVolume}
        onVolume={(v) => settings().setSfxVolume(v)}
        onRelease={previewSfx}
      />
      <Checkbox
        label={vi.settings.showNames}
        testId="settings-show-names"
        checked={showNames}
        onChange={(checked) => settings().setShowNames(checked)}
      />
      <ControlModeGroup value={controlMode} onChange={(mode) => settings().setControlMode(mode)} />
    </div>
  );
}

/** Đã bấm Đăng xuất, socket đã đóng hẳn và chưa có khung lỗi nào → bật `game-error` loại `closed` (A-340). */
function flagClosedAfterLogout(logoutTried: { readonly current: boolean }): void {
  const hud = hudStore.getState();
  if (logoutTried.current && hud.connection === 'closed' && hud.fatal === null) hud.setFatal({ kind: 'closed' });
}

function SettingsDialog({ onToCharacterSelect, onLogout }: SettingsWindowProps) {
  const { pending, run } = useSubmitGuard();
  const [error, setError] = useState<string | null>(null);
  const logoutTried = useRef(false);

  const dismiss = () => {
    flagClosedAfterLogout(logoutTried);
    hudStore.getState().closeWindow();
  };
  // Lưới an toàn cho mọi lối đóng khác (phím O/C/M, `toggleWindow`): cửa sổ gỡ khỏi cây mà socket đã đóng sau lần Đăng
  // xuất → vẫn bật `game-error`. Rời màn Game thì HUD đã/sẽ reset (`connection` về `idle`) nên không bật gì sai.
  useEffect(() => () => flagClosedAfterLogout(logoutTried), []);

  const logout = () =>
    void run(async () => {
      logoutTried.current = true;
      setError(null);
      try {
        await onLogout();
      } catch (err) {
        setError(describeError(err));
      }
    });

  return (
    <Modal
      title={vi.settings.title}
      testId="settings-window"
      onClose={dismiss}
      footer={
        <>
          <Button
            variant="secondary"
            testId="settings-to-character-select"
            disabled={pending}
            onClick={onToCharacterSelect}
          >
            {vi.settings.toCharacterSelect}
          </Button>
          <Button variant="danger" testId="settings-logout" disabled={pending} onClick={logout}>
            {pending ? vi.common.processing : vi.settings.logout}
          </Button>
        </>
      }
    >
      <SettingsControls />
      {error !== null && (
        <FormMessage kind="error" testId="settings-error">
          {error}
        </FormMessage>
      )}
    </Modal>
  );
}

/** Chỉ render khi `openWindow === 'settings'`; mỗi lần mở dựng mới (lỗi và cờ đăng xuất không còn từ lần trước). */
export function SettingsWindow(props: SettingsWindowProps) {
  const isOpen = useHudStore((s) => s.openWindow === 'settings');
  return isOpen ? <SettingsDialog {...props} /> : null;
}
