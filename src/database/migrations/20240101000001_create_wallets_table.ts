import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('wallets', (table) => {
    table.string('id', 255).primary();
    table.decimal('balance', 20, 2).notNullable().defaultTo(0);
    table.timestamp('createdAt').defaultTo(knex.fn.now());
    table.timestamp('updatedAt').defaultTo(knex.fn.now());
    table.integer('version').notNullable().defaultTo(0);
  });

  await knex.schema.raw('CREATE INDEX idx_wallets_updated_at ON wallets("updatedAt")');
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTable('wallets');
}
