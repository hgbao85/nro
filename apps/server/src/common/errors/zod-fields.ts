// ZodError → `details.fields` của VALIDATION_FAILED (PROTOCOL.md mục 10.1).
import type { ZodError, ZodIssue } from 'zod';
import { AppError } from './app-error';

/** Gom thông báo theo đường dẫn trường (`a.b`); lỗi ở gốc object (khoá thừa của `.strict()`) nằm ở `_root`. */
export function zodIssuesToFields(issues: readonly ZodIssue[]): Record<string, string[]> {
  const fields = new Map<string, string[]>();
  for (const issue of issues) {
    const key = issue.path.length > 0 ? issue.path.join('.') : '_root';
    const list = fields.get(key) ?? [];
    list.push(issue.message);
    fields.set(key, list);
  }
  return Object.fromEntries(fields); // fromEntries tạo thuộc tính riêng: khoá "__proto__" không đụng prototype
}

/** Lỗi ở `acceptTerms` → TERMS_NOT_ACCEPTED thay cho VALIDATION_FAILED (PROTOCOL.md mục 10.2). */
export function validationErrorFromZod(error: ZodError): AppError {
  const fields = zodIssuesToFields(error.issues);
  const termsIssue = error.issues.some((issue) => issue.path[0] === 'acceptTerms');
  return new AppError(termsIssue ? 'TERMS_NOT_ACCEPTED' : 'VALIDATION_FAILED', 400, undefined, { fields });
}
