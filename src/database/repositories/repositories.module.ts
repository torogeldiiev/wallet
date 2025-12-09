import { Module } from '@nestjs/common';
import { WalletRepository } from './wallet.repository';
import { EventRepository } from './event.repository';
import { IdempotencyRepository } from './idempotency.repository';
import { TransferRepository } from './transfer.repository';
import { FraudIncidentRepository } from './fraud-incident.repository';
import { DatabaseModule } from '../database.module';

@Module({
  imports: [DatabaseModule],
  providers: [
    WalletRepository,
    EventRepository,
    IdempotencyRepository,
    TransferRepository,
    FraudIncidentRepository,
  ],
  exports: [
    WalletRepository,
    EventRepository,
    IdempotencyRepository,
    TransferRepository,
    FraudIncidentRepository,
  ],
})
export class RepositoriesModule {}
