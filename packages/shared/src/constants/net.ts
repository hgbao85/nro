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
export const RECONNECT_DELAY_MS = 1_000; // RATE_LIMITED thiếu retryAfterMs: chờ 1 s + 0–500 ms (PROTOCOL.md mục 2.3)
// Lịch tự nối lại của client (D-55, PROTOCOL.md mục 1.4); t0 = lúc hẹn lần đầu sau welcome hoặc Thử lại, r ∈ [0, 1).
export const RECONNECT_GRACE_SLOTS_MS = [1_000, 3_000, 5_500, 8_000] as const; // lần n = 0..3: t0 + mốc n + r × 500
export const RECONNECT_SLOT_JITTER_MS = 500; // lệch ngẫu nhiên chỉ lên trên của mỗi mốc: 1–1,5; 3–3,5; 5,5–6; 8–8,5 s
export const RECONNECT_OPEN_TIMEOUT_MS = 3_000; // hạn mở engine (timeout của Manager) của lần theo mốc; lần khác 10 s
export const RECONNECT_DELAY_MAX_MS = 12_000; // lần n ≥ 4: 12–15 s sau lần hỏng; ≤ 8 lần trong mọi cửa sổ 60 s (D-28)
export const RECONNECT_RANDOMIZATION_FACTOR = 0.25; // lần n ≥ 4: × (1 + r × 0.25), chỉ lệch lên trên (A-216)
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
export const RENDER_TICK_MAX_AHEAD = 2; // chọn mẫu pong cho đích, xét lúc có sự kiện: đích > tick snapshot mới nhất + 2 → mẫu mới nhất (mục 7.4)
export const RENDER_TICK_MAX_BEHIND = 4; // chọn mẫu pong cho đích, xét lúc có sự kiện: đích < tick snapshot mới nhất − 4 → mẫu mới nhất (mục 7.4)
// Đồng hồ vẽ RenderClock (D-54, mục 7.4); đơn vị tick, tốc độ = tick vẽ / tick thật.
export const RENDER_CLOCK_FLOOR_TICKS = 0.5; // sàn: tick vẽ ≤ snapshot mới nhất − 0,5 → mẫu D-49 ≥ 1,5 × 50 = 75 ms
export const RENDER_CLOCK_BRAKE_TICKS = 0.7; // còn ≤ 0,7 tick dữ liệu (snapshot kế trễ 15 ms so với hạn) thì hãm
export const RENDER_CLOCK_BRAKE_RATE = 0.5; // tốc độ khi hãm: chạm sàn 35 ms sau hạn; nghẽn ≥ 35 ms đi đúng 25 ms
export const RENDER_CLOCK_CEIL_TICKS = 2.5; // trần áp lúc ghi nhận snapshot: tick vẽ ≥ tick − 2,5 → mẫu D-49 ≤ 125 ms
export const RENDER_CLOCK_CATCHUP_RATE = 1.5; // tốc độ khi tick vẽ chậm hơn đích: trễ λ ms bù xong trong 2λ ms
export const RENDER_CLOCK_SLOWDOWN_RATE = 0.5; // tốc độ khi tick vẽ nhanh hơn đích (đích lùi lúc đổi mẫu pong)
export const RENDER_CLOCK_TRUST_TICKS = 4; // |đích − tick vẽ| > 4 tick → bỏ qua đích, chạy tốc độ 1 trong dải sàn–trần
export const RENDER_CLOCK_ANCHOR_MARGIN_TICKS = 0.1; // neo lần đầu sau reset: kẹp đích vào [tick − 2,4; tick − 1,5]
