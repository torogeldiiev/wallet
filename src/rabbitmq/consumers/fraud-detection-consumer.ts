import { Injectable } from '@nestjs/common';
import { BaseConsumer, ConsumerConfig } from './base-consumer';
import { Event } from '../../event/entities/event.entity';
import { EventRepository } from '../../database/repositories/event.repository';

@Injectable()
export class FraudDetectionConsumer extends BaseConsumer<Event> {
  constructor(private readonly eventRepository: EventRepository) {
    const config: ConsumerConfig = {
      exchangeName: 'wallet_events',
      queueName: 'fraud_detection_queue',
      dlqName: 'fraud_detection_dlq',
      routingKey: 'wallet.*',
      maxRetries: 3,
      initialRetryDelay: 1000,
    };
    super(config);
  }

  protected parseMessage(content: Buffer): Event {
    const eventData = JSON.parse(content.toString());
    return {
      id: eventData.id,
      walletId: eventData.walletId,
      eventType: eventData.eventType,
      payload: eventData.payload,
      createdAt: new Date(eventData.createdAt),
      processed: eventData.processed || false,
      correlationId: eventData.correlationId,
      transferId: eventData.transferId,
    };
  }

  protected getMessageId(messageData: Event | null, msg: any): string {
    return messageData?.id?.toString() || msg.properties.messageId || 'unknown';
  }

  protected getMessageIdForPublish(message: Event): string {
    return message.id?.toString() || `${Date.now()}-${Math.random()}`;
  }

  wrapHandler(handler: (event: Event) => Promise<void>): (event: Event) => Promise<void> {
    return async (event: Event) => {
      try {
        const isProcessed = await this.eventRepository.isProcessed(event.id);

        if (isProcessed) {
          this.logger.debug(
            `Event ${event.id} already processed, skipping`,
            'FraudDetectionConsumer',
          );
          return;
        }

        await handler(event);
        await this.eventRepository.markAsProcessed(event.id);
      } catch (error) {
        this.logger.error(
          `Error processing event ${event.id}`,
          error instanceof Error ? error.stack : String(error),
          'FraudDetectionConsumer',
        );
        throw error;
      }
    };
  }
}
