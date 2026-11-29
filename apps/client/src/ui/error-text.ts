// Lỗi bất kỳ từ lớp mạng → câu tiếng Việt để hiển thị. Lỗi đã được xử lý bằng cách đổi màn (`handled`) → null.
import { errorText } from '../i18n/format';
import { ApiRequestError, type ClientErrorCode } from '../net/http';

export function errorCodeOf(err: unknown): ClientErrorCode {
  return err instanceof ApiRequestError ? err.code : 'NETWORK';
}

export function describeError(err: unknown): string | null {
  if (err instanceof ApiRequestError && err.handled) return null;
  return errorText(errorCodeOf(err));
}
