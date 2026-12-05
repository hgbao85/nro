// Những gì một người quan sát đã được gửi (PROTOCOL.md mục 6.3): tập eid trong tầm (`aoi`) và trạng thái gửi gần nhất
// của từng eid (`lastSent`) để tính delta/keyframe của `world:snapshot`. Đặt lại mỗi lần entity được kích hoạt.

export interface LastSent {
  x: number;
  y: number;
  anim: number;
  flags: number;
  tick: number;
}

export interface ClientView {
  aoi: Set<number>;
  lastSent: Map<number, LastSent>;
}

export function createClientView(): ClientView {
  return { aoi: new Set<number>(), lastSent: new Map<number, LastSent>() };
}

/** Quên mọi thứ đã gửi: lần outbound kế tiếp gửi lại `entity:spawn` cho toàn bộ AOI (mục 10.4). */
export function resetClientView(view: ClientView): void {
  view.aoi.clear();
  view.lastSent.clear();
}
