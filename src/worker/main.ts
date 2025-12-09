import { NestFactory } from '@nestjs/core';
import * as dotenv from 'dotenv';
import { WorkerModule } from './worker.module';
import { AppLogger } from '../logger/logger.service';

// Load .env file
dotenv.config();

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(WorkerModule);
  const logger = AppLogger.getInstance();

  logger.log('Background worker started and listening for events', 'Worker');

  // Keep the application running
  process.on('SIGINT', async () => {
    logger.log('Received SIGINT, shutting down gracefully', 'Worker');
    await app.close();
    process.exit(0);
  });

  process.on('SIGTERM', async () => {
    logger.log('Received SIGTERM, shutting down gracefully', 'Worker');
    await app.close();
    process.exit(0);
  });
}

bootstrap();
