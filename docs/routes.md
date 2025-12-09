# API Routes

## Wallet Operations

### POST `/wallet/:id/deposit`

Deposit funds to a wallet.

**Parameters:**
- `id` (path) - Wallet ID

**Request Body:**
```json
{
  "amount": 100.50
}
```

**Headers:**
- `Idempotency-Key` (optional) - key for request idempotency

**Response:**
```json
{
  "walletId": "user-123",
  "balance": 100.50,
  "amount": 100.50
}
```

**Description:**
Automatically creates a wallet if it doesn't exist. Increases balance by the specified amount. Creates a `FundsDeposited` event and publishes it to RabbitMQ.

---

### POST `/wallet/:id/withdraw`

Withdraw funds from a wallet.

**Parameters:**
- `id` (path) - Wallet ID

**Request Body:**
```json
{
  "amount": 50.25
}
```

**Headers:**
- `Idempotency-Key` (optional) - key for request idempotency

**Response:**
```json
{
  "walletId": "user-123",
  "balance": 50.25,
  "amount": 50.25
}
```

**Errors:**
- `400 Bad Request` - insufficient balance

**Description:**
Checks sufficient funds. Decreases balance by the specified amount. Creates a `FundsWithdrawn` event and publishes it to RabbitMQ.

---

### POST `/wallet/:id/transfer`

Transfer funds between wallets.

**Parameters:**
- `id` (path) - Sender wallet ID

**Request Body:**
```json
{
  "toWalletId": "user-456",
  "amount": 25.00
}
```

**Headers:**
- `Idempotency-Key` (optional) - key for request idempotency

**Response:**
```json
{
  "transferId": "uuid-here",
  "fromWalletId": "user-123",
  "toWalletId": "user-456",
  "amount": 25.00,
  "status": "completed"
}
```

**Errors:**
- `400 Bad Request` - insufficient funds or transfer error
- `400 Bad Request` - optimistic locking failed (funds returned)

**Description:**
Performs a two-step operation: debit from sender and credit to receiver. On second step failure, automatically returns funds to sender (compensation). Creates `TransferInitiated`, `TransferCompleted`, or `TransferFailed` events.

---

### GET `/wallet/:id`

Get current wallet balance.

**Parameters:**
- `id` (path) - Wallet ID

**Response:**
```json
{
  "walletId": "user-123",
  "balance": 100.50
}
```

**Errors:**
- `404 Not Found` - wallet not found

**Description:**
Returns current balance. Uses Redis cache to speed up requests.

---

### GET `/wallet/:id/history`

Get wallet operation history.

**Parameters:**
- `id` (path) - Wallet ID

**Response:**
```json
{
  "walletId": "user-123",
  "history": [
    {
      "eventType": 2,
      "payload": {
        "walletId": "user-123",
        "amount": 100.50,
        "balance": 100.50
      },
      "createdAt": "2024-01-01T00:00:00.000Z"
    }
  ]
}
```

**Description:**
Returns all events associated with the wallet, sorted by date (newest first).

---

## Metrics

### GET `/metrics`

Prometheus application metrics.

**Response:**
Prometheus text format with metrics:
- HTTP requests
- Response time
- Errors

---

### GET `/metrics/stats`

Database connection pool statistics.

**Response:**
```json
{
  "database": {
    "total": 10,
    "idle": 8,
    "waiting": 0
  },
  "timestamp": "2024-01-01T00:00:00.000Z"
}
```

**Description:**
Shows PostgreSQL connection pool status.

---

## Idempotency

All POST operations support idempotency via the `Idempotency-Key` header:

```bash
curl -X POST http://localhost:3000/wallet/user-123/deposit \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: unique-key-123" \
  -d '{"amount": 100}'
```

A repeated request with the same key will return the cached response without reprocessing.

Keys are stored for 24 hours (configurable via `IDEMPOTENCY_KEY_EXPIRY`).

---

## Response Codes

- `200 OK` - successful operation
- `400 Bad Request` - validation or business logic error
- `404 Not Found` - resource not found
- `500 Internal Server Error` - internal server error
