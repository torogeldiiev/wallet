import { Injectable, OnModuleInit, OnModuleDestroy, Inject, forwardRef } from '@nestjs/common';
import { AppLogger } from '../../logger/logger.service';
import { BaseConsumer } from './base-consumer';
import { FraudDetectionConsumer } from './fraud-detection-consumer';
import { FraudDetectionService } from '../../worker/fraud-detection.service';
import { Event } from '../../event/entities/event.entity';

/**
 * Centralized manager for all RabbitMQ consumers
 * Manages consumer registration, handler registration, and automatically starts consumers
 */
@Injectable()
export class ConsumerManager implements OnModuleInit, OnModuleDestroy {
  private readonly logger = AppLogger.getInstance();
  private readonly consumers: Map<string, BaseConsumer> = new Map();
  private readonly handlers: Map<
    string,
    Array<(message: unknown, headers?: Record<string, unknown>) => Promise<void>>
  > = new Map();
  private started = false;

  constructor(
    private readonly fraudDetectionConsumer: FraudDetectionConsumer,
    @Inject(forwardRef(() => FraudDetectionService))
    private readonly fraudDetectionService: FraudDetectionService,
  ) {}

  async onModuleInit() {
    await this.setupConsumers();
    await this.registerHandlers();
    this.logger.info('ConsumerManager initialized', 'ConsumerManager');

    setTimeout(async () => {
      await this.startConsumers();
    }, 100);
  }

  async onModuleDestroy() {
    try {
      for (const consumer of this.consumers.values()) {
        if (consumer && typeof consumer.onModuleDestroy === 'function') {
          await consumer.onModuleDestroy();
        }
      }
      this.consumers.clear();
      this.handlers.clear();
    } catch (error) {
      this.logger.error(
        'Error closing consumers',
        error instanceof Error ? error.stack : String(error),
        'ConsumerManager',
      );
    }
    this.logger.info('ConsumerManager stopped', 'ConsumerManager');
  }

  private async setupConsumers() {
    this.consumers.set('fraud-detection', this.fraudDetectionConsumer);
    this.handlers.set('fraud-detection', []);

    this.logger.info('Registered FraudDetectionConsumer', 'ConsumerManager');
  }

  private async registerHandlers() {
    this.registerHandler('fraud-detection', async (message) => {
      await this.fraudDetectionService.processFraudDetection(message as Event);
    });

    this.logger.info('Registered fraud detection handler', 'ConsumerManager');
  }

  private async startConsumers() {
    if (this.started) {
      return;
    }

    if (!this.fraudDetectionService) {
      this.logger.info(
        'FraudDetectionService not available, skipping consumer startup',
        'ConsumerManager',
      );
      return;
    }

    for (const [name, consumer] of this.consumers.entries()) {
      const handlers = this.handlers.get(name) || [];

      if (handlers.length === 0) {
        this.logger.warn(`No handlers registered for consumer: ${name}`, 'ConsumerManager');
        continue;
      }

      try {
        if (consumer instanceof FraudDetectionConsumer) {
          const fraudConsumer = consumer as FraudDetectionConsumer;
          if (!fraudConsumer['channel']) {
            this.logger.warn(
              `Consumer ${name} not initialized, skipping startup`,
              'ConsumerManager',
            );
            continue;
          }

          const wrappedHandlers = handlers.map((handler) => fraudConsumer.wrapHandler(handler));
          await fraudConsumer.startConsuming(async (message) => {
            for (const wrappedHandler of wrappedHandlers) {
              try {
                await wrappedHandler(message);
              } catch (error) {
                this.logger.error(
                  `Error in handler for consumer ${name}`,
                  error instanceof Error ? error.stack : String(error),
                  'ConsumerManager',
                );
                throw error;
              }
            }
          });
        } else {
          if (!consumer['channel']) {
            this.logger.warn(
              `Consumer ${name} not initialized, skipping startup`,
              'ConsumerManager',
            );
            continue;
          }

          await consumer.startConsuming(async (message, headers) => {
            for (const handler of handlers) {
              try {
                await handler(message, headers);
              } catch (error) {
                this.logger.error(
                  `Error in handler for consumer ${name}`,
                  error instanceof Error ? error.stack : String(error),
                  'ConsumerManager',
                );
                throw error;
              }
            }
          });
        }

        this.logger.info(
          `Started consumer: ${name} with ${handlers.length} handler(s)`,
          'ConsumerManager',
        );
      } catch (error) {
        this.logger.error(
          `Failed to start consumer ${name}`,
          error instanceof Error ? error.stack : String(error),
          'ConsumerManager',
        );
      }
    }

    this.started = true;
  }

  public registerHandler(
    consumerName: string,
    handler: (message: unknown, headers?: Record<string, unknown>) => Promise<void>,
  ): void {
    if (!this.handlers.has(consumerName)) {
      this.handlers.set(consumerName, []);
    }

    const handlers = this.handlers.get(consumerName)!;
    handlers.push(handler);

    this.logger.info(`Registered handler for consumer: ${consumerName}`, 'ConsumerManager');

    if (this.started) {
      this.logger.warn(
        `Handler registered after consumer start for ${consumerName}. Consumer will need to be restarted.`,
        'ConsumerManager',
      );
    }
  }

  public getConsumer(name: string): BaseConsumer | undefined {
    return this.consumers.get(name);
  }

  public registerConsumer(name: string, consumer: BaseConsumer): void {
    this.consumers.set(name, consumer);
    this.handlers.set(name, []);
    this.logger.info(`Registered consumer: ${name}`, 'ConsumerManager');
  }
}
