import { KyselyInvestorDefinitionRepository } from '@/server/investors/persistence/investor-definition-repository';
import { KyselyClaimRepository } from '@/server/pitches/persistence/claim-repository';
import { KyselyPitchRepository } from '@/server/pitches/persistence/pitch-repository';
import { runInAuthenticatedTransaction } from '@/server/platform/database';
import type { DatabaseConnection } from '@/server/platform/database';
import type { SessionsDatabase } from '@/server/sessions/persistence/database';
import { KyselyDecisionRepository } from '@/server/sessions/persistence/decision-repository';
import { KyselyPositionChangeRepository } from '@/server/sessions/persistence/position-change-repository';
import { KyselySessionEventRepository } from '@/server/sessions/persistence/session-event-repository';
import { KyselySessionExecutionRepository } from '@/server/sessions/persistence/session-execution-repository';
import { KyselySessionInvestorDefinitionRepository } from '@/server/sessions/persistence/session-investor-definition-repository';
import { KyselySessionRepository } from '@/server/sessions/persistence/session-repository';

import type {
    SessionInteractionRepositories,
    SessionInteractionUnitOfWork,
} from '../application/session-interaction-ports';

/** Composes entity repositories over one authenticated session interaction transaction. */
export class KyselySessionInteractionUnitOfWork implements SessionInteractionUnitOfWork {
    private readonly database: DatabaseConnection<SessionsDatabase>;

    public constructor(database: DatabaseConnection<SessionsDatabase>) {
        this.database = database;
    }

    /**
     * Runs interaction persistence inside a transaction-scoped user context.
     *
     * @param userId Authenticated user identifier.
     * @param operation Entity repository operations to execute atomically.
     * @returns The operation result after commit.
     */
    public async run<Result>(
        userId: string,
        operation: (repositories: SessionInteractionRepositories) => Promise<Result>,
    ): Promise<Result> {
        return runInAuthenticatedTransaction(this.database, userId, async (transaction) =>
            operation({
                claims: new KyselyClaimRepository(transaction),
                decisions: new KyselyDecisionRepository(transaction),
                events: new KyselySessionEventRepository(transaction),
                executions: new KyselySessionExecutionRepository(transaction),
                investorDefinitions: new KyselyInvestorDefinitionRepository(transaction),
                pitches: new KyselyPitchRepository(transaction),
                positionChanges: new KyselyPositionChangeRepository(transaction),
                sessions: new KyselySessionRepository(transaction),
                sessionInvestorDefinitions: new KyselySessionInvestorDefinitionRepository(
                    transaction,
                ),
            }),
        );
    }
}
