// Lỗi chuẩn bị lượt tải (mã thoát 2): server không sẵn sàng, thiếu cờ DEV_TOOLS, sai mật khẩu bot, chạm rate limit,
// bot không vào được thế giới, không gom được bot… Thông báo tiếng Việt nêu cách sửa, không chứa giá trị bí mật.
export class SetupError extends Error {
  override readonly name = 'SetupError';
}

/** Thông báo của một lỗi bất kỳ (không có stack). */
export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
