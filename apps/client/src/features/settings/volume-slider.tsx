// Thanh trượt âm lượng của cửa sổ Cài đặt (P1-46, D-45, A-310): `<input type="range">` 0–100 bước 1 ứng với 0..1 của
// settings-store. Kéo tới đâu đổi ngay tới đó (sự kiện `input`, React `onChange`): store lưu localStorage, game-session
// phát `ui:settings` để AudioEngine đổi đúng kênh gain đó. Chữ giá trị "{v}%" nằm cạnh thanh (`<testId>-value`).
// `onRelease` (nếu có) chạy đúng một lần khi nhả thanh (chuột/chạm hoặc phím) sau khi giá trị đã đổi — Tab vào thanh
// hay bấm mà không đổi giá trị thì không gọi.
import { useId, useRef } from 'react';
import { format } from '../../i18n/format';
import { vi } from '../../i18n/vi';

export interface VolumeSliderProps {
  label: string;
  testId: string;
  /** Âm lượng 0..1 trong settings-store. */
  volume: number;
  onVolume: (volume: number) => void;
  onRelease?: () => void;
}

/** 0..1 → phần trăm nguyên 0..100 hiển thị trên thanh. */
export function volumePercent(volume: number): number {
  if (!Number.isFinite(volume)) return 0;
  return Math.min(100, Math.max(0, Math.round(volume * 100)));
}

export function VolumeSlider({ label, testId, volume, onVolume, onRelease }: VolumeSliderProps) {
  const id = useId();
  const changed = useRef(false);
  const percent = volumePercent(volume);
  const valueText = format(vi.settings.volumeValue, { v: percent });

  const release = () => {
    if (!changed.current) return;
    changed.current = false;
    onRelease?.();
  };

  return (
    <div className="dw-settings-slider">
      <label htmlFor={id} className="dw-settings-label">
        {label}
      </label>
      <input
        id={id}
        type="range"
        className="dw-settings-range"
        min={0}
        max={100}
        step={1}
        value={percent}
        data-testid={testId}
        aria-valuetext={valueText}
        onChange={(e) => {
          const v = Number(e.currentTarget.value);
          if (!Number.isFinite(v)) return;
          changed.current = true;
          onVolume(v / 100);
        }}
        onPointerUp={release}
        onKeyUp={release}
      />
      <span className="dw-settings-value" data-testid={`${testId}-value`} aria-hidden="true">
        {valueText}
      </span>
    </div>
  );
}
