// Tuần tự hoá refresh giữa các tab bằng Web Locks API (ARCHITECTURE.md mục 7.a, PROTOCOL.md mục 10.5): server không
// có khoảng ân hạn, nên hai tab không bao giờ được gửi cùng một refresh token cùng lúc.

export interface LockRunOptions {
  /** Huỷ lúc chưa được cấp khoá: promise bị từ chối (`AbortError`), `task` không chạy. Đã cấp khoá thì vô tác dụng. */
  signal?: AbortSignal;
}

export type LockRunner = <T>(name: string, task: () => Promise<T>, options?: LockRunOptions) => Promise<T>;

type TaskOutcome<T> = { ok: true; value: T } | { ok: false; error: unknown };

function readLockManager(): LockManager | null {
  if (typeof navigator === 'undefined' || !('locks' in navigator)) return null;
  return navigator.locks;
}

/**
 * Chạy `task` khi đang giữ khoá `name` (độc quyền, mọi tab cùng origin). Trình duyệt không có Web Locks
 * (rất cũ) thì chạy thẳng: vẫn còn promise single-flight trong tab (auth-client.ts).
 */
export const browserLockRunner: LockRunner = async <T>(
  name: string,
  task: () => Promise<T>,
  options: LockRunOptions = {},
): Promise<T> => {
  const { signal } = options;
  const locks = readLockManager();
  if (locks === null) {
    if (signal?.aborted === true) throw new DOMException('Lock request aborted', 'AbortError');
    return task();
  }
  const box: { outcome?: TaskOutcome<T> } = {};
  await locks.request(name, signal !== undefined ? { signal } : {}, async () => {
    try {
      box.outcome = { ok: true, value: await task() };
    } catch (error) {
      box.outcome = { ok: false, error };
    }
  });
  const outcome = box.outcome;
  if (outcome === undefined) throw new Error('Web Lock không chạy tác vụ');
  if (!outcome.ok) throw outcome.error;
  return outcome.value;
};
