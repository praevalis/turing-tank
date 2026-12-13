import type {
    AssetRepository,
    ClaimRepository,
    PitchRepository,
} from '@/server/pitches/domain/repositories';

import type { SessionRepository } from '../domain/repositories';

export interface SessionIntakeUnitOfWork {
    /**
     * Runs session and pitch intake work inside one authenticated transaction.
     *
     * @param userId Authenticated user identifier.
     * @param operation Asset, session, and pitch repository operations to execute atomically.
     * @returns The value returned by the operation after commit.
     */
    run<Result>(
        userId: string,
        operation: (repositories: {
            assets: AssetRepository;
            claims: ClaimRepository;
            pitches: PitchRepository;
            sessions: SessionRepository;
        }) => Promise<Result>,
    ): Promise<Result>;
}
