// Nhật ký chat khi mở rộng (C5.1, A-93, A-307): `role="log"` + `aria-live="polite"`, mới nhất ở dưới, tối đa 100 dòng
// (chat-store cắt), tự cuộn xuống chỉ khi người chơi đang ở cuối (đang đọc tin cũ thì không bị kéo đi). Mỗi dòng là
// hai text node `chat-line-from` + `chat-line-text` cách nhau một khoảng trắng: tên và nội dung hiển thị nguyên văn,
// không bao giờ là HTML (PROTOCOL.md mục 11.4). Dòng kênh hệ thống dùng tiền tố `vi.chat.system`; dòng của mình có lớp
// nhấn màu.
import { memo, useLayoutEffect, useRef } from 'react';
import { vi } from '../../i18n/vi';
import { useChatStore } from '../../state/hooks';
import type { ChatLine } from '../../state/chat-store';
import { linePrefix } from './chat-format';

/** Khoảng (px) còn coi là "đang ở cuối" khi so vị trí cuộn (làm tròn subpixel của trình duyệt). */
const BOTTOM_SLACK_PX = 4;

function lineClass(line: ChatLine): string {
  let cls = 'dw-chat-line';
  if (line.channel === 'system') cls += ' dw-chat-line-system';
  if (line.mine) cls += ' dw-chat-line-mine';
  return cls;
}

const ChatLineRow = memo(function ChatLineRow({ line }: { line: ChatLine }) {
  const prefix = linePrefix(line);
  return (
    <div
      className={lineClass(line)}
      data-testid="chat-line"
      data-channel={line.channel}
      data-from-eid={line.fromEid === null ? undefined : String(line.fromEid)}
      data-mine={line.mine ? 'true' : 'false'}
    >
      {prefix !== null && (
        <>
          <span className="dw-chat-line-from" data-testid="chat-line-from">
            {prefix}
          </span>{' '}
        </>
      )}
      <span className="dw-chat-line-text" data-testid="chat-line-text">
        {line.text}
      </span>
    </div>
  );
});

export function ChatLog() {
  const lines = useChatStore((s) => s.lines);
  const ref = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);

  // Trước khi trình duyệt vẽ: đang ở cuối (hoặc vừa mở) thì cuộn tới dòng mới nhất.
  useLayoutEffect(() => {
    const el = ref.current;
    if (el !== null && atBottom.current) el.scrollTop = el.scrollHeight;
  }, [lines]);

  const onScroll = () => {
    const el = ref.current;
    if (el === null) return;
    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight <= BOTTOM_SLACK_PX;
  };

  return (
    <div
      ref={ref}
      className="dw-chat-log"
      role="log"
      aria-live="polite"
      aria-label={vi.chat.log}
      data-testid="chat-log"
      onScroll={onScroll}
    >
      {lines.map((line) => (
        <ChatLineRow key={line.id} line={line} />
      ))}
    </div>
  );
}
