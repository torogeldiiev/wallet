import { Injectable, OnModuleInit } from '@nestjs/common';
import * as amqp from 'amqplib';
import { AppLogger } from '../../logger/logger.service';
import { ConfigModule } from '../../config/config.module';

export interface PublisherConfig {
  exchangeName: string;
  routingKey: string;
  exchangeType?: 'direct' | 'topic' | 'fanout';
}

export interface IManagedPublisher {
  config: PublisherConfig;
}

/**
 * Abstract base class for RabbitMQ publishers
 * Provides common functionality for publishing messages to exchanges
 */
@Injectable()
export abstract class BasePublisher<T = any> implements OnModuleInit, IManagedPublisher {
  protected connection: amqp.ChannelModel | null = null;
  protected channel: amqp.Channel | null = null;
  protected readonly logger = AppLogger.getInstance();
  public readonly config: PublisherConfig;

  constructor(config: PublisherConfig) {
    this.config = {
      exchangeType: 'topic',
      ...config,
    };
  }

  async onModuleInit() {
    await this.initializeConnection();
    await this.setupExchange();
  }

  protected async initializeConnection() {
    const rabbitConfig = ConfigModule.getRabbitMQConfig();

    this.connection = await amqp.connect(rabbitConfig.url);
    this.channel = await this.connection.createChannel();

    if (!this.channel) {
      throw new Error('Failed to create RabbitMQ channel');
    }

    this.logger.info(
      `RabbitMQ publisher connection established for ${this.config.exchangeName}`,
      'BasePublisher',
    );
  }

  protected async setupExchange() {
    if (!this.channel) {
      throw new Error('RabbitMQ channel not initialized');
    }

    await this.channel.assertExchange(
      this.config.exchangeName,
      this.config.exchangeType || 'topic',
      {
        durable: true,
      },
    );

    this.logger.info(
      `Exchange configured: ${this.config.exchangeName} (${this.config.exchangeType})`,
      'BasePublisher',
    );
  }

  async publish(data: T, headers?: Record<string, string>): Promise<boolean> {
    if (!this.channel) {
      throw new Error('RabbitMQ channel not initialized');
    }

    try {
      const messageContent = JSON.stringify(data);
      const messageId = this.getMessageId(data);

      const success = this.channel.publish(
        this.config.exchangeName,
        this.config.routingKey,
        Buffer.from(messageContent),
        {
          persistent: true,
          messageId,
          headers: headers || {},
        },
      );

      if (!success) {
        this.logger.error(
          `Failed to publish message to ${this.config.exchangeName} with routing key ${this.config.routingKey}`,
          'BasePublisher',
        );
        return false;
      }

      return true;
    } catch (error) {
      this.logger.error(
        'Error publishing message',
        error instanceof Error ? error.stack : String(error),
        'BasePublisher',
      );
      throw error;
    }
  }

  protected getMessageId(data: T): string {
    if (data && typeof data === 'object' && 'id' in data) {
      return String((data as any).id);
    }
    return `${Date.now()}-${Math.random()}`;
  }

  async onModuleDestroy() {
    if (this.channel) {
      await this.channel.close();
    }
    if (this.connection) {
      await this.connection.close();
    }
  }
}
