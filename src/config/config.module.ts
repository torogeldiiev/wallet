import { Module } from '@nestjs/common';
import * as dotenv from 'dotenv';

// Load .env file
dotenv.config();

@Module({})
export class ConfigModule {
  static getDatabaseConfig() {
    return {
      host: process.env.DATABASE_HOST || 'localhost',
      port: parseInt(process.env.DATABASE_PORT || '5437', 10),
      username: process.env.DATABASE_USER || 'postgres',
      password: process.env.DATABASE_PASSWORD || 'postgres',
      database: process.env.DATABASE_NAME || 'wallet_db',
    };
  }

  static getRabbitMQConfig() {
    const user = process.env.RABBITMQ_USER || process.env.DATABASE_USER || 'postgres';
    const password = process.env.RABBITMQ_PASSWORD || process.env.DATABASE_PASSWORD || 'postgres';
    const host = process.env.RABBITMQ_HOST || 'localhost';
    const port = process.env.RABBITMQ_PORT || '5673';

    return {
      url: process.env.RABBITMQ_URL || `amqp://${user}:${password}@${host}:${port}`,
      user,
      password,
      host,
      port: parseInt(port, 10),
      managementPort: parseInt(process.env.RABBITMQ_MANAGEMENT_PORT || '15673', 10),
    };
  }

  static getIdempotencyConfig() {
    return {
      expirySeconds: parseInt(process.env.IDEMPOTENCY_KEY_EXPIRY || '86400', 10),
    };
  }

  static getSqlLoggingConfig() {
    return {
      maxSqlLogLength: parseInt(process.env.MAX_SQL_LOG_LENGTH || '1000', 10),
      maxParamsLogLength: parseInt(process.env.MAX_PARAMS_LOG_LENGTH || '500', 10),
    };
  }

  static getDatabasePoolConfig() {
    return {
      min: parseInt(process.env.DB_POOL_MIN || '2', 10),
      max: parseInt(process.env.DB_POOL_MAX || '20', 10),
      idleTimeoutMillis: parseInt(process.env.DB_IDLE_TIMEOUT_MS || '30000', 10),
      connectionTimeoutMillis: parseInt(process.env.DB_CONNECTION_TIMEOUT_MS || '2000', 10),
    };
  }

  static getRedisConfig() {
    return {
      host: process.env.REDIS_HOST || 'localhost',
      port: parseInt(process.env.REDIS_PORT || '6378', 10),
      password: process.env.REDIS_PASSWORD || undefined,
      db: parseInt(process.env.REDIS_DB || '0', 10),
      connectTimeout: parseInt(process.env.REDIS_CONNECT_TIMEOUT || '10000', 10),
      retryStrategy: (times: number) => {
        const delay = Math.min(times * 50, 2000);
        return delay;
      },
    };
  }
}
