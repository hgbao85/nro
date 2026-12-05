// Hằng nội bộ của module world (ARCHITECTURE.md mục 8, 10.1, 11.3, 16). Không phải thông số env (D-17), không phải
// hằng giao thức dùng chung với client (những hằng đó ở `@dw/shared`).

/** Tối đa số tick chạy dồn trong một lần scheduler thức dậy; chậm hơn thì bỏ tick (AR-24). */
export const MAX_CATCH_UP_TICKS = 3;
/** Tick lâu hơn ngưỡng này → log `tick.slow` (D-05). */
export const TICK_SLOW_MS = 25;
/** Tick lâu hơn ngưỡng này → đếm `tick.overrun` + log `tick.overrun` (D-05). */
export const TICK_OVERRUN_MS = 50;
/** `tick.slow` ghi tối đa 1 dòng mỗi khoảng này, kèm số lần (A-207). */
export const TICK_SLOW_LOG_MIN_INTERVAL_MS = 1_000;
/** Bộ đệm ghi engine.io của một socket quá số packet này thì bỏ snapshot tick đó (ARCHITECTURE.md mục 8.2 bước 4b). */
export const SNAPSHOT_BACKPRESSURE_PACKETS = 20;
/** Khu số ≥ 2 trống liên tục quá thời gian này thì bị huỷ (AR-11). */
export const INSTANCE_EMPTY_REAP_MS = 60_000;
/** Housekeeping (IDLE_TIMEOUT, huỷ khu trống) chạy mỗi N tick (ARCHITECTURE.md mục 8.2 bước 6). */
export const HOUSEKEEPING_EVERY_TICKS = 20;
/** `ttlMs` của `system:notice` cảnh báo cổng (D-38, A-203). */
export const PORTAL_NOTICE_TTL_MS = 4_000;
/** Số thời lượng tick gần nhất giữ trong histogram (p50/p95/p99, mục 16.2). */
export const TICK_HISTOGRAM_SIZE = 200;
/** Số lệnh ghi DB song song của PersistenceService khi chạy bình thường (ARCHITECTURE.md mục 8.5). */
export const PERSIST_CONCURRENCY = 4;
/** Số lệnh ghi DB song song của `flushAll` lúc tắt server (ARCHITECTURE.md mục 8.6). */
export const FLUSH_CONCURRENCY = 10;
/** Backoff thử lại khi ghi lỗi: 1 s → 2 s → 4 s … tối đa 30 s, jitter ±20 % (ARCHITECTURE.md mục 11.3). */
export const PERSIST_RETRY_MIN_MS = 1_000;
export const PERSIST_RETRY_MAX_MS = 30_000;
