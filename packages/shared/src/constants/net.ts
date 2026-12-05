// Giao thức, rate limit, AOI — giá trị theo PROTOCOL.md mục 4 (P1-07).
// Giá trị ghi "env" được server đọc lại từ biến môi trường cùng tên (D-17);
// client nhận giá trị thực qua `session:welcome`.

export const PROTOCOL_VERSION = 1;
export const SOCKET_NAMESPACE = '/game';
export const SOCKET_PATH = '/socket.io';
export const SOCKET_MAX_PAYLOAD_BYTES = 1024; // env (D-08)
export const SNAPSHOT_EVERY_N_TICKS = 1; // env (D-09): 20 snapshot/s
export const SNAPSHOT_KEYFRAME_TICKS = 20; // mỗi entity gửi lại ≥ 1 lần/s
export const INTERP_DELAY_MS = 100; // = 2 tick (D-01)
export const PING_INTERVAL_MS = 2_000; // chu kỳ time:ping
export const CLOCK_SYNC_SAMPLES = 10;
export const INPUT_MAX_PER_SEC = 30; // env; số token nạp mỗi giây của bucket move:input (D-08, D-35)
export const INPUT_BUCKET_CAPACITY = 60; // sức chứa token bucket mỗi socket (D-35)
export const INPUT_QUEUE_MAX = 20; // 1 s input; tràn thì bỏ input cũ nhất, không error, không vi phạm (D-35)
export const MAX_INPUTS_PER_TICK = 3; // số input tối đa được xử lý mỗi tick, kể cả input bị bỏ (D-35)
export const INPUT_BUDGET_MAX = 25; // trần ngân sách thời gian di chuyển (D-35)
export const INPUT_BUDGET_START = 5; // ngân sách khi vào map (D-35)
export const INPUT_STALL_MAX_TICKS = 10; // thiếu input thì không step tối đa 10 tick, sau đó bước trung tính (D-35)
export const INPUT_OVER_BUDGET_GRACE_MS = 2_000; // vượt ngân sách liên tục quá 2 s → vi phạm INPUT_OVER_BUDGET (D-35)
export const INPUT_OVER_BUDGET_GAP_MS = 1_000; // chuỗi vượt ngân sách đứt khi 1 s không có lần bỏ nào (PROTOCOL.md mục 7.2)
export const INPUT_SEQ_MAX = 4_294_967_295; // uint32; seq chỉ cần tăng ngặt, không giới hạn bước nhảy (PROTOCOL.md mục 7.1)
export const CLIENT_MAX_STEPS_PER_FRAME = 4;
export const RECONCILE_IGNORE_PX = 0.5;
export const RECONCILE_SNAP_PX = 64;
export const RECONCILE_SMOOTH_MS = 100;
export const RECONNECT_GRACE_MS = 10_000; // env (D-10)
export const RECONNECT_DELAY_MS = 1_000; // backoff tự kết nối lại của client (PROTOCOL.md mục 1.4)
export const RECONNECT_DELAY_MAX_MS = 10_000; // trần backoff: ≈ 3 lần thử trong grace 10 s, ≤ 8 lần/phút < 10/phút (D-28)
export const RECONNECT_RANDOMIZATION_FACTOR = 0.5; // ngẫu nhiên hoá backoff, chỉ lệch lên × (1 + r × 0.5) (PROTOCOL.md mục 1.4, A-216)
export const VIOLATION_KICK_COUNT = 10; // env
export const VIOLATION_WINDOW_MS = 10_000; // env
export const ERROR_EMIT_MIN_INTERVAL_MS = 1_000;
export const ACK_TIMEOUT_MS = 5_000;
export const CHAT_MAX_LEN = 200; // env (D-11), đếm theo code point sau chuẩn hoá
export const CHAT_RAW_MAX_LEN = 400; // giới hạn thô (UTF-16 code unit) trong zod
export const CHAT_RATE_COUNT = 5; // env (D-11)
export const CHAT_RATE_WINDOW_MS = 10_000; // env (D-11)
export const AOI_RADIUS_X = 1000; // env (D-09): vào tầm khi |dx| ≤ 1000 và |dy| ≤ 700
export const AOI_RADIUS_Y = 700; // env
export const AOI_HYSTERESIS_PX = 200; // env: ra tầm khi |dx| > 1200 hoặc |dy| > 900
export const AOI_CELL_SIZE = 512;
export const MAP_READY_BURST = 2; // sức chứa token bucket map:ready của server (PROTOCOL.md mục 9)
export const MAP_READY_PER_SEC = 2; // số token nạp mỗi giây
export const TIME_PING_BURST = 3; // sức chứa bucket time:ping của server, cũng là số ping client gửi dồn sau session:welcome (mục 5.6, 9)
export const TIME_PING_PER_SEC = 1; // số token nạp mỗi giây
export const PING_BURST_GAP_MS = 300; // khoảng cách giữa TIME_PING_BURST ping đầu sau session:welcome (mục 5.6)
export const PING_MEDIAN_SAMPLES = 5; // pingMs = trung vị rtt của 5 mẫu thật gần nhất (mục 7.3)
export const CLOCK_SAMPLE_MAX_RTT_MS = 10_000; // rtt < 0 hoặc > 10 s → bỏ mẫu (mục 7.3)
export const RENDER_TICK_MAX_AHEAD = 2; // renderTick > tick snapshot mới nhất + 2 → neo lại theo mẫu mới nhất (mục 7.4)
export const RENDER_TICK_MAX_BEHIND = 4; // renderTick < tick snapshot mới nhất − 4 → neo lại (mục 7.4)
