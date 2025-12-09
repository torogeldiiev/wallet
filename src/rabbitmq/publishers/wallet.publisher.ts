import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { EventEmitter } from 'events';
import { BasePublisher, PublisherConfig } from './base-publisher';
import { Event } from '../../event/entities/event.entity';
import { getEventTypeName } from '../../event/event-type-mapper';

/**
 * Event name for wallet events in EventEmitter
 */
export const WALLET_EVENT_EMITTED = 'wallet:event:created';

/**
 * Listens to EventEmitter for wallet events and publishes them to RabbitMQ
 */
@Injectable()
export class WalletPublisher extends BasePublisher<Event> implements OnModuleInit, OnModuleDestroy {
  private eventEmitter: EventEmitter | null = null;
  private eventHandler: ((event: Event) => Promise<void>) | null = null;

  constructor() {
    const config: PublisherConfig = {
      exchangeName: 'wallet_events',
      routingKey: 'wallet.*',
      exchangeType: 'topic',
    };
    super(config);
  }

  async onModuleInit() {
    await super.onModuleInit();
    await this.setupEventListeners();
  }

  private async setupEventListeners() {}

  startListening(eventEmitter: EventEmitter): void {
    this.eventEmitter = eventEmitter;

    this.eventHandler = async (event: Event) => {
      try {
        await this.handleEvent(event);
      } catch (error) {
        this.logger.error(
          `Failed to publish wallet event ${event.id}`,
          error instanceof Error ? error.stack : String(error),
          'WalletPublisher',
        );
      }
    };

    this.eventEmitter.on(WALLET_EVENT_EMITTED, this.eventHandler);

    this.logger.info('Wallet publisher started listening to events', 'WalletPublisher');
  }

  async onModuleDestroy() {
    if (this.eventEmitter && this.eventHandler) {
      this.eventEmitter.removeListener(WALLET_EVENT_EMITTED, this.eventHandler);
      this.eventHandler = null;
      this.eventEmitter = null;
    }
    await super.onModuleDestroy();
  }

  private async handleEvent(event: Event): Promise<void> {
    const eventTypeName = getEventTypeName(event.eventType);
    const routingKey = `wallet.${eventTypeName.toLowerCase()}`;

    const success = await this.publish(event);

    if (success) {
      this.logger.debug(
        `Published wallet event ${event.id} to ${this.config.exchangeName} with routing key ${routingKey}`,
        'WalletPublisher',
      );
    } else {
      throw new Error(`Failed to publish event ${event.id}`);
    }
  }

  protected getMessageId(event: Event): string {
    return event.id?.toString() || `${Date.now()}-${Math.random()}`;
  }
}
