import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database.service';
import { PoolClient } from 'pg';

export interface Wallet {
  id: string;
  balance: number;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class WalletRepository {
  constructor(private readonly db: DatabaseService) {}

  async findById(walletId: string): Promise<Wallet | null> {
    const sql = `SELECT id, balance, version, "createdAt", "updatedAt" FROM wallets WHERE id = $1`;
    const result = await this.db.query(sql, [walletId]);

    if (result.rows.length === 0) {
      return null;
    }

    return this.mapRow(result.rows[0]);
  }

  async findByIdWithLock(client: PoolClient, walletId: string): Promise<Wallet | null> {
    const sql = `SELECT id, balance, version, "createdAt", "updatedAt" FROM wallets WHERE id = $1 FOR UPDATE`;
    const result = await this.db.clientQuery(client, sql, [walletId]);

    if (result.rows.length === 0) {
      return null;
    }

    return this.mapRow(result.rows[0]);
  }

  async create(client: PoolClient, walletId: string, balance: number): Promise<Wallet> {
    const sql = `
      INSERT INTO wallets (id, balance, version)
      VALUES ($1, $2, 0)
      RETURNING id, balance, version, "createdAt", "updatedAt"
    `;
    const result = await this.db.clientQuery(client, sql, [walletId, balance]);
    return this.mapRow(result.rows[0]);
  }

  async updateBalance(
    client: PoolClient,
    walletId: string,
    newBalance: number,
    expectedVersion: number,
  ): Promise<Wallet> {
    const sql = `
      UPDATE wallets
      SET balance = $1, version = version + 1, "updatedAt" = NOW()
      WHERE id = $2 AND version = $3
      RETURNING id, balance, version, "createdAt", "updatedAt"
    `;
    const result = await this.db.clientQuery(client, sql, [newBalance, walletId, expectedVersion]);

    if (result.rows.length === 0) {
      throw new Error('Optimistic locking failed, retry required');
    }

    return this.mapRow(result.rows[0]);
  }

  async updateBalanceWithoutVersion(
    client: PoolClient,
    walletId: string,
    newBalance: number,
  ): Promise<Wallet> {
    const sql = `
      UPDATE wallets
      SET balance = $1, version = version + 1, "updatedAt" = NOW()
      WHERE id = $2
      RETURNING id, balance, version, "createdAt", "updatedAt"
    `;
    const result = await this.db.clientQuery(client, sql, [newBalance, walletId]);
    return this.mapRow(result.rows[0]);
  }

  private mapRow(row: any): Wallet {
    return {
      id: row.id,
      balance: Number(row.balance),
      version: row.version,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
