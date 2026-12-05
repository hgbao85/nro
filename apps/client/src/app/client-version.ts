// Kiểm bản client trước khi đăng nhập (PROTOCOL.md mục 13 bước 2, ARCHITECTURE.md mục 6.2, A-183): so VITE_APP_VERSION
// với `minClientVersion` của GET /api/public/status theo x.y.z, và PROTOCOL_VERSION của bundle với `protocolVersion` của
// server — đúng hai điều kiện handshake socket kiểm lại (PROTOCOL_MISMATCH, mục 2.2 bước 1). Hàm so phiên bản là bản
// dùng chung duy nhất của @dw/shared (A-194), handshake ở server cũng dùng nó.
import { isVersionBelow, PROTOCOL_VERSION, type PublicStatusResponse } from '@dw/shared';

export { compareVersions } from '@dw/shared';

/** Bản của bundle này; cũng là `clientVersion` gửi trong handshake socket (PROTOCOL.md mục 2.1). */
export const CLIENT_VERSION: string = import.meta.env.VITE_APP_VERSION;

/** true khi `client` thấp hơn `minimum`. Sai dạng → false: client không tự chặn, handshake vẫn kiểm lại. */
export const isClientOutdated: (client: string, minimum: string) => boolean = isVersionBelow;

export interface BundleVersion {
  version: string;
  protocolVersion: number;
}

const THIS_BUNDLE: BundleVersion = { version: CLIENT_VERSION, protocolVersion: PROTOCOL_VERSION };

/** true khi bundle này phải tải lại: khác `protocolVersion` của server, hoặc thấp hơn `minClientVersion`. */
export function isBundleOutdated(
  server: Pick<PublicStatusResponse, 'protocolVersion' | 'minClientVersion'>,
  bundle: BundleVersion = THIS_BUNDLE,
): boolean {
  return server.protocolVersion !== bundle.protocolVersion || isClientOutdated(bundle.version, server.minClientVersion);
}
