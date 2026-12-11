import { runInAuthenticatedTransaction } from '@/server/platform/database';
import type { DatabaseConnection } from '@/server/platform/database';
import type {
    DecisionRepository,
    PositionChangeRepository,
    SessionEventRepository,
    SessionExecutionRepository,
    SessionLiveInteractionUnitOfWork,
    SessionRepository,
} from '@/server/sessions/domain/repositories';

import type { SessionsDatabase } from './database';
import { KyselyDecisionRepository } from './decision-repository';
import { KyselyPositionChangeRepository } from './position-change-repository';
import { KyselySessionEventRepository } from './session-event-repository';
import { KyselySessionExecutionRepository } from './session-execution-repository';
import { KyselySessionRepository } from './session-repository';

/** Composes live-interaction repositories over one authenticated transaction. */
export class KyselySessionLiveInteractionUnitOfWork implements SessionLiveInteractionUnitOfWork {
    private readonly database: DatabaseConnection<SessionsDatabase>;

    public constructor(database: DatabaseConnection<SessionsDatabase>) {
        this.database = database;
    }

    /**
     * Runs live-interaction persistence inside a transaction-scoped user context.
     *
     * @param userId Authenticated user identifier.
     * @param operation Repository operations to execute atomically.
     * @returns The operation result after commit.
     */
    public async run<Result>(
        userId: string,
        operation: (repositories: {
            decisions: DecisionRepository;
            events: SessionEventRepository;
            executions: SessionExecutionRepository;
            positionChanges: PositionChangeRepository;
            sessions: SessionRepository;
        }) => Promise<Result>,
    ): Promise<Result> {
        return runInAuthenticatedTransaction(this.database, userId, async (transaction) =>
            operation({
                decisions: new KyselyDecisionRepository(transaction),
                events: new KyselySessionEventRepository(transaction),
                executions: new KyselySessionExecutionRepository(transaction),
                positionChanges: new KyselyPositionChangeRepository(transaction),
                sessions: new KyselySessionRepository(transaction),
            }),
        );
    }
}
