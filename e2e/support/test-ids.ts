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
  registerToLogin: 'register-to-login', // quay về màn Đăng nhập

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
  charDeleteCancel: 'char-delete-cancel', // đóng hộp thoại xoá, không xoá
  charDeleteInput: 'char-delete-input', // ô gõ lại tên; nút xác nhận chỉ bấm được khi gõ đúng tên
  charLogout: 'char-logout',

  // Tạo nhân vật — tài liệu
  charCreateName: /* ô nhập */ 'char-create-name', // tên 3–16 ký tự (D-15)
  charCreateGenderMale: 'char-create-gender-male',
  charCreateGenderFemale: 'char-create-gender-female',
  // Tạo nhân vật — đề xuất
  charCreatePreview: 'char-create-preview', // <canvas> xem trước, thuộc tính `data-texture-key` (ASSETS.md mục 4.5)
  charCreateSubmit: 'char-create-submit',
  charCreateCancel: 'char-create-cancel', // về màn Chọn nhân vật, không tạo
  charCreateError: 'char-create-error', // lỗi chung của form (CHARACTER_LIMIT…)
  charCreateNameError: 'char-create-name-error', // lỗi của ô tên (NAME_INVALID, NAME_RESERVED, NAME_TAKEN)
  // Chọn nhân vật — M3 (A-222, A-235): thông báo khi bị đưa về từ màn Game (kick, khu đầy, nhân vật không còn)
  charSelectNotice: 'char-select-notice',

  // Màn Game — tài liệu (D-18, MASTER_SPEC Phần 17/18, ARCHITECTURE.md mục 16.3).
  // Đã bỏ ở M3: `game-character` (nút "Đổi nhân vật" của màn Game tạm M2, A-165). Lối thoát trong game nằm trong cửa sổ
  // Cài đặt ("Về chọn nhân vật", "Đăng xuất", A-310) và `kicked-dialog` (A-312).
  gameScreen: 'game-screen',
  gameHost: 'game-host', // phần tử chứa canvas Phaser
  hudHpBar: 'hud-hp-bar', // role=progressbar, data-value/data-max = hp/hpMax của player:stats
  hudKiBar: 'hud-ki-bar',
  hudExpBar: 'hud-exp-bar', // data-value=exp, data-max=expToNext, data-level, data-ratio (6 chữ số thập phân)
  hudPing: 'hud-ping', // data-value = __DW_DEBUG__.pingMs; "" trước time:pong đầu tiên (A-229)
  hudBtnCharacter: 'hud-btn-character', // phím C; ở chế độ cảm ứng nằm trong `touch-menu` (A-226)
  hudBtnWorldMap: 'hud-btn-world-map', // phím M
  hudMinimap: 'hud-minimap', // data-map-width, data-map-height
  joystick: 'joystick', // vùng joystick động, nửa trái dưới dải HUD trên
  btnJump: 'btn-jump', // 72×72, data-sfx="off"
  rotateDeviceOverlay: 'rotate-device-overlay',
  // Màn Game — mới ở M3 (A-235; MASTER_SPEC Phần 17/18, ARCHITECTURE.md mục 16.3)
  gameLoading: 'game-loading', // "Đang vào thế giới…" tới khi fade-in đầu tiên xong
  gameError: 'game-error', // khung lỗi không tự gỡ được (A-222)
  gameErrorMessage: 'game-error-message',
  gameReload: 'game-reload',
  gameRetry: 'game-retry',
  gameBack: 'game-back', // chỉ còn trong khung lỗi
  hud: 'hud', // gốc HUD, ẩn tới khi có player:stats đầu tiên
  hudTopLeft: 'hud-top-left',
  hudTopRight: 'hud-top-right',
  hudName: 'hud-name',
  hudLevel: 'hud-level', // data-value = level
  hudMapName: 'hud-map-name', // data-map-id; chữ = vi.maps[mapId] (A-221)
  hudInstance: 'hud-instance', // data-value = số khu
  hudMinimapSelf: 'hud-minimap-self', // mỗi điểm có data-world-x, data-world-y (làm tròn)
  hudMinimapPlayer: 'hud-minimap-player',
  hudMinimapPortal: 'hud-minimap-portal',
  characterInfoWindow: 'character-info-window', // chỉ đọc (D-34)
  characterInfoWindowClose: 'character-info-window-close',
  worldMapWindow: 'world-map-window',
  worldMapWindowClose: 'world-map-window-close',
  worldMapNode: 'world-map-node', // data-map-id; nút hiện tại có aria-current="location"
  worldMapCurrent: 'world-map-current', // nằm trong `world-map-node` của map hiện tại
  btnMenu: 'btn-menu', // 48×48, chỉ ở chế độ cảm ứng; MASTER_SPEC Phần 18 ghi "—" (A-226)
  touchMenu: 'touch-menu', // chứa đúng `hud-btn-character`, `hud-btn-world-map`, `hud-btn-settings` (C8.4)
  btnFullscreen: 'btn-fullscreen', // chỉ ở chế độ cảm ứng và khi document.fullscreenEnabled (A-92, A-226)
  joystickBase: 'joystick-base', // hiện tại điểm chạm
  joystickKnob: 'joystick-knob',

  // M4 — tài liệu (D-18, A-92, AR-16; C10)
  hudBtnSettings: 'hud-btn-settings', // phím O; ở chế độ cảm ứng nằm trong `touch-menu`
  chatInput: 'chat-input',
  chatSend: 'chat-send',
  chatLog: 'chat-log', // role=log, chỉ có khi khung chat mở rộng
  reconnectOverlay: 'reconnect-overlay', // data-state reconnecting|reconnected, data-cause, data-attempt
  reconnectRetry: 'reconnect-retry', // chỉ sau 60 s mất kết nối (AR-16)
  kickedDialog: 'kicked-dialog', // data-reason KICKED_ELSEWHERE|KICKED_VIOLATION|KICKED_IDLE
  settingsMusicVolume: 'settings-music-volume', // <input type=range> 0–100
  settingsSfxVolume: 'settings-sfx-volume',
  // M4 — mới (A-315)
  chat: 'chat', // gốc khung chat; data-expanded "true"/"false", data-touch-mode
  chatToggle: 'chat-toggle', // aria-expanded
  chatUnread: 'chat-unread', // data-value
  chatPeek: 'chat-peek', // xem nhanh khi thu gọn (không bắt chuột/chạm)
  chatPeekLine: 'chat-peek-line',
  chatLine: 'chat-line', // data-channel map|system, data-from-eid, data-mine
  chatLineFrom: 'chat-line-from', // "tên:" (vi.chat.from)
  chatLineText: 'chat-line-text',
  chatCounter: 'chat-counter', // data-value, data-max, data-over
  chatNotice: 'chat-notice', // role=status; data-code, data-until (performance.now() của trang)
  settingsWindow: 'settings-window',
  settingsWindowClose: 'settings-window-close',
  settingsMusicVolumeValue: 'settings-music-volume-value', // "{v}%"
  settingsSfxVolumeValue: 'settings-sfx-volume-value',
  settingsShowNames: 'settings-show-names', // checkbox
  settingsControlMode: 'settings-control-mode', // radio group
  settingsControlModeAuto: 'settings-control-mode-auto',
  settingsControlModePc: 'settings-control-mode-pc',
  settingsControlModeMobile: 'settings-control-mode-mobile',
  settingsToCharacterSelect: 'settings-to-character-select',
  settingsLogout: 'settings-logout',
  settingsError: 'settings-error',
  reconnectOverlayMessage: 'reconnect-overlay-message',
  kickedDialogClose: 'kicked-dialog-close',
  kickedDialogMessage: 'kicked-dialog-message',
  kickedDialogBack: 'kicked-dialog-back',
  kickedDialogReenter: 'kicked-dialog-reenter', // chỉ khi data-reason = KICKED_IDLE

  // Các màn ngoài game mà spec NT1-34 quét (đã có từ M2)
  loginScreen: 'login-screen',
  registerScreen: 'register-screen',
  forgotScreen: 'forgot-screen',
  resetScreen: 'reset-screen',
  maintenanceScreen: 'maintenance-screen',
  charSelectScreen: 'char-select-screen',
  charCreateScreen: 'char-create-screen',
} as const;

/** Tài liệu (A-235): một ô của cửa sổ Thông tin nhân vật, mang `data-value` là giá trị thô. */
export type CharacterInfoField =
  'name' | 'race' | 'level' | 'hp' | 'ki' | 'exp' | 'power' | 'potential' | 'gold' | 'atk' | 'def' | 'crit' | 'dodge';

export function characterInfoField(field: CharacterInfoField): string {
  return `character-info-${field}`;
}

/**
 * NT1-34, D-07 (C10): không màn nào được render phần tử cho tính năng chưa có ở GĐ1 (đánh thường, kỹ năng, túi đồ,
 * nhiệm vụ, cửa hàng, đệ tử, bạn bè, bang hội, tổ đội, giao dịch), kể cả disabled hay ẩn. `data-testid` bị coi là vi
 * phạm khi một đoạn (tách theo `-`) nằm trong danh sách này.
 */
export const FORBIDDEN_FEATURE_TIDS = [
  'attack',
  'skill',
  'skills',
  'inventory',
  'bag',
  'quest',
  'quests',
  'shop',
  'store',
  'pet',
  'disciple',
  'friend',
  'friends',
  'guild',
  'clan',
  'party',
  'team',
  'trade',
] as const;

/**
 * Nhãn (chữ của nút/liên kết, `aria-label`, `title`) bị cấm, so không phân biệt hoa thường. Tiếng Việt so theo chuỗi
 * con có dấu; tiếng Anh so theo ranh giới từ (`FORBIDDEN_FEATURE_LABEL_WORDS`).
 */
export const FORBIDDEN_FEATURE_LABELS = [
  'đánh thường',
  'tấn công',
  'kỹ năng',
  'túi đồ',
  'hành trang',
  'nhiệm vụ',
  'cửa hàng',
  'đệ tử',
  'thú cưng',
  'bạn bè',
  'bang hội',
  'tổ đội',
  'giao dịch',
] as const;

export const FORBIDDEN_FEATURE_LABEL_WORDS = [
  'attack',
  'skill',
  'inventory',
  'quest',
  'shop',
  'pet',
  'friend',
  'guild',
  'party',
  'trade',
] as const;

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

/**
 * Đúng các `data-testid` mà D-18 liệt kê (NT1-40). `e2e/debug-contract.spec.ts` đi qua các màn tới khi thấy từng id;
 * `tools/bundle-scan/d18-contract.spec.mjs` đối chiếu danh sách này với dòng D-18 của docs/DECISIONS.md và với mã client.
 */
export const D18_TEST_IDS: readonly string[] = [
  TID.loginUsername,
  TID.loginPassword,
  TID.loginRemember,
  TID.loginSubmit,
  TID.registerSubmit,
  TID.forgotEmail,
  TID.charCreateName,
  raceButton('human'),
  TID.charListItem,
  TID.charPlay,
  TID.charDeleteConfirm,
  TID.hudHpBar,
  TID.hudKiBar,
  TID.hudExpBar,
  TID.hudPing,
  TID.chatInput,
  TID.chatSend,
  TID.chatLog,
  TID.systemNotice,
  TID.reconnectOverlay,
  TID.joystick,
  TID.btnJump,
  TID.rotateDeviceOverlay,
];
