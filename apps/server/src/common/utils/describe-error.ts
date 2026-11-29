/** Mô tả ngắn một lỗi để log (không stack): message, hoặc mã hệ thống (ECONNREFUSED...), hoặc tên lớp lỗi.
 *  Node 22 kết nối `localhost` theo cả IPv4/IPv6 nên lỗi kết nối có thể là AggregateError với message rỗng. */
export function describeError(err: unknown): string {
  if (!(err instanceof Error)) return typeof err === 'string' ? err : 'unknown';
  if (err.message.length > 0) return err.message;
  const code = (err as { code?: unknown }).code;
  if (typeof code === 'string') return code;
  if (err instanceof AggregateError) {
    const inner = err.errors.map((e) => describeError(e)).filter((s) => s !== 'unknown');
    if (inner.length > 0) return [...new Set(inner)].join('; ');
  }
  return err.name;
}

/** Như `describeError` nhưng KHÔNG dùng `message` (message của SMTP/DB có thể chứa email hay dữ liệu người dùng, A-59;
 *  vd. nodemailer nối phản hồi RCPT TO có địa chỉ vào message): tên lớp lỗi + `code` + `responseCode` nếu có. */
export function describeErrorKind(err: unknown): string {
  if (!(err instanceof Error)) return 'unknown';
  const { code, responseCode } = err as { code?: unknown; responseCode?: unknown };
  const parts = [err.name];
  if (typeof code === 'string' || typeof code === 'number') parts.push(String(code));
  if (typeof responseCode === 'number') parts.push(String(responseCode));
  return parts.join(' ');
}
