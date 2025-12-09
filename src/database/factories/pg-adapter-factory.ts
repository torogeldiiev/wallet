import { IPoolStatsProviderWithName, IPgAdapter } from '../types/db-types';
import { IPgAdapterConfig, PgAdapter } from '../adapters/pg-adapter';
import { ILogger } from '../types/logger-types';
import { IMetricsSender } from '../types/metrics-types';
import { CircuitBreakerStrategy } from '../circuit-breaker/circuit-breaker-strategies';
import { ClearStrategy } from '../types/exec-strategies-types';
import { EventEmitter } from 'events';

export class PgAdapterFactory {
  constructor(
    private readonly logConfig: {
      max_sql_log_length: number;
      max_params_log_length: number;
    },
    private readonly connectionConfigs: { [name: string]: IPgAdapterConfig },
    private readonly statBusResolver: () => EventEmitter,
    private readonly logger: ILogger,
    private readonly metricsSender: IMetricsSender,
  ) {}

  createAdapter(pgAdapterConfig: IPgAdapterConfig): IPgAdapter & IPoolStatsProviderWithName {
    const adapter = new PgAdapter(
      {
        ...this.logConfig,
        ...pgAdapterConfig,
      },
      this.logger,
      this.metricsSender,
      this.statBusResolver,
    );

    const execFun: any = async (...args: Parameters<PgAdapter['execQuery']>) =>
      adapter.execQuery(...args);

    if (pgAdapterConfig.connection.circuit_breaker) {
      const strategy = new CircuitBreakerStrategy<PgAdapter['execQuery']>(
        execFun,
        async () => await adapter.healthCheck(),
        pgAdapterConfig.connection.circuit_breaker,
        this.logger,
      );

      adapter.setExecStrategy(strategy);
    } else {
      const strategy = new ClearStrategy<PgAdapter['execQuery']>(execFun);
      adapter.setExecStrategy(strategy);
    }

    return adapter;
  }

  createFromName(name: string): (IPgAdapter & IPoolStatsProviderWithName) | null {
    const connectionConfig = this.connectionConfigs[name];
    if (connectionConfig) {
      return this.createAdapter({
        ...this.logConfig,
        name,
        connection: connectionConfig.connection || connectionConfig,
      });
    }

    return null;
  }
}
