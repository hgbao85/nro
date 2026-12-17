// Tiện ích test cho AuthClient (QA-P1-14): khoá độc quyền giả cấp theo thứ tự xin như Web Lock cùng tên của trình duyệt
// (huỷ bằng `signal` lúc chưa được cấp thì từ chối `AbortError`, rời hàng chờ, tác vụ không chạy) và bộ AuthClient +
// ApiClient trên fetch giả, dùng session-store thật. Chỉ test import file này; mã chạy thật không dùng.
import { sessionStore } from '../../state/session-store';
import { ApiClient } from '../api-client';
import { AuthClient, REFRESH_PATH } from '../auth-client';
import { handleRefreshFailure } from '../refresh-failure';
import type { LockRunner, LockRunOptions } from '../web-lock';
import { createFakeFetch, type FakeRoute } from './fake-fetch';

export interface FifoLockState {
  /** Số tác vụ đang giữ khoá (0 hoặc 1). */
  held: number;
  /** Tên khoá theo thứ tự xin, kể cả lần bị huỷ. */
  names: string[];
}

export function createFifoLock(): { runWithLock: LockRunner; state: FifoLockState } {
  const state: FifoLockState = { held: 0, names: [] };
  const waiting: (() => void)[] = [];
  let busy = false;
  const release = (): void => {
    state.held -= 1;
    const next = waiting.shift();
    if (next === undefined) busy = false;
    else next();
  };
  const runWithLock: LockRunner = <T>(name: string, task: () => Promise<T>, options: LockRunOptions = {}) =>
    new Promise<T>((resolve, reject) => {
      state.names.push(name);
      const { signal } = options;
      const aborted = (): DOMException => new DOMException('Lock request aborted', 'AbortError');
      if (signal?.aborted === true) {
        reject(aborted());
        return;
      }
      const onAbort = (): void => {
        const index = waiting.indexOf(start);
        if (index >= 0) waiting.splice(index, 1);
        reject(aborted());
      };
      function start(): void {
        signal?.removeEventListener('abort', onAbort);
        state.held += 1;
        task().then(
          (value) => {
            release();
            resolve(value);
          },
          (error: unknown) => {
            release();
            reject(error);
          },
        );
      }
      if (!busy) {
        busy = true;
        start();
        return;
      }
      signal?.addEventListener('abort', onAbort, { once: true });
      waiting.push(start);
    });
  return { runWithLock, state };
}

export function setupAuthHarness(route: FakeRoute) {
  const { fetchFn, requests } = createFakeFetch(route);
  const { runWithLock, state: lock } = createFifoLock();
  const auth = new AuthClient({
    fetchFn,
    sessionStore,
    runWithLock,
    now: () => Date.now(),
    onBackgroundFailure: handleRefreshFailure,
  });
  const api = new ApiClient({
    fetchFn,
    auth,
    onRefreshFailure: handleRefreshFailure,
    currentToken: () => sessionStore.getState().accessToken,
  });
  const refreshes = () => requests.filter((r) => r.path === REFRESH_PATH);
  return { auth, api, requests, lock, runWithLock, refreshes };
}
