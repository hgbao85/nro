// QA – lập sẵn chuỗi input đi từ spawn tới portal bằng chính vật lý dùng chung (@dw/shared dist của bản checkout).
// Vì stepPlayer tất định và server mô phỏng đúng 1 bước mỗi input, chuỗi này đưa nhân vật tới portal trên server.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export async function loadShared(repo) {
  return import(pathToFileURL(join(repo, 'packages/shared/dist/index.js')).href);
}

export function loadMap(S, repo, mapId) {
  const json = JSON.parse(readFileSync(join(repo, 'packages/shared/content/maps', `${mapId}.tmj`), 'utf8'));
  const res = S.parseTiledMap(mapId, json);
  if (!res.ok) throw new Error(`parse ${mapId} lỗi`);
  const m = res.map;
  const grid = new S.CollisionGrid(m.collision.widthTiles, m.collision.heightTiles, Array.from(m.collision.values));
  return { map: m, grid };
}

/**
 * Tìm chuỗi buttons từ spawn tới khi hitbox chồng portal (tham lam + nhìn trước).
 * Mỗi bước chọn RIGHT/LEFT; nếu đi tiếp 12 bước sẽ rơi khỏi map hoặc không tiến thì thử nhảy.
 */
export function planToPortal(S, { map, grid }, spawnName = 'default', portalIndex = 0, maxSteps = 2400) {
  const spawn = map.spawns.find((s) => s.name === spawnName);
  const portal = map.portals[portalIndex];
  const dir = portal.x + portal.width / 2 > spawn.x ? S.Buttons.RIGHT : S.Buttons.LEFT;
  const sign = dir === S.Buttons.RIGHT ? 1 : -1;
  let st = S.createPlayerState(spawn.x, spawn.y, 'right', grid);
  const inputs = [];
  const inPortal = (s) => s.x + 10 > portal.x && s.x - 10 < portal.x + portal.width && s.y > portal.y && s.y - 44 < portal.y + portal.height;
  const sim = (s, seq) => { for (const b of seq) { s = S.stepPlayer(s, b, grid, S.TICK_SEC); if (S.isBelowMap(s, grid)) return null; } return s; };
  for (let i = 0; i < maxSteps; i++) {
    if (inPortal(st)) return { inputs, final: st, portal, spawn };
    const run = Array(12).fill(dir);
    const ahead = sim(st, run);
    let choice = dir;
    if (!ahead || (ahead.x - st.x) * sign < 40) {
      // thử nhảy: thả nút 1 bước nếu đang giữ JUMP (chỉ cạnh lên mới nhảy)
      const jumpSeq = [dir | S.Buttons.JUMP, ...Array(16).fill(dir | S.Buttons.JUMP)];
      const j = sim(st, jumpSeq);
      if (j && (j.x - st.x) * sign > 20) choice = st.jumpHeld ? dir : dir | S.Buttons.JUMP;
    }
    inputs.push(choice);
    st = S.stepPlayer(st, choice, grid, S.TICK_SEC);
    if (S.isBelowMap(st, grid)) return { inputs, final: st, portal, spawn, fell: true };
  }
  return { inputs, final: st, portal, spawn, timeout: true };
}

/**
 * Chuỗi buttons đưa nhân vật từ trạng thái `st` (hoặc spawn `spawnName`) tới gần `targetX` (±6 px), nhảy khi bị chặn.
 * Trả cả trạng thái cuối để nối tiếp kế hoạch sau (vật lý tất định nên server đi đúng như vậy).
 */
export function planToX(S, { map, grid }, targetX, { st = null, spawnName = 'default', maxSteps = 3000 } = {}) {
  if (!st) { const sp = map.spawns.find((s) => s.name === spawnName); st = S.createPlayerState(sp.x, sp.y, 'right', grid); }
  const inputs = [];
  const sim = (s, seq) => { for (const b of seq) { s = S.stepPlayer(s, b, grid, S.TICK_SEC); if (S.isBelowMap(s, grid)) return null; } return s; };
  for (let i = 0; i < maxSteps; i++) {
    if (Math.abs(st.x - targetX) <= 6 && st.vx === 0) return { inputs, final: st };
    if (Math.abs(st.x - targetX) <= 6) { inputs.push(0); st = S.stepPlayer(st, 0, grid, S.TICK_SEC); continue; }
    const toRight = targetX > st.x; const sign = toRight ? 1 : -1;
    const near = Math.abs(targetX - st.x) < 12;
    const dir = (toRight ? S.Buttons.RIGHT : S.Buttons.LEFT) | (near ? S.Buttons.WALK : 0);
    const ahead = sim(st, Array(12).fill(dir));
    let choice = dir;
    if (!near && (!ahead || (ahead.x - st.x) * sign < 40)) choice = st.jumpHeld ? dir : dir | S.Buttons.JUMP;
    inputs.push(choice);
    st = S.stepPlayer(st, choice, grid, S.TICK_SEC);
    if (S.isBelowMap(st, grid)) return { inputs, final: st, fell: true };
  }
  return { inputs, final: st, timeout: true };
}

/** Tìm chuỗi buttons từ spawn đi về một hướng cho tới khi rơi khỏi đáy map (isBelowMap), nhảy khi bị chặn. */
export function planToFall(S, { map, grid }, spawnName = 'default', toRight = true, maxSteps = 3000) {
  const spawn = map.spawns.find((s) => s.name === spawnName);
  const dir = toRight ? S.Buttons.RIGHT : S.Buttons.LEFT;
  const sign = toRight ? 1 : -1;
  let st = S.createPlayerState(spawn.x, spawn.y, toRight ? 'right' : 'left', grid);
  const inputs = [];
  const sim = (s, seq) => { for (const b of seq) { s = S.stepPlayer(s, b, grid, S.TICK_SEC); if (S.isBelowMap(s, grid)) return { below: true }; } return s; };
  for (let i = 0; i < maxSteps; i++) {
    const ahead = sim(st, Array(12).fill(dir));
    let choice = dir;
    if (!ahead.below && (ahead.x - st.x) * sign < 40) choice = st.jumpHeld ? dir : dir | S.Buttons.JUMP;
    inputs.push(choice);
    st = S.stepPlayer(st, choice, grid, S.TICK_SEC);
    if (S.isBelowMap(st, grid)) return { inputs, final: st, spawn, fell: true };
  }
  return { inputs, final: st, spawn, timeout: true };
}
