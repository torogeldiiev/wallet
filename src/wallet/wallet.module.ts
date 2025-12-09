import { Module } from '@nestjs/common';
import { WalletController } from './wallet.controller';
import { WalletService } from './wallet.service';
import { EventModule } from '../event/event.module';
import { IdempotencyModule } from '../idempotency/idempotency.module';
import { DatabaseModule } from '../database/database.module';
import { RepositoriesModule } from '../database/repositories/repositories.module';
import { CacheModule } from '../cache/cache.module';

@Module({
  imports: [DatabaseModule, RepositoriesModule, EventModule, IdempotencyModule, CacheModule],
  controllers: [WalletController],
  providers: [WalletService],
  exports: [WalletService],
})
export class WalletModule {}
