import type { MapSource } from '@dw/shared';
import { type DynamicModule, Module } from '@nestjs/common';
import { MAP_SOURCES, readMapSources } from './map-sources';
import { MapService } from './map.service';

/**
 * `modules/map` (P1-27): module global, chỉ phụ thuộc file map trong `@dw/shared`. `forRoot(sources)` cho phép test
 * thay bằng bản .tmj đã sửa (cùng MAP_IDS); mặc định đọc từ `@dw/shared/content/maps/`.
 */
@Module({})
export class MapModule {
  static forRoot(sources?: readonly MapSource[]): DynamicModule {
    return {
      module: MapModule,
      global: true,
      providers: [{ provide: MAP_SOURCES, useValue: sources ?? readMapSources() }, MapService],
      exports: [MapService],
    };
  }
}
