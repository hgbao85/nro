// Chọn chế độ điều khiển trong cửa sổ Cài đặt (MASTER_SPEC Phần 18, D-45, A-310): ba nút radio Tự động / Máy tính /
// Cảm ứng ghi `controlMode` của settings-store; màn Game đọc lại qua `useTouchMode()` nên HUD và điều khiển cảm ứng
// đổi ngay. Radio gốc của trình duyệt: phím mũi tên đổi lựa chọn, mỗi nhãn cao ≥ 48 px.
import { useId } from 'react';
import { vi } from '../../i18n/vi';
import type { ControlMode } from '../../state/settings-store';

const MODES: readonly ControlMode[] = ['auto', 'pc', 'mobile'];

export interface ControlModeGroupProps {
  value: ControlMode;
  onChange: (mode: ControlMode) => void;
}

export function ControlModeGroup({ value, onChange }: ControlModeGroupProps) {
  const name = useId();
  return (
    <fieldset className="dw-settings-modes" role="radiogroup" data-testid="settings-control-mode">
      <legend className="dw-settings-label">{vi.settings.controlMode}</legend>
      <div className="dw-settings-mode-row">
        {MODES.map((mode) => (
          <label key={mode} className="dw-settings-mode">
            <input
              type="radio"
              className="dw-settings-radio"
              name={name}
              value={mode}
              checked={value === mode}
              data-testid={`settings-control-mode-${mode}`}
              onChange={() => onChange(mode)}
            />
            <span>{vi.settings.controlModes[mode]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
