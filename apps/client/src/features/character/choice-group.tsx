// Nhóm nút chọn một giá trị (tộc, giới tính, kiểu tóc, màu) cho màn tạo nhân vật. Mỗi nút đổi lựa chọn thật và
// preview cập nhật ngay (D-07, NT1-34). `aria-pressed` cho biết nút đang chọn.
import type { CSSProperties } from 'react';

export interface ChoiceOption<T extends string | number> {
  value: T;
  label: string;
  testId: string;
  /** Nền CSS của ô màu (màu lấy từ races.ts); không có thì chỉ hiện chữ. */
  swatch?: string;
}

export interface ChoiceGroupProps<T extends string | number> {
  legend: string;
  options: readonly ChoiceOption<T>[];
  value: T;
  onChange: (value: T) => void;
  compact?: boolean;
}

export function ChoiceGroup<T extends string | number>({
  legend,
  options,
  value,
  onChange,
  compact,
}: ChoiceGroupProps<T>) {
  return (
    <fieldset className={`dw-choice${compact === true ? ' dw-choice-compact' : ''}`}>
      <legend className="dw-field-label">{legend}</legend>
      <div className="dw-choice-row">
        {options.map((option) => {
          const selected = option.value === value;
          const swatchStyle: CSSProperties | undefined =
            option.swatch !== undefined ? { background: option.swatch } : undefined;
          return (
            <button
              key={String(option.value)}
              type="button"
              className={`dw-choice-btn${selected ? ' is-selected' : ''}`}
              data-testid={option.testId}
              aria-pressed={selected}
              title={option.label}
              onClick={() => onChange(option.value)}
            >
              {swatchStyle !== undefined && <span className="dw-swatch" style={swatchStyle} aria-hidden="true" />}
              <span className="dw-choice-label">{option.label}</span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
