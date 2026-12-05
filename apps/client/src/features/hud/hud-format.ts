// Hàm định dạng thuần của HUD (C10.2, C10.4): tỉ lệ thanh, phần trăm, chỉ số basis point, ping, kích thước và vị trí
// điểm trên mini-map. Không đọc store, không đụng DOM: HUD và cửa sổ Thông tin nhân vật gọi, unit test kiểm trực tiếp.
import { expBarRatio, isMapId, type PlayerStatsPayload } from '@dw/shared';
import { format } from '../../i18n/format';
import { vi } from '../../i18n/vi';

/** Bề rộng mini-map (CSS px); chiều cao = bề rộng × mapHeight / mapWidth, tối thiểu `MINIMAP_MIN_HEIGHT_PX`. */
export const MINIMAP_WIDTH_PX = 176;
export const MINIMAP_MIN_HEIGHT_PX = 24;

const PERCENT = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });
const DECIMAL_DIGITS = /^-?\d+$/;

/** Kẹp về 0..1; giá trị không hữu hạn → 0. */
export function clampRatio(ratio: number): number {
  if (!Number.isFinite(ratio) || ratio <= 0) return 0;
  return ratio >= 1 ? 1 : ratio;
}

/** Tỉ lệ thanh HP/KI = value / max, kẹp 0..1; max ≤ 0 → 0. */
export function barRatio(value: number, max: number): number {
  return max > 0 ? clampRatio(value / max) : 0;
}

/** Bề rộng phần đầy của thanh cho `style.width`. */
export function ratioWidth(ratio: number): string {
  return `${clampRatio(ratio) * 100}%`;
}

/** Giá trị `data-ratio` của `hud-exp-bar`: đúng 6 chữ số thập phân. */
export function ratioAttr(ratio: number): string {
  return clampRatio(ratio).toFixed(6);
}

/** Phần trăm hiển thị, làm tròn xuống tới 0,1 % để chỉ hiện "100" khi thanh đầy thật: 0.4567 → "45,6", 0.9999 → "99,9". */
export function percentText(ratio: number): string {
  // + 1e-9: bù sai số dấu phẩy động (0.29 × 1000 = 289.99999999999997) mà không làm tròn lên 0.9999 thành 100.
  return PERCENT.format(Math.floor(clampRatio(ratio) * 1000 + 1e-9) / 10);
}

/** Chuỗi BigInt thập phân → bigint; chuỗi hỏng (server lỗi) → `fallback`, không ném. */
export function parseBigIntOr(value: string, fallback: bigint): bigint {
  if (!DECIMAL_DIGITS.test(value)) return fallback;
  return BigInt(value);
}

export interface ExpBarView {
  readonly ratio: number;
  readonly percent: string;
}

/** Thanh EXP từ `player:stats` (PROTOCOL.md mục 5.13, D-37): công thức dùng chung `expBarRatio`, đầy ở MAX_LEVEL. */
export function expBarView(stats: Pick<PlayerStatsPayload, 'level' | 'exp' | 'expToNext'>): ExpBarView {
  const exp = parseBigIntOr(stats.exp, 0n);
  const expToNext = parseBigIntOr(stats.expToNext, exp);
  const ratio = expBarRatio(stats.level, exp, expToNext);
  return { ratio, percent: percentText(ratio) };
}

/** Chỉ số basis point → phần trăm hiển thị: 300 → "3%", 250 → "2,5%" (cùng cách màn tạo nhân vật). */
export function bpPercent(bp: number): string {
  return `${(bp / 100).toLocaleString('vi-VN')}%`;
}

/** Chuỗi số nguyên lớn (BigInt dạng chuỗi) → nhóm 3 chữ số bằng dấu chấm: "1234567" → "1.234.567". */
export function groupDigits(value: string): string {
  if (!DECIMAL_DIGITS.test(value)) return value;
  const negative = value.startsWith('-');
  const digits = negative ? value.slice(1) : value;
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return negative ? `-${grouped}` : grouped;
}

export interface PingView {
  readonly text: string;
  /** `data-value` của `hud-ping`: rỗng trước `time:pong` đầu tiên, sau đó đúng `pingMs` (A-229). */
  readonly value: string;
}

export function pingView(pingMs: number | null): PingView {
  if (pingMs === null || !Number.isFinite(pingMs)) return { text: vi.hud.pingUnknown, value: '' };
  return { text: format(vi.hud.ping, { ms: Math.round(pingMs) }), value: String(pingMs) };
}

/** Tên hiển thị của map theo `mapId` (A-221); mã lạ (server mới hơn) hiện nguyên mã. */
export function mapTitle(mapId: string): string {
  return isMapId(mapId) ? vi.maps[mapId] : mapId;
}

/** Chiều cao mini-map (CSS px) theo tỉ lệ map; kích thước hỏng → chiều cao tối thiểu. */
export function minimapHeight(mapWidth: number, mapHeight: number, width: number = MINIMAP_WIDTH_PX): number {
  if (!(mapWidth > 0) || !(mapHeight > 0)) return MINIMAP_MIN_HEIGHT_PX;
  return Math.max(MINIMAP_MIN_HEIGHT_PX, Math.round((width * mapHeight) / mapWidth));
}

/** Vị trí điểm trên mini-map theo phần trăm (kẹp 0..100) cho `left`/`top`. */
export function minimapPercent(value: number, size: number): string {
  return `${size > 0 ? clampRatio(value / size) * 100 : 0}%`;
}
