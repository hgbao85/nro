// Map properties bắt buộc và kiểu Tiled của chúng (MASTER_SPEC.md Phần 5.1; QA-P0-50: parallax là texture key).
import type { MapIssueList } from './map-issues';
import type { MapProperties } from './map-types';
import { PropertyReader } from './tiled-properties';
import type { TiledProperty } from './tiled-types';
import { musicKey, parallaxFarKey, parallaxNearKey } from './tileset-layout';

const THEME_PATTERN = /^[a-z][a-z0-9_]*$/;

export function readMapProperties(
  props: readonly TiledProperty[] | undefined,
  issues: MapIssueList,
): MapProperties | undefined {
  const reader = new PropertyReader(props, issues, '');
  const displayName = reader.string('displayName');
  const bgTheme = reader.string('bgTheme');
  const parallaxFar = reader.string('parallaxFar');
  const parallaxNear = reader.string('parallaxNear');
  const music = reader.string('music');
  const version = reader.int('version', 1);

  let themeOk = bgTheme !== undefined;
  if (bgTheme !== undefined && !THEME_PATTERN.test(bgTheme)) {
    reader.reject('bgTheme', `"${bgTheme}" phải là chữ thường a-z, 0-9, _ (ví dụ village, meadow)`);
    themeOk = false;
  }
  if (themeOk && bgTheme !== undefined) {
    expectKey(reader, 'parallaxFar', parallaxFar, parallaxFarKey(bgTheme));
    expectKey(reader, 'parallaxNear', parallaxNear, parallaxNearKey(bgTheme));
    expectKey(reader, 'music', music, musicKey(bgTheme));
  }

  if (
    displayName === undefined ||
    bgTheme === undefined ||
    parallaxFar === undefined ||
    parallaxNear === undefined ||
    music === undefined ||
    version === undefined
  ) {
    return undefined;
  }
  return { displayName: displayName.normalize('NFC'), bgTheme, parallaxFar, parallaxNear, music, version };
}

function expectKey(reader: PropertyReader, name: string, actual: string | undefined, expected: string): void {
  if (actual !== undefined && actual !== expected) {
    reader.reject(name, `phải là texture/audio key "${expected}" theo bgTheme, đang là "${actual}"`);
  }
}
