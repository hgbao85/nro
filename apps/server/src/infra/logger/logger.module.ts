import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { APP_CONFIG, type AppConfig } from '../config/app-config';
import { buildLoggerParams } from './logger-options';

/** nestjs-pino toàn cục (LoggerModule của nestjs-pino là module global). */
@Module({
  imports: [
    LoggerModule.forRootAsync({
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => buildLoggerParams(config),
    }),
  ],
})
export class AppLoggerModule {}
