import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { IdentityDatabase } from '@/server/identity/persistence/database';
import { createDatabaseClient } from '@/server/platform/database';
import type { DatabaseConnection } from '@/server/platform/database';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '@tests/fixtures/postgres';

describe('database runtime roles integration', () => {
    let testDatabase: TestDatabase | undefined;
    let applicationDatabase: DatabaseConnection<IdentityDatabase> | undefined;
    let migrationDatabase: DatabaseConnection<IdentityDatabase> | undefined;

    beforeAll(async () => {
        testDatabase = await startTestDatabase();
        applicationDatabase = createDatabaseClient<IdentityDatabase>(testDatabase.applicationUrl);
        migrationDatabase = createDatabaseClient<IdentityDatabase>(testDatabase.migrationUrl);
    }, 120_000);

    afterAll(async () => {
        await applicationDatabase?.destroy();
        await migrationDatabase?.destroy();
        if (testDatabase !== undefined) {
            await stopTestDatabase(testDatabase);
        }
    }, 120_000);

    it('applies migrations as turing_migrate and runs application queries as turing_app', async () => {
        const applicationRole = await sql<{ role_name: string; can_bypass_rls: boolean }>`
            select current_user as role_name, rolbypassrls as can_bypass_rls
            from pg_roles
            where rolname = current_user
        `.execute(getApplicationDatabase());
        const migrationOwnership = await sql<{ role_name: string; table_owner: string }>`
            select current_user as role_name, pg_get_userbyid(relowner) as table_owner
            from pg_class
            where oid = 'turing_app.users'::regclass
        `.execute(getMigrationDatabase());

        expect(applicationRole.rows[0]).toEqual({ role_name: 'turing_app', can_bypass_rls: false });
        expect(migrationOwnership.rows[0]).toEqual({
            role_name: 'turing_migrate',
            table_owner: 'turing_migrate',
        });
    });

    it('does not allow the runtime role to create schema objects or read migration records', async () => {
        const connection = getApplicationDatabase();

        await expect(
            sql`create table turing_app.runtime_role_forbidden_probe (id integer)`.execute(
                connection,
            ),
        ).rejects.toMatchObject({ code: '42501' });
        await expect(
            sql`select version from turing_meta.schema_migrations`.execute(connection),
        ).rejects.toMatchObject({ code: '42501' });
    });

    function getApplicationDatabase(): DatabaseConnection<IdentityDatabase> {
        if (applicationDatabase === undefined) {
            throw new Error('The application database was not initialized.');
        }

        return applicationDatabase;
    }

    function getMigrationDatabase(): DatabaseConnection<IdentityDatabase> {
        if (migrationDatabase === undefined) {
            throw new Error('The migration database was not initialized.');
        }

        return migrationDatabase;
    }
});
