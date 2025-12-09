import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import * as amqp from 'amqplib';
import { AppLogger } from '../../logger/logger.service';
import { ConfigModule } from '@/config/config.module';

export interface ConsumerConfig {
  exchangeName: string;
  queueName: string;
  dlqName: string;
  routingKey: string;
  maxRetries?: number;
  initialRetryDelay?: number;
}

export interface MessageHandler<T = any> {
  (message: T): Promise<void>;
}

@Injectable()
export abstract class BaseConsumer<T = any> implements OnModuleInit, OnModuleDestroy {
  protected connection: amqp.ChannelModel | null = null;
  protected channel: amqp.Channel | null = null;
  protected readonly logger = AppLogger.getInstance();
  protected readonly config: ConsumerConfig;
  protected readonly MAX_RETRIES: number;
  protected readonly INITIAL_RETRY_DELAY: number;

  constructor(config: ConsumerConfig) {
    this.config = config;
    this.MAX_RETRIES = config.maxRetries || 3;
    this.INITIAL_RETRY_DELAY = config.initialRetryDelay || 1000;
  }

  async onModuleInit() {
    await this.initializeConnection();
    await this.setupQueues();
  }

  async onModuleDestroy() {
    await this.closeConnection();
  }

  protected async initializeConnection() {
    const rabbitConfig = ConfigModule.getRabbitMQConfig();

    this.connection = await amqp.connect(rabbitConfig.url);
    this.channel = await this.connection.createChannel();

    if (!this.channel) {
      throw new Error('Failed to create RabbitMQ channel');
    }

    this.logger.info(
      `RabbitMQ connection established for ${this.config.queueName}`,
      'BaseConsumer',
    );
  }

  protected async setupQueues() {
    if (!this.channel) {
      throw new Error('RabbitMQ channel not initialized');
    }

    await this.channel.assertExchange(this.config.exchangeName, 'topic', {
      durable: true,
    });

    await this.channel.assertQueue(this.config.queueName, {
      durable: true,
      arguments: {
        'x-dead-letter-exchange': '', // Default exchange
        'x-dead-letter-routing-key': this.config.dlqName,
      },
    });

    await this.channel.assertQueue(this.config.dlqName, {
      durable: true,
    });

    await this.channel.bindQueue(
      this.config.queueName,
      this.config.exchangeName,
      this.config.routingKey,
    );

    this.logger.info(
      `Queues configured: ${this.config.queueName} -> ${this.config.dlqName}`,
      'BaseConsumer',
    );
  }

  protected async closeConnection() {
    if (this.channel) {
      await this.channel.close();
    }
    if (this.connection) {
      await this.connection.close();
    }
  }

  protected parseMessage(content: Buffer): T {
    return JSON.parse(content.toString());
  }

  async startConsuming(
    handler: (message: T, headers?: Record<string, any>) => Promise<void>,
  ): Promise<void> {
    if (!this.channel) {
      throw new Error('RabbitMQ channel not initialized');
    }

    await this.channel.consume(
      this.config.queueName,
      async (msg) => {
        if (!msg || !this.channel) return;

        let messageData: T | null = null;
        try {
          messageData = this.parseMessage(msg.content);
          const headers = msg.properties.headers || {};
          await handler(messageData, headers);
          this.channel.ack(msg);
        } catch (error) {
          await this.handleError(error, msg, messageData);
        }
      },
      { noAck: false },
    );

    this.logger.info(`Started consuming from queue: ${this.config.queueName}`, 'BaseConsumer');
  }

  protected async handleError(
    error: unknown,
    msg: amqp.ConsumeMessage,
    messageData: T | null,
  ): Promise<void> {
    if (!this.channel) return;

    const retryCount = (msg.properties.headers?.['x-retry-count'] as number) || 0;
    const newRetryCount = retryCount + 1;
    const messageId = this.getMessageId(messageData, msg);

    this.logger.error(
      `Error processing message ${messageId}, retry ${newRetryCount}/${this.MAX_RETRIES}`,
      error instanceof Error ? error.stack : String(error),
      'BaseConsumer',
    );

    if (newRetryCount <= this.MAX_RETRIES) {
      const delay = this.INITIAL_RETRY_DELAY * Math.pow(2, retryCount);
      this.logger.warn(
        `Retrying message ${messageId} in ${delay}ms (attempt ${newRetryCount}/${this.MAX_RETRIES})`,
        'BaseConsumer',
      );

      const updatedHeaders = {
        ...(msg.properties.headers || {}),
        'x-retry-count': newRetryCount,
        'x-retry-delay': delay,
      };

      this.channel.nack(msg, false, false);
      await new Promise((resolve) => setTimeout(resolve, delay));

      if (this.channel) {
        await this.channel.publish(
          this.config.exchangeName,
          msg.fields.routingKey || this.config.routingKey,
          msg.content,
          {
            persistent: true,
            messageId: msg.properties.messageId,
            headers: updatedHeaders,
          },
        );
      }
    } else {
      this.logger.error(
        `Max retries (${this.MAX_RETRIES}) exceeded for message ${messageId}, routing to DLQ`,
        'BaseConsumer',
      );

      this.channel.nack(msg, false, false);
    }
  }

  protected getMessageId(messageData: T | null, msg: amqp.ConsumeMessage): string {
    if (messageData && typeof messageData === 'object' && 'id' in messageData) {
      return String((messageData as any).id);
    }
    return msg.properties.messageId || 'unknown';
  }

  async publishMessage(
    message: T,
    routingKey?: string,
    headers?: Record<string, string>,
  ): Promise<void> {
    if (!this.channel) {
      throw new Error('RabbitMQ channel not initialized');
    }

    const messageContent = JSON.stringify(message);
    const finalRoutingKey = routingKey || this.config.routingKey;

    this.channel.publish(this.config.exchangeName, finalRoutingKey, Buffer.from(messageContent), {
      persistent: true,
      messageId: this.getMessageIdForPublish(message),
      headers: headers || {},
    });
  }

  protected getMessageIdForPublish(message: T): string {
    if (message && typeof message === 'object' && 'id' in message) {
      return String((message as any).id);
    }
    return `${Date.now()}-${Math.random()}`;
  }
}
