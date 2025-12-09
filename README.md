# Event-Driven Distributed Wallet Microservice

Event-driven wallet microservice built with NestJS, TypeScript, PostgreSQL, Redis and RabbitMQ.

## Features

- **Core Operations**: Deposit, withdraw, and transfer funds
- **Event-Driven Architecture**: Immutable event store with RabbitMQ integration
- **Idempotency**: Duplicate request handling
- **Transfer Compensation**: Automatic rollback on errors
- **Concurrency Safety**: Handles concurrent operations
- **Background Processing**: Fraud detection with idempotent event processing
- **Audit Trail**: Complete history of all operations
- **Docker**: Single command deployment

## Documentation

- **[Architecture & Design](./docs/design.md)** - component diagrams, data flows, technologies
- **[Setup Guide](./docs/setup.md)** - installation and deployment instructions
- **[API Routes](./docs/routes.md)** - all endpoints documentation

## Quick Start

See detailed instructions in [docs/setup.md](./docs/setup.md)

```bash
# Install dependencies
npm install

# Start infrastructure
docker-compose up -d postgres rabbitmq redis

# Run migrations
npm run migration:latest

# Start API
npm run start:dev

# Start Worker (in separate terminal)
npm run start:worker
```

## API Endpoints

Full documentation in [docs/routes.md](./docs/routes.md)

**Core Operations:**
- `POST /wallet/:id/deposit` - deposit funds
- `POST /wallet/:id/withdraw` - withdraw funds
- `POST /wallet/:id/transfer` - transfer between wallets
- `GET /wallet/:id` - get balance
- `GET /wallet/:id/history` - operation history

**Metrics:**
- `GET /metrics` - Prometheus metrics
- `GET /metrics/stats` - database statistics

## Development

Details in [docs/setup.md](./docs/setup.md)

### Stress Testing

```bash
npm run stress-test:medium
```

### Environment Variables

See `.env` file or [docs/setup.md](./docs/setup.md)

## To Do

- [ ] Implement comprehensive test suite (unit, integration, and E2E tests)

## License

MIT
