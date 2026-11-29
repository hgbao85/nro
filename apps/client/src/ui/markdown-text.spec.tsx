// @vitest-environment jsdom
// Điều khoản render Markdown KHÔNG cho HTML thô (PROTOCOL.md mục 10.5, QA TC-P1-AUTH-16).
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { MarkdownText, parseMarkdownBlocks } from './markdown-text';

afterEach(cleanup);

describe('MarkdownText', () => {
  it('tiêu đề, đoạn văn, danh sách và chữ đậm', () => {
    render(<MarkdownText testId="md" source={'# Điều khoản\n\nĐoạn **quan trọng**.\n\n- Một\n- Hai\n\n1. Ba'} />);
    const root = screen.getByTestId('md');
    expect(root.querySelector('h3')?.textContent).toBe('Điều khoản');
    expect(root.querySelector('strong')?.textContent).toBe('quan trọng');
    expect(root.querySelectorAll('ul > li')).toHaveLength(2);
    expect(root.querySelectorAll('ol > li')).toHaveLength(1);
  });

  it('HTML thô hiển thị dạng chữ, không tạo phần tử', () => {
    const html = '<img src=x onerror=alert(1)> <script>alert(2)</script> <b>đậm?</b>';
    render(<MarkdownText testId="md" source={html} />);
    const root = screen.getByTestId('md');
    expect(root.querySelector('img, script, b')).toBeNull();
    expect(root.textContent).toContain('<img src=x onerror=alert(1)>');
  });

  it('liên kết chỉ giữ chữ, không tạo thẻ a', () => {
    render(<MarkdownText testId="md" source="Xem [trang này](javascript:void)" />);
    expect(screen.getByTestId('md').querySelector('a')).toBeNull();
    expect(screen.getByTestId('md').textContent).toBe('Xem trang này');
  });

  it('dòng trống tách đoạn; danh sách liền đoạn văn vẫn tách khối', () => {
    expect(parseMarkdownBlocks('a\nb\n\nc\n- d').map((b) => b.kind)).toEqual(['paragraph', 'paragraph', 'list']);
  });
});
