import { Injectable } from '@nestjs/common';
import { Event, EventType } from '../event/entities/event.entity';
import { AppLogger } from '../logger/logger.service';
import {
  FraudIncidentRepository,
  FraudIncidentType,
  FraudSeverity,
} from '../database/repositories/fraud-incident.repository';

interface WalletActivity {
  walletId: string;
  withdrawals: Array<{ timestamp: Date; amount: number }>;
  largeTransfers: Array<{ timestamp: Date; amount: number; toWalletId: string }>;
  lastChecked: Date;
}

@Injectable()
export class FraudDetectionService {
  private walletActivityMap = new Map<string, WalletActivity>();
  private readonly RAPID_WITHDRAWAL_THRESHOLD = 3;
  private readonly RAPID_WITHDRAWAL_WINDOW = 60000;
  private readonly LARGE_TRANSFER_THRESHOLD = 10000;
  private readonly logger = AppLogger.getInstance();

  constructor(private readonly fraudIncidentRepository: FraudIncidentRepository) {}

  async processFraudDetection(event: Event): Promise<void> {
    const walletId = event.walletId;

    if (!this.walletActivityMap.has(walletId)) {
      this.walletActivityMap.set(walletId, {
        walletId,
        withdrawals: [],
        largeTransfers: [],
        lastChecked: new Date(),
      });
    }

    const activity = this.walletActivityMap.get(walletId)!;
    const now = new Date();

    switch (event.eventType) {
      case EventType.FUNDS_WITHDRAWN:
        await this.checkRapidWithdrawals(event, activity, now);
        break;

      case EventType.TRANSFER_COMPLETED:
        await this.checkLargeTransfers(event, activity, now);
        break;

      default:
        break;
    }

    activity.lastChecked = now;
  }

  private async checkRapidWithdrawals(
    event: Event,
    activity: WalletActivity,
    now: Date,
  ): Promise<void> {
    const amount = (event.payload as { amount: number }).amount;

    activity.withdrawals.push({
      timestamp: now,
      amount,
    });

    const windowStart = new Date(now.getTime() - this.RAPID_WITHDRAWAL_WINDOW);
    activity.withdrawals = activity.withdrawals.filter((w) => w.timestamp >= windowStart);

    if (activity.withdrawals.length >= this.RAPID_WITHDRAWAL_THRESHOLD) {
      const totalAmount = activity.withdrawals.reduce((sum, w) => sum + w.amount, 0);

      this.logger.warn(
        `FRAUD ALERT: Rapid withdrawals detected for wallet ${activity.walletId} - ${activity.withdrawals.length} withdrawals in the last minute, Total amount: $${totalAmount.toFixed(2)}, Event ID: ${event.id}`,
        'FraudDetectionService',
      );

      await this.saveFraudIncident(
        activity.walletId,
        FraudIncidentType.RAPID_WITHDRAWAL,
        {
          withdrawalCount: activity.withdrawals.length,
          totalAmount,
          windowMs: this.RAPID_WITHDRAWAL_WINDOW,
          eventId: event.id,
          withdrawals: activity.withdrawals.map((w) => ({
            amount: w.amount,
            timestamp: w.timestamp.toISOString(),
          })),
        },
        FraudSeverity.HIGH,
      );
    }
  }

  private async checkLargeTransfers(
    event: Event,
    activity: WalletActivity,
    now: Date,
  ): Promise<void> {
    const payload = event.payload as {
      amount: number;
      toWalletId: string;
    };

    if (payload.amount >= this.LARGE_TRANSFER_THRESHOLD) {
      activity.largeTransfers.push({
        timestamp: now,
        amount: payload.amount,
        toWalletId: payload.toWalletId,
      });

      this.logger.warn(
        `FRAUD ALERT: Large transfer detected for wallet ${activity.walletId} - Amount: $${payload.amount.toFixed(2)}, To wallet: ${payload.toWalletId}, Event ID: ${event.id}`,
        'FraudDetectionService',
      );

      await this.saveFraudIncident(
        activity.walletId,
        FraudIncidentType.LARGE_TRANSFER,
        {
          amount: payload.amount,
          toWalletId: payload.toWalletId,
          eventId: event.id,
          transferId: event.transferId,
        },
        payload.amount >= 50000 ? FraudSeverity.CRITICAL : FraudSeverity.MEDIUM,
      );
    }
  }

  private async saveFraudIncident(
    walletId: string,
    incidentType: FraudIncidentType,
    metadata: Record<string, unknown>,
    severity: FraudSeverity,
  ): Promise<void> {
    try {
      const incident = await this.fraudIncidentRepository.create({
        walletId,
        incidentType,
        metadata,
        severity,
      });

      this.logger.info(
        `Fraud incident saved: ID=${incident.id}, Wallet=${walletId}, Type=${incidentType}, Severity=${severity}`,
        'FraudDetectionService',
      );
    } catch (error) {
      this.logger.error(
        `Failed to save fraud incident for wallet ${walletId}`,
        error instanceof Error ? error.stack : String(error),
        'FraudDetectionService',
      );
    }
  }
}
