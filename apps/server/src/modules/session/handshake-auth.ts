// Đọc từng phần của `socket.handshake.auth` bằng schema của @dw/shared (PROTOCOL.md mục 2.1, 2.2): kiểm riêng để trả
// đúng mã lỗi theo thứ tự bước (phiên bản trước JWT, A-193). `auth` không phải object thường → mọi phần đều null.
import {
  HandshakeCharacterSchema,
  HandshakeTokenSchema,
  HandshakeVersionSchema,
  isVersionBelow,
  PROTOCOL_VERSION,
} from '@dw/shared';

export interface HandshakeVersion {
  protocolVersion: number;
  clientVersion: string;
}

function fieldOf(auth: unknown, key: string): unknown {
  if (typeof auth !== 'object' || auth === null || Array.isArray(auth)) return undefined;
  return Object.prototype.hasOwnProperty.call(auth, key) ? (auth as Record<string, unknown>)[key] : undefined;
}

export function parseHandshakeVersion(auth: unknown): HandshakeVersion | null {
  if (typeof auth !== 'object' || auth === null || Array.isArray(auth)) return null;
  const parsed = HandshakeVersionSchema.safeParse({
    protocolVersion: fieldOf(auth, 'protocolVersion'),
    clientVersion: fieldOf(auth, 'clientVersion'),
  });
  return parsed.success ? parsed.data : null;
}

export function parseHandshakeToken(auth: unknown): string | null {
  const parsed = HandshakeTokenSchema.safeParse(fieldOf(auth, 'token'));
  return parsed.success ? parsed.data : null;
}

export function parseHandshakeCharacter(auth: unknown): string | null {
  const parsed = HandshakeCharacterSchema.safeParse(fieldOf(auth, 'characterId'));
  return parsed.success ? parsed.data : null;
}

/** Bước 1: đúng PROTOCOL_VERSION và clientVersion không thấp hơn MIN_CLIENT_VERSION (A-194). */
export function isProtocolAccepted(v: HandshakeVersion, minClientVersion: string): boolean {
  return v.protocolVersion === PROTOCOL_VERSION && !isVersionBelow(v.clientVersion, minClientVersion);
}
