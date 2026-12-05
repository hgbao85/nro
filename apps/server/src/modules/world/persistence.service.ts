// Hàng đợi ghi trạng thái RAM xuống DB (ARCHITECTURE.md mục 8.5, 11.3, 12; DATABASE.md mục 11.4). Không bao giờ chạy
// trong tick: `enqueue` chỉ giữ bản chụp rồi trả về ngay, lệnh ghi bắt đầu ở microtask sau.
// - Single-flight theo nhân vật: mỗi lúc một lệnh ghi; có bản mới trong lúc ghi thì giữ bản mới nhất, ghi ngay sau.
// - Tối đa PERSIST_CONCURRENCY lệnh ghi song song (FLUSH_CONCURRENCY khi `flushAll` lúc tắt server).
// - Ghi lỗi: log `persistence.save_failed`, giữ bản mới nhất, thử lại sau min(1 s × 2^n, 30 s) ± 20 %.
// - Ghi trả 'gone' (nhân vật đã xoá mềm): bỏ bản chờ, báo các listener `onGone` (WorldService kick/gỡ entity).
import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { describeError } from '../../common/utils/describe-error';
import { CharacterPersistenceService, type CharacterRuntimeSnapshot } from '../character';
import { FLUSH_CONCURRENCY, PERSIST_CONCURRENCY, PERSIST_RETRY_MAX_MS, PERSIST_RETRY_MIN_MS } from './world.constants';

export type SaveOutcome = 'saved' | 'gone' | 'failed';

interface SaveWaiter {
  version: number;
  resolve(outcome: SaveOutcome): void;
}

interface Slot {
  readonly characterId: string;
  /** Bản mới nhất chưa ghi. */
  latest: CharacterRuntimeSnapshot | null;
  latestVersion: number;
  /** Bản đang ghi. */
  inFlight: CharacterRuntimeSnapshot | null;
  queued: boolean;
  retryTimer: ReturnType<typeof setTimeout> | null;
  failures: number;
  readonly waiters: SaveWaiter[];
  readonly idleWaiters: Array<(idle: boolean) => void>;
}

/** Độ trễ thử lại sau lần lỗi thứ `failures` (≥ 1): 1 s, 2 s, 4 s … tối đa 30 s, nhân hệ số ngẫu nhiên 0,8–1,2. */
export function retryDelayMs(failures: number, random: number = Math.random()): number {
  const base = Math.min(PERSIST_RETRY_MIN_MS * 2 ** Math.max(0, failures - 1), PERSIST_RETRY_MAX_MS);
  return Math.round(base * (0.8 + 0.4 * random));
}

@Injectable()
export class PersistenceService implements OnApplicationShutdown {
  private readonly logger = new Logger('PersistenceService');
  private readonly slots = new Map<string, Slot>();
  private readonly ready: string[] = [];
  private readonly goneListeners: Array<(characterId: string) => void> = [];
  private versionSeq = 0;
  private active = 0;
  private limit = PERSIST_CONCURRENCY;
  private pumpScheduled = false;
  private stopped = false;

  constructor(private readonly writer: CharacterPersistenceService) {}

  /** Số nhân vật còn bản chưa ghi xong (metric `persistencePending`, AR-13). */
  get pendingCount(): number {
    let n = 0;
    for (const slot of this.slots.values()) if (isPending(slot)) n += 1;
    return n;
  }

  /** Giữ bản chụp mới nhất của nhân vật và hẹn ghi; trả về ngay (gọi được trong tick). */
  enqueue(s: CharacterRuntimeSnapshot): void {
    this.enqueueSlot(s);
  }

  /** Ghi ngay (không chờ backoff): xong khi một lệnh ghi chứa bản này (hoặc mới hơn) kết thúc; lỗi → 'failed'. */
  saveNow(s: CharacterRuntimeSnapshot): Promise<SaveOutcome> {
    const slot = this.enqueueSlot(s);
    const version = slot.latestVersion;
    if (slot.retryTimer !== null) {
      clearTimeout(slot.retryTimer);
      slot.retryTimer = null;
      this.markReady(slot);
    }
    return new Promise<SaveOutcome>((resolve) => slot.waiters.push({ version, resolve }));
  }

  hasPending(characterId: string): boolean {
    const slot = this.slots.get(characterId);
    return slot !== undefined && isPending(slot);
  }

  /** true khi nhân vật không còn bản chờ ghi (ngay lập tức hoặc trong `timeoutMs`); hết hạn → false. */
  whenIdle(characterId: string, timeoutMs: number): Promise<boolean> {
    const slot = this.slots.get(characterId);
    if (slot === undefined || !isPending(slot)) return Promise.resolve(true);
    return new Promise<boolean>((resolve) => {
      const finish = (idle: boolean): void => {
        clearTimeout(timer);
        const i = slot.idleWaiters.indexOf(finish);
        if (i >= 0) slot.idleWaiters.splice(i, 1);
        resolve(idle);
      };
      const timer = setTimeout(() => finish(false), Math.max(0, timeoutMs));
      timer.unref();
      slot.idleWaiters.push(finish);
    });
  }

  /** Lúc tắt server: bỏ backoff, ghi mọi bản chờ (tối đa FLUSH_CONCURRENCY song song); trả danh sách chưa ghi được. */
  async flushAll(timeoutMs: number): Promise<CharacterRuntimeSnapshot[]> {
    this.limit = FLUSH_CONCURRENCY;
    for (const slot of this.slots.values()) {
      if (slot.retryTimer === null) continue;
      clearTimeout(slot.retryTimer);
      slot.retryTimer = null;
      this.markReady(slot);
    }
    this.schedulePump();
    const ids = [...this.slots.values()].filter(isPending).map((s) => s.characterId);
    await Promise.all(ids.map((id) => this.whenIdle(id, timeoutMs)));
    const unsaved: CharacterRuntimeSnapshot[] = [];
    for (const slot of this.slots.values()) {
      const snap = slot.latest ?? slot.inFlight;
      if (snap !== null) unsaved.push(snap);
    }
    return unsaved;
  }

  onGone(fn: (characterId: string) => void): void {
    this.goneListeners.push(fn);
  }

  onApplicationShutdown(): void {
    this.stopped = true;
    for (const slot of this.slots.values()) {
      if (slot.retryTimer !== null) clearTimeout(slot.retryTimer);
      slot.retryTimer = null;
    }
  }

  private enqueueSlot(s: CharacterRuntimeSnapshot): Slot {
    let slot = this.slots.get(s.characterId);
    if (slot === undefined) {
      slot = {
        characterId: s.characterId,
        latest: null,
        latestVersion: 0,
        inFlight: null,
        queued: false,
        retryTimer: null,
        failures: 0,
        waiters: [],
        idleWaiters: [],
      };
      this.slots.set(s.characterId, slot);
    }
    this.versionSeq += 1;
    slot.latest = s;
    slot.latestVersion = this.versionSeq;
    if (slot.inFlight === null && slot.retryTimer === null) this.markReady(slot);
    return slot;
  }

  private markReady(slot: Slot): void {
    if (slot.queued) return;
    slot.queued = true;
    this.ready.push(slot.characterId);
    this.schedulePump();
  }

  private schedulePump(): void {
    if (this.pumpScheduled) return;
    this.pumpScheduled = true;
    queueMicrotask(() => {
      this.pumpScheduled = false;
      this.pump();
    });
  }

  private pump(): void {
    while (this.active < this.limit && this.ready.length > 0) {
      const id = this.ready.shift();
      const slot = id === undefined ? undefined : this.slots.get(id);
      if (slot === undefined) continue;
      slot.queued = false;
      if (slot.latest !== null && slot.inFlight === null && slot.retryTimer === null)
        this.startWrite(slot, slot.latest);
    }
  }

  private startWrite(slot: Slot, snap: CharacterRuntimeSnapshot): void {
    const version = slot.latestVersion;
    slot.latest = null;
    slot.inFlight = snap;
    this.active += 1;
    void this.writer.saveRuntimeState(snap).then(
      (outcome) => this.onWritten(slot, version, outcome),
      (err: unknown) => this.onFailed(slot, snap, version, err),
    );
  }

  private onWritten(slot: Slot, version: number, outcome: 'saved' | 'gone'): void {
    this.active -= 1;
    slot.inFlight = null;
    slot.failures = 0;
    if (outcome === 'gone') {
      slot.latest = null;
      settleWaiters(slot, Number.POSITIVE_INFINITY, 'gone');
      this.notifyGone(slot.characterId);
    } else {
      settleWaiters(slot, version, 'saved');
    }
    this.afterWrite(slot);
  }

  private onFailed(slot: Slot, snap: CharacterRuntimeSnapshot, version: number, err: unknown): void {
    this.active -= 1;
    slot.inFlight = null;
    slot.failures += 1;
    this.logger.warn({
      msg: 'persistence.save_failed',
      characterId: slot.characterId,
      attempt: slot.failures,
      error: describeError(err),
    });
    if (slot.latest === null) {
      slot.latest = snap; // không có bản mới hơn: giữ bản vừa lỗi để thử lại
      slot.latestVersion = version;
    }
    settleWaiters(slot, version, 'failed');
    if (!this.stopped) {
      const timer = setTimeout(() => {
        slot.retryTimer = null;
        this.markReady(slot);
      }, retryDelayMs(slot.failures));
      timer.unref();
      slot.retryTimer = timer;
    }
    this.afterWrite(slot);
  }

  private afterWrite(slot: Slot): void {
    if (slot.latest !== null && slot.retryTimer === null && !this.stopped) this.markReady(slot);
    if (!isPending(slot)) {
      for (const finish of [...slot.idleWaiters]) finish(true);
      if (slot.waiters.length === 0 && this.slots.get(slot.characterId) === slot) this.slots.delete(slot.characterId);
    }
    this.schedulePump();
  }

  private notifyGone(characterId: string): void {
    for (const fn of this.goneListeners) {
      try {
        fn(characterId);
      } catch (err) {
        this.logger.error({ msg: 'persistence.gone_handler_failed', characterId, error: describeError(err) });
      }
    }
  }
}

function isPending(slot: Slot): boolean {
  return slot.latest !== null || slot.inFlight !== null;
}

function settleWaiters(slot: Slot, upToVersion: number, outcome: SaveOutcome): void {
  for (let i = slot.waiters.length - 1; i >= 0; i--) {
    const w = slot.waiters[i];
    if (w === undefined || w.version > upToVersion) continue;
    slot.waiters.splice(i, 1);
    w.resolve(outcome);
  }
}
