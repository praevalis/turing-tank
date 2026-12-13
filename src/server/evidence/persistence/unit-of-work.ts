import type {
    EvidenceRepositorySet,
    EvidenceUnitOfWork,
} from '@/server/evidence/application/evidence-ports';
import { KyselyClaimRepository } from '@/server/pitches/persistence/claim-repository';
import { runInAuthenticatedTransaction } from '@/server/platform/database';
import type { DatabaseConnection } from '@/server/platform/database';
import { KyselySessionRepository } from '@/server/sessions/persistence/session-repository';

import type { EvidenceDatabase } from './database';
import { KyselyEvidenceClaimRepository } from './evidence-claim-repository';
import { KyselyEvidenceItemRepository } from './evidence-item-repository';
import { KyselySourceRepository } from './source-repository';

/** Composes evidence persistence over one authenticated database transaction. */
export class KyselyEvidenceUnitOfWork implements EvidenceUnitOfWork {
    private readonly database: DatabaseConnection<EvidenceDatabase>;

    public constructor(database: DatabaseConnection<EvidenceDatabase>) {
        this.database = database;
    }

    /**
     * Runs evidence repository work inside a transaction-scoped user context.
     *
     * @param userId Authenticated user identifier.
     * @param operation Evidence repository operations to execute atomically.
     * @returns The value returned by the operation after commit.
     */
    public async run<Result>(
        userId: string,
        operation: (repositories: EvidenceRepositorySet) => Promise<Result>,
    ): Promise<Result> {
        return runInAuthenticatedTransaction(this.database, userId, async (transaction) =>
            operation({
                claims: new KyselyClaimRepository(transaction),
                evidenceClaims: new KyselyEvidenceClaimRepository(transaction),
                evidenceItems: new KyselyEvidenceItemRepository(transaction),
                sessions: new KyselySessionRepository(transaction),
                sources: new KyselySourceRepository(transaction),
            }),
        );
    }
}
