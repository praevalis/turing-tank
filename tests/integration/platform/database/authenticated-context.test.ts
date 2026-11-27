import { Kysely, PostgresDialect, sql } from 'kysely';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { IdentityService } from '@/server/identity/application/identity-service';
import type { IdentityDatabase } from '@/server/identity/persistence/database';
import { KyselyIdentityUnitOfWork } from '@/server/identity/persistence/unit-of-work';
import { Argon2PasswordHasher } from '@/server/identity/security/argon2-password-hasher';
import { CryptographicSessionTokenGenerator } from '@/server/identity/security/session-token';
import { runInAuthenticatedTransaction } from '@/server/platform/database';
import type { DatabaseConnection } from '@/server/platform/database';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '@tests/fixtures/postgres';

const firstUserId = 'c95f68b8-826c-49de-a33f-e84eb639563a';
const secondUserId = '01733a2a-1770-4537-9fd0-6fb937c3a297';

describe('authenticated database context integration', () => {
    let testDatabase: TestDatabase | undefined;
    let database: DatabaseConnection<IdentityDatabase> | undefined;

    beforeAll(async () => {
        testDatabase = await startTestDatabase();
        database = new Kysely<IdentityDatabase>({
            dialect: new PostgresDialect({
                pool: new Pool({ connectionString: testDatabase.applicationUrl, max: 1 }),
            }),
        });
    }, 120_000);

    afterAll(async () => {
        await database?.destroy();
        if (testDatabase !== undefined) {
            await stopTestDatabase(testDatabase);
        }
    }, 120_000);

    it('sets user context only inside its transaction and clears it on pooled connection reuse', async () => {
        const connection = getDatabase();

        expect(await readUserContext(connection)).toBeNull();
        await expect(
            runInAuthenticatedTransaction(connection, firstUserId, readUserContext),
        ).resolves.toBe(firstUserId);
        expect(await readUserContext(connection)).toBeNull();

        await expect(
            runInAuthenticatedTransaction(connection, secondUserId, readUserContext),
        ).resolves.toBe(secondUserId);
        expect(await readUserContext(connection)).toBeNull();
    });

    it('clears user context after a transaction rolls back', async () => {
        const connection = getDatabase();

        await expect(
            runInAuthenticatedTransaction(connection, firstUserId, async (transaction) => {
                expect(await readUserContext(transaction)).toBe(firstUserId);
                throw new Error('force rollback');
            }),
        ).rejects.toThrow('force rollback');
        expect(await readUserContext(connection)).toBeNull();
    });

    it('uses the user resolved from an active session as the transaction principal', async () => {
        const connection = getDatabase();
        const identity = new IdentityService(
            new KyselyIdentityUnitOfWork(connection),
            new Argon2PasswordHasher(),
            new CryptographicSessionTokenGenerator(),
            3_600,
        );
        const registered = await identity.signUp(
            'context@example.com',
            'a sufficiently long password',
            'Context User',
        );
        const session = await identity.signIn(
            'context@example.com',
            'a sufficiently long password',
        );
        const authenticated = await identity.getCurrentUser(session.token);

        expect(authenticated.id).toBe(registered.id);
        await expect(
            runInAuthenticatedTransaction(connection, authenticated.id, readUserContext),
        ).resolves.toBe(registered.id);
        expect(await readUserContext(connection)).toBeNull();
    });

    function getDatabase(): DatabaseConnection<IdentityDatabase> {
        if (database === undefined) {
            throw new Error('The integration database was not initialized.');
        }

        return database;
    }
});

async function readUserContext(
    database: Pick<DatabaseConnection<IdentityDatabase>, 'getExecutor'>,
): Promise<string | null> {
    const result = await sql<{ user_id: string | null }>`
        select nullif(current_setting('turing_app.user_id', true), '') as user_id
    `.execute(database);

    return result.rows[0]?.user_id ?? null;
}
