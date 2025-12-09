import { EventType } from '../event-type-mapper';

export interface Event {
  id: number;
  walletId: string;
  eventType: EventType;
  payload: Record<string, unknown>;
  createdAt: Date;
  processed: boolean;
  correlationId?: string;
  transferId?: string;
}

export { EventType } from '../event-type-mapper';
