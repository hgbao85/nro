// Khoá loại trừ theo khoá chuỗi trong một tiến trình (vd. theo accountId: handshake, công cụ dev offline, gỡ LINKDEAD
// hết grace). Người chờ được phục vụ đúng thứ tự đến (FIFO); có thể đặt hạn chờ; khoá rảnh thì xoá khỏi bộ nhớ.

export class LockWaitTimeoutError extends Error {
  constructor(
    readonly key: string,
    readonly waitTimeoutMs: number,
  ) {
    super(`chờ khoá quá ${waitTimeoutMs} ms`);
    this.name = 'LockWaitTimeoutError';
  }
}

interface Waiter {
  grant(): void;
}

interface KeyState {
  /** Người chờ theo thứ tự đến; người đang giữ khoá không nằm trong đây. */
  readonly waiters: Waiter[];
}

export class KeyedMutex {
  private readonly states = new Map<string, KeyState>();

  /** Có ai đang giữ khoá `key` không. */
  isHeld(key: string): boolean {
    return this.states.has(key);
  }

  /**
   * Chạy `fn` khi giữ được khoá `key`; khoá luôn được nhả khi `fn` xong (kể cả lỗi). Hết `waitTimeoutMs` mà chưa tới
   * lượt → reject `LockWaitTimeoutError` (không chạy `fn`). Không đặt hạn thì chờ tới khi tới lượt.
   */
  async runExclusive<T>(key: string, fn: () => Promise<T>, waitTimeoutMs?: number): Promise<T> {
    await this.acquire(key, waitTimeoutMs);
    try {
      return await fn();
    } finally {
      this.release(key);
    }
  }

  private acquire(key: string, waitTimeoutMs: number | undefined): Promise<void> {
    const state = this.states.get(key);
    if (state === undefined) {
      this.states.set(key, { waiters: [] });
      return Promise.resolve();
    }
    return new Promise<void>((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout> | null = null;
      const waiter: Waiter = {
        grant: () => {
          if (timer !== null) clearTimeout(timer);
          resolve();
        },
      };
      state.waiters.push(waiter);
      if (waitTimeoutMs === undefined) return;
      const ms = Math.max(0, waitTimeoutMs);
      timer = setTimeout(() => {
        const i = state.waiters.indexOf(waiter);
        if (i >= 0) state.waiters.splice(i, 1);
        reject(new LockWaitTimeoutError(key, ms));
      }, ms);
      timer.unref();
    });
  }

  private release(key: string): void {
    const state = this.states.get(key);
    if (state === undefined) return;
    const next = state.waiters.shift();
    if (next === undefined) this.states.delete(key);
    else next.grant();
  }
}
