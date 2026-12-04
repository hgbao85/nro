// Dòng log của bước 1 `pnpm bootstrap` (chuẩn bị apps/server/.env, QA-P1-06). Chỉ in TÊN khoá, không bao giờ in
// giá trị secret.
const ENV_FILE = 'apps/server/.env';
const MANUAL_FIX =
  'tự đặt giá trị trong file rồi chạy pnpm db:seed (tài khoản admin) hoặc pnpm seed:bots (tài khoản bot).';

/**
 * @param {import('./env-file.mjs').EnvFileResult} result
 * @param {readonly string[]} fromProcessEnv khoá SEED_* đã đặt (khác rỗng) ở biến môi trường của tiến trình
 * @returns {string[]}
 */
export function describeEnvResult(result, fromProcessEnv) {
  const lines = [];
  switch (result.status) {
    case 'created': {
      const filled = result.generated.length > 0 ? `; sinh ngẫu nhiên ${result.generated.join(', ')}` : '';
      lines.push(`Đã tạo ${ENV_FILE} từ apps/server/.env.example${filled}.`);
      break;
    }
    case 'filled':
      lines.push(
        `Đã có ${ENV_FILE}: giữ nguyên mọi giá trị đã có, chỉ điền mật khẩu ngẫu nhiên cho khoá đang trống hoặc ` +
          `thiếu: ${result.generated.join(', ')} (giá trị chỉ ghi trong file, không in ra).`,
      );
      break;
    case 'kept':
      lines.push(`Đã có ${ENV_FILE}: giữ nguyên, không ghi đè.`);
      break;
    case 'unsupported-encoding':
      lines.push(
        `Cảnh báo: ${ENV_FILE} có byte NUL (thường do lưu dạng UTF-16, ví dụ chuyển hướng > của PowerShell 5.1) ` +
          'nên bootstrap không sửa file, và server cũng không đọc đúng file này. Lưu lại file dạng UTF-8 rồi chạy ' +
          'lại pnpm bootstrap.',
      );
      break;
    case 'write-failed':
      lines.push(
        `Cảnh báo: không ghi được ${ENV_FILE} (${result.code}) nên chưa điền ${result.missing.join(', ')}. ` +
          `Kiểm tra quyền ghi file rồi chạy lại pnpm bootstrap, hoặc ${MANUAL_FIX}`,
      );
      break;
  }
  if ((result.status === 'created' || result.status === 'filled' || result.status === 'kept') && result.missing) {
    lines.push(
      `Cảnh báo: không điền được ${result.missing.join(', ')} mà vẫn giữ nguyên giá trị các khoá khác ` +
        `(bố cục ${ENV_FILE} lạ). Hãy ${MANUAL_FIX}`,
    );
  }
  if (fromProcessEnv.length > 0) {
    lines.push(
      `${fromProcessEnv.join(', ')} đã đặt ở biến môi trường của tiến trình (thắng giá trị trong ${ENV_FILE}): ` +
        'bootstrap không điền vào file.',
    );
  }
  return lines;
}
