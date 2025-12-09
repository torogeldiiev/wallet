import { Injectable, LoggerService } from '@nestjs/common';
import { EventEmitter } from 'events';
import * as winston from 'winston';
import { ILogger } from '../database/types/logger-types';

@Injectable()
export class AppLogger implements LoggerService, ILogger {
  private eventEmitter: EventEmitter;
  private logger: winston.Logger;

  private static instance: AppLogger;

  private constructor() {
    this.eventEmitter = new EventEmitter();
    const isDevelopment = process.env.NODE_ENV === 'development';

    this.logger = winston.createLogger({
      level: isDevelopment ? 'debug' : 'info',
      format: winston.format.combine(
        winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
        winston.format.errors({ stack: true }),
        winston.format.splat(),
        winston.format.json(),
      ),
      defaultMeta: { service: 'wallet-microservice' },
      transports: [
        new winston.transports.Console({
          format: winston.format.combine(
            winston.format.colorize(),
            winston.format.printf(({ timestamp, level, message, context, ...meta }) => {
              const contextStr = context ? `[${context}]` : '';
              const metaStr = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
              return `${timestamp} ${level} ${contextStr} ${message}${metaStr}`;
            }),
          ),
        }),
      ],
    });

    // In production, also log to file
    if (!isDevelopment) {
      this.logger.add(
        new winston.transports.File({
          filename: 'logs/error.log',
          level: 'error',
        }),
      );
      this.logger.add(
        new winston.transports.File({
          filename: 'logs/combined.log',
        }),
      );
    }
  }

  static getInstance(): AppLogger {
    if (!AppLogger.instance) {
      AppLogger.instance = new AppLogger();
    }
    return AppLogger.instance;
  }

  log(message: string, context?: string) {
    this.logger.info(message, { context });
  }

  error(message: string, trace?: string, context?: string) {
    this.logger.error(message, { trace, context });
  }

  warn(message: string, context?: string) {
    this.logger.warn(message, { context });
  }

  debug(message: string, context?: string) {
    this.logger.debug(message, { context });
  }

  verbose(message: string, context?: string) {
    this.logger.verbose(message, { context });
  }

  // Direct winston logger access for advanced usage
  getWinstonLogger(): winston.Logger {
    return this.logger;
  }

  // ILogger interface methods
  info(message: string, ...args: any[]): void {
    // Ensure message is always a string
    const messageStr = typeof message === 'string' ? message : String(message);
    // If first arg is an object, use it as context, otherwise create empty context
    const context =
      args[0] && typeof args[0] === 'object' && !Array.isArray(args[0]) && args[0] !== null
        ? args[0]
        : {};
    this.logger.info(messageStr, context);
  }

  getEventEmitter(): EventEmitter {
    return this.eventEmitter;
  }
}
