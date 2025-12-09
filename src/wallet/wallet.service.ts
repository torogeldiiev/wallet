import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { WalletRepository } from '../database/repositories/wallet.repository';
import { TransferRepository, TransferStatus } from '../database/repositories/transfer.repository';
import { DepositDto } from './dto/deposit.dto';
import { WithdrawDto } from './dto/withdraw.dto';
import { TransferDto } from './dto/transfer.dto';
import { EventService } from '../event/event.service';
import { EventType } from '../event/event-type-mapper';
import { IdempotencyService } from '../idempotency/idempotency.service';
import { DatabaseService } from '../database/database.service';
import { RedisService } from '../cache/redis.service';
import { AppLogger } from '../logger/logger.service';
import { v4 as uuidv4 } from 'uuid';
import {
  DepositResult,
  WithdrawResult,
  BalanceResult,
  HistoryResult,
  TransferResult,
  DepositTransactionResult,
  WithdrawTransactionResult,
  TransferResultStatus,
  TransferTransactionFailedResult,
  TransferTransactionCompletedResult,
  TransferTransactionCompensatedResult,
} from './types/wallet.types';

@Injectable()
export class WalletService {
  private readonly BALANCE_CACHE_PREFIX = 'wallet:balance:';
  private readonly BALANCE_CACHE_TTL = 30;
  private readonly logger = AppLogger.getInstance();

  constructor(
    private readonly db: DatabaseService,
    private readonly walletRepository: WalletRepository,
    private readonly transferRepository: TransferRepository,
    private readonly eventService: EventService,
    private readonly idempotencyService: IdempotencyService,
    private readonly redisService: RedisService,
  ) {}

  async deposit(
    walletId: string,
    depositDto: DepositDto,
    idempotencyKey?: string,
  ): Promise<DepositResult> {
    if (idempotencyKey) {
      const cached = await this.idempotencyService.getCachedResponse(idempotencyKey);
      if (cached) {
        return cached as unknown as DepositResult;
      }
    }

    const result = await this.db.transaction<DepositTransactionResult>(async (client) => {
      let wallet = await this.walletRepository.findByIdWithLock(client, walletId);
      let shouldEmitWalletCreated = false;

      if (!wallet) {
        wallet = await this.walletRepository.create(client, walletId, depositDto.amount);
        shouldEmitWalletCreated = true;
      } else {
        const newBalance = wallet.balance + depositDto.amount;
        wallet = await this.walletRepository.updateBalance(
          client,
          walletId,
          newBalance,
          wallet.version,
        );
      }

      return {
        wallet,
        shouldEmitWalletCreated,
        amount: depositDto.amount,
      };
    });

    const response = {
      walletId: result.wallet.id,
      balance: result.wallet.balance,
      amount: result.amount,
    };

    if (result.shouldEmitWalletCreated) {
      this.eventService
        .createEvent(result.wallet.id, EventType.WALLET_CREATED, {
          walletId: result.wallet.id,
          initialBalance: result.amount,
        })
        .catch((err) =>
          this.logger.error(
            'Failed to create WALLET_CREATED event',
            err instanceof Error ? err.stack : String(err),
            'WalletService',
          ),
        );
    }

    this.eventService
      .createEvent(result.wallet.id, EventType.FUNDS_DEPOSITED, {
        walletId: result.wallet.id,
        amount: result.amount,
        balance: result.wallet.balance,
      })
      .catch((err) =>
        this.logger.error(
          'Failed to create FUNDS_DEPOSITED event',
          err instanceof Error ? err.stack : String(err),
          'WalletService',
        ),
      );

    if (idempotencyKey) {
      await this.idempotencyService.storeResponse(
        idempotencyKey,
        result.wallet.id,
        'deposit',
        response,
      );
    }

    this.invalidateBalanceCache(result.wallet.id).catch(() => {});

    return response;
  }

  async withdraw(
    walletId: string,
    withdrawDto: WithdrawDto,
    idempotencyKey?: string,
  ): Promise<WithdrawResult> {
    if (idempotencyKey) {
      const cached = await this.idempotencyService.getCachedResponse(idempotencyKey);
      if (cached) {
        return cached as unknown as WithdrawResult;
      }
    }

    const result = await this.db.transaction<WithdrawTransactionResult>(async (client) => {
      const wallet = await this.walletRepository.findByIdWithLock(client, walletId);

      if (!wallet) {
        throw new NotFoundException(`Wallet ${walletId} not found`);
      }

      if (wallet.balance < withdrawDto.amount) {
        throw new BadRequestException('Insufficient balance');
      }

      const newBalance = wallet.balance - withdrawDto.amount;
      const updatedWallet = await this.walletRepository.updateBalance(
        client,
        walletId,
        newBalance,
        wallet.version,
      );

      return {
        wallet: updatedWallet,
        amount: withdrawDto.amount,
      };
    });

    const response = {
      walletId: result.wallet.id,
      balance: result.wallet.balance,
      amount: result.amount,
    };

    this.eventService
      .createEvent(result.wallet.id, EventType.FUNDS_WITHDRAWN, {
        walletId: result.wallet.id,
        amount: result.amount,
        balance: result.wallet.balance,
      })
      .catch((err) =>
        this.logger.error(
          'Failed to create FUNDS_WITHDRAWN event',
          err instanceof Error ? err.stack : String(err),
          'WalletService',
        ),
      );

    if (idempotencyKey) {
      await this.idempotencyService.storeResponse(
        idempotencyKey,
        result.wallet.id,
        'withdraw',
        response,
      );
    }

    this.invalidateBalanceCache(result.wallet.id).catch(() => {});

    return response;
  }

  async transfer(
    fromWalletId: string,
    transferDto: TransferDto,
    idempotencyKey?: string,
  ): Promise<TransferResult> {
    if (idempotencyKey) {
      const cached = await this.idempotencyService.getCachedResponse(idempotencyKey);
      if (cached) {
        return cached as unknown as TransferResult;
      }
    }

    const transferId = uuidv4();
    const correlationId = uuidv4();

    const result = await this.db.transaction<
      | TransferTransactionFailedResult
      | TransferTransactionCompletedResult
      | TransferTransactionCompensatedResult
    >(async (client) => {
      await this.transferRepository.create(
        client,
        transferId,
        fromWalletId,
        transferDto.toWalletId,
        transferDto.amount,
      );

      const [wallet1Id, wallet2Id] = [fromWalletId, transferDto.toWalletId].sort();

      const wallet1 = await this.walletRepository.findByIdWithLock(client, wallet1Id);
      const wallet2 = await this.walletRepository.findByIdWithLock(client, wallet2Id);

      const fromWallet = wallet1Id === fromWalletId ? wallet1 : wallet2;
      let toWallet = wallet1Id === fromWalletId ? wallet2 : wallet1;

      if (!fromWallet) {
        throw new NotFoundException(`Wallet ${fromWalletId} not found`);
      }

      let shouldEmitWalletCreated = false;
      if (!toWallet) {
        toWallet = await this.walletRepository.create(client, transferDto.toWalletId, 0);
        shouldEmitWalletCreated = true;
      }

      if (fromWallet.balance < transferDto.amount) {
        await this.transferRepository.updateStatus(
          client,
          transferId,
          TransferStatus.FAILED,
          'Insufficient balance',
        );

        return {
          status: TransferResultStatus.FAILED,
          reason: 'Insufficient balance',
        };
      }

      const debitBalance = fromWallet.balance - transferDto.amount;
      const debitedWallet = await this.walletRepository.updateBalance(
        client,
        fromWalletId,
        debitBalance,
        fromWallet.version,
      );

      await this.transferRepository.updateStatus(
        client,
        transferId,
        TransferStatus.DEBIT_COMPLETED,
      );

      try {
        const creditBalance = toWallet.balance + transferDto.amount;
        const creditedWallet = await this.walletRepository.updateBalance(
          client,
          transferDto.toWalletId,
          creditBalance,
          toWallet.version,
        );

        await this.transferRepository.updateStatus(client, transferId, TransferStatus.COMPLETED);

        return {
          status: TransferResultStatus.COMPLETED,
          debitedWallet,
          creditedWallet,
          shouldEmitWalletCreated,
        };
      } catch (creditError) {
        const errorMessage =
          creditError instanceof Error ? creditError.message : String(creditError);

        const compensateBalance = debitedWallet.balance + transferDto.amount;
        await this.walletRepository.updateBalanceWithoutVersion(
          client,
          fromWalletId,
          compensateBalance,
        );

        await this.transferRepository.updateStatus(
          client,
          transferId,
          TransferStatus.COMPENSATED,
          `Credit failed: ${errorMessage}`,
        );

        return {
          status: TransferResultStatus.COMPENSATED,
          compensateBalance,
          errorMessage,
          shouldEmitWalletCreated,
        };
      }
    });

    if (result.status === TransferResultStatus.FAILED) {
      this.eventService
        .createEvent(
          fromWalletId,
          EventType.TRANSFER_INITIATED,
          {
            transferId,
            fromWalletId,
            toWalletId: transferDto.toWalletId,
            amount: transferDto.amount,
          },
          correlationId,
          transferId,
        )
        .catch((err) =>
          this.logger.error(
            'Failed to create TRANSFER_INITIATED event',
            err instanceof Error ? err.stack : String(err),
            'WalletService',
          ),
        );

      this.eventService
        .createEvent(
          fromWalletId,
          EventType.TRANSFER_FAILED,
          {
            transferId,
            fromWalletId,
            toWalletId: transferDto.toWalletId,
            amount: transferDto.amount,
            reason: result.reason,
          },
          correlationId,
          transferId,
        )
        .catch((err) =>
          this.logger.error(
            'Failed to create TRANSFER_FAILED event',
            err instanceof Error ? err.stack : String(err),
            'WalletService',
          ),
        );

      throw new BadRequestException(result.reason);
    }

    if (result.status === TransferResultStatus.COMPENSATED) {
      this.eventService
        .createEvent(
          fromWalletId,
          EventType.TRANSFER_INITIATED,
          {
            transferId,
            fromWalletId,
            toWalletId: transferDto.toWalletId,
            amount: transferDto.amount,
          },
          correlationId,
          transferId,
        )
        .catch((err) =>
          this.logger.error(
            'Failed to create TRANSFER_INITIATED event',
            err instanceof Error ? err.stack : String(err),
            'WalletService',
          ),
        );

      const compensateBalance = result.compensateBalance!;
      this.eventService
        .createEvent(
          fromWalletId,
          EventType.FUNDS_WITHDRAWN,
          {
            walletId: fromWalletId,
            amount: transferDto.amount,
            balance: compensateBalance - transferDto.amount,
            transferId,
          },
          correlationId,
          transferId,
        )
        .catch((err) =>
          this.logger.error(
            'Failed to create FUNDS_WITHDRAWN event',
            err instanceof Error ? err.stack : String(err),
            'WalletService',
          ),
        );

      this.eventService
        .createEvent(
          fromWalletId,
          EventType.FUNDS_DEPOSITED,
          {
            walletId: fromWalletId,
            amount: transferDto.amount,
            balance: compensateBalance,
            transferId,
            compensation: true,
          },
          correlationId,
          transferId,
        )
        .catch((err) =>
          this.logger.error(
            'Failed to create FUNDS_DEPOSITED (compensation) event',
            err instanceof Error ? err.stack : String(err),
            'WalletService',
          ),
        );

      this.eventService
        .createEvent(
          fromWalletId,
          EventType.TRANSFER_FAILED,
          {
            transferId,
            fromWalletId,
            toWalletId: transferDto.toWalletId,
            amount: transferDto.amount,
            reason: `Credit failed: ${result.errorMessage}`,
            compensated: true,
          },
          correlationId,
          transferId,
        )
        .catch((err) =>
          this.logger.error(
            'Failed to create TRANSFER_FAILED (compensation) event',
            err instanceof Error ? err.stack : String(err),
            'WalletService',
          ),
        );

      this.invalidateBalanceCache(fromWalletId).catch(() => {});
      this.invalidateBalanceCache(transferDto.toWalletId).catch(() => {});

      throw new BadRequestException(
        `Transfer failed: ${result.errorMessage}. Funds have been returned.`,
      );
    }

    this.eventService
      .createEvent(
        fromWalletId,
        EventType.TRANSFER_INITIATED,
        {
          transferId,
          fromWalletId,
          toWalletId: transferDto.toWalletId,
          amount: transferDto.amount,
        },
        correlationId,
        transferId,
      )
      .catch((err) =>
        this.logger.error(
          'Failed to create TRANSFER_INITIATED event',
          err instanceof Error ? err.stack : String(err),
          'WalletService',
        ),
      );

    if (result.shouldEmitWalletCreated) {
      this.eventService
        .createEvent(transferDto.toWalletId, EventType.WALLET_CREATED, {
          walletId: transferDto.toWalletId,
          initialBalance: 0,
        })
        .catch((err) =>
          this.logger.error(
            'Failed to create WALLET_CREATED event',
            err instanceof Error ? err.stack : String(err),
            'WalletService',
          ),
        );
    }

    const debitedWallet = result.debitedWallet!;
    const creditedWallet = result.creditedWallet!;

    this.eventService
      .createEvent(
        fromWalletId,
        EventType.FUNDS_WITHDRAWN,
        {
          walletId: fromWalletId,
          amount: transferDto.amount,
          balance: debitedWallet.balance,
          transferId,
        },
        correlationId,
        transferId,
      )
      .catch((err) =>
        this.logger.error(
          'Failed to create FUNDS_WITHDRAWN event',
          err instanceof Error ? err.stack : String(err),
          'WalletService',
        ),
      );

    this.eventService
      .createEvent(
        transferDto.toWalletId,
        EventType.FUNDS_DEPOSITED,
        {
          walletId: transferDto.toWalletId,
          amount: transferDto.amount,
          balance: creditedWallet.balance,
          transferId,
        },
        correlationId,
        transferId,
      )
      .catch((err) =>
        this.logger.error(
          'Failed to create FUNDS_DEPOSITED event',
          err instanceof Error ? err.stack : String(err),
          'WalletService',
        ),
      );

    this.eventService
      .createEvent(
        fromWalletId,
        EventType.TRANSFER_COMPLETED,
        {
          transferId,
          fromWalletId,
          toWalletId: transferDto.toWalletId,
          amount: transferDto.amount,
        },
        correlationId,
        transferId,
      )
      .catch((err) =>
        this.logger.error(
          'Failed to create TRANSFER_COMPLETED event',
          err instanceof Error ? err.stack : String(err),
          'WalletService',
        ),
      );

    const response: TransferResult = {
      transferId,
      fromWalletId,
      toWalletId: transferDto.toWalletId,
      amount: transferDto.amount,
      status: TransferResultStatus.COMPLETED,
    };

    if (idempotencyKey) {
      await this.idempotencyService.storeResponse(
        idempotencyKey,
        fromWalletId,
        'transfer',
        response,
      );
    }

    this.invalidateBalanceCache(fromWalletId).catch(() => {});
    this.invalidateBalanceCache(transferDto.toWalletId).catch(() => {});

    return response;
  }

  async getBalance(walletId: string): Promise<BalanceResult> {
    const cacheKey = `${this.BALANCE_CACHE_PREFIX}${walletId}`;

    try {
      const cached = await this.redisService.get<BalanceResult>(cacheKey);

      if (cached) {
        return cached;
      }
    } catch (error) {}

    const wallet = await this.walletRepository.findById(walletId);

    if (!wallet) {
      throw new NotFoundException(`Wallet ${walletId} not found`);
    }

    const result = {
      walletId: wallet.id,
      balance: wallet.balance,
    };

    await this.redisService.set(cacheKey, result, this.BALANCE_CACHE_TTL);

    return result;
  }

  /**
   * Invalidate wallet balance cache
   */
  private async invalidateBalanceCache(walletId: string): Promise<void> {
    const cacheKey = `${this.BALANCE_CACHE_PREFIX}${walletId}`;
    await this.redisService.del(cacheKey);
  }

  async getHistory(walletId: string): Promise<HistoryResult> {
    const events = await this.eventService.getWalletHistory(walletId);
    return {
      walletId,
      history: events.map((event) => ({
        eventType: event.eventType,
        payload: event.payload,
        createdAt: event.createdAt,
      })),
    };
  }
}
