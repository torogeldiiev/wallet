import { CircuitBreakerSafePingAdapter, ICircutBreakerSafePingConfig } from './circuit-breaker';
import { ILogger } from '../types/logger-types';
import { IExecStrategy, ClearStrategy } from '../types/exec-strategies-types';

export class CircuitBreakerStrategy<T extends (...args: any[]) => any> implements IExecStrategy<T> {
  private readonly circuitBreaker: CircuitBreakerSafePingAdapter<T>;

  constructor(
    private execFun: T,
    private healthCheckFun: (...args: unknown[]) => Promise<unknown>,
    private readonly config: ICircutBreakerSafePingConfig,
    private readonly logger: ILogger,
  ) {
    this.circuitBreaker = new CircuitBreakerSafePingAdapter<T>(
      this.execFun,
      this.healthCheckFun,
      this.config,
      this.logger,
    );
  }

  exec(...args: Parameters<T>): Promise<ReturnType<T>> {
    return this.circuitBreaker.fire(...args);
  }
}

export { ClearStrategy };
