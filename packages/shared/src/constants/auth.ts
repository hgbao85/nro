// Giới hạn tài khoản và nhân vật dùng chung cho validate ở client và server
// (PROTOCOL.md mục 10, DATABASE.md mục 4.1 và 11.5, MASTER_SPEC.md Phần 3; D-12, D-13, D-15).

export const USERNAME_REGEX = /^[a-z0-9_]{4,20}$/; // luôn chữ thường, server không tự đổi (DATABASE.md mục 4.1)
export const USERNAME_MIN_LEN = 4;
export const USERNAME_MAX_LEN = 20;
export const PASSWORD_MIN_LEN = 8;
export const PASSWORD_MAX_LEN = 128;
export const EMAIL_MAX_LEN = 254;
export const CHARACTER_NAME_MIN_LEN = 3; // code point, sau NFC + trim (D-15)
export const CHARACTER_NAME_MAX_LEN = 16;
export const MAX_CHARACTERS_PER_ACCOUNT = 3; // env (D-15)
export const ACCESS_TOKEN_TTL_SEC = 900; // env (D-12)
export const REFRESH_TTL_REMEMBER_DAYS = 30; // env (D-12)
export const REFRESH_TTL_SESSION_HOURS = 12; // env (D-12)
export const RESET_TOKEN_TTL_MIN = 30; // env (D-13)
export const REFRESH_COOKIE_NAME = 'dw_rt';
export const REFRESH_COOKIE_PATH = '/api/auth';
export const REFRESH_TOKEN_VERSION = 'v1'; // dw_rt = v1.{sid}.{gen}.{nonce}.{mac} (D-43, PROTOCOL.md mục 10.4)
export const AUTH_REFRESH_LOCK_NAME = 'dw-auth-refresh'; // navigator.locks: các tab không refresh cùng lúc
