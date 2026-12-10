// Proxy TCP tối giản đứng giữa client/app và một dịch vụ (Redis, PostgreSQL, cổng app):
// - `stop()` cắt mọi kết nối để giả lập dịch vụ chết mà không dừng container dùng chung; `start(port)` mở lại đúng
//   cổng cũ để kiểm app tự phục hồi (TC-P1-NET-06);
// - `freeze()` ngừng chuyển dữ liệu hai chiều mà không đóng socket (mất mạng im lặng: không FIN, không RST, kể cả khi
//   một phía đóng trong lúc đóng băng); `thaw()` chuyển tiếp phần đã giữ lại rồi chạy tiếp như cũ.
import * as net from 'node:net';

/** Một chiều chuyển dữ liệu: giữ lại khi đóng băng, đóng phía nhận khi phía gửi đã đóng và không còn đóng băng. */
interface Leg {
  from: net.Socket;
  to: net.Socket;
  held: Buffer[];
  ended: boolean;
}

export class TcpProxy {
  private server: net.Server | null = null;
  private readonly sockets = new Set<net.Socket>();
  private readonly legs = new Set<Leg>();
  private frozen = false;
  port = 0;

  constructor(
    private readonly targetHost: string,
    private readonly targetPort: number,
  ) {}

  async start(port = this.port): Promise<number> {
    const server = net.createServer((client) => {
      const upstream = net.connect(this.targetPort, this.targetHost);
      for (const s of [client, upstream]) {
        this.sockets.add(s);
        s.on('close', () => this.sockets.delete(s));
        s.on('error', () => undefined); // lỗi luôn kèm 'close'
      }
      this.link(client, upstream);
      this.link(upstream, client);
    });
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, '127.0.0.1', () => resolve());
    });
    const address = server.address();
    if (address === null || typeof address === 'string') throw new Error('proxy: không đọc được cổng');
    this.server = server;
    this.port = address.port;
    return this.port;
  }

  /** Mất mạng im lặng: không chuyển byte nào, không báo đóng cho phía còn lại. */
  freeze(): void {
    this.frozen = true;
  }

  /** Chuyển phần đã giữ lại (như TCP gửi lại sau khi mạng thông) rồi chạy tiếp; phía đã đóng thì đóng nốt phía kia. */
  thaw(): void {
    this.frozen = false;
    for (const leg of [...this.legs]) this.drain(leg);
  }

  async stop(): Promise<void> {
    for (const s of this.sockets) s.destroy();
    this.sockets.clear();
    this.legs.clear();
    this.frozen = false;
    const server = this.server;
    this.server = null;
    if (server !== null) await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  private link(from: net.Socket, to: net.Socket): void {
    const leg: Leg = { from, to, held: [], ended: false };
    this.legs.add(leg);
    from.on('data', (chunk: Buffer) => {
      if (this.frozen) leg.held.push(chunk);
      else if (!to.destroyed) to.write(chunk);
    });
    from.on('close', () => {
      leg.ended = true;
      if (!this.frozen) this.drain(leg);
    });
  }

  private drain(leg: Leg): void {
    const { to } = leg;
    for (const chunk of leg.held.splice(0)) if (!to.destroyed) to.write(chunk);
    if (!leg.ended) return;
    this.legs.delete(leg);
    if (!to.destroyed) to.end(() => to.destroy());
  }
}
