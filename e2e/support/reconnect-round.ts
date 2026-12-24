// Kết luận một lượt mất kết nối rồi nối lại (NT1-30; QA-P1-16) từ log frame trong trang (đồng hồ trang): welcome đầu
// tiên sau lúc cắt, có resume không, tới sau bao lâu, server có từ chối handshake vì bận không; và quy tắc làm lại.
// Quy tắc làm lại (QA-P1-16, docs/qa/P1-ACCEPTANCE.md mục 11): lượt có welcome tới muộn (≥ grace) hoặc không resume là
// LỖI khi ping trước lượt bình thường (`waitServerResponsive` trả một số). Chỉ được làm lại khi:
// (a) server từ chối rõ handshake nối lại vì bận (`connect_error` INTERNAL / SERVICE_UNAVAILABLE sau lúc cắt, hoặc màn
//     Game báo bận và test đã bấm Thử lại), hoặc
// (b) ping trước lượt chưa lần nào ổn (`waitServerResponsive` trả `null`) và lượt không resume kịp.
// Lượt đã resume kịp mà mất kết nối thêm một lần trước khi lớp phủ ẩn cũng chỉ được làm lại theo (b)
// (`redropRedoReason`). Mỗi lần làm lại ghi chú thích `busy-retry` kèm lý do (`noteBusyRetry`, support/busy.ts) và
// đính kèm dữ liệu của lượt bị làm lại (spec gọi `attachJson` trước khi làm lại).
import { busyRejectionsAfter } from './busy';
import { sharedNet } from './shared';
import type { SocketFrame } from './socket-frames';

const { RECONNECT_GRACE_MS } = sharedNet;

export interface RoundFacts {
  /** Số `connect_error` vì bận sau lúc cắt + số lần bấm Thử lại khi màn Game báo bận. */
  readonly busy: number;
  /** Mốc trang của welcome đầu tiên sau lúc cắt trừ mốc cắt (ms); vô hạn nếu không có welcome. */
  readonly welcomeAfterMs: number;
  /** `resumed` của welcome đầu tiên sau lúc cắt; `null` nếu không có welcome. */
  readonly resumed: boolean | null;
  /** Welcome đầu tiên resume và tới trước grace (tính từ lúc cắt, đồng hồ trang). */
  readonly resumedInTime: boolean;
}

function resumedOf(payload: unknown): boolean | null {
  if (typeof payload !== 'object' || payload === null) return null;
  const value = (payload as { resumed?: unknown }).resumed;
  return typeof value === 'boolean' ? value : null;
}

/** `frames`: log trong trang (`ws.pageFrames()`); `cutPageAt`: mốc trang lúc cắt; `busyRetries`: từ `waitReconnected`. */
export function roundFacts(frames: readonly SocketFrame[], cutPageAt: number, busyRetries: number): RoundFacts {
  const welcome = frames.find((f) => f.dir === 'received' && f.event === 'session:welcome' && f.at > cutPageAt);
  const welcomeAfterMs = welcome === undefined ? Number.POSITIVE_INFINITY : welcome.at - cutPageAt;
  const resumed = welcome === undefined ? null : resumedOf(welcome.args[0]);
  return {
    busy: busyRetries + busyRejectionsAfter(frames, cutPageAt),
    welcomeAfterMs,
    resumed,
    resumedInTime: resumed === true && welcomeAfterMs < RECONNECT_GRACE_MS,
  };
}

/**
 * Lý do được làm lại lượt theo quy tắc ở đầu file; `null` = không được làm lại, kết quả của lượt là kết quả của test.
 * `needResume`: lượt này phải resume trong grace (NT1-30); lượt mong nạp lại từ DB chỉ làm lại theo (a).
 */
export function redoReason(
  facts: RoundFacts,
  calm: { readonly pingMs: number | null; readonly limitMs: number },
  needResume: boolean,
): string | null {
  const welcome = Number.isFinite(facts.welcomeAfterMs) ? `${Math.round(facts.welcomeAfterMs)} ms` : 'không có';
  const detail = `welcome sau lúc cắt: ${welcome}, resumed ${String(facts.resumed)}`;
  if (facts.busy > 0) return `server từ chối handshake nối lại vì bận ${facts.busy} lần (${detail})`;
  if (needResume && !facts.resumedInTime && calm.pingMs === null) {
    return `ping trước lượt chưa lần nào ≤ ${calm.limitMs} ms, lượt không resume kịp (${detail})`;
  }
  return null;
}

/**
 * Lý do được làm lại lượt đã resume kịp, không bị từ chối vì bận, nhưng mất kết nối thêm một lần trước khi lớp phủ ẩn
 * (`sequence[3]` khác null; `sequence` = chuỗi `data-state` của lớp phủ từ trước lúc cắt); `null` = không được làm
 * lại, phép kiểm chuỗi lớp phủ quyết định. Chỉ theo (b): ping trước lượt chưa lần nào ổn. Không có bằng chứng nào khác:
 * server e2e gửi ping mỗi 10 s và chờ pong 20 s (playwright.config.ts), nên trong pha `reconnected` 1,5 s ngay sau một
 * kết nối mới, server chỉ ngắt vì trễ nhịp ping khi trang hoặc server đứng gần 30 s; mất kết nối lần nữa khi ping
 * trước lượt bình thường là lỗi của lượt.
 */
export function redropRedoReason(
  facts: RoundFacts,
  calm: { readonly pingMs: number | null; readonly limitMs: number },
  sequence: readonly (string | null)[],
): string | null {
  const redropped = sequence.length > 3 && sequence[3] !== null;
  if (!redropped || !facts.resumedInTime || facts.busy > 0 || calm.pingMs !== null) return null;
  return (
    `ping trước lượt chưa lần nào ≤ ${calm.limitMs} ms, mất kết nối lần nữa trước khi lớp phủ ẩn ` +
    `(${sequence.map(String).join(' → ')})`
  );
}
