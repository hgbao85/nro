// Toàn bộ chuỗi UI tiếng Việt (CLAUDE.md: chuỗi UI chỉ đi qua file này). Server chỉ trả mã lỗi; client dịch ở đây.
// `{x}` là chỗ điền giá trị, dùng `format()` trong i18n/format.ts. Chuỗi của màn Game nằm ở vi-game.ts, của chat, Cài
// đặt, mất kết nối và bị ngắt nằm ở vi-social.ts (cả hai trải vào đây).
import type { ApiErrorCode, Race } from '@dw/shared';
import { viGame } from './vi-game';
import { viSocial } from './vi-social';

type ClientErrorText = Record<ApiErrorCode | 'NETWORK' | 'BAD_RESPONSE', string>;
type PerRace<T> = Record<Race, T>;

const errors: ClientErrorText = {
  VALIDATION_FAILED: 'Thông tin chưa hợp lệ, vui lòng kiểm tra lại.',
  INVALID_JSON: 'Dữ liệu gửi lên không hợp lệ.',
  TERMS_NOT_ACCEPTED: 'Bạn cần đồng ý điều khoản sử dụng.',
  NAME_INVALID:
    'Tên gồm 3–16 ký tự: chữ cái (được dùng chữ có dấu tiếng Việt), chữ số hoặc dấu gạch dưới, không có khoảng trắng.',
  NAME_RESERVED: 'Tên này không được phép sử dụng, hãy chọn tên khác.',
  CONFIRM_NAME_MISMATCH: 'Tên nhập lại không khớp với tên nhân vật.',
  RESET_TOKEN_INVALID: 'Liên kết đặt lại mật khẩu không hợp lệ, đã hết hạn hoặc đã được dùng.',
  AUTH_INVALID: 'Phiên đăng nhập không hợp lệ, vui lòng đăng nhập lại.',
  AUTH_EXPIRED: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.',
  INVALID_CREDENTIALS: 'Sai tài khoản hoặc mật khẩu.',
  REFRESH_INVALID: 'Phiên đăng nhập không còn hiệu lực, vui lòng đăng nhập lại.',
  ACCOUNT_BANNED: 'Tài khoản đã bị khoá.',
  ORIGIN_FORBIDDEN: 'Yêu cầu bị từ chối vì không đến từ trang của trò chơi.',
  FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
  NOT_FOUND: 'Không tìm thấy dữ liệu yêu cầu.',
  CHARACTER_NOT_FOUND: 'Nhân vật không tồn tại.',
  USERNAME_TAKEN: 'Tên đăng nhập đã có người dùng.',
  EMAIL_TAKEN: 'Email đã được dùng cho tài khoản khác.',
  TERMS_OUTDATED: 'Điều khoản sử dụng vừa được cập nhật. Vui lòng đọc và đồng ý lại.',
  NAME_TAKEN: 'Tên nhân vật đã có người dùng.',
  CHARACTER_LIMIT: 'Bạn đã có đủ số nhân vật tối đa. Hãy xoá bớt một nhân vật để tạo mới.',
  PAYLOAD_TOO_LARGE: 'Dữ liệu gửi lên quá lớn.',
  RATE_LIMITED: 'Thao tác quá nhanh, vui lòng thử lại sau ít giây.',
  TOO_MANY_ATTEMPTS: 'Thử lại sau ít phút.',
  INTERNAL: 'Máy chủ đang gặp sự cố, vui lòng thử lại sau.',
  MAINTENANCE: 'Máy chủ đang bảo trì, vui lòng quay lại sau.',
  SERVICE_UNAVAILABLE: 'Máy chủ đang bận, thử lại sau.',
  NETWORK: 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.',
  BAD_RESPONSE: 'Máy chủ trả dữ liệu không hợp lệ, vui lòng thử lại.',
};

const races: PerRace<{ name: string; role: string }> = {
  HUMAN: { name: 'Nhân Tộc', role: 'Cân bằng, dễ chơi, phù hợp người mới.' },
  SPIRIT: { name: 'Linh Tộc', role: 'KI cao, giỏi hồi phục và hỗ trợ, hồi KI nhanh hơn 50%.' },
  BLOOD: { name: 'Huyết Tộc', role: 'Sức đánh cao, đổi lại HP thấp hơn.' },
};

// Chỉ số = appearance.hairStyle / hairColor / outfitColor (MASTER_SPEC.md Phần 4.2, races.ts).
const hairStyles: PerRace<readonly string[]> = {
  HUMAN: ['Nhọn vuốt ngược', 'Xù, khăn buộc trán', 'Đuôi ngựa buộc cao', 'Dài buộc thấp'],
  SPIRIT: ['Dài thẳng kẹp pha lê', 'Đuôi ngựa chuỗi hạt', 'Tết dài một bên', 'Mái nhọn vuốt ngược'],
  BLOOD: ['Ngắn nhọn vuốt ngược', 'Dài vuốt ngược', 'Buộc đuôi thấp', 'Tết hai bên'],
};
const hairColors: PerRace<readonly string[]> = {
  HUMAN: ['Đen ánh lam', 'Nâu hạt dẻ', 'Đỏ son', 'Lam đậm'],
  SPIRIT: ['Trắng bạc', 'Tím', 'Ngọc lam', 'Lam đậm'],
  BLOOD: ['Đen ánh tím', 'Đỏ thẫm', 'Bạc', 'Trắng tro'],
};
const outfitColors: PerRace<readonly string[]> = {
  HUMAN: ['Đỏ thẫm, viền trắng', 'Lam chàm, viền trắng', 'Xanh rêu, viền đen'],
  SPIRIT: ['Trắng ngà, viền ngọc lam', 'Tím nhạt, viền bạc', 'Lam đêm, viền ngọc lam'],
  BLOOD: ['Đen sắt, viền đỏ thẫm', 'Xám thép, viền đỏ thẫm', 'Đồng sẫm, viền đen'],
};

export const vi = {
  app: {
    title: 'Dragon World',
    tagline: 'Thế giới phiêu lưu 2D',
  },
  common: {
    back: 'Quay lại',
    cancel: 'Huỷ',
    close: 'Đóng',
    retry: 'Thử lại',
    loading: 'Đang tải…',
    processing: 'Đang xử lý…',
    showPassword: 'Hiện mật khẩu',
    hidePassword: 'Ẩn mật khẩu',
  },
  boot: {
    loading: 'Đang tải…',
    failed: 'Chưa kiểm tra được phiên đăng nhập.',
    newVersion: 'Đã có phiên bản mới, đang tải lại…',
    newVersionTitle: 'Đã có phiên bản mới',
    newVersionStuck: 'Trình duyệt vẫn đang dùng bản cũ của trò chơi. Hãy tải lại trang (Ctrl + F5).',
    reload: 'Tải lại trang',
  },
  notice: {
    ACCOUNT_BANNED: 'Tài khoản đã bị khoá.',
    ACCOUNT_CHANGED: 'Phiên đăng nhập đã thay đổi ở tab khác',
    SESSION_EXPIRED: 'Phiên đăng nhập đã kết thúc, vui lòng đăng nhập lại.',
    PASSWORD_RESET_DONE: 'Đã đặt lại mật khẩu. Hãy đăng nhập bằng mật khẩu mới.',
    // không nêu số phút: hạn liên kết do env RESET_TOKEN_TTL_MIN của server quyết định, email ghi đúng giá trị đó
    RESET_EMAIL_SENT:
      'Nếu email đã đăng ký, một liên kết đặt lại mật khẩu vừa được gửi tới hộp thư. Liên kết chỉ dùng được một lần, trong thời hạn ghi ở email.',
    LOGGED_OUT: 'Đã đăng xuất.',
    // Rời màn Game về Chọn nhân vật (A-222); khoá cố ý khác tên mã lỗi REST để không trùng `vi.errors`.
    GAME_SERVER_FULL: 'Khu vực đang đầy, hãy thử lại sau.',
    GAME_CHARACTER_MISSING: 'Không tìm thấy nhân vật, hãy chọn lại.',
    KICKED_ELSEWHERE: 'Tài khoản vừa đăng nhập ở nơi khác.',
    KICKED_VIOLATION: 'Bạn bị ngắt kết nối do gửi dữ liệu không hợp lệ.',
    KICKED_IDLE: 'Bạn bị ngắt kết nối vì không hoạt động quá lâu.',
    KICKED_CHARACTER_DELETED: 'Nhân vật này đã bị xoá.',
  },
  login: {
    title: 'Đăng nhập',
    login: 'Tên đăng nhập hoặc email',
    password: 'Mật khẩu',
    remember: 'Ghi nhớ đăng nhập',
    submit: 'Đăng nhập',
    toRegister: 'Tạo tài khoản mới',
    toForgot: 'Quên mật khẩu?',
    fields: {
      login: 'Nhập tên đăng nhập hoặc email.',
      password: 'Nhập mật khẩu (tối đa 128 ký tự).',
      rememberMe: 'Lựa chọn ghi nhớ không hợp lệ.',
    },
  },
  register: {
    title: 'Tạo tài khoản',
    username: 'Tên đăng nhập',
    usernameHint: '4–20 ký tự: chữ thường a–z, chữ số, dấu gạch dưới',
    email: 'Email',
    password: 'Mật khẩu',
    passwordHint: '8–128 ký tự',
    acceptTerms: 'Tôi đã đọc và đồng ý điều khoản sử dụng',
    viewTerms: 'Xem điều khoản',
    submit: 'Đăng ký',
    toLogin: 'Đã có tài khoản? Đăng nhập',
    termsLoading: 'Đang tải điều khoản…',
    termsFailed: 'Không tải được điều khoản sử dụng.',
    fields: {
      username: 'Tên đăng nhập gồm 4–20 ký tự: chữ thường a–z, chữ số hoặc dấu gạch dưới.',
      email: 'Email không hợp lệ.',
      password: 'Mật khẩu phải từ 8 đến 128 ký tự.',
      acceptTerms: 'Bạn cần đồng ý điều khoản sử dụng.',
      termsVersion: 'Không tải được điều khoản sử dụng, hãy thử lại.',
    },
  },
  terms: {
    title: 'Điều khoản sử dụng',
    version: 'Phiên bản {version}',
    accept: 'Tôi đồng ý',
  },
  forgot: {
    title: 'Quên mật khẩu',
    intro: 'Nhập email đã đăng ký. Chúng tôi sẽ gửi liên kết đặt lại mật khẩu.',
    email: 'Email',
    submit: 'Gửi liên kết',
    fields: { email: 'Email không hợp lệ.' },
  },
  reset: {
    title: 'Đặt lại mật khẩu',
    newPassword: 'Mật khẩu mới',
    passwordHint: '8–128 ký tự',
    submit: 'Đổi mật khẩu',
    requestNew: 'Gửi lại liên kết mới',
    toLogin: 'Về màn đăng nhập',
    fields: {
      newPassword: 'Mật khẩu phải từ 8 đến 128 ký tự.',
      token: 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.',
    },
  },
  announcements: {
    maintenanceActive: 'Máy chủ đang bảo trì',
    maintenanceTitle: 'Thông báo bảo trì',
    eventTitle: 'Sự kiện',
    from: 'Từ {time}',
    until: 'Đến {time}',
  },
  maintenance: {
    title: 'Máy chủ đang bảo trì',
    body: 'Trò chơi tạm dừng để bảo trì. Trang sẽ tự kiểm tra lại sau mỗi 30 giây.',
    expectedEnd: 'Dự kiến kết thúc: {time}',
    lastChecked: 'Kiểm tra lần cuối: {time}',
    toLogin: 'Đăng nhập tài khoản khác',
  },
  character: {
    selectTitle: 'Chọn nhân vật',
    slots: '{count}/{max} nhân vật',
    level: 'Cấp {level}',
    play: 'Vào game',
    playAgain: 'Vào lại', // sau khi bị ngắt khỏi màn Game (A-222)
    create: 'Tạo nhân vật',
    delete: 'Xoá',
    logout: 'Đăng xuất',
    limitHint: 'Đã đủ số nhân vật tối đa.',
    deleteTitle: 'Xoá nhân vật',
    deleteWarning: 'Nhân vật {name} sẽ bị xoá. Gõ lại đúng tên nhân vật để xác nhận.',
    deleteInput: 'Tên nhân vật',
    deleteConfirm: 'Xoá vĩnh viễn',
    createTitle: 'Tạo nhân vật',
    nameLabel: 'Tên nhân vật',
    nameHint: '3–16 ký tự, không có khoảng trắng',
    race: 'Chủng tộc',
    gender: 'Giới tính',
    hairStyle: 'Kiểu tóc',
    hairColor: 'Màu tóc',
    outfitColor: 'Màu trang phục',
    preview: 'Xem trước',
    baseStats: 'Chỉ số khởi đầu',
    submit: 'Tạo nhân vật',
    races,
    genders: { MALE: 'Nam', FEMALE: 'Nữ' },
    hairStyles,
    hairColors,
    outfitColors,
    stats: { hp: 'HP', ki: 'KI', atk: 'Tấn công', def: 'Phòng thủ', crit: 'Chí mạng', dodge: 'Né tránh' },
  },
  ...viGame,
  ...viSocial,
  errors,
} as const;

export type ViStrings = typeof vi;
