// Chuỗi tiếng Việt mà client hiển thị cho một mã lỗi REST. Server chỉ trả mã, client dịch qua
// apps/client/src/i18n/vi.ts (CLAUDE.md, A-15); spec E2E đọc đúng bảng đó thay vì chép lại chuỗi.
import type { ApiErrorCode } from '../../packages/shared/src/protocol/codes';
import { vi } from '../../apps/client/src/i18n/vi';
import { isRecord } from './json';

function collect(node: unknown, key: string, found: Set<string>): void {
  if (!isRecord(node)) return;
  for (const [k, value] of Object.entries(node)) {
    if (k === key && typeof value === 'string') found.add(value);
    else collect(value, key, found);
  }
}

/**
 * Chuỗi trong `vi` có khoá đúng bằng mã lỗi (ví dụ `vi.errors.CHARACTER_LIMIT`), ở bất kỳ độ sâu nào.
 * Không có hoặc có nhiều chuỗi khác nhau cho cùng mã → lỗi rõ ràng (client phải dịch mọi mã mà UI hiển thị).
 */
export function viTextForCode(code: ApiErrorCode): string {
  const found = new Set<string>();
  collect(vi, code, found);
  const [first, ...rest] = [...found];
  if (first === undefined) throw new Error(`apps/client/src/i18n/vi.ts không có chuỗi cho mã lỗi ${code}`);
  if (rest.length > 0) throw new Error(`apps/client/src/i18n/vi.ts có nhiều chuỗi khác nhau cho mã lỗi ${code}`);
  return first;
}

/** Như `viTextForCode` nhưng tham số dạng `{max}` trong chuỗi khớp với bất kỳ giá trị nào client điền vào. */
export function viPatternForCode(code: ApiErrorCode): RegExp {
  const parts = viTextForCode(code).split(/\{[^{}]+\}/);
  return new RegExp(parts.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.+?'));
}
