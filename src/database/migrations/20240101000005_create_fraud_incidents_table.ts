import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('fraud_incidents', (table) => {
    table.increments('id').primary();
    table.string('walletId', 255).notNullable();
    table.string('incidentType', 50).notNullable(); // 'rapid_withdrawal', 'large_transfer', etc.
    table.jsonb('metadata').notNullable(); // Additional data about the incident
    table.integer('severity').notNullable().defaultTo(1); // 1=low, 2=medium, 3=high, 4=critical
    table.string('status', 50).notNullable().defaultTo('open'); // 'open', 'investigating', 'resolved', 'false_positive'
    table.timestamp('createdAt').defaultTo(knex.fn.now());
    table.timestamp('resolvedAt').nullable();
    table.string('resolvedBy', 255).nullable();
    table.text('resolutionNotes').nullable();
  });

  await knex.schema.raw('CREATE INDEX idx_fraud_incidents_wallet_id ON fraud_incidents("walletId")');
  await knex.schema.raw('CREATE INDEX idx_fraud_incidents_status ON fraud_incidents(status)');
  await knex.schema.raw('CREATE INDEX idx_fraud_incidents_created_at ON fraud_incidents("createdAt")');
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTable('fraud_incidents');
}

