import { Module } from '@nestjs/common';
import { ConfigModule } from './config/config.module';
import { DatabaseModule } from './database/database.module';
import { WalletModule } from './wallet/wallet.module';
import { EventModule } from './event/event.module';
import { RabbitMQModule } from './rabbitmq/rabbitmq.module';
import { LoggerModule } from './logger/logger.module';
import { MetricsModule } from './metrics/metrics.module';
import { CacheModule } from './cache/cache.module';

@Module({
  imports: [
    LoggerModule,
    ConfigModule,
    DatabaseModule,
    CacheModule,
    MetricsModule,
    RabbitMQModule,
    WalletModule,
    EventModule,
  ],
})
export class AppModule {}
