import { Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../infra/config/app-config';
import { InputProcessor, inputProcessorOptions } from './input-processor';

/** `modules/movement` (P1-28, D-35): `InputProcessor` dùng chung cho session (lớp 1, `accept`) và world (lớp 2). */
@Module({
  providers: [
    {
      provide: InputProcessor,
      useFactory: (c: AppConfig) => new InputProcessor(inputProcessorOptions(c.INPUT_MAX_PER_SEC)),
      inject: [APP_CONFIG],
    },
  ],
  exports: [InputProcessor],
})
export class MovementModule {}
