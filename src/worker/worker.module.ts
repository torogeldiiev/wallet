import { Module, forwardRef } from '@nestjs/common';
import { ConfigModule } from '../config/config.module';
import { DatabaseModule } from '../database/database.module';
import { RabbitMQModule } from '../rabbitmq/rabbitmq.module';
import { EventModule } from '../event/event.module';
import { LoggerModule } from '../logger/logger.module';
import { RepositoriesModule } from '../database/repositories/repositories.module';
import { FraudDetectionService } from './fraud-detection.service';
import { FraudDetectionConsumer } from '../rabbitmq/consumers/fraud-detection-consumer';

@Module({
  imports: [
    LoggerModule,
    ConfigModule,
    DatabaseModule,
    forwardRef(() => RabbitMQModule),
    EventModule,
    RepositoriesModule,
  ],
  providers: [FraudDetectionService, FraudDetectionConsumer],
  exports: [FraudDetectionService],
})
export class WorkerModule {}
