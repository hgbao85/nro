// Xoá presence có điều kiện, nguyên tử (DATABASE.md mục 10.1, A-212): chỉ xoá hash `presence:acc:{accountId}` khi
// `socketId` trong hash còn là socket đang rời; chỉ ZREM nhân vật khỏi `online:chars` khi hash (sau bước trên) không
// còn trỏ tới đúng nhân vật đó (đăng nhập đè cùng nhân vật bằng socket mới thì nhân vật vẫn online).
// KEYS[1] = presence key, KEYS[2] = `online:chars`; ARGV[1] = socketId, ARGV[2] = characterId.
export const PRESENCE_REMOVE_LUA = `
if redis.call('HGET', KEYS[1], 'socketId') == ARGV[1] then
  redis.call('DEL', KEYS[1])
end
if redis.call('HGET', KEYS[1], 'characterId') ~= ARGV[2] then
  redis.call('ZREM', KEYS[2], ARGV[2])
end
return 1
`;

export const PRESENCE_REMOVE_COMMAND = 'dwPresenceRemove';
