// Phần hiển thị của một map trong WorldScene (C5.2): 3 layer tile hiển thị (`background_decor`, `ground`,
// `foreground_decor`; layer `collision` không bao giờ được vẽ), decor gốc (0.5, 1), hiệu ứng portal (blend ADD,
// ASSETS.md mục 4.10). `destroy()` gỡ mọi object đã tạo. Texture đã được MapAssets giữ trước khi dựng.
import { MapLayer, TILE_SIZE, TILESET_MARGIN, TILESET_SPACING, themeTilesetName } from '@dw/shared';
import Phaser from 'phaser';
import { ART_SCALE, decorKey, FX_PORTAL_KEY, MAP_THEMES, themeTilesetKey, type MapTheme } from '../assets/texture-keys';
import { tilemapCacheKey } from '../runtime/map-assets';
import type { LoadedMapView } from '../runtime/map-data-loader';
import { Depth } from './depths';

const PORTAL_ANIM_KEY = `${FX_PORTAL_KEY}_spin`;

const VISUAL_LAYERS: readonly (readonly [string, number])[] = [
  [MapLayer.BACKGROUND_DECOR, Depth.TILES_BACKGROUND],
  [MapLayer.GROUND, Depth.TILES_GROUND],
  [MapLayer.FOREGROUND_DECOR, Depth.TILES_FOREGROUND],
];

export function isMapTheme(value: string): value is MapTheme {
  return (MAP_THEMES as readonly string[]).includes(value);
}

export class WorldMapView {
  readonly theme: MapTheme;
  private readonly tilemap: Phaser.Tilemaps.Tilemap;
  private readonly objects: Phaser.GameObjects.GameObject[] = [];

  constructor(scene: Phaser.Scene, map: LoadedMapView) {
    const theme = map.parsed.properties.bgTheme;
    if (!isMapTheme(theme)) throw new Error(`map ${map.mapId}: bgTheme lạ "${theme}"`);
    this.theme = theme;
    this.tilemap = scene.make.tilemap({ key: tilemapCacheKey(map.mapId) });
    const tileset = this.tilemap.addTilesetImage(
      themeTilesetName(theme),
      themeTilesetKey(theme),
      TILE_SIZE,
      TILE_SIZE,
      TILESET_MARGIN,
      TILESET_SPACING,
    );
    if (tileset === null) throw new Error(`map ${map.mapId}: thiếu tileset ${themeTilesetName(theme)}`);
    for (const [name, depth] of VISUAL_LAYERS) {
      const layer = this.tilemap.createLayer(name, tileset, 0, 0);
      if (layer === null) throw new Error(`map ${map.mapId}: thiếu layer ${name}`);
      layer.setDepth(depth);
    }
    for (const d of map.parsed.decor) {
      const image = scene.add.image(d.x, d.y, decorKey(d.kind)).setOrigin(0.5, 1).setScale(ART_SCALE);
      this.objects.push(image.setDepth(Depth.DECOR));
    }
    for (const p of map.parsed.portals) {
      const fx = scene.add.sprite(p.x + p.width / 2, p.y + p.height, FX_PORTAL_KEY);
      fx.setOrigin(0.5, 1).setScale(ART_SCALE).setBlendMode(Phaser.BlendModes.ADD).setDepth(Depth.PORTAL_FX);
      if (scene.anims.exists(PORTAL_ANIM_KEY)) fx.play(PORTAL_ANIM_KEY);
      this.objects.push(fx);
    }
  }

  destroy(): void {
    for (const o of this.objects.splice(0)) o.destroy();
    this.tilemap.destroy();
  }
}
