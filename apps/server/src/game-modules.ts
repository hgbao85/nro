// Module game (ARCHITECTURE.md mục 5): map, movement, world, chat, session (+ dev-tools khi DEV_TOOLS, D-16).
// app.factory.ts truyền danh sách này vào `AppModule.register(config, extraImports)` nên app.module.ts không đổi;
// main.ts và integration test dựng cùng một đồ thị module.
import type { MapSource } from '@dw/shared';
import type { ModuleImports } from './app.module';
import type { AppConfig } from './infra/config/app-config';
import { ChatModule } from './modules/chat';
import { DevToolsModule } from './modules/dev-tools';
import { MapModule } from './modules/map';
import { MovementModule } from './modules/movement';
import { SessionModule } from './modules/session';
import { WorldModule } from './modules/world';

export interface GameModuleOverrides {
  /** Chỉ dùng trong test: bản .tmj đã sửa (cùng MAP_IDS). */
  mapSources?: readonly MapSource[];
}

export function gameModules(config: AppConfig, overrides: GameModuleOverrides = {}): ModuleImports {
  return [
    MapModule.forRoot(overrides.mapSources),
    MovementModule,
    WorldModule,
    ChatModule,
    SessionModule,
    ...(config.DEV_TOOLS ? [DevToolsModule] : []),
  ];
}
