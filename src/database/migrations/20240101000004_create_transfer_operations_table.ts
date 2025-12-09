import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('transfer_operations', (table) => {
    table.string('id', 255).primary();
    table.string('fromWalletId', 255).notNullable();
    table.string('toWalletId', 255).notNullable();
    table.decimal('amount', 20, 2).notNullable();
    table.string('status', 50).notNullable().defaultTo('initiated');
    table.timestamp('createdAt').defaultTo(knex.fn.now());
    table.timestamp('updatedAt').defaultTo(knex.fn.now());
    table.text('errorMessage').nullable();
  });

  await knex.schema.raw('CREATE INDEX idx_transfer_status ON transfer_operations("status")');
  await knex.schema.raw(
    'CREATE INDEX idx_transfer_from_wallet ON transfer_operations("fromWalletId")',
  );
  await knex.schema.raw('CREATE INDEX idx_transfer_to_wallet ON transfer_operations("toWalletId")');
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTable('transfer_operations');
}
