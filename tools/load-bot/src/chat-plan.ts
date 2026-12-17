// Lịch chat của bot (P1-53): khoảng cách giữa hai tin theo phân phối mũ với trung bình `--chat-every` giây; trần phía
// bot 4 tin mỗi 10 s (server cho 5 tin mỗi 10 s, D-11), nên bot không bao giờ bị từ chối vì rate limit chat.
// Nội dung là vài câu trung tính cố định kèm số thứ tự.
import type { Rng } from './rng';

export const CHAT_CAP_COUNT = 4;
export const CHAT_CAP_WINDOW_MS = 10_000;

export const CHAT_TEXTS: readonly string[] = [
  'Xin chào cả làng',
  'Hôm nay trời đẹp quá',
  'Đi dạo một vòng nào',
  'Có ai ra đồng cỏ không',
  'Thử khung chat',
];

export interface ChatPlan {
  /** Thời điểm (ms, đồng hồ của bot) gửi tin kế tiếp; Infinity khi tắt chat. */
  nextAtMs: number;
  /** Thời điểm các tin đã gửi trong 10 s gần nhất. */
  recentMs: readonly number[];
  counter: number;
}

/** Khoảng chờ theo phân phối mũ, trung bình `meanMs`. */
export function exponentialDelay(rng: Rng, meanMs: number): number {
  return -Math.log(1 - rng.next()) * meanMs;
}

export function initialChatPlan(rng: Rng, everySec: number, nowMs: number): ChatPlan {
  if (everySec <= 0) return { nextAtMs: Number.POSITIVE_INFINITY, recentMs: [], counter: 0 };
  return { nextAtMs: nowMs + exponentialDelay(rng, everySec * 1000), recentMs: [], counter: 0 };
}

/** Tới hạn thì trả nội dung tin và lịch mới; chưa tới hạn hoặc đã chạm trần thì `text` = null. */
export function nextChat(
  plan: ChatPlan,
  nowMs: number,
  rng: Rng,
  everySec: number,
): { plan: ChatPlan; text: string | null } {
  if (everySec <= 0 || nowMs < plan.nextAtMs) return { plan, text: null };
  const recent = plan.recentMs.filter((t) => nowMs - t < CHAT_CAP_WINDOW_MS);
  if (recent.length >= CHAT_CAP_COUNT) {
    // Chạm trần: dời tới lúc tin cũ nhất ra khỏi cửa sổ 10 s.
    const oldest = recent[0] ?? nowMs;
    return { plan: { ...plan, recentMs: recent, nextAtMs: oldest + CHAT_CAP_WINDOW_MS }, text: null };
  }
  const counter = plan.counter + 1;
  const base = CHAT_TEXTS[rng.int(0, CHAT_TEXTS.length - 1)] ?? CHAT_TEXTS[0] ?? '';
  return {
    plan: {
      nextAtMs: nowMs + exponentialDelay(rng, everySec * 1000),
      recentMs: [...recent, nowMs],
      counter,
    },
    text: `${base} #${counter}`,
  };
}
