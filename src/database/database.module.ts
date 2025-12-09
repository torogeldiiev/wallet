import { Module, Global } from '@nestjs/common';
import { EventEmitter } from 'events';
import { ConfigModule } from '../config/config.module';
import { AppLogger } from '../logger/logger.service';
import { PrometheusService } from '../metrics/prometheus.service';
import { PgAdapterFactory } from './factories/pg-adapter-factory';
import { DatabaseService } from './database.service';
import { IPgAdapter, IPoolStatsProviderWithName } from './types/db-types';

@Global()
@Module({
  providers: [
    PrometheusService,
    {
      provide: 'STAT_BUS',
      useFactory: () => new EventEmitter(),
    },
    {
      provide: 'PG_ADAPTER',
      useFactory: (logger: AppLogger, metrics: PrometheusService, statBus: EventEmitter) => {
        const dbConfig = ConfigModule.getDatabaseConfig();
        const sqlLogConfig = ConfigModule.getSqlLoggingConfig();
        const poolConfig = ConfigModule.getDatabasePoolConfig();

        logger.log(`Database config: ${JSON.stringify({ ...dbConfig, password: '***' })}`);

        const factory = new PgAdapterFactory(
          {
            max_sql_log_length: sqlLogConfig.maxSqlLogLength,
            max_params_log_length: sqlLogConfig.maxParamsLogLength,
          },
          {
            default: {
              name: 'default',
              connection: {
                host: dbConfig.host,
                port: dbConfig.port,
                user: dbConfig.username,
                password: dbConfig.password,
                database: dbConfig.database || 'wallet_db', // Ensure database is set
                max: poolConfig.max,
                idleTimeoutMillis: poolConfig.idleTimeoutMillis,
                connectionTimeoutMillis: poolConfig.connectionTimeoutMillis,
              },
              max_sql_log_length: sqlLogConfig.maxSqlLogLength,
              max_params_log_length: sqlLogConfig.maxParamsLogLength,
            },
          },
          () => statBus,
          logger,
          metrics,
        );

        return factory.createFromName('default');
      },
      inject: [AppLogger, PrometheusService, 'STAT_BUS'],
    },
    {
      provide: DatabaseService,
      useFactory: (adapter: IPgAdapter) => {
        return new DatabaseService(adapter);
      },
      inject: ['PG_ADAPTER'],
    },
  ],
  exports: [DatabaseService, PrometheusService, 'PG_ADAPTER'],
})
export class DatabaseModule {}
