import { sql } from 'kysely';

import type { DatabaseConnection, DatabaseTransaction } from './types';

/**
 * Runs one application mutation inside a short database transaction.
 *
 * The callback must contain only database work. Model calls, network requests, and other
 * external operations must complete before or after this transaction so a database connection
 * is not held while waiting on an external system.
 *
 * @param database Kysely database connection that owns the transaction.
 * @param operation Database work to execute atomically.
 * @returns The value returned by the transaction callback after commit.
 * @throws {Error} The original application or database error when the transaction cannot commit.
 */
export async function runInTransaction<Database extends object, Result>(
    database: DatabaseConnection<Database>,
    operation: (transaction: DatabaseTransaction<Database>) => Promise<Result>,
): Promise<Result> {
    return database.transaction().execute(operation);
}

/**
 * Runs authenticated database work with a user ID confined to one transaction.
 *
 * The caller must resolve the user from the server-side session before invoking this helper.
 * The context is local to the transaction, so a pooled connection cannot carry it into the
 * next request. Keep external operations outside the callback.
 *
 * @param database Runtime database connection.
 * @param userId Authenticated user's ID, established by the server-side session.
 * @param operation Database work to execute under that user context.
 * @returns The operation result after the transaction commits.
 * @throws {Error} The original application or database error if the transaction fails.
 */
export async function runInAuthenticatedTransaction<Database extends object, Result>(
    database: DatabaseConnection<Database>,
    userId: string,
    operation: (transaction: DatabaseTransaction<Database>) => Promise<Result>,
): Promise<Result> {
    return runInTransaction(database, async (transaction) => {
        await sql`select set_config('turing_app.user_id', ${userId}, true)`.execute(transaction);

        return operation(transaction);
    });
}
