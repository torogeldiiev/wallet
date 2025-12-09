import { Wallet } from '../../database/repositories/wallet.repository';

export enum TransferResultStatus {
  COMPLETED = 'completed',
  FAILED = 'failed',
  COMPENSATED = 'compensated',
}

export interface DepositResult {
  walletId: string;
  balance: number;
  amount: number;
  [key: string]: unknown;
}

export interface WithdrawResult {
  walletId: string;
  balance: number;
  amount: number;
  [key: string]: unknown;
}

export interface BalanceResult {
  walletId: string;
  balance: number;
  [key: string]: unknown;
}

export interface HistoryResult {
  walletId: string;
  history: Array<{
    eventType: number;
    payload: Record<string, unknown>;
    createdAt: Date;
  }>;
  [key: string]: unknown;
}

export interface TransferResult {
  transferId: string;
  fromWalletId: string;
  toWalletId: string;
  amount: number;
  status: TransferResultStatus;
  [key: string]: unknown;
}

export interface TransferTransactionResult {
  status: TransferResultStatus;
  shouldEmitWalletCreated?: boolean;
  debitedWallet?: Wallet;
  creditedWallet?: Wallet;
  compensateBalance?: number;
  errorMessage?: string;
  reason?: string;
}

export type TransferTransactionFailedResult = {
  status: TransferResultStatus.FAILED;
  reason: string;
};

export type TransferTransactionCompletedResult = {
  status: TransferResultStatus.COMPLETED;
  debitedWallet: Wallet;
  creditedWallet: Wallet;
  shouldEmitWalletCreated: boolean;
};

export type TransferTransactionCompensatedResult = {
  status: TransferResultStatus.COMPENSATED;
  compensateBalance: number;
  errorMessage: string;
  shouldEmitWalletCreated: boolean;
};

export interface DepositTransactionResult {
  wallet: Wallet;
  shouldEmitWalletCreated: boolean;
  amount: number;
}

export interface WithdrawTransactionResult {
  wallet: Wallet;
  amount: number;
}

