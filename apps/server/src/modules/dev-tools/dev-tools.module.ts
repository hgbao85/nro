import { Module } from '@nestjs/common';
import { AuthModule } from '../auth';
import { CharacterModule } from '../character';
import { WorldModule } from '../world';
import { DevMetricsController } from './dev-metrics.controller';
import { DevStatsController } from './dev-stats.controller';
import { DevStatsService } from './dev-stats.service';

/**
 * `modules/dev-tools` (P1-24, P1-35, D-16, D-19): chỉ được `gameModules` nạp khi `config.DEV_TOOLS` (NODE_ENV=development
 * và DEV_TOOLS=true); không nạp thì route không tồn tại → 404 NOT_FOUND. Phụ thuộc auth, character, world, audit, prisma.
 */
@Module({
  imports: [AuthModule, CharacterModule, WorldModule],
  controllers: [DevStatsController, DevMetricsController],
  providers: [DevStatsService],
})
export class DevToolsModule {}
