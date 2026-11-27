// Rate limit cửa sổ trượt trên sorted set `rl:{scope}:{key}` (ARCHITECTURE.md mục 11.2, PROTOCOL.md mục 9):
// ZREMRANGEBYSCORE + ZCARD + ZADD + PEXPIRE chạy nguyên tử trong một script Lua.
// Thời gian lấy từ lệnh TIME của Redis để nhiều tiến trình dùng chung một đồng hồ.
// KEYS[1] = key; ARGV[1] = độ dài cửa sổ (ms); ARGV[2] = ngưỡng; ARGV[3] = chuỗi ngẫu nhiên làm member duy nhất.
// Trả { allowed (1|0), số lượt trong cửa sổ, retryAfterMs (0 khi allowed) }. Lượt bị từ chối không được ghi.
export const SLIDING_WINDOW_LUA = `
local key = KEYS[1]
local window = tonumber(ARGV[1])
local limit = tonumber(ARGV[2])
local t = redis.call('TIME')
local now = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)
redis.call('ZREMRANGEBYSCORE', key, '-inf', now - window)
local count = redis.call('ZCARD', key)
if count >= limit then
  local retry = window
  local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
  if oldest[2] then retry = tonumber(oldest[2]) + window - now end
  if retry < 1 then retry = 1 end
  return {0, count, retry}
end
redis.call('ZADD', key, now, now .. '-' .. ARGV[3])
redis.call('PEXPIRE', key, window)
return {1, count + 1, 0}
`;

export const SLIDING_WINDOW_COMMAND = 'dwSlidingWindow';

export interface SlidingWindowResult {
  allowed: boolean;
  count: number;
  retryAfterMs: number;
}

/** Kết quả thô của script → kiểu có kiểm tra (không tin dữ liệu ngoài tiến trình). */
export function parseSlidingWindowReply(reply: unknown): SlidingWindowResult {
  if (!Array.isArray(reply) || reply.length !== 3 || !reply.every((v) => typeof v === 'number')) {
    throw new Error('sliding window: phản hồi Redis không hợp lệ');
  }
  const [allowed, count, retryAfterMs] = reply as [number, number, number];
  return { allowed: allowed === 1, count, retryAfterMs };
}
