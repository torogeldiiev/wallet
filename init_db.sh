#!/bin/bash

# Database initialization script
# This script runs automatically when PostgreSQL container starts for the first time
# It creates the database if it doesn't exist

set -e

DB_NAME="${POSTGRES_DB:-wallet_db}"
DB_USER="${POSTGRES_USER:-postgres}"

echo "========================================="
echo "Initializing database: $DB_NAME"
echo "User: $DB_USER"
echo "========================================="

# The database is already created by POSTGRES_DB environment variable
# But we ensure it exists and set up any additional configurations

psql -v ON_ERROR_STOP=1 --username "$DB_USER" --dbname "$DB_NAME" <<-EOSQL
    -- Grant all privileges to the user
    GRANT ALL PRIVILEGES ON DATABASE $DB_NAME TO $DB_USER;

    -- Connect to the database and set up extensions if needed
    \c $DB_NAME

    -- Create extensions if needed (uncomment if required)
    -- CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

    -- Ensure the user has all necessary permissions
    ALTER DATABASE $DB_NAME OWNER TO $DB_USER;
EOSQL

echo "========================================="
echo "Database initialization complete!"
echo "Database: $DB_NAME is ready"
echo "========================================="
