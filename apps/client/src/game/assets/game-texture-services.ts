// Dịch vụ texture theo từng Phaser.Game (TextureManager dùng chung mọi scene): texture map đếm tham chiếu và cache
// texture nhân vật sinh lười. BootScene không sinh trước texture nhân vật nào (D-40, ARCHITECTURE.md mục 6.4).
import type { Appearance, Race } from '@dw/shared';
import type Phaser from 'phaser';
import { CharacterTextureCache } from './character-texture-cache';
import { MapTextureLoader } from './map-texture-loader';
import { createPhaserTextureSink } from './phaser-texture-sink';
import type { CharacterTextureKey } from './texture-keys';

export interface GameTextureServices {
  readonly maps: MapTextureLoader;
  readonly characters: CharacterTextureCache;
}

const servicesByGame = new WeakMap<Phaser.Game, GameTextureServices>();

export function gameTextureServices(scene: Phaser.Scene): GameTextureServices {
  const game = scene.sys.game;
  let services = servicesByGame.get(game);
  if (services === undefined) {
    const sink = createPhaserTextureSink(game.textures, game.anims);
    services = { maps: new MapTextureLoader(sink), characters: new CharacterTextureCache(sink) };
    servicesByGame.set(game, services);
  }
  return services;
}

/**
 * Bảo đảm có texture `char_{race}_h{n}_c{n}_o{n}_g{g}` (sinh lười) và giữ một tham chiếu cho entity gọi;
 * entity rời AOI hoặc bị huỷ phải gọi `releaseCharacterTexture` (texture được gỡ sau 30 giây không ai dùng).
 */
export function ensureCharacterTexture(scene: Phaser.Scene, race: Race, appearance: Appearance): CharacterTextureKey {
  return gameTextureServices(scene).characters.acquire(race, appearance);
}

export function releaseCharacterTexture(scene: Phaser.Scene, key: CharacterTextureKey): void {
  gameTextureServices(scene).characters.release(key);
}
