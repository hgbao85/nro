// Chuỗi tiếng Việt của khung chat, cửa sổ Cài đặt, lớp phủ mất kết nối và hộp thoại bị ngắt (M4: P1-45, P1-46, P1-49).
// Tách khỏi vi.ts như vi-game.ts; vi.ts trải các nhóm này vào `vi`. Nội dung tin chat và `system:notice.text` hiển thị
// nguyên văn, không đi qua đây (PROTOCOL.md mục 5.14); chữ của hộp thoại bị ngắt dùng lại `vi.notice`.

export const viSocial = {
  chat: {
    toggle: 'Chat',
    toggleOpen: 'Mở khung chat (Enter)',
    toggleClose: 'Thu gọn khung chat',
    unread: '{n} tin mới',
    log: 'Tin nhắn trong khu',
    input: 'Nhập tin nhắn',
    placeholder: 'Nhập tin nhắn, Enter để gửi',
    send: 'Gửi',
    counter: '{n}/{max}',
    from: '{label}:',
    system: 'Hệ thống:',
    notice: {
      RATE_LIMITED: 'Bạn gửi tin quá nhanh, thử lại sau {s} giây.',
      CHAT_TOO_LONG: 'Tin nhắn dài quá {max} ký tự.',
      CHAT_EMPTY: 'Tin nhắn trống.',
      OFFLINE: 'Đang kết nối, chưa gửi được tin.',
      SEND_FAILED: 'Không gửi được, thử lại.',
    },
  },
  settings: {
    title: 'Cài đặt',
    musicVolume: 'Âm lượng nhạc',
    sfxVolume: 'Âm lượng hiệu ứng',
    volumeValue: '{v}%',
    showNames: 'Hiện tên và cấp trên đầu nhân vật',
    controlMode: 'Chế độ điều khiển',
    controlModes: { auto: 'Tự động', pc: 'Máy tính', mobile: 'Cảm ứng' },
    toCharacterSelect: 'Về chọn nhân vật',
    logout: 'Đăng xuất',
  },
  reconnect: {
    lost: 'Mất kết nối. Đang kết nối lại…',
    serverRestart: 'Máy chủ đang khởi động lại. Đang kết nối lại…',
    attempt: 'Lần thử {n}',
    reconnected: 'Đã kết nối lại',
    retry: 'Thử lại',
  },
  kicked: {
    title: 'Đã ngắt kết nối',
    back: 'Về chọn nhân vật',
    reenter: 'Vào lại',
  },
} as const;
