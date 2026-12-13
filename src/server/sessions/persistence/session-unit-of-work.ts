import type { InvestorDefinitionRepository } from '@/server/investors/domain/repositories';
import { KyselyInvestorDefinitionRepository } from '@/server/investors/persistence/investor-definition-repository';
import { runInAuthenticatedTransaction } from '@/server/platform/database';
import type { DatabaseConnection } from '@/server/platform/database';
import type { SessionUnitOfWork } from '@/server/sessions/application/session-ports';
import type {
    SessionInvestorDefinitionRepository,
    SessionRepository,
} from '@/server/sessions/domain/repositories';

import type { SessionsDatabase } from './database';
import { KyselySessionInvestorDefinitionRepository } from './session-investor-definition-repository';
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
        operation: (repositories: {
            investorDefinitions: InvestorDefinitionRepository;
            sessionInvestorDefinitions: SessionInvestorDefinitionRepository;
            sessions: SessionRepository;
        }) => Promise<Result>,
    ): Promise<Result> {
        return runInAuthenticatedTransaction(this.database, userId, async (transaction) =>
            operation({
                investorDefinitions: new KyselyInvestorDefinitionRepository(transaction),
                sessionInvestorDefinitions: new KyselySessionInvestorDefinitionRepository(
                    transaction,
                ),
                sessions: new KyselySessionRepository(transaction),
            }),
        );
    }
}
