import CircuitBreaker from 'opossum';
import { ILogger } from '../types/logger-types';

export interface ICircutBreakerSafePingConfig extends CircuitBreaker.Options {
  name: string;
  healthCheckInterval: number;
}

export class CircuitBreakerSafePingAdapter<T extends (...args: any[]) => any> {
  private readonly circuitBreaker: CircuitBreaker;
  private healthCheckTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly protectedFun: (...args: Parameters<T>) => Promise<ReturnType<T>>,
    private readonly healthCheckFun: () => Promise<unknown>,
    private readonly config: ICircutBreakerSafePingConfig,
    private readonly logger: ILogger,
  ) {
    this.circuitBreaker = new CircuitBreaker(this.protectedFun, this.config);

    this.circuitBreaker.addListener('open', () => this.startHealthCheck());
    this.circuitBreaker.addListener('close', () => this.stopHealthCheck());
  }

  private runHealthCheckTimer(): void {
    this.healthCheckTimer = setTimeout(
      () => this.healthTest(),
      this.config?.healthCheckInterval || 5000,
    );
  }

  private async healthTest(): Promise<void> {
    try {
      await this.healthCheckFun();
      this.circuitBreaker.close();
      this.stopHealthCheck();
    } catch (err) {
      this.runHealthCheckTimer();
      this.logger.warn(
        this.config.name + ': health test failed',
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  private startHealthCheck(): void {
    if (this.isHealthCheckActive()) {
      return;
    }

    this.runHealthCheckTimer();
    this.logger.warn(this.config.name + ': circutbreaker is opened, start health check');
  }

  private stopHealthCheck(): void {
    if (!this.isHealthCheckActive()) {
      return;
    }

    if (this.healthCheckTimer) {
      clearTimeout(this.healthCheckTimer);
      this.healthCheckTimer = null;
    }
    this.logger.warn(this.config.name + ': stop health check');
  }

  private isHealthCheckActive(): boolean {
    return this.healthCheckTimer != null;
  }

  fire(...args: Parameters<T>): Promise<ReturnType<T>> {
    if (this.isHealthCheckActive()) {
      throw Error('Circuit breaker opened');
    }

    return this.circuitBreaker.fire(...args) as ReturnType<T>;
  }
}
