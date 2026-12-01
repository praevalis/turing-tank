import { runInAuthenticatedTransaction } from '@/server/platform/database';
import type { DatabaseConnection } from '@/server/platform/database';
import type { SessionRepository, SessionUnitOfWork } from '@/server/sessions/domain/repositories';

import type { SessionsDatabase } from './database';
import { KyselySessionRepository } from './session-repository';

/** Composes session repositories over one authenticated database transaction. */
export class KyselySessionUnitOfWork implements SessionUnitOfWork {
    private readonly database: DatabaseConnection<SessionsDatabase>;

    public constructor(database: DatabaseConnection<SessionsDatabase>) {
        this.database = database;
    }

    /**
     * Runs session repository work inside a transaction-scoped user context.
     *
     * @param userId Authenticated user identifier.
     * @param operation Session repository operations to execute atomically.
     * @returns The value returned by the operation after commit.
     */
    public async run<Result>(
        userId: string,
        operation: (repositories: { sessions: SessionRepository }) => Promise<Result>,
    ): Promise<Result> {
        return runInAuthenticatedTransaction(this.database, userId, async (transaction) =>
            operation({ sessions: new KyselySessionRepository(transaction) }),
        );
    }
}
