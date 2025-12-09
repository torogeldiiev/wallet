import { IExecStrategy } from './exec-strategies-types';

export interface IPGresult {
  rows: any[];
  rowCount: number;
  pgRowCount: number;
}

export interface IPgAdapter {
  query(logger: any, sql: string, params?: any[]): Promise<IPGresult>;
  healthCheck(): Promise<void>;
  poolStats(): IPoolStatsResult | null;
  getPoolName(): string;
  setExecStrategy(strategy: IExecStrategy<any>): void;
  getClient(): Promise<import('pg').PoolClient>;
  clientQuery(
    client: import('pg').PoolClient,
    sql: string,
    logger: any,
    params?: any[],
  ): Promise<import('pg').QueryResult>;
  log_sql: boolean;
}

export interface IPoolStatsResult {
  total: number;
  idle: number;
  waiting: number;
}

export interface IPoolStatsProviderWithName {
  getPoolName(): string;
  poolStats(): IPoolStatsResult | null;
}
