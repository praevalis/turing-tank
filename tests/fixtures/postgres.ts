import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { Pool } from 'pg';

import { migrateDatabase } from '@scripts/database/migration-runner';

export interface TestDatabase {
    applicationUrl: string;
    container: StartedPostgreSqlContainer;
    migrationUrl: string;
    ownerUrl: string;
}

/**
 * Starts a disposable PostgreSQL database with the project's roles and migrations.
 *
 * @returns Owner, migration, and application connection URLs plus the running container.
 */
export async function startTestDatabase(): Promise<TestDatabase> {
    const container = await new PostgreSqlContainer('postgres:19-alpine')
        .withDatabase('turing_tank_test')
        .withUsername('turing_owner')
        .withPassword('test-owner-password')
        .start();
    const ownerUrl = container.getConnectionUri();
    const migrationUrl = createRoleUrl(ownerUrl, 'turing_migrate', 'test-migrate-password');

    try {
        await createDatabaseRoles(ownerUrl);
        await migrateDatabase(migrationUrl);

        return {
            applicationUrl: createRoleUrl(ownerUrl, 'turing_app', 'test-app-password'),
            container,
            migrationUrl,
            ownerUrl,
        };
    } catch (error: unknown) {
        await container.stop();
        throw error;
    }
}

/**
 * Stops a disposable PostgreSQL database.
 *
 * @param database Database returned by startTestDatabase.
 */
export async function stopTestDatabase(database: TestDatabase): Promise<void> {
    await database.container.stop();
}

async function createDatabaseRoles(databaseUrl: string): Promise<void> {
    const pool = new Pool({ connectionString: databaseUrl });

    try {
        await pool.query(`
            DO $$
            BEGIN
                IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'turing_migrate') THEN
                    CREATE ROLE turing_migrate LOGIN PASSWORD 'test-migrate-password';
                END IF;
                IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'turing_app') THEN
                    CREATE ROLE turing_app LOGIN PASSWORD 'test-app-password';
                END IF;
            END
            $$;
        `);
        await pool.query(`
            DO $$
            BEGIN
                EXECUTE format('REVOKE CONNECT ON DATABASE %I FROM PUBLIC', current_database());
                EXECUTE format(
                    'GRANT CONNECT ON DATABASE %I TO turing_migrate, turing_app',
                    current_database()
                );
                EXECUTE format('GRANT CREATE ON DATABASE %I TO turing_migrate', current_database());
            END
            $$;
        `);
        await pool.query('CREATE SCHEMA IF NOT EXISTS turing_meta AUTHORIZATION turing_migrate');
        await pool.query('REVOKE ALL ON SCHEMA turing_meta FROM PUBLIC');
        await pool.query('REVOKE CREATE ON SCHEMA public FROM PUBLIC');
    } finally {
        await pool.end();
    }
}

function createRoleUrl(databaseUrl: string, username: string, password: string): string {
    const url = new URL(databaseUrl);
    url.username = username;
    url.password = password;
    return url.toString();
}
