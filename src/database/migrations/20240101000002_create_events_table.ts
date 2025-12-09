import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('events', (table) => {
    table.increments('id').primary();
    table.string('walletId', 255).notNullable();
    table.integer('eventType').notNullable();
    table.jsonb('payload').notNullable();
    table.timestamp('createdAt').defaultTo(knex.fn.now());
    table.boolean('processed').notNullable().defaultTo(false);
    table.string('correlationId', 255).nullable();
    table.string('transferId', 255).nullable();
  });

  await knex.schema.raw('CREATE INDEX idx_events_wallet_id ON events("walletId")');
  await knex.schema.raw('CREATE INDEX idx_events_created_at ON events("createdAt")');
  await knex.schema.raw('CREATE INDEX idx_events_correlation_id ON events("correlationId")');
  await knex.schema.raw('CREATE INDEX idx_events_transfer_id ON events("transferId")');
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTable('events');
}
