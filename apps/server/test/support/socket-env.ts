// Ngưỡng rộng cho test socket `/game`: nhiều lần kết nối từ 127.0.0.1 trong một file không vướng giới hạn kết nối
// D-28 (60/phút/IP, 10/phút/tài khoản) hay lưới an toàn REST; test rate limit tự dựng app với ngưỡng nhỏ.
export const RELAXED_SOCKET_ENV: Readonly<Record<string, string>> = {
  RL_SOCKET_CONNECT_PER_MIN_PER_IP: '1000',
  RL_SOCKET_CONNECT_PER_MIN_PER_ACCOUNT: '1000',
  RL_API_PER_MIN_PER_IP: '10000',
};
