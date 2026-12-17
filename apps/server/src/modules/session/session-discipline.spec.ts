// PROTOCOL.md mục 3.5, 7.2; D-08, D-35: vi phạm do world phát hiện trong tick (`INPUT_OVER_BUDGET`) mang mốc giờ tick.
// Callback hoãn chạy cuối tick, trễ một khoảng thay đổi theo tick; nếu bộ gộp 1 lần/1000 ms dùng giờ lúc chạy thì hai
// lần cách nhau đúng 1000 ms theo tick có lúc chỉ còn 99x ms và lần sau bị gộp mất (flood bị kick ở giây ≈ 6,1 thay vì
// giây 5–6 của NT1-28).
import { Logger } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { InputProcessor, inputProcessorOptions } from '../movement';
import type { GameSocket, PlayerEntity } from '../world';
import type { AuditService } from '../audit';
import { SessionDiscipline } from './session-discipline';
import { VIOLATION_MERGE_MS } from './session.constants';
import { SocketSession } from './socket-session';

Logger.overrideLogger(false);

interface Harness {
  session: SocketSession;
  errors: unknown[];
  kicked: unknown[];
  audit: { record: ReturnType<typeof vi.fn> };
  setNow: (ms: number) => void;
}

function harness(): Harness {
  let now = 1_000;
  const clock = { now: (): number => now };
  const errors: unknown[] = [];
  const kicked: unknown[] = [];
  const socket = {
    id: 'sock-1',
    connected: true,
    emit: (event: string, payload: unknown) => (event === 'error' ? errors : kicked).push(payload),
    disconnect: vi.fn(),
    conn: { close: vi.fn() },
  } as unknown as GameSocket;
  const entity = {
    lifecycle: 'ACTIVE',
    readyReceived: true,
    input: new InputProcessor(inputProcessorOptions(30)).createState(now),
    link: null,
  } as unknown as PlayerEntity;
  const audit = { record: vi.fn() };
  const discipline = new SessionDiscipline(audit as unknown as AuditService, clock);
  const session = new SocketSession({
    socket,
    accountId: 'acc',
    sid: 'sid',
    role: 'PLAYER',
    characterId: 'chr',
    ip: '127.0.0.1',
    connectedAt: 0,
    resumed: false,
    entity,
    control: discipline,
    nowMs: now,
    violations: { kickCount: 10, windowMs: 10_000, mergeMs: VIOLATION_MERGE_MS },
  });
  entity.link = session;
  return { session, errors, kicked, audit, setNow: (ms) => (now = ms) };
}

describe('SessionDiscipline — mốc giờ của vi phạm từ tick', () => {
  it('hai INPUT_OVER_BUDGET cách 1000 ms theo tick đều được tính dù callback chạy cách nhau 994 ms', () => {
    const h = harness();
    h.setNow(2_208); // tick 2200 chạy lâu, callback hoãn chạy ở 2208
    h.session.reportViolation('INPUT_OVER_BUDGET', 'move:input', 2_200);
    h.setNow(3_202); // tick 3200 chạy nhanh, callback hoãn chạy ở 3202
    h.session.reportViolation('INPUT_OVER_BUDGET', 'move:input', 3_200);
    expect(h.session.violations.counts(3_202)).toEqual({ INPUT_OVER_BUDGET: 2 });
    expect(h.errors).toHaveLength(2); // bộ hãm `error` (≤ 1/s/mã) cũng theo mốc tick
  });

  it('không truyền mốc: dùng giờ lúc gọi, lần cách dưới 1000 ms bị gộp', () => {
    const h = harness();
    h.setNow(2_208);
    h.session.reportViolation('INPUT_OVER_BUDGET', 'move:input');
    h.setNow(3_202);
    h.session.reportViolation('INPUT_OVER_BUDGET', 'move:input');
    expect(h.session.violations.counts(3_202)).toEqual({ INPUT_OVER_BUDGET: 1 });
    expect(h.errors).toHaveLength(1);
  });

  it('kick ở mép cửa sổ 10 s: số đếm trong audit tính ở cùng mốc đã quyết định kick (đủ 10)', () => {
    const h = harness();
    h.setNow(20_000);
    h.session.reportViolation('SEQ_INVALID', 'move:input');
    h.setNow(25_000);
    for (let k = 0; k < 8; k += 1) h.session.reportViolation('SEQ_INVALID', 'move:input');
    // Tick 29 998 phát hiện vi phạm thứ 10; callback chạy ở 30 003, khi vi phạm đầu (20 000) đã quá 10 s theo giờ thật.
    h.setNow(30_003);
    h.session.reportViolation('INPUT_OVER_BUDGET', 'move:input', 29_998);
    expect(h.kicked).toEqual([expect.objectContaining({ reason: 'PROTOCOL_VIOLATION' })]);
    const entry = h.audit.record.mock.calls[0] as [{ meta: unknown }] | undefined;
    expect(entry?.[0].meta).toEqual({ reason: 'PROTOCOL_VIOLATION', counts: { SEQ_INVALID: 9, INPUT_OVER_BUDGET: 1 } });
  });

  it('flood: RATE_LIMITED theo giờ nhận và INPUT_OVER_BUDGET theo giờ tick → vi phạm thứ 10 và kick ở ≈ 5,2 s', () => {
    const h = harness();
    const start = 10_000;
    const events: Array<{ at: number; run: () => void }> = [];
    // RATE_LIMITED: gói tới mỗi ≈ 15,6 ms, vi phạm đầu ở 60 ms; bộ gộp tính lần đầu tiên ≥ 1000 ms sau lần trước.
    for (let t = 60; t <= 6_500; t += 15.6) {
      events.push({ at: start + t, run: () => h.session.reportViolation('RATE_LIMITED', 'move:input') });
    }
    // INPUT_OVER_BUDGET: mỗi 1000 ms theo tick từ 2200 ms; callback hoãn chạy trễ 1–9 ms, thay đổi theo tick.
    const lag = [9, 1, 8, 2, 7];
    for (let k = 0; k < lag.length; k += 1) {
      const tick = start + 2_200 + k * 1_000;
      events.push({
        at: tick + (lag[k] ?? 0),
        run: () => h.session.reportViolation('INPUT_OVER_BUDGET', 'move:input', tick),
      });
    }
    events.sort((a, b) => a.at - b.at);
    let kickAt: number | null = null;
    for (const e of events) {
      h.setNow(e.at);
      e.run();
      if (kickAt === null && h.kicked.length > 0) kickAt = e.at - start;
    }
    expect(h.kicked).toEqual([expect.objectContaining({ reason: 'PROTOCOL_VIOLATION' })]);
    expect(kickAt).not.toBeNull();
    expect(kickAt ?? 0).toBeGreaterThanOrEqual(5_000);
    expect(kickAt ?? 0).toBeLessThanOrEqual(6_000);
  });
});
