import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('idempotency_keys', (table) => {
    table.string('key', 255).primary();
    table.string('walletId', 255).notNullable();
    table.string('operationType', 50).notNullable();
    table.jsonb('response').notNullable();
    table.timestamp('createdAt').defaultTo(knex.fn.now());
    table.timestamp('expiresAt').notNullable();
  });

  await knex.schema.raw('CREATE INDEX idx_idempotency_expires ON idempotency_keys("expiresAt")');
  await knex.schema.raw(
    'CREATE INDEX idx_idempotency_wallet_operation ON idempotency_keys("walletId", "operationType")',
  );
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTable('idempotency_keys');
}
