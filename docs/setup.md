# Project Setup

## Requirements

- Node.js 20+
- Docker and Docker Compose
- npm or yarn

## Quick Start

### 1. Clone and Install Dependencies

```bash
git clone https://github.com/Torogeldiev-T/wallet.git
cd wallet
npm install
```

### 2. Environment Configuration

Create a `.env` file in the project root (or use the existing one):

```env
# Database
DATABASE_HOST=postgres
DATABASE_PORT=5432
DATABASE_USER=postgres
DATABASE_PASSWORD=postgres
DATABASE_NAME=wallet_db

# RabbitMQ
RABBITMQ_URL=amqp://postgres:postgres@rabbitmq:5672
RABBITMQ_HOST=rabbitmq
RABBITMQ_PORT=5672

# Redis
REDIS_HOST=redis
REDIS_PORT=6379

# Application
NODE_ENV=development
PORT=3000
IDEMPOTENCY_KEY_EXPIRY=86400
```

### 3. Start Infrastructure

Start PostgreSQL, RabbitMQ, and Redis via Docker Compose:

```bash
docker-compose up -d postgres rabbitmq redis
```

This will start:
- PostgreSQL on port 5432
- RabbitMQ on port 5672 (Management UI: http://localhost:15672)
- Redis on port 6379

The database is created automatically on first startup via `init_db.sh`.

### 4. Run Database Migrations

Create tables in the database:

```bash
npm run migration:latest
```

This will create the following tables:
- `wallets` - wallet balances
- `events` - operation events
- `idempotency_keys` - idempotency keys
- `transfer_operations` - transfer operations
- `fraud_incidents` - fraud incidents

### 5. Start API Service

```bash
npm run start:dev
```

API will be available at http://localhost:3000

### 6. Start Worker Service

In a separate terminal:

```bash
npm run start:worker
```

Worker processes events from RabbitMQ and performs fraud detection.

## Running via Docker Compose

To start all services at once:

```bash
docker-compose up -d
```

This will start:
- `api` - API service on port 3000
- `worker` - Worker service for event processing
- `postgres` - Database
- `rabbitmq` - Message broker
- `redis` - Cache

## Local Development (without Docker)

### Start Infrastructure

```bash
# Infrastructure only
docker-compose up -d postgres rabbitmq redis
```

### Set Environment Variables

```bash
export DATABASE_HOST=localhost
export DATABASE_PORT=5432
export DATABASE_USER=postgres
export DATABASE_PASSWORD=postgres
export DATABASE_NAME=wallet_db
export RABBITMQ_URL=amqp://postgres:postgres@localhost:5672
export REDIS_HOST=localhost
export REDIS_PORT=6379
```

### Start Application

```bash
# Run migrations
npm run migration:latest

# Start API
npm run start:dev

# In another terminal - start Worker
npm run start:worker
```

## Health Checks

### Check API

```bash
curl http://localhost:3000/metrics/stats
```

Should return database connection pool statistics.

### Check RabbitMQ

Open http://localhost:15672 in browser:
- Username: `postgres`
- Password: `postgres`

Verify the presence of `wallet_events` exchange and queues.

### Test Requests

```bash
# Deposit
curl -X POST http://localhost:3000/wallet/user-123/deposit \
  -H "Content-Type: application/json" \
  -d '{"amount": 100}'

# Balance
curl http://localhost:3000/wallet/user-123

# History
curl http://localhost:3000/wallet/user-123/history
```

## Stress Testing

```bash
# Light test
npm run stress-test:light

# Medium test
npm run stress-test:medium

# Heavy test
npm run stress-test:heavy
```

## Stopping Services

```bash
# Stop all
docker-compose down

# Stop with volume removal
docker-compose down -v
```

## Troubleshooting

### Port Already in Use

Change ports in `docker-compose.yml` or `.env` file.

### Migrations Not Applying

Ensure the database is running and accessible:
```bash
docker-compose ps postgres
```

### RabbitMQ Not Connecting

Check if RabbitMQ is running:
```bash
docker-compose logs rabbitmq
```

### Worker Not Processing Events

Check worker logs:
```bash
docker-compose logs worker
```
