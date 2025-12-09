import { Injectable } from '@nestjs/common';
import { IPgAdapter as IPgAdapterType } from './types/db-types';
import { AppLogger } from '../logger/logger.service';
import { PoolClient } from 'pg';

@Injectable()
export class DatabaseService {
  private readonly logger = AppLogger.getInstance();

  constructor(private readonly pgAdapter: IPgAdapterType) {}

  async query(sql: string, params?: any[]): Promise<any> {
    return this.pgAdapter.query(this.logger, sql, params);
  }

  async healthCheck(): Promise<void> {
    return this.pgAdapter.healthCheck();
  }

  getPoolStats() {
    return this.pgAdapter.poolStats();
  }

  /**
   * Execute a function within a database transaction
   */
  async transaction<T>(callback: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pgAdapter.getClient();

    try {
      await client.query('BEGIN');
      const result = await callback(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      await client.release();
    }
  }

  async clientQuery(client: PoolClient, sql: string, params?: any[]): Promise<any> {
    const result = await this.pgAdapter.clientQuery(client, sql, this.logger, params);
    return {
      rows: result.rows,
      rowCount: result.rows ? result.rows.length : 0,
      pgRowCount: result.rowCount,
    };
  }
}
