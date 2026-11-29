// Giả lập Redis lỗi chốc lát cho integration test: lần `multi().exec()` kế tiếp trên client bị reject như khi kết nối
// vừa đứt, các lần sau chạy bình thường (ARCHITECTURE.md mục 11.3: lỗi hạ tầng không mở đường né việc thu hồi phiên).
import type { ChainableCommander, Redis } from 'ioredis';
import { vi } from 'vitest';

export function failNextMultiExec(client: Redis): void {
  const original = client.multi.bind(client) as () => ChainableCommander;
  const broken = (): ChainableCommander => {
    const chain = original();
    chain.exec = () => Promise.reject(new Error('Connection is closed.'));
    return chain;
  };
  vi.spyOn(client, 'multi').mockImplementationOnce(broken as unknown as Redis['multi']);
}
