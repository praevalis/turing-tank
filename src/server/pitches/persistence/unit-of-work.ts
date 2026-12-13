import type {
    PitchRepositorySet,
    PitchUnitOfWork,
} from '@/server/pitches/application/pitch-intake-ports';
import { runInAuthenticatedTransaction } from '@/server/platform/database';
import type { DatabaseConnection } from '@/server/platform/database';

import { KyselyAssetRepository } from './asset-repository';
import { KyselyClaimRepository } from './claim-repository';
import type { PitchesDatabase } from './database';
import { KyselyPitchRepository } from './pitch-repository';

/** Composes pitch repositories over one authenticated database transaction. */
export class KyselyPitchUnitOfWork implements PitchUnitOfWork {
    private readonly database: DatabaseConnection<PitchesDatabase>;

    public constructor(database: DatabaseConnection<PitchesDatabase>) {
        this.database = database;
    }

    /**
     * Runs pitch repository work inside a transaction-scoped user context.
     *
     * @param userId Authenticated user identifier.
     * @param operation Repository operations to execute atomically.
     * @returns The value returned by the operation after commit.
     */
    public async run<Result>(
        userId: string,
        operation: (repositories: PitchRepositorySet) => Promise<Result>,
    ): Promise<Result> {
        return runInAuthenticatedTransaction(this.database, userId, async (transaction) =>
            operation({
                assets: new KyselyAssetRepository(transaction),
                claims: new KyselyClaimRepository(transaction),
                pitches: new KyselyPitchRepository(transaction),
            }),
        );
    }
}
