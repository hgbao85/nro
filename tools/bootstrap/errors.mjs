// Lỗi có chủ đích của `pnpm bootstrap`: thông điệp tiếng Việt kèm gợi ý cách sửa.

export class BootstrapError extends Error {
  /**
   * @param {string} message mô tả lỗi
   * @param {string} hint việc người dùng nên làm tiếp
   */
  constructor(message, hint) {
    super(message);
    this.hint = hint;
  }
}
