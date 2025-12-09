import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { AppLogger } from '../../logger/logger.service';
import { BasePublisher } from './base-publisher';
import { WalletPublisher } from './wallet.publisher';
import { EventService } from '../../event/event.service';

/**
 * Centralized manager for all RabbitMQ publishers
 * Manages EventEmitter listeners and provides a registry for publishers
 */
@Injectable()
export class PublisherManager implements OnModuleInit, OnModuleDestroy {
  private readonly logger = AppLogger.getInstance();
  private readonly publishers: Map<string, BasePublisher> = new Map();

  constructor(
    private readonly walletPublisher: WalletPublisher,
    private readonly eventService: EventService,
  ) {}

  async onModuleInit() {
    await this.setupPublishers();
    await this.setupEventListeners();
    this.logger.info('PublisherManager initialized', 'PublisherManager');
  }

  async onModuleDestroy() {
    try {
      for (const publisher of this.publishers.values()) {
        if (publisher && typeof publisher.onModuleDestroy === 'function') {
          await publisher.onModuleDestroy();
        }
      }
      this.publishers.clear();
    } catch (error) {
      this.logger.error(
        'Error closing publishers',
        error instanceof Error ? error.stack : String(error),
        'PublisherManager',
      );
    }
    this.logger.info('PublisherManager stopped', 'PublisherManager');
  }

  private async setupPublishers() {
    this.publishers.set('wallet', this.walletPublisher);
    this.logger.info('Registered WalletPublisher', 'PublisherManager');
  }

  private async setupEventListeners() {
    try {
      const eventEmitter = this.eventService.getEventEmitter();
      this.walletPublisher.startListening(eventEmitter);

      this.logger.info('Event listeners configured for all publishers', 'PublisherManager');
    } catch (error) {
      this.logger.error(
        'Error setting up event listeners',
        error instanceof Error ? error.stack : String(error),
        'PublisherManager',
      );
    }
  }

  public getPublisher(name: string): BasePublisher | undefined {
    return this.publishers.get(name);
  }

  public registerPublisher(name: string, publisher: BasePublisher): void {
    this.publishers.set(name, publisher);
    this.logger.info(`Registered publisher: ${name}`, 'PublisherManager');
  }
}
