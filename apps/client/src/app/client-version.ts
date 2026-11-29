// Kiểm bản client trước khi đăng nhập (PROTOCOL.md mục 13 bước 2, ARCHITECTURE.md mục 6.2, A-183): so VITE_APP_VERSION
// với `minClientVersion` của GET /api/public/status theo semver x.y.z, và PROTOCOL_VERSION của bundle với
// `protocolVersion` của server — đúng hai điều kiện handshake socket (M3) kiểm lại (PROTOCOL_MISMATCH, mục 2.2 bước 1).
import { PROTOCOL_VERSION, type PublicStatusResponse } from '@dw/shared';

export const CLIENT_VERSION: string = import.meta.env.VITE_APP_VERSION;

const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)$/;

function parseSemver(version: string): readonly number[] | null {
  const match = SEMVER_RE.exec(version.trim());
  return match === null ? null : match.slice(1, 4).map(Number);
}

/** Âm / 0 / dương như khi so `a` với `b`; một trong hai sai dạng x.y.z → null. */
export function compareVersions(a: string, b: string): number | null {
  const left = parseSemver(a);
  const right = parseSemver(b);
  if (left === null || right === null) return null;
  for (let i = 0; i < 3; i += 1) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/** true khi `client` thấp hơn `minimum`. Sai dạng → false: client không tự chặn, handshake vẫn kiểm lại. */
export function isClientOutdated(client: string, minimum: string): boolean {
  const order = compareVersions(client, minimum);
  return order !== null && order < 0;
}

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
