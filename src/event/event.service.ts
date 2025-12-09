import { Injectable } from '@nestjs/common';
import { EventEmitter } from 'events';
import { EventRepository } from '../database/repositories/event.repository';
import { Event, EventType } from './entities/event.entity';
import { AppLogger } from '../logger/logger.service';
import { WALLET_EVENT_EMITTED } from '../rabbitmq/publishers/wallet.publisher';

@Injectable()
export class EventService {
  private readonly logger = AppLogger.getInstance();
  private readonly eventEmitter: EventEmitter;

  constructor(private readonly eventRepository: EventRepository) {
    this.eventEmitter = new EventEmitter();
  }

  /**
   * Get EventEmitter instance for publishers to listen to
   */
  getEventEmitter(): EventEmitter {
    return this.eventEmitter;
  }

  async createEvent(
    walletId: string,
    eventType: EventType,
    payload: Record<string, unknown>,
    correlationId?: string,
    transferId?: string,
  ): Promise<Event> {
    const savedEvent = await this.eventRepository.create(
      walletId,
      eventType,
      payload,
      correlationId,
      transferId,
    );

    try {
      this.eventEmitter.emit(WALLET_EVENT_EMITTED, savedEvent);
    } catch (error) {
      this.logger.error(
        `Failed to emit event ${savedEvent.id} to EventEmitter`,
        error instanceof Error ? error.stack : String(error),
        'EventService',
      );
    }

    return savedEvent;
  }

  async getWalletHistory(walletId: string): Promise<Event[]> {
    return this.eventRepository.findByWalletId(walletId);
  }

  async markAsProcessed(eventId: number): Promise<void> {
    await this.eventRepository.markAsProcessed(eventId);
  }

  async getEventById(eventId: number): Promise<Event | null> {
    return this.eventRepository.findById(eventId);
  }
}
