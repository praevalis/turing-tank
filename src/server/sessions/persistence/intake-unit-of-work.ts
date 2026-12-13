import type {
    AssetRepository,
    ClaimRepository,
    PitchRepository,
} from '@/server/pitches/domain/repositories';
import { KyselyAssetRepository } from '@/server/pitches/persistence/asset-repository';
import { KyselyClaimRepository } from '@/server/pitches/persistence/claim-repository';
import { KyselyPitchRepository } from '@/server/pitches/persistence/pitch-repository';
import { runInAuthenticatedTransaction } from '@/server/platform/database';
import type { DatabaseConnection } from '@/server/platform/database';
import type { SessionIntakeUnitOfWork } from '@/server/sessions/application/session-intake-ports';
import type { SessionRepository } from '@/server/sessions/domain/repositories';

import type { SessionsDatabase } from './database';
import { KyselySessionRepository } from './session-repository';

/** Composes session and pitch repositories over one authenticated transaction. */
export class KyselySessionIntakeUnitOfWork implements SessionIntakeUnitOfWork {
    private readonly database: DatabaseConnection<SessionsDatabase>;

    public constructor(database: DatabaseConnection<SessionsDatabase>) {
        this.database = database;
    }

    /**
     * Runs session and pitch intake work atomically.
     *
     * @param userId Authenticated user identifier.
     * @param operation Asset, session, and pitch repository operations to execute atomically.
     * @returns The value returned by the operation after commit.
     */
    public async run<Result>(
        userId: string,
        operation: (repositories: {
            assets: AssetRepository;
            claims: ClaimRepository;
            pitches: PitchRepository;
            sessions: SessionRepository;
        }) => Promise<Result>,
    ): Promise<Result> {
        return runInAuthenticatedTransaction(this.database, userId, async (transaction) =>
            operation({
                assets: new KyselyAssetRepository(transaction),
                claims: new KyselyClaimRepository(transaction),
                pitches: new KyselyPitchRepository(transaction),
                sessions: new KyselySessionRepository(transaction),
            }),
        );
    }
}
