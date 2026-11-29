// Kết quả gần nhất của GET /api/public/status (bảo trì, thông báo — D-14, PROTOCOL.md mục 10.5).
import type { PublicStatusResponse } from '@dw/shared';
import { createStore, type StoreApi } from 'zustand/vanilla';

export interface StatusState {
  status: PublicStatusResponse | null;
  /** Thời điểm tải thành công gần nhất theo đồng hồ của tab (epoch ms). */
  fetchedAt: number | null;
}

export interface StatusActions {
  setStatus(status: PublicStatusResponse, fetchedAt: number): void;
}

export type StatusStoreState = StatusState & StatusActions;
export type StatusStore = StoreApi<StatusStoreState>;

export function createStatusStore(): StatusStore {
  return createStore<StatusStoreState>()((set) => ({
    status: null,
    fetchedAt: null,
    setStatus: (status, fetchedAt) => set({ status, fetchedAt }),
  }));
}

export const statusStore = createStatusStore();
