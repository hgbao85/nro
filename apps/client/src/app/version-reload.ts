// Tải lại trang đúng một lần khi đã có bản client mới (PROTOCOL.md mục 2.3 và 13, A-183, A-223): cờ sessionStorage
// `dw:reloaded-for-version` chống vòng lặp tải lại. Giá trị cờ là NGUỒN đã gây lần tải lại: `boot` (Boot thấy bundle cũ
// hơn `minClientVersion` hoặc khác `protocolVersion` của server), `handshake` (connect_error PROTOCOL_MISMATCH) hay `map`
// (`mapVersion` của `map:enter` khác `version` của `.tmj` đã bundle). Đã có cờ (nguồn nào cũng vậy) → không tự tải lại
// nữa, gọi bên hiện màn báo lỗi. Mỗi nguồn chỉ xoá cờ CỦA MÌNH khi kiểm đạt (Boot: kiểm bản đạt; handshake: sau
// `session:welcome`; map: dựng xong một map có version khớp), nên lần lỗi thứ hai luôn tới được màn báo lỗi. `map` không
// dùng chung cờ `handshake` vì cờ đó bị xoá ở `session:welcome`, trước `map:enter` (sẽ thành vòng lặp tải lại).
export const VERSION_RELOAD_FLAG = 'dw:reloaded-for-version';

export type VersionReloadSource = 'boot' | 'handshake' | 'map';

export type FlagStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface VersionReloadDeps {
  storage: FlagStorage | null;
  reload: () => void;
}

function browserStorage(): FlagStorage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null; // bị chặn (chế độ riêng tư, chính sách trình duyệt)
  }
}

const browserDeps = (): VersionReloadDeps => ({ storage: browserStorage(), reload: () => window.location.reload() });

/**
 * Tải lại nếu tab này chưa tải lại lần nào vì bản mới (cờ trống); ghi `source` vào cờ. Trả true khi đã gọi tải lại.
 * Không có sessionStorage → không tải lại (không chống được vòng lặp).
 */
export function reloadOnceForNewVersion(source: VersionReloadSource, deps: VersionReloadDeps = browserDeps()): boolean {
  const { storage } = deps;
  if (storage === null) return false;
  try {
    if (storage.getItem(VERSION_RELOAD_FLAG) !== null) return false;
    storage.setItem(VERSION_RELOAD_FLAG, source);
  } catch {
    return false;
  }
  deps.reload();
  return true;
}

/** Kiểm của `source` đã đạt: xoá cờ nếu chính `source` đặt, để lần nâng bản sau lại được tự tải lại. */
export function clearVersionReloadFlag(
  source: VersionReloadSource,
  storage: FlagStorage | null = browserStorage(),
): void {
  try {
    if (storage?.getItem(VERSION_RELOAD_FLAG) === source) storage.removeItem(VERSION_RELOAD_FLAG);
  } catch {
    // không xoá được cờ: lần nâng bản sau chỉ hiện màn báo lỗi thay vì tự tải lại
  }
}
