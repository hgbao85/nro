// Chuỗi tiếng Việt của màn Game (M3): tên map, màn chờ/khung lỗi, HUD, cửa sổ Thông tin nhân vật và Bản đồ thế giới,
// lớp phủ xoay máy. Tách khỏi vi.ts để mỗi file giữ dưới 300 dòng; vi.ts trải các nhóm này vào `vi`.
// Chỉ số HP/KI/Tấn công/Phòng thủ/Chí mạng/Né tránh dùng lại `vi.character.stats`.
import type { MapId } from '@dw/shared';

/** Tên hiển thị của map theo `mapId`; unit test đối chiếu với thuộc tính `displayName` của từng `.tmj` (A-221). */
const maps: Readonly<Record<MapId, string>> = {
  dawn_village: 'Làng Bình Minh',
  windy_meadow: 'Đồng Cỏ Gió',
};

export const viGame = {
  maps,
  game: {
    loading: 'Đang vào thế giới…',
    loadFailed: 'Không tải được trò chơi. Hãy tải lại trang.',
    mapLoadFailed: 'Không tải được bản đồ. Kiểm tra mạng rồi thử lại.',
    errorTitle: 'Không vào được thế giới',
    backToSelect: 'Về chọn nhân vật',
    retry: 'Thử lại',
    reload: 'Tải lại trang',
    /** Nhãn trên đầu nhân vật trong Phaser (truyền vào game qua `GameText`, game/ không import i18n). */
    nameplate: '{name} · Cấp {level}',
  },
  hud: {
    hp: 'HP',
    ki: 'KI',
    exp: 'EXP',
    level: 'Cấp {level}',
    instance: 'Khu {n}',
    ping: '{ms} ms',
    pingUnknown: '— ms',
    characterButton: 'Nhân vật (C)',
    worldMapButton: 'Bản đồ (M)',
    characterMenuItem: 'Nhân vật',
    worldMapMenuItem: 'Bản đồ thế giới',
    menu: 'Menu',
    fullscreen: 'Toàn màn hình',
    exitFullscreen: 'Thoát toàn màn hình',
    jump: 'Nhảy',
    joystick: 'Cần điều khiển di chuyển',
    minimap: 'Bản đồ nhỏ',
  },
  characterInfo: {
    title: 'Thông tin nhân vật',
    name: 'Tên',
    race: 'Chủng tộc',
    level: 'Cấp',
    exp: 'Kinh nghiệm',
    power: 'Sức mạnh',
    potential: 'Tiềm năng',
    gold: 'Vàng',
  },
  worldMap: {
    title: 'Bản đồ thế giới',
    youAreHere: 'Bạn đang ở đây',
  },
  rotate: {
    title: 'Xoay ngang thiết bị',
    body: 'Trò chơi chỉ chơi được khi màn hình nằm ngang.',
  },
} as const;
