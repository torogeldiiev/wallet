import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import * as dotenv from 'dotenv';
import { AppModule } from './app.module';
import { AppLogger } from './logger/logger.service';
import { DatabaseService } from './database/database.service';

dotenv.config();

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const logger = AppLogger.getInstance();

  try {
    const db = app.get(DatabaseService);
    await db.healthCheck();
    logger.log('Database health check: OK', 'Bootstrap');
  } catch (error) {
    logger.error(
      'Database health check failed',
      error instanceof Error ? error.stack : String(error),
      'Bootstrap',
    );
    process.exit(1);
  }

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.enableCors();

  const port = process.env.PORT || 3000;
  await app.listen(port);
  logger.log(`Application is running on: http://localhost:${port}`, 'Bootstrap');
}

bootstrap();
