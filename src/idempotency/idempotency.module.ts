import { Module } from '@nestjs/common';
import { IdempotencyService } from './idempotency.service';
import { RepositoriesModule } from '../database/repositories/repositories.module';
import { CacheModule } from '../cache/cache.module';

@Module({
  imports: [RepositoriesModule, CacheModule],
  providers: [IdempotencyService],
  exports: [IdempotencyService],
})
export class IdempotencyModule {}
