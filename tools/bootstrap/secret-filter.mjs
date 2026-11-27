// Bộ lọc secret ngẫu nhiên: máy quét bản quyền (`pnpm lint:copyright`) quét cả apps/server/.env trong cây làm
// việc, nên một chuỗi base64url ngẫu nhiên vô tình chứa từ cấm sẽ làm `pnpm lint` đỏ. Secret nào bị máy quét
// bắt thì sinh lại. Không đọc được docs/LEGAL.md thì không lọc (bootstrap vẫn chạy).
import { loadLegalTerms } from '../copyright-scan/legal-terms.mjs';
import { findTextHits } from '../copyright-scan/matchers.mjs';

/**
 * @param {string} legalPath
 * @returns {Promise<(secret: string) => boolean>}
 */
export async function makeSecretFilter(legalPath) {
  try {
    const terms = await loadLegalTerms(legalPath);
    return (secret) => findTextHits(secret, terms).length === 0;
  } catch {
    return () => true;
  }
}
