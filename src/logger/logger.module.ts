import { Global, Module } from '@nestjs/common';
import { AppLogger } from './logger.service';

@Global()
@Module({
  providers: [
    {
      provide: AppLogger,
      useFactory: () => AppLogger.getInstance(),
    },
  ],
  exports: [AppLogger],
})
export class LoggerModule {}
