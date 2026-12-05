// So phiên bản client dạng x.y.z (PROTOCOL.md mục 2.2 bước 1, mục 13 bước 2; A-183, A-194).
// Một cài đặt duy nhất cho handshake socket (server) và màn Boot (client).

const VERSION_RE = /^(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.]+)?$/;

/** `x.y.z` kèm hậu tố `-…` tuỳ chọn (cùng dạng `HandshakeVersionSchema` nhận); hậu tố bị bỏ qua. Sai dạng → null. */
export function parseVersionCore(version: string): readonly [number, number, number] | null {
  const match = VERSION_RE.exec(version.trim());
  if (match === null) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/** Âm / 0 / dương như khi so `a` với `b` theo phần số; một trong hai sai dạng → null ('1.0' với '1.0.0' → null). */
export function compareVersions(a: string, b: string): number | null {
  const left = parseVersionCore(a);
  const right = parseVersionCore(b);
  if (left === null || right === null) return null;
  for (let i = 0; i < 3; i += 1) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/** true khi `version` thấp hơn `minimum`; sai dạng → false (handshake và Boot không chặn vì dữ liệu sai dạng). */
export function isVersionBelow(version: string, minimum: string): boolean {
  const order = compareVersions(version, minimum);
  return order !== null && order < 0;
}
