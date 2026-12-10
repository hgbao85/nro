// Xem nhanh khi khung chat thu gọn (C5.1, A-307): tối đa `CHAT_PEEK_MAX_LINES` dòng kênh 'map' mới nhất nhận trong
// `CHAT_PEEK_MS` (chọn bởi `peekLines` của chat-store; dòng hệ thống không vào đây vì đã hiện thành toast). Chữ thuần,
// `pointer-events: none` (chạm đi xuyên xuống joystick/canvas). Đồng hồ chỉ chạy khi còn dòng đang hiện.
import { memo } from 'react';
import { useChatStore } from '../../state/hooks';
import { peekLines, type ChatLine } from '../../state/chat-store';
import { linePrefix } from './chat-format';
import { useNow } from './use-now';

const PEEK_TICK_MS = 1_000;

const PeekLine = memo(function PeekLine({ line }: { line: ChatLine }) {
  const prefix = linePrefix(line);
  return (
    <div className={`dw-chat-peek-line${line.mine ? ' dw-chat-line-mine' : ''}`} data-testid="chat-peek-line">
      {prefix !== null && <span className="dw-chat-line-from">{prefix}</span>}
      {prefix !== null && ' '}
      <span className="dw-chat-line-text">{line.text}</span>
    </div>
  );
});

export function ChatPeek() {
  const lines = useChatStore((s) => s.lines);
  const showing = peekLines({ lines }, performance.now()).length > 0;
  const now = useNow(showing ? PEEK_TICK_MS : null);
  const peek = peekLines({ lines }, now);
  if (peek.length === 0) return null;
  return (
    <div className="dw-chat-peek" data-testid="chat-peek">
      {peek.map((line) => (
        <PeekLine key={line.id} line={line} />
      ))}
    </div>
  );
}
