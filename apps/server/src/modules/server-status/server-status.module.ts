import { Module } from '@nestjs/common';
import { PublicStatusController } from './public-status.controller';
import { ServerStatusService } from './server-status.service';

/** `modules/server-status` (P1-22): bảo trì (D-14, D-31), thông báo, điều khoản. AuthModule và gateway dùng service. */
@Module({
  controllers: [PublicStatusController],
  providers: [ServerStatusService],
  exports: [ServerStatusService],
})
export class ServerStatusModule {}
