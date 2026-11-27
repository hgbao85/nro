// Đọc custom property của Tiled, kiểm cả kiểu khai báo trong Tiled (`string`, `int`, ...) lẫn kiểu giá trị.
import type { MapIssueList } from './map-issues';
import { MapIssueCode } from './map-issues';
import type { TiledProperty } from './tiled-types';

type PropertyType = 'string' | 'int';

export class PropertyReader {
  constructor(
    private readonly props: readonly TiledProperty[] | undefined,
    private readonly issues: MapIssueList,
    /** Nhãn đối tượng chứa property, ví dụ `portal "to_dawn_village"`; rỗng nghĩa là map. */
    private readonly owner: string,
  ) {}

  /** Property kiểu `string`, bắt buộc, không rỗng. */
  string(name: string): string | undefined {
    const value = this.read(name, 'string', true);
    if (typeof value !== 'string') return undefined;
    if (value.trim() === '') {
      this.issues.add(MapIssueCode.PROPERTY_VALUE, this.target(name), 'không được để trống');
      return undefined;
    }
    return value;
  }

  /** Property kiểu `string` tuỳ chọn: không có thì trả `undefined` mà không báo lỗi. */
  optionalString(name: string): string | undefined {
    const value = this.read(name, 'string', false);
    return typeof value === 'string' ? value : undefined;
  }

  /** Property kiểu `int`, bắt buộc, ≥ `min`. */
  int(name: string, min: number): number | undefined {
    const value = this.read(name, 'int', true);
    if (typeof value !== 'number') return undefined;
    if (value < min) {
      this.issues.add(MapIssueCode.PROPERTY_VALUE, this.target(name), `phải ≥ ${min}, đang là ${value}`);
      return undefined;
    }
    return value;
  }

  /** Báo lỗi giá trị cho property đã đọc được nhưng không hợp lệ theo luật riêng. */
  reject(name: string, detail: string): void {
    this.issues.add(MapIssueCode.PROPERTY_VALUE, this.target(name), detail);
  }

  private read(name: string, type: PropertyType, required: boolean): string | number | undefined {
    const prop = this.props?.find((p) => p.name === name);
    if (prop === undefined) {
      if (required) this.issues.add(MapIssueCode.PROPERTY_MISSING, this.target(name), `thiếu (kiểu ${type})`);
      return undefined;
    }
    const declared = prop.type ?? 'string';
    const value = prop.value;
    const valueOk = type === 'string' ? typeof value === 'string' : Number.isInteger(value);
    if (declared !== type || !valueOk) {
      const shown = JSON.stringify(value) ?? String(value);
      this.issues.add(
        MapIssueCode.PROPERTY_TYPE,
        this.target(name),
        `phải có kiểu ${type}, đang là ${declared} với giá trị ${shown}`,
      );
      return undefined;
    }
    return type === 'string' ? String(value) : Number(value);
  }

  private target(name: string): string {
    return this.owner === '' ? `property "${name}"` : `${this.owner} property "${name}"`;
  }
}
