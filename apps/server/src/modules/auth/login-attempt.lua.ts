// Script Lua của khoá tạm đăng nhập (D-13, A-180; DATABASE.md mục 10.1), mỗi bước nguyên tử trên Redis. Tách hai bộ
// đếm: `auth:fail:acc:…` = số lần SAI đã xác nhận trong cửa sổ cố định tính từ lần sai đầu; `auth:try:acc:…` = số lần
// thử đã giữ chỗ và còn đang verify. Lần thử chỉ được giữ chỗ khi (sai + đang verify) < LOGIN_MAX_FAILS, nên một loạt
// request song song không kiểm được quá LOGIN_MAX_FAILS mật khẩu, còn lần đăng nhập đúng không bao giờ bị tính là sai.
// Bất biến (sai + đang verify) ≤ LOGIN_MAX_FAILS chỉ đúng khi mọi chỗ được trả TRƯỚC khi `auth:try` có thể hết hạn:
// LoginLockoutService bỏ kết quả của lần verify quá LOGIN_VERIFY_DEADLINE_MS (< TTL giữ chỗ) và không gọi script nào.
// KEYS (mọi script): [1] = `auth:fail:acc:…`, [2] = `auth:lock:acc:…`, [3] = `auth:try:acc:…`.

/** Trả chỗ đã giữ: bộ đếm đang verify giảm 1, về 0 (hoặc âm vì key đã hết hạn) thì xoá. */
const RELEASE_TRY = `
local left = redis.call('DECR', KEYS[3])
if left <= 0 then redis.call('DEL', KEYS[3]) end
`;

/** Đang khoá (có key khoá, còn TTL hoặc không TTL)? */
const LOCK_PTTL = `
local pttl = redis.call('PTTL', KEYS[2])
local locked = pttl > 0 or pttl == -1
`;

/**
 * Giữ chỗ trước khi băm argon2id. ARGV[1] = LOGIN_MAX_FAILS, ARGV[2] = TTL (ms) của bộ đếm đang verify (làm mới mỗi
 * lần giữ chỗ). Trả { 0, PTTL khoá } khi đang khoá; { 2, sai + đang verify } khi đã đủ chỗ; { 1, sai + đang verify }
 * (kể cả lần này) khi giữ chỗ được.
 */
export const RESERVE_ATTEMPT_LUA = `${LOCK_PTTL}
if locked then return {0, pttl} end
local used = (tonumber(redis.call('GET', KEYS[1]) or '0') or 0) + (tonumber(redis.call('GET', KEYS[3]) or '0') or 0)
if used >= tonumber(ARGV[1]) then return {2, used} end
redis.call('INCR', KEYS[3])
redis.call('PEXPIRE', KEYS[3], ARGV[2])
return {1, used + 1}
`;

/**
 * Lần thử đã giữ chỗ bị sai: trả chỗ, đếm sai (`SET fail 0 EX window NX` + `INCR`: TTL chỉ đặt ở lần sai đầu), lần sai
 * thứ LOGIN_MAX_FAILS thì đặt khoá và xoá bộ đếm sai. ARGV[1] = cửa sổ (giây), ARGV[2] = LOGIN_MAX_FAILS, ARGV[3] =
 * thời gian khoá (giây). Trả { 1, số lần sai } khi chưa khoá; { 2, số lần sai } khi lần sai này vừa đặt khoá; đã khoá
 * sẵn (bất biến bị phá, vd. Redis mất dữ liệu giữa chừng) thì không đếm thêm, trả { 0, PTTL khoá }.
 */
export const RECORD_FAILURE_LUA = `${RELEASE_TRY}${LOCK_PTTL}
if locked then return {0, pttl} end
redis.call('SET', KEYS[1], '0', 'EX', ARGV[1], 'NX')
local fails = redis.call('INCR', KEYS[1])
if fails >= tonumber(ARGV[2]) then
  redis.call('SET', KEYS[2], '1', 'EX', ARGV[3])
  redis.call('DEL', KEYS[1])
  return {2, fails}
end
return {1, fails}
`;

/**
 * Lần thử đã giữ chỗ đúng mật khẩu: trả chỗ và xoá bộ đếm sai (D-13), trả { 1, 0 }. Đã khoá sẵn thì vẫn tôn trọng khoá
 * (cùng phản hồi với lần sai lúc đang khoá, không lộ mật khẩu đúng hay sai): trả { 0, PTTL khoá }.
 */
export const RECORD_SUCCESS_LUA = `${RELEASE_TRY}${LOCK_PTTL}
if locked then return {0, pttl} end
redis.call('DEL', KEYS[1])
return {1, 0}
`;

/** Lần thử đã giữ chỗ dừng giữa chừng (verify ném lỗi): chỉ trả chỗ. */
export const RELEASE_ATTEMPT_LUA = `${RELEASE_TRY}
return 1
`;

export type ReserveReply =
  { kind: 'locked'; pttlMs: number } | { kind: 'busy'; used: number } | { kind: 'reserved'; used: number };

/** Phản hồi của RECORD_FAILURE_LUA / RECORD_SUCCESS_LUA (lần đúng luôn có `failCount` 0, `lockedNow` false). */
export type SettleReply =
  { kind: 'locked'; pttlMs: number } | { kind: 'counted'; failCount: number; lockedNow: boolean };

/** Phản hồi `{ số, số }` của script → cặp số có kiểm tra (không tin dữ liệu ngoài tiến trình). */
export function parsePair(reply: unknown): readonly [number, number] {
  if (!Array.isArray(reply) || reply.length !== 2 || !reply.every((v) => typeof v === 'number')) {
    throw new Error('login attempt: phản hồi Redis không hợp lệ');
  }
  return reply as [number, number];
}

export function parseReserveReply(reply: unknown): ReserveReply {
  const [state, value] = parsePair(reply);
  if (state === 0) return { kind: 'locked', pttlMs: value };
  return state === 2 ? { kind: 'busy', used: value } : { kind: 'reserved', used: value };
}

export function parseSettleReply(reply: unknown): SettleReply {
  const [state, value] = parsePair(reply);
  if (state === 0) return { kind: 'locked', pttlMs: value };
  return { kind: 'counted', failCount: value, lockedNow: state === 2 };
}
