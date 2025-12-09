import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database.service';

export interface IdempotencyKey {
  key: string;
  walletId: string;
  operationType: string;
  response: Record<string, unknown>;
  createdAt: Date;
  expiresAt: Date;
}

@Injectable()
export class IdempotencyRepository {
  constructor(private readonly db: DatabaseService) {}

  async findByKey(key: string): Promise<IdempotencyKey | null> {
    const sql = `
      SELECT key, "walletId", "operationType", response, "createdAt", "expiresAt"
      FROM idempotency_keys
      WHERE key = $1
    `;

    const result = await this.db.query(sql, [key]);

    if (result.rows.length === 0) {
      return null;
    }

    return this.mapRow(result.rows[0]);
  }

  async upsert(
    key: string,
    walletId: string,
    operationType: string,
    response: Record<string, unknown>,
    expiresAt: Date,
  ): Promise<void> {
    const sql = `
      INSERT INTO idempotency_keys (key, "walletId", "operationType", response, "expiresAt")
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (key) DO UPDATE SET
        response = EXCLUDED.response,
        "expiresAt" = EXCLUDED."expiresAt"
    `;

    await this.db.query(sql, [key, walletId, operationType, JSON.stringify(response), expiresAt]);
  }

  async delete(key: string): Promise<void> {
    const sql = `DELETE FROM idempotency_keys WHERE key = $1`;
    await this.db.query(sql, [key]);
  }

  async cleanupExpired(): Promise<void> {
    const sql = `DELETE FROM idempotency_keys WHERE "expiresAt" < NOW()`;
    await this.db.query(sql);
  }

  private mapRow(row: any): IdempotencyKey {
    return {
      key: row.key,
      walletId: row.walletId,
      operationType: row.operationType,
      response: typeof row.response === 'string' ? JSON.parse(row.response) : row.response,
      createdAt: row.createdAt,
      expiresAt: row.expiresAt,
    };
  }
}
