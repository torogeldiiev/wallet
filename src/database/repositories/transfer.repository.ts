import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database.service';
import { PoolClient } from 'pg';

export enum TransferStatus {
  INITIATED = 'initiated',
  DEBIT_COMPLETED = 'debit_completed',
  COMPLETED = 'completed',
  FAILED = 'failed',
  COMPENSATED = 'compensated',
}

export interface TransferOperation {
  id: string;
  fromWalletId: string;
  toWalletId: string;
  amount: number;
  status: TransferStatus;
  createdAt: Date;
  updatedAt: Date;
  errorMessage?: string;
}

@Injectable()
export class TransferRepository {
  constructor(private readonly db: DatabaseService) {}

  async create(
    client: PoolClient,
    transferId: string,
    fromWalletId: string,
    toWalletId: string,
    amount: number,
  ): Promise<TransferOperation> {
    const sql = `
      INSERT INTO transfer_operations (id, "fromWalletId", "toWalletId", amount, status)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, "fromWalletId", "toWalletId", amount, status, "createdAt", "updatedAt", "errorMessage"
    `;
    const result = await this.db.clientQuery(client, sql, [
      transferId,
      fromWalletId,
      toWalletId,
      amount,
      TransferStatus.INITIATED,
    ]);

    return this.mapRow(result.rows[0]);
  }

  async updateStatus(
    client: PoolClient,
    transferId: string,
    status: TransferStatus,
    errorMessage?: string,
  ): Promise<void> {
    const sql = `
      UPDATE transfer_operations
      SET status = $1, "errorMessage" = $2, "updatedAt" = NOW()
      WHERE id = $3
    `;
    await this.db.clientQuery(client, sql, [status, errorMessage || null, transferId]);
  }

  private mapRow(row: any): TransferOperation {
    return {
      id: row.id,
      fromWalletId: row.fromWalletId,
      toWalletId: row.toWalletId,
      amount: Number(row.amount),
      status: row.status,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      errorMessage: row.errorMessage,
    };
  }
}
