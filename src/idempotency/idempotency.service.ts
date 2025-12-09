import { Injectable } from '@nestjs/common';
import { IdempotencyRepository } from '../database/repositories/idempotency.repository';
import { ConfigModule } from '../config/config.module';
import { AppLogger } from '../logger/logger.service';
import { RedisService } from '../cache/redis.service';

@Injectable()
export class IdempotencyService {
  private readonly logger = AppLogger.getInstance();
  private readonly CACHE_PREFIX = 'idempotency:';

  constructor(
    private readonly idempotencyRepository: IdempotencyRepository,
    private readonly redisService: RedisService,
  ) {}

  async getCachedResponse(key: string): Promise<Record<string, unknown> | null> {
    const cacheKey = `${this.CACHE_PREFIX}${key}`;

    // Try Redis cache first
    try {
      const cached = await this.redisService.get<{
        response: Record<string, unknown>;
        expiresAt: string;
      }>(cacheKey);

      if (cached) {
        const expiresAt = new Date(cached.expiresAt);
        if (new Date() < expiresAt) {
          this.logger.debug(`Idempotency cache HIT for key: ${key}`, 'IdempotencyService');
          return cached.response;
        } else {
          // Expired in cache, remove it
          await this.redisService.del(cacheKey);
        }
      }
    } catch (error) {
      this.logger.warn(
        `Redis cache miss/error for idempotency key: ${key}, falling back to DB`,
        'IdempotencyService',
      );
    }

    // Cache miss or error, fallback to database
    this.logger.debug(`Idempotency cache MISS for key: ${key}, checking DB`, 'IdempotencyService');
    const idempotencyKey = await this.idempotencyRepository.findByKey(key);

    if (!idempotencyKey) {
      return null;
    }

    // Check if expired
    if (new Date() > idempotencyKey.expiresAt) {
      await this.idempotencyRepository.delete(key);
      await this.redisService.del(cacheKey);
      return null;
    }

    // Cache the result for future requests
    const ttl = Math.floor((idempotencyKey.expiresAt.getTime() - Date.now()) / 1000);
    if (ttl > 0) {
      await this.redisService.set(
        cacheKey,
        {
          response: idempotencyKey.response,
          expiresAt: idempotencyKey.expiresAt.toISOString(),
        },
        ttl,
      );
    }

    return idempotencyKey.response;
  }

  async storeResponse(
    key: string,
    walletId: string,
    operationType: string,
    response: Record<string, unknown>,
  ): Promise<void> {
    const config = ConfigModule.getIdempotencyConfig();
    const expiresAt = new Date();
    expiresAt.setSeconds(expiresAt.getSeconds() + config.expirySeconds);

    // Store in database (source of truth)
    await this.idempotencyRepository.upsert(key, walletId, operationType, response, expiresAt);

    // Also cache in Redis
    const cacheKey = `${this.CACHE_PREFIX}${key}`;
    const ttl = config.expirySeconds;
    await this.redisService.set(
      cacheKey,
      {
        response,
        expiresAt: expiresAt.toISOString(),
      },
      ttl,
    );
  }

  async cleanupExpiredKeys(): Promise<void> {
    await this.idempotencyRepository.cleanupExpired();
  }
}
