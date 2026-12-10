// Khung chat của màn Game (P1-45; PROTOCOL.md mục 5.5, 5.14, 11.4; D-11; A-93, A-307). Store vanilla: app/ ghi tin tới
// (`chat:message`), features/chat đọc qua hook và ghi trạng thái gõ/gửi. Chữ tin nhắn và tên người gửi giữ nguyên văn,
// UI hiển thị bằng text node (không bao giờ là HTML). Dòng giữ qua nối lại và qua cổng; xoá khi rời màn Game hoặc
// đăng xuất (D-11 không lưu lịch sử).
import {
  CHAT_MAX_LEN,
  CHAT_RATE_COUNT,
  CHAT_RATE_WINDOW_MS,
  type ChatMessagePayload,
  type SessionWelcomePayload,
} from '@dw/shared';
import { createStore, type StoreApi } from 'zustand/vanilla';

/** Số dòng tối đa trong `chat-log`, gồm cả dòng hệ thống (A-93). */
export const CHAT_LOG_MAX_LINES = 100;
/** Xem nhanh khi thu gọn: tối đa 3 dòng kênh bản đồ mới nhất nhận trong 8 s (A-307). */
export const CHAT_PEEK_MAX_LINES = 3;
export const CHAT_PEEK_MS = 8_000;
/** Biên an toàn cộng vào hạn chờ cục bộ: mốc của server lấy lúc nhận, trễ hơn mốc gửi của client (A-307). */
export const CHAT_LOCAL_RATE_MARGIN_MS = 300;

export interface ChatLine {
  /** Tăng dần, không đặt lại khi `reset()` (React key). */
  readonly id: number;
  /** Kênh lạ (server mới hơn) lưu như 'system'. */
  readonly channel: 'map' | 'system';
  readonly fromEid: number | null;
  /** `from.name` nguyên văn; null ở kênh system. */
  readonly fromLabel: string | null;
  /** Nguyên văn. */
  readonly text: string;
  /** `ts` của server (debug, sắp xếp). */
  readonly ts: number;
  /** `performance.now()` lúc nhận (xem nhanh). */
  readonly receivedAt: number;
  /** `fromEid` là eid của mình lúc nhận. */
  readonly mine: boolean;
}

export type ChatNoticeCode = 'RATE_LIMITED' | 'CHAT_TOO_LONG' | 'CHAT_EMPTY' | 'OFFLINE' | 'SEND_FAILED';
export interface ChatNotice {
  readonly code: ChatNoticeCode;
  /** `performance.now()` lúc thông báo tự hết (RATE_LIMITED); null = tới lần sửa chữ hoặc gửi được kế tiếp. */
  readonly until: number | null;
}
export interface ChatLimits {
  readonly maxLen: number;
  readonly rateCount: number;
  readonly rateWindowMs: number;
}

export interface ChatState {
  lines: readonly ChatLine[];
  /** false mỗi lần vào màn Game (A-307). */
  expanded: boolean;
  /** Ô `chat-input` đang focus → khoá phím di chuyển (bridge nguồn 'chat'). */
  typing: boolean;
  /** Tăng khi cần focus ô nhập (Enter). */
  focusNonce: number;
  /** Giữ qua đổi map và nối lại. */
  draft: string;
  /** Đang chờ ack `chat:send`. */
  pending: boolean;
  notice: ChatNotice | null;
  /** Tin kênh 'map' của người khác tới khi đang thu gọn. */
  unread: number;
  /** `session:welcome.limits`; mặc định là hằng của @dw/shared. */
  limits: ChatLimits;
  /** `performance.now()` các lần emit còn trong cửa sổ trượt. */
  sentAt: readonly number[];
  /** Tăng mỗi lần `reset()`: ack của lần gửi bắt đầu trước đó bị bỏ, không ghi vào phiên mới (A-307). */
  generation: number;
}

export interface ChatActions {
  /** Kiểm kiểu phòng thủ: `text` không phải chuỗi thì bỏ. */
  push(p: ChatMessagePayload, ctx: { selfEid: number | null; now: number }): void;
  /** undefined (server không gửi) hoặc giá trị hỏng → mặc định. */
  setLimits(l: SessionWelcomePayload['limits']): void;
  expand(): void;
  collapse(): void;
  toggle(): void;
  /** expand + focusNonce++. */
  requestInput(): void;
  setTyping(v: boolean): void;
  /** Sửa chữ: thông báo tĩnh (mọi mã trừ RATE_LIMITED đang đếm ngược) được xoá. */
  setDraft(s: string): void;
  /** Thêm `now`, cắt các mốc ngoài cửa sổ. */
  markSent(now: number): void;
  setPending(v: boolean): void;
  setNotice(n: ChatNotice | null): void;
  /** Về trạng thái đầu; id dòng vẫn tăng tiếp, `generation` tăng 1. */
  reset(): void;
}

export type ChatStoreState = ChatState & ChatActions;
export type ChatStore = StoreApi<ChatStoreState>;

export const DEFAULT_CHAT_LIMITS: ChatLimits = {
  maxLen: CHAT_MAX_LEN,
  rateCount: CHAT_RATE_COUNT,
  rateWindowMs: CHAT_RATE_WINDOW_MS,
};

const INITIAL: ChatState = {
  lines: [],
  expanded: false,
  typing: false,
  focusNonce: 0,
  draft: '',
  pending: false,
  notice: null,
  unread: 0,
  limits: DEFAULT_CHAT_LIMITS,
  sentAt: [],
  generation: 0,
};

const positiveInt = (v: unknown, fallback: number): number =>
  typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : fallback;

function limitsOf(l: SessionWelcomePayload['limits']): ChatLimits {
  const raw: unknown = l;
  if (typeof raw !== 'object' || raw === null || l === undefined) return DEFAULT_CHAT_LIMITS;
  return {
    maxLen: positiveInt(l.chatMaxLen, CHAT_MAX_LEN),
    rateCount: positiveInt(l.chatRateCount, CHAT_RATE_COUNT),
    rateWindowMs: positiveInt(l.chatRateWindowMs, CHAT_RATE_WINDOW_MS),
  };
}

/** `from` chỉ dùng ở kênh 'map', khi `eid` là số và `name` là chuỗi. */
function senderOf(p: ChatMessagePayload): { eid: number; label: string } | null {
  const from: unknown = p.from;
  if (typeof from !== 'object' || from === null) return null;
  const { eid, name } = from as { eid?: unknown; name?: unknown };
  return typeof eid === 'number' && typeof name === 'string' ? { eid, label: name } : null;
}

/** Bỏ các mốc đã ra khỏi cửa sổ: mốc cũ đúng `windowMs` đã hết hạn (A-291). */
export function trimSentAt(sentAt: readonly number[], now: number, windowMs: number): readonly number[] {
  const kept = sentAt.filter((t) => now - t < windowMs);
  return kept.length === sentAt.length ? sentAt : kept;
}

export function createChatStore(): ChatStore {
  let nextId = 1; // không đặt lại khi reset: id dùng làm React key
  return createStore<ChatStoreState>()((set) => ({
    ...INITIAL,
    push: (p, ctx) => {
      const text: unknown = p.text;
      if (typeof text !== 'string') return;
      const channel = p.channel === 'map' ? 'map' : 'system';
      const sender = channel === 'map' ? senderOf(p) : null;
      const ts: unknown = p.ts;
      const mine = sender !== null && ctx.selfEid !== null && sender.eid === ctx.selfEid;
      const line: ChatLine = {
        id: nextId,
        channel,
        fromEid: sender?.eid ?? null,
        fromLabel: sender?.label ?? null,
        text,
        ts: typeof ts === 'number' && Number.isFinite(ts) ? ts : 0,
        receivedAt: ctx.now,
        mine,
      };
      nextId += 1;
      set((s) => ({
        lines: [...s.lines, line].slice(-CHAT_LOG_MAX_LINES),
        // Dòng hệ thống không bao giờ là tin mới: cùng nội dung đã hiện thành toast (A-307).
        unread: channel === 'map' && !mine && !s.expanded ? s.unread + 1 : s.unread,
      }));
    },
    setLimits: (l) => set({ limits: limitsOf(l) }),
    expand: () => set({ expanded: true, unread: 0 }),
    collapse: () => set({ expanded: false, typing: false }),
    toggle: () => set((s) => (s.expanded ? { expanded: false, typing: false } : { expanded: true, unread: 0 })),
    requestInput: () => set((s) => ({ expanded: true, unread: 0, focusNonce: s.focusNonce + 1 })),
    setTyping: (typing) => set((s) => (s.typing === typing ? s : { typing })),
    setDraft: (draft) =>
      set((s) => {
        if (s.draft === draft) return s;
        const keepNotice = s.notice === null || s.notice.code === 'RATE_LIMITED';
        return keepNotice ? { draft } : { draft, notice: null };
      }),
    markSent: (now) => set((s) => ({ sentAt: [...trimSentAt(s.sentAt, now, s.limits.rateWindowMs), now] })),
    setPending: (pending) => set({ pending }),
    setNotice: (notice) => set({ notice }),
    reset: () => set((s) => ({ ...INITIAL, generation: s.generation + 1 })),
  }));
}

/**
 * Dòng xem nhanh: tối đa `CHAT_PEEK_MAX_LINES` dòng kênh 'map' mới nhất nhận trong `CHAT_PEEK_MS`, cũ → mới. Trả mảng
 * mới mỗi lần gọi: không dùng trực tiếp làm selector của hook zustand.
 */
export function peekLines(s: Pick<ChatState, 'lines'>, now: number): readonly ChatLine[] {
  const out: ChatLine[] = [];
  for (let i = s.lines.length - 1; i >= 0 && out.length < CHAT_PEEK_MAX_LINES; i -= 1) {
    const line = s.lines[i];
    if (line === undefined) continue;
    if (now - line.receivedAt >= CHAT_PEEK_MS) break; // dòng cũ hơn đều đã quá hạn
    if (line.channel === 'map') out.push(line);
  }
  return out.reverse();
}

export const chatStore = createChatStore();
