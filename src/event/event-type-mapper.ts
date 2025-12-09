export enum EventType {
  WALLET_CREATED = 1,
  FUNDS_DEPOSITED = 2,
  FUNDS_WITHDRAWN = 3,
  TRANSFER_INITIATED = 4,
  TRANSFER_COMPLETED = 5,
  TRANSFER_FAILED = 6,
}

export const EventTypeNames: Record<EventType, string> = {
  [EventType.WALLET_CREATED]: 'WalletCreated',
  [EventType.FUNDS_DEPOSITED]: 'FundsDeposited',
  [EventType.FUNDS_WITHDRAWN]: 'FundsWithdrawn',
  [EventType.TRANSFER_INITIATED]: 'TransferInitiated',
  [EventType.TRANSFER_COMPLETED]: 'TransferCompleted',
  [EventType.TRANSFER_FAILED]: 'TransferFailed',
};

export function getEventTypeName(eventType: EventType): string {
  return EventTypeNames[eventType] || 'Unknown';
}

export function getEventTypeFromName(name: string): EventType | null {
  const entry = Object.entries(EventTypeNames).find(([, n]) => n === name);
  return entry ? (Number(entry[0]) as EventType) : null;
}
