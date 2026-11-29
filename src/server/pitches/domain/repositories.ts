import type { Asset, Claim, NewClaim, NewPitch, Pitch } from './entities';

export interface PitchRepository {
    /**
     * Creates an immutable pitch and, when supplied, its deck asset in one transaction.
     *
     * @param input Validated pitch and optional deck metadata.
     * @returns The persisted pitch.
     */
    create(input: NewPitch): Promise<Pitch>;

    /**
     * Finds a pitch visible to the authenticated user.
     *
     * @param pitchId Pitch identifier.
     * @returns The pitch when it belongs to the current user.
     */
    findById(pitchId: string): Promise<Pitch | undefined>;

    /**
     * Lists pitches visible to the authenticated user.
     *
     * @returns The user's pitches ordered from newest to oldest.
     */
    list(): Promise<ReadonlyArray<Pitch>>;
}

export interface AssetRepository {
    /**
     * Finds deck metadata through the current user's pitch ownership path.
     *
     * @param assetId Asset identifier.
     * @returns The asset when it belongs to a visible pitch.
     */
    findById(assetId: string): Promise<Asset | undefined>;
}

export interface ClaimRepository {
    /**
     * Creates an unverified claim for a visible pitch.
     *
     * @param input Validated claim values.
     * @returns The persisted claim.
     */
    create(input: NewClaim): Promise<Claim>;

    /**
     * Lists claims belonging to a visible pitch.
     *
     * @param pitchId Pitch identifier.
     * @returns Claims ordered from oldest to newest.
     */
    listByPitchId(pitchId: string): Promise<ReadonlyArray<Claim>>;
}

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
