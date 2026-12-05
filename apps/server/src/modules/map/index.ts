// Barrel của modules/map: module khác chỉ import từ đây.
export { buildLoadedMap, type LoadedMap, type LoadedPortal } from './loaded-map';
export { MAP_SOURCES, readMapSources, sharedMapsDir } from './map-sources';
export { MapModule } from './map.module';
export { type MapLookup, MapService } from './map.service';
export {
  type PositionResetReason,
  type ResolvedPosition,
  resolveLoadPosition,
  type StoredPosition,
} from './position-resolver';
