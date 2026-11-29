// Thể hiện dùng chung của lớp mạng REST trong trình duyệt. Socket game (M3, game-socket.ts) dùng cùng `authClient`
// (`getAccessToken({ minValidityMs: 30_000 })`) và `handleRefreshFailure` (PROTOCOL.md mục 2.4).
import { sessionStore } from '../state/session-store';
import { ApiClient } from './api-client';
import { AuthClient } from './auth-client';
import { createApi } from './endpoints';
import type { FetchFn } from './http';
import { handleRefreshFailure } from './refresh-failure';
import { browserLockRunner } from './web-lock';

const browserFetch: FetchFn = (input, init) => fetch(input, init);

export const authClient = new AuthClient({
  fetchFn: browserFetch,
  sessionStore,
  runWithLock: browserLockRunner,
  onBackgroundFailure: handleRefreshFailure,
});

export const apiClient = new ApiClient({
  fetchFn: browserFetch,
  auth: authClient,
  onRefreshFailure: handleRefreshFailure,
  currentToken: () => sessionStore.getState().accessToken,
});

export const api = createApi(apiClient, authClient);
