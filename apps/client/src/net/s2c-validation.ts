// Kiểm payload S→C chỉ ở DEV (PROTOCOL.md mục 13): schema dễ dãi `S2C_DEV_SCHEMAS` của @dw/shared; sai dạng thì ghi
// `console.error(event, path, code)` để bắt lỗi hợp đồng sớm, KHÔNG bỏ gói (payload vẫn được xử lý). Bản production
// không gọi (GameSocket chỉ gọi khi `devValidate`).
import { S2C_DEV_SCHEMAS, type S2CEventName } from '@dw/shared';

const isS2CEventName = (event: string): event is S2CEventName => Object.hasOwn(S2C_DEV_SCHEMAS, event);

/** true khi payload khớp schema DEV của event (event lạ → false). Chỉ ghi log. */
export function validateServerPayload(event: string, payload: unknown): boolean {
  if (!isS2CEventName(event)) {
    console.error('[s2c] event lạ', event);
    return false;
  }
  const result = S2C_DEV_SCHEMAS[event].safeParse(payload);
  if (result.success) return true;
  const issue = result.error.issues[0];
  console.error(event, issue?.path, issue?.code);
  return false;
}
