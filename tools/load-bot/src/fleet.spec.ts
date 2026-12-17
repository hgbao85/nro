import { describe, expect, it } from 'vitest';
import { BotConnectError } from './bot-client';
import { connectFailureHint } from './fleet';

describe('connectFailureHint', () => {
  it('connect_error RATE_LIMITED → nêu RL_SOCKET_CONNECT_PER_MIN_PER_IP, số kết nối của lượt và giá trị cần đặt', () => {
    const hint = connectFailureHint(new BotConnectError('bot061: connect_error RATE_LIMITED', 'RATE_LIMITED'), 80);
    expect(hint).toMatch(/^Bot không vào được thế giới: bot061: connect_error RATE_LIMITED\./);
    expect(hint).toContain('RL_SOCKET_CONNECT_PER_MIN_PER_IP ≥ 82');
    expect(hint).toContain('80 bot + 1 trình quan sát');
    expect(hint).not.toContain('RL_LOGIN_PER_10MIN_PER_IP');
  });

  it.each<[string, unknown]>([
    ['mã khác', new BotConnectError('bot003: connect_error SERVER_FULL', 'SERVER_FULL')],
    ['lỗi transport', new BotConnectError('bot003: connect_error websocket error', null)],
    ['hết giờ', new Error('bot003: quá 30000 ms chưa vào được thế giới')],
  ])('%s → chỉ nêu lý do', (_name, reason) => {
    const hint = connectFailureHint(reason, 20);
    expect(hint).toMatch(/^Bot không vào được thế giới: bot003: /);
    expect(hint).not.toContain('RL_SOCKET_CONNECT_PER_MIN_PER_IP');
  });
});
