import { Module, Global, forwardRef } from '@nestjs/common';
import { FraudDetectionConsumer } from './consumers/fraud-detection-consumer';
import { WalletPublisher } from './publishers/wallet.publisher';
import { PublisherManager } from './publishers/publisher-manager';
import { ConsumerManager } from './consumers/consumer-manager';
import { EventModule } from '../event/event.module';
import { RepositoriesModule } from '../database/repositories/repositories.module';
import { WorkerModule } from '../worker/worker.module';

@Global()
@Module({
  imports: [EventModule, RepositoriesModule, forwardRef(() => WorkerModule)],
  providers: [
    FraudDetectionConsumer,
    WalletPublisher,
    PublisherManager,
    ConsumerManager,
  ],
  exports: [FraudDetectionConsumer, WalletPublisher, PublisherManager, ConsumerManager],
})
export class RabbitMQModule {}
