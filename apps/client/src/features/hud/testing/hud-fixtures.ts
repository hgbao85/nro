// Dữ liệu mẫu cho test HUD (jsdom): `session:welcome.you`, `player:stats` (BigInt dạng chuỗi) và vào thế giới.
import type { PlayerStatsPayload, SessionWelcomeYou } from '@dw/shared';
import { act } from '@testing-library/react';
import { hudStore } from '../../../state/hud-store';

export const SAMPLE_SELF: SessionWelcomeYou = {
  eid: 7,
  characterId: '11111111-1111-4111-8111-111111111111',
  name: 'Mây_Bạc',
  race: 'HUMAN',
  level: 2,
  appearance: { gender: 'MALE', hairStyle: 0, hairColor: 0, outfitColor: 0 },
};

/** Cấp 2 (ngưỡng 100), `expToNext` = ngưỡng cấp 3 = 300; `power` vượt 2^53 để kiểm giữ nguyên chuỗi. */
export const SAMPLE_STATS: PlayerStatsPayload = {
  hp: 150,
  hpMax: 200,
  ki: 80,
  kiMax: 260,
  exp: '150',
  expToNext: '300',
  level: 2,
  power: '9007199254740993',
  potential: '12',
  gold: '0',
};

/** Ghi welcome + map:enter (`dawn_village` khu 1) + player:stats vào hud-store như game-session. */
export function enterWorld(stats: PlayerStatsPayload = SAMPLE_STATS): void {
  act(() => {
    const hud = hudStore.getState();
    hud.setSelf(SAMPLE_SELF);
    hud.setMap('dawn_village', 'dawn_village:1');
    hud.setStats(stats);
  });
}
