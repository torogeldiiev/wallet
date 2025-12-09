# System Architecture

## Components and Their Interactions

```
┌─────────────────────────────────────────────────────────────────┐
│                         Client (HTTP)                            │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             ▼
                    ┌────────────────┐
                    │  API Service   │
                    │   (NestJS)     │
                    │   Port 3000    │
                    └────────┬───────┘
                             │
        ┌────────────────────┼────────────────────┐
        │                    │                    │
        ▼                    ▼                    ▼
┌──────────────┐    ┌──────────────┐    ┌──────────────┐
│  PostgreSQL  │    │   Redis      │    │  EventService│
│  (Database)   │    │   (Cache)    │    │  (EventStore)│
└──────────────┘    └──────────────┘    └──────┬───────┘
                                               │
                                               ▼
                                    ┌──────────────────┐
                                    │  EventEmitter    │
                                    │  (In-Memory)     │
                                    └────────┬─────────┘
                                             │
                                             ▼
                                    ┌──────────────────┐
                                    │ WalletPublisher  │
                                    └────────┬─────────┘
                                             │
                                             ▼
                                    ┌──────────────────┐
                                    │    RabbitMQ      │
                                    │  (Message Queue) │
                                    └────────┬─────────┘
                                             │
                                             ▼
                                    ┌──────────────────┐
                                    │  Worker Service  │
                                    │ (Fraud Detection)│
                                    └────────┬─────────┘
                                             │
                                             ▼
                                    ┌──────────────────┐
                                    │  PostgreSQL      │
                                    │ (fraud_incidents)│
                                    └──────────────────┘
```

## Operation Processing Flow

### Deposit Flow

```
Client → API → WalletService
                │
                ├─→ Check Idempotency (Redis)
                │
                ├─→ Begin Transaction (PostgreSQL)
                │     │
                │     ├─→ Lock Wallet (SELECT FOR UPDATE)
                │     ├─→ Update Balance
                │     └─→ Commit Transaction
                │
                ├─→ EventService.createEvent() [AFTER transaction commit]
                │     │
                │     ├─→ Save to events table (INSERT)
                │     └─→ Emit to EventEmitter (in-memory)
                │
                ├─→ WalletPublisher (listens EventEmitter)
                │     └─→ Publish to RabbitMQ (async)
                │
                └─→ Return Response to Client
```

**Important:** Event is created AFTER transaction commit to ensure:
- Event is only created for successful operations
- No orphaned events if transaction fails
- Database consistency is maintained

### Transfer Flow (Saga Pattern)

```
Client → API → WalletService.transfer()
                │
                ├─→ Begin Transaction
                │     │
                │     ├─→ Create TransferOperation (status: 'initiated')
                │     ├─→ Debit from sender wallet
                │     │     ├─→ Lock sender wallet
                │     │     ├─→ Check balance
                │     │     ├─→ Deduct amount
                │     │     └─→ Update TransferOperation (status: 'debit_completed')
                │     │
                │     ├─→ Credit to receiver wallet
                │     │     ├─→ Lock receiver wallet (alphabetical order)
                │     │     ├─→ Add amount
                │     │     └─→ Update TransferOperation (status: 'completed')
                │     │
                │     └─→ If credit fails:
                │           ├─→ Compensate: Credit back to sender
                │           ├─→ Update TransferOperation (status: 'compensated')
                │           └─→ Emit TransferFailed event
                │
                └─→ Emit events → EventEmitter → RabbitMQ
```

### Fraud Detection Flow

```
RabbitMQ → FraudDetectionConsumer
            │
            ├─→ Check if event already processed (events.processed = true)
            │     └─→ Query: SELECT processed FROM events WHERE id = $1
            │
            ├─→ If not processed:
            │     │
            │     ├─→ ConsumerManager routes to handler
            │     │
            │     └─→ FraudDetectionService.processFraudDetection()
            │           │
            │           ├─→ Check Rapid Withdrawals
            │           │     └─→ If threshold exceeded → Save fraud incident
            │           │
            │           └─→ Check Large Transfers
            │                 └─→ If amount > $10k → Save fraud incident
            │
            └─→ Mark event as processed
                  └─→ UPDATE events SET processed = true WHERE id = $1
```

**Events Table Usage:**
- **Event Storage**: All operations are saved as immutable events (INSERT only)
- **History**: `GET /wallet/:id/history` reads from events table
- **Idempotency**: `processed` field prevents duplicate processing in fraud detection
- **Audit Trail**: Complete record of all wallet operations for compliance

## Event Lifecycle

### When Events Are Created

Events are created **AFTER** the database transaction commits:

1. **Transaction executes** (BEGIN → operations → COMMIT)
2. **Transaction commits successfully**
3. **EventService.createEvent()** is called (outside transaction)
4. **Event saved to `events` table** (INSERT)
5. **Event emitted to EventEmitter** (in-memory, synchronous)
6. **WalletPublisher receives event** from EventEmitter
7. **Event published to RabbitMQ** (asynchronous)

This ensures events are only created for successful operations.

### Events Table Usage

The `events` table serves multiple purposes:

1. **Event Store**: Immutable record of all operations
   - Used by `GET /wallet/:id/history` endpoint
   - Provides complete audit trail

2. **Idempotency Tracking**: `processed` field prevents duplicate processing
   - Fraud detection checks `isProcessed(event.id)` before processing
   - After processing, sets `markAsProcessed(event.id)`
   - Prevents duplicate fraud incidents

3. **Event Replay**: Can replay events to rebuild state if needed

## Technologies and Rationale

### NestJS
Node.js framework with TypeScript support. Chosen for:
- Built-in dependency injection
- Modular architecture
- Native integration with RabbitMQ and PostgreSQL
- TypeScript-first approach

### PostgreSQL
Relational database. Chosen for:
- ACID transactions for financial operations
- Row-level locking (SELECT FOR UPDATE) for concurrent operations
- JSONB support for metadata
- Reliability and performance

### RabbitMQ
Message broker. Chosen for:
- Message delivery guarantees
- Dead Letter Queue for error handling
- Topic exchange for event routing
- Good NestJS integration

### Redis
In-memory storage. Used for:
- Caching wallet balances
- Storing idempotency keys
- Fast access to frequently requested data

### Event-Driven Architecture
Event-driven architecture enables:
- Separation of synchronous request processing and asynchronous event processing
- Independent component scaling
- Audit trail through immutable events
- Easy addition of new event handlers

## Key Patterns

### Event Sourcing
All operations are saved as immutable events. This provides:
- Complete audit trail
- Event replay capability
- Balance change history

### Saga Pattern
For multi-step operations (transfer). Ensures:
- Error compensation
- Operation idempotency
- State tracking through transfer_operations

### Optimistic Locking
Versioning records in the wallets table. Allows:
- Avoiding deadlocks
- Handling concurrent operations
- Detecting conflicts through version field

### Idempotency
Handling duplicate requests through idempotency_keys. Guarantees:
- Safe retries
- Consistency during network errors
- Distributed environment operation
