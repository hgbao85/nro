// Proxy TCP tối giản đứng giữa app và Redis test: `stop()` cắt mọi kết nối để giả lập Redis chết mà không
// dừng container dùng chung; `start(port)` mở lại đúng cổng cũ để kiểm app tự phục hồi (TC-P1-NET-06).
import * as net from 'node:net';

export class TcpProxy {
  private server: net.Server | null = null;
  private readonly sockets = new Set<net.Socket>();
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
      }
      const destroyBoth = (): void => {
        client.destroy();
        upstream.destroy();
      };
      client.on('error', destroyBoth).on('close', destroyBoth);
      upstream.on('error', destroyBoth).on('close', destroyBoth);
      client.pipe(upstream);
      upstream.pipe(client);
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

  async stop(): Promise<void> {
    for (const s of this.sockets) s.destroy();
    this.sockets.clear();
    const server = this.server;
    this.server = null;
    if (server !== null) await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}
