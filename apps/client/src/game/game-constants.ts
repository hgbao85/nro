// Hằng số chỉ của client (không phải hằng giao thức/vật lý của @dw/shared): hiển thị, chuyển map, tải map, nhạc,
// nội suy người chơi khác và pool view.
import { INTERP_DELAY_MS, MAP_INSTANCE_CAPACITY, TICK_MS, TILE_SIZE } from '@dw/shared';

/** Trần devicePixelRatio (ARCHITECTURE.md mục 18): canvas nội bộ = kích thước CSS × min(DPR, 2). */
export const DPR_MAX = 2;

/** Thời gian fade-out/fade-in khi chuyển map (ARCHITECTURE.md mục 6.4, 6.5). */
export const TRANSITION_FADE_MS = 300;

/** Số lần thử tải file `.tmj` của một map và khoảng cách giữa hai lần thử (C5.4). */
export const TMJ_FETCH_ATTEMPTS = 3;
export const TMJ_FETCH_RETRY_MS = 1_000;

/** Đổi nhạc nền: bài cũ giảm âm về 0 trong 300 ms rồi dừng (A-218). */
export const MUSIC_SWITCH_RAMP_MS = 300;

/**
 * Sinh mẫu nhạc nền theo lát (A-257, `game/audio/synth-slices.ts`) trong thời gian rảnh của trình duyệt; trang bận
 * không có thời gian rảnh thì sau AUDIO_SYNTH_IDLE_TIMEOUT_MS vẫn chạy một lát. AUDIO_SYNTH_SLICE_MS là ngân sách,
 * không phải trần: đồng hồ chỉ được kiểm sau mỗi bước AUDIO_SYNTH_STEP_UNITS mẫu và lát nào cũng làm ít nhất một bước,
 * nên một lát có thể vượt ngân sách tới một bước (đo bằng bộ sinh thật trong Node: lát dài nhất ~5,3 ms); lát cuối còn
 * chép mẫu vào AudioBuffer (`toAudioBuffer`) rồi bắt đầu phát.
 */
export const AUDIO_SYNTH_SLICE_MS = 4;
export const AUDIO_SYNTH_STEP_UNITS = 2_048;
export const AUDIO_SYNTH_IDLE_TIMEOUT_MS = 50;

/**
 * Nhịp vẽ (A-271, `frame-pacer.ts`): màn có tần số làm tươi Hz vẽ mỗi n lượt rAF một lần,
 * n = max(1, floor(Hz / RENDER_TARGET_FPS + FRAME_PACER_STRIDE_TOLERANCE)); n đang dùng chỉ đổi khi Hz / 60 lệch khỏi
 * khoảng của nó quá FRAME_PACER_STRIDE_HYSTERESIS. Kết quả: màn tới ≈ 113 Hz vẽ mọi khung, 120 Hz → 60, 144 Hz → 72,
 * 165 Hz → 82,5, 240 Hz → 60 khung/giây (nhịp đều). Hz ước lượng từ trung vị FRAME_PACER_SAMPLES khoảng cách rAF gần
 * nhất. Dự đoán dùng bước 50 ms riêng nên không phụ thuộc các số này.
 */
export const RENDER_TARGET_FPS = 60;
export const FRAME_PACER_STRIDE_TOLERANCE = 0.15;
export const FRAME_PACER_STRIDE_HYSTERESIS = 0.05;
export const FRAME_PACER_SAMPLES = 30;

/** Ngoại suy tối đa 100 ms khi bộ đệm cạn, sau đó đứng yên (PROTOCOL §7.5). */
export const INTERP_EXTRAPOLATE_MAX_TICKS = INTERP_DELAY_MS / TICK_MS; // = 2
/** Hai mẫu lệch quá 3 tile thì không nội suy mà đặt thẳng (PROTOCOL §7.5). */
export const INTERP_TELEPORT_PX = 3 * TILE_SIZE; // 96
/**
 * Đồng hồ vẽ vừa nhảy tới trần (D-54, PROTOCOL §7.5) mà đích của một entity đổi quá ngần này giữa 2 frame: hình giữ chỗ
 * vừa vẽ rồi trượt về đích trong RECONCILE_SMOOTH_MS; ≤ 30 px vẽ thẳng, nên với cú nhảy tới 2 tick người chạy vẫn giữ
 * được lệch (D-01 d).
 */
export const CLOCK_JUMP_SMOOTH_PX = TILE_SIZE - 2; // 30
/** Pool view người chơi khác (ARCHITECTURE.md mục 18: cấp sẵn 32, tối đa MAP_INSTANCE_CAPACITY). */
export const ENTITY_VIEW_PREALLOC = 32;
export const ENTITY_VIEW_POOL_MAX = MAP_INSTANCE_CAPACITY; // 50
/** Số texture nhân vật được SINH mới mỗi frame (texture đã có trong cache lấy ngay). */
export const CHARACTER_TEXTURE_BUILDS_PER_FRAME = 2;
/** Entity LINKDEAD vẽ mờ (A-306). */
export const LINKDEAD_ALPHA = 0.5;
