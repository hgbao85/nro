// So HUD và cửa sổ Thông tin nhân vật với `player:stats` (NT1-33, HUD-01..03, D-34, D-37): thanh HP/KI/EXP mang
// `data-value`/`data-max` (EXP thêm `data-level`, `data-ratio` 6 chữ số thập phân) để so khớp tuyệt đối (A-235).
import { expect, type Page } from '@playwright/test';
import type { PlayerStatsPayload, Race } from '../../packages/shared/src/protocol/payloads';
import { isRecord } from './json';
import { sharedProgression, sharedStats } from './shared';
import type { SocketFrame, SocketFrameLog } from './socket-frames';
import { characterInfoField, TID } from './test-ids';

function num(value: Record<string, unknown>, key: string): number {
  const v = value[key];
  if (typeof v !== 'number') throw new Error(`player:stats thiếu số "${key}"`);
  return v;
}

function str(value: Record<string, unknown>, key: string): string {
  const v = value[key];
  if (typeof v !== 'string') throw new Error(`player:stats thiếu chuỗi "${key}"`);
  return v;
}

/** Payload `player:stats` của một frame (PROTOCOL.md mục 5.13: BigInt dạng chuỗi thập phân). */
export function readPlayerStats(frame: SocketFrame): PlayerStatsPayload {
  return parsePlayerStats(frame.args[0]);
}

/** `PlayerStatsPayload` từ JSON không tin cậy (frame socket hoặc `stats` của phản hồi công cụ dev). */
export function parsePlayerStats(p: unknown): PlayerStatsPayload {
  if (!isRecord(p)) throw new Error('player:stats không phải object');
  return {
    hp: num(p, 'hp'),
    hpMax: num(p, 'hpMax'),
    ki: num(p, 'ki'),
    kiMax: num(p, 'kiMax'),
    exp: str(p, 'exp'),
    expToNext: str(p, 'expToNext'),
    level: num(p, 'level'),
    power: str(p, 'power'),
    potential: str(p, 'potential'),
    gold: str(p, 'gold'),
  };
}

/** `player:stats` mới nhất đã nhận; chờ tới khi có ít nhất `minCount` frame. */
export async function latestStats(frames: SocketFrameLog, minCount = 1): Promise<PlayerStatsPayload> {
  await expect.poll(() => frames.received('player:stats').length, { timeout: 10_000 }).toBeGreaterThanOrEqual(minCount);
  const all = frames.received('player:stats');
  const last = all[all.length - 1];
  if (last === undefined) throw new Error('Chưa nhận player:stats');
  return readPlayerStats(last);
}

/** Thanh HP/KI/EXP, cấp trên HUD khớp tuyệt đối `stats`. */
export async function expectHudMatchesStats(page: Page, stats: PlayerStatsPayload): Promise<void> {
  const bars = [
    { id: TID.hudHpBar, value: stats.hp, max: stats.hpMax },
    { id: TID.hudKiBar, value: stats.ki, max: stats.kiMax },
  ];
  for (const bar of bars) {
    const el = page.getByTestId(bar.id);
    await expect(el).toHaveAttribute('data-value', String(bar.value));
    await expect(el).toHaveAttribute('data-max', String(bar.max));
    await expect(el).toHaveAttribute('role', 'progressbar');
    await expect(el).toHaveAttribute('aria-valuenow', String(bar.value));
    await expect(el).toHaveAttribute('aria-valuemax', String(bar.max));
    await expect(el).toContainText(`${bar.value}/${bar.max}`);
  }
  const exp = page.getByTestId(TID.hudExpBar);
  await expect(exp).toHaveAttribute('data-value', stats.exp);
  await expect(exp).toHaveAttribute('data-max', stats.expToNext);
  await expect(exp).toHaveAttribute('data-level', String(stats.level));
  const ratio = sharedProgression.expBarRatio(stats.level, BigInt(stats.exp), BigInt(stats.expToNext));
  await expect.poll(async () => Number(await exp.getAttribute('data-ratio'))).toBeCloseTo(ratio, 6);
  await expect(page.getByTestId(TID.hudLevel)).toHaveAttribute('data-value', String(stats.level));
}

const RACES: readonly Race[] = ['HUMAN', 'SPIRIT', 'BLOOD'];

/** Tộc trả về từ REST (chuỗi) → `Race`. */
export function asRace(value: string): Race {
  const race = RACES.find((r) => r === value);
  if (race === undefined) throw new Error(`Tộc không hợp lệ: ${value}`);
  return race;
}

/** Cửa sổ Thông tin nhân vật (đang mở) khớp `stats` và chỉ số dẫn xuất của tộc (D-34, A-93). */
export async function expectCharacterInfoMatches(
  page: Page,
  stats: PlayerStatsPayload,
  character: { name: string; race: Race },
): Promise<void> {
  const derived = sharedStats.deriveStats(character.race);
  const expected: ReadonlyArray<readonly [Parameters<typeof characterInfoField>[0], string]> = [
    ['name', character.name],
    ['race', character.race],
    ['level', String(stats.level)],
    ['hp', String(stats.hp)],
    ['ki', String(stats.ki)],
    ['exp', stats.exp],
    ['power', stats.power],
    ['potential', stats.potential],
    ['gold', stats.gold],
    ['atk', String(derived.atk)],
    ['def', String(derived.def)],
    ['crit', String(derived.critBp)],
    ['dodge', String(derived.dodgeBp)],
  ];
  const info = page.getByTestId(TID.characterInfoWindow);
  for (const [field, value] of expected) {
    await expect(info.getByTestId(characterInfoField(field)), field).toHaveAttribute('data-value', value);
  }
}
