import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { createClient, RedisClientType } from 'redis';
import { ConfigModule } from '../config/config.module';
import { AppLogger } from '../logger/logger.service';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private client: RedisClientType | null = null;
  private readonly logger = AppLogger.getInstance();

  async onModuleInit() {
    const config = ConfigModule.getRedisConfig();
    this.client = createClient({
      socket: {
        host: config.host,
        port: config.port,
        connectTimeout: config.connectTimeout,
        reconnectStrategy: config.retryStrategy,
      },
      password: config.password,
      database: config.db,
    });

    this.client.on('error', (err: Error) => {
      this.logger.error(
        'Redis Client Error',
        err instanceof Error ? err.stack : String(err),
        'RedisService',
      );
    });

    this.client.on('connect', () => {
      this.logger.log('Redis client connecting...', 'RedisService');
    });

    this.client.on('ready', () => {
      this.logger.log('Redis client ready', 'RedisService');
    });

    this.client.on('reconnecting', () => {
      this.logger.warn('Redis client reconnecting...', 'RedisService');
    });

    await this.client.connect();
    this.logger.log(`Redis connected to ${config.host}:${config.port}`, 'RedisService');
  }

  async onModuleDestroy() {
    if (this.client) {
      await this.client.quit();
      this.logger.log('Redis client disconnected', 'RedisService');
    }
  }

  getClient(): RedisClientType {
    if (!this.client) {
      throw new Error('Redis client not initialized');
    }
    return this.client;
  }

  async get<T = string>(key: string): Promise<T | null> {
    if (!this.client) {
      return null;
    }

    try {
      const value = await this.client.get(key);
      if (value === null) {
        return null;
      }
      try {
        return JSON.parse(value) as T;
      } catch {
        return value as T;
      }
    } catch (error) {
      this.logger.error(
        `Redis GET error for key: ${key}`,
        error instanceof Error ? error.stack : String(error),
        'RedisService',
      );
      return null;
    }
  }

  async set(key: string, value: any, ttlSeconds?: number): Promise<boolean> {
    if (!this.client) {
      return false;
    }

    try {
      const serialized = typeof value === 'string' ? value : JSON.stringify(value);
      if (ttlSeconds) {
        await this.client.setEx(key, ttlSeconds, serialized);
      } else {
        await this.client.set(key, serialized);
      }
      return true;
    } catch (error) {
      this.logger.error(
        `Redis SET error for key: ${key}`,
        error instanceof Error ? error.stack : String(error),
        'RedisService',
      );
      return false;
    }
  }

  async del(key: string): Promise<boolean> {
    if (!this.client) {
      return false;
    }

    try {
      await this.client.del(key);
      return true;
    } catch (error) {
      this.logger.error(
        `Redis DEL error for key: ${key}`,
        error instanceof Error ? error.stack : String(error),
        'RedisService',
      );
      return false;
    }
  }

  async exists(key: string): Promise<boolean> {
    if (!this.client) {
      return false;
    }

    try {
      const result = await this.client.exists(key);
      return result === 1;
    } catch (error) {
      this.logger.error(
        `Redis EXISTS error for key: ${key}`,
        error instanceof Error ? error.stack : String(error),
        'RedisService',
      );
      return false;
    }
  }

  async expire(key: string, seconds: number): Promise<boolean> {
    if (!this.client) {
      return false;
    }

    try {
      await this.client.expire(key, seconds);
      return true;
    } catch (error) {
      this.logger.error(
        `Redis EXPIRE error for key: ${key}`,
        error instanceof Error ? error.stack : String(error),
        'RedisService',
      );
      return false;
    }
  }
}
