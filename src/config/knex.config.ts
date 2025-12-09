import { Knex } from 'knex';
import { ConfigModule } from './config.module';
import * as dotenv from 'dotenv';

dotenv.config();

const dbConfig = ConfigModule.getDatabaseConfig();
const poolConfig = ConfigModule.getDatabasePoolConfig();

const config: { [key: string]: Knex.Config } = {
  development: {
    client: 'postgresql',
    connection: {
      host: dbConfig.host,
      port: dbConfig.port,
      user: dbConfig.username,
      password: dbConfig.password,
      database: dbConfig.database,
    },
    pool: {
      min: poolConfig.min,
      max: poolConfig.max,
    },
    migrations: {
      tableName: 'knex_migrations',
      directory: './src/database/migrations',
      extension: 'ts',
    },
    seeds: {
      directory: './src/database/seeds',
    },
  },

  production: {
    client: 'postgresql',
    connection: {
      host: dbConfig.host,
      port: dbConfig.port,
      user: dbConfig.username,
      password: dbConfig.password,
      database: dbConfig.database,
      ssl: { rejectUnauthorized: false },
    },
    pool: {
      min: poolConfig.min,
      max: poolConfig.max,
    },
    migrations: {
      tableName: 'knex_migrations',
      directory: './src/database/migrations',
      extension: 'ts',
    },
  },
};

export default config;
