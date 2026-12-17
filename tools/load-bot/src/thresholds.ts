// Ngưỡng của lượt tải (D-05, A-34, NT1-37, NT1-38, P1-35). Chỉ đọc; không có ngưỡng nào nới so với tài liệu.
import { TICK_RATE } from '@dw/shared';
import { KB } from './stats';

/** tick 20 ± 1 Hz: mọi cửa sổ 10 s (định nghĩa cửa sổ của A-207) và trung bình cả lượt nằm trong [19, 21]. */
export const TICK_HZ_MIN = TICK_RATE - 1;
export const TICK_HZ_MAX = TICK_RATE + 1;
export const TICK_WINDOW_MS = 10_000;
/** Cửa sổ dài hơn TICK_WINDOW_MS + 2 × --poll-ms là đã gộp qua lần đọc metrics bị lỡ: thiếu số đo, không phải đạt. */
export const TICK_WINDOW_MAX_MISSED_POLLS = 2;
/** Thời gian tick p99 ≤ 25 ms (= TICK_SLOW_MS của server). */
export const TICK_P99_MAX_MS = 25;
/** ≤ 20 KB/s xuống mỗi client (D-05). */
export const DOWN_MAX_BYTES_PER_SEC = 20 * KB;
/** ≤ 3 KB/s lên mỗi client (đề xuất của đội dev, A-34). */
export const UP_MAX_BYTES_PER_SEC = 3 * KB;
/** FPS mọi cửa sổ 1 s: desktop ≥ 55 (D-05, NT1-38), mobile giả lập ≥ 30 (NT1-37). */
export const FPS_MIN_DESKTOP = 55;
export const FPS_MIN_MOBILE = 30;
/** Độ phủ của trình quan sát (A-380): đọc được ≥ --duration − 1 lần, lần đọc cuối ≤ 2 s trước khi hết cửa sổ đo. */
export const OBSERVER_MISSING_SAMPLES_MAX = 1;
export const OBSERVER_LAST_SAMPLE_MAX_MS = 2_000;
/** Số đo byte của server khớp số đo của bot ± 5 % (P1-35). */
export const AGREEMENT_MAX_REL_DIFF = 0.05;

// Chỉ tham khảo (không phải cổng): QA PERF-06, PERF-08 và nhịp snapshot.
export const INFO_OVERRUN_MAX = 0;
export const INFO_INPUT_QUEUE_P95_MAX = 1;
export const INFO_SNAPSHOTS_PER_SEC_MIN = TICK_RATE - 1;

/** Trình dựng hình WebGL bằng CPU: FPS đo trên đó không đại diện máy thật (A-353). */
export const SOFTWARE_RENDERER = /swiftshader|llvmpipe|software|microsoft basic render/i;
