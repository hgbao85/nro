// Hằng số chỉ của client (không phải hằng giao thức/vật lý của @dw/shared): hiển thị, chuyển map, tải map, nhạc.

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
