// Đọc JSON không tin cậy (`unknown`) từ phản hồi REST và API Mailpit mà không dùng `any`.

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readString(value: unknown, key: string): string {
  const field = isRecord(value) ? value[key] : undefined;
  if (typeof field !== 'string') throw new Error(`Thiếu trường chuỗi "${key}" trong JSON`);
  return field;
}

export function readRecord(value: unknown, key: string): Record<string, unknown> {
  const field = isRecord(value) ? value[key] : undefined;
  if (!isRecord(field)) throw new Error(`Thiếu trường object "${key}" trong JSON`);
  return field;
}

export function readArray(value: unknown, key: string): unknown[] {
  const field = isRecord(value) ? value[key] : undefined;
  if (!Array.isArray(field)) throw new Error(`Thiếu trường mảng "${key}" trong JSON`);
  return field;
}

/** `error.code` của phong bì lỗi PROTOCOL.md mục 10.1, hoặc `null` nếu body không phải phong bì lỗi. */
export function errorCodeOf(body: unknown): string | null {
  if (!isRecord(body) || !isRecord(body.error)) return null;
  return typeof body.error.code === 'string' ? body.error.code : null;
}
