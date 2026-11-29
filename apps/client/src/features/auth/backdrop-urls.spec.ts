// A-188: bộ nạp hình nền chỉ nhờ worker một lần mỗi trang, mọi lỗi đều thành null (chỉ còn nền trời CSS), không reject.
// Đường thành công (canvas + toBlob trong trình duyệt thật) được kiểm ở e2e/layout.spec.ts trên cả ba trình duyệt.
import { describe, expect, it, vi } from 'vitest';
import { createBackdropLoader } from './backdrop-urls';

/** Worker giả: ghi lại postMessage/terminate, test tự quyết định trả lời gì. */
class FakeWorker {
  onmessage: ((event: MessageEvent<unknown>) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  readonly posted: unknown[] = [];
  terminated = false;

  constructor(private readonly reply: (worker: FakeWorker) => void) {}

  postMessage(message: unknown): void {
    this.posted.push(message);
    queueMicrotask(() => this.reply(this));
  }

  terminate(): void {
    this.terminated = true;
  }

  asWorker(): Worker {
    return this as unknown as Worker;
  }
}

describe('createBackdropLoader', () => {
  it('trình duyệt không có Worker → null, không lỗi', async () => {
    const loader = createBackdropLoader(() => null);
    await expect(loader.load()).resolves.toBeNull();
    expect(loader.current()).toBeNull();
  });

  it('tin nhắn sai dạng → null và worker bị dừng', async () => {
    const worker = new FakeWorker((w) => w.onmessage?.(new MessageEvent('message', { data: { far: 1 } })));
    const loader = createBackdropLoader(() => worker.asWorker());
    await expect(loader.load()).resolves.toBeNull();
    expect(worker.posted).toHaveLength(1);
    expect(worker.terminated).toBe(true);
  });

  it('worker lỗi (vd. không nạp được module) → null và worker bị dừng', async () => {
    const worker = new FakeWorker((w) => w.onerror?.(new Event('error')));
    const loader = createBackdropLoader(() => worker.asWorker());
    await expect(loader.load()).resolves.toBeNull();
    expect(worker.terminated).toBe(true);
  });

  it('tạo worker ném lỗi → null, không reject', async () => {
    const loader = createBackdropLoader(() => {
      throw new Error('blocked');
    });
    await expect(loader.load()).resolves.toBeNull();
  });

  it('mọi lần gọi dùng chung một lần sinh', async () => {
    const factory = vi.fn(() => null);
    const loader = createBackdropLoader(factory);
    const first = loader.load();
    expect(loader.load()).toBe(first);
    await first;
    expect(factory).toHaveBeenCalledTimes(1);
  });
});
