// Hiển thị Markdown đơn giản (điều khoản, PROTOCOL.md mục 10.5) KHÔNG cho HTML thô: mọi nội dung thành text node
// React, nên `<b>`, `<script>`… hiện nguyên dạng chữ. Hỗ trợ: tiêu đề #..###, đoạn văn, danh sách - * 1., **đậm**,
// *nghiêng* / _nghiêng_, `mã`. Liên kết [chữ](url) chỉ hiện phần chữ (không tạo thẻ a).
import type { ReactNode } from 'react';

type Block =
  | { kind: 'heading'; level: 1 | 2 | 3; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'list'; ordered: boolean; items: string[] };

const HEADING = /^(#{1,3})\s+(.*)$/;
const BULLET = /^[-*]\s+(.*)$/;
const NUMBERED = /^\d+[.)]\s+(.*)$/;

export function parseMarkdownBlocks(source: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flush = () => {
    if (paragraph.length > 0) blocks.push({ kind: 'paragraph', text: paragraph.join(' ') });
    if (list !== null) blocks.push({ kind: 'list', ...list });
    paragraph = [];
    list = null;
  };
  for (const raw of source.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    const heading = HEADING.exec(line);
    const bullet = BULLET.exec(line);
    const numbered = NUMBERED.exec(line);
    if (line.length === 0) {
      flush();
    } else if (heading?.[1] !== undefined && heading[2] !== undefined) {
      flush();
      blocks.push({ kind: 'heading', level: Math.min(heading[1].length, 3) as 1 | 2 | 3, text: heading[2] });
    } else if ((bullet?.[1] ?? numbered?.[1]) !== undefined) {
      const ordered = bullet === null;
      const item = bullet?.[1] ?? numbered?.[1] ?? '';
      if (paragraph.length > 0 || (list !== null && list.ordered !== ordered)) flush();
      list ??= { ordered, items: [] };
      list.items.push(item);
    } else if (list !== null && paragraph.length === 0 && /^\s/.test(raw)) {
      const last = list.items.length - 1;
      list.items[last] = `${list.items[last] ?? ''} ${line}`; // dòng thụt lề nối tiếp mục danh sách
    } else {
      if (list !== null) flush();
      paragraph.push(line);
    }
  }
  flush();
  return blocks;
}

const INLINE = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*|_[^_\s][^_]*_|\[[^\]]+\]\([^)]*\))/g;

export function renderInline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let key = 0;
  for (const match of text.matchAll(INLINE)) {
    const token = match[0];
    const start = match.index;
    if (start > last) out.push(text.slice(last, start));
    if (token.startsWith('**')) out.push(<strong key={key++}>{token.slice(2, -2)}</strong>);
    else if (token.startsWith('`')) out.push(<code key={key++}>{token.slice(1, -1)}</code>);
    else if (token.startsWith('[')) out.push(token.slice(1, token.indexOf(']')));
    else out.push(<em key={key++}>{token.slice(1, -1)}</em>);
    last = start + token.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function MarkdownText({ source, testId }: { source: string; testId?: string }) {
  return (
    <div className="dw-markdown" data-testid={testId}>
      {parseMarkdownBlocks(source).map((block, i) => {
        if (block.kind === 'heading') {
          const Tag = (['h3', 'h4', 'h5'] as const)[block.level - 1] ?? 'h5';
          return <Tag key={i}>{renderInline(block.text)}</Tag>;
        }
        if (block.kind === 'paragraph') return <p key={i}>{renderInline(block.text)}</p>;
        const ListTag = block.ordered ? 'ol' : 'ul';
        return (
          <ListTag key={i}>
            {block.items.map((item, j) => (
              <li key={j}>{renderInline(item)}</li>
            ))}
          </ListTag>
        );
      })}
    </div>
  );
}
