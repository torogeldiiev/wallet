import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database.service';

export enum FraudIncidentType {
  RAPID_WITHDRAWAL = 'rapid_withdrawal',
  LARGE_TRANSFER = 'large_transfer',
  SUSPICIOUS_PATTERN = 'suspicious_pattern',
}

export enum FraudIncidentStatus {
  OPEN = 'open',
  INVESTIGATING = 'investigating',
  RESOLVED = 'resolved',
  FALSE_POSITIVE = 'false_positive',
}

export enum FraudSeverity {
  LOW = 1,
  MEDIUM = 2,
  HIGH = 3,
  CRITICAL = 4,
}

export interface FraudIncident {
  id: number;
  walletId: string;
  incidentType: FraudIncidentType;
  metadata: Record<string, unknown>;
  severity: FraudSeverity;
  status: FraudIncidentStatus;
  createdAt: Date;
  resolvedAt: Date | null;
  resolvedBy: string | null;
  resolutionNotes: string | null;
}

export interface CreateFraudIncidentDto {
  walletId: string;
  incidentType: FraudIncidentType;
  metadata: Record<string, unknown>;
  severity: FraudSeverity;
}

@Injectable()
export class FraudIncidentRepository {
  constructor(private readonly db: DatabaseService) {}

  async create(dto: CreateFraudIncidentDto): Promise<FraudIncident> {
    const sql = `
      INSERT INTO fraud_incidents ("walletId", "incidentType", metadata, severity, status)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, "walletId", "incidentType", metadata, severity, status, "createdAt", "resolvedAt", "resolvedBy", "resolutionNotes"
    `;

    const result = await this.db.query(sql, [
      dto.walletId,
      dto.incidentType,
      JSON.stringify(dto.metadata),
      dto.severity,
      FraudIncidentStatus.OPEN,
    ]);

    return this.mapRow(result.rows[0]);
  }

  async findByWalletId(walletId: string, limit = 10): Promise<FraudIncident[]> {
    const sql = `
      SELECT id, "walletId", "incidentType", metadata, severity, status, "createdAt", "resolvedAt", "resolvedBy", "resolutionNotes"
      FROM fraud_incidents
      WHERE "walletId" = $1
      ORDER BY "createdAt" DESC
      LIMIT $2
    `;

    const result = await this.db.query(sql, [walletId, limit]);
    return result.rows.map((row: any) => this.mapRow(row));
  }

  async countOpenIncidentsByWallet(walletId: string): Promise<number> {
    const sql = `
      SELECT COUNT(*) as count
      FROM fraud_incidents
      WHERE "walletId" = $1 AND status IN ($2, $3)
    `;

    const result = await this.db.query(sql, [
      walletId,
      FraudIncidentStatus.OPEN,
      FraudIncidentStatus.INVESTIGATING,
    ]);

    return parseInt(result.rows[0].count, 10);
  }

  async updateStatus(
    incidentId: number,
    status: FraudIncidentStatus,
    resolvedBy?: string,
    resolutionNotes?: string,
  ): Promise<void> {
    const sql = `
      UPDATE fraud_incidents
      SET status = $1, "resolvedAt" = CASE WHEN $1 IN ($2, $3) THEN NOW() ELSE "resolvedAt" END,
          "resolvedBy" = $4, "resolutionNotes" = $5
      WHERE id = $6
    `;

    await this.db.query(sql, [
      status,
      FraudIncidentStatus.RESOLVED,
      FraudIncidentStatus.FALSE_POSITIVE,
      resolvedBy || null,
      resolutionNotes || null,
      incidentId,
    ]);
  }

  private mapRow(row: any): FraudIncident {
    return {
      id: row.id,
      walletId: row.walletId,
      incidentType: row.incidentType as FraudIncidentType,
      metadata: typeof row.metadata === 'string' ? JSON.parse(row.metadata) : row.metadata,
      severity: row.severity as FraudSeverity,
      status: row.status as FraudIncidentStatus,
      createdAt: row.createdAt,
      resolvedAt: row.resolvedAt,
      resolvedBy: row.resolvedBy,
      resolutionNotes: row.resolutionNotes,
    };
  }
}

