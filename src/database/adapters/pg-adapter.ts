import * as util from 'util';
import { Pool, PoolClient, QueryResult } from 'pg';
import { getRandomShortHexId, nanoToSec } from '../utils/helpers';
import {
  IPgAdapter,
  IPGresult,
  IPoolStatsResult,
  IPoolStatsProviderWithName,
} from '../types/db-types';
import { ILogger } from '../types/logger-types';
import { IMetricsSender } from '../types/metrics-types';
import { IExecStrategy } from '../types/exec-strategies-types';
import { EventEmitter } from 'events';
import {
  IPgAdapterQueryCountResultEventArgs,
  IPgAdapterQueryDurationResultEventArgs,
  IPgAdapterQueryPendingCountResultEventArgs,
  IPgAdapterQueryPendingDurationResultEventArgs,
  PG_ADAPTER_QUERY_COUNT_RESULT,
  PG_ADAPTER_QUERY_DURATION_RESULT,
  PG_ADAPTER_QUERY_PENDING_COUNT_RESULT,
  PG_ADAPTER_QUERY_PENDING_DURATION_RESULT,
} from './pg-adapter.types';

const clientErrorHandlerSymbol = Symbol('PgAdapterClientErrorHandler');

export interface IPgAdapterConfig {
  connection: any;
  max_sql_log_length: number;
  max_params_log_length: number;
  name: string;
}

type EmitTypes = {
  [PG_ADAPTER_QUERY_DURATION_RESULT]: IPgAdapterQueryDurationResultEventArgs;
  [PG_ADAPTER_QUERY_COUNT_RESULT]: IPgAdapterQueryCountResultEventArgs;
  [PG_ADAPTER_QUERY_PENDING_COUNT_RESULT]: IPgAdapterQueryPendingCountResultEventArgs;
  [PG_ADAPTER_QUERY_PENDING_DURATION_RESULT]: IPgAdapterQueryPendingDurationResultEventArgs;
};

export class PgAdapter implements IPgAdapter, IPoolStatsProviderWithName {
  private _log_sql = false;
  private queryStrategy!: IExecStrategy<PgAdapter['execQuery']>;
  private poolName: string;

  private pgPool: Pool | null = null;

  stats: any = {};

  constructor(
    private readonly config: IPgAdapterConfig,
    private readonly logger: ILogger,
    private readonly metricsSender: IMetricsSender,
    private readonly statBusResolver: () => EventEmitter,
  ) {
    if (!this.config) {
      logger.error(`Config loading error: '${JSON.stringify(this.config)}'`);
      throw new Error('Invalid pg adapter config');
    }

    this.poolName = config.name || 'unknown';

    this.config = JSON.parse(JSON.stringify(this.config));

    this._log_sql = true;
    const connection = this.config.connection;
    const { max, idleTimeoutMillis, connectionTimeoutMillis } = connection;

    const poolConfig: any = {
      host: connection.host || 'localhost',
      port: connection.port || 5432,
      user: connection.user || 'postgres',
      password: connection.password || '',
      database: connection.database || 'wallet_db',
    };

    if (max !== undefined) poolConfig.max = max;
    if (idleTimeoutMillis !== undefined) poolConfig.idleTimeoutMillis = idleTimeoutMillis;
    if (connectionTimeoutMillis !== undefined)
      poolConfig.connectionTimeoutMillis = connectionTimeoutMillis;

    this.logger.info(
      `Creating Pool with database: ${poolConfig.database}, host: ${poolConfig.host}, port: ${poolConfig.port}`,
    );

    this.pgPool = new Pool(poolConfig);

    this.pgPool.on('error', (err) => {
      this.logger.error('PgPool error', err);
    });

    const sanitized = this.config.connection;
    if (sanitized.password) {
      sanitized.password = '********';
    }
    logger.info(
      `[${this.poolName}] Initialized PgAdapter with: '${JSON.stringify({ ...this.config, connection: { ...this.config.connection, password: '***' } })}'`,
    );
  }

  public setExecStrategy(queryStrategy: IExecStrategy<PgAdapter['execQuery']>): void {
    this.queryStrategy = queryStrategy;
  }

  public set log_sql(flag: boolean) {
    this.logger.info(`Setting log sql: '${flag}'`, {});
    this._log_sql = flag;
  }

  private sql_log(sql: string, max_length: number): string {
    return sql.substr(0, max_length);
  }

  private emit<K extends keyof EmitTypes>(event: K, args: EmitTypes[K]) {
    const statBus = this.statBusResolver();
    if (statBus != null) {
      statBus.emit(event, args);
    }
  }

  public async getClient(): Promise<PoolClient> {
    if (!this.pgPool) {
      throw new Error('Pool is not initialized');
    }
    const client = await this.pgPool.connect();

    const handlerSymbol = clientErrorHandlerSymbol as any;
    if (!(client as any)[handlerSymbol]) {
      (client as any)[handlerSymbol] = (err: any) => {
        this.logger.error('PgAdapter client error', err);
        try {
          client.release();
        } catch (e) {
          this.logger.error('PgAdapter client release error', e);
        }
      };

      client.on('error', (client as any)[handlerSymbol]);
    }

    return client;
  }

  public async clientQuery(
    client: PoolClient,
    sql: string,
    logger: ILogger,
    params?: any[],
  ): Promise<QueryResult> {
    let queryId: string | undefined;
    const queryStart = process.hrtime.bigint();

    if (this._log_sql) {
      queryId = getRandomShortHexId();
      const json_params = params ? JSON.stringify(params) : '';
      const logMessage = util.format(
        `[PgAdapter.clientQuery][%s] sql: '%s', params: '%s'`,
        this.poolName,
        this.sql_log(sql, this.config.max_sql_log_length),
        this.sql_log(json_params, this.config.max_params_log_length),
      );
      logger.info(logMessage, { qid: queryId, transaction: true });
    }

    let result: QueryResult;
    try {
      if (params) {
        result = await client.query(sql, params);
      } else {
        result = await client.query(sql);
      }
    } catch (error) {
      if (this._log_sql && queryId) {
        logger.error(
          `[PgAdapter.clientQuery][${this.poolName}] query failed`,
          error instanceof Error ? error.stack : String(error),
          { qid: queryId, transaction: true },
        );
      }
      throw error;
    }

    const queryDuration = nanoToSec(process.hrtime.bigint() - queryStart);
    const queryDurationMs = queryDuration * 1000;

    if (this._log_sql && queryId) {
      logger.info(`[PgAdapter.clientQuery][${this.poolName}] done in ${queryDurationMs} ms.`, {
        qid: queryId,
        duration: queryDurationMs,
        r_nums: result.rowCount ?? 0,
        transaction: true,
      });
    }

    this.metricsSender.send({
      name: 'query',
      value: queryDurationMs,
      type: 'db',
      labels: { pool: this.poolName, transaction: 'true' },
    });

    return result;
  }

  public async execQuery(logger: any, sql: string, params?: any[]) {
    if (!logger || typeof logger !== 'object') {
      console.log(`NO LOGGER: ${logger}; ${sql}`);
    }

    let queryId: string | undefined;
    if (this._log_sql) {
      queryId = getRandomShortHexId();
      const json_params = params ? JSON.stringify(params) : '';
      const logMessage = util.format(
        `[PgAdapter.query][%s] sql: '%s', params: '%s'`,
        this.poolName,
        this.sql_log(sql, this.config.max_sql_log_length),
        this.sql_log(json_params, this.config.max_params_log_length),
      );
      logger.info(logMessage, { qid: queryId });
    }

    let pgResult: IPGresult = {
      rows: [],
      rowCount: 0,
      pgRowCount: 0,
    };
    let queryDuration = 0;

    if (this.pgPool == null) {
      throw new Error('Pool is not created yet');
    }

    try {
      this.emit(PG_ADAPTER_QUERY_COUNT_RESULT, {
        status: 'total',
        pg_pool: this.poolName,
      });

      if (this.pgPool.idleCount === 0 && this.pgPool.totalCount >= this.config.connection.max) {
        logger.warn(
          `There is probably a lack of connections ${this.pgPool.totalCount}/${this.config.connection.max}`,
        );
      }

      this.emit(PG_ADAPTER_QUERY_PENDING_COUNT_RESULT, {
        action: 'increase',
        pg_pool: this.poolName,
      });

      const queryPendingStart = process.hrtime.bigint();

      const client = await this.getClient();

      let queryStart: bigint = BigInt(0);
      let queryPendingDuration = 0;
      try {
        queryStart = process.hrtime.bigint();
        queryPendingDuration = nanoToSec(queryStart - queryPendingStart);
        this.emit(PG_ADAPTER_QUERY_PENDING_COUNT_RESULT, {
          action: 'decrease',
          pg_pool: this.poolName,
        });
        this.emit(PG_ADAPTER_QUERY_PENDING_DURATION_RESULT, {
          duration: queryPendingDuration,
          pg_pool: this.poolName,
        });
      } catch (error) {
        logger.error(
          error instanceof Error ? error.message : String(error),
          error instanceof Error ? error.stack : undefined,
        );
      }

      try {
        const result = await this.clientQuery(client, sql, logger, params);

        queryDuration = nanoToSec(process.hrtime.bigint() - queryStart);

        if (Array.isArray(result)) {
          pgResult = {
            rows: result,
            rowCount: result ? result.length : 0,
            pgRowCount: 0,
          };
        } else {
          pgResult = {
            rows: result.rows,
            rowCount: result.rows ? result.rows.length : 0,
            pgRowCount: result.rowCount ?? 0,
          };
        }

        this.emit(PG_ADAPTER_QUERY_DURATION_RESULT, {
          type: 'pending_and_query',
          duration: queryPendingDuration + queryDuration,
          pg_pool: this.poolName,
        });

        this.emit(PG_ADAPTER_QUERY_DURATION_RESULT, {
          type: 'query',
          duration: queryDuration,
          pg_pool: this.poolName,
        });

        this.metricsSender.send({
          name: 'query',
          value: queryDuration * 1000,
          type: 'db',
          labels: { pool: this.poolName },
        });

        this.emit(PG_ADAPTER_QUERY_COUNT_RESULT, {
          status: 'success',
          pg_pool: this.poolName,
        });
      } catch (err) {
        logger.error(
          err instanceof Error ? err.message : String(err),
          err instanceof Error ? err.stack : undefined,
        );
        this.emit(PG_ADAPTER_QUERY_COUNT_RESULT, {
          status: 'fail',
          pg_pool: this.poolName,
        });
        throw err;
      } finally {
        client.release();
      }

      const queryDurationMs = queryDuration * 1000;

      if (!this.stats.total_time) {
        this.stats.total_time = 0;
      }
      this.stats.total_time += queryDurationMs;

      if (logger.getEventEmitter) {
        logger.getEventEmitter().emit('pg_perf', {
          logger: logger,
          queryDuration: queryDurationMs,
        });
      }

      if (this._log_sql) {
        logger.info(`[PgAdapter.query][${this.poolName}] done in ${queryDurationMs} ms.`, {
          qid: queryId,
          duration: queryDurationMs,
          r_nums: pgResult.rowCount,
        });
      }

      return pgResult;
    } catch (err) {
      throw err;
    }
  }

  async query(logger: any, sql: string, params?: any[]): Promise<IPGresult> {
    return await this.queryStrategy.exec(logger, sql, params);
  }

  pool_obj(): any {
    return this.pgPool;
  }

  async healthCheck(): Promise<void> {
    const client = await this.getClient();
    try {
      await this.clientQuery(client, 'SELECT NOW() as time', this.logger);
    } finally {
      client.release();
    }
  }

  poolStats(): IPoolStatsResult | null {
    if (this.pgPool == null) {
      return null;
    }

    return {
      total: this.pgPool.totalCount,
      idle: this.pgPool.idleCount,
      waiting: this.pgPool.waitingCount,
    };
  }

  getPoolName(): string {
    return this.poolName;
  }
}
