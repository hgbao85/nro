// Mọi `data-testid` mà các spec E2E dựa vào (D-18, kebab-case `<màn-hình>-<phần-tử>`).
// "Tài liệu" = có sẵn ở D-18, MASTER_SPEC.md Phần 3/4.5/17, ARCHITECTURE.md mục 16.3, ASSUMPTIONS.md A-92/A-124.
// "Đề xuất" = tài liệu chưa ghi; client dùng đúng tên này và tài liệu bổ sung theo báo cáo của mốc M2.

export const TID = {
  // Boot — đề xuất (A-175): bản client thấp hơn minClientVersion (PROTOCOL.md mục 13)
  bootNewVersion: 'boot-new-version', // "Đã có phiên bản mới…"
  bootReload: 'boot-reload', // nút tải lại trang khi đã tự tải lại một lần mà vẫn bản cũ
  // Hình nền các màn ngoài game — đề xuất (A-175), trang trí, không bấm được
  worldBackdrop: 'world-backdrop',

  // Đăng nhập — tài liệu
  loginUsername: 'login-username',
  loginPassword: 'login-password',
  loginRemember: 'login-remember',
  loginSubmit: 'login-submit',
  systemNotice: 'system-notice', // khung bảo trì trên màn đăng nhập (MASTER_SPEC Phần 3)
  // Đăng nhập — đề xuất
  loginError: 'login-error', // lỗi chung của form (mã lỗi đã dịch qua vi.ts)
  loginNotice: 'login-notice', // thông báo khi quay về từ màn khác (đã gửi mail, đã đổi mật khẩu…)
  loginToRegister: 'login-to-register', // chuyển sang màn Đăng ký
  loginToForgot: 'login-to-forgot', // chuyển sang màn Quên mật khẩu

  // Đăng ký — tài liệu
  registerSubmit: 'register-submit',
  // Đăng ký — đề xuất
  registerUsername: 'register-username',
  registerEmail: 'register-email',
  registerPassword: 'register-password',
  registerTerms: 'register-terms', // ô tick chấp nhận điều khoản
  registerViewTerms: 'register-view-terms', // mở modal điều khoản
  termsModal: 'terms-modal', // modal hiện nội dung GET /api/public/terms
  termsContent: 'terms-content',
  termsAccept: 'terms-accept', // "Tôi đồng ý": tick ô điều khoản và đóng modal

  // Quên / đặt lại mật khẩu — tài liệu
  forgotEmail: 'forgot-email',
  // Quên / đặt lại mật khẩu — đề xuất
  forgotSubmit: 'forgot-submit',
  resetPassword: 'reset-password', // ô mật khẩu mới
  resetSubmit: 'reset-submit',

  // Chọn nhân vật — tài liệu
  charListItem: 'char-list-item',
  charPlay: 'char-play',
  charDeleteConfirm: 'char-delete-confirm', // nút xác nhận trong hộp thoại xoá
  // Chọn nhân vật — đề xuất
  charCreateOpen: 'char-create', // mở màn tạo nhân vật
  charDelete: 'char-delete', // nút xoá trong từng `char-list-item`
  charDeleteDialog: 'char-delete-dialog',
  charDeleteInput: 'char-delete-input', // ô gõ lại tên; nút xác nhận chỉ bấm được khi gõ đúng tên
  charLogout: 'char-logout',

  // Tạo nhân vật — tài liệu
  charCreateName: 'char-create-name',
  charCreateGenderMale: 'char-create-gender-male',
  charCreateGenderFemale: 'char-create-gender-female',
  // Tạo nhân vật — đề xuất
  charCreatePreview: 'char-create-preview', // <canvas> xem trước, thuộc tính `data-texture-key` (ASSETS.md mục 4.5)
  charCreateSubmit: 'char-create-submit',
  charCreateError: 'char-create-error', // lỗi chung của form (CHARACTER_LIMIT…)
  charCreateNameError: 'char-create-name-error', // lỗi của ô tên (NAME_INVALID, NAME_RESERVED, NAME_TAKEN)
} as const;

export type RaceTestKey = 'human' | 'spirit' | 'blood';

/** Tài liệu: `char-create-race-human|spirit|blood`. */
export function raceButton(race: RaceTestKey): string {
  return `char-create-race-${race}`;
}

// Nút chọn tộc/giới tính/tóc/màu báo trạng thái chọn bằng `aria-pressed` (đề xuất).

/** Đề xuất: một nút cho mỗi kiểu tóc 0..3. */
export function hairStyleButton(index: number): string {
  return `char-create-hair-style-${index}`;
}

/** Đề xuất: một nút cho mỗi màu tóc 0..3. */
export function hairColorButton(index: number): string {
  return `char-create-hair-color-${index}`;
}

/** Đề xuất: một nút cho mỗi màu trang phục 0..2. */
export function outfitColorButton(index: number): string {
  return `char-create-outfit-color-${index}`;
}
