// Hẹn giờ thủ công cho test của lớp mạng (tất định, không phụ thuộc fake timers của Vitest): `advance(ms)` chạy các
// hẹn tới hạn theo thứ tự thời điểm, cùng thời điểm thì theo thứ tự hẹn. Promise (auth) cần `flushMicrotasks()`.
import type { Timers } from '../game-socket-types';

interface Task {
  readonly at: number;
  readonly fn: () => void;
}

export class ManualTimers implements Timers {
  now = 0;
  private nextId = 1;
  private readonly tasks = new Map<number, Task>();

  setTimeout(fn: () => void, ms: number): number {
    const id = this.nextId;
    this.nextId += 1;
    this.tasks.set(id, { at: this.now + Math.max(0, ms), fn });
    return id;
  }

  clearTimeout(id: number): void {
    this.tasks.delete(id);
  }

  get pending(): number {
    return this.tasks.size;
  }

  /** Thời điểm của hẹn sớm nhất còn chờ; `null` khi không còn hẹn nào. */
  get nextAt(): number | null {
    let at: number | null = null;
    for (const task of this.tasks.values()) if (at === null || task.at < at) at = task.at;
    return at;
  }

  advance(ms: number): void {
    const end = this.now + ms;
    for (;;) {
      let nextId = -1;
      let next: Task | undefined;
      for (const [id, task] of this.tasks) {
        if (task.at <= end && (next === undefined || task.at < next.at)) {
          next = task;
          nextId = id;
        }
      }
      if (next === undefined) break;
      this.tasks.delete(nextId);
      this.now = next.at;
      next.fn();
    }
    this.now = end;
  }
}

/** Chờ các promise đã giải quyết chạy xong callback (vài vòng microtask). */
export async function flushMicrotasks(rounds = 10): Promise<void> {
  for (let i = 0; i < rounds; i += 1) await Promise.resolve();
}
