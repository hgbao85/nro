// Đàn bot của một lượt tải (P1-53): đăng nhập lần lượt cách nhau `--ramp-ms`, mở socket, một vòng bước 50 ms chung lái
// từng bot (gom về dải → hành vi ngẫu nhiên có seed → chat), ghi sự cố và đếm byte. Đóng: ngắt socket chủ động rồi
// đăng xuất (bỏ qua lỗi).
import type { MapRegistry } from '@dw/shared';
import type { BotRaw, ByteCounters } from './analysis';
import type { Band } from './band';
import { initialBehaviour, stepBehaviour, type BehaviourState } from './behaviour';
import { BotClient, BotConnectError } from './bot-client';
import { loginBot } from './bot-login';
import { initialChatPlan, nextChat, type ChatPlan } from './chat-plan';
import type { Incident } from './report';
import type { RestClient } from './rest-client';
import { createRng, mixSeed, type Rng } from './rng';
import { SetupError, messageOf } from './setup-error';
import { StepLoop } from './step-scheduler';
import { PerSecondMax } from './traffic';
import { initialTravel, travelStep, type TravelState } from './travel';

export const BOT_ENTER_TIMEOUT_MS = 30_000;

export interface FleetConfig {
  count: number;
  seed: number;
  rampMs: number;
  chatEverySec: number;
  band: Band;
  targetMapId: string;
  registry: MapRegistry;
  serverUrl: string;
  clientVersion: string;
  password: string;
  logoutOrigin: string | null;
  /** ms từ đầu lượt (đồng hồ chung của báo cáo). */
  clock: () => number;
}

interface Member {
  index: number;
  client: BotClient;
  rng: Rng;
  mode: 'travel' | 'behave';
  travel: TravelState;
  behaviour: BehaviourState;
  chat: ChatPlan;
  perSec: PerSecondMax;
  refreshCookie: string | null;
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Lý do bot không vào được thế giới, kèm cách sửa khi server chặn vì giới hạn kết nối socket (D-28). */
export function connectFailureHint(reason: unknown, count: number): string {
  const base = `Bot không vào được thế giới: ${messageOf(reason)}`;
  if (!(reason instanceof BotConnectError) || reason.code !== 'RATE_LIMITED') return base;
  return (
    `${base}. Server giới hạn RL_SOCKET_CONNECT_PER_MIN_PER_IP lần kết nối socket mỗi 60 s trượt theo IP (mặc định 60); ` +
    `mỗi lượt dùng ${count} bot + 1 trình quan sát. Chờ 60 s sau lượt trước, hoặc đặt ` +
    `RL_SOCKET_CONNECT_PER_MIN_PER_IP ≥ ${count + 2} (env của server hoặc apps/server/.env) rồi khởi động lại server.`
  );
}

export class Fleet {
  readonly members: Member[] = [];
  readonly incidents: Incident[] = [];
  readonly socketErrors: Record<string, number> = {};
  phase = 'ramp';
  chatEnabled = false;
  private readonly loop: StepLoop;
  private noRoute: string | null = null;
  private closed = false;

  constructor(
    private readonly cfg: FleetConfig,
    private readonly rest: RestClient,
  ) {
    this.loop = new StepLoop(() => this.step());
  }

  private record(bot: string, kind: Incident['kind'], detail: string): void {
    this.incidents.push({ bot, kind, detail, atMs: Math.round(this.cfg.clock()), phase: this.phase });
  }

  /** Đăng nhập và kết nối mọi bot; lỗi đầu tiên → SetupError (mã thoát 2). */
  async rampUp(log: (line: string) => void): Promise<void> {
    const entering: Promise<void>[] = [];
    this.loop.begin();
    for (let index = 1; index <= this.cfg.count; index += 1) {
      const account = await loginBot(this.rest, index, this.cfg.password, this.cfg.count);
      if (this.closed) throw new SetupError('Lượt chạy đã dừng trong lúc đăng nhập bot.');
      const rng = createRng(mixSeed(this.cfg.seed, index));
      const client = new BotClient(account.username, {
        incident: (kind, detail) => this.record(account.username, kind, detail),
        socketError: (code) => {
          this.socketErrors[code] = (this.socketErrors[code] ?? 0) + 1;
        },
      });
      this.members.push({
        index,
        client,
        rng,
        mode: 'travel',
        travel: initialTravel(),
        behaviour: initialBehaviour(),
        chat: initialChatPlan(rng, 0, 0),
        perSec: new PerSecondMax(),
        refreshCookie: account.refreshCookie,
      });
      const cfg = {
        serverUrl: this.cfg.serverUrl,
        token: account.accessToken,
        characterId: account.characterId,
        clientVersion: this.cfg.clientVersion,
      };
      const entered = client.connect(cfg, BOT_ENTER_TIMEOUT_MS);
      entered.catch(() => undefined); // lỗi được đọc ở allSettled bên dưới; ramp dừng sớm thì không thành unhandled
      entering.push(entered);
      if (index % 10 === 0 || index === this.cfg.count) log(`  đã đăng nhập ${index}/${this.cfg.count} bot`);
      if (index < this.cfg.count) await sleep(this.cfg.rampMs);
    }
    const results = await Promise.allSettled(entering);
    const failed = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
    if (failed !== undefined) throw new SetupError(connectFailureHint(failed.reason, this.cfg.count));
  }

  /** Một bước 50 ms cho mọi bot đang ACTIVE. */
  private step(): void {
    const now = this.cfg.clock();
    for (const m of this.members) {
      const c = m.client;
      if (c.phase !== 'active' || c.x === null || c.mapId === null) continue;
      if (c.mapId !== this.cfg.targetMapId && m.mode === 'behave') m.mode = 'travel';
      if (m.mode === 'travel') {
        const map = this.cfg.registry.find(c.mapId);
        if (map === undefined) continue;
        const d = travelStep(m.travel, { map, targetMapId: this.cfg.targetMapId, band: this.cfg.band, x: c.x });
        if (d.kind === 'no-route') {
          this.noRoute = `${c.username} ở ${c.mapId}: không có portal dẫn về ${this.cfg.targetMapId}`;
          c.sendInput(0);
          continue;
        }
        m.travel = d.state;
        if (d.kind === 'arrived') {
          m.mode = 'behave';
          m.behaviour = initialBehaviour();
          c.sendInput(0);
        } else {
          c.sendInput(d.buttons);
        }
        continue;
      }
      const next = stepBehaviour(m.behaviour, c.x, this.cfg.band, m.rng);
      m.behaviour = next.state;
      c.sendInput(next.buttons);
      if (this.chatEnabled) {
        const chat = nextChat(m.chat, now, m.rng, this.cfg.chatEverySec);
        m.chat = chat.plan;
        if (chat.text !== null) c.sendChat(chat.text);
      }
    }
  }

  /** Mô tả bot chưa vào chỗ (rỗng khi mọi bot ở dải, cùng một instance). */
  notInPlace(): string[] {
    const missing: string[] = [];
    const instances = new Set<string>();
    for (const m of this.members) {
      const c = m.client;
      if (c.instanceId !== null) instances.add(c.instanceId);
      if (c.phase !== 'active' || m.mode !== 'behave' || c.mapId !== this.cfg.targetMapId) {
        missing.push(`${c.username} (${c.phase}, ${c.mapId ?? '?'} x=${c.x === null ? '?' : Math.round(c.x)})`);
      }
    }
    if (missing.length === 0 && instances.size > 1)
      missing.push(`bot ở ${instances.size} instance: ${[...instances].join(', ')}`);
    return missing;
  }

  /** Chờ mọi bot vào dải và cùng instance; quá hạn → SetupError. */
  async gather(timeoutMs: number): Promise<string> {
    const deadline = this.cfg.clock() + timeoutMs;
    for (;;) {
      if (this.noRoute !== null) throw new SetupError(this.noRoute);
      const missing = this.notInPlace();
      if (missing.length === 0) return this.members[0]?.client.instanceId ?? '';
      if (this.cfg.clock() > deadline) {
        throw new SetupError(`Quá ${timeoutMs / 1000} s chưa gom được bot về dải: ${missing.slice(0, 5).join('; ')}`);
      }
      await sleep(250);
    }
  }

  /** Bắt đầu cửa sổ đo: bật chat, đếm snapshot. */
  startWindow(): void {
    const now = this.cfg.clock();
    this.chatEnabled = this.cfg.chatEverySec > 0;
    for (const m of this.members) {
      m.chat = initialChatPlan(m.rng, this.cfg.chatEverySec, now);
      m.client.counting = true;
      m.perSec.tick(m.client.meter.totals(), 0);
    }
  }

  /** Gọi mỗi giây trong cửa sổ đo. */
  tickSecond(elapsedMs: number): void {
    for (const m of this.members) m.perSec.tick(m.client.meter.totals(), elapsedMs);
  }

  stopWindow(): void {
    for (const m of this.members) m.client.counting = false;
  }

  /** eid → bộ đếm byte hiện tại. */
  counters(): Map<number, ByteCounters> {
    const out = new Map<number, ByteCounters>();
    for (const m of this.members) {
      const eid = m.client.eid;
      if (eid === null) continue;
      const t = m.client.meter.totals();
      out.set(eid, { down: t.down, up: t.up });
    }
    return out;
  }

  raws(): BotRaw[] {
    return this.members.map((m) => {
      const max = m.perSec.result();
      return {
        index: m.index,
        username: m.client.username,
        eid: m.client.eid,
        snapshots: m.client.snapshots,
        movingSnapshots: m.client.movingSnapshots,
        maxDownPerSec: max.down,
        maxUpPerSec: max.up,
        chat: { ...m.client.chat },
      };
    });
  }

  /** Dừng vòng bước, ngắt mọi socket, đăng xuất (lỗi đăng xuất bỏ qua). */
  async close(): Promise<void> {
    this.closed = true;
    this.loop.stop();
    this.chatEnabled = false;
    for (const m of this.members) m.client.close();
    const origin = this.cfg.logoutOrigin;
    if (origin === null) return;
    await Promise.allSettled(
      this.members.map((m) =>
        m.refreshCookie === null ? Promise.resolve() : this.rest.logout(m.refreshCookie, origin),
      ),
    );
  }
}
