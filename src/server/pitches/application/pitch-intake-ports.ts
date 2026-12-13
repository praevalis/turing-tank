import type {
    AssetRepository,
    ClaimRepository,
    PitchRepository,
} from '@/server/pitches/domain/repositories';

export interface PitchRepositorySet {
    assets: AssetRepository;
    claims: ClaimRepository;
    pitches: PitchRepository;
}

export interface PitchUnitOfWork {
    /**
     * Runs pitch work inside an authenticated transaction-scoped database context.
     *
     * @param userId Authenticated user identifier.
     * @param operation Repository operations to execute atomically.
     * @returns The value returned by the operation after commit.
     */
    run<Result>(
        userId: string,
        operation: (repositories: PitchRepositorySet) => Promise<Result>,
    ): Promise<Result>;
}
