// Lỗi theo trường của form: từ lỗi zod khi validate ở client (schema dùng chung của @dw/shared) hoặc từ
// `details.fields` của server (PROTOCOL.md mục 10.1). Chỉ dùng TÊN trường; câu hiển thị lấy từ vi.ts theo trường.
import type { FieldErrors } from '../../net/http';

export type FieldMessages<F extends string> = Readonly<Record<F, string>>;
export type FormFieldErrors<F extends string> = Partial<Record<F, string>>;

export interface MappedFieldErrors<F extends string> {
  fields: FormFieldErrors<F>;
  /** Có lỗi ở trường không thuộc form (ví dụ `_root` do trường thừa): báo lỗi chung. */
  hasOther: boolean;
}

const isField = <F extends string>(key: string, messages: FieldMessages<F>): key is F => Object.hasOwn(messages, key);

export function mapFieldErrors<F extends string>(
  paths: Iterable<string>,
  messages: FieldMessages<F>,
): MappedFieldErrors<F> {
  const fields: FormFieldErrors<F> = {};
  let hasOther = false;
  for (const path of paths) {
    const key = path.split('.')[0] ?? '';
    if (isField(key, messages)) fields[key] = messages[key];
    else hasOther = true;
  }
  return { fields, hasOther };
}

/** Đường dẫn trường đầu tiên của từng lỗi zod (`issue.path[0]`), lỗi ở gốc → `_root`. */
export function issuePaths(issues: readonly { path: readonly (string | number)[] }[]): string[] {
  return issues.map((issue) => String(issue.path[0] ?? '_root'));
}

export function serverFieldPaths(fields: FieldErrors | null): string[] {
  return fields === null ? [] : Object.keys(fields);
}
