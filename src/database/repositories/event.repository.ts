import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database.service';
import { Event, EventType } from '../../event/entities/event.entity';

@Injectable()
export class EventRepository {
  constructor(private readonly db: DatabaseService) {}

  async create(
    walletId: string,
    eventType: EventType,
    payload: Record<string, unknown>,
    correlationId?: string,
    transferId?: string,
  ): Promise<Event> {
    const sql = `
      INSERT INTO events ("walletId", "eventType", payload, "correlationId", "transferId")
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, "walletId", "eventType", payload, "createdAt", processed, "correlationId", "transferId"
    `;

    const result = await this.db.query(sql, [
      walletId,
      eventType,
      JSON.stringify(payload),
      correlationId || null,
      transferId || null,
    ]);

    return this.mapRow(result.rows[0]);
  }

  async findByWalletId(walletId: string): Promise<Event[]> {
    const sql = `
      SELECT id, "walletId", "eventType", payload, "createdAt", processed, "correlationId", "transferId"
      FROM events
      WHERE "walletId" = $1
      ORDER BY "createdAt" DESC
    `;

    const result = await this.db.query(sql, [walletId]);
    return result.rows.map((row: any) => this.mapRow(row));
  }

  async findById(eventId: number): Promise<Event | null> {
    const sql = `
      SELECT id, "walletId", "eventType", payload, "createdAt", processed, "correlationId", "transferId"
      FROM events
      WHERE id = $1
    `;

    const result = await this.db.query(sql, [eventId]);
    if (result.rows.length === 0) {
      return null;
    }

    return this.mapRow(result.rows[0]);
  }

  async markAsProcessed(eventId: number): Promise<void> {
    const sql = `UPDATE events SET processed = true WHERE id = $1`;
    await this.db.query(sql, [eventId]);
  }

  async isProcessed(eventId: number): Promise<boolean> {
    const sql = `SELECT processed FROM events WHERE id = $1`;
    const result = await this.db.query(sql, [eventId]);

    if (result.rows.length === 0) {
      return false;
    }

    return result.rows[0].processed === true;
  }

  private mapRow(row: any): Event {
    return {
      id: row.id,
      walletId: row.walletId,
      eventType: row.eventType,
      payload: typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload,
      createdAt: row.createdAt,
      processed: row.processed,
      correlationId: row.correlationId,
      transferId: row.transferId,
    };
  }
}
