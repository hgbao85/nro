// Điền giá trị vào chuỗi `{x}` của vi.ts và định dạng thời gian theo tiếng Việt.
import type { ApiErrorCode } from '@dw/shared';
import { vi } from './vi';

export function format(template: string, params: Readonly<Record<string, string | number>>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => {
    const value = params[key];
    return value === undefined ? match : String(value);
  });
}

const DATE_TIME = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
const TIME = new Intl.DateTimeFormat('vi-VN', { timeStyle: 'medium' });

/** ISO 8601 → "dd/mm/yyyy hh:mm" theo giờ máy người chơi; chuỗi hỏng → null. */
export function formatDateTime(iso: string): string | null {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : DATE_TIME.format(ms);
}

export const formatClock = (epochMs: number): string => TIME.format(epochMs);

/** Thông báo cho một mã lỗi của client (`ClientErrorCode` ở net/http.ts). */
export function errorText(code: ApiErrorCode | 'NETWORK' | 'BAD_RESPONSE'): string {
  return vi.errors[code];
}
